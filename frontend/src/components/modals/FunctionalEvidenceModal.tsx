// Add or edit one functional evidence entry (prototype
// components/FunctionalEvidenceModal.jsx): a MAVE or literature assay
// scored from the OddsPath tables, or a model-organism result with the
// curator's own points (Supplement 20). Points come from
// functionalEvidencePoints in lib/scoring.ts, the same function that scores
// saved entries.
//
// The form's working copy stays local until Save; the Functional Data tab
// stores the saved entry in the predictedEffect slice.
import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { Button } from "../ui/Button";
import { Modal, FieldRow, ModalSection } from "../ui/Modal";
import SourceDetailFields from "../SourceDetailFields";
import type { FunctionalEvidenceRecord } from "../../lib/curationDocument";
import { functionalEvidencePoints, ODDS_PATH_BENIGN_TABLE, ODDS_PATH_PATHOGENIC_TABLE, TABLE_3_ANIMAL_MODEL } from "../../lib/scoring";

// The form's working copy: an unanswered mechanism question is "" (the
// saved entry leaves it out), and the pathway select always holds a value,
// though it only shows, and is only saved, for missense.
type FunctionalEvidenceForm = Omit<FunctionalEvidenceRecord, "mechanismConsistent" | "pathway"> & {
  mechanismConsistent: boolean | "";
  pathway: "aa" | "splice";
};

function emptyEntry(): FunctionalEvidenceForm {
  return {
    id: `fxn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    kind: "literature",
    pathway: "aa",
    source: "",
    sourcePmidVerifyStatus: "",
    assayId: "",
    functionalReadout: "",
    mechanismConsistent: "",
    numBenignControls: "",
    numPathogenicControls: "",
    resultRange: "",
    modelOrganism: "",
    manualPoints: "",
    includeInScore: true,
    comment: "",
  };
}

// An entry saved without a pathway (any type but missense) reopens on the
// form's default.
function formFromRecord(entry: FunctionalEvidenceRecord): FunctionalEvidenceForm {
  return { ...emptyEntry(), ...entry, mechanismConsistent: entry.mechanismConsistent ?? "", pathway: entry.pathway || "aa" };
}

function recordFromForm(form: FunctionalEvidenceForm, isMissense: boolean): FunctionalEvidenceRecord {
  const { mechanismConsistent, pathway, ...rest } = form;
  return { ...rest, pathway: isMissense ? pathway : "", ...(mechanismConsistent === "" ? {} : { mechanismConsistent }) };
}

function OddsPathReferenceTables() {
  return (
    <div className="mt-2 space-y-3 text-xs">
      {[
        { title: "Table 1 — Pathogenicity (VBC result in pathogenic control range)", table: ODDS_PATH_PATHOGENIC_TABLE },
        { title: "Table 2 — Benignity (VBC result in benign control range)", table: ODDS_PATH_BENIGN_TABLE },
      ].map(({ title, table }) => (
        <div key={title} className="border border-gray-200 rounded-md overflow-hidden">
          <div className="bg-gray-50 px-2 py-1.5 font-medium text-gray-700">{title}</div>
          <div className="overflow-x-auto">
            <table className="border-collapse w-full">
              <thead>
                <tr>
                  <th className="border border-gray-200 bg-gray-50 px-1.5 py-1 text-[10px]">benign \ path.</th>
                  {table[0].map((_, p) => (
                    <th key={p} className="border border-gray-200 bg-gray-50 px-1.5 py-1 font-mono">
                      {p}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.map((row, b) => (
                  <tr key={b}>
                    <th className="border border-gray-200 bg-gray-50 px-1.5 py-1 font-mono">{b}</th>
                    {row.map((v, p) => (
                      <td key={p} className="border border-gray-200 px-1.5 py-1 text-center font-mono text-gray-700">
                        {v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}

function AnimalModelReferenceTable() {
  return (
    <div className="mt-2 border border-gray-200 rounded-md overflow-hidden text-xs">
      <table className="border-collapse w-full">
        <thead>
          <tr className="bg-gray-50">
            <th className="border border-gray-200 px-2 py-1.5 text-left">Phenotypic consistency</th>
            <th className="border border-gray-200 px-2 py-1.5 text-left">Inheritance pattern</th>
            <th className="border border-gray-200 px-2 py-1.5 text-left">Protein-level similarity</th>
            <th className="border border-gray-200 px-2 py-1.5 text-left">Points</th>
          </tr>
        </thead>
        <tbody>
          {TABLE_3_ANIMAL_MODEL.map((row, i) => (
            <tr key={i}>
              <td className="border border-gray-200 px-2 py-1.5 text-gray-700">{row.phenotypicConsistency}</td>
              <td className="border border-gray-200 px-2 py-1.5 text-gray-700">{row.inheritancePattern}</td>
              <td className="border border-gray-200 px-2 py-1.5 text-gray-700">{row.proteinSimilarity}</td>
              <td className="border border-gray-200 px-2 py-1.5 font-mono text-gray-700">
                {row.points > 0 ? `+${row.points.toFixed(1)}` : row.points.toFixed(1)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface FunctionalEvidenceModalProps {
  // Opens the form on a saved entry for editing; its id is kept, so the
  // caller replaces it in place. Omitted or null: a new entry.
  initialEntry?: FunctionalEvidenceRecord | null;
  // Missense asks which pathway the entry counts toward.
  isMissense?: boolean;
  onClose: () => void;
  onSave: (entry: FunctionalEvidenceRecord) => void;
}

export function FunctionalEvidenceModal({ initialEntry = null, isMissense = false, onClose, onSave }: FunctionalEvidenceModalProps) {
  const [draft, setDraft] = useState<FunctionalEvidenceForm>(() => (initialEntry ? formFromRecord(initialEntry) : emptyEntry()));
  const [showReference, setShowReference] = useState(false);
  const update = <K extends keyof FunctionalEvidenceForm>(field: K, value: FunctionalEvidenceForm[K]) => setDraft({ ...draft, [field]: value });

  const points = functionalEvidencePoints(recordFromForm(draft, isMissense));

  // What's blocking Save, shown as the disabled button's tooltip.
  const saveBlockedReason = !draft.source
    ? "Enter the MAVEdb record ID or URL above before saving."
    : draft.kind === "model-organism"
      ? !draft.modelOrganism.trim()
        ? "Enter a Model organism above before saving."
        : draft.manualPoints === ""
          ? "Enter Points above before saving."
          : ""
      : draft.mechanismConsistent === ""
        ? "Answer whether this assay is consistent with the mechanism of disease above before saving."
        : draft.mechanismConsistent === false
          ? "" // Scored 0.0 either way per Supplement 20: no further fields required.
          : draft.numBenignControls === ""
            ? "Enter # Benign control variants above before saving."
            : draft.numPathogenicControls === ""
              ? "Enter # Pathogenic control variants above before saving."
              : !draft.resultRange
                ? "Select where the VBC result falls above before saving."
                : "";

  return (
    <Modal
      title={initialEntry ? "Edit Functional Evidence" : "Add Functional Evidence"}
      onClose={onClose}
      headerRight={
        <Button
          size="sm"
          className={`gap-1 disabled:!opacity-100 ${saveBlockedReason ? "!bg-blue-800 !text-blue-200" : "!bg-white !text-blue-700 hover:!bg-blue-50"}`}
          disabled={!!saveBlockedReason}
          title={saveBlockedReason || undefined}
          onClick={() => onSave(recordFromForm(draft, isMissense))}
        >
          Save
        </Button>
      }
    >
      <ModalSection title="Evidence Type">
        <FieldRow label="Type" required>
          <select
            className="w-full border rounded-md p-2 bg-white text-xs"
            value={draft.kind}
            // Another type starts the form over. The prototype also gave
            // the entry a new id here, so changing an edited entry's type
            // saved nothing; keeping the id lets the edit replace it.
            onChange={(e) => setDraft({ ...emptyEntry(), id: draft.id, pathway: draft.pathway, kind: e.target.value as FunctionalEvidenceRecord["kind"] })}
          >
            <option value="literature">Literature (PMID or other identifier)</option>
            <option value="mave">MAVE</option>
            <option value="model-organism">Model Organism</option>
          </select>
        </FieldRow>
        {isMissense && (
          <FieldRow label="Score toward" required>
            <select
              className="w-full border rounded-md p-2 bg-white text-xs"
              value={draft.pathway}
              onChange={(e) => update("pathway", e.target.value as FunctionalEvidenceForm["pathway"])}
            >
              <option value="aa">Missense Effect (MIS_FXN)</option>
              <option value="splice">Splice Effect (SPL_FXN)</option>
            </select>
          </FieldRow>
        )}
        <FieldRow label="Functional readout">
          <input
            className="w-full border rounded-md p-2 text-xs"
            placeholder="e.g. enzyme activity, protein stability, cell viability"
            value={draft.functionalReadout}
            onChange={(e) => update("functionalReadout", e.target.value)}
          />
          <div className="text-xs text-gray-500 mt-1">
            What this assay measures. Used to detect when two entries test the same thing (see the note near Comment, below)
            -- leave blank if unsure; entries are never auto-grouped without it.
          </div>
        </FieldRow>
        {draft.kind !== "model-organism" && (
          <FieldRow label="Consistent with mechanism of disease?" required empty={draft.mechanismConsistent === ""}>
            <div className="flex flex-col gap-2">
              <label className="flex items-start gap-2 text-xs">
                <input type="radio" className="mt-1" checked={draft.mechanismConsistent === true} onChange={() => update("mechanismConsistent", true)} />
                Yes -- the assay is a faithful recapitulation of the disease pathophysiology for this MDE
              </label>
              <label className="flex items-start gap-2 text-xs">
                <input type="radio" className="mt-1" checked={draft.mechanismConsistent === false} onChange={() => update("mechanismConsistent", false)} />
                No -- scored 0.0 regardless of controls/result below, per Supplement 20
              </label>
            </div>
          </FieldRow>
        )}
      </ModalSection>

      {draft.kind === "mave" && (
        <ModalSection title="MAVE Evidence">
          <FieldRow label="MaveDB">
            <Button variant="outline" size="sm" className="gap-2" onClick={() => window.open("https://www.mavedb.org/", "_blank", "noopener,noreferrer")}>
              <ExternalLink className="h-3.5 w-3.5" /> Search MaveDB
            </Button>
          </FieldRow>
          <FieldRow label="MAVEdb record ID or URL" required empty={!draft.source}>
            <input
              className="w-full border rounded-md p-2 text-xs"
              placeholder="e.g. urn:mavedb:00000001-a-1, or a MaveDB URL"
              value={draft.source}
              onChange={(e) => update("source", e.target.value)}
            />
          </FieldRow>
          <FieldRow label="Assay ID (if it exists)">
            <input className="w-full border rounded-md p-2 text-xs" value={draft.assayId} onChange={(e) => update("assayId", e.target.value)} />
          </FieldRow>
          <ControlsAndResultFields draft={draft} update={update} />
        </ModalSection>
      )}

      {draft.kind === "literature" && (
        <ModalSection title="Literature Evidence">
          <SourceDetailFields
            source="PMID"
            pmid={draft.source}
            setPmid={(v) => update("source", v)}
            labName=""
            setLabName={() => {}}
            databaseName=""
            setDatabaseName={() => {}}
            otherDescription=""
            setOtherDescription={() => {}}
          />
          <FieldRow label="Assay ID (if it exists)">
            <input className="w-full border rounded-md p-2 text-xs" value={draft.assayId} onChange={(e) => update("assayId", e.target.value)} />
          </FieldRow>
          <ControlsAndResultFields draft={draft} update={update} />
        </ModalSection>
      )}

      {(draft.kind === "mave" || draft.kind === "literature") && (
        <div className="mb-6 px-1">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="text-xs">
              {draft.mechanismConsistent === false ? (
                <>
                  Computed points: <span className="font-mono font-semibold">0.0</span>{" "}
                  <span className="text-gray-500">(not consistent with mechanism of disease, per Supplement 20)</span>
                </>
              ) : (
                <>
                  Computed points (OddsPath tables):{" "}
                  {points !== null ? (
                    <span className="font-mono font-semibold">
                      {points > 0 ? "+" : ""}
                      {points.toFixed(1)}
                    </span>
                  ) : (
                    <span className="text-gray-500 italic">enter control counts + result range</span>
                  )}
                </>
              )}
            </div>
            <button className="text-xs text-blue-700 font-medium" onClick={() => setShowReference(!showReference)}>
              {showReference ? "Hide" : "View"} OddsPath reference tables
            </button>
          </div>
          {showReference && <OddsPathReferenceTables />}
        </div>
      )}

      {draft.kind === "model-organism" && (
        <ModalSection title="Model Organism Evidence">
          <SourceDetailFields
            source="PMID"
            pmid={draft.source}
            setPmid={(v) => update("source", v)}
            labName=""
            setLabName={() => {}}
            databaseName=""
            setDatabaseName={() => {}}
            otherDescription=""
            setOtherDescription={() => {}}
          />
          <FieldRow label="Model organism" required empty={!draft.modelOrganism.trim()}>
            <input
              className="w-full border rounded-md p-2 text-xs"
              placeholder="e.g. Mouse (Mus musculus), CRISPR knock-in"
              value={draft.modelOrganism}
              onChange={(e) => update("modelOrganism", e.target.value)}
            />
          </FieldRow>
          <FieldRow label="Points" required empty={draft.manualPoints === ""}>
            <input
              type="number"
              step="0.5"
              className="w-32 border rounded-md p-2 text-xs font-mono"
              value={draft.manualPoints}
              onChange={(e) => update("manualPoints", e.target.value)}
            />
          </FieldRow>
          <div className="px-3 py-2">
            <button className="text-xs text-blue-700 font-medium" onClick={() => setShowReference(!showReference)}>
              {showReference ? "Hide" : "View"} animal model scoring guide (Table 3)
            </button>
            {showReference && <AnimalModelReferenceTable />}
          </div>
        </ModalSection>
      )}

      <div className="px-1">
        <label className="flex items-start gap-2 text-xs mb-3">
          <input type="checkbox" className="mt-0.5" checked={draft.includeInScore} onChange={(e) => update("includeInScore", e.target.checked)} />
          <span>
            Include this entry in the computed FXN score.
            <span className="block text-gray-500 mt-0.5">
              Per Supplement 20: when multiple assays test distinct, separable functions (e.g. an animal model plus a
              separate enzyme assay), only the one most relevant to the disease mechanism should be scored -- uncheck any
              entry you're not counting toward the total. Entries that share the same Functional readout above are handled
              automatically instead (strongest one counts if they agree, both count if they conflict).
            </span>
          </span>
        </label>
        <label className="text-xs text-gray-700 block mb-1.5">Comment</label>
        <textarea
          className="w-full border border-gray-300 rounded-md p-2 text-xs"
          rows={2}
          placeholder="Optional notes on this evidence..."
          value={draft.comment}
          onChange={(e) => update("comment", e.target.value)}
        />
      </div>
    </Modal>
  );
}

// The control counts and result range MAVE and literature entries share.
// Not required once the assay is judged inconsistent with the mechanism,
// which scores 0.0 whatever they are.
function ControlsAndResultFields({
  draft,
  update,
}: {
  draft: FunctionalEvidenceForm;
  update: <K extends keyof FunctionalEvidenceForm>(field: K, value: FunctionalEvidenceForm[K]) => void;
}) {
  const needed = draft.mechanismConsistent !== false;
  return (
    <>
      <FieldRow label="# Pathogenic control variants" required={needed} empty={draft.numPathogenicControls === "" && needed}>
        <input
          type="number"
          min="0"
          max="10"
          className="w-32 border rounded-md p-2 text-xs font-mono"
          value={draft.numPathogenicControls}
          onChange={(e) => update("numPathogenicControls", e.target.value)}
        />
      </FieldRow>
      <FieldRow label="# Benign control variants" required={needed} empty={draft.numBenignControls === "" && needed}>
        <input
          type="number"
          min="0"
          max="10"
          className="w-32 border rounded-md p-2 text-xs font-mono"
          value={draft.numBenignControls}
          onChange={(e) => update("numBenignControls", e.target.value)}
        />
      </FieldRow>
      <FieldRow label="VBC result falls in..." required={needed} empty={!draft.resultRange && needed}>
        <select
          className="w-full border rounded-md p-2 bg-white text-xs"
          value={draft.resultRange}
          onChange={(e) => update("resultRange", e.target.value as FunctionalEvidenceRecord["resultRange"])}
        >
          <option value="">Select...</option>
          <option value="pathogenic">Pathogenic control range</option>
          <option value="benign">Benign control range</option>
        </select>
      </FieldRow>
    </>
  );
}
