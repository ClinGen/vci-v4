// gnomAD reference data under the Population scoring card: the GroupMax
// FAF table, the per-ancestry breakdown and the gnomAD row of the external
// data sources panel (prototype PopulationObservationsSection.jsx:833-1044).
// Shows the session's gnomAD lookup (store/population.ts).
import { useState } from "react";
import { ChevronDown, SearchX } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "../../ui/Card";
import { Table, THead, TBody, TR, TH, TD } from "../../ui/Table";
import { Badge } from "../../ui/Badge";
import { CSpecMatchBadge } from "../../ui/CSpecGuidance";
import { ExternalLinkIconSvg } from "../../ui/ExtIcon";
import { Disclosure } from "../../ui/Disclosure";
import ExternalDataSourcesPanel from "../../ExternalDataSourcesPanel";
import { gnomadRegionUrl } from "../../../lib/gnomadClient";
import { useAppDispatch, useAppSelector } from "../../../store/hooks";
import { fetchGnomad } from "../../../store/population";
import { selectGnomadLookup } from "../../../store/slices/population";
import { selectCriteriaDoc } from "../../../store/slices/record";

const DASH = "—";

/* Which region flags exist, and which this app can see. Useful the first
   time a curator wonders why a flag they know isn't listed, noise after
   that, hence collapsed. */
function RegionFlagNote() {
  const [open, setOpen] = useState(false);
  return (
    <div className="text-center mt-1">
      <button onClick={() => setOpen(!open)} className="inline-flex items-center gap-1 text-[11px] text-blue-700 hover:text-blue-900">
        <ChevronDown className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`} />
        Where these come from
      </button>
      {open && (
        <p className="text-xs text-gray-600 mt-1 max-w-2xl mx-auto text-left">
          <span className="font-mono">non_par</span> is derived from the variant&apos;s GRCh38 coordinates;{" "}
          <span className="font-mono">lcr</span> and <span className="font-mono">segdup</span> come from gnomAD.{" "}
          <span className="font-mono">fail_interval_qc</span>, <span className="font-mono">outside_ukb_capture_region</span> and{" "}
          <span className="font-mono">outside_broad_capture_region</span> are only published in gnomAD&apos;s downloadable Hail Tables, not
          its browser API, so they can&apos;t be shown here.
        </p>
      )}
    </div>
  );
}

function filtersBadgeClass(filters: string | undefined): string {
  if (filters === undefined) return "bg-gray-100 text-gray-500";
  return filters === "Pass" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800";
}

export function GnomadSection() {
  const dispatch = useAppDispatch();
  const gnomad = useAppSelector(selectGnomadLookup);
  const criteriaDoc = useAppSelector(selectCriteriaDoc);

  const gnomadData = gnomad.data;
  const variantIdInput = gnomad.variantId;
  const sourceLabel = gnomadData?.datasetLabel || "gnomAD v4.1.1";
  const regionUrl = gnomadRegionUrl(variantIdInput);
  // Highest-frequency ancestry group first, sorted on the ratio rather than
  // the rounded `af` string.
  const ancestryRows = [...(gnomadData?.ancestryRows ?? [])].sort((a, b) => (b.an ? b.ac / b.an : 0) - (a.an ? a.ac / a.an : 0));
  const show = (value: number | string | null | undefined) => (gnomadData ? (value ?? DASH) : DASH);

  return (
    <>
      <Card tone="reference">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <CardTitle>gnomAD v4 GroupMax Filtering Allele Frequency</CardTitle>
              <CSpecMatchBadge criteriaDoc={criteriaDoc} />
            </div>
            <div className="flex items-center gap-4 flex-none">
              <a
                href={variantIdInput.trim() ? `https://gnomad.broadinstitute.org/variant/${variantIdInput}?dataset=gnomad_r4` : "#"}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 text-xs font-medium flex items-center gap-1"
              >
                Link to variant in gnomAD v4 <ExternalLinkIconSvg />
              </a>
              {regionUrl && (
                <a
                  href={regionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 text-xs font-medium flex items-center gap-1"
                  title="gnomAD region page (±100 bp), which shows exome and genome coverage"
                >
                  View region coverage in gnomAD v4 <ExternalLinkIconSvg />
                </a>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {/* Replaces the table rather than sitting above it: a grid of em
              dashes next to "not in gnomAD" reads as numbers that failed to
              load. */}
          {gnomad.status === "not-found" ? (
            <div className="flex items-start gap-2.5 rounded-md border border-gray-200 bg-gray-50 px-3 py-3">
              <SearchX className="h-4 w-4 flex-none mt-0.5 text-gray-500" />
              <p className="text-xs font-semibold text-gray-900">
                Query successful {DASH} {sourceLabel} has no record of this variant
                {variantIdInput.trim() ? <span className="font-mono font-normal text-gray-600"> ({variantIdInput.trim()})</span> : null}
              </p>
              {regionUrl && (
                <a
                  href={regionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-auto text-blue-600 text-xs font-medium flex items-center gap-1 flex-none"
                >
                  Check region coverage <ExternalLinkIconSvg />
                </a>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table className="table-fixed">
                <THead>
                  {/* Widths are pinned because the AC0 and region flag rows
                      span the data columns with prose, which would otherwise
                      decide the column widths. */}
                  <TR className="border-b-2 border-gray-200">
                    <TH className="w-[31%]"></TH>
                    <TH className="text-center w-[23%]">Exomes</TH>
                    <TH className="text-center w-[23%]">Genomes</TH>
                    <TH className="text-center w-[23%]">Total</TH>
                  </TR>
                </THead>
                <TBody>
                  <TR className="border-b border-gray-100">
                    <TD className="font-medium text-gray-700">Filters</TD>
                    <TD className="text-center">
                      <Badge className={filtersBadgeClass(gnomadData?.exomeFilters)}>{gnomadData ? gnomadData.exomeFilters : DASH}</Badge>
                    </TD>
                    <TD className="text-center">
                      <Badge className={filtersBadgeClass(gnomadData?.genomeFilters)}>{gnomadData ? gnomadData.genomeFilters : DASH}</Badge>
                    </TD>
                    <TD></TD>
                  </TR>
                  {gnomadData?.hasAnyAc0 && (
                    <TR className="border-b border-gray-100">
                      <TD className="font-medium text-amber-800">AC0</TD>
                      <TD colSpan={3} className="text-amber-800">
                        Allele count is zero after removing low-confidence data and the <span className="font-mono">ac0</span> QC flag has been
                        set. Curators must decide how to proceed.
                      </TD>
                    </TR>
                  )}
                  <TR className="border-b border-gray-100">
                    <TD className="font-medium text-gray-700">Allele Count</TD>
                    <TD className="text-center font-mono">{show(gnomadData?.exomeAc)}</TD>
                    <TD className="text-center font-mono">{show(gnomadData?.genomeAc)}</TD>
                    <TD className="text-center font-mono font-semibold">{show(gnomadData?.totalAc)}</TD>
                  </TR>
                  <TR className="border-b border-gray-100">
                    <TD className="font-medium text-gray-700">Allele Number</TD>
                    <TD className="text-center font-mono">{show(gnomadData?.exomeAn)}</TD>
                    <TD className="text-center font-mono">{show(gnomadData?.genomeAn)}</TD>
                    <TD className="text-center font-mono font-semibold">{show(gnomadData?.totalAn)}</TD>
                  </TR>
                  <TR className="border-b border-gray-100">
                    <TD className="font-medium text-gray-700">Allele Frequency</TD>
                    <TD className="text-center font-mono text-xs">{show(gnomadData?.exomeAf)}</TD>
                    <TD className="text-center font-mono text-xs">{show(gnomadData?.genomeAf)}</TD>
                    <TD className="text-center font-mono text-xs font-semibold">{show(gnomadData?.totalAf)}</TD>
                  </TR>
                  <TR className="border-b border-gray-100">
                    <TD className="font-medium text-gray-700">
                      Grpmax Filtering AF <span className="text-xs text-gray-600">(95% CI)</span>
                    </TD>
                    <TD className="text-center font-mono text-xs">{show(gnomadData?.exomeGrpmaxFaf)}</TD>
                    <TD className="text-center font-mono text-xs">{show(gnomadData?.genomeGrpmaxFaf)}</TD>
                    <TD className="text-center font-mono text-xs font-semibold">{gnomadData?.grpmaxFaf ?? DASH}</TD>
                  </TR>
                  <TR className="border-b border-gray-100">
                    <TD className="font-medium text-gray-700">Number of homozygotes</TD>
                    <TD className="text-center font-mono">{show(gnomadData?.exomeHom)}</TD>
                    <TD className="text-center font-mono">{show(gnomadData?.genomeHom)}</TD>
                    <TD className="text-center font-mono font-semibold">{gnomadData?.totalHom ?? DASH}</TD>
                  </TR>
                  {gnomadData?.isXChromosome && (
                    <TR className="border-b border-gray-100">
                      <TD className="font-medium text-gray-700">Number of hemizygotes</TD>
                      <TD className="text-center font-mono">{gnomadData.exomeHemi ?? DASH}</TD>
                      <TD className="text-center font-mono">{gnomadData.genomeHemi ?? DASH}</TD>
                      <TD className="text-center font-mono font-semibold">{gnomadData.totalHemi ?? DASH}</TD>
                    </TR>
                  )}
                  <TR>
                    <TD className="font-medium text-gray-700 align-top">Region flags</TD>
                    <TD colSpan={3}>
                      {!gnomadData ? (
                        <div className="text-center">{DASH}</div>
                      ) : (
                        <div className="space-y-1.5">
                          {/* Only flags that are set: listing every flag with a
                              "no" made the common unflagged case look busier
                              than a flagged one. */}
                          <div className="flex flex-wrap gap-1.5 justify-center">
                            {gnomadData.regionFlags.length ? (
                              gnomadData.regionFlags.map((k) => (
                                <Badge key={k} className="bg-amber-100 text-amber-900">
                                  {k}
                                </Badge>
                              ))
                            ) : (
                              <Badge className="bg-green-100 text-green-800">None</Badge>
                            )}
                          </div>
                          <RegionFlagNote />
                        </div>
                      )}
                    </TD>
                  </TR>
                </TBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Disclosure
        title={`${sourceLabel} ${gnomadData?.variantId || variantIdInput || "(no variant entered)"} (GRCh38)`}
        description={"Per-ancestry allele counts, numbers, homozygotes and frequency — highest frequency first"}
        defaultOpen={false}
      >
        <div className="overflow-x-auto">
          <Table>
            <THead>
              <TR className="border-b-2 border-gray-200">
                <TH>Genetic Ancestry Group</TH>
                <TH className="text-center">Allele Count</TH>
                <TH className="text-center">Allele Number</TH>
                <TH className="text-center">Homozygotes</TH>
                <TH className="text-center">Allele Frequency</TH>
              </TR>
            </THead>
            <TBody>
              {ancestryRows.length > 0 ? (
                <>
                  {ancestryRows.map((r) => (
                    <TR key={r.group} className="border-b border-gray-100 hover:bg-gray-50">
                      <TD className="font-medium">{r.group}</TD>
                      <TD className="text-center font-mono">{r.ac}</TD>
                      <TD className="text-center font-mono">{r.an}</TD>
                      <TD className="text-center font-mono">{r.hom}</TD>
                      <TD className="text-center font-mono text-xs">{r.af}</TD>
                    </TR>
                  ))}
                  {/* Cumulative XX / XY between the ancestry groups and the
                      total, where gnomAD's own browser puts them. */}
                  {gnomadData && (
                    <>
                      <TR className="border-b border-gray-100 hover:bg-gray-50">
                        <TD className="font-medium">XX</TD>
                        <TD className="text-center font-mono">{gnomadData.xxTotals.ac}</TD>
                        <TD className="text-center font-mono">{gnomadData.xxTotals.an}</TD>
                        <TD className="text-center font-mono">{gnomadData.xxTotals.homozygote_count}</TD>
                        <TD className="text-center font-mono text-xs">{gnomadData.xxTotals.af}</TD>
                      </TR>
                      <TR className="border-b border-gray-100 hover:bg-gray-50">
                        <TD className="font-medium">XY</TD>
                        <TD className="text-center font-mono">{gnomadData.xyTotals.ac}</TD>
                        <TD className="text-center font-mono">{gnomadData.xyTotals.an}</TD>
                        <TD className="text-center font-mono">{gnomadData.xyTotals.homozygote_count}</TD>
                        <TD className="text-center font-mono text-xs">{gnomadData.xyTotals.af}</TD>
                      </TR>
                    </>
                  )}
                  <TR className="border-t-2 border-gray-300 bg-blue-50">
                    <TD className="font-bold text-blue-800">Total</TD>
                    <TD className="text-center font-mono font-bold text-blue-800">{gnomadData ? gnomadData.totalAc : DASH}</TD>
                    <TD className="text-center font-mono font-bold text-blue-800">{gnomadData ? gnomadData.totalAn : DASH}</TD>
                    <TD className="text-center font-mono font-bold text-blue-800">{gnomadData?.totalHom ?? DASH}</TD>
                    <TD className="text-center font-mono font-bold text-blue-800 text-xs">{gnomadData ? gnomadData.totalAf : DASH}</TD>
                  </TR>
                </>
              ) : (
                <TR>
                  <TD colSpan={5} className="text-gray-500 italic text-center py-3">
                    No gnomAD data fetched yet — see External Data Sources below.
                  </TD>
                </TR>
              )}
            </TBody>
          </Table>
        </div>
      </Disclosure>

      <ExternalDataSourcesPanel
        sources={[
          {
            key: "gnomad",
            label: "gnomAD",
            description:
              "Population allele frequency, ancestry breakdown, and homozygote count above — also feeds the real VBC FAF / POP_HMZ scoring inputs.",
            status: gnomad.status,
            error: gnomad.error,
            notFoundText: `Query successful — ${sourceLabel} has no record of this variant`,
            lastFetchedAt: gnomad.fetchedAt,
            onRetry: () => dispatch(fetchGnomad(variantIdInput)),
            retryDisabled: !variantIdInput.trim(),
          },
        ]}
      />
    </>
  );
}
