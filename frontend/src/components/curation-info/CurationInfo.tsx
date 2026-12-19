import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { selectLiteratureOnlyEntries } from "../../store/slices/clinical";
import { selectActiveTab, setActiveTab } from "../../store/slices/ui";
import { selectSectionNav } from "../../store/selectors/navigation";
import { isSectionKey, type TabId } from "../../store/sections";
import { StatusPill, MiniScoreBadge } from "../ui/StatusPill";
import { Check } from "lucide-react";

interface NavChild {
  id: TabId;
  label: string;
}

interface NavItem {
  id?: TabId;
  label: string;
  children?: NavChild[];
}

const navItems: NavItem[] = [
  { id: "general-information", label: "General Information" },
  {
    label: "Human Observational Data",
    children: [
      { id: "population", label: "Population Observations" },
      { id: "clinical", label: "Clinical and Locus" },
    ],
  },
  {
    label: "Predictive and Functional Data",
    children: [
      { id: "predicted-effect", label: "Predicted Effect" },
      { id: "functional", label: "Functional Data" },
      { id: "informative-variants", label: "Informative Variants" },
    ],
  },
  { id: "gene", label: "Gene Overview" },
  { id: "summary", label: "Classification Summary" },
  { id: "audit-trail", label: "Audit Trail" },
  { id: "literature-for-variant", label: "Literature" },
];

const CurationInfo = () => {
  const activeTab = useAppSelector(selectActiveTab);
  const sectionNav = useAppSelector(selectSectionNav);
  const dispatch = useAppDispatch();
  // Sources on the Literature tab that aren't in Clinical and Locus
  // (VAS:2457-2464).
  const literatureOnlyCount = useAppSelector(selectLiteratureOnlyEntries).length;

  // A section's published score once saved (with a check once complete),
  // otherwise its status pill.
  const renderTracker = (id: TabId) => {
    if (!isSectionKey(id)) return null;
    const { status, complete, publishedScore } = sectionNav[id];
    if (publishedScore) {
      return (
        <span className="flex items-center gap-1">
          <MiniScoreBadge code={publishedScore.code} value={publishedScore.value} />
          {complete && <Check className="h-3 w-3 text-green-600 flex-none" />}
        </span>
      );
    }
    return <StatusPill status={status} />;
  };

  return (
    <div>
      <h2 className="font-serif text-base font-bold text-gray-900 mb-3">Curation Information</h2>
      <div className="space-y-2">
        {navItems.map((item, idx) => (
          <div key={item.id || idx}>
            {item.children ? (
              <div className="mb-2">
                <div className="px-3 py-2 text-xs font-bold text-gray-900 uppercase tracking-wider">
                  {item.label}
                </div>
                <div className="pl-4 space-y-1">
                  {item.children.map((child) => (
                    <button
                      key={child.id}
                      onClick={() => dispatch(setActiveTab(child.id))}
                      className={`w-full text-left px-3 py-2 rounded-md text-xs font-medium transition-colors ${
                        activeTab === child.id
                          ? "bg-blue-100 text-blue-700 border-l-4 border-blue-500"
                          : "text-gray-700 hover:bg-gray-100"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span>{child.label}</span>
                        {renderTracker(child.id)}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <button
                onClick={() => dispatch(setActiveTab(item.id!))}
                className={`w-full text-left px-3 py-2 rounded-md text-xs font-medium transition-colors ${
                  activeTab === item.id
                    ? "bg-blue-100 text-blue-700 border-l-4 border-blue-500"
                    : "text-gray-700 hover:bg-gray-100"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span>{item.label}</span>
                  {item.id === "literature-for-variant" && literatureOnlyCount > 0 && (
                    <span
                      className="flex-none min-w-[1.25rem] h-5 px-1 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold flex items-center justify-center"
                      title={`${literatureOnlyCount} source${literatureOnlyCount === 1 ? "" : "s"} not yet in Clinical and Locus`}
                    >
                      {literatureOnlyCount}
                    </span>
                  )}
                </div>
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="mt-6 pt-3 border-t border-gray-200 text-center text-xs text-gray-500">
        © {new Date().getFullYear()}{" "}
        <a href="https://www.clinicalgenome.org/" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
          ClinGen
        </a>{" "}
        — All rights reserved
      </div>
    </div>
  );
}

export default CurationInfo;
