import { ChevronDown, ChevronRight } from "lucide-react";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { selectResolvedVariant, selectVariantHgvs } from "../../store/slices/record";
import { selectVariantInfoCollapsed, toggleVariantInfoCollapsed } from "../../store/slices/ui";
import { selectDisplayVariant } from "../../store/selectors/variant";
import { ucscLinkForGenomicHgvs, ensemblLinkForGenomicHgvs, ncbiVariationViewerLinkForGenomicHgvs } from "../../lib/genomeBrowserLinks";

// The Linked Data Hub lookup that backfills ClinVar when the Allele Registry
// has none. Not wired yet (Phase 2), so the ClinVar row's fallback shows its
// idle state; the demo variant has a ClinVar ID, so the link shows instead.
type LdhStatus = "idle" | "loading" | "error" | "success";
const LDH_STATUS: LdhStatus = "idle";

function BrowserLink({ href, label }: { href: string | null; label: string }) {
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-blue-600">{label}</a>
  ) : (
    <span className="text-gray-500">{label}</span>
  );
}

const VariantInfo = () => {
  const dispatch = useAppDispatch();
  const collapsed = useAppSelector(selectVariantInfoCollapsed);
  const resolvedVariant = useAppSelector(selectResolvedVariant);
  const variantHgvs = useAppSelector(selectVariantHgvs);
  const variant = useAppSelector(selectDisplayVariant);
  const ldhStatus = LDH_STATUS as LdhStatus;

  const ucscHg38 = ucscLinkForGenomicHgvs(variant.genomic38, "GRCh38");
  const ucscHg19 = ucscLinkForGenomicHgvs(variant.genomic37, "GRCh37");
  const ensemblHg38 = ensemblLinkForGenomicHgvs(variant.genomic38, "GRCh38");
  const ensemblHg19 = ensemblLinkForGenomicHgvs(variant.genomic37, "GRCh37");
  const ncbiHg38 = ncbiVariationViewerLinkForGenomicHgvs(variant.genomic38, "GRCh38");
  const ncbiHg19 = ncbiVariationViewerLinkForGenomicHgvs(variant.genomic37, "GRCh37");

  return (
    <div>
      <button
        type="button"
        onClick={() => dispatch(toggleVariantInfoCollapsed())}
        className="w-full flex items-center justify-between mb-3 text-left"
      >
        <h2 className="font-serif text-base font-bold text-gray-900">Variant Information</h2>
        {collapsed ? (
          <ChevronRight className="h-4 w-4 text-gray-500 flex-none" />
        ) : (
          <ChevronDown className="h-4 w-4 text-gray-500 flex-none" />
        )}
      </button>
      {!collapsed && (
        <>
          <div className="space-y-3 text-xs">
            <div className="font-medium text-gray-900">{variantHgvs || "—"}</div>
            <div className="flex justify-between">
              <span className="text-gray-700">Protein change:</span>
              <span>{variant.proteinChange || "—"}</span>
            </div>
            <div className="flex justify-between items-baseline gap-2">
              <span className="text-gray-700 flex-none">ClinVar:</span>
              {variant.clinvarId ? (
                <a href={variant.clinvarUrl || undefined} target="_blank" rel="noopener noreferrer" className="text-blue-600 text-right">
                  {variant.clinvarId}
                </a>
              ) : ldhStatus === "loading" ? (
                <span className="text-gray-500 text-xs">Checking LDH...</span>
              ) : (
                <button
                  type="button"
                  className="text-blue-600 text-xs underline hover:no-underline"
                  title="Allele Registry didn't return ClinVar for this variant -- check ClinGen's Linked Data Hub instead"
                >
                  {ldhStatus === "error" ? "Not found via LDH -- retry" : ldhStatus === "success" ? "ClinVar not found -- retry" : "— check LDH"}
                </button>
              )}
            </div>
            <div className="flex justify-between">
              <span className="text-gray-700">Allele Registry:</span>
              {variant.caid ? (
                <a href={variant.arUrl || undefined} target="_blank" rel="noopener noreferrer" className="text-blue-600">
                  {variant.caid}
                </a>
              ) : (
                <span className="text-gray-500">{"—"}</span>
              )}
            </div>
            <div className="flex justify-between">
              <span className="text-gray-700">dbSNP:</span>
              {variant.rsid ? (
                <a href={variant.dbsnpUrl || undefined} target="_blank" rel="noopener noreferrer" className="text-blue-600">
                  {variant.rsid}
                </a>
              ) : (
                <span className="text-gray-500">{"—"}</span>
              )}
            </div>
            {/* The same position in two builds, grouped tightly. */}
            <div className="space-y-0.5">
              <div className="flex justify-between">
                <span className="text-gray-700">GRCh38:</span>
                <span className="font-mono text-xs">{variant.genomic38 || "—"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-700">GRCh37:</span>
                <span className="font-mono text-xs">{variant.genomic37 || "—"}</span>
              </div>
            </div>
            {/* Genome browser links for the coordinates above. */}
            <div className="space-y-0.5">
              <div className="flex justify-between">
                <span className="text-gray-700">UCSC:</span>
                <span className="flex items-center gap-1.5">
                  <BrowserLink href={ucscHg38} label="hg38" />
                  <span className="text-gray-500">|</span>
                  <BrowserLink href={ucscHg19} label="hg19" />
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-700">Ensembl:</span>
                <span className="flex items-center gap-1.5">
                  <BrowserLink href={ensemblHg38} label="GRCh38" />
                  <span className="text-gray-500">|</span>
                  <BrowserLink href={ensemblHg19} label="GRCh37" />
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-700">NCBI:</span>
                <span className="flex items-center gap-1.5">
                  <BrowserLink href={ncbiHg38} label="GRCh38" />
                  <span className="text-gray-500">|</span>
                  <BrowserLink href={ncbiHg19} label="GRCh37" />
                </span>
              </div>
            </div>
          </div>
          {!resolvedVariant && (
            <p className="text-[11px] text-amber-700 mt-2">
              Not resolved via the Allele Registry yet -- identifiers above may be incomplete. See External Data Sources
              on the General Information tab to retry.
            </p>
          )}
        </>
      )}
    </div>
  );
}

export default VariantInfo;
