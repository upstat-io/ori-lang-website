/** The builds that are compared, and what the pages call them. Each name says the mode, since a figure without it could be either. */

export const OURS = "ori-debug";
export const THEIRS = "rustc-debug-plain";
export const OURS_RELEASED = "ori-release";
export const RELEASE = "rustc-release";

export const NAMES = { [OURS]: "Ori, debug mode", [OURS_RELEASED]: "Ori, release mode", [THEIRS]: "rustc, debug mode", [RELEASE]: "rustc, release mode" } as const;
export const shown = [OURS, THEIRS, RELEASE] as const;

/** Each mode with the build of either compiler that is called for it. Only these two are compared with each other. */
export const MODES = [
  { mode: "Debug mode", ours: OURS, theirs: THEIRS },
  { mode: "Release mode", ours: OURS_RELEASED, theirs: RELEASE },
] as const;
