// Tab ids, in sidebar order. The six curation sections use their tab id as
// their key in the status slice.
export const TAB_IDS = [
  "general-information",
  "population",
  "clinical",
  "predicted-effect",
  "functional",
  "informative-variants",
  "gene",
  "summary",
  "audit-trail",
  "literature-for-variant",
] as const;

export type TabId = (typeof TAB_IDS)[number];

// The sections with a Tab Completed checkbox (prototype VAS:175-182).
export const SECTION_KEYS = [
  "general-information",
  "population",
  "clinical",
  "predicted-effect",
  "functional",
  "informative-variants",
] as const;

export type SectionKey = (typeof SECTION_KEYS)[number];

export function isSectionKey(id: string): id is SectionKey {
  return (SECTION_KEYS as readonly string[]).includes(id);
}
