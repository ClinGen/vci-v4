// Predicted Effect's reference data (PredictedEffectSection.jsx:732-821):
// the Ensembl VEP transcript tables, the Linked Data Hub's in silico
// predictor scores, the splice predictor launch links, and the panel that
// requeries both sources. Until Phase 2 wires our API, the lookups answer
// from lib/demoData.ts (store/predictedEffect.ts).
import ExternalDataSourcesPanel from "../../ExternalDataSourcesPanel";
import { PredictorTables } from "../../PredictorTables";
import { TranscriptTables } from "../../TranscriptTables";
import { Disclosure } from "../../ui/Disclosure";
import { ExtIcon } from "../../ui/ExtIcon";
import { Table, TBody, TD, TH, THead, TR } from "../../ui/Table";
import { ucscLinkForGenomicHgvs } from "../../../lib/genomeBrowserLinks";
import { spliceAiLookupLink } from "../../../lib/spliceAiLink";
import { useAppDispatch, useAppSelector } from "../../../store/hooks";
import { fetchLdhPredictors, fetchTranscripts } from "../../../store/predictedEffect";
import { selectManeTranscript } from "../../../store/selectors/predictedEffect";
import { selectDisplayVariant } from "../../../store/selectors/variant";
import { selectLdhLookup, selectPeDraft, selectTranscriptLookup, selectVariantType } from "../../../store/slices/predictedEffect";
import { selectResolvedVariant, selectVariantHgvs } from "../../../store/slices/record";

export function PredictedEffectEvidence() {
  const dispatch = useAppDispatch();
  const variant = useAppSelector(selectDisplayVariant);
  const variantHgvs = useAppSelector(selectVariantHgvs);
  const resolvedVariant = useAppSelector(selectResolvedVariant);
  const transcripts = useAppSelector(selectTranscriptLookup);
  const ldh = useAppSelector(selectLdhLookup);
  const maneTranscript = useAppSelector(selectManeTranscript);
  const variantType = useAppSelector(selectVariantType);
  // REVEL prefills the missense score only while it is the chosen tool (slices/predictedEffect.ts, ldhFetchSucceeded).
  const revelIsChosenTool = useAppSelector((state) => selectPeDraft(state).misAaPredictor === "REVEL");

  const ucscHg38 = ucscLinkForGenomicHgvs(variant.genomic38, "GRCh38");
  const ucscHg19 = ucscLinkForGenomicHgvs(variant.genomic37, "GRCh37");
  const spliceAiHref = spliceAiLookupLink(variantHgvs, variant.geneSymbol, variant.proteinChange, resolvedVariant?.clinvarPreferredName);

  return (
    <>
      <Disclosure title="Predicted Effect Evidence" description="Predicted impact of this variant" defaultOpen={true}>
        <div className="space-y-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-base font-bold text-gray-900">Transcript Information</h3>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-gray-600">View in UCSC:</span>
                {ucscHg38 ? (
                  <a href={ucscHg38} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-blue-600 font-medium hover:underline">
                    <ExtIcon className="h-3.5 w-3.5" /> GRCh38/hg38
                  </a>
                ) : (
                  <span className="text-gray-500 italic">GRCh38 -- no coordinates yet</span>
                )}
                <span className="text-gray-500">/</span>
                {ucscHg19 ? (
                  <a href={ucscHg19} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-blue-600 font-medium hover:underline">
                    <ExtIcon className="h-3.5 w-3.5" /> GRCh37/hg19
                  </a>
                ) : (
                  <span className="text-gray-500 italic">GRCh37 -- no coordinates yet</span>
                )}
              </div>
            </div>
            <TranscriptTables refSeqRows={transcripts.data?.refSeqTranscripts} ensemblRows={transcripts.data?.ensemblTranscripts} />
          </div>

          <div className="space-y-3">
            <h3 className="font-serif text-base font-bold text-gray-900">In silico predictors</h3>
            {ldh.status === "success" && ldh.data?.predictors.REVEL && variantType === "missense" && revelIsChosenTool && (
              <p className="text-xs text-green-700">REVEL&apos;s score also updated the Missense Effect scoring input above.</p>
            )}
            <PredictorTables livePredictors={ldh.data?.predictors} maneTranscript={maneTranscript} />
          </div>

          <div className="space-y-3">
            <div className="border border-gray-200 rounded-md overflow-hidden bg-white">
              <div className="bg-gray-50 px-4 py-3 border-b border-gray-200">
                <span className="font-serif font-bold text-gray-900">
                  Predictors for Splicing Assessment <span className="font-sans font-normal text-gray-600">(2)</span>
                </span>
                <div className="text-xs text-gray-500 mt-0.5">
                  External tools -- run there, then record the resulting predictor/score above. SpliceAI and Pangolin are both run by the same
                  site (spliceailookup.broadinstitute.org, non-commercial/ academic use per its GPLv3 + CC BY NC 4.0 license), so both links land
                  on one page with both models&apos; scores.
                </div>
              </div>
              <div className="overflow-x-auto">
                <Table>
                  <THead className="bg-gray-50">
                    <TR>
                      <TH className="text-center">Tool</TH>
                      <TH className="text-center">Analyze</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {[
                      { tool: "SpliceAI", href: spliceAiHref },
                      { tool: "Pangolin", href: spliceAiHref },
                    ].map((row) => (
                      <TR key={row.tool} className="hover:bg-gray-50">
                        <TD className="text-center font-medium text-gray-800">{row.tool}</TD>
                        <TD className="text-center">
                          <a
                            href={row.href || "#"}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-1 text-blue-600 font-medium hover:text-blue-800"
                          >
                            Launch <ExtIcon className="h-3.5 w-3.5" />
                          </a>
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </div>
            </div>
          </div>
        </div>
      </Disclosure>

      <ExternalDataSourcesPanel
        sources={[
          {
            key: "ensemblVep",
            label: "Ensembl VEP",
            description: "RefSeq/Ensembl transcript tables above.",
            status: transcripts.status,
            error: transcripts.error,
            lastFetchedAt: transcripts.fetchedAt,
            onRetry: () => dispatch(fetchTranscripts()),
            retryDisabled: !variant.genomic38,
          },
          {
            key: "ldh",
            label: "ClinGen Linked Data Hub",
            description:
              "In silico predictor scores above; also backfills the ClinVar/dbSNP shown on General Information when the Allele Registry doesn't have them.",
            status: ldh.status,
            error: ldh.error,
            lastFetchedAt: ldh.fetchedAt,
            onRetry: () => dispatch(fetchLdhPredictors()),
            retryDisabled: !variant.caid,
          },
        ]}
      />
    </>
  );
}
