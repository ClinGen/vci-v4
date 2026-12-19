// Actions more than one slice responds to.
import { createAction, nanoid } from "@reduxjs/toolkit";
import type { PeVariantType } from "../lib/curationDocument";
import type { PredictorEntry } from "../lib/ldhClient";
import type { ResolvedVariant } from "../lib/variantResolver";

// Id and time for an audit entry. Generated when an action is created (in a
// prepare callback) so reducers stay pure. Actions that the audit trail
// records carry one as `meta`; the audit slice turns it into an entry.
export interface AuditStamp {
  id: string;
  at: string; // ISO 8601
}

export function auditStamp(): AuditStamp {
  return { id: nanoid(), at: new Date().toISOString() };
}

// A curator opens a classification record for a variant the Allele Registry
// resolved (a successful lookup is required first). Every slice resets to a
// fresh record; the audit trail starts with "Record created" and "Opened
// record" (prototype VAS:135-146). Slices added later reset on it too.
export const recordOpened = createAction("record/opened", (resolved: ResolvedVariant) => ({
  payload: { resolved },
  meta: { created: auditStamp(), opened: auditStamp() },
}));

// The curator confirmed switching Predicted Effect's variant type after
// picking a different one (PredictedEffectSection.jsx:236-251). The
// shared draft starts over with the new type, which clears Functional and
// Informative evidence too, so all three sections' saved evidence no
// longer applies (status slice); audit-logged as "Variant type changed".
// revel is the REVEL entry from the Linked Data Hub lookup, if any, which
// prefills the missense amino-acid predictor.
export interface VariantTypeSwitchPayload {
  from: PeVariantType;
  to: PeVariantType;
  revel: PredictorEntry | null;
}

export const variantTypeSwitchConfirmed = createAction("predictedEffect/variantTypeSwitchConfirmed", (payload: VariantTypeSwitchPayload) => ({
  payload,
  meta: auditStamp(),
}));
