// Per-organisation Sauce workspace: firm profile, custom screening weights, PLAY scores and kill-criteria inputs.
import { getDomainRecord, insertSingleAuditLogRow, upsertDomainRecord } from '../../platform/store';
import type { RequestPrincipal } from '../../platform/types';
import { PLAY_TESTS, SCREEN_CRITERIA, type KillInputs, type PlayGates, type PlayScores } from './lens';

export const SAUCE_RECORD_TYPE = 'sauce_workspace';
const MAX_COMPANIES = 300;

export interface SauceWorkspace {
  firm: 'sauce' | null;
  weights?: Record<string, number>;
  play: Record<string, { scores: PlayScores; gates: PlayGates }>;
  kill: Record<string, KillInputs>;
  version?: number;
  lastEditedBy?: string;
  lastEditedByName?: string;
  updatedAt?: string;
}
export const emptyWorkspace = (): SauceWorkspace => ({ firm: null, play: {}, kill: {}, version: 0 });

export async function getWorkspace(principal: RequestPrincipal): Promise<SauceWorkspace> {
  const row = await getDomainRecord<SauceWorkspace>(principal, SAUCE_RECORD_TYPE, 'org');
  const p = row?.payload;
  return {
    firm: p?.firm === 'sauce' ? 'sauce' : null,
    weights: p?.weights,
    play: p?.play ?? {},
    kill: p?.kill ?? {},
    version: row?.version ?? p?.version ?? 0,
    lastEditedBy: p?.lastEditedBy,
    lastEditedByName: p?.lastEditedByName,
    updatedAt: p?.updatedAt ?? row?.updatedAt,
  };
}

const num = (v: unknown, lo: number, hi: number): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : undefined;
const bool = (v: unknown): boolean | undefined => (typeof v === 'boolean' ? v : undefined);
const safeKey = (k: string) => /^[A-Za-z0-9 _.:'&-]{1,80}$/.test(k);

export type WorkspaceAction =
  | { action: 'set_firm'; firm: 'sauce' | null }
  | { action: 'set_weights'; weights: Record<string, number> }
  | { action: 'set_play'; company: string; scores: Record<string, unknown>; gates: Record<string, unknown> }
  | { action: 'set_kill'; company: string; inputs: Record<string, unknown> };

/** Validates and applies one change. Throws on bad input so nothing malformed is stored. */
export function applyWorkspaceAction(ws: SauceWorkspace, act: WorkspaceAction): SauceWorkspace {
  const next: SauceWorkspace = JSON.parse(JSON.stringify(ws));
  switch (act.action) {
    case 'set_firm':
      if (act.firm !== 'sauce' && act.firm !== null) throw new Error('Unknown firm profile.');
      next.firm = act.firm;
      return next;
    case 'set_weights': {
      const w: Record<string, number> = {};
      for (const c of SCREEN_CRITERIA) {
        const v = num(act.weights?.[c.key], 0, 100);
        if (v === undefined) throw new Error(`Weight ${c.key} must be a number from 0 to 100.`);
        w[c.key] = v;
      }
      next.weights = w;
      return next;
    }
    case 'set_play': {
      if (!safeKey(act.company)) throw new Error('Invalid company name.');
      if (!(act.company in next.play) && Object.keys(next.play).length >= MAX_COMPANIES) throw new Error('Company limit reached.');
      const scores: PlayScores = {};
      for (const t of PLAY_TESTS) {
        const v = act.scores?.[t.key];
        if (v === undefined || v === null) continue;
        if (v !== 0 && v !== 1 && v !== 2) throw new Error(`Score for ${t.label} must be 0, 1 or 2.`);
        scores[t.key] = v;
      }
      next.play[act.company] = { scores, gates: { marginAndPayback: bool(act.gates?.marginAndPayback), mostlyIndia: bool(act.gates?.mostlyIndia) } };
      return next;
    }
    case 'set_kill': {
      if (!safeKey(act.company)) throw new Error('Invalid company name.');
      if (!(act.company in next.kill) && Object.keys(next.kill).length >= MAX_COMPANIES) throw new Error('Company limit reached.');
      const i = act.inputs ?? {};
      next.kill[act.company] = {
        recallPct: num(i.recallPct, 0, 100), ordersPerCustomer12m: num(i.ordersPerCustomer12m, 0, 100),
        paybackMonths: num(i.paybackMonths, 0, 240), grossMarginPct: num(i.grossMarginPct, -100, 100),
        mostlyTrading: bool(i.mostlyTrading), valuationCr: num(i.valuationCr, 0, 1_000_000), repeatProven: bool(i.repeatProven),
      };
      return next;
    }
    default:
      throw new Error('Unknown workspace action.');
  }
}

export async function saveWorkspace(
  principal: RequestPrincipal,
  ws: SauceWorkspace,
  opts?: { expectedVersion?: number; actionName?: string }
): Promise<SauceWorkspace> {
  const now = new Date().toISOString();
  const payload: SauceWorkspace = {
    ...ws,
    lastEditedBy: principal.email || principal.userId,
    lastEditedByName: principal.displayName || principal.email || 'Analyst',
    updatedAt: now,
  };
  const row = await upsertDomainRecord<SauceWorkspace>(
    principal,
    SAUCE_RECORD_TYPE,
    'org',
    payload,
    undefined,
    typeof opts?.expectedVersion === 'number' && opts.expectedVersion > 0
      ? { expectedVersion: opts.expectedVersion }
      : undefined
  );
  await insertSingleAuditLogRow({
    orgId: principal.orgId,
    actorId: principal.userId,
    actorRole: principal.role,
    action: `sauce_workspace.${opts?.actionName || 'updated'}`,
    resourceType: 'sauce_workspace',
    resourceId: 'org',
    details: { firm: payload.firm, version: row.version },
  }).catch(() => {});
  return { ...row.payload, version: row.version };
}
