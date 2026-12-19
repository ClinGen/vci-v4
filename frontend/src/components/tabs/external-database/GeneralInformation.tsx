// General Information (prototype GeneralInformationSection.jsx): the
// record's classification parameters, ClinVar's view of the variant, links
// to other variant resources, and the status of the external lookups.
import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "../../ui/Card";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { Table, THead, TBody, TR, TH, TD } from "../../ui/Table";
import { ExtIcon } from "../../ui/ExtIcon";
import ExternalDataSourcesPanel from "../../ExternalDataSourcesPanel";
import { maneSelectRow } from "../../../lib/ensemblClient";
import { erepoSearchLink } from "../../../lib/erepoLink";
import { genomicHgvsToGnomadId } from "../../../lib/gnomadClient";
import { brcaExchangeLink, lovdLink } from "../../../lib/otherEvidenceLinks";
import { INHERITANCE_OPTIONS } from "../../../lib/referenceData";
import { fetchClinvar, requeryAlleleRegistry } from "../../../store/generalInformation";
import { useAppDispatch, useAppSelector } from "../../../store/hooks";
import {
  cancelModeOfInheritanceChange,
  confirmModeOfInheritanceChange,
  requestModeOfInheritanceChange,
  selectPendingMoiAffectedCount,
} from "../../../store/modeOfInheritance";
import { fetchLdhPredictors, fetchTranscripts } from "../../../store/predictedEffect";
import { defaultVisibleInterpretationCount, selectGermlineInterpretations, submissionSummaryRows } from "../../../store/selectors/clinvar";
import { selectDisplayVariant } from "../../../store/selectors/variant";
import { selectClinvar } from "../../../store/slices/clinvar";
import { selectLdhLookup, selectTranscriptLookup } from "../../../store/slices/predictedEffect";
import {
  selectAlleleRegistryLookup,
  selectDiseaseTerm,
  selectInheritanceSet,
  selectModeOfInheritance,
  selectVariantHgvs,
  setDiseaseTerm,
  setOtherInheritanceText,
} from "../../../store/slices/record";
import { selectPendingModeOfInheritance } from "../../../store/slices/ui";

const GeneralInformation = () => {
  const dispatch = useAppDispatch();
  const variantHgvs = useAppSelector(selectVariantHgvs);
  const { value: modeOfInheritance, otherText: otherInheritanceText } = useAppSelector(selectModeOfInheritance);
  const inheritanceSet = useAppSelector(selectInheritanceSet);
  const diseaseTerm = useAppSelector(selectDiseaseTerm);
  const pendingModeOfInheritance = useAppSelector(selectPendingModeOfInheritance);
  const moiChangeAffectedCount = useAppSelector(selectPendingMoiAffectedCount);
  const variant = useAppSelector(selectDisplayVariant);
  const alleleRegistry = useAppSelector(selectAlleleRegistryLookup);
  const transcripts = useAppSelector(selectTranscriptLookup);
  const ldh = useAppSelector(selectLdhLookup);
  const clinvar = useAppSelector(selectClinvar);
  const germlineInterpretations = useAppSelector(selectGermlineInterpretations);
  const [showAllInterpretations, setShowAllInterpretations] = useState(false);

  const erepoSearchHref = erepoSearchLink(variant.caid);
  const lovdHref = lovdLink(variant.geneSymbol, variant.genomic37);
  const brcaExchangeHref = brcaExchangeLink(variant.caid);
  const gnomadId = genomicHgvsToGnomadId(variant.genomic38);
  const clinvarSummary = clinvar.data?.summary ?? null;
  const defaultVisibleCount = defaultVisibleInterpretationCount(germlineInterpretations);
  const visibleInterpretations = showAllInterpretations ? germlineInterpretations : germlineInterpretations.slice(0, defaultVisibleCount);
  const summaryRows = submissionSummaryRows(germlineInterpretations);
  // Badged only when the Community Standard Title is the MANE Select
  // transcript's, the only transcript this screen shows.
  const maneRow = maneSelectRow(transcripts.data);
  const isVariantHgvsMane = !!maneRow && maneRow.communityStandardTitle === variantHgvs;

  return (
    <div className="space-y-4">
      <Card tone="action">
        <CardHeader className="pb-4">
          <CardTitle className="text-lg">Classification Parameters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2 mb-6">
            <label className="text-xs font-semibold text-gray-700 block">Transcript (Community Standard Title)</label>
            <div className="w-full border rounded-md p-2 bg-gray-50 font-mono text-xs flex items-center gap-2 min-h-[34px]">
              <span>{variantHgvs || "—"}</span>
              {isVariantHgvsMane && <Badge className="bg-yellow-100 text-yellow-800 flex-none">MANE Select</Badge>}
            </div>
            <p className="text-xs text-gray-500">
              This prototype only supports the Community Standard Title for this variant -- usually that will be on a
              MANE Select transcript.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-gray-700 block">
                Mode of inheritance <span className="text-red-500">*</span>
              </label>
              <select
                className={`w-full border rounded-md p-2 bg-white ${!inheritanceSet ? "border-gray-300 bg-gray-100" : ""}`}
                value={modeOfInheritance}
                onChange={(e) => dispatch(requestModeOfInheritanceChange(e.target.value))}
              >
                <option value="">Select mode of inheritance...</option>
                {INHERITANCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {pendingModeOfInheritance !== null && (
                <div className="mt-2 border-2 border-amber-300 bg-amber-50 rounded-md p-3">
                  <p className="text-xs text-amber-800 flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 flex-none mt-0.5" />
                    {moiChangeAffectedCount} proband{moiChangeAffectedCount === 1 ? "" : "s"} already saved in Clinical
                    and Locus will need review — the scoring table (monoallelic vs. biallelic) differs by inheritance
                    pattern. The evidence itself won't be lost, but affected CLN_AFF scores will show as unscored until
                    each is reopened and re-saved.
                  </p>
                  <div className="flex gap-2 mt-2">
                    <Button size="sm" className="bg-amber-700 hover:bg-amber-600" onClick={() => dispatch(confirmModeOfInheritanceChange())}>
                      Confirm switch
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => dispatch(cancelModeOfInheritanceChange())}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
              {modeOfInheritance === "Other" && (
                <input
                  className={`w-full border rounded-md p-2 mt-2 ${otherInheritanceText.trim().length === 0 ? "border-gray-300 bg-gray-100" : ""}`}
                  placeholder="Specify mode of inheritance"
                  value={otherInheritanceText}
                  onChange={(e) => dispatch(setOtherInheritanceText(e.target.value))}
                />
              )}
              <p className="text-xs text-gray-600">
                Required before <b>scoring</b> can start.
              </p>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-semibold text-gray-700 block">Disease term (MONDO)</label>
              <input
                className="w-full border rounded-md p-2"
                placeholder="Enter disease term"
                value={diseaseTerm}
                onChange={(e) => dispatch(setDiseaseTerm(e.target.value))}
              />
              <p className="text-xs text-gray-600">Use free text for prototype.</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card tone="reference">
        <CardHeader>
          <CardTitle>Approved Interpretations for this variant by a ClinGen Expert Panel</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-gray-600 mb-3">
            Not wired up as a live table yet -- search the ClinGen Evidence Repository directly for this variant.
          </p>
          <a
            href={erepoSearchHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-blue-600 font-medium hover:underline"
          >
            Search the Evidence Repository{variant.caid ? ` for ${variant.caid}` : ""} <ExtIcon />
          </a>
        </CardContent>
      </Card>

      <Card tone="reference">
        <CardHeader>
          <CardTitle>Overall ClinVar Interpretation</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-end mb-3">
            <a
              href={variant.clinvarUrl || "#"}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-blue-600 font-medium text-xs"
            >
              View in ClinVar <ExtIcon />
            </a>
          </div>
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div className="space-y-3">
              <div>
                <span className="font-semibold text-gray-700">Review status:</span>{" "}
                <span className="text-gray-700">{clinvarSummary?.reviewStatus || "—"}</span>
              </div>
              <div>
                <span className="font-semibold text-gray-700">Classification:</span>{" "}
                <span className="text-gray-700">{clinvarSummary?.classification || "—"}</span>
              </div>
            </div>
            <div className="space-y-3">
              <div>
                <span className="font-semibold text-gray-700">Last evaluated:</span>{" "}
                <span className="text-gray-700">{clinvarSummary?.lastEvaluated || "—"}</span>
              </div>
              <div>
                <span className="font-semibold text-gray-700">Submissions:</span>{" "}
                <span className="text-gray-700">{clinvar.data?.submissions.length ?? clinvarSummary?.submissionCount ?? "—"}</span>
              </div>
            </div>
          </div>
          {summaryRows.length > 0 && (
            <div className="mt-4 pt-3 border-t border-gray-100">
              <div className="text-xs font-semibold text-gray-700 mb-2">Submission summary</div>
              <div className="flex flex-wrap gap-2">
                {summaryRows.map(([label, count]) => (
                  <span key={label} className="inline-flex items-center gap-1.5 text-xs bg-gray-100 text-gray-700 rounded-full px-2.5 py-1">
                    <span>{label}</span>
                    <span className="font-mono font-semibold">{count}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card tone="reference">
        <CardHeader>
          <CardTitle>Germline Interpretations Submitted to ClinVar</CardTitle>
          <p className="text-xs text-gray-600 mt-1">
            {germlineInterpretations.length} total submissions
            {variant.clinvarId && (
              <>
                {" "}
                for Variation ID <span className="font-mono">{variant.clinvarId}</span>
              </>
            )}
          </p>
        </CardHeader>
        <CardContent>
          {germlineInterpretations.length === 0 ? (
            <p className="text-gray-500 italic text-center py-3">No ClinVar data fetched yet -- see External Data Sources below.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <THead>
                  <TR className="border-b border-gray-200">
                    <TH>Classification (Last evaluated)</TH>
                    <TH>Review Status (Assertion method)</TH>
                    <TH>Condition(s) (Mode of Inheritance)</TH>
                    <TH>Submitter</TH>
                    <TH>Submission accession</TH>
                  </TR>
                </THead>
                <TBody>
                  {visibleInterpretations.map((r, i) => {
                    const isExpertPanel = (r.reviewStatus || "").toLowerCase().includes("reviewed by expert panel");
                    return (
                      <TR
                        key={r.accession ?? i}
                        className={`${i < visibleInterpretations.length - 1 ? "border-b border-gray-100" : ""} ${isExpertPanel ? "bg-amber-50" : ""}`}
                      >
                        <TD>
                          <div className="text-gray-700">{r.classification || <span className="text-gray-500 italic">Not provided</span>}</div>
                          {r.lastEvaluated && <div className="text-xs text-gray-600">({r.lastEvaluated})</div>}
                        </TD>
                        <TD className="text-gray-700">
                          <div className="flex items-center gap-1.5">
                            {r.reviewStatus}
                            {isExpertPanel && <Badge className="bg-amber-200 text-amber-900 flex-none">Expert Panel</Badge>}
                          </div>
                          {r.assertionMethod && <div className="text-xs text-blue-600 mt-0.5">{r.assertionMethod}</div>}
                        </TD>
                        <TD className="text-gray-700">
                          <div>
                            {r.condition} {r.conditionSource && <span className="text-xs text-gray-500">[{r.conditionSource}]</span>}
                          </div>
                          <div className="text-xs text-gray-600 mt-0.5">
                            {r.modeOfInheritance || <span className="text-gray-500">{"–"}</span>}
                          </div>
                        </TD>
                        <TD className="text-blue-600">{r.submitter}</TD>
                        <TD className="text-gray-500 font-mono text-xs">{r.accession}</TD>
                      </TR>
                    );
                  })}
                </TBody>
              </Table>
              <div className="mt-4 text-xs text-gray-700 text-center">
                Showing {visibleInterpretations.length} of {germlineInterpretations.length} total Germline Interpretations.{" "}
                {!showAllInterpretations && germlineInterpretations.length > visibleInterpretations.length && (
                  <button className="text-blue-600 font-medium" onClick={() => setShowAllInterpretations(true)}>
                    Show all {germlineInterpretations.length} interpretations
                  </button>
                )}
                {showAllInterpretations && germlineInterpretations.length > defaultVisibleCount && (
                  <button className="text-blue-600 font-medium" onClick={() => setShowAllInterpretations(false)}>
                    Show fewer
                  </button>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card tone="reference">
        <CardHeader>
          <CardTitle>Variant Evidence Resources</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="flex items-center justify-between py-2 border-b border-gray-100">
              <a href={variant.arUrl || "#"} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-blue-600 font-medium">
                ClinGen Allele Registry <ExtIcon />
              </a>
              <span className="font-mono text-blue-600">{variant.caid || "—"}</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-gray-100">
              <a href={variant.dbsnpUrl || "#"} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-blue-600 font-medium">
                dbSNP <ExtIcon />
              </a>
              <span className="font-mono text-blue-600">{variant.rsid || "—"}</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-gray-100">
              <a
                href={gnomadId ? `https://gnomad.broadinstitute.org/variant/${gnomadId}?dataset=gnomad_r4` : "#"}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-blue-600 font-medium"
              >
                gnomAD Browser v4.1 <ExtIcon />
              </a>
              <span className="font-mono text-blue-600 text-xs">{variant.genomic38 || "—"}</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-gray-100">
              <a href={lovdHref || "#"} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-blue-600 font-medium">
                Leiden Open Variation Database (LOVD) <ExtIcon />
              </a>
              {!lovdHref && <span className="text-gray-500 text-xs italic">Waiting on gene symbol/GRCh37 coordinates</span>}
            </div>
            <div className="flex items-center justify-between py-2">
              <a href={brcaExchangeHref || "#"} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-blue-600 font-medium">
                BRCA Exchange <ExtIcon />
              </a>
              {!brcaExchangeHref && <span className="text-gray-500 text-xs italic">Waiting on CAID</span>}
            </div>
          </div>
          <p className="text-xs text-gray-500 mt-3">
            ClinGen Allele Registry, dbSNP, and gnomAD were validated against real examples with confirmed URL patterns;
            LOVD and BRCA Exchange below were each built from a single real example rather than documentation, so they
            aren't validated to work for a variant in general, and may not.
          </p>
        </CardContent>
      </Card>

      <ExternalDataSourcesPanel
        sources={[
          {
            key: "alleleRegistry",
            label: "ClinGen Allele Registry",
            description: "CAID, ClinVar, dbSNP rsID, GRCh38 coordinates -- the variant chosen on the entry screen.",
            status: alleleRegistry.status,
            error: alleleRegistry.error,
            lastFetchedAt: alleleRegistry.fetchedAt,
            onRetry: () => dispatch(requeryAlleleRegistry()),
            retryDisabled: !variant.caid,
          },
          {
            key: "ldh",
            label: "ClinGen Linked Data Hub",
            description:
              "In silico predictor scores (Predicted Effect tab); also backfills ClinVar/dbSNP here when the Allele Registry doesn't have them.",
            status: ldh.status,
            error: ldh.error,
            lastFetchedAt: ldh.fetchedAt,
            onRetry: () => dispatch(fetchLdhPredictors()),
            retryDisabled: !variant.caid,
          },
          {
            key: "ensemblVep",
            label: "Ensembl VEP",
            description: "RefSeq/Ensembl transcript tables (Predicted Effect tab) -- also what the Transcript picker above uses.",
            status: transcripts.status,
            error: transcripts.error,
            lastFetchedAt: transcripts.fetchedAt,
            onRetry: () => dispatch(fetchTranscripts()),
            retryDisabled: !variant.genomic38,
          },
          {
            key: "clinvar",
            label: "NCBI ClinVar (E-utilities)",
            description:
              "Classification, review status, and germline submissions. The least certain of these integrations -- E-utilities predate CORS-friendly API design, so this may simply fail to reach the network rather than return a data problem.",
            status: clinvar.status,
            error: clinvar.error,
            lastFetchedAt: clinvar.fetchedAt,
            onRetry: () => dispatch(fetchClinvar()),
            retryDisabled: !variant.clinvarId,
          },
        ]}
      />
    </div>
  );
};

export default GeneralInformation;
