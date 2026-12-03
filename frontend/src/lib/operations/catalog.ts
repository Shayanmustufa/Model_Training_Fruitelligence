export const catalogKinds = [
  "commodity", "variety", "product-form", "substance", "formulation", "jurisdiction",
  "unit", "grade", "defect", "packaging", "partner", "carrier", "lab", "season",
  "document-type", "processing-template",
] as const;

export type CatalogKind = typeof catalogKinds[number];
export type TemplateStep = { code: string; name: string; optional: boolean };
export type CatalogEntry = {
  id: string;
  kind: CatalogKind;
  name: string;
  aliases: string[];
  source: string;
  commodityId?: string;
  steps?: TemplateStep[];
  retired?: boolean;
  mergedInto?: string;
};

export function normalizeCatalogName(value: string) {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

export function findCatalogEntry(catalog: readonly CatalogEntry[], id: string) {
  const seen = new Set<string>();
  let entry = catalog.find(item => item.id === id);
  while (entry?.mergedInto && !seen.has(entry.id)) {
    seen.add(entry.id);
    entry = catalog.find(item => item.id === entry!.mergedInto);
  }
  return entry;
}

export function indexCatalog(catalog: readonly CatalogEntry[]) {
  return catalog.map(entry => ({
    entry,
    searchTerms: [entry.id, entry.name, ...entry.aliases].map(normalizeCatalogName),
  })).sort((a, b) => a.entry.name.localeCompare(b.entry.name) || a.entry.id.localeCompare(b.entry.id));
}

export function searchIndexedCatalog(index: ReturnType<typeof indexCatalog>, term: string, kind: CatalogKind | "all", includeInactive: boolean) {
  const query = normalizeCatalogName(term);
  return index.filter(({ entry, searchTerms }) => (kind === "all" || entry.kind === kind) &&
    (includeInactive || !entry.retired) && searchTerms.some(value => value.includes(query)))
    .map(({ entry }) => entry);
}

export function searchCatalog(catalog: readonly CatalogEntry[], term: string, kind: CatalogKind | "all", includeInactive: boolean) {
  return searchIndexedCatalog(indexCatalog(catalog), term, kind, includeInactive);
}
