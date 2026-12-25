/**
 * Calls `onResize` once per frame when any element changes size. Batching in
 * rAF avoids "ResizeObserver loop completed with undelivered notifications".
 * Returns the cleanup function.
 */
export function observeResize(
  elements: Array<Element | null>,
  onResize: () => void
): () => void {
  if (typeof ResizeObserver === "undefined") return () => {};
  let frame = 0;
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(onResize);
  });
  for (const el of elements) {
    if (el) observer.observe(el);
  }
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
  };
}
