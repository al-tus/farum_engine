import { useEffect, type Dispatch, type SetStateAction } from "react";

/**
 * Resets a transient notice to `resetValue` after `delayMs`. The timer is
 * cancelled when the notice changes or the component unmounts.
 */
export function useAutoDismiss<T>(
  notice: T,
  setNotice: Dispatch<SetStateAction<T>>,
  resetValue: T & (null | false),
  delayMs: number
): void {
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(resetValue), delayMs);
    return () => window.clearTimeout(timer);
  }, [notice, setNotice, resetValue, delayMs]);
}
