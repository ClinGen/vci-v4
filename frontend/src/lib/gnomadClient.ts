// Client-side fetcher for gnomAD population frequency data, built against
// gnomAD's public GraphQL API, the same one gnomAD's own browser uses (no
// auth required, but IP-rate-limited). Ported from the prototype's
// app/src/lib/gnomadClient.js.
//
// Endpoint: https://gnomad.broadinstitute.org/api
// Reference: https://github.com/broadinstitute/gnomad-browser/tree/main/graphql-api
//
// Nothing calls fetchGnomadVariant yet: the Population tab shows the demo
// fixture in lib/demoData.ts, which has exactly this module's result shape.
// Phase 2 routes the query through our API.
//
// Two things to know before changing the query:
//   - "populations" is a flat array mixing continental ancestry groups
//     with sex-stratified entries ({group}_XX, {group}_XY) and bare XX/XY.
//     Summing it blindly triple-counts, which is why the homozygote totals
//     below use the top-level scalars.
//   - Only three of the six region flags gnomAD documents at /help/v4-hts
//     are reachable through this API; see HTS_REGION_FLAGS.
//
// gnomAD has renamed things across releases before (the UI moved from
// "population" to "genetic ancestry group" in v4 while the API field kept
// the old name), so if a field starts coming back null, diff this against
// the live schema at https://gnomad.broadinstitute.org/api (a GraphiQL
// explorer when opened in a browser).

const GNOMAD_API = "https://gnomad.broadinstitute.org/api";

// `kind` separates "gnomAD answered: it has never seen this variant" from
// "we couldn't get an answer". They look the same to a try/catch but mean
// opposite things to a curator: the first is evidence (the variant is
// absent from 800k genomes), the second says nothing about the variant.
//
//   "not-found" - queried successfully, no such variant in the dataset
//   "network"   - couldn't reach the API
//   "http"      - reached it, non-2xx response
//   "api"       - reached it, GraphQL-level error
export type GnomadFetchErrorKind = "not-found" | "network" | "http" | "api";

export class GnomadFetchError extends Error {
  override name = "GnomadFetchError";
  kind: GnomadFetchErrorKind;
  constructor(message: string, { kind = "api", cause }: { kind?: GnomadFetchErrorKind; cause?: unknown } = {}) {
    super(message);
    this.kind = kind;
    this.cause = cause;
  }
  get isNotFound(): boolean {
    return this.kind === "not-found";
  }
}

// GRCh38 RefSeq chromosome accessions -> plain chromosome name, needed to
// convert a genomic HGVS expression (as returned by the Allele Registry)
// into gnomAD's "chrom-pos-ref-alt" variant ID format.
const GRCH38_CHROM_BY_ACCESSION: Record<string, string> = {
  "NC_000001.11": "1", "NC_000002.12": "2", "NC_000003.12": "3", "NC_000004.12": "4",
  "NC_000005.10": "5", "NC_000006.12": "6", "NC_000007.14": "7", "NC_000008.11": "8",
  "NC_000009.12": "9", "NC_000010.11": "10", "NC_000011.10": "11", "NC_000012.12": "12",
  "NC_000013.11": "13", "NC_000014.9": "14", "NC_000015.10": "15", "NC_000016.10": "16",
  "NC_000017.11": "17", "NC_000018.10": "18", "NC_000019.10": "19", "NC_000020.11": "20",
  "NC_000021.9": "21", "NC_000022.11": "22", "NC_000023.11": "X", "NC_000024.10": "Y",
};

// Converts a simple substitution genomic HGVS (e.g.
// "NC_000017.11:g.7675190C>T") into gnomAD's variant ID format
// ("17-7675190-C-T"). Only handles single-nucleotide substitutions:
// indels use a different HGVS shape (ins/del/dup) this doesn't parse.
export function genomicHgvsToGnomadId(hgvs: string | null | undefined): string | null {
  const match = /^(NC_\d+\.\d+):g\.(\d+)([ACGT])>([ACGT])$/.exec((hgvs || "").trim());
  if (!match) return null;
  const [, accession, pos, ref, alt] = match;
  const chrom = GRCH38_CHROM_BY_ACCESSION[accession];
  if (!chrom) return null;
  return `${chrom}-${pos}-${ref}-${alt}`;
}

// gnomAD browser region page around a variant (+/-100 bp), which shows
// exome/genome coverage for the region: the check a curator wants for a
// variant absent from gnomAD (was it absent, or just not covered?). Takes
// the "chrom-pos-ref-alt" id above; null if it doesn't parse.
export function gnomadRegionUrl(variantId: string | null | undefined, dataset = "gnomad_r4", flank = 100): string | null {
  const match = /^([0-9XYM]+)-(\d+)-([ACGT]+)-([ACGT]+)$/i.exec((variantId || "").trim());
  if (!match) return null;
  const [, chrom, posText, ref] = match;
  const pos = Number(posText);
  const start = Math.max(1, pos - flank);
  const stop = pos + ref.length - 1 + flank;
  return `https://gnomad.broadinstitute.org/region/${chrom}-${start}-${stop}?dataset=${dataset}`;
}

// --- GraphQL query ---

const QUERY = `
  query GnomadVariant($variantId: String!, $datasetId: DatasetId!) {
    variant(variantId: $variantId, dataset: $datasetId) {
      variant_id
      rsids
      flags
      exome {
        ac
        an
        homozygote_count
        hemizygote_count
        faf95 { popmax }
        filters
        flags
        populations { id ac an homozygote_count hemizygote_count }
      }
      genome {
        ac
        an
        homozygote_count
        hemizygote_count
        faf95 { popmax }
        filters
        flags
        populations { id ac an homozygote_count hemizygote_count }
      }
    }
  }
`;

// --- Response types ---

export interface GnomadPopulation {
  id: string;
  ac: number;
  an: number;
  homozygote_count: number;
  hemizygote_count?: number | null;
}

export interface GnomadSequencingType {
  ac: number;
  an: number;
  homozygote_count: number | null;
  hemizygote_count?: number | null;
  faf95: { popmax: number | null } | null;
  filters: string[];
  flags?: string[] | null;
  populations: GnomadPopulation[];
}

export interface GnomadVariantResponse {
  data: {
    variant: {
      variant_id: string;
      rsids: string[];
      flags?: string[] | null;
      exome: GnomadSequencingType | null;
      genome: GnomadSequencingType | null;
    } | null;
  };
  errors?: Array<{ message: string }>;
}

// --- Output types ---

export interface GnomadAncestryRow {
  group: string;
  ac: number;
  an: number;
  hom: number;
  af: string;
}

// The overall XX or XY row at the foot of the ancestry table.
export interface GnomadSexTotals {
  ac: number;
  an: number;
  homozygote_count: number;
  hemizygote_count: number;
  af: string;
}

export interface GnomadVariantData {
  variantId: string;
  datasetId: string;
  datasetLabel: string;
  rsids: string[];
  exomeFilters: string;
  genomeFilters: string;
  exomeAc: number | null;
  exomeAn: number | null;
  exomeAf: string | null;
  exomeHom: number | null;
  exomeGrpmaxFaf: string | null;
  genomeAc: number | null;
  genomeAn: number | null;
  genomeAf: string | null;
  genomeHom: number | null;
  genomeGrpmaxFaf: string | null;
  totalAc: number;
  totalAn: number;
  totalAf: string;
  totalHom: number;
  exomeHemi: number | null;
  genomeHemi: number | null;
  totalHemi: number;
  // null, not "0", when gnomAD didn't compute one: callers show an em dash
  // and must not feed it to scoring.
  grpmaxFaf: string | null;
  hasFaf: boolean;
  ancestryRows: GnomadAncestryRow[];
  chrom: string | null;
  isXChromosome: boolean;
  xxTotals: GnomadSexTotals;
  xyTotals: GnomadSexTotals;
  regionFlags: string[];
  autoQcFlags: string[];
  exomeAc0: boolean;
  genomeAc0: boolean;
  hasAnyAc0: boolean;
  raw: GnomadVariantResponse["data"];
}

// Continental ancestry group ids gnomAD v4 reports, mapped to display
// labels. gnomAD's population list also includes sex-stratified (XX/XY)
// and other non-continental entries in the same flat array; anything not
// in this map is left out of the ancestry rows.
const POPULATION_LABELS: Record<string, string> = {
  afr: "African/African-American",
  ami: "Amish",
  amr: "Admixed American",
  asj: "Ashkenazi Jewish",
  eas: "East Asian",
  fin: "European (Finnish)",
  mid: "Middle Eastern",
  nfe: "Non-Finnish European",
  remaining: "Remaining",
  sas: "South Asian",
};

/* ============================================================
   Region flags.

   gnomAD publishes six region_flags in its Hail Table / VCF release
   (https://gnomad.broadinstitute.org/help/v4-hts): non_par, lcr, segdup,
   fail_interval_qc, outside_ukb_capture_region and
   outside_broad_capture_region. The browser GraphQL API exposes a
   smaller set. The prototype's author scanned ~54,000 variants across
   five regions (chrX non-PAR, the chrX PAR boundary, a 1q21.1 segdup
   region, chr22 intronic, chrY) and got back only these four values:

     lcr       - low complexity region          (also an HTS region_flag)
     segdup    - segmental duplication          (also an HTS region_flag)
     lof_flag  - LOFTEE low-confidence LoF annotation  (not an HTS region_flag)
     lc_lof    - LOFTEE low-confidence LoF             (not an HTS region_flag)

   non_par never came back, even on chrX and chrY variants definitely
   outside the pseudoautosomal regions, so it's derived locally below.
   fail_interval_qc and the two capture-region flags aren't reachable
   from this API at all (they need the release Hail Tables); the UI says
   so rather than leaving them looking unimplemented.
   ============================================================ */
export type RegionFlagSource = "derived" | "api" | "unavailable";

export interface HtsRegionFlag {
  key: string;
  label: string;
  // api/derived flags tick themselves after a fetch; "unavailable" ones
  // can only be ticked by hand, by a curator who read the Hail Tables.
  source: RegionFlagSource;
}

export const HTS_REGION_FLAGS: HtsRegionFlag[] = [
  { key: "non_par", label: "Non-pseudoautosomal", source: "derived" },
  { key: "lcr", label: "Low complexity region", source: "api" },
  { key: "segdup", label: "Segmental duplication", source: "api" },
  { key: "fail_interval_qc", label: "Fails interval QC", source: "unavailable" },
  { key: "outside_ukb_capture_region", label: "Outside UK Biobank capture", source: "unavailable" },
  { key: "outside_broad_capture_region", label: "Outside Broad capture", source: "unavailable" },
];

// The two capture-region flags are held back from the picker for now.
// They stay in HTS_REGION_FLAGS, the record of what gnomAD publishes; this
// is only about what the curator is asked to consider.
const FLAGS_NOT_OFFERED = ["outside_ukb_capture_region", "outside_broad_capture_region"];

export interface FafQcFlag extends HtsRegionFlag {
  kind: "region" | "filter";
}

// What the FAF QC flag picker offers: the region flags above, plus AC0.
// AC0 is last and tagged as a filter rather than a region flag (it's a
// variant-level QC filter), but it's the strongest reason to distrust a
// FAF, so a picker of "reasons this frequency might be wrong" needs it.
export const FAF_QC_FLAGS: FafQcFlag[] = [
  ...HTS_REGION_FLAGS.filter((f) => !FLAGS_NOT_OFFERED.includes(f.key)).map((f): FafQcFlag => ({ ...f, kind: "region" })),
  // The label omits "AC0": the picker shows the key beside it.
  { key: "ac0", label: "Allele count zero after QC", source: "api", kind: "filter" },
];

export function fafQcFlagLabel(key: string): string {
  return FAF_QC_FLAGS.find((f) => f.key === key)?.label || key;
}

// The flags a fetch can decide for itself, so a refetch knows which ticks
// are its own to replace and which belong to the curator.
export const AUTO_DETECTABLE_QC_FLAGS: string[] = FAF_QC_FLAGS.filter((f) => f.source !== "unavailable").map((f) => f.key);

// gnomAD's dataset ids are versionless ("gnomad_r4") but everyone says
// "v4.1.1", so both appear in the UI: the label where a human reads it,
// the id wherever it has to match what was queried.
const DATASET_LABELS: Record<string, string> = { gnomad_r4: "gnomAD v4.1.1" };

export function gnomadDatasetLabel(datasetId: string): string {
  return DATASET_LABELS[datasetId] || datasetId;
}

// Pseudoautosomal region boundaries on GRCh38, 1-based inclusive. A
// variant on X or Y outside both is non-PAR, the region where XY
// individuals carry a single copy (so hemizygous calls mean something).
// Widely published and stable for GRCh38, but hard-coded rather than read
// from a source the app queries: check them against a reference before
// relying on them beyond display.
const PAR_REGIONS_GRCH38: Record<string, Array<[number, number]>> = {
  X: [[10001, 2781479], [155701383, 156030895]],
  Y: [[10001, 2781479], [56887903, 57217415]],
};

// Chromosome from a gnomAD variant id ("X-154531452-G-A" -> "X").
export function variantChromosome(variantId: string | null | undefined): string | null {
  const chrom = (variantId || "").split("-")[0];
  return chrom ? chrom.replace(/^chr/i, "").toUpperCase() : null;
}

// Whether a gnomAD variant id (chrom-pos-ref-alt) sits outside the
// pseudoautosomal regions. False for autosomes, where the concept doesn't
// apply.
export function isNonPar(variantId: string | null | undefined): boolean {
  const parts = (variantId || "").split("-");
  if (parts.length < 2) return false;
  const [chrom, posStr] = parts;
  const regions = PAR_REGIONS_GRCH38[chrom.replace(/^chr/i, "").toUpperCase()];
  if (!regions) return false; // autosome
  const pos = parseInt(posStr, 10);
  if (!Number.isFinite(pos)) return false;
  return !regions.some(([start, stop]) => pos >= start && pos <= stop);
}

// gnomAD's own variant-level QC filters, as distinct from the region flags
// above. Observed vocabulary: AC0, AS_VQSR, InbreedingCoeff. AC0 means the
// allele count is zero once low-confidence genotypes are removed, so the
// frequency shouldn't be trusted at all.
export function hasAc0(filters: readonly string[] | null | undefined): boolean {
  return (filters || []).includes("AC0");
}

function formatAf(ac: number, an: number): string {
  if (!an) return "0.000";
  const af = ac / an;
  if (af === 0) return "0.000";
  return af < 0.001 ? af.toFixed(9) : af.toFixed(6);
}

interface CombinedPopulation {
  id: string;
  ac: number;
  an: number;
  homozygote_count: number;
  hemizygote_count: number;
}

function buildAncestryRows(populationsById: Record<string, CombinedPopulation>): GnomadAncestryRow[] {
  return Object.values(populationsById)
    .filter((p) => POPULATION_LABELS[p.id])
    .map((p) => ({ group: POPULATION_LABELS[p.id], ac: p.ac, an: p.an, hom: p.homozygote_count, af: formatAf(p.ac, p.an) }));
}

// Fetches gnomAD data for one variant (chrom-pos-ref-alt format) and
// normalizes it into the shape Population Observations displays.
export async function fetchGnomadVariant(variantId: string, datasetId: string = "gnomad_r4"): Promise<GnomadVariantData> {
  if (!variantId) {
    throw new GnomadFetchError("No gnomAD variant ID to look up (expected chrom-pos-ref-alt, e.g. 17-7675190-C-T).", { kind: "api" });
  }

  let response: Response;
  try {
    // Not routed through the prototype's CORS proxy (lib/apiProxyConfig.ts):
    // gnomAD's API works directly from the browser, and it's a POST with a
    // JSON body, which that proxy only supports for GET.
    response = await fetch(GNOMAD_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: QUERY, variables: { variantId, datasetId } }),
    });
  } catch (err) {
    throw new GnomadFetchError(
      "Couldn't reach the gnomAD API -- this may be a network/CORS issue rather than a problem with the variant.",
      { kind: "network", cause: err },
    );
  }
  if (!response.ok) {
    throw new GnomadFetchError(`gnomAD API returned an error (HTTP ${response.status}).`, { kind: "http" });
  }

  const body: GnomadVariantResponse = await response.json();
  // gnomAD reports an absent variant as a GraphQL error ("Variant not
  // found") with data.variant null, not as an empty result and not with a
  // distinguishing code (seen on 14-23415228-T-G and 1-99999999-A-T). So
  // the message is matched before the generic error branch below, which
  // would otherwise report a good answer as a failure.
  if ((body.errors || []).some((e) => /variant not found/i.test(e?.message || ""))) {
    throw new GnomadFetchError(`${variantId} isn't in gnomAD ${datasetId}.`, { kind: "not-found" });
  }
  if (body.errors?.length) {
    throw new GnomadFetchError(body.errors[0].message || "gnomAD API returned an error.", { kind: "api" });
  }
  const variant = body.data?.variant;
  if (!variant) {
    // Not a shape the live API has been seen to return, but an empty
    // result would mean the same as the error above.
    throw new GnomadFetchError(`${variantId} isn't in gnomAD ${datasetId}.`, { kind: "not-found" });
  }

  const exome = variant.exome;
  const genome = variant.genome;
  // Homozygote and hemizygote totals come from gnomAD's top-level scalars.
  // Summing the per-population counts instead counts each homozygote about
  // three times, because `populations` also holds a {group}_XX and
  // {group}_XY entry per group plus overall XX and XY rows (29 entries,
  // not 10): one homozygote on 1-55051215-G-A came through as "sas 1,
  // sas_XY 1, XY 1". That count feeds POP_HMZ directly.
  const exomeHom = exome?.homozygote_count ?? null;
  const genomeHom = genome?.homozygote_count ?? null;
  const totalHom = (exomeHom || 0) + (genomeHom || 0);
  // Hemizygotes only mean something outside the pseudoautosomal regions
  // (XY individuals carrying a single copy): chrX non-PAR and chrY.
  // Autosomal variants return 0.
  const exomeHemi = exome?.hemizygote_count ?? null;
  const genomeHemi = genome?.hemizygote_count ?? null;
  const totalHemi = (exomeHemi || 0) + (genomeHemi || 0);
  const totalAc = (exome?.ac || 0) + (genome?.ac || 0);
  const totalAn = (exome?.an || 0) + (genome?.an || 0);
  // faf95.popmax is null, not 0, when gnomAD couldn't establish a 95% CI
  // lower bound, which it can't at very low allele counts (in MYH7: null
  // at AC 1, 2 and 3, computed from AC 4). The cutoff depends on AN too,
  // so this keys on the null rather than an AC threshold. Coercing it to
  // 0 would show "0" where gnomAD shows an em dash, and would let POP_FRQ
  // score itself from a frequency that was never measured.
  const grpmaxFafExome = exome?.faf95?.popmax ?? null;
  const grpmaxFafGenome = genome?.faf95?.popmax ?? null;
  const hasFaf = grpmaxFafExome !== null || grpmaxFafGenome !== null;
  const grpmaxFafTotal = hasFaf ? Math.max(grpmaxFafExome ?? 0, grpmaxFafGenome ?? 0) : null;

  // Exome + genome population counts merged into one row per ancestry
  // group: the table shows one combined breakdown.
  const allPopulations = [...(exome?.populations || []), ...(genome?.populations || [])];
  const combinedByGroup: Record<string, CombinedPopulation> = {};
  for (const p of allPopulations) {
    if (!POPULATION_LABELS[p.id]) continue;
    if (!combinedByGroup[p.id]) combinedByGroup[p.id] = { id: p.id, ac: 0, an: 0, homozygote_count: 0, hemizygote_count: 0 };
    combinedByGroup[p.id].ac += p.ac;
    combinedByGroup[p.id].an += p.an;
    combinedByGroup[p.id].homozygote_count += p.homozygote_count;
    combinedByGroup[p.id].hemizygote_count += p.hemizygote_count || 0;
  }

  // Cumulative XX/XY only. gnomAD also returns a {group}_XX / {group}_XY
  // pair per ancestry group, but its own browser shows just the two overall
  // rows at the foot of the ancestry table.
  const sexTotals = {
    XX: { ac: 0, an: 0, homozygote_count: 0, hemizygote_count: 0 },
    XY: { ac: 0, an: 0, homozygote_count: 0, hemizygote_count: 0 },
  };
  for (const p of allPopulations) {
    if (p.id !== "XX" && p.id !== "XY") continue;
    const t = sexTotals[p.id];
    t.ac += p.ac;
    t.an += p.an;
    t.homozygote_count += p.homozygote_count || 0;
    t.hemizygote_count += p.hemizygote_count || 0;
  }

  // Region flags: whatever the API reported, deduped across the variant,
  // exome and genome levels (it populates them inconsistently: segdup and
  // lcr came back on the top level and on genome, never on exome), plus the
  // locally derived non_par.
  const apiFlags = Array.from(new Set([...(variant.flags || []), ...(exome?.flags || []), ...(genome?.flags || [])]));
  const regionFlags = isNonPar(variantId) ? Array.from(new Set([...apiFlags, "non_par"])) : apiFlags;
  const exomeAc0 = hasAc0(exome?.filters);
  const genomeAc0 = hasAc0(genome?.filters);
  const hasAnyAc0 = exomeAc0 || genomeAc0;

  // Pre-ticked set for the FAF QC flag picker: only flags this API can
  // confirm, so an empty box means "we couldn't check" for the Hail-Table
  // ones, not "checked and clear". Filtered against the known list because
  // gnomAD also returns LOFTEE annotations (lof_flag, lc_lof) in the same
  // array, and those aren't FAF quality signals.
  const autoQcFlags = [...regionFlags.filter((f) => HTS_REGION_FLAGS.some((r) => r.key === f)), ...(hasAnyAc0 ? ["ac0"] : [])];

  return {
    variantId,
    datasetId,
    datasetLabel: gnomadDatasetLabel(datasetId),
    rsids: variant.rsids || [],
    exomeFilters: exome ? (exome.filters?.length ? exome.filters.join(", ") : "Pass") : "No variant",
    genomeFilters: genome ? (genome.filters?.length ? genome.filters.join(", ") : "Pass") : "No variant",
    exomeAc: exome?.ac ?? null,
    exomeAn: exome?.an ?? null,
    exomeAf: exome ? formatAf(exome.ac, exome.an) : null,
    exomeHom,
    exomeGrpmaxFaf: grpmaxFafExome !== null ? grpmaxFafExome.toExponential(3) : null,
    genomeAc: genome?.ac ?? null,
    genomeAn: genome?.an ?? null,
    genomeAf: genome ? formatAf(genome.ac, genome.an) : null,
    genomeHom,
    genomeGrpmaxFaf: grpmaxFafGenome !== null ? grpmaxFafGenome.toExponential(3) : null,
    totalAc,
    totalAn,
    totalAf: formatAf(totalAc, totalAn),
    totalHom,
    exomeHemi,
    genomeHemi,
    totalHemi,
    grpmaxFaf: grpmaxFafTotal !== null ? grpmaxFafTotal.toFixed(8) : null,
    hasFaf,
    ancestryRows: buildAncestryRows(combinedByGroup),
    chrom: variantChromosome(variantId),
    isXChromosome: variantChromosome(variantId) === "X",
    xxTotals: { ...sexTotals.XX, af: formatAf(sexTotals.XX.ac, sexTotals.XX.an) },
    xyTotals: { ...sexTotals.XY, af: formatAf(sexTotals.XY.ac, sexTotals.XY.an) },
    regionFlags,
    autoQcFlags,
    exomeAc0,
    genomeAc0,
    hasAnyAc0,
    raw: body.data,
  };
}
