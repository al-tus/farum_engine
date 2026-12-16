/**
 * Lightweight synchronous platform detection.
 * Used to disable desktop-only features (such as local folder background music)
 * and select native mobile behaviors without causing UI flicker on first render.
 */

export function isAndroidPlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android/i.test(navigator.userAgent);
}

export function isMobilePlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export function isDesktopPlatform(): boolean {
  return !isMobilePlatform();
}
