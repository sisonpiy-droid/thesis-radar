// ThesisRadar — Multi-Thesis Versioning, Natural-Language Compiler & Thesis Critique Agent
// Translates natural-language investment theses into inspectable, editable rules
// distinguishing Mandatory Criteria, Preferences, and Exploratory Hypotheses.
// NEVER silently mutates a fund mandate — critiques are strictly advisory until explicit human confirmation.

import crypto from 'node:crypto';
import type { SourcingMandate, SourcingStage } from './types';

export type ThesisRuleCategory = 'mandatory' | 'preference' | 'exploratory';

export type ThesisRuleField =
  | 'stage'
  | 'geography'
  | 'sector'
  | 'business_model'
  | 'traction'
  | 'founder_profile'
  | 'check_size'
  | 'exclusion'
  | 'signal'
  | 'hypothesis';

export interface CompiledThesisRule {
  id: string;
  category: ThesisRuleCategory;
  field: ThesisRuleField;
  operator: 'include' | 'exclude' | 'min' | 'max' | 'prefer' | 'explore';
  value: string;
  measurable: boolean;
  rationale: string;
  sourcePhrase?: string;
}

export interface CompiledThesisRuleset {
  mandatoryCriteria: CompiledThesisRule[];
  preferences: CompiledThesisRule[];
  exploratoryHypotheses: CompiledThesisRule[];
  stages: SourcingStage[];
  geographies: string[];
  sectors: string[];
  businessModels: string[];
  exclusions: string[];
  positiveSignals: string[];
  checkSizeRange?: string;
}

export type ThesisCritiqueSeverity = 'critical' | 'warning' | 'info';

export type ThesisCritiqueIssueType =
  | 'overly_broad'
  | 'contradictory_criteria'
  | 'unmeasurable_assumption'
  | 'sector_concentration'
  | 'missing_business_model'
  | 'missing_anti_thesis'
  | 'stage_check_mismatch';

export interface ThesisCritiqueIssue {
  id: string;
  type: ThesisCritiqueIssueType;
  severity: ThesisCritiqueSeverity;
  title: string;
  detail: string;
  suggestion: string;
  affectedRuleIds: string[];
}

export interface ThesisCritiqueReport {
  healthScore: number; // 0-100
  verdict: 'institutional_ready' | 'needs_refinement' | 'contradictory_mandate';
  issues: ThesisCritiqueIssue[];
  strengths: string[];
  autoMutated: false;
  advisoryNotice: string;
}

export interface ThesisVersionDiff {
  fromVersion: number;
  toVersion: number;
  addedRules: CompiledThesisRule[];
  removedRules: CompiledThesisRule[];
  modifiedFields: Array<{ field: string; before: string; after: string }>;
  summary: string;
}

export interface ThesisVersionRecord {
  id: string;
  thesisKey: string;
  version: number;
  title: string;
  naturalLanguageThesis: string;
  compiledRules: CompiledThesisRuleset;
  critique: ThesisCritiqueReport;
  diffFromPrevious?: ThesisVersionDiff;
  createdBy: string;
  createdAt: string;
  confirmedByUser: boolean;
  status: 'active' | 'archived';
}

const STAGE_PATTERNS: Array<{ stage: SourcingStage; regex: RegExp }> = [
  { stage: 'Pre-Seed', regex: /\b(pre[-\s]?seed|idea[-\s]?stage|inception)\b/i },
  { stage: 'Seed', regex: /\b(?<!pre[-\s])seed\b/i },
  { stage: 'Series A', regex: /\bseries\s*a\b/i },
  { stage: 'Series B', regex: /\bseries\s*b\b/i },
];

const GEO_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'US', regex: /\b(u\.?s\.?a?\.?|united states|north america|silicon valley|san francisco|nyc)\b/i },
  { label: 'India', regex: /\b(india|indian|bengaluru|bangalore|mumbai|delhi|hyderabad)\b/i },
  { label: 'Europe', regex: /\b(europe|european|\beu\b|uk|london|berlin|paris)\b/i },
  { label: 'Southeast Asia', regex: /\b(southeast asia|\bsea\b|singapore|indonesia)\b/i },
  { label: 'Global', regex: /\b(global|globally|worldwide|remote[-\s]?first)\b/i },
];

const SECTOR_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'AI Infrastructure', regex: /\b(ai infra|ai infrastructure|agentic|inference|microvm|sandbox|telemetry|observability|evals?|llm ops|gpu|mlops)\b/i },
  { label: 'Vertical AI & Workflows', regex: /\b(vertical ai|workflow|voice agent|automation|copilot|enterprise ai)\b/i },
  { label: 'Healthcare & Bio', regex: /\b(healthcare|clinical|ehr|hipaa|biotech|computational bio|protein|pharma|claims|prior[- ]auth)\b/i },
  { label: 'Fintech & Compliance', regex: /\b(fintech|payments?|banking|insurance|insurtech|regtech|compliance|underwriting|treasury)\b/i },
  { label: 'Developer Tools', regex: /\b(devtools|developer tools?|open[- ]source|sdk|cli|database|postgres|compiler|rust|kubernetes)\b/i },
  { label: 'Logistics & Supply Chain', regex: /\b(logistics|supply chain|freight|manufacturing|industrial|robotics)\b/i },
  { label: 'Consumer & Quick-Commerce', regex: /\b(consumer|fmcg|d2c|quick[- ]commerce|blinkit|zepto|retail|brand|nutrition|beverage)\b/i },
  { label: 'Cybersecurity', regex: /\b(cybersecurity|security|soc\s*2|zero[- ]trust|iam|devsecops)\b/i },
  { label: 'Climate & Energy', regex: /\b(climate|energy|grid|battery|carbon|decarbonization|solar)\b/i },
  { label: 'Deep Tech & Hardware', regex: /\b(deep\s*tech|hardware|semiconductor|silicon|photonics|aerospace|defense|robotics)\b/i },
  { label: 'Crypto & Web3', regex: /\b(crypto|web3|blockchain|defi|tokenomics|memecoin)\b/i },
];

const BUSINESS_MODEL_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'B2B SaaS', regex: /\b(b2b\s*saas|enterprise\s*saas|saas|annual\s*contract|acv|subscription|recurring revenue)\b/i },
  { label: 'Usage-Based / API', regex: /\b(usage[- ]based|consumption[- ]based|api[- ]first|per[- ]minute|per[- ]call|metered)\b/i },
  { label: 'Open-Core / Self-Hosted', regex: /\b(open[- ]core|open[- ]source.*enterprise|self[- ]host(ed|ing)|dedicated vpc)\b/i },
  { label: 'Repeat Consumable / FMCG', regex: /\b(repeat\s*(consumption|purchase|order)|consumable|refill|gross margin|unit economics)\b/i },
  { label: 'Outcome / Take-Rate Pricing', regex: /\b(outcome[- ]based|per[- ]recovered|take[- ]rate|marketplace|transactional|gmv)\b/i },
  { label: 'Hardware + Software', regex: /\b(hardware[- ]enabled|raas|robotics[- ]as[- ]a[- ]service|device\s*\+\s*subscription)\b/i },
];

const UNMEASURABLE_PHRASES: Array<{ phrase: string; regex: RegExp; proxySuggestion: string }> = [
  {
    phrase: 'world-class',
    regex: /\bworld[- ]class\b/i,
    proxySuggestion: 'Specify measurable pedigree proxies (e.g., shipped production systems at scale, prior exits, or peer-reviewed benchmarks).',
  },
  {
    phrase: 'visionary',
    regex: /\bvisionary\b/i,
    proxySuggestion: 'Replace with observable founder traits (e.g., domain tenure >= 4 years, prior staff/principal role, or proprietary customer discovery).',
  },
  {
    phrase: 'disruptive / revolutionary',
    regex: /\b(disruptive|revolutionary|game[- ]changing|paradigm[- ]shifting)\b/i,
    proxySuggestion: 'Define concrete advantage metrics (e.g., >= 3x latency reduction, >= 40% cost cut, or audited workflow SLA).',
  },
  {
    phrase: '10x / best-in-class',
    regex: /\b(10x|best[- ]in[- ]class|top[- ]tier\s+only|rockstar|superstar)\b/i,
    proxySuggestion: 'Replace subjective labels with verifiable thresholds (e.g., NRR > 120%, commit velocity, or organic developer adoption).',
  },
  {
    phrase: 'passionate / great culture',
    regex: /\b(passionate|great culture|strong dna|gritty|hustle)\b/i,
    proxySuggestion: 'Focus screening rules on inspectable execution artifacts (shipping cadence, customer retention, hiring density).',
  },
  {
    phrase: 'massive / huge market',
    regex: /\b(massive\s+(market|tam)|huge\s+(market|tam|opportunity)|trillion[- ]dollar)\b/i,
    proxySuggestion: 'Anchor market sizing to concrete buyer budget line items and ACV × serviceable account counts.',
  },
];

const EXCLUSION_CONCEPTS: Array<{ label: string; regex: RegExp }> = [
  { label: 'crypto token', regex: /\b(crypto|crypto token|web3|defi|memecoin|tokenomics|nft)\b/i },
  { label: 'generic chatbot wrapper', regex: /\b(chatbot wrapper|gpt wrapper|thin wrapper|generic wrapper|ai wrapper)\b/i },
  { label: 'prompt marketplace', regex: /\b(prompt marketplace|prompt pack)\b/i },
  { label: 'consulting / services agency', regex: /\b(agency|consulting|services shop|staff augmentation|dev shop|no[- ]code agency)\b/i },
  { label: 'dropshipping / white-label', regex: /\b(dropshipping|white[- ]label|reseller)\b/i },
  { label: 'consumer / B2C', regex: /\b(b2c|consumer apps?|social media apps?|consumer social)\b/i },
  { label: 'hardware / capex heavy', regex: /\b(hardware|capex[- ]heavy|physical manufacturing|semiconductors?)\b/i },
  { label: 'B2B SaaS', regex: /\b(b2b\s*saas|traditional saas|saas)\b/i },
  { label: 'gambling / adult', regex: /\b(gambling|betting|casino)\b/i },
  { label: 'AI / LLM', regex: /\b(ai startups?|llm|artificial intelligence)\b/i },
];

const BROAD_CATCHALL_REGEX =
  /\b(any\s+(sector|industry|stage|founder|company|market)|all\s+(sectors|industries|stages)|everything\s+ai|sector[- ]agnostic|stage[- ]agnostic|invest\s+in\s+great\s+founders\s+everywhere)\b/i;

function makeRuleId(prefix: string, idx: number, value: string): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${prefix}|${value.toLowerCase()}`)
    .digest('hex')
    .slice(0, 6);
  return `${prefix}_${idx}_${hash}`;
}

function splitIntoClauses(text: string): string[] {
  return text
    .split(/(?:[.!?\n;]+|\b(?:however|but|while|whereas)\b)/i)
    .map((c) => c.trim())
    .filter((c) => c.length >= 3);
}

function parseDollarMillions(text: string): number[] {
  const values: number[] = [];
  const regex = /\$\s*(\d+(?:\.\d+)?)\s*(k|m|b)\b/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const raw = Number(match[1]);
    const unit = match[2].toLowerCase();
    if (!Number.isFinite(raw)) continue;
    if (unit === 'k') values.push(raw / 1000);
    else if (unit === 'm') values.push(raw);
    else if (unit === 'b') values.push(raw * 1000);
  }
  return values;
}

export function compileNaturalLanguageThesis(input: {
  title?: string;
  naturalLanguageThesis: string;
  existingOverrides?: Partial<CompiledThesisRuleset>;
}): CompiledThesisRuleset {
  const text = (input.naturalLanguageThesis || '').trim();
  const fullText = `${input.title ?? ''} ${text}`.trim();
  const clauses = splitIntoClauses(text);

  const mandatoryCriteria: CompiledThesisRule[] = [];
  const preferences: CompiledThesisRule[] = [];
  const exploratoryHypotheses: CompiledThesisRule[] = [];

  const stagesSet = new Set<SourcingStage>();
  const geosSet = new Set<string>();
  const sectorsSet = new Set<string>();
  const businessModelsSet = new Set<string>();
  const exclusionsSet = new Set<string>();
  const positiveSignalsSet = new Set<string>();
  let checkSizeRange: string | undefined;

  let ruleCounter = 1;

  for (const clause of clauses) {
    const isExclusionClause =
      /\b(no\s+|never\s+|avoid\s+|exclude\s+|excluding\s+|anti[- ]thesis|hard\s+pass|won['’]t\s+invest|do\s+not\s+invest|not\s+interested\s+in|zero\s+tolerance)\b/i.test(
        clause
      );
    const isExploratoryClause =
      /\b(explor(e|ing|atory)|hypothes(is|es)|contrarian|pre[- ]consensus|watching|experiment(al|ing)?|emerging\s+bet|curious\s+about|monitor(ing)?|wild[- ]card|non[- ]consensus)\b/i.test(
        clause
      );
    const isPreferenceClause =
      !isExploratoryClause &&
      /\b(prefer|ideally|bonus|favor|favour|nice\s+to\s+have|lean\s+toward|prioriti[sz]e|plus\s+if)\b/i.test(
        clause
      );

    if (isExclusionClause) {
      const afterTriggerMatch =
        /\b(?:no|never|avoid|exclude|excluding|anti[- ]thesis:?|hard\s+pass(?:\s+on)?|do\s+not\s+invest\s+in|not\s+interested\s+in)\s+(.+)$/i.exec(
          clause
        );
      const exclusionTarget = afterTriggerMatch ? afterTriggerMatch[1] : clause;

      let matchedKnownExcl = false;
      for (const ex of EXCLUSION_CONCEPTS) {
        if (ex.regex.test(exclusionTarget)) {
          matchedKnownExcl = true;
          if (!exclusionsSet.has(ex.label)) {
            exclusionsSet.add(ex.label);
            mandatoryCriteria.push({
              id: makeRuleId('excl', ruleCounter++, ex.label),
              category: 'mandatory',
              field: 'exclusion',
              operator: 'exclude',
              value: ex.label,
              measurable: true,
              rationale: 'Explicit anti-thesis exclusion extracted from investment mandate.',
              sourcePhrase: clause.slice(0, 140),
            });
          }
        }
      }

      if (!matchedKnownExcl && exclusionTarget.trim().length >= 3) {
        const cleanedPieces = exclusionTarget
          .split(/,|\/|\bor\b|\band\b/i)
          .map((p) => p.trim().replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, ''))
          .filter((p) => p.length >= 3 && p.length <= 48)
          .slice(0, 4);
        for (const piece of cleanedPieces) {
          if (!exclusionsSet.has(piece.toLowerCase())) {
            exclusionsSet.add(piece.toLowerCase());
            mandatoryCriteria.push({
              id: makeRuleId('excl', ruleCounter++, piece),
              category: 'mandatory',
              field: 'exclusion',
              operator: 'exclude',
              value: piece,
              measurable: true,
              rationale: 'Custom anti-thesis exclusion parsed from mandate language.',
              sourcePhrase: clause.slice(0, 140),
            });
          }
        }
      }

      const beforeTrigger = afterTriggerMatch
        ? clause.slice(0, afterTriggerMatch.index).trim()
        : '';
      if (beforeTrigger.length < 10) {
        continue;
      }
    }

    const checkMatch =
      /(?:check(?:s|\s+size)?|ticket(?:s|\s+size)?|invest(?:ing)?)\s*(?:of|around|between|:)?\s*((?:\$|₹|€|£)\s*[\d.]+\s*(?:k|m|cr|l)?(?:\s*(?:to|-|–|—)\s*(?:\$|₹|€|£)?\s*[\d.]+\s*(?:k|m|cr|l)?)?)/i.exec(
        clause
      );
    if (checkMatch?.[1] && !checkSizeRange) {
      checkSizeRange = checkMatch[1].trim();
      mandatoryCriteria.push({
        id: makeRuleId('chk', ruleCounter++, checkSizeRange),
        category: isPreferenceClause ? 'preference' : 'mandatory',
        field: 'check_size',
        operator: 'include',
        value: checkSizeRange,
        measurable: true,
        rationale: 'Target investment check size constraint.',
        sourcePhrase: clause.slice(0, 140),
      });
    }

    for (const sp of STAGE_PATTERNS) {
      if (sp.regex.test(clause) && !stagesSet.has(sp.stage)) {
        stagesSet.add(sp.stage);
        const cat: ThesisRuleCategory = isExploratoryClause
          ? 'exploratory'
          : isPreferenceClause
            ? 'preference'
            : 'mandatory';
        const targetArr =
          cat === 'mandatory'
            ? mandatoryCriteria
            : cat === 'preference'
              ? preferences
              : exploratoryHypotheses;
        targetArr.push({
          id: makeRuleId('stg', ruleCounter++, sp.stage),
          category: cat,
          field: 'stage',
          operator: cat === 'exploratory' ? 'explore' : cat === 'preference' ? 'prefer' : 'include',
          value: sp.stage,
          measurable: true,
          rationale: `Target financing stage (${sp.stage}).`,
          sourcePhrase: clause.slice(0, 140),
        });
      }
    }

    for (const gp of GEO_PATTERNS) {
      if (gp.regex.test(clause) && !geosSet.has(gp.label)) {
        geosSet.add(gp.label);
        const cat: ThesisRuleCategory = isExploratoryClause
          ? 'exploratory'
          : isPreferenceClause
            ? 'preference'
            : 'mandatory';
        const targetArr =
          cat === 'mandatory'
            ? mandatoryCriteria
            : cat === 'preference'
              ? preferences
              : exploratoryHypotheses;
        targetArr.push({
          id: makeRuleId('geo', ruleCounter++, gp.label),
          category: cat,
          field: 'geography',
          operator: cat === 'exploratory' ? 'explore' : cat === 'preference' ? 'prefer' : 'include',
          value: gp.label,
          measurable: true,
          rationale: `Geographic sourcing scope (${gp.label}).`,
          sourcePhrase: clause.slice(0, 140),
        });
      }
    }

    for (const sec of SECTOR_PATTERNS) {
      if (sec.regex.test(clause) && !sectorsSet.has(sec.label)) {
        sectorsSet.add(sec.label);
        const cat: ThesisRuleCategory = isExploratoryClause
          ? 'exploratory'
          : isPreferenceClause
            ? 'preference'
            : 'mandatory';
        const targetArr =
          cat === 'mandatory'
            ? mandatoryCriteria
            : cat === 'preference'
              ? preferences
              : exploratoryHypotheses;
        targetArr.push({
          id: makeRuleId('sec', ruleCounter++, sec.label),
          category: cat,
          field: 'sector',
          operator: cat === 'exploratory' ? 'explore' : cat === 'preference' ? 'prefer' : 'include',
          value: sec.label,
          measurable: true,
          rationale: `Sector focus vector (${sec.label}).`,
          sourcePhrase: clause.slice(0, 140),
        });
      }
    }

    for (const bm of BUSINESS_MODEL_PATTERNS) {
      if (bm.regex.test(clause) && !businessModelsSet.has(bm.label)) {
        businessModelsSet.add(bm.label);
        const cat: ThesisRuleCategory = isExploratoryClause
          ? 'exploratory'
          : isPreferenceClause
            ? 'preference'
            : 'mandatory';
        const targetArr =
          cat === 'mandatory'
            ? mandatoryCriteria
            : cat === 'preference'
              ? preferences
              : exploratoryHypotheses;
        targetArr.push({
          id: makeRuleId('bm', ruleCounter++, bm.label),
          category: cat,
          field: 'business_model',
          operator: cat === 'exploratory' ? 'explore' : cat === 'preference' ? 'prefer' : 'include',
          value: bm.label,
          measurable: true,
          rationale: `Commercial business-model constraint (${bm.label}).`,
          sourcePhrase: clause.slice(0, 140),
        });
      }
    }

    const tractionMatch =
      /((?:>=|at least|minimum|min|over|\+)\s*(?:\$|₹)\s*[\d.]+\s*(?:k|m|cr|l)\s*(?:arr|mrr|gmv|revenue)|(?:\$|₹)\s*[\d.]+\s*(?:k|m|cr|l)\+?\s*(?:arr|mrr|gmv|revenue)|\d+%\+?\s*(?:nrr|repeat|gross margin|retention)|paid\s+enterprise\s+pilots?|zero[- ]revenue\s+stealth|pre[- ]revenue)/i.exec(
        clause
      );
    if (tractionMatch?.[1]) {
      const val = tractionMatch[1].trim();
      positiveSignalsSet.add(val.toLowerCase());
      const cat: ThesisRuleCategory = isPreferenceClause ? 'preference' : 'mandatory';
      const targetArr = cat === 'mandatory' ? mandatoryCriteria : preferences;
      targetArr.push({
        id: makeRuleId('trc', ruleCounter++, val),
        category: cat,
        field: 'traction',
        operator: 'min',
        value: val,
        measurable: true,
        rationale: 'Quantified traction or commercialization bar.',
        sourcePhrase: clause.slice(0, 140),
      });
    }

    const founderMatch =
      /(technical founders?|repeat founders?|exited founders?|ex-[a-z0-9/,\s-]+(?:engineers?|leads?|founders?|scientists?)|staff\s+engineers?|domain\s+operators?|research\s+scientists?)/i.exec(
        clause
      );
    if (founderMatch?.[1]) {
      const val = founderMatch[1].trim();
      positiveSignalsSet.add(val.toLowerCase());
      const cat: ThesisRuleCategory = isExploratoryClause
        ? 'exploratory'
        : /\b(must|only|mandatory|require)\b/i.test(clause)
          ? 'mandatory'
          : 'preference';
      const targetArr =
        cat === 'mandatory'
          ? mandatoryCriteria
          : cat === 'preference'
            ? preferences
            : exploratoryHypotheses;
      targetArr.push({
        id: makeRuleId('fnd', ruleCounter++, val),
        category: cat,
        field: 'founder_profile',
        operator: cat === 'mandatory' ? 'include' : cat === 'exploratory' ? 'explore' : 'prefer',
        value: val,
        measurable: true,
        rationale: 'Founder archetype signal.',
        sourcePhrase: clause.slice(0, 140),
      });
    }

    if (isExploratoryClause) {
      const hasMeasurableAnchor =
        /(\d+%|\$\d|github|commits?|pilots?|soc\s*2|hipaa|arr|nrr|latency|patents?|publications?|hiring)/i.test(
          clause
        );
      exploratoryHypotheses.push({
        id: makeRuleId('hyp', ruleCounter++, clause.slice(0, 40)),
        category: 'exploratory',
        field: 'hypothesis',
        operator: 'explore',
        value: clause.slice(0, 140),
        measurable: hasMeasurableAnchor,
        rationale:
          'Exploratory / pre-consensus hypothesis lane (monitored separately from strict mandate match).',
        sourcePhrase: clause.slice(0, 140),
      });
    }

    for (const unm of UNMEASURABLE_PHRASES) {
      if (unm.regex.test(clause)) {
        preferences.push({
          id: makeRuleId('unm', ruleCounter++, unm.phrase),
          category: 'preference',
          field: 'signal',
          operator: 'prefer',
          value: `Subjective criterion: "${unm.phrase}"`,
          measurable: false,
          rationale: 'Extracted subjective phrase lacking an objective measurement proxy.',
          sourcePhrase: clause.slice(0, 140),
        });
      }
    }
  }

  const signalKeywords = [
    'deterministic',
    'regulated',
    'enterprise',
    'open-source',
    'api',
    'sdk',
    'compliance',
    'telemetry',
    'voice agent',
    'proprietary data',
    'quick-commerce',
    'stealth',
    'github velocity',
    'hipaa',
    'soc2',
  ];
  const lowerFull = fullText.toLowerCase();
  for (const kw of signalKeywords) {
    if (lowerFull.includes(kw)) positiveSignalsSet.add(kw);
  }

  const compiled: CompiledThesisRuleset = {
    mandatoryCriteria,
    preferences,
    exploratoryHypotheses,
    stages: Array.from(stagesSet),
    geographies: Array.from(geosSet),
    sectors: Array.from(sectorsSet),
    businessModels: Array.from(businessModelsSet),
    exclusions: Array.from(exclusionsSet),
    positiveSignals: Array.from(positiveSignalsSet),
    checkSizeRange,
  };

  if (input.existingOverrides) {
    return {
      ...compiled,
      ...input.existingOverrides,
      mandatoryCriteria: input.existingOverrides.mandatoryCriteria ?? compiled.mandatoryCriteria,
      preferences: input.existingOverrides.preferences ?? compiled.preferences,
      exploratoryHypotheses:
        input.existingOverrides.exploratoryHypotheses ?? compiled.exploratoryHypotheses,
    };
  }

  return compiled;
}

/**
 * Thesis Critique Agent:
 * Audits compiled rules & natural language thesis for contradictions, over-broadness,
 * unmeasurable assumptions, sector concentration, missing business-model constraints,
 * and stage/check-size mismatches. NEVER mutates the user's mandate.
 */
export function critiqueThesis(input: {
  title?: string;
  naturalLanguageThesis: string;
  compiledRules: CompiledThesisRuleset;
}): ThesisCritiqueReport {
  const issues: ThesisCritiqueIssue[] = [];
  const strengths: string[] = [];
  const { compiledRules, naturalLanguageThesis } = input;
  const textLower = `${input.title ?? ''} ${naturalLanguageThesis}`.toLowerCase();
  const allRules = [
    ...compiledRules.mandatoryCriteria,
    ...compiledRules.preferences,
    ...compiledRules.exploratoryHypotheses,
  ];

  // 1. Contradictory criteria detection
  const exclusionRules = compiledRules.mandatoryCriteria.filter((r) => r.field === 'exclusion');
  const inclusionRules = [
    ...compiledRules.mandatoryCriteria.filter((r) => r.field !== 'exclusion'),
    ...compiledRules.preferences,
  ];

  const contradictionPairsChecked = new Set<string>();
  for (const excl of exclusionRules) {
    const exVal = excl.value.toLowerCase();
    for (const incl of inclusionRules) {
      const inVal = incl.value.toLowerCase();
      const overlapDirect =
        (exVal.includes('saas') && inVal.includes('saas')) ||
        (exVal.includes('crypto') && inVal.includes('crypto')) ||
        (exVal.includes('hardware') &&
          (inVal.includes('hardware') ||
            inVal.includes('deep tech') ||
            inVal.includes('robotics'))) ||
        (exVal.includes('consumer') && inVal.includes('consumer')) ||
        (exVal.includes('ai') && (inVal.includes('ai ') || inVal.includes(' ai') || inVal === 'ai')) ||
        (exVal.length >= 4 && (inVal.includes(exVal) || exVal.includes(inVal)));

      if (overlapDirect) {
        const pairKey = [excl.id, incl.id].sort().join('::');
        if (!contradictionPairsChecked.has(pairKey)) {
          contradictionPairsChecked.add(pairKey);
          issues.push({
            id: `crit_contra_${issues.length + 1}`,
            type: 'contradictory_criteria',
            severity: 'critical',
            title: `Contradictory inclusion vs. exclusion: "${incl.value}" vs. exclude "${excl.value}"`,
            detail: `The mandate requires or favors "${incl.value}" while simultaneously excluding "${excl.value}". This creates an impossible or erratic screening boundary.`,
            suggestion: `Clarify the exact sub-category to exclude (e.g., exclude "thin chatbot wrappers" instead of all "AI", or remove one of the conflicting clauses).`,
            affectedRuleIds: [incl.id, excl.id],
          });
        }
      }
    }
  }

  // Stage vs traction / revenue contradiction
  const arrAmountsM = parseDollarMillions(
    compiledRules.mandatoryCriteria
      .filter((r) => r.field === 'traction')
      .map((r) => r.value)
      .join(' ') ||
      (naturalLanguageThesis.match(/[^.;\n]*(?:arr|mrr|revenue)[^.;\n]*/gi) ?? []).join(' ')
  );
  const maxRequiredArrM = arrAmountsM.length > 0 ? Math.max(...arrAmountsM) : 0;
  const onlyPreSeed =
    compiledRules.stages.length > 0 && compiledRules.stages.every((s) => s === 'Pre-Seed');

  if (onlyPreSeed && maxRequiredArrM >= 3) {
    issues.push({
      id: `crit_stage_arr_${issues.length + 1}`,
      type: 'contradictory_criteria',
      severity: 'critical',
      title: `Stage vs. traction contradiction: Pre-Seed paired with $${maxRequiredArrM}M+ revenue requirement`,
      detail: `Mandate restricts deals to Pre-Seed while demanding $${maxRequiredArrM}M+ ARR/revenue, which is characteristic of Series A/B companies and will reject genuine Pre-Seed startups.`,
      suggestion: `Either widen stage focus to Series A/B or replace the ARR gate with Pre-Seed milestones (design partners, shipping velocity, founder-market depth).`,
      affectedRuleIds: compiledRules.mandatoryCriteria
        .filter((r) => r.field === 'stage' || r.field === 'traction')
        .map((r) => r.id),
    });
  }

  if (/\b(pre[- ]revenue|zero[- ]revenue)\b/i.test(textLower) && maxRequiredArrM >= 1) {
    issues.push({
      id: `crit_prerev_arr_${issues.length + 1}`,
      type: 'contradictory_criteria',
      severity: 'critical',
      title: 'Contradictory revenue bar: mandates both pre-revenue and $1M+ ARR',
      detail:
        'The thesis simultaneously calls for pre-revenue/zero-revenue companies and a $1M+ ARR threshold.',
      suggestion:
        'Split these into separate Mandatory vs. Exploratory lanes or separate Fund Workspaces.',
      affectedRuleIds: compiledRules.mandatoryCriteria
        .filter((r) => r.field === 'traction')
        .map((r) => r.id),
    });
  }

  if (compiledRules.checkSizeRange) {
    const checkM = parseDollarMillions(compiledRules.checkSizeRange);
    const maxCheckM = checkM.length > 0 ? Math.max(...checkM) : 0;
    if (onlyPreSeed && maxCheckM >= 10) {
      issues.push({
        id: `crit_chk_${issues.length + 1}`,
        type: 'stage_check_mismatch',
        severity: 'warning',
        title: `Check size (${compiledRules.checkSizeRange}) is atypically large for Pre-Seed`,
        detail: `A $${maxCheckM}M check exceeds typical Pre-Seed round sizes and can mis-rank early technical teams.`,
        suggestion:
          'Verify whether stageFocus should include Seed / Series A or adjust target check range.',
        affectedRuleIds: compiledRules.mandatoryCriteria
          .filter((r) => r.field === 'check_size' || r.field === 'stage')
          .map((r) => r.id),
      });
    }
  }

  // 2. Overly broad definition check
  const wordCount = naturalLanguageThesis.trim().split(/\s+/).filter(Boolean).length;
  const isCatchall = BROAD_CATCHALL_REGEX.test(naturalLanguageThesis);
  const tooManySectorsNoExcl =
    compiledRules.sectors.length >= 5 && compiledRules.exclusions.length === 0;
  const tooFewConstraints =
    compiledRules.mandatoryCriteria.length < 2 && compiledRules.sectors.length === 0;

  if (isCatchall || tooManySectorsNoExcl || tooFewConstraints || wordCount < 10) {
    issues.push({
      id: `crit_broad_${issues.length + 1}`,
      type: 'overly_broad',
      severity: isCatchall || tooFewConstraints ? 'critical' : 'warning',
      title: 'Overly broad mandate definition reduces sourcing precision',
      detail: isCatchall
        ? 'Thesis uses generic catch-all framing ("any sector/stage/founder") that cannot differentiate signal from noise.'
        : tooManySectorsNoExcl
          ? `Mandate spans ${compiledRules.sectors.length} broad sectors without anti-thesis exclusions, causing high false-positive noise.`
          : 'Too few concrete mandatory constraints (stage, geography, sector, or exclusion criteria) to filter candidates reliably.',
      suggestion:
        'Specify at least 1–2 primary verticals, explicit target stage + geography, and 2+ concrete anti-thesis exclusions.',
      affectedRuleIds: compiledRules.mandatoryCriteria.map((r) => r.id),
    });
  }

  // 3. Unmeasurable assumptions check
  const unmeasurableRules = allRules.filter((r) => !r.measurable);
  const matchedUnmeasurable = UNMEASURABLE_PHRASES.filter((u) =>
    u.regex.test(naturalLanguageThesis)
  );
  if (unmeasurableRules.length > 0 || matchedUnmeasurable.length > 0) {
    const labels = Array.from(
      new Set([
        ...matchedUnmeasurable.map((m) => `"${m.phrase}"`),
        ...unmeasurableRules.map((r) => r.value),
      ])
    ).slice(0, 4);
    issues.push({
      id: `crit_unmeas_${issues.length + 1}`,
      type: 'unmeasurable_assumption',
      severity: 'warning',
      title: `Unmeasurable subjective criteria detected (${labels.join(', ')})`,
      detail:
        'Subjective adjectives cannot be audited consistently across GitHub, web, or founder telemetry and risk anchoring on founder charisma or PR hype.',
      suggestion:
        matchedUnmeasurable[0]?.proxySuggestion ??
        'Convert subjective traits into verifiable operational or technical proxies.',
      affectedRuleIds: unmeasurableRules.map((r) => r.id),
    });
  }

  // 4. Missing business-model constraints
  if (compiledRules.businessModels.length === 0) {
    issues.push({
      id: `crit_bm_${issues.length + 1}`,
      type: 'missing_business_model',
      severity: 'warning',
      title: 'Missing business-model & monetization constraints',
      detail:
        'No monetization archetype (e.g., B2B SaaS, Usage-Based API, Open-Core, Repeat Consumables, Gross Margin bar) is specified.',
      suggestion:
        'Add target business-model mechanics (e.g., "B2B usage-based API or >70% gross margin SaaS") so services shops and low-margin clones are screened out.',
      affectedRuleIds: [],
    });
  }

  // 5. Sector concentration check
  if (compiledRules.sectors.length === 1 && compiledRules.exploratoryHypotheses.length === 0) {
    issues.push({
      id: `crit_conc_${issues.length + 1}`,
      type: 'sector_concentration',
      severity: 'info',
      title: `Single-sector concentration (${compiledRules.sectors[0]}) with no exploratory hedge`,
      detail: `100% of mandate focus sits in ${compiledRules.sectors[0]} with zero exploratory hypotheses. Correlated valuation bubbles or regulatory shifts could compress entry multiples.`,
      suggestion:
        'Consider adding 1–2 adjacent pre-consensus Exploratory Hypotheses (kept separate from core Mandate Match) to preserve contrarian optionality.',
      affectedRuleIds: compiledRules.mandatoryCriteria
        .filter((r) => r.field === 'sector')
        .map((r) => r.id),
    });
  }

  // 6. Missing anti-thesis exclusions
  if (compiledRules.exclusions.length === 0) {
    issues.push({
      id: `crit_noexcl_${issues.length + 1}`,
      type: 'missing_anti_thesis',
      severity: 'warning',
      title: 'No explicit anti-thesis exclusions configured',
      detail:
        'Without explicit hard-pass rules, keyword-stuffed hype wrappers and adjacent off-mandate pitches consume partner review bandwidth.',
      suggestion:
        'Define 3–5 concrete anti-thesis exclusions (e.g., "no thin chatbot wrappers, no crypto tokens, no services agencies").',
      affectedRuleIds: [],
    });
  }

  if (compiledRules.stages.length > 0 && compiledRules.geographies.length > 0) {
    strengths.push(
      `Clear stage (${compiledRules.stages.join(', ')}) and geographic (${compiledRules.geographies.join(', ')}) boundary.`
    );
  }
  if (compiledRules.exclusions.length >= 2) {
    strengths.push(
      `Explicit anti-thesis guardrails defined (${compiledRules.exclusions.slice(0, 4).join(', ')}).`
    );
  }
  if (compiledRules.businessModels.length >= 1) {
    strengths.push(
      `Commercial business-model constraints anchored (${compiledRules.businessModels.join(', ')}).`
    );
  }
  if (compiledRules.exploratoryHypotheses.length >= 1) {
    strengths.push(
      `Clean separation between core mandatory rules and ${compiledRules.exploratoryHypotheses.length} exploratory hypothesis lane(s).`
    );
  }

  let healthScore = 96;
  for (const issue of issues) {
    if (issue.severity === 'critical') healthScore -= 28;
    else if (issue.severity === 'warning') healthScore -= 12;
    else healthScore -= 5;
  }
  healthScore = Math.max(12, Math.min(100, healthScore));

  const hasCriticalContradiction = issues.some(
    (i) => i.type === 'contradictory_criteria' && i.severity === 'critical'
  );
  const verdict: ThesisCritiqueReport['verdict'] = hasCriticalContradiction
    ? 'contradictory_mandate'
    : healthScore >= 76 && !issues.some((i) => i.severity === 'critical')
      ? 'institutional_ready'
      : 'needs_refinement';

  return {
    healthScore,
    verdict,
    issues,
    strengths,
    autoMutated: false,
    advisoryNotice:
      'Advisory critique only — ThesisRadar never silently mutates fund mandates. Review and explicitly confirm to save a new thesis version.',
  };
}

export function diffThesisVersions(
  previous: ThesisVersionRecord | undefined,
  nextRules: CompiledThesisRuleset,
  nextTitle: string,
  nextVersion: number
): ThesisVersionDiff {
  const prevRules = previous
    ? [
        ...previous.compiledRules.mandatoryCriteria,
        ...previous.compiledRules.preferences,
        ...previous.compiledRules.exploratoryHypotheses,
      ]
    : [];
  const currRules = [
    ...nextRules.mandatoryCriteria,
    ...nextRules.preferences,
    ...nextRules.exploratoryHypotheses,
  ];

  const ruleKey = (r: CompiledThesisRule) =>
    `${r.category}:${r.field}:${r.operator}:${r.value.toLowerCase()}`;
  const prevKeys = new Set(prevRules.map(ruleKey));
  const currKeys = new Set(currRules.map(ruleKey));

  const addedRules = currRules.filter((r) => !prevKeys.has(ruleKey(r)));
  const removedRules = prevRules.filter((r) => !currKeys.has(ruleKey(r)));

  const modifiedFields: Array<{ field: string; before: string; after: string }> = [];
  if (previous) {
    const compareList = (field: string, before: string[], after: string[]) => {
      const bStr = [...before].sort().join(', ') || 'None';
      const aStr = [...after].sort().join(', ') || 'None';
      if (bStr !== aStr) modifiedFields.push({ field, before: bStr, after: aStr });
    };
    if (previous.title !== nextTitle) {
      modifiedFields.push({ field: 'title', before: previous.title, after: nextTitle });
    }
    compareList('stages', previous.compiledRules.stages, nextRules.stages);
    compareList('geographies', previous.compiledRules.geographies, nextRules.geographies);
    compareList('sectors', previous.compiledRules.sectors, nextRules.sectors);
    compareList('businessModels', previous.compiledRules.businessModels, nextRules.businessModels);
    compareList('exclusions', previous.compiledRules.exclusions, nextRules.exclusions);
  }

  const summary = !previous
    ? `Initial thesis baseline v${nextVersion} compiled with ${currRules.length} structured rule(s).`
    : `v${previous.version} → v${nextVersion}: +${addedRules.length} added rule(s), -${removedRules.length} removed rule(s), ${modifiedFields.length} modified field(s).`;

  return {
    fromVersion: previous?.version ?? 0,
    toVersion: nextVersion,
    addedRules,
    removedRules,
    modifiedFields,
    summary,
  };
}

export function buildSeedThesisVersionFromMandate(
  mandate: SourcingMandate,
  createdBy = 'system-seed'
): ThesisVersionRecord {
  const nl = [
    `${mandate.mandateTitle} (${mandate.stageFocus}, ${mandate.geographyFocus}, check ${mandate.targetCheckRange}).`,
    mandate.thesisStatement,
    `B2B SaaS / Usage-Based API business model preferred with paid enterprise pilots.`,
    `Explore contrarian pre-consensus technical founders building deterministic developer telemetry and vertical compliance loops.`,
    mandate.antiThesisExclusions.length > 0
      ? `Exclude ${mandate.antiThesisExclusions.join(', ')}.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  const compiledRules = compileNaturalLanguageThesis({
    title: mandate.mandateTitle,
    naturalLanguageThesis: nl,
  });
  const critique = critiqueThesis({
    title: mandate.mandateTitle,
    naturalLanguageThesis: nl,
    compiledRules,
  });
  const diff = diffThesisVersions(undefined, compiledRules, mandate.mandateTitle, 1);

  return {
    id: `thv_seed_v1`,
    thesisKey: 'primary-fund-thesis',
    version: 1,
    title: mandate.mandateTitle,
    naturalLanguageThesis: nl,
    compiledRules,
    critique,
    diffFromPrevious: diff,
    createdBy,
    createdAt: new Date().toISOString(),
    confirmedByUser: true,
    status: 'active',
  };
}
