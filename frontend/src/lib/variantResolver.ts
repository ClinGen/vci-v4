// Turns a ClinGen canonical allele ID (CAID, e.g. "CA015944") or a ClinVar
// Variation ID (e.g. "VCV000177629") into the cross-referenced IDs the rest
// of the app needs. Asks our API, which fetches the ClinGen Allele Registry's
// records and caches them (backend/app/api/external.py).
//
// Registry API: https://reg.clinicalgenome.org/doc/AlleleRegistry_1.01.xx_api_v1.pdf

const ALLELE_REGISTRY_BASE = "https://reg.clinicalgenome.org";
const CAID_PATTERN = /^CA[0-9]+$/i;
// "VCV000177629", "VCV000177629.5" (a version) or "177629". [0-9], not \d,
// which also matches other scripts' digits. At most 12 digits, as the API allows.
const VCV_PATTERN = /^VCV0*([1-9][0-9]{0,11})(?:\.[0-9]+)?$/i;
const VARIATION_ID_PATTERN = /^0*([1-9][0-9]{0,11})$/;

export class VariantResolverError extends Error {
  override name = "VariantResolverError";
  constructor(message: string, cause?: unknown) {
    super(message);
    this.cause = cause;
  }
}

// --- Allele Registry response shape (partial) ---

interface AlleleRegistryExternalRecord {
  variationId?: number; // ClinVarVariations
  preferredName?: string | string[]; // ClinVarAlleles
  rs?: number; // dbSNP
}

interface AlleleRegistryGenomicAllele {
  referenceGenome?: string;
  hgvs?: string[];
}

interface AlleleRegistryResponse {
  "@id"?: string;
  externalRecords?: Record<string, AlleleRegistryExternalRecord[]>;
  genomicAlleles?: AlleleRegistryGenomicAllele[];
  communityStandardTitle?: string[];
  [key: string]: unknown;
}

// --- Extracted result ---

export interface ResolvedVariant {
  caid: string;
  arUrl: string;
  clinvarId: string | null;
  clinvarUrl: string | null;
  clinvarPreferredName: string | null;
  communityStandardTitle: string | null;
  geneSymbol: string | null;
  proteinChange: string | null;
  rsid: string | null;
  dbsnpUrl: string | null;
  genomicHgvsByBuild: Record<string, string>;
  raw: AlleleRegistryResponse;
}

// externalRecords is keyed by source name (ClinVarVariations,
// ClinVarAlleles, dbSNP, gnomAD_4, ...), each an array of records whose
// shape varies by source. This pulls out the few fields the app needs:
// ClinVar's variation ID and its preferred name come from two different
// sources.
export function extractExternalRecords(externalRecords: Record<string, AlleleRegistryExternalRecord[]> = {}): {
  clinvarId: string | null;
  clinvarPreferredName: string | null;
  rsid: string | null;
} {
  const variation = externalRecords.ClinVarVariations?.[0];
  const allele = externalRecords.ClinVarAlleles?.[0];
  const dbsnp = externalRecords.dbSNP?.[0];
  return {
    clinvarId: variation?.variationId ? String(variation.variationId) : null,
    clinvarPreferredName: Array.isArray(allele?.preferredName)
      ? allele.preferredName[0] || null
      : allele?.preferredName || null,
    rsid: dbsnp?.rs ? `rs${dbsnp.rs}` : null,
  };
}

// Finds the genomic HGVS per reference assembly from the Registry's
// "genomicAlleles" list -- one entry per build the allele has been
// mapped to (GRCh38, GRCh37, ...).
function extractGenomicHgvs(genomicAlleles: AlleleRegistryGenomicAllele[] = []): Record<string, string> {
  const byBuild: Record<string, string> = {};
  for (const g of genomicAlleles) {
    const build = g.referenceGenome;
    const hgvs = g.hgvs?.[0];
    if (build && hgvs) byBuild[build] = hgvs;
  }
  return byBuild;
}

// Pulls the gene symbol out of a ClinVar-style preferred name, e.g.
// "NM_000546.6(TP53):c.422G>A (p.Cys141Tyr)" -> "TP53".
export function extractGeneSymbol(clinvarPreferredName: string | null | undefined): string | null {
  const match = /\(([A-Za-z0-9_-]+)\):/.exec(clinvarPreferredName || "");
  return match ? match[1] : null;
}

// Pulls the protein change out of the same ClinVar-style preferred name,
// e.g. "NM_000546.6(TP53):c.422G>A (p.Cys141Tyr)" -> "p.Cys141Tyr".
export function extractProteinChange(clinvarPreferredName: string | null | undefined): string | null {
  const match = /\((p\.[A-Za-z0-9*]+)\)\s*$/.exec((clinvarPreferredName || "").trim());
  return match ? match[1] : null;
}

// What the search box was given.
export type VariantQuery = { kind: "caid"; caid: string } | { kind: "clinvar"; variationId: string };

// Reads a CAID or a ClinVar Variation ID out of what the curator typed.
// Throws VariantResolverError when it's neither.
export function parseVariantQuery(input: string): VariantQuery {
  const text = (input || "").trim();
  if (!text) {
    throw new VariantResolverError("Enter a CAID (e.g. CA015944) or a ClinVar Variation ID (e.g. VCV000177629).");
  }
  if (CAID_PATTERN.test(text)) return { kind: "caid", caid: text.toUpperCase() };
  const clinvar = VCV_PATTERN.exec(text) ?? VARIATION_ID_PATTERN.exec(text);
  if (clinvar) return { kind: "clinvar", variationId: clinvar[1] };
  throw new VariantResolverError(
    `"${input.trim()}" isn't a CAID or a ClinVar Variation ID. Expected a format like CA015944 or VCV000177629.`,
  );
}

// Calls our API and returns the JSON, turning every failure into a
// VariantResolverError with a message for the curator.
async function getFromApi(url: string, notFoundMessage: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, { headers: { Accept: "application/json" } });
  } catch (err) {
    throw new VariantResolverError("Couldn't reach the VCI server. Check your connection and try again.", err);
  }
  if (response.status === 404) throw new VariantResolverError(notFoundMessage);
  if (response.status === 502) {
    throw new VariantResolverError("The ClinGen Allele Registry didn't respond. Try again in a minute.");
  }
  if (!response.ok) throw new VariantResolverError(`The lookup failed (HTTP ${response.status}).`);
  try {
    return await response.json();
  } catch (err) {
    throw new VariantResolverError("The lookup returned something that isn't JSON.", err);
  }
}

// One Allele Registry record → the IDs the app needs.
function toResolvedVariant(caid: string, data: AlleleRegistryResponse): ResolvedVariant {
  const { clinvarId, clinvarPreferredName, rsid } = extractExternalRecords(data.externalRecords);
  const genomicHgvsByBuild = extractGenomicHgvs(data.genomicAlleles);
  const communityStandardTitle = data.communityStandardTitle?.[0] || null;

  return {
    caid,
    arUrl: `${ALLELE_REGISTRY_BASE}/redmine/projects/registry/genboree_registry/by_caid?caid=${caid}`,
    clinvarId,
    clinvarUrl: clinvarId ? `https://www.ncbi.nlm.nih.gov/clinvar/variation/${clinvarId}/` : null,
    clinvarPreferredName,
    communityStandardTitle,
    geneSymbol: extractGeneSymbol(clinvarPreferredName || communityStandardTitle),
    proteinChange: extractProteinChange(clinvarPreferredName),
    rsid,
    dbsnpUrl: rsid ? `https://www.ncbi.nlm.nih.gov/snp/${rsid}` : null,
    genomicHgvsByBuild,
    raw: data,
  };
}

// A record's CAID is the last part of its "@id", e.g.
// "http://reg.genome.network/allele/CA015944" -> "CA015944".
function caidOf(data: AlleleRegistryResponse): string {
  const match = /\/(CA[0-9]+)$/.exec(data["@id"] || "");
  if (!match) throw new VariantResolverError("The Allele Registry returned a record without a CAID.");
  return match[1];
}

// Resolves a ClinGen canonical allele ID (CAID) to its cross-references.
// Throws VariantResolverError on anything that isn't a clean success.
export async function resolveVariantByCaid(caidInput: string): Promise<ResolvedVariant> {
  const caid = (caidInput || "").trim().toUpperCase();
  if (!caid) throw new VariantResolverError("Enter a ClinGen Allele Registry CAID to look up (e.g. CA000174).");
  if (!CAID_PATTERN.test(caid)) {
    throw new VariantResolverError(`"${caidInput}" doesn't look like a CAID -- expected a format like CA000174.`);
  }
  const data = await getFromApi(
    `/api/external/allele-registry/${caid}`,
    `${caid} wasn't found in the ClinGen Allele Registry.`,
  );
  return toResolvedVariant(caid, data as AlleleRegistryResponse);
}

// Resolves a ClinVar Variation ID (digits only, as parseVariantQuery returns
// it) to the Allele Registry records that carry it: usually one, possibly
// several, which the curator then picks from.
export async function resolveVariantsByClinvarId(variationId: string): Promise<ResolvedVariant[]> {
  const data = await getFromApi(
    `/api/external/allele-registry/by-clinvar/${variationId}`,
    `No ClinGen Allele Registry record has ClinVar Variation ID ${variationId}.`,
  );
  if (!Array.isArray(data) || data.length === 0) {
    throw new VariantResolverError("The lookup returned something unexpected. Try again in a minute.");
  }
  return (data as AlleleRegistryResponse[]).map((record) => toResolvedVariant(caidOf(record), record));
}

// What the variant search runs: parses the input, then looks it up. Returns
// one variant for a CAID, and one or more for a ClinVar Variation ID.
export async function lookUpVariant(input: string): Promise<ResolvedVariant[]> {
  const query = parseVariantQuery(input);
  return query.kind === "caid" ? [await resolveVariantByCaid(query.caid)] : resolveVariantsByClinvarId(query.variationId);
}
