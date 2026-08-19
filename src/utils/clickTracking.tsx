import { createContext, useCallback } from "react";
import type { IDispatch } from "../ducks/types";

// The context stays -- two providers still mount it -- but click tracking itself is inert in this
// build. The hook keeps returning a stable identity so consumer memo deps are unaffected.
export const ClickTrackingContext = createContext<IDispatch | null>(null);

export function useTrackClick(): (name: string, className?: string) => void {
  return useCallback((_name: string, _className?: string) => {}, []);
}
