export type ExportFileResult = "shared" | "downloaded";

declare global {
  interface FatumAndroidBridge {
    shareTextFile?: (
      fileName: string,
      content: string,
      mimeType: string
    ) => boolean;
    shareBinaryFile?: (
      fileName: string,
      base64Content: string,
      mimeType: string
    ) => boolean;
  }

  interface Window {
    FatumAndroid?: FatumAndroidBridge;
  }
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

/**
 * Exports a UTF-8 text/JSON file cleanly across platforms:
 * - On Android WebView: invokes the native Share Sheet via FileProvider (ACTION_SEND),
 *   since Android WebView ignores `<a download>` with `blob:` URLs.
 * - On Desktop / Browser: uses the standard Blob + `<a download>` download flow.
 */
export function exportTextFile(
  fileName: string,
  content: string,
  mimeType = "application/json"
): ExportFileResult {
  const androidBridge =
    typeof window !== "undefined" ? window.FatumAndroid : undefined;
  if (androidBridge && typeof androidBridge.shareTextFile === "function") {
    const ok = androidBridge.shareTextFile(fileName, content, mimeType);
    if (!ok) {
      throw new Error("Не удалось открыть системное меню «Поделиться» для файла.");
    }
    return "shared";
  }

  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "downloaded";
}

/**
 * Exports a binary file (e.g. `.docx`, `.pdf`) cleanly across platforms:
 * - On Android WebView: sends Base64 to native `FatumAndroid.shareBinaryFile` (FileProvider).
 * - On Desktop / Browser: triggers standard Blob download.
 */
export async function exportBinaryFile(
  fileName: string,
  data: Uint8Array | Blob,
  mimeType: string
): Promise<ExportFileResult> {
  const androidBridge =
    typeof window !== "undefined" ? window.FatumAndroid : undefined;
  if (androidBridge && typeof androidBridge.shareBinaryFile === "function") {
    const bytes =
      data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : data;
    const base64 = uint8ToBase64(bytes);
    const ok = androidBridge.shareBinaryFile(fileName, base64, mimeType);
    if (!ok) {
      throw new Error("Не удалось открыть системное меню «Поделиться» для файла.");
    }
    return "shared";
  }

  const blob =
    data instanceof Blob
      ? data
      : new Blob([new Uint8Array(data)], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "downloaded";
}
