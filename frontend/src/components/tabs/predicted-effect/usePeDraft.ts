// The shared Predicted Effect draft and a setter for its plain fields,
// for the tab's scoring sections. setPeField also clears the answers that
// depend on the one changed (PE_DEPENDENT_FIELDS in the slice).
import { useCallback } from "react";
import { useAppDispatch, useAppSelector } from "../../../store/hooks";
import { selectPeDraft, setPeField, type PeTextField } from "../../../store/slices/predictedEffect";

export function usePeDraft() {
  const dispatch = useAppDispatch();
  const draft = useAppSelector(selectPeDraft);
  const setField = useCallback((field: PeTextField, value: string) => dispatch(setPeField({ field, value })), [dispatch]);
  return { draft, setField };
}
