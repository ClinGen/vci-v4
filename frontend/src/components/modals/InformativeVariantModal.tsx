// Add or edit one informative variant (prototype
// components/InformativeVariantModal.jsx): another variant whose
// classification is evidence for this one (Supplement 19). For missense,
// the curator picks the pathway it counts toward and, on the amino acid
// pathway, its category (same codon, distinct amino acid change, or the
// one-time motif bonus, which takes no classification).
//
// The form's working copy stays local until Save; the Informative
// Variants tab stores the saved entry in the predictedEffect slice.
import { useState } from "react";
import { Button } from "../ui/Button";
import { Modal, FieldRow, ModalSection } from "../ui/Modal";
import type { InformativeVariantRecord } from "../../lib/curationDocument";

const CLASSIFICATION_OPTIONS = ["Pathogenic", "Likely Pathogenic", "Variant of Uncertain Significance", "Likely Benign", "Benign", "Unknown"];

// The form's working copy: the pathway and category selects always hold a
// value, though they only show, and are only saved, where they apply.
type InformativeVariantForm = Omit<InformativeVariantRecord, "pathway" | "aaCategory"> & {
  pathway: "aa" | "splice";
  aaCategory: "same-codon" | "distinct-aa" | "motif";
};

function emptyEntry(): InformativeVariantForm {
  return {
    id: `inf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    variantId: "",
    classification: "",
    pathway: "aa",
    aaCategory: "same-codon",
  };
}

// pathway and aaCategory are saved blank where they don't apply, so they
// reopen on the form's defaults.
function formFromRecord(entry: InformativeVariantRecord): InformativeVariantForm {
  const base = emptyEntry();
  return { ...base, ...entry, pathway: entry.pathway || base.pathway, aaCategory: entry.aaCategory || base.aaCategory };
}

interface InformativeVariantModalProps {
  // Opens the form on a saved entry for editing; its id is kept, so the
  // caller replaces it in place. Omitted or null: a new entry.
  initialEntry?: InformativeVariantRecord | null;
  // Missense asks for the pathway and, on the amino acid pathway, the
  // category.
  isMissense?: boolean;
  onClose: () => void;
  onSave: (entry: InformativeVariantRecord) => void;
}

export function InformativeVariantModal({ initialEntry = null, isMissense = false, onClose, onSave }: InformativeVariantModalProps) {
  const [draft, setDraft] = useState<InformativeVariantForm>(() => (initialEntry ? formFromRecord(initialEntry) : emptyEntry()));
  const update = <K extends keyof InformativeVariantForm>(field: K, value: InformativeVariantForm[K]) => setDraft({ ...draft, [field]: value });

  const isMotif = isMissense && draft.pathway === "aa" && draft.aaCategory === "motif";

  // What's blocking Save, shown as the disabled button's tooltip.
  const saveBlockedReason = !draft.variantId
    ? "Enter a Variant ID above before saving."
    : !isMotif && !draft.classification
      ? "Select a Classification above before saving."
      : "";

  const handleSave = () => {
    onSave({
      ...draft,
      classification: isMotif ? "" : draft.classification,
      pathway: isMissense ? draft.pathway : "",
      aaCategory: isMissense && draft.pathway === "aa" ? draft.aaCategory : "",
    });
  };

  return (
    <Modal
      title={initialEntry ? "Edit Informative Variant" : "Add Informative Variant"}
      onClose={onClose}
      headerRight={
        <Button
          size="sm"
          className={`gap-1 disabled:!opacity-100 ${saveBlockedReason ? "!bg-blue-800 !text-blue-200" : "!bg-white !text-blue-700 hover:!bg-blue-50"}`}
          disabled={!!saveBlockedReason}
          title={saveBlockedReason || undefined}
          onClick={handleSave}
        >
          Save
        </Button>
      }
    >
      <ModalSection title="Variant">
        <FieldRow label="Variant ID" required empty={!draft.variantId}>
          <input
            className="w-full border rounded-md p-2 text-xs"
            placeholder="Use ClinVar or ClinGen Allele Registry ID"
            value={draft.variantId}
            onChange={(e) => update("variantId", e.target.value)}
          />
        </FieldRow>
        {isMissense && (
          <FieldRow label="Score toward" required>
            <select
              className="w-full border rounded-md p-2 bg-white text-xs"
              value={draft.pathway}
              onChange={(e) => update("pathway", e.target.value as InformativeVariantForm["pathway"])}
            >
              <option value="aa">Missense Effect (MIS_INF_)</option>
              <option value="splice">Splice Effect (SPL_INF_)</option>
            </select>
          </FieldRow>
        )}
        {isMissense && draft.pathway === "aa" && (
          <FieldRow label="Category" required>
            <select
              className="w-full border rounded-md p-2 bg-white text-xs"
              value={draft.aaCategory}
              onChange={(e) => update("aaCategory", e.target.value as InformativeVariantForm["aaCategory"])}
            >
              <option value="same-codon">Same codon, same amino acid change</option>
              <option value="distinct-aa">Distinct amino acid change (Grantham-relationship implied by classification)</option>
              <option value="motif">Robustly-defined motif (e.g. collagen Gly-X-Y), no other P/LP at codon (+2.0, one-time)</option>
            </select>
          </FieldRow>
        )}
        {isMotif ? (
          <div className="px-3 py-2 text-[11px] text-indigo-600">Classification isn't applicable for the motif bonus.</div>
        ) : (
          <FieldRow label="Classification" required empty={!draft.classification}>
            <select className="w-full border rounded-md p-2 bg-white text-xs" value={draft.classification} onChange={(e) => update("classification", e.target.value)}>
              <option value="">Select</option>
              {CLASSIFICATION_OPTIONS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </FieldRow>
        )}
      </ModalSection>
    </Modal>
  );
}
