/**
 * Everything on the pages that changes from version to version. Both files are written by programs, never by hand: the
 * examples come from ori itself, and the rest from the project's plans, notes and measurements.
 */

import type { Graph } from "../graph/graph.ts";
import examplesFile from "./examples.json" with { type: "json" };
import oriFile from "./ori.json" with { type: "json" };

export type Outcome =
  | { outcome: "runs"; status: number; prints: string }
  | { outcome: "refused"; says: string }
  | { outcome: "wrong"; says: string };

export type Example = Outcome & {
  name: string;
  title: string;
  source: string;
  /** How the notes of the version call what it shows. */
  named?: string;
  /** The version that is to bring what it needs. */
  comes?: string;
};

export interface Instruction {
  /** Its first byte, counted from the start of the function. */
  at: number;
  text: string;
  /** Where a jump leads. */
  to?: number;
  /** The function that it calls. */
  calls?: string;
}

/** A function on its way through the compiler. */
export interface Picture {
  name: string;
  /** The whole program that it stands in, and the status with which that ends. */
  program: string;
  status: number;
  /** The function itself. */
  source: string;
  graph: Graph;
  machine: Instruction[];
}

export interface Examples {
  /** The version of ori that has made them. */
  ori: string;
  /** What to type before the name of a program, so that ori builds it. */
  command: string;
  /** The lines that every program without `std` begins with. */
  head: string;
  /** What to type before the name of such a program, and what to write below it, so that rustc builds it as well. */
  rustc: { command: string; adds: string };
  examples: Example[];
  /** What ori cannot do yet, whatever the program. */
  missing: { title: string; comes: string }[];
  pictures: Picture[];
}

export type Build = "ori-debug" | "ori-release" | "rustc-debug-plain" | "rustc-release";

export interface Version {
  id: string;
  /** The day on which it came out. */
  released_at: string;
  /** What it has brought, with code between backquotes. */
  adds: string;
  /** Markdown. */
  notes: string;
}

export interface Plan {
  id: string;
  /** What it brings, with code between backquotes. */
  adds: string;
}

/** How fast Ori is meant to become, in sentences. */
export interface Aims {
  /** The first one, with the version that is to reach it. */
  first: string;
  beyond: string[];
  /** How much of the first one beyond is there already. */
  so_far: string;
}

export interface Metric {
  id: string;
  title: string;
  unit: string;
  how: string;
}

export interface Option {
  title: string;
  for: string;
  against: string;
  chosen: boolean;
}

/** A question of the design and its answer. */
export interface Decision {
  title: string;
  /** The version with which the answer comes. */
  release: string;
  body: string;
  options: Option[];
  papers: { title: string; authors: string[]; year: number; url: string }[];
}

/**
 * One figure: the middle one of all programs for each build. How many times as much one of them is as another one is what comes out when
 * somebody divides them. There is no second number for that which could say something else.
 */
export interface Figure {
  middle: Record<Build, number>;
  /** Where some programs are over too soon to say anything, all of it goes by those alone that take at least so long with ori: so many. */
  goes_by?: { at_least_ms: number; programs: number };
}

/** How sure the figures are: how often everything was built, and how far the quickest and the slowest of these builds lie apart. */
interface Sure {
  rounds: number;
  /** As a part of the middle one. */
  spread: Record<Build, number>;
}

/** How long a step of a clean build takes. */
export interface Timed {
  id: string;
  title: string;
  values: Record<Build, number>;
}

export interface Speed {
  at: string;
  /** All tasks that programs are looked for, whether ori can compile one or not. */
  tasks: number;
  /** How many of them nobody has a program for. */
  unwritten: number;
  /**
   * What Ori names most often when it refuses a program for one of the others, with the number of these tasks. It does not name all that a
   * program needs, and what rustc refuses as well, or what does something else each time, is not among them.
   */
  lacking: { what: string; tasks: number }[];
  version: string;
  /** The last one is the part of its processors that was busy with something else meanwhile. */
  machine: { cpu: string; cores: number; memory: number; busy: number };
  rustc: string;
  builds: { id: Build; flags: string[] }[];
  metrics: Metric[];
  small: Sure & {
    figures: Record<string, Figure>;
    /** How many times better ori would be if the time of rustc's borrow checker did not count. */
    without_borrows: number;
    programs: { name: string; address: string; lines: number; figures: Record<string, Record<Build, number>> }[];
    /** Each time is the middle one of all programs, so together they only come close to the time of the whole build. */
    steps: Timed[];
  };
  large: Sure & {
    lines: number;
    figures: Record<string, Figure>;
    without_borrows: number;
    steps: Timed[];
    /** How long LLVM is at work beside these steps, and how many threads there are at once. 0 stands for what nobody has measured. */
    llvm: Record<Build, number>;
    threads: Record<Build, number>;
  };
}

export interface Ori {
  /** The newest one comes first. */
  versions: Version[];
  plans: Plan[];
  aims: Aims;
  decisions: Decision[];
  speed: Speed;
}

const file = examplesFile as unknown as Examples;
export const { ori, command, head, rustc, examples, pictures } = file;
export const { versions, plans, aims, decisions } = oriFile as unknown as Ori;
const { speed: run } = oriFile as unknown as Ori;

/** The middle one of some numbers, or what lies between the two in the middle. */
export function median(numbers: readonly number[]): number {
  const sorted = numbers.toSorted((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)]! + sorted[Math.ceil((sorted.length - 1) / 2)]!) / 2;
}

/** A program that is over sooner than this, in ms, shows how long the system takes to start it, and next to nothing of its code. */
const LEAST = 1;
const RUNNING = "run.clock";
/** The small programs that run long enough for their time to say something about their code. */
export const lasting = run.small.programs.map(({ figures }) => figures[RUNNING]!).filter((clock) => clock["ori-debug"] >= LEAST);

const short = (number: number): number => Number(number.toPrecision(6));

/** Two programs that are over at once are as fast as each other, whatever their code is like. They would only pull both middle ones together. */
const running: Figure = {
  middle: Object.fromEntries(run.builds.map(({ id }) => [id, short(median(lasting.map((clock) => clock[id])))])) as Record<Build, number>,
  goes_by: { at_least_ms: LEAST, programs: lasting.length },
};
const middles = (figures: Record<string, Figure>): Record<string, Figure> => Object.fromEntries(Object.entries(figures).map(([id, { middle }]) => [id, { middle }]));
export const speed: Speed = {
  ...run,
  small: { ...run.small, figures: { ...middles(run.small.figures), [RUNNING]: running } },
  large: { ...run.large, figures: middles(run.large.figures) },
};

/** How long each small program takes to build. */
export const builds = (build: Build): number[] => speed.small.programs.map(({ figures }) => figures["compile.clean.clock"]![build]);

/** The small program that does nothing. */
export const empty = speed.small.programs.find(({ name }) => name === "Empty program")!;

/** How many lines of every small program are a module that all of them share: those of the empty one, but for a few of its own. */
export const shared = Math.floor(empty.lines / 100) * 100;

/** What ori says of one program that it refuses, as it is said of many. */
const SAID = new Map([["programs that start with `std`, which calls Rust's `fn main`", "`fn main`"]]);

/** What ori names most often in programs that it cannot compile yet. */
export const lacking = speed.lacking.map(({ what }) => SAID.get(what) ?? what);

/**
 * For how many tasks somebody has published a program that rustc compiles as it is, and ori does not. Every one of these programs has a
 * `fn main`, so that is how often ori names it.
 */
export const published = ((): number => {
  const found = speed.lacking.find(({ what }) => SAID.get(what) === "`fn main`");
  if (!found) throw new Error("ori no longer names `fn main`, so nothing says how many published programs it refuses");
  return found.tasks;
})();

/** A paper that stands behind the design, by the end of its address. */
export function paper(address: string): Decision["papers"][number] {
  const found = decisions.flatMap(({ papers }) => papers).find(({ url }) => url.endsWith(address));
  if (!found) throw new Error(`no question of the design rests on a paper at ${address}`);
  return found;
}

export const isBefore = (version: string, other: string): boolean => version.localeCompare(other, "en", { numeric: true }) < 0;

/** The version that the pages are about. */
export const newest = versions[0]!;

const HALF_A_YEAR = 183 * 24 * 60 * 60 * 1000;

/** Whether the first version is no more than half a year older than the newest. People still come for the language that had this name before. */
export const isYoung = Date.parse(newest.released_at) - Date.parse(versions.at(-1)!.released_at) < HALF_A_YEAR;

/** What a program can lack without an error, so that no example shows it. The notes say so, and the plans when it comes. */
const DEBUG_INFO = "debug info";
const debugInfo = plans.find(({ adds }) => adds.includes(DEBUG_INFO));

/** What ori cannot do yet, whatever the program, each with the place on the page of examples that says so. */
export const missing = [
  ...file.missing.map((one) => ({ ...one, name: "not-yet" })),
  ...(debugInfo && new RegExp(`^- .*\\bno ${DEBUG_INFO}\\b`, "m").test(newest.notes) ? [{ title: "Debug info", comes: debugInfo.id, name: "debug-info" }] : []),
];

/** The points of the list below the paragraph of the newest notes that begins with these words, in bold or not. */
export function listed(begins: string): string[] {
  const paragraphs = newest.notes.split(/\n{2,}/);
  const list = paragraphs[paragraphs.findIndex((text) => text.replace(/^\*\*/, "").startsWith(begins)) + 1] ?? "";
  if (!list.startsWith("- ")) throw new Error(`the notes of ${newest.id} have no list below a paragraph that begins with ${begins}`);
  return list.split(/^- /m).slice(1).map((point) => point.trim().replace(/\s*\n\s*/g, " "));
}

/** What a paragraph or a point of the newest notes says, from the sentence that begins with these words to its end. */
export function told(begins: string): string {
  const line = newest.notes.split("\n").find((line) => line.replace(/^- /, "").startsWith(begins) || line.includes(`. ${begins}`));
  if (!line) throw new Error(`the notes of ${newest.id} say nothing that begins with ${begins}`);
  return line.slice(line.indexOf(begins));
}

/** The examples with one outcome. What is to come first stands first. */
export function of<Kind extends Outcome["outcome"]>(kind: Kind): Extract<Example, { outcome: Kind }>[] {
  const found = examples.filter((example): example is Extract<Example, { outcome: Kind }> => example.outcome === kind);
  return found.sort((a, b) => (isBefore(a.comes ?? "", b.comes ?? "") ? -1 : 1));
}

/**
 * The source of an example without the lines that all programs without `std` begin with, and the number of the first line that is left. A
 * block with functions of C belongs to it.
 */
export function own({ source }: Example): { text: string; from: number } {
  const above = head.slice(0, head.lastIndexOf("unsafe"));
  const start = [head, above].find((start) => source.startsWith(start)) ?? "";
  const text = source.slice(start.length).trim();
  return { text, from: source.slice(0, source.indexOf(text, start.length)).split("\n").length };
}

/**
 * What ori says about a program, one text for each paragraph, without the last one, which only counts the others. Whoever tries it has been
 * told to save each of them as `program.rs`, so that is the name that they read there.
 */
export const paragraphs = (example: Extract<Example, { says: string }>): string[] =>
  example.says.replaceAll(`--> ${example.name}.rs:`, "--> program.rs:").trim().split("\n\n").filter((text) => !text.startsWith("error: aborting"));

export function picture(name: string): Picture {
  const found = pictures.find((picture) => picture.name === name);
  if (!found) throw new Error(`there is no picture of ${name}`);
  return found;
}
