// Predicted Effect's Variant Type step (PredictedEffectSection.jsx:195-259):
// the select, where a filled-in type came from (or why none was), and the
// confirmation a type switch needs, since it clears the shared draft.
import { AlertTriangle } from "lucide-react";
import { Button } from "../../ui/Button";
import { FieldNote } from "../../ui/FormControls";
import { FieldRow } from "../../ui/Modal";
import type { PeVariantType } from "../../../lib/curationDocument";
import type { VariantTypeSuggestion } from "../../../lib/ensemblClient";
import { PE_VARIANT_TYPE_LABEL } from "../../../lib/referenceData";
import { useAppDispatch, useAppSelector } from "../../../store/hooks";
import { chooseVariantType, confirmSuggestedVariantType, confirmVariantTypeSwitch } from "../../../store/predictedEffect";
import { selectVariantTypeSuggestion } from "../../../store/selectors/predictedEffect";
import {
  selectPeDraft,
  selectPendingVariantType,
  selectTranscriptLookup,
  variantTypeSwitchCancelled,
  type LookupStatus,
} from "../../../store/slices/predictedEffect";

interface VariantTypeSuggestionNoteProps {
  variantType: PeVariantType;
  autoFilled: boolean;
  suggestion: VariantTypeSuggestion | null;
  transcriptStatus: LookupStatus;
  onConfirm: () => void;
}

// Under the select: where the filled-in type came from and a Confirm button
// while it's unconfirmed, or why nothing was filled in. Mapping and rules:
// suggestVariantType in lib/ensemblClient.ts.
function VariantTypeSuggestionNote({ variantType, autoFilled, suggestion, transcriptStatus, onConfirm }: VariantTypeSuggestionNoteProps) {
  const source = suggestion ? `${suggestion.terms.join(", ") || "no consequence"} on MANE Select ${suggestion.transcriptId}` : "";
  if (autoFilled && suggestion?.type) {
    return (
      <div className="flex items-center justify-between gap-3 px-3 py-2 bg-amber-50">
        <p className="text-xs text-amber-800">Filled in from Ensembl VEP ({source}). Confirm it, or choose a different type above, before saving.</p>
        <Button size="sm" variant="outline" className="flex-none" onClick={onConfirm}>
          Confirm
        </Button>
      </div>
    );
  }
  if (variantType) {
    if (suggestion?.type && suggestion.type !== variantType) {
      return (
        <FieldNote tone="warning">
          Ensembl VEP reports {source}, which this prototype would map to {PE_VARIANT_TYPE_LABEL[suggestion.type]}. Check that the type
          selected above is intended.
        </FieldNote>
      );
    }
    return null;
  }
  if (transcriptStatus === "loading") return <FieldNote>Looking up the molecular consequence from Ensembl VEP to suggest a type…</FieldNote>;
  if (!suggestion) return <FieldNote>No type suggested: Ensembl VEP transcript data isn&apos;t available for this variant. Select the type manually.</FieldNote>;
  return (
    <FieldNote>
      No type suggested: Ensembl VEP reports {source}, which{" "}
      {suggestion.type === null && suggestion.reason === "ambiguous"
        ? "matches more than one variant type"
        : "isn't one of the variant types this prototype scores"}
      . Select the type manually if one applies.
    </FieldNote>
  );
}

export function VariantTypeField() {
  const dispatch = useAppDispatch();
  const draft = useAppSelector(selectPeDraft);
  const pendingVariantType = useAppSelector(selectPendingVariantType);
  const suggestion = useAppSelector(selectVariantTypeSuggestion);
  const transcriptStatus = useAppSelector(selectTranscriptLookup).status;
  return (
    <div className="py-4 border-b border-gray-200">
      <h3 className="font-serif text-xs font-bold text-gray-900 mb-3">Variant Type</h3>
      <div className="border border-blue-200 rounded-md divide-y divide-blue-100 bg-white">
        <FieldRow label="Variant Type" required empty={!draft.variantType}>
          <select
            className="w-full border rounded-md p-2 bg-white"
            value={draft.variantType}
            onChange={(e) => dispatch(chooseVariantType(e.target.value as PeVariantType))}
          >
            <option value="">Select variant type</option>
            <option value="missense">Missense</option>
            <option value="nonsense">Nonsense</option>
            <option value="canonical-splice">Canonical Splice (GT donor/AG acceptor)</option>
          </select>
        </FieldRow>
        <VariantTypeSuggestionNote
          variantType={draft.variantType}
          autoFilled={draft.variantTypeAutoFilled}
          suggestion={suggestion}
          transcriptStatus={transcriptStatus}
          onConfirm={() => dispatch(confirmSuggestedVariantType())}
        />
      </div>
      {pendingVariantType !== null && (
        <div className="mt-3 border-2 border-amber-300 bg-amber-50 rounded-md p-3">
          <p className="text-xs text-amber-800 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 flex-none mt-0.5" />
            Switching from {PE_VARIANT_TYPE_LABEL[draft.variantType]} to {PE_VARIANT_TYPE_LABEL[pendingVariantType]} will clear Initial Impact,
            Modify Impact, Functional Evidence, and Informative Variants data entered for this variant. This cannot be undone.
          </p>
          <div className="flex gap-2 mt-2">
            <Button size="sm" className="bg-amber-700 hover:bg-amber-600" onClick={() => dispatch(confirmVariantTypeSwitch())}>
              Confirm switch &amp; clear downstream data
            </Button>
            <Button size="sm" variant="outline" onClick={() => dispatch(variantTypeSwitchCancelled())}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
