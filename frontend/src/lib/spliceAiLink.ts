// A SpliceAI Lookup link pre-filled with the variant, on GRCh38 (prototype
// lib/spliceAiLink.js). It doubles as the Pangolin link:
// spliceailookup.broadinstitute.org runs both models and shows both scores
// on one page. The site is for academic/non-commercial use (GPLv3 + CC BY
// NC 4.0), maintained by the Broad Institute's TGG.
//
// The variant parameter is the "transcript(gene):c.change (p.protein)"
// display string through encodeURIComponent, e.g.
//   NM_001089.3(ABCA3):c.875A>T (p.Glu292Val)
//     -> #variant=NM_001089.3(ABCA3)%3Ac.875A%3ET%20(p.Glu292Val)&hg=38&...

interface VariantDisplayParts {
  transcript: string;
  gene: string | null;
  change: string;
  protein: string | null;
}

// Splits an HGVS-like display string into its parts, accepting each shape
// the record's variant title can take:
//   "NM_000546.6(TP53):c.215C>G (p.Pro72Arg)"  gene embedded, protein
//       trailing: the Allele Registry's / ClinVar's title, and the MANE
//       Select title from Ensembl VEP
//   "NM_000546.6:c.215C>G (TP53)"              gene in trailing parens
//   "NM_000546.6:c.215C>G"                     bare
// Rebuilding from parts gives the same string for all three, instead of a
// doubled gene name SpliceAI Lookup can't parse.
function parseVariantDisplayString(hgvsish: string | null | undefined): VariantDisplayParts | null {
  let rest = (hgvsish || "").trim();
  if (!rest) return null;

  // Trailing "(p.Xxx###Yyy)", stripped first so the gene check below can't
  // mistake a protein change for a gene.
  let protein: string | null = null;
  const proteinMatch = /\s*\((p\.[^()]+)\)\s*$/.exec(rest);
  if (proteinMatch) {
    protein = proteinMatch[1];
    rest = rest.slice(0, proteinMatch.index);
  }

  // Trailing "(GENE)".
  let gene: string | null = null;
  const trailingGene = /\s*\(([A-Za-z0-9_-]+)\)\s*$/.exec(rest);
  if (trailingGene) {
    gene = trailingGene[1];
    rest = rest.slice(0, trailingGene.index);
  }

  const colonIdx = rest.indexOf(":");
  if (colonIdx === -1) return null; // a bare CAID or anything else without a change half
  let transcript = rest.slice(0, colonIdx).trim();
  const change = rest.slice(colonIdx + 1).trim();

  // Embedded "NM_000546.6(TP53)". Doesn't override a trailing gene (the
  // two never occur together).
  const embeddedGene = /^(.*?)\(([A-Za-z0-9_-]+)\)$/.exec(transcript);
  if (embeddedGene) {
    transcript = embeddedGene[1].trim();
    gene = gene || embeddedGene[2];
  }

  if (!transcript || !change) return null;
  return { transcript, gene, change, protein };
}

// Prefers ClinVar's preferred name, which already has the right shape;
// otherwise rebuilds the string from the variant title, filling gaps from
// the gene symbol and protein change.
function spliceAiVariantString(
  transcriptHgvs: string | null | undefined,
  geneSymbol: string | null | undefined,
  proteinChange: string | null | undefined,
  clinvarPreferredName: string | null | undefined,
): string | null {
  if (clinvarPreferredName) return clinvarPreferredName;
  const parts = parseVariantDisplayString(transcriptHgvs);
  if (!parts || !transcriptHgvs) return null;

  // Only a coding or non-coding transcript change takes the
  // "transcript(gene):change (protein)" shape. A genomic HGVS (the title
  // before transcripts load) passes through untouched for SpliceAI Lookup
  // to parse itself.
  if (!/^[cn]\./.test(parts.change)) return transcriptHgvs.trim();

  // The title's own gene and protein win: the app-level values describe
  // the same variant but can lag a lookup behind.
  const gene = parts.gene || geneSymbol || null;
  const protein = parts.protein || proteinChange || null;
  const withGene = gene ? `${parts.transcript}(${gene}):${parts.change}` : `${parts.transcript}:${parts.change}`;
  return protein ? `${withGene} (${protein})` : withGene;
}

export function spliceAiLookupLink(
  transcriptHgvs: string | null | undefined,
  geneSymbol: string | null | undefined,
  proteinChange: string | null | undefined,
  clinvarPreferredName: string | null | undefined,
): string | null {
  const variantString = spliceAiVariantString(transcriptHgvs, geneSymbol, proteinChange, clinvarPreferredName);
  if (!variantString) return null;
  return `https://spliceailookup.broadinstitute.org/#variant=${encodeURIComponent(variantString)}&hg=38&bc=basic&distance=500&mask=0&ra=0`;
}
