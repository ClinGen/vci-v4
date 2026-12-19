// Hooks tabs use for their section's save and completion status.
//
// useSectionEvidence: "Is the evidence saved?" A section's Save Evidence
// stores a snapshot of its inputs (a canonicalJson string from
// lib/curationDocument.ts). The evidence counts as saved only while the live
// inputs still match it, so editing anything after saving shows as unsaved
// without anyone having to reset a flag (prototype VAS:1032-1159, 2267-2274).
//
// useAutoUnmarkOnChange: a section marked complete reopens on its own when
// its data changes, because "complete" means "I reviewed this data", not
// whatever the data later becomes (VAS:243-265, 2244-2259).
import { useCallback, useEffect, useRef } from "react";
import type { AppThunk, RootState } from "./index";
import { useAppDispatch, useAppSelector } from "./hooks";
import type { SectionKey } from "./sections";
import { autoReopen, setSavedSnapshot } from "./slices/status";

// Returns the section's current inputs as a canonical string, for example
// (state) => populationDirtyKey(state.population).
export type SnapshotSelector = (state: RootState) => string;

export function isEvidenceSaved(savedSnapshot: string | null, currentSnapshot: string): boolean {
  return savedSnapshot !== null && savedSnapshot === currentSnapshot;
}

// True when any value differs (Object.is, as React compares effect
// dependencies) from the previous render's. False on the first call, when
// there's nothing to compare with.
export function depsChanged(previous: readonly unknown[] | undefined, next: readonly unknown[]): boolean {
  if (previous === undefined) return false;
  if (previous.length !== next.length) return true;
  return next.some((value, i) => !Object.is(value, previous[i]));
}

// true snapshots the section's inputs as they are when dispatched (read from
// the store, so it includes changes dispatched earlier in the same handler);
// false clears the snapshot (the prototype's resets: Start Scoring, a
// variant-type switch).
export function setSectionEvidenceSaved(section: SectionKey, selectSnapshot: SnapshotSelector, saved: boolean): AppThunk {
  return (dispatch, getState) => {
    dispatch(setSavedSnapshot({ section, snapshot: saved ? selectSnapshot(getState()) : null }));
  };
}

// Reopens the section, and logs "Reopened automatically", only if it's
// currently marked complete.
export function autoReopenIfComplete(section: SectionKey, label: string): AppThunk {
  return (dispatch, getState) => {
    if (getState().status[section].complete) dispatch(autoReopen({ section, label }));
  };
}

export function useSectionEvidence(section: SectionKey, selectSnapshot: SnapshotSelector) {
  const dispatch = useAppDispatch();
  const evidenceSaved = useAppSelector((state) => isEvidenceSaved(state.status[section].savedSnapshot, selectSnapshot(state)));
  const setEvidenceSaved = useCallback(
    (saved: boolean) => dispatch(setSectionEvidenceSaved(section, selectSnapshot, saved)),
    [dispatch, section, selectSnapshot],
  );
  return { evidenceSaved, setEvidenceSaved };
}

// deps lists the values whose change reopens the section, like an effect's
// dependency list (each prototype call site's list is at VAS:2255-2259).
// Values are compared by identity, so pass store values or primitives, not
// objects built during render.
//
// Call it from a component that stays mounted while the record is open (the
// curation screen, not a tab): tabs unmount when you leave them, and a
// section must still reopen when another tab changes data it depends on
// (Functional and Informative edit inputs Predicted Effect watches).
export function useAutoUnmarkOnChange(section: SectionKey, label: string, deps: readonly unknown[]): void {
  const dispatch = useAppDispatch();
  const previous = useRef<readonly unknown[] | undefined>(undefined);
  // No dependency array: runs after every render and compares deps itself.
  // Unlike a "skip the first run" flag, this doesn't fire when StrictMode
  // runs the effect twice on mount.
  useEffect(() => {
    const changed = depsChanged(previous.current, deps);
    previous.current = deps;
    if (changed) dispatch(autoReopenIfComplete(section, label));
  });
}
