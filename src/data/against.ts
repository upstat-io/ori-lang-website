/** A figure of Ori beside the one of rustc, and how many times as much the larger of the two is. */

import { ratio, size, time, times } from "../words.ts";
import { MODES, OURS, THEIRS } from "./builds.ts";
import type { Figure, Timed } from "./data.ts";

export interface Pair {
  ours: string;
  theirs: string;
  /** How many times the smaller figure goes into the larger one. */
  times: string;
  /** Whether the larger one is Ori's. */
  isOurs: boolean;
}

const SAYS: Record<string, (value: number) => string> = { ms: time, bytes: size };

/**
 * Whoever divides the two figures that they read has to get what is written beside them, so it is worked out from these and not from what
 * was measured.
 */
export function pair(ours: number, theirs: number, unit = "ms"): Pair {
  const says = SAYS[unit];
  if (!says) throw new Error(`nobody has said how a figure in ${unit} is written`);
  const [a, b] = [says(ours), says(theirs)];
  const isOurs = ours > theirs;
  return { ours: a, theirs: b, times: times(isOurs ? ratio(a, b) : ratio(b, a)), isOurs };
}

/** What both compilers come to when they are called for the same mode. */
export const inDebug = ({ middle }: Figure, unit?: string): Pair => pair(middle[MODES[0].ours], middle[MODES[0].theirs], unit);
export const inRelease = ({ middle }: Figure, unit?: string): Pair => pair(middle[MODES[1].ours], middle[MODES[1].theirs], unit);

/** How long a clean build would take rustc without the step that Ori leaves out, beside what it takes Ori. */
export function withoutBorrows({ figures, steps }: { figures: Record<string, Figure>; steps: Timed[] }): Pair {
  const { middle } = figures["compile.clean.clock"]!;
  const step = steps.find(({ id }) => id === "borrows")!;
  return pair(middle[OURS], middle[THEIRS] - step.values[THEIRS]);
}
