export type Resolution = "pass" | "hold" | "blocked";
type Finding = { code: string; resolution: Resolution; subject: string; sources: string[] };
type OriginRule = { id: string; jurisdiction: string; commodity: string; substance: string; from: string; until?: string; status: "permitted" | "restricted" | "prohibited"; preHarvestDays?: number; source: string };
type DestinationRule = { id: string; jurisdiction: string; commodity: string; substance: string; from: string; until?: string; source: string; rule:
  | { kind: "prohibition" }
  | { kind: "limit"; maxMicrogramsPerKg: number; residueDefinition: string }
  | { kind: "exemption" } };
type PicNotice = { jurisdiction: string; substance: string; from: string; until?: string; decision: "reviewed" | "review-required"; source: string };
type Sample = {
  lot: string;
  substance: string;
  residueDefinition: string;
  source: string;
  representative: boolean;
  sampledOn: string;
  result: { kind: "measured"; microgramsPerKg: number } | { kind: "below-loq"; loqMicrogramsPerKg: number };
};
type HarvestEvidence = {
  lot: string;
  origin: string;
  harvestedOn: string;
  declaration: "complete" | "missing";
  applications: { substance: string; appliedOn: string; restrictionsVerified: boolean }[];
};
export type RuleSet = {
  version: string;
  reviewed: boolean;
  reviewBy: string;
  coverage: { market: string; commodity: string; from: string; until?: string; requiredSubstances: string[] }[];
  origin: OriginRule[];
  destination: DestinationRule[];
  pic: PicNotice[];
};
export type Evidence = {
  market: string;
  /** Codes in decreasing order of explicitly approved applicability. */
  fallbackMarkets: string[];
  commodity: string;
  assessmentDate: string;
  entryDate: string;
  harvests: HarvestEvidence[];
  shippedLots: string[];
  samples: Sample[];
  requiredDocuments: { code: string; evidence?: string }[];
};

const active = (rule: { from: string; until?: string }, date: string) => rule.from <= date && (!rule.until || date < rule.until);
const validDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date))
  && new Date(date).toISOString().slice(0, 10) === date;
const validQuantity = (value: number) => Number.isSafeInteger(value) && value >= 0;
const severity: Record<Resolution, number> = { pass: 0, hold: 1, blocked: 2 };

export function evaluateClearance(rules: RuleSet, evidence: Evidence) {
  const findings: Finding[] = [];
  const add = (code: string, resolution: Resolution, subject: string, sources: string[] = []) =>
    findings.push({ code, resolution, subject, sources });
  const result = () => ({
    ruleVersion: rules.version,
    assessedOn: evidence.assessmentDate,
    market: evidence.market,
    resolution: findings.reduce<Resolution>((strongest, finding) =>
      severity[finding.resolution] > severity[strongest] ? finding.resolution : strongest, "pass"),
    findings,
  });

  if (!evidence.market || !evidence.commodity || !validDate(evidence.assessmentDate) ||
    !validDate(evidence.entryDate) || evidence.entryDate < evidence.assessmentDate) {
    add("INVALID_DESTINATION_OR_DATES", "hold", evidence.market);
    return result();
  }
  if (!rules.reviewed || !validDate(rules.reviewBy) || rules.reviewBy < evidence.entryDate) {
    add("RULESET_REVIEW_REQUIRED", "hold", rules.version);
    return result();
  }
  if (!evidence.harvests.length || !evidence.shippedLots.length) add("MISSING_LOT_LINEAGE", "hold", evidence.commodity);
  for (const document of evidence.requiredDocuments) {
    if (!document.evidence?.trim()) add("MISSING_DOCUMENT", "hold", document.code);
  }

  const coverage = rules.coverage.filter(scope => scope.market === evidence.market && scope.commodity === evidence.commodity &&
    active(scope, evidence.entryDate));
  if (coverage.length !== 1) add("DESTINATION_COVERAGE_UNVERIFIED", "hold", evidence.market);
  const substances = new Set(coverage.length === 1 ? coverage[0].requiredSubstances : []);
  for (const harvest of evidence.harvests) {
    if (harvest.declaration !== "complete" || !validDate(harvest.harvestedOn) || harvest.harvestedOn > evidence.assessmentDate) {
      add("INCOMPLETE_HARVEST_EVIDENCE", "hold", harvest.lot);
    }
    for (const application of harvest.applications) {
      const substance = application.substance.trim();
      if (!substance || !validDate(application.appliedOn) || !validDate(harvest.harvestedOn) || application.appliedOn > harvest.harvestedOn) {
        add("INVALID_TREATMENT_EVIDENCE", "hold", harvest.lot);
        if (substance) substances.add(substance);
        continue;
      }
      substances.add(substance);
      const matching = rules.origin.filter(rule => rule.jurisdiction === harvest.origin && rule.commodity === evidence.commodity &&
        rule.substance === substance && active(rule, application.appliedOn));
      if (matching.length !== 1) {
        add("ORIGIN_RULE_UNRESOLVED", "hold", substance, matching.map(rule => rule.source));
        continue;
      }
      const rule = matching[0];
      if (rule.status === "prohibited") add("ORIGIN_USE_PROHIBITED", "blocked", substance, [rule.source]);
      const interval = (Date.parse(harvest.harvestedOn) - Date.parse(application.appliedOn)) / 86_400_000;
      if (rule.preHarvestDays !== undefined && !validQuantity(rule.preHarvestDays)) add("INVALID_ORIGIN_RULE", "hold", substance, [rule.source]);
      else if (rule.preHarvestDays !== undefined && interval < rule.preHarvestDays) add("PRE_HARVEST_INTERVAL_NOT_MET", "blocked", substance, [rule.source]);
      if (rule.status === "restricted" && !application.restrictionsVerified) add("ORIGIN_RESTRICTIONS_UNVERIFIED", "hold", substance, [rule.source]);
    }
  }

  const markets = [evidence.market, ...evidence.fallbackMarkets];
  for (const substance of substances) {
    for (const notice of rules.pic.filter(notice => notice.jurisdiction === evidence.market && notice.substance === substance &&
      active(notice, evidence.entryDate))) {
      add("PIC_NOTICE", notice.decision === "review-required" ? "hold" : "pass", substance, [notice.source]);
    }
    const relevant = rules.destination.filter(rule => rule.commodity === evidence.commodity && rule.substance === substance &&
      active(rule, evidence.entryDate));
    const market = markets.find(code => relevant.some(rule => rule.jurisdiction === code));
    const matching = market === undefined ? [] : relevant.filter(rule => rule.jurisdiction === market);
    if (matching.length !== 1) {
      add("DESTINATION_RULE_UNRESOLVED", "hold", substance, matching.map(rule => rule.source));
      continue;
    }
    const { rule, source } = matching[0];
    if (rule.kind === "prohibition") add("DESTINATION_PROHIBITION", "blocked", substance, [source]);
    if (rule.kind === "exemption") add("DESTINATION_EXEMPTION", "pass", substance, [source]);
    if (rule.kind !== "limit") continue;
    if (!validQuantity(rule.maxMicrogramsPerKg) || !rule.residueDefinition.trim()) {
      add("INVALID_RESIDUE_RULE", "hold", substance, [source]);
      continue;
    }
    for (const lot of evidence.shippedLots) {
      const samples = evidence.samples.filter(sample => sample.lot === lot && sample.substance === substance && sample.representative &&
        sample.residueDefinition === rule.residueDefinition && validDate(sample.sampledOn) && sample.sampledOn <= evidence.assessmentDate);
      const subject = `${lot}/${substance}`;
      if (!samples.length) add("REPRESENTATIVE_SAMPLE_REQUIRED", "hold", subject, [source]);
      for (const sample of samples) {
        const value = sample.result.kind === "measured" ? sample.result.microgramsPerKg : sample.result.loqMicrogramsPerKg;
        const sources = [source, sample.source];
        if (!validQuantity(value)) add("INVALID_LAB_RESULT", "hold", subject, sources);
        else if (sample.result.kind === "below-loq" && value > rule.maxMicrogramsPerKg) add("LOQ_TOO_HIGH", "hold", subject, sources);
        else if (sample.result.kind === "measured" && value > rule.maxMicrogramsPerKg) add("MRL_EXCEEDED", "blocked", subject, sources);
        else add("RESIDUE_RESULT_ACCEPTABLE", "pass", subject, sources);
      }
    }
  }
  if (!findings.length) add("RECORDED_EVIDENCE_COMPLETE", "pass", evidence.commodity);
  return result();
}
