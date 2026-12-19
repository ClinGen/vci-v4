// What an internal note on the Audit Trail can tag: the evidence codes in
// play for this record and the sources curators entered by hand
// (prototype VAS:1863-1890).
import { createSelector } from "@reduxjs/toolkit";
import type { CaseControlInput, FunctionalEvidenceRecord, InformativeVariantRecord, ProbandRecord } from "../../lib/curationDocument";
import { sourceDetailLabel } from "../../lib/sourceDetail";
import { selectCaseControl } from "../slices/clinical";
import { selectFunctionalEvidence, selectInformativeVariants } from "../slices/predictedEffect";
import { selectSavedProbands } from "./clinical";
import { selectPeFamilyNoteCodes } from "./predictedEffect";

// The record's own codes: Population's, the Predicted Effect family's for
// the variant type chosen (none before one is), then Clinical and Locus's.
export const selectRecordCodes = createSelector([selectPeFamilyNoteCodes], (peFamilyCodes): string[] => [
  "POP_FRQ",
  "POP_HMZ",
  ...peFamilyCodes,
  "CLN_UAF",
  "CLN_ALT",
  "CLN_CCS",
  "CLN_DNV",
  "CLN_AFF",
  "LOC_PHE",
  "LOC_SEG",
]);

export interface RecordSource {
  key: string;
  // Shown in the picker and saved on the note.
  label: string;
}

// "Functional evidence — PMID 12345678"; null until the entry names its
// source.
export function functionalEvidenceSourceLabel(entry: FunctionalEvidenceRecord): string | null {
  if (entry.kind === "literature" && entry.source) return `Functional evidence — PMID ${entry.source}`;
  if (entry.kind === "mave" && entry.source) return `Functional evidence — MAVE ${entry.source}`;
  if (entry.kind === "model-organism" && entry.modelOrganism) return `Functional evidence — Model organism: ${entry.modelOrganism}`;
  return null;
}

// Functional evidence, informative variants, saved probands and the
// case-control study, each once its source is filled in. The study counts
// only once saved, as everywhere else in production (see
// store/selectors/clinical.ts); the prototype also offered an unsaved
// study's source.
export function recordSourcesFrom(
  functionalEvidence: FunctionalEvidenceRecord[],
  informativeVariants: InformativeVariantRecord[],
  probands: ProbandRecord[],
  caseControl: CaseControlInput,
): RecordSource[] {
  const sources: RecordSource[] = [];
  for (const entry of functionalEvidence) {
    const label = functionalEvidenceSourceLabel(entry);
    if (label) sources.push({ key: `fxn-${entry.id}`, label });
  }
  for (const variant of informativeVariants) {
    if (variant.variantId) sources.push({ key: `inf-${variant.id}`, label: `Informative variant ${variant.variantId}` });
  }
  probands.forEach((proband, i) => {
    const label = sourceDetailLabel(proband.source, proband.sourceDetail);
    if (label) sources.push({ key: `proband-${i}`, label: `${proband.label || "Proband"} — ${label}` });
  });
  if (caseControl.saved) {
    const label = sourceDetailLabel(caseControl.source, {
      pmid: caseControl.sourcePmid,
      labName: caseControl.sourceLabName,
      databaseName: caseControl.sourceDatabaseName,
      otherDescription: caseControl.sourceOtherDescription,
    });
    if (label) sources.push({ key: "clncss", label: `Case-Control Study — ${label}` });
  }
  return sources;
}

export const selectRecordSources = createSelector(
  [selectFunctionalEvidence, selectInformativeVariants, selectSavedProbands, selectCaseControl],
  recordSourcesFrom,
);
