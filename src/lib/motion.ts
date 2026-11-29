export const SPRING_PANEL = {
  type: "spring",
  stiffness: 380,
  damping: 28,
  mass: 0.9,
} as const;

export const SPRING_POP = {
  type: "spring",
  stiffness: 480,
  damping: 30,
  mass: 0.8,
} as const;

export const SPRING_TAB = {
  type: "spring",
  stiffness: 520,
  damping: 36,
  mass: 0.78,
} as const;

export const SPRING_TACTILE = {
  type: "spring",
  stiffness: 600,
  damping: 26,
  mass: 0.6,
} as const;

export const SPRING_COLLAPSE = {
  type: "spring",
  stiffness: 360,
  damping: 32,
  mass: 0.85,
} as const;

export const EASE_CRISP = [0.16, 1, 0.3, 1] as const;

export const FADE_CRISP = {
  duration: 0.16,
  ease: EASE_CRISP,
} as const;
