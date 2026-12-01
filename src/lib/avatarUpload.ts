export interface PreparedAvatarFile {
  fileName: string;
  bytes: number[];
  previewUrl: string;
}

const SUPPORTED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

export async function readAvatarFile(file: File): Promise<PreparedAvatarFile> {
  const nameLower = file.name.toLowerCase();
  const isSupportedMime = SUPPORTED_MIME_TYPES.has(file.type);
  const isSupportedExt =
    nameLower.endsWith(".png") ||
    nameLower.endsWith(".jpg") ||
    nameLower.endsWith(".jpeg") ||
    nameLower.endsWith(".webp");

  if (!isSupportedMime && !isSupportedExt) {
    throw new Error("Поддерживаются только изображения PNG, JPG и WEBP");
  }

  const [buffer, previewUrl] = await Promise.all([
    file.arrayBuffer(),
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () =>
        typeof reader.result === "string"
          ? resolve(reader.result)
          : reject(new Error("Не удалось прочитать изображение"));
      reader.onerror = () =>
        reject(new Error("Не удалось прочитать изображение"));
      reader.readAsDataURL(file);
    }),
  ]);

  return {
    fileName: file.name,
    bytes: Array.from(new Uint8Array(buffer)),
    previewUrl,
  };
}
