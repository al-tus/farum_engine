import { readText, writeText } from "@tauri-apps/plugin-clipboard-manager";
import { isTauriRuntime } from "./tauriApi";

function legacyExecCommandCopy(text: string): boolean {
  if (typeof document === "undefined") return false;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "-9999px";
  textarea.style.left = "-9999px";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);

  const selection = document.getSelection();
  const prevRange =
    selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;

  textarea.select();
  textarea.setSelectionRange(0, text.length);

  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }

  document.body.removeChild(textarea);
  if (prevRange && selection) {
    selection.removeAllRanges();
    selection.addRange(prevRange);
  }
  return ok;
}

/**
 * Cross-platform clipboard writer.
 * Uses Tauri's native clipboard-manager plugin inside Tauri desktop & Android
 * (where WebView's navigator.clipboard is often restricted on non-HTTPS origins),
 * falling back to navigator.clipboard and execCommand.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (isTauriRuntime()) {
    try {
      await writeText(text);
      return true;
    } catch {
      // Fall through to Web API fallbacks
    }
  }

  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }

  return legacyExecCommandCopy(text);
}

/**
 * Cross-platform clipboard reader (used by mobile API key Paste button).
 */
export async function readTextFromClipboard(): Promise<string> {
  if (isTauriRuntime()) {
    try {
      const value = await readText();
      if (typeof value === "string") return value;
    } catch {
      // Fall through to browser clipboard API
    }
  }

  if (typeof navigator !== "undefined" && navigator.clipboard?.readText) {
    try {
      return await navigator.clipboard.readText();
    } catch {
      return "";
    }
  }

  return "";
}
