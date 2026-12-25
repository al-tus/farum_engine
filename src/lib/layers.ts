/**
 * Single source of truth for overlay stacking. `zClass` values are backed by
 * `--z-*` in `tokens.css`; `backPriority` drives the Android Back order.
 * Layers portaled into `body` with the same tier stack in opening order.
 */
export const LAYERS = {
  /** Chat drawer and mobile inspectors. */
  drawer: { zClass: "z-layer-drawer", backPriority: 50 },
  /** Settings, character library, creation forms. */
  modal: { zClass: "z-layer-modal", backPriority: 60 },
  /** Bottom sheets and pickers above a drawer, modal or the page. */
  sheet: { zClass: "z-layer-sheet", backPriority: 70 },
  /** Codex and Archivist review. */
  domain: { zClass: "z-layer-domain", backPriority: 80 },
  /** Dialogs opened from another modal: AI import, persona editor, file I/O. */
  nested: { zClass: "z-layer-nested", backPriority: 90 },
  /** Confirmations and fullscreen editors. */
  top: { zClass: "z-layer-top", backPriority: 100 },
  lightbox: { zClass: "z-layer-lightbox", backPriority: 105 },
  palette: { zClass: "z-layer-top", backPriority: 110 },
} as const;

export type LayerName = keyof typeof LAYERS;
