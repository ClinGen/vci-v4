// Clinical and Locus scores, derived from the clinical slice, the record's
// mode of inheritance and its exon-presence answer with lib/scoring.ts
// (prototype VAS:1622-1774, 1830-1840, ClinicalAndLocusSection.jsx). The
// Clinical tab and its Scored Cases table show them; Save Evidence
// publishes selectClinicalSectionScore. The two evidence forms' Save
// checks, the proband form's record context and the case-control form's
// de novo rate question are at the end.
//
// One rule differs from the prototype: the case-control study counts only
// once saved. The prototype's table shows the study only once saved, but
// its section score, its N/A banner and its "codes" audit text also used
// a study whose form was filled in and closed without saving, so the
// published CLN score could include a study the table didn't show.
import { createSelector } from "@reduxjs/toolkit";
import {
  canonicalJson,
  type CaseControlInput,
  type ClinicalCommentCode,
  type ProbandRecord,
} from "../../lib/curationDocument";
import {
  CASE_ROW_ORDER,
  clnAffAggregate,
  clnAffIsCapped,
  clnAltAggregate,
  clnCcsDnvReasoning,
  clnCcsDnvScore,
  clnCcsEligible,
  clnCcsIsPositive,
  clnCcsReasoning,
  clnCcsScore,
  clnDnvAggregate,
  clnUafAggregate,
  locCombinedScore,
  locPheAfterSegregation,
  locPheAggregate,
  locSegAggregate,
  type CaseContext,
  type CaseRowCode,
} from "../../lib/scoring";
import { isSourceDetailComplete } from "../../lib/sourceDetail";
import type { RootState } from "../index";
import {
  selectCaseControl,
  selectCodeComments,
  selectEvidenceOverrides,
  selectProbandDraft,
  selectProbandScoringMode,
} from "../slices/clinical";
import { selectExonPresence } from "../slices/record";
import type { PublishedScore } from "../slices/status";
import { forcedNAReasonFor, selectForcedNAContext } from "./forcedNA";

// The section name audit entries use.
export const CLINICAL_SECTION_LABEL = "Clinical and Locus Evidence";

export const selectSavedProbands = (state: RootState): ProbandRecord[] => state.clinical.savedProbands;

const selectModeOfInheritanceValue = (state: RootState) => state.record.modeOfInheritance.value;

// The record-level context per-proband scores need: the shared exon
// answer scales CLN_AFF and CLN_DNV (Supplement 4, Tables 1-3).
export const selectClnContext = createSelector([selectExonPresence], (exonPresence): CaseContext => ({ exonPresence }));

// The saved case-control study as a column of the Scored Cases table.
export interface CaseControlObservation {
  label: string;
  source: string;
  caseCount: string;
  cohortSize: string;
  generalComment: string;
  scores: { CLN_CCS: number | null; CLN_DNV: number | null };
  reasoning: { CLN_CCS: string[]; CLN_DNV: string[] };
}

export interface ClinicalScores {
  // The study's own CLN_CCS and de novo (CLN_DNV) values, from its fields
  // as they stand (the case-control form shows these while editing).
  clnCcsValue: number | null;
  clnCcsDnvValue: number | null;
  // >= 5 cases in a cohort of >= 100 (advisory).
  clnCcsIsEligible: boolean;
  // null until the study is saved.
  caseControlObservation: CaseControlObservation | null;
  // A saved study with positive CLN_CCS points: CLN_AFF, CLN_UAF and
  // CLN_ALT read N/A (Supplement 4).
  hasCaseControlData: boolean;
  // Something on the tab is scaled by the exon answer: an affected
  // proband, or a saved study whose cohort de novo status is "Is de novo".
  // Until then the tab doesn't ask it, and changing it isn't a change to
  // Clinical.
  clnUsesExonPresence: boolean;
  // Each case row's computed value before forced NA and ND/NA choices (the
  // prototype's rawScoreFor). The Aggregate column and the ND/NA badges
  // read it.
  raw: Record<CaseRowCode, number | null>;
  // The +10.0 practical cap is holding CLN_AFF down.
  clnAffIsCapped: boolean;
}

export function clinicalScoresFrom(
  probands: ProbandRecord[],
  caseControl: CaseControlInput,
  modeOfInheritance: string,
  clnContext: CaseContext,
): ClinicalScores {
  const { extra } = caseControl;
  const dnvInput = {
    phenotypicSpecificity: caseControl.dnvPhenotypicSpecificity,
    deNovoStatus: caseControl.dnvStatus,
    parentalConfirmation: caseControl.dnvParentalConfirmation,
    region: extra.dnvRegion,
    rate: extra.dnvRate,
  };
  const clnCcsValue = clnCcsScore(caseControl.oddsRatio, caseControl.ciExcludes1, extra);
  const clnCcsDnvValue = clnCcsDnvScore(modeOfInheritance, dnvInput, clnContext);
  const clnCcsIsEligible = clnCcsEligible(caseControl.caseCount, caseControl.cohortSize);

  const caseControlObservation: CaseControlObservation | null = caseControl.saved
    ? {
        label: caseControl.label,
        source: caseControl.source,
        caseCount: caseControl.caseCount,
        cohortSize: caseControl.cohortSize,
        generalComment: caseControl.generalComment,
        scores: { CLN_CCS: clnCcsValue, CLN_DNV: clnCcsDnvValue },
        reasoning: {
          CLN_CCS: clnCcsReasoning({ oddsRatio: caseControl.oddsRatio, ciExcludes1: caseControl.ciExcludes1, isEligible: clnCcsIsEligible, extra }),
          CLN_DNV: clnCcsDnvReasoning(dnvInput),
        },
      }
    : null;
  const countedCcs = caseControlObservation?.scores.CLN_CCS ?? null;
  const countedCcsDnv = caseControlObservation?.scores.CLN_DNV ?? null;

  // LOC_SEG pools every proband's family; a confirmed non-segregation
  // anywhere zeroes LOC_PHE (Supplement 5).
  const locSeg = locSegAggregate(probands, modeOfInheritance);
  const locPhe = locPheAfterSegregation(locPheAggregate(probands), locSeg);

  return {
    clnCcsValue,
    clnCcsDnvValue,
    clnCcsIsEligible,
    caseControlObservation,
    hasCaseControlData: clnCcsIsPositive(countedCcs),
    clnUsesExonPresence: probands.some((p) => p.scoringMode === "affected") || (caseControl.saved && caseControl.dnvStatus === "Is de novo"),
    raw: {
      CLN_UAF: clnUafAggregate(probands, modeOfInheritance),
      CLN_ALT: clnAltAggregate(probands),
      CLN_AFF: clnAffAggregate(probands, modeOfInheritance, clnContext),
      CLN_DNV: clnDnvAggregate(probands, modeOfInheritance, countedCcsDnv, clnContext),
      CLN_CCS: countedCcs,
      LOC_PHE: locPhe,
      LOC_SEG: locSeg,
      LOC: locCombinedScore(locPhe, locSeg),
    },
    clnAffIsCapped: clnAffIsCapped(probands, modeOfInheritance, clnContext),
  };
}

export const selectClinicalScores = createSelector(
  [selectSavedProbands, selectCaseControl, selectModeOfInheritanceValue, selectClnContext],
  clinicalScoresFrom,
);

// The reason each case row reads NA because of other evidence ("" when
// none): POP_FRQ, or the inheritance rules (store/selectors/forcedNA.ts).
export const selectClinicalForcedNAReasons = createSelector(
  [selectForcedNAContext],
  (context): Record<CaseRowCode, string> =>
    Object.fromEntries(CASE_ROW_ORDER.map((code) => [code, forcedNAReasonFor(code, context)])) as Record<CaseRowCode, string>,
);

// What each case row contributes once forced NA and the curator's ND/NA
// choices apply (the prototype's liveScoreFor).
export const selectClinicalLiveScores = createSelector(
  [selectClinicalScores, selectClinicalForcedNAReasons, selectEvidenceOverrides],
  (scores, forcedNA, overrides): Record<CaseRowCode, number | null> =>
    Object.fromEntries(
      CASE_ROW_ORDER.map((code) => {
        const status = overrides[code] ?? "score";
        const live = forcedNA[code] || status === "nd" || status === "na" ? null : scores.raw[code];
        return [code, live];
      }),
    ) as Record<CaseRowCode, number | null>,
);

// The section's figure (synthetic code "CLN"): the counting codes
// (CLN_UAF + CLN_ALT + CLN_AFF, or CLN_CCS alone in case-control mode),
// plus CLN_DNV, plus combined LOC. null while none of them has a value
// (VAS:1765-1774, 1830-1840). LOC is read as computed: the prototype
// doesn't apply LOC_PHE's ND/NA choice to it.
export const selectClinicalSectionScore = createSelector([selectClinicalLiveScores], (live): PublishedScore | null => {
  const counting = clnCcsIsPositive(live.CLN_CCS)
    ? live.CLN_CCS
    : [live.CLN_UAF, live.CLN_ALT, live.CLN_AFF].some((v) => v !== null)
      ? (live.CLN_UAF ?? 0) + (live.CLN_ALT ?? 0) + (live.CLN_AFF ?? 0)
      : null;
  if (counting === null && live.CLN_DNV === null && live.LOC === null) return null;
  return { code: "CLN", value: (counting ?? 0) + (live.CLN_DNV ?? 0) + (live.LOC ?? 0) };
});

// The codes a Save Evidence or Tab Completed audit entry names: the
// independently scored codes with data behind them
// (ClinicalAndLocusSection.jsx:59-64).
export const selectClinicalAuditCodes = createSelector([selectSavedProbands, selectClinicalScores], (probands, scores): string =>
  [
    probands.some((p) => p.scoringMode === "unaffected") && "CLN_UAF",
    probands.some((p) => p.scoringMode === "alternative") && "CLN_ALT",
    (scores.caseControlObservation?.scores.CLN_CCS ?? null) !== null && "CLN_CCS",
    (scores.caseControlObservation?.scores.CLN_DNV ?? null) !== null && "CLN_DNV",
  ]
    .filter(Boolean)
    .join(", "),
);

// Which codes offer a "Comment for Summary": only once there's evidence to
// summarize for them (ClinicalAndLocusSection.jsx:79-86).
export const selectClinicalCommentableCodes = createSelector(
  [selectSavedProbands, selectCaseControl],
  (probands, caseControl): Record<ClinicalCommentCode, boolean> => {
    const affected = probands.filter((p) => p.scoringMode === "affected");
    return {
      CLN_UAF: probands.some((p) => p.scoringMode === "unaffected"),
      CLN_ALT: probands.some((p) => p.scoringMode === "alternative"),
      CLN_AFF: affected.some(
        (p) => !!(p.clnAff.phenotypicSpecificity || p.clnAff.testingRelevance || p.clnAff.variantsOfInterest || p.clnAff.nonGeneticEtiology),
      ),
      CLN_DNV: affected.some((p) => !!p.clnDnv.deNovoStatus) || (caseControl.saved && !!caseControl.dnvStatus),
      LOC_PHE: affected.some((p) => !!p.locPhe.vbcEligible),
      LOC_SEG: affected.some((p) => p.locSeg.observations.length > 0),
    };
  },
);

// What Save Evidence snapshots and compares (VAS:2262-2274): the saved
// evidence, the exon answer while something here uses it, the comments
// and the ND/NA choices. Not the proband draft, nor an unsaved study.
export const selectClinicalSnapshot = createSelector(
  [selectSavedProbands, selectCaseControl, selectClinicalScores, selectExonPresence, selectCodeComments, selectEvidenceOverrides],
  (savedProbands, caseControl, scores, exonPresence, codeComments, evidenceOverrides): string =>
    canonicalJson({
      savedProbands,
      caseControl: caseControl.saved ? caseControl : null,
      exonPresence: scores.clnUsesExonPresence ? exonPresence : null,
      codeComments,
      evidenceOverrides,
    }),
);

// The values whose change reopens a completed Clinical tab: the
// prototype's list (VAS:2256), for useAutoUnmarkOnChange on the curation
// screen.
export const selectClinicalAutoUnmarkDeps = createSelector(
  [selectSavedProbands, selectCaseControl, selectClinicalScores, selectExonPresence, selectCodeComments, selectEvidenceOverrides],
  (savedProbands, caseControl, scores, exonPresence, codeComments, evidenceOverrides): readonly unknown[] => [
    savedProbands,
    scores.caseControlObservation?.scores.CLN_CCS ?? null,
    scores.caseControlObservation?.scores.CLN_DNV ?? null,
    caseControl.saved,
    caseControl.saved ? caseControl.extra : null,
    scores.clnUsesExonPresence ? exonPresence : null,
    codeComments,
    evidenceOverrides,
  ],
);

// --- The proband form (components/forms/ProbandFormPage.tsx)

// What the record already scores without the observation in the form,
// from every other saved proband (ProbandFormPage.jsx:155-169), so a
// curator entering proband #3 sees what #1 and #2 contribute rather than
// scoring in isolation. Editing a saved proband leaves it out of "other".
export interface ProbandFormContext {
  otherCount: number;
  otherClnAff: number | null;
  otherLocPhe: number | null;
  // The record's LOC_PHE with the draft counted, for the note under
  // LOC_SEG once it reaches +4.0 (Supplement 5). The draft counts with the
  // observation type the form is set to; the prototype used the type
  // stamped at the last save, so a new draft (no type yet) never counted.
  locPheWithDraft: number | null;
}

export const selectProbandFormContext = createSelector(
  [selectSavedProbands, selectProbandDraft, selectProbandScoringMode, selectModeOfInheritanceValue, selectClnContext],
  (savedProbands, draft, scoringMode, modeOfInheritance, clnContext): ProbandFormContext => {
    const others = savedProbands.filter((p) => p.id !== draft.id);
    return {
      otherCount: others.length,
      otherClnAff: clnAffAggregate(others, modeOfInheritance, clnContext),
      otherLocPhe: locPheAggregate(others),
      locPheWithDraft: locPheAggregate([...others, { ...draft, scoringMode }]),
    };
  },
);

// What stops an evidence form's Save, with the id of the element to jump
// to, so the message beside Save can take the curator there
// (ProbandFormPage.jsx:174-184). Only three things gate Save on either
// form; reason "" means none.
export interface SaveBlocker {
  reason: string;
  targetId: string | null;
}

export const selectProbandSaveBlocker = createSelector([selectProbandDraft], (draft): SaveBlocker => {
  if (!draft.source) return { reason: "Select a Source before saving.", targetId: "pf-source" };
  if (!draft.label.trim()) return { reason: "Enter a Label before saving.", targetId: "pf-label" };
  if (!isSourceDetailComplete(draft.source, draft.sourceDetail)) {
    return { reason: "Finish the source details before saving.", targetId: "section-source" };
  }
  return { reason: "", targetId: null };
});

// --- The case-control form (components/forms/CaseControlFormPage.tsx)

// What stops the case-control form's Save (CaseControlFormPage.jsx:66-77).
export const selectCaseControlSaveBlocker = createSelector([selectCaseControl], (study): SaveBlocker => {
  if (!study.source) return { reason: "Select a Source before saving.", targetId: "cc-source" };
  if (!study.label.trim()) return { reason: "Enter a Label before saving.", targetId: "cc-label" };
  const detail = {
    pmid: study.sourcePmid,
    labName: study.sourceLabName,
    databaseName: study.sourceDatabaseName,
    otherDescription: study.sourceOtherDescription,
  };
  if (!isSourceDetailComplete(study.source, detail)) {
    return { reason: "Finish the source details before saving.", targetId: "section-source" };
  }
  return { reason: "", targetId: null };
});

// Whether the form asks the disease's overall de novo rate for the
// cohort's de novo case (CaseControlFormPage.jsx:59-63): only for
// unconfirmed parentage in a coding region, and not under autosomal
// recessive inheritance, where unconfirmed parentage scores nothing.
// The prototype's own condition, not clnDnvNeedsRate: a cohort has no
// sex to pass it.
export const selectCaseControlDnvNeedsRate = createSelector(
  [selectCaseControl, selectModeOfInheritanceValue],
  (study, modeOfInheritance): boolean =>
    study.dnvStatus === "Is de novo" &&
    study.dnvParentalConfirmation === "Not confirmed" &&
    study.extra.dnvRegion === "coding" &&
    !modeOfInheritance.startsWith("Autosomal recessive"),
);
