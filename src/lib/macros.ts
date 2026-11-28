export function applyMessageMacros(
  text: string,
  charName?: string | null,
  userName?: string | null
): string {
  if (!text || !text.includes("{{")) return text;

  const resolvedChar = charName?.trim() || "Assistant";
  const resolvedUser = userName?.trim() || "User";

  return text
    .replace(/\{\{char\}\}/gi, resolvedChar)
    .replace(/\{\{user\}\}/gi, resolvedUser);
}
