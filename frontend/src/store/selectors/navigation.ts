// What the sidebar shows next to each curation section: its published
// score (with a check once complete) or a status pill (VAS:1810-1824,
// 2435-2443).
import { createSelector } from "@reduxjs/toolkit";
import { selectInheritanceSet } from "../slices/record";
import { selectStatus, type PublishedScore, type StatusState } from "../slices/status";
import type { SectionKey } from "../sections";

export type NavStatus = "not-started" | "in-progress" | "complete";

export interface SectionNav {
  status: NavStatus;
  complete: boolean;
  publishedScore: PublishedScore | null;
}

// Sections locked until mode of inheritance is set show "Not started", not
// a separate "Locked" status. General Information is always in progress
// until complete; Population and Predicted Effect are in progress once
// scoring starts; the rest go straight from not started to complete.
export function navStatusFor(section: SectionKey, status: StatusState, inheritanceSet: boolean): NavStatus {
  const { complete, scoringActive } = status[section];
  if (complete) return "complete";
  switch (section) {
    case "general-information":
      return "in-progress";
    case "population":
    case "predicted-effect":
      return inheritanceSet && scoringActive ? "in-progress" : "not-started";
    default:
      return "not-started";
  }
}

export const selectSectionNav = createSelector(
  [selectStatus, selectInheritanceSet],
  (status, inheritanceSet): Record<SectionKey, SectionNav> => {
    const nav = {} as Record<SectionKey, SectionNav>;
    for (const section of Object.keys(status) as SectionKey[]) {
      nav[section] = {
        status: navStatusFor(section, status, inheritanceSet),
        complete: status[section].complete,
        publishedScore: status[section].publishedScore,
      };
    }
    return nav;
  },
);
