import { useCallback, useEffect, useRef, useState } from "react";
import type { ReplySuggestion } from "../types";

export function useReplySuggestions(
  chatId: string | null | undefined,
  requestSuggestions: (draftHint?: string | null) => Promise<ReplySuggestion[]>
) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<ReplySuggestion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [generationId, setGenerationId] = useState(0);

  const requestSeqRef = useRef(0);

  useEffect(() => {
    requestSeqRef.current += 1;
    setIsOpen(false);
    setIsLoading(false);
    setSuggestions([]);
    setError(null);
  }, [chatId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  const close = useCallback(() => {
    setIsOpen(false);
  }, []);

  const clear = useCallback(() => {
    requestSeqRef.current += 1;
    setIsOpen(false);
    setIsLoading(false);
    setSuggestions([]);
    setError(null);
  }, []);

  const refresh = useCallback(
    async (hintText?: string | null) => {
      const seq = ++requestSeqRef.current;
      setIsOpen(true);
      setIsLoading(true);
      setError(null);

      try {
        const result = await requestSuggestions(
          hintText?.trim() ? hintText.trim() : null
        );
        if (requestSeqRef.current !== seq) return;
        setSuggestions(result);
        setGenerationId((id) => id + 1);
      } catch (err) {
        if (requestSeqRef.current !== seq) return;
        setSuggestions([]);
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (requestSeqRef.current === seq) {
          setIsLoading(false);
        }
      }
    },
    [requestSuggestions]
  );

  const toggle = useCallback(
    (hintText?: string | null) => {
      if (isOpen) {
        setIsOpen(false);
        return;
      }
      void refresh(hintText);
    },
    [isOpen, refresh]
  );

  return {
    isOpen,
    isLoading,
    suggestions,
    error,
    generationId,
    close,
    clear,
    refresh,
    toggle,
  };
}
