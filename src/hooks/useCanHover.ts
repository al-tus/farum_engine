import { useEffect, useState } from "react";

const CAN_HOVER_QUERY = "(hover: hover) and (pointer: fine)";

function readCanHover(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return true;
  }
  return window.matchMedia(CAN_HOVER_QUERY).matches;
}

/**
 * Returns true when the primary input device supports true hover with a fine pointer (mouse/trackpad).
 * Returns false on touch-primary devices (smartphones/tablets) so JS hover behaviors
 * (such as Framer Motion whileHover or pointer-enter previews) do not stick on tap.
 */
export function useCanHover(): boolean {
  const [canHover, setCanHover] = useState<boolean>(readCanHover);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia(CAN_HOVER_QUERY);
    const update = () => setCanHover(mq.matches);
    update();

    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }
    mq.addListener(update);
    return () => mq.removeListener(update);
  }, []);

  return canHover;
}
