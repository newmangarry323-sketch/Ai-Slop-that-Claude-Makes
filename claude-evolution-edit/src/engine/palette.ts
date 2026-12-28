/**
 * Look: a stack of printed poetry posters at a rave. Flat spot inks on paper.
 * One ink per model family, so after the bloom you can tell the family from the
 * colour alone.
 */
export const PAPER = "#FAF9F5";
export const INK = "#141413";
export const CLAY = "#D97757"; // Claude's own orange: used before the drop and at the end
export const LEAF = "#0D5A3F";
export const LEAF_DARK = "#07352A";
export const STAMEN = "#FFC52E";

export type Family = "claude" | "haiku" | "sonnet" | "opus" | "fable" | "mythos";
export type Inks = {
  /** background flood */
  flood: string;
  /** main lettering on the flood */
  type: string;
  /** darker tone of the flood, for halftone shading */
  shade: string;
  /** contrasting second ink */
  pop: string;
  /** neutral dark */
  dark: string;
};
export const INKS: Record<Family, Inks> = {
  claude: { flood: PAPER, type: INK, shade: "#E4DFD2", pop: CLAY, dark: INK },
  haiku: { flood: "#CDEB3B", type: INK, shade: "#A9CC16", pop: PAPER, dark: INK },
  sonnet: { flood: "#2B50F0", type: PAPER, shade: "#1A34B8", pop: "#CDEB3B", dark: "#0C1A66" },
  opus: { flood: "#EE6A36", type: PAPER, shade: "#C94A1C", pop: INK, dark: "#5A1C08" },
  fable: { flood: "#FF7DBB", type: INK, shade: "#EE4C99", pop: PAPER, dark: "#5B0F3B" },
  mythos: { flood: INK, type: STAMEN, shade: "#33302A", pop: PAPER, dark: "#000000" },
};
