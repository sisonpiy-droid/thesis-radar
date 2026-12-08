// Security remediation regression suite: public demo + isolated visitor sessions + route policy + CSRF + quotas.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';

process.env.ASCENSION_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'thesis-radar-sec-'));
process.env.AUTH_SECRET = 'security-remediation-test-secret-2026';
process.env.RL_AI_PER_PRINCIPAL_HOUR = '3';
process.env.RL_NEW_VISITORS_PER_IP_HOUR = '4';
delete process.env.DATABASE_URL;
delete process.env.OPENROUTER_API_KEY;
delete process.env.GEMINI_API_KEY;
delete process.env.CRON_SECRET;

const auth = await import('../src/lib/platform/auth.ts');
const { decidePolicy, verifyCsrf } = await import('../src/lib/platform/routePolicy.ts');
const { getDb } = await import('../src/lib/platform/db.ts');
const thesesRoute = await import('../src/app/api/theses/route.ts');
const thesisByIdRoute = await import('../src/app/api/theses/[id]/route.ts');
const sauceRoute = await import('../src/app/api/sauce/route.ts');
const runsRoute = await import('../src/app/api/control-plane/runs/route.ts');
const testModelRoute = await import('../src/app/api/test-model/route.ts');
const visitorRoute = await import('../src/app/api/session/visitor/route.ts');
const postureRoute = await import('../src/app/api/security-posture/route.ts');
const healthRoute = await import('../src/app/api/health/route.ts');

const cookieName = auth.getSessionCookieName();
const J = { 'content-type': 'application/json' };
const SAME = { 'sec-fetch-site': 'same-origin' };
const cookieOf = (signedToken) => ({ cookie: `${cookieName}=${signedToken}` });
const req = (url, { method = 'GET', headers = {}, body } = {}) =>
  new NextRequest(`http://localhost${url}`, {
    method,
    headers: { ...(body !== undefined ? J : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
const ip = (n) => ({ 'x-forwarded-for': `198.51.100.${n}` });
const idCtx = (id) => ({ params: Promise.resolve({ id }) });

/* ---------------------------- 1. route coverage ---------------------------- */

function routeFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? routeFiles(full) : e.name === 'route.ts' ? [full] : [];
  });
}

test('SEC-1. Every API route handler is wrapped by an explicit access policy', () => {
  const root = path.join(process.cwd(), 'src', 'app', 'api');
  const files = routeFiles(root);
  assert.ok(files.length >= 50, `expected the full route tree, found ${files.length}`);
  const policies = new Set(['public', 'demo-read', 'member-read', 'write', 'ai', 'ai-ask', 'partner', 'system']);
  for (const file of files) {
    const rel = path.relative(root, path.dirname(file)).split(path.sep).join('/');
    const src = fs.readFileSync(file, 'utf8');
    assert.ok(!/export\s+(async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE)\b/.test(src), `${rel}: unwrapped exported handler`);
    const exported = [...src.matchAll(/export\s+const\s+(GET|POST|PUT|PATCH|DELETE)\s*=\s*withPolicy\(\s*'([A-Z]+) \/api\/([^']+)'\s*,\s*'([a-z-]+)'/g)];
    const all = [...src.matchAll(/export\s+const\s+(GET|POST|PUT|PATCH|DELETE)\b/g)];
    assert.ok(all.length > 0, `${rel}: no handler exports`);
    assert.equal(exported.length, all.length, `${rel}: every handler must use withPolicy`);
    for (const m of exported) {
      assert.equal(m[2], m[1], `${rel}: route key method mismatch`);
      assert.equal(m[3], rel, `${rel}: route key path mismatch (${m[3]})`);
      assert.ok(policies.has(m[4]), `${rel}: unknown policy ${m[4]}`);
      // Mutations must never be declared as a read policy.
      if (m[1] !== 'GET') {
        assert.ok(!['demo-read', 'member-read'].includes(m[4]), `${rel}: ${m[1]} must not use a read policy`);
      }
    }
  }
});

test('SEC-2. Policy decision matrix', () => {
  const base = { userId: 'u', email: 'e', displayName: 'd', orgId: 'o', orgName: 'n', orgSlug: 's', restrictedRoomIds: [], availableOrgs: [] };
  const demo = { ...base, authenticated: false, authMode: 'anonymous-guest', role: 'viewer' };
  const visitor = { ...base, authenticated: true, authMode: 'visitor-session', isVisitor: true, role: 'analyst' };
  const viewer = { ...base, authenticated: true, authMode: 'session-cookie', role: 'viewer' };
  const analyst = { ...base, authenticated: true, authMode: 'session-cookie', role: 'analyst' };
  const partner = { ...base, authenticated: true, authMode: 'session-cookie', role: 'partner' };
  const admin = { ...base, authenticated: true, authMode: 'session-cookie', role: 'admin' };
  const cron = { ...base, authenticated: true, authMode: 'scheduler-token', role: 'admin' };
  const ok = (p, who) => decidePolicy(p, who).ok;
  const code = (p, who) => decidePolicy(p, who).status;

  for (const p of ['public', 'demo-read']) assert.ok(ok(p, demo));
  for (const p of ['member-read', 'write', 'ai', 'ai-ask', 'partner', 'system']) assert.equal(code(p, demo), 401, `${p} must reject the demo principal`);
  assert.ok(ok('write', visitor) && ok('ai', visitor) && ok('ai-ask', visitor));
  assert.equal(code('partner', visitor), 403);
  assert.equal(code('system', visitor), 403);
  assert.equal(code('write', viewer), 403);
  assert.equal(code('ai', viewer), 403);
  assert.ok(ok('ai-ask', viewer) && ok('member-read', viewer));
  assert.ok(ok('write', analyst));
  assert.equal(code('partner', analyst), 403);
  assert.ok(ok('partner', partner));
  assert.equal(code('system', partner), 403);
  assert.ok(ok('system', admin) && ok('system', cron));
});

/* ------------------------- 2. public demo experience ------------------------ */

test('SEC-3. Anonymous visitors can explore public demo modules without logging in', async () => {
  for (const url of ['/api/theses', '/api/sauce', '/api/dashboard/intelligence', '/api/thesis-tracker', '/api/evidence', '/api/fund-dna', '/api/commercial-signals', '/api/deal-intelligence', '/api/financial-models', '/api/ic-packs']) {
    const mod = await import(`../src/app/api${url.replace('/api', '')}/route.ts`);
    const res = await mod.GET(req(url, { headers: ip(1) }));
    assert.ok(res.status < 400, `anonymous GET ${url} should be public, got ${res.status}`);
  }
  const reference = await thesesRoute.GET(req('/api/theses', { headers: ip(1) }));
  assert.equal(reference.status, 200);
});

test('SEC-4. Anonymous requests cannot mutate; they fail with 401 before reaching the database', async () => {
  const before = await (await thesesRoute.GET(req('/api/theses', { headers: ip(2) }))).json();
  const attempts = [
    thesesRoute.POST(req('/api/theses', { method: 'POST', headers: { ...SAME, ...ip(2) }, body: { action: 'clone_reference' } })),
    thesisByIdRoute.PATCH(req('/api/theses/th_x', { method: 'PATCH', headers: { ...SAME, ...ip(2) }, body: {} }), idCtx('th_x')),
    thesisByIdRoute.DELETE(req('/api/theses/th_x', { method: 'DELETE', headers: { ...SAME, ...ip(2) } }), idCtx('th_x')),
    sauceRoute.POST(req('/api/sauce', { method: 'POST', headers: { ...SAME, ...ip(2) }, body: { action: 'set_firm', firm: 'sauce' } })),
    testModelRoute.POST(req('/api/test-model', { method: 'POST', headers: { ...SAME, ...ip(2) }, body: { provider: 'local' } })),
    runsRoute.POST(req('/api/control-plane/runs', { method: 'POST', headers: { ...SAME, ...ip(2) }, body: {} })),
  ];
  for (const res of await Promise.all(attempts)) {
    assert.equal(res.status, 401);
    assert.equal((await res.json()).code, 'AUTH_REQUIRED');
  }
  const after = await (await thesesRoute.GET(req('/api/theses', { headers: ip(2) }))).json();
  assert.deepEqual(after, before, 'public demo state must be unchanged by rejected mutations');
  // Control plane internals are not part of the public demo
  const runs = await runsRoute.GET(req('/api/control-plane/runs', { headers: ip(2) }));
  assert.equal(runs.status, 401);
});

/* ------------------------ 3. isolated visitor sessions ----------------------- */

async function newVisitor(n) {
  const res = await visitorRoute.POST(req('/api/session/visitor', { method: 'POST', headers: ip(n) }));
  assert.equal(res.status, 201);
  const setCookie = res.headers.get('set-cookie') || '';
  const m = setCookie.match(new RegExp(`${cookieName}=([^;]+)`));
  assert.ok(m, 'visitor session cookie must be set');
  const token = decodeURIComponent(m[1]);
  const view = await res.json();
  return { token, headers: { ...cookieOf(token), ...SAME }, view };
}

test('SEC-5. Two anonymous visitors cannot access each other\'s work, even with manipulated ids', async () => {
  const a = await newVisitor(10);
  const b = await newVisitor(11);
  assert.equal(a.view.isVisitor, true);
  assert.notEqual(a.token, b.token);

  const clone = await thesesRoute.POST(req('/api/theses', { method: 'POST', headers: { ...a.headers, ...ip(10) }, body: { action: 'clone_reference', customTitle: 'Visitor A private thesis' } }));
  assert.equal(clone.status, 201);
  const thesisId = (await clone.json()).thesis.id;

  const listA = await (await thesesRoute.GET(req('/api/theses', { headers: { ...a.headers, ...ip(10) } }))).text();
  assert.ok(listA.includes('Visitor A private thesis'));
  for (const [who, headers] of [['visitor B', b.headers], ['public demo', {}]]) {
    const list = await (await thesesRoute.GET(req('/api/theses', { headers: { ...headers, ...ip(11) } }))).text();
    assert.ok(!list.includes('Visitor A private thesis'), `${who} must not see visitor A's thesis`);
    const direct = await thesisByIdRoute.GET(req(`/api/theses/${thesisId}`, { headers: { ...headers, ...ip(11) } }), idCtx(thesisId));
    assert.equal(direct.status, 404, `${who} GET by id must be 404`);
  }
  const patchB = await thesisByIdRoute.PATCH(req(`/api/theses/${thesisId}`, { method: 'PATCH', headers: { ...b.headers, ...ip(11) }, body: { title: 'hijacked' } }), idCtx(thesisId));
  assert.equal(patchB.status, 404);
  const deleteB = await thesisByIdRoute.DELETE(req(`/api/theses/${thesisId}`, { method: 'DELETE', headers: { ...b.headers, ...ip(11) } }), idCtx(thesisId));
  assert.equal(deleteB.status, 404);
  const stillThere = await thesisByIdRoute.GET(req(`/api/theses/${thesisId}`, { headers: { ...a.headers, ...ip(10) } }), idCtx(thesisId));
  assert.equal(stillThere.status, 200, 'owner still has the thesis after rejected cross-visitor writes');

  // A client-supplied organisation id (header, query or body) is never proof of ownership.
  const spoofed = await thesesRoute.GET(req(`/api/theses?orgId=${a.view.orgName}`, { headers: { ...b.headers, 'x-org-id': 'org_v_anything', ...ip(11) } }));
  assert.ok(!(await spoofed.text()).includes('Visitor A private thesis'));
});

test('SEC-6. Forged, tampered or expired visitor cookies fall back to the read-only demo', async () => {
  const a = await newVisitor(12);
  const tampered = `${a.token.slice(0, -2)}zz`;
  const forged = await sauceRoute.POST(req('/api/sauce', { method: 'POST', headers: { ...cookieOf(tampered), ...SAME, ...ip(12) }, body: { action: 'set_firm', firm: 'sauce' } }));
  assert.equal(forged.status, 401);
  const noSig = await sauceRoute.POST(req('/api/sauce', { method: 'POST', headers: { ...cookieOf('usr_v_x.org_v_x'), ...SAME, ...ip(12) }, body: {} }));
  assert.equal(noSig.status, 401);

  // Expire the session: the cookie must stop working and the purge must remove the visitor org.
  const db = await getDb();
  await db.query("UPDATE sessions SET expires_at = '2000-01-01T00:00:00.000Z' WHERE org_id LIKE 'org_v_%' AND user_id = $1", [a.view.userId ?? (await auth.resolvePrincipal(req('/api/auth/me', { headers: a.headers }))).userId]);
  const expired = await sauceRoute.POST(req('/api/sauce', { method: 'POST', headers: { ...a.headers, ...ip(12) }, body: { action: 'set_firm', firm: 'sauce' } }));
  assert.equal(expired.status, 401);
  const purged = await auth.purgeExpiredVisitors(50);
  assert.ok(purged >= 1, 'expired visitor orgs must be purged');
});

test('SEC-7. New visitor sessions are idempotent per browser and rate limited per IP', async () => {
  const first = await newVisitor(20);
  const again = await visitorRoute.POST(req('/api/session/visitor', { method: 'POST', headers: { ...first.headers, ...ip(20) } }));
  assert.equal(again.status, 200, 'a valid session is reused, not re-issued');
  assert.equal((await again.json()).csrfToken, first.view.csrfToken);
  let limited = 0;
  for (let i = 0; i < 6; i += 1) {
    const res = await visitorRoute.POST(req('/api/session/visitor', { method: 'POST', headers: ip(21) }));
    if (res.status === 429) limited += 1;
  }
  assert.ok(limited >= 2, 'creating many sessions from one IP must be throttled');
});

/* ------------------------------ 4. CSRF -------------------------------------- */

test('SEC-8. CSRF: cookie-authenticated mutations need same-origin proof or the session token', async () => {
  const v = await newVisitor(30);
  const body = { action: 'set_firm', firm: 'sauce' };
  const cross = await sauceRoute.POST(req('/api/sauce', { method: 'POST', headers: { ...cookieOf(v.token), origin: 'https://evil.example', host: 'localhost', ...ip(30) }, body }));
  assert.equal(cross.status, 403);
  assert.equal((await cross.json()).code, 'CSRF_REJECTED');
  const bare = await sauceRoute.POST(req('/api/sauce', { method: 'POST', headers: { ...cookieOf(v.token), ...ip(30) }, body }));
  assert.equal(bare.status, 403, 'cookie alone is not enough');
  const sameOrigin = await sauceRoute.POST(req('/api/sauce', { method: 'POST', headers: { ...cookieOf(v.token), origin: 'http://localhost', host: 'localhost', ...ip(30) }, body }));
  assert.equal(sameOrigin.status, 200);
  const withToken = await sauceRoute.POST(req('/api/sauce', { method: 'POST', headers: { ...cookieOf(v.token), 'x-csrf-token': v.view.csrfToken, ...ip(30) }, body }));
  assert.equal(withToken.status, 200);
  const wrongToken = await sauceRoute.POST(req('/api/sauce', { method: 'POST', headers: { ...cookieOf(v.token), 'x-csrf-token': 'nope', ...ip(30) }, body }));
  assert.equal(wrongToken.status, 403);
  assert.equal(verifyCsrf(req('/x', { method: 'GET' }), { authMode: 'session-cookie' }), true, 'safe methods are exempt');
});

/* ----------------------------- 5. AI abuse limits ---------------------------- */

test('SEC-9. AI endpoints are rate limited per session (quota) and per IP', async () => {
  const v = await newVisitor(40);
  const call = () => testModelRoute.POST(req('/api/test-model', { method: 'POST', headers: { ...v.headers, ...ip(40) }, body: { provider: 'local' } }));
  const statuses = [];
  for (let i = 0; i < 5; i += 1) statuses.push((await call()).status);
  assert.deepEqual(statuses.slice(0, 3), [200, 200, 200]);
  assert.ok(statuses.slice(3).every((s) => s === 429), `calls beyond the quota must be 429, got ${statuses}`);
  const blocked = await call();
  assert.ok(blocked.headers.get('retry-after'));
  // Another visitor from another IP is unaffected (quota is per principal)
  const other = await newVisitor(41);
  const ok = await testModelRoute.POST(req('/api/test-model', { method: 'POST', headers: { ...other.headers, ...ip(41) }, body: { provider: 'local' } }));
  assert.equal(ok.status, 200);
});

/* ------------------------ 6. accounts, roles, tenants ------------------------ */

test('SEC-10. Optional accounts: registered workflow works, roles are enforced, tenants are isolated', async () => {
  const orgA = await auth.registerUserAndOrg({ email: 'a@sec-remediation.test', password: 'StrongPassword#2026', displayName: 'A Admin', orgName: 'Sec A' });
  const orgB = await auth.registerUserAndOrg({ email: 'b@sec-remediation.test', password: 'StrongPassword#2026', displayName: 'B Admin', orgName: 'Sec B' });
  const viewer = await auth.inviteOrgMember(orgA.principal, { email: 'viewer@sec-remediation.test', temporaryPassword: 'ViewerPassword#2026', displayName: 'Viewer', role: 'viewer' });
  const viewerLogin = await auth.loginWithPassword({ email: 'viewer@sec-remediation.test', password: 'ViewerPassword#2026' });
  const hdr = (token, n) => ({ ...cookieOf(token), ...SAME, ...ip(n) });

  const clone = await thesesRoute.POST(req('/api/theses', { method: 'POST', headers: hdr(orgA.signedToken, 50), body: { action: 'clone_reference', customTitle: 'Org A secret' } }));
  assert.equal(clone.status, 201, 'account holders keep their normal workflow');
  const id = (await clone.json()).thesis.id;

  assert.equal((await thesisByIdRoute.GET(req(`/api/theses/${id}`, { headers: hdr(orgB.signedToken, 51) }), idCtx(id))).status, 404, 'cross-tenant read blocked');
  assert.equal((await thesisByIdRoute.PATCH(req(`/api/theses/${id}`, { method: 'PATCH', headers: hdr(orgB.signedToken, 51), body: {} }), idCtx(id))).status, 404, 'cross-tenant write blocked');
  assert.equal((await thesisByIdRoute.DELETE(req(`/api/theses/${id}`, { method: 'DELETE', headers: hdr(orgB.signedToken, 51) }), idCtx(id))).status, 404, 'cross-tenant delete blocked');

  // Authenticated viewer: may read, may not write.
  assert.equal((await thesisByIdRoute.GET(req(`/api/theses/${id}`, { headers: hdr(viewerLogin.signedToken, 52) }), idCtx(id))).status, 200);
  assert.equal((await thesisByIdRoute.DELETE(req(`/api/theses/${id}`, { method: 'DELETE', headers: hdr(viewerLogin.signedToken, 52) }), idCtx(id))).status, 403);
  assert.equal((await thesesRoute.POST(req('/api/theses', { method: 'POST', headers: hdr(viewerLogin.signedToken, 52), body: { action: 'clone_reference' } }))).status, 403);
  void viewer;
});

/* ------------------------ 7. Trust Centre and health ------------------------- */

test('SEC-11. Security & Trust Centre only claims controls that are implemented and tested', async () => {
  const res = await postureRoute.GET(req('/api/security-posture', { headers: ip(60) }));
  assert.equal(res.status, 200);
  const json = await res.json();
  const byId = Object.fromEntries(json.controls.map((c) => [c.id, c]));
  for (const id of ['ctrl_public_demo_access', 'ctrl_visitor_session_isolation', 'ctrl_route_policy', 'ctrl_csrf', 'ctrl_rbac']) {
    assert.equal(byId[id].status, 'implemented', id);
    assert.match(byId[id].verificationBasis, /security-remediation\.test\.mjs/, `${id} must cite its test`);
  }
  assert.notEqual(byId.ctrl_tenant_isolation.status, 'implemented', 'no database RLS: must not be reported as fully implemented');
  assert.equal(byId.ctrl_rate_limit.status, 'partial', 'shared limiter needs PostgreSQL; local runtime must say partial');
  assert.notEqual(byId.ctrl_audit_logging.status, 'implemented');
  assert.equal(byId.ctrl_sso_retention.status, 'unconfigured');
  assert.ok(!JSON.stringify(json).includes('org_guest'), 'the retired shared guest org must not be described');
  assert.ok(!JSON.stringify(json).includes(process.env.AUTH_SECRET));
});

test('SEC-12. Public health reveals no secret-presence flags or internals', async () => {
  const res = await healthRoute.GET(req('/api/health', { headers: ip(61) }));
  const text = await res.text();
  assert.ok(!text.includes(process.env.AUTH_SECRET));
  const json = JSON.parse(text);
  for (const k of ['authSecretConfigured', 'openRouterConfigured', 'geminiDirectConfigured', 'gatewayUsage', 'registeredHandlers']) {
    assert.equal(json[k], undefined, k);
  }
  assert.equal(json.databaseStatus.appliedMigrations, undefined);
});
