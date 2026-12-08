// Project Ascension V3 — Hardened Server-Side Auth, Sessions, Multi-Tenant Isolation & RBAC
// Uses indexed O(1) point SQL queries & targeted session mutations (zero full-table dumps).

import crypto from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';
import { APP_PLATFORM_CONFIG } from './appConfig';
import { isAuthorizedSchedulerRequest } from './crypto';
import { getDb, type RelationalDb } from './db';
import {
  deleteSessionByTokenHash,
  ensureOrgExists,
  hasRoleAtLeast,
  hashPassword,
  insertSingleAuditLogRow,
  updateSessionOrgId,
  upsertSessionRow,
  verifyPassword,
} from './store';
import type { OrgRole, RequestPrincipal } from './types';

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7;
const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

interface CachedGuestOrg {
  id: string;
  name: string;
  slug: string;
}

const guestOrgCacheByDb = new WeakMap<RelationalDb, Promise<CachedGuestOrg>>();

function parseStringArrayJson(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((x) => String(x));
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map((x) => String(x)) : [];
    } catch {
      return [];
    }
  }
  return [];
}

async function getCachedGuestOrg(db: RelationalDb): Promise<CachedGuestOrg> {
  const existing = guestOrgCacheByDb.get(db);
  if (existing) return existing;

  const guestOrgId = APP_PLATFORM_CONFIG.defaultOrgId;
  const defaultInfo: CachedGuestOrg = {
    id: guestOrgId,
    name: APP_PLATFORM_CONFIG.defaultOrgName,
    slug: `${APP_PLATFORM_CONFIG.appSlug}-onboarding`,
  };

  const promise = (async (): Promise<CachedGuestOrg> => {
    await ensureOrgExists(db, guestOrgId);
    const res = await db.query<{ id: string; name: string; slug: string }>(
      'SELECT id, name, slug FROM organisations WHERE id = $1 LIMIT 1',
      [guestOrgId]
    );
    const row = res.rows[0];
    if (!row) return defaultInfo;
    return {
      id: String(row.id),
      name: String(row.name),
      slug: String(row.slug),
    };
  })().catch((err) => {
    guestOrgCacheByDb.delete(db);
    throw err;
  });

  guestOrgCacheByDb.set(db, promise);
  return promise;
}

export function getSessionCookieName(): string {
  return `ascension_sid_${APP_PLATFORM_CONFIG.appSlug.replace(/[^a-z0-9]/gi, '_')}`;
}

export function isAuthSecretConfigured(): boolean {
  return Boolean(process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 16);
}

function getSigningSecret(): string {
  if (process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 16) return process.env.AUTH_SECRET;
  // Fail closed: an ephemeral per-process secret would silently invalidate sessions across serverless instances.
  if (process.env.NODE_ENV === 'production') {
    throw new Error('AUTH_SECRET (>=16 chars) is required in production.');
  }
  return EPHEMERAL_SECRET;
}

export const VISITOR_EMAIL_DOMAIN = 'visitor.invalid';
export const VISITOR_SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 3;
const principalByRequest = new WeakMap<object, Promise<RequestPrincipal>>();

function signToken(rawToken: string): string {
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(rawToken)
    .digest('hex');
  return `${rawToken}.${sig}`;
}

function verifySignedToken(cookieValue: string): string | null {
  const idx = cookieValue.lastIndexOf('.');
  if (idx <= 0) return null;
  const rawToken = cookieValue.slice(0, idx);
  const providedSig = cookieValue.slice(idx + 1);
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(rawToken)
    .digest('hex');
  const a = Buffer.from(providedSig, 'utf-8');
  const b = Buffer.from(expectedSig, 'utf-8');
  if (a.length !== b.length) return null;
  return crypto.timingSafeEqual(a, b) ? rawToken : null;
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function setSessionCookie(res: NextResponse, signedToken: string): void {
  res.cookies.set(getSessionCookieName(), signedToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(getSessionCookieName(), '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}

function parseCookieFromHeader(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${name}=`)) {
      return decodeURIComponent(trimmed.slice(name.length + 1));
    }
  }
  return null;
}

function extractSessionCookie(req?: NextRequest | Request): string | null {
  if (!req) return null;
  const cookieName = getSessionCookieName();
  if ('cookies' in req && typeof req.cookies?.get === 'function') {
    return req.cookies.get(cookieName)?.value ?? null;
  }
  return parseCookieFromHeader(req.headers.get('cookie'), cookieName);
}

export async function resolvePrincipal(req?: NextRequest | Request): Promise<RequestPrincipal> {
  if (!req) return resolvePrincipalUncached(req);
  const cached = principalByRequest.get(req);
  if (cached) return cached;
  const pending = resolvePrincipalUncached(req);
  principalByRequest.set(req, pending);
  pending.catch(() => principalByRequest.delete(req));
  return pending;
}

async function resolvePrincipalUncached(req?: NextRequest | Request): Promise<RequestPrincipal> {
  const db = await getDb();

  if (req && isAuthorizedSchedulerRequest(req)) {
    const orgsRes = await db.query<{ id: string; name: string; slug: string }>(
      'SELECT id, name, slug FROM organisations ORDER BY created_at ASC'
    );
    const guestOrg = orgsRes.rows.length === 0 ? await getCachedGuestOrg(db) : null;
    const targetOrg = orgsRes.rows[0]
      ? {
          id: String(orgsRes.rows[0].id),
          name: String(orgsRes.rows[0].name),
          slug: String(orgsRes.rows[0].slug),
        }
      : guestOrg!;
    return {
      authenticated: true,
      authMode: 'scheduler-token',
      userId: 'system_scheduler',
      email: 'scheduler@internal.local',
      displayName: 'Authenticated Scheduler',
      orgId: targetOrg.id,
      orgName: targetOrg.name,
      orgSlug: targetOrg.slug,
      role: 'admin',
      restrictedRoomIds: [],
      availableOrgs:
        orgsRes.rows.length > 0
          ? orgsRes.rows.map((o) => ({
              id: String(o.id),
              name: String(o.name),
              slug: String(o.slug),
              role: 'admin' as OrgRole,
            }))
          : [{ id: targetOrg.id, name: targetOrg.name, slug: targetOrg.slug, role: 'admin' }],
    };
  }

  const cookieVal = extractSessionCookie(req);
  if (cookieVal) {
    const rawToken = verifySignedToken(cookieVal);
    if (rawToken) {
      const tokenHash = hashToken(rawToken);
      const nowIso = new Date().toISOString();
      const sessRes = await db.query<Record<string, unknown>>(
        `SELECT
           s.csrf_token,
           s.expires_at,
           u.id AS user_id,
           u.email,
           u.display_name,
           o.id AS org_id,
           o.name AS org_name,
           o.slug AS org_slug,
           m.role,
           m.restricted_room_ids_json
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         JOIN organisations o ON o.id = s.org_id
         JOIN memberships m ON m.user_id = s.user_id AND m.org_id = s.org_id
         WHERE s.token_hash = $1 AND s.expires_at > $2
         LIMIT 1`,
        [tokenHash, nowIso]
      );
      const row = sessRes.rows[0];
      if (row && new Date(String(row.expires_at)).getTime() > Date.now()) {
        const userId = String(row.user_id);
        const orgsRes = await db.query<Record<string, unknown>>(
          `SELECT m.org_id, m.role, o.name, o.slug
           FROM memberships m
           JOIN organisations o ON o.id = m.org_id
           WHERE m.user_id = $1
           ORDER BY m.joined_at ASC`,
          [userId]
        );
        const availableOrgs = orgsRes.rows.map((o) => ({
          id: String(o.org_id),
          name: String(o.name),
          slug: String(o.slug),
          role: String(o.role) as OrgRole,
        }));

        const isVisitor = String(row.email).endsWith(`@${VISITOR_EMAIL_DOMAIN}`);
        return {
          authenticated: true,
          authMode: isVisitor ? 'visitor-session' : 'session-cookie',
          isVisitor,
          userId,
          email: String(row.email),
          displayName: String(row.display_name),
          orgId: String(row.org_id),
          orgName: String(row.org_name),
          orgSlug: String(row.org_slug),
          role: String(row.role) as OrgRole,
          restrictedRoomIds: parseStringArrayJson(row.restricted_room_ids_json),
          csrfToken: String(row.csrf_token),
          availableOrgs,
        };
      }
    }
  }

  const guestOrg = await getCachedGuestOrg(db);
  return {
    authenticated: false,
    authMode: 'anonymous-guest',
    userId: 'usr_anonymous_guest',
    email: 'guest@unauthenticated.local',
    displayName: 'Public demo (read-only)',
    orgId: guestOrg.id,
    orgName: guestOrg.name,
    orgSlug: guestOrg.slug,
    role: 'viewer',
    restrictedRoomIds: [],
    availableOrgs: [],
  };
}

export function assertAuthenticated(principal: RequestPrincipal): void {
  if (!principal.authenticated) {
    throw new Error('UNAUTHORIZED: Sign in or create a workspace account to perform this action.');
  }
}

export function assertRole(principal: RequestPrincipal, minimum: OrgRole): void {
  assertAuthenticated(principal);
  if (!hasRoleAtLeast(principal.role, minimum)) {
    throw new Error(`FORBIDDEN: Requires at least "${minimum}" role (current: "${principal.role}").`);
  }
}

export async function registerUserAndOrg(input: {
  email: string;
  password: string;
  displayName: string;
  orgName: string;
}): Promise<{ principal: RequestPrincipal; signedToken: string }> {
  const email = input.email.trim().toLowerCase();
  const displayName = input.displayName.trim();
  const orgName = input.orgName.trim();
  if (!email || !email.includes('@')) throw new Error('Valid work email is required.');
  if (input.password.length < 8) throw new Error('Password must be at least 8 characters.');
  if (!displayName) throw new Error('Display name is required.');
  if (!orgName) throw new Error('Organisation name is required.');

  const db = await getDb();
  const cred = hashPassword(input.password);
  const now = new Date().toISOString();
  const userId = `usr_${crypto.randomBytes(6).toString('hex')}`;
  const orgId = `org_${crypto.randomBytes(6).toString('hex')}`;
  const baseSlug =
    orgName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'workspace';
  const slug = `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`;
  const rawToken = crypto.randomBytes(32).toString('hex');
  const csrfToken = crypto.randomBytes(16).toString('hex');
  const sessionId = `ses_${crypto.randomBytes(6).toString('hex')}`;
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  const defaultRooms = ['room_ic_confidential', 'room_board_sensitive'];

  await db.transaction(async (tx) => {
    const existing = await tx.query<{ id: string }>(
      'SELECT id FROM users WHERE email = $1 LIMIT 1',
      [email]
    );
    if (existing.rows.length > 0) {
      throw new Error('An account with this email already exists.');
    }

    await tx.query(
      `INSERT INTO organisations (id, slug, name, app_slug, retention_days, settings_json, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8)`,
      [
        orgId,
        slug,
        orgName,
        APP_PLATFORM_CONFIG.appSlug,
        365,
        JSON.stringify({ uxDefaultLayer: 'executive', strictEvidenceMode: true }),
        now,
        now,
      ]
    );

    await tx.query(
      `INSERT INTO users (id, email, display_name, password_hash, password_salt, created_at)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [userId, email, displayName, cred.hash, cred.salt, now]
    );

    await tx.query(
      `INSERT INTO memberships (org_id, user_id, role, restricted_room_ids_json, invited_by, joined_at)
       VALUES ($1,$2,$3,$4::jsonb,$5,$6)`,
      [orgId, userId, 'admin', JSON.stringify(defaultRooms), null, now]
    );

    await tx.query(
      `INSERT INTO sessions (id, token_hash, user_id, org_id, csrf_token, expires_at, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [sessionId, hashToken(rawToken), userId, orgId, csrfToken, expiresAt, now]
    );

    await tx.query(
      `INSERT INTO audit_logs (id, org_id, actor_id, actor_role, action, resource_type, resource_id, details_json, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9)`,
      [
        `aud_${crypto.randomBytes(6).toString('hex')}`,
        orgId,
        userId,
        'admin',
        'auth.register_org',
        'organisation',
        orgId,
        JSON.stringify({ orgName, email }),
        now,
      ]
    );
  });

  return {
    signedToken: signToken(rawToken),
    principal: {
      authenticated: true,
      authMode: 'session-cookie',
      userId,
      email,
      displayName,
      orgId,
      orgName,
      orgSlug: slug,
      role: 'admin',
      restrictedRoomIds: defaultRooms,
      csrfToken,
      availableOrgs: [{ id: orgId, name: orgName, slug, role: 'admin' }],
    },
  };
}

export async function loginWithPassword(input: {
  email: string;
  password: string;
  orgId?: string;
}): Promise<{ principal: RequestPrincipal; signedToken: string }> {
  const email = input.email.trim().toLowerCase();
  if (!email || !input.password) throw new Error('Email and password are required.');

  const db = await getDb();
  const userRes = await db.query<Record<string, unknown>>(
    'SELECT id, email, display_name, password_hash, password_salt FROM users WHERE email = $1 LIMIT 1',
    [email]
  );
  const userRow = userRes.rows[0];
  const passwordOk = userRow
    ? verifyPassword(input.password, String(userRow.password_salt), String(userRow.password_hash))
    : false;

  if (!userRow || !passwordOk) {
    let auditOrgId = `org_guest_${APP_PLATFORM_CONFIG.appSlug}`;
    let auditRole: OrgRole = 'viewer';
    if (userRow) {
      const mRes = await db.query<{ org_id: string; role: string }>(
        'SELECT org_id, role FROM memberships WHERE user_id = $1 ORDER BY joined_at ASC LIMIT 1',
        [String(userRow.id)]
      );
      if (mRes.rows[0]) {
        auditOrgId = String(mRes.rows[0].org_id);
        auditRole = String(mRes.rows[0].role) as OrgRole;
      }
    }
    await insertSingleAuditLogRow({
      orgId: auditOrgId,
      actorId: userRow ? String(userRow.id) : 'anonymous',
      actorRole: auditRole,
      action: 'auth.login_failed',
      resourceType: 'session',
      details: { email, reason: userRow ? 'invalid_password' : 'unknown_email' },
    }).catch(() => {});
    throw new Error('Invalid email or password.');
  }

  const userId = String(userRow.id);
  const displayName = String(userRow.display_name);

  const memRes = await db.query<Record<string, unknown>>(
    `SELECT m.org_id, m.role, m.restricted_room_ids_json, o.name AS org_name, o.slug AS org_slug
     FROM memberships m
     JOIN organisations o ON o.id = m.org_id
     WHERE m.user_id = $1
     ORDER BY m.joined_at ASC`,
    [userId]
  );
  if (memRes.rows.length === 0) {
    throw new Error('User has no active organisation memberships.');
  }

  const selected =
    (input.orgId ? memRes.rows.find((r) => String(r.org_id) === input.orgId) : undefined) ??
    memRes.rows[0];
  if (!selected) throw new Error('Organisation not found.');

  const orgId = String(selected.org_id);
  const orgName = String(selected.org_name);
  const orgSlug = String(selected.org_slug);
  const role = String(selected.role) as OrgRole;
  const restrictedRoomIds = parseStringArrayJson(selected.restricted_room_ids_json);

  const rawToken = crypto.randomBytes(32).toString('hex');
  const csrfToken = crypto.randomBytes(16).toString('hex');
  const now = new Date().toISOString();
  const sessionId = `ses_${crypto.randomBytes(6).toString('hex')}`;

  await upsertSessionRow({
    id: sessionId,
    userId,
    orgId,
    tokenHash: hashToken(rawToken),
    csrfToken,
    expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
    createdAt: now,
  });

  await insertSingleAuditLogRow({
    orgId,
    actorId: userId,
    actorRole: role,
    action: 'auth.login',
    resourceType: 'session',
    resourceId: sessionId,
    details: { email },
  });

  const availableOrgs = memRes.rows.map((r) => ({
    id: String(r.org_id),
    name: String(r.org_name),
    slug: String(r.org_slug),
    role: String(r.role) as OrgRole,
  }));

  return {
    signedToken: signToken(rawToken),
    principal: {
      authenticated: true,
      authMode: 'session-cookie',
      userId,
      email,
      displayName,
      orgId,
      orgName,
      orgSlug,
      role,
      restrictedRoomIds,
      csrfToken,
      availableOrgs,
    },
  };
}

export async function logoutSession(req: NextRequest | Request): Promise<void> {
  const cookieVal = extractSessionCookie(req);
  if (!cookieVal) return;
  const rawToken = verifySignedToken(cookieVal);
  if (!rawToken) return;
  const tokenHash = hashToken(rawToken);
  const deleted = await deleteSessionByTokenHash(tokenHash);
  if (deleted) {
    const db = await getDb();
    const memRes = await db.query<{ role: string }>(
      'SELECT role FROM memberships WHERE org_id = $1 AND user_id = $2 LIMIT 1',
      [deleted.orgId, deleted.userId]
    );
    const role = (memRes.rows[0]?.role ? String(memRes.rows[0].role) : 'viewer') as OrgRole;
    await insertSingleAuditLogRow({
      orgId: deleted.orgId,
      actorId: deleted.userId,
      actorRole: role,
      action: 'auth.logout',
      resourceType: 'session',
      resourceId: deleted.id,
      details: {},
    });
  }
}

export async function inviteOrgMember(
  principal: RequestPrincipal,
  input: {
    email: string;
    displayName: string;
    role: OrgRole;
    restrictedRoomIds?: string[];
    temporaryPassword?: string;
  }
): Promise<{ userId: string; email: string; role: OrgRole; orgId: string; temporaryPasswordIssued?: string }> {
  assertRole(principal, 'partner');
  const email = input.email.trim().toLowerCase();
  if (!email || !email.includes('@')) throw new Error('Valid email required.');

  // Prevent Partner -> Admin privilege escalation & unauthorized restricted-room grants
  if (input.role === 'admin' && principal.role !== 'admin') {
    throw new Error('FORBIDDEN: Only an organisation admin can assign the admin role.');
  }
  if (input.restrictedRoomIds && input.restrictedRoomIds.length > 0 && principal.role !== 'admin') {
    const allowedRooms = new Set(principal.restrictedRoomIds);
    const unauthorizedRooms = input.restrictedRoomIds.filter((r) => !allowedRooms.has(r));
    if (unauthorizedRooms.length > 0) {
      throw new Error(
        `FORBIDDEN: You cannot grant access to restricted rooms you do not hold (${unauthorizedRooms.join(', ')}).`
      );
    }
  }

  const db = await getDb();
  await ensureOrgExists(db, principal.orgId);

  return db.transaction(async (tx) => {
    const now = new Date().toISOString();
    const userRes = await tx.query<{ id: string; email: string }>(
      'SELECT id, email FROM users WHERE email = $1 LIMIT 1',
      [email]
    );

    let userId: string;
    let generatedTemp: string | undefined;

    if (userRes.rows.length > 0) {
      userId = String(userRes.rows[0].id);
    } else {
      const secretPass =
        input.temporaryPassword && input.temporaryPassword.length >= 8
          ? input.temporaryPassword
          : `Asc-${crypto.randomBytes(12).toString('base64url')}`;
      generatedTemp = input.temporaryPassword ? undefined : secretPass;
      const cred = hashPassword(secretPass);
      userId = `usr_${crypto.randomBytes(6).toString('hex')}`;
      await tx.query(
        `INSERT INTO users (id, email, display_name, password_hash, password_salt, created_at)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [userId, email, input.displayName.trim() || email.split('@')[0], cred.hash, cred.salt, now]
      );
    }

    const memRes = await tx.query<{ role: string; restricted_room_ids_json: string }>(
      'SELECT role, restricted_room_ids_json FROM memberships WHERE org_id = $1 AND user_id = $2 LIMIT 1',
      [principal.orgId, userId]
    );
    const existingMem = memRes.rows[0];

    if (existingMem) {
      const existingRole = String(existingMem.role) as OrgRole;
      if (existingRole === 'admin' && principal.role !== 'admin') {
        throw new Error('FORBIDDEN: Only an organisation admin can modify an admin membership.');
      }
      if (userId === principal.userId && input.role !== existingRole && principal.role !== 'admin') {
        throw new Error('FORBIDDEN: Users cannot change their own role.');
      }
      const nextRooms = input.restrictedRoomIds
        ? input.restrictedRoomIds
        : parseStringArrayJson(existingMem.restricted_room_ids_json);
      await tx.query(
        `UPDATE memberships
         SET role = $1, restricted_room_ids_json = $2::jsonb
         WHERE org_id = $3 AND user_id = $4`,
        [input.role, JSON.stringify(nextRooms), principal.orgId, userId]
      );
    } else {
      await tx.query(
        `INSERT INTO memberships (org_id, user_id, role, restricted_room_ids_json, invited_by, joined_at)
         VALUES ($1,$2,$3,$4::jsonb,$5,$6)`,
        [
          principal.orgId,
          userId,
          input.role,
          JSON.stringify(input.restrictedRoomIds ?? []),
          principal.userId,
          now,
        ]
      );
    }

    await tx.query(
      `INSERT INTO audit_logs (id, org_id, actor_id, actor_role, action, resource_type, resource_id, details_json, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9)`,
      [
        `aud_${crypto.randomBytes(6).toString('hex')}`,
        principal.orgId,
        principal.userId,
        principal.role,
        'org.invite_member',
        'membership',
        userId,
        JSON.stringify({ email, role: input.role, restrictedRoomIds: input.restrictedRoomIds ?? [] }),
        now,
      ]
    );

    return {
      userId,
      email,
      role: input.role,
      orgId: principal.orgId,
      temporaryPasswordIssued: generatedTemp,
    };
  });
}

export async function switchActiveOrg(
  req: NextRequest | Request,
  principal: RequestPrincipal,
  targetOrgId: string
): Promise<{ principal: RequestPrincipal; signedToken: string }> {
  assertAuthenticated(principal);
  const db = await getDb();

  const [userRes, memRes] = await Promise.all([
    db.query<{ id: string; email: string; display_name: string }>(
      'SELECT id, email, display_name FROM users WHERE id = $1 LIMIT 1',
      [principal.userId]
    ),
    db.query<Record<string, unknown>>(
      `SELECT m.org_id, m.role, m.restricted_room_ids_json, o.name AS org_name, o.slug AS org_slug
       FROM memberships m
       JOIN organisations o ON o.id = m.org_id
       WHERE m.user_id = $1
       ORDER BY m.joined_at ASC`,
      [principal.userId]
    ),
  ]);

  const user = userRes.rows[0];
  const targetMem = memRes.rows.find((r) => String(r.org_id) === targetOrgId);
  if (!targetMem) {
    throw new Error('FORBIDDEN: You do not belong to the requested organisation.');
  }
  if (!user) {
    throw new Error('Organisation or user not found.');
  }

  const orgId = String(targetMem.org_id);
  const orgName = String(targetMem.org_name);
  const orgSlug = String(targetMem.org_slug);
  const role = String(targetMem.role) as OrgRole;
  const restrictedRoomIds = parseStringArrayJson(targetMem.restricted_room_ids_json);

  const availableOrgs = memRes.rows.map((r) => ({
    id: String(r.org_id),
    name: String(r.org_name),
    slug: String(r.org_slug),
    role: String(r.role) as OrgRole,
  }));

  let signedToken: string;
  let csrfToken = principal.csrfToken || crypto.randomBytes(16).toString('hex');

  const oldCookie = extractSessionCookie(req);
  const oldRawToken = oldCookie ? verifySignedToken(oldCookie) : null;
  let updatedExisting = false;
  if (oldRawToken) {
    updatedExisting = await updateSessionOrgId(hashToken(oldRawToken), orgId);
  }

  if (oldRawToken && updatedExisting) {
    signedToken = signToken(oldRawToken);
  } else {
    const rawToken = crypto.randomBytes(32).toString('hex');
    csrfToken = crypto.randomBytes(16).toString('hex');
    const now = new Date().toISOString();
    await upsertSessionRow({
      id: `ses_${crypto.randomBytes(6).toString('hex')}`,
      userId: String(user.id),
      orgId,
      tokenHash: hashToken(rawToken),
      csrfToken,
      expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
      createdAt: now,
    });
    signedToken = signToken(rawToken);
  }

  await insertSingleAuditLogRow({
    orgId,
    actorId: String(user.id),
    actorRole: role,
    action: 'org.switch',
    resourceType: 'organisation',
    resourceId: orgId,
    details: { orgSlug },
  });

  return {
    signedToken,
    principal: {
      authenticated: true,
      authMode: 'session-cookie',
      userId: String(user.id),
      email: String(user.email),
      displayName: String(user.display_name),
      orgId,
      orgName,
      orgSlug,
      role,
      restrictedRoomIds,
      csrfToken,
      availableOrgs,
    },
  };
}


/**
 * Issues a server-validated anonymous visitor identity: a private, isolated, expiring organisation.
 * The visitor has no password and cannot log in; the signed cookie is the only proof of ownership.
 * The org id is generated here and never taken from the client.
 */
export async function createVisitorSession(): Promise<{ principal: RequestPrincipal; signedToken: string }> {
  const db = await getDb();
  const now = new Date().toISOString();
  const tag = crypto.randomBytes(8).toString('hex');
  const userId = `usr_v_${tag}`;
  const orgId = `org_v_${tag}`;
  const rawToken = crypto.randomBytes(32).toString('hex');
  const csrfToken = crypto.randomBytes(16).toString('hex');
  const expiresAt = new Date(Date.now() + VISITOR_SESSION_TTL_MS).toISOString();
  const email = `v-${tag}@${VISITOR_EMAIL_DOMAIN}`;
  const slug = `visitor-${tag}`;
  const name = 'Visitor workspace (temporary)';

  await db.transaction(async (tx) => {
    await tx.query(
      `INSERT INTO organisations (id, slug, name, app_slug, retention_days, settings_json, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8)`,
      [orgId, slug, name, APP_PLATFORM_CONFIG.appSlug, 3, JSON.stringify({ anonymousVisitor: true, expiresAt }), now, now]
    );
    await tx.query(
      `INSERT INTO users (id, email, display_name, password_hash, password_salt, created_at) VALUES ($1,$2,$3,$4,$5,$6)`,
      [userId, email, 'Visitor', '', '', now]
    );
    await tx.query(
      `INSERT INTO memberships (org_id, user_id, role, restricted_room_ids_json, invited_by, joined_at)
       VALUES ($1,$2,$3,$4::jsonb,$5,$6)`,
      [orgId, userId, 'analyst', '[]', null, now]
    );
    await tx.query(
      `INSERT INTO sessions (id, token_hash, user_id, org_id, csrf_token, expires_at, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [`ses_${tag}`, hashToken(rawToken), userId, orgId, csrfToken, expiresAt, now]
    );
  });

  return {
    signedToken: signToken(rawToken),
    principal: {
      authenticated: true,
      authMode: 'visitor-session',
      isVisitor: true,
      userId,
      email,
      displayName: 'Visitor',
      orgId,
      orgName: name,
      orgSlug: slug,
      role: 'analyst',
      restrictedRoomIds: [],
      csrfToken,
      availableOrgs: [{ id: orgId, name, slug, role: 'analyst' }],
    },
  };
}

/** Removes expired visitor sessions, users and orgs (FK cascade clears memberships/sessions). Best-effort, bounded. */
export async function purgeExpiredVisitors(limit = 50): Promise<number> {
  const db = await getDb();
  const nowIso = new Date().toISOString();
  const res = await db.query<{ id: string }>(
    `SELECT o.id FROM organisations o
     WHERE o.id LIKE 'org_v_%' AND NOT EXISTS (SELECT 1 FROM sessions s WHERE s.org_id = o.id AND s.expires_at > $1)
     LIMIT $2`,
    [nowIso, limit]
  );
  for (const row of res.rows) {
    const id = String(row.id);
    await db.query('DELETE FROM users WHERE id = $1', [`usr_v_${id.slice('org_v_'.length)}`]);
    await db.query('DELETE FROM organisations WHERE id = $1', [id]);
  }
  return res.rows.length;
}
