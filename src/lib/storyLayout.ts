export type StoryPageWidth = "narrow" | "normal" | "wide";

/** Manuscript measure; the floating docks follow the same width. */
export const STORY_PAGE_WIDTH_CLASS: Record<StoryPageWidth, string> = {
  narrow: "max-w-[64ch]",
  normal: "max-w-[74ch]",
  wide: "max-w-[92ch]",
};
