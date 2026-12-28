/** Where the time comes from that Ori saves in a clean build. The first page names some of it, and the one on speed shows all. */

import { digits } from "../words.ts";
import { OURS, THEIRS } from "./builds.ts";
import { type Speed, speed } from "./data.ts";
import { type Saved, middling, saved, steps, sum } from "./steps.ts";

/** The step that the graph takes the place of. */
export const GRAPH = "code generation";

export const ofSmall = middling(speed.small, [OURS, THEIRS]);
export const ofLarge = steps(speed.large, [OURS, THEIRS]);
export const partsOfSmall = saved(ofSmall, ["linking", "everything else", "borrow checking", GRAPH, "type checking"]);
export const partsOfLarge = saved(ofLarge, ["type checking", "borrow checking", GRAPH]);

/** How much of all that is saved comes from one step. */
export const share = (parts: readonly Saved[], step: string): string => `${digits(100 * parts.find(({ title }) => title === step)!.share)}%`;

/** What a backend for rustc could take over: generating code and linking. The way to MIR and all work on MIR is in there as well. */
const BACKEND = ["machine-code", "linking"];

/** How much of rustc's time for a clean build in debug mode goes into everything else, so that no backend could save any of it. */
export const before = (of: Speed["large"]): string => `${digits(100 * (1 - sum(of, THEIRS, BACKEND) / of.figures["compile.clean.clock"]!.middle[THEIRS]))}%`;
