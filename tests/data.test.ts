/** What the pages take from the data, which programs write, has to be in it, and both files have to be about one version. */

import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { aims, decisions, examples, isBefore, listed, missing, newest, of, ori, own, paragraphs, picture, pictures, plans, speed, told, versions } from "../src/data/data.ts";
import { inDebug } from "../src/data/against.ts";
import { MODES } from "../src/data/builds.ts";

/** The text of every page as somebody has typed it, without code and styles, by the name of its file. */
const typed = new Map(
  ["pages", "components", "layouts"].flatMap((folder) => {
    const files = new URL(`../src/${folder}/`, import.meta.url);
    const names = readdirSync(files, { recursive: true, encoding: "utf8" }).filter((name) => name.endsWith(".astro"));
    const text = (name: string) => readFileSync(new URL(name, files), "utf8").replace(/^---\n.*?\n---\n|<style>.*<\/style>/gs, "");
    return names.map((name) => [name, text(name)] as const);
  }),
);

test("the newest version comes first, and what is planned behind it in its order", () => {
  const ids = [...versions.map(({ id }) => id).reverse(), ...plans.map(({ id }) => id)];
  expect(ids.slice(1).filter((id, at) => !isBefore(ids[at]!, id))).toEqual([]);
  expect(isBefore("0.9.0", "0.10.0")).toBe(true);
  expect(newest.notes).not.toBe("");
  expect(ori).toBe(newest.id);
});

test("an example that is refused names a version that is still to come", () => {
  const planned = plans.map(({ id }) => id);
  expect(of("refused").filter(({ comes }) => !planned.includes(comes!))).toEqual([]);
  expect(of("refused").every((example) => paragraphs(example).length > 0)).toBe(true);
  expect(missing.filter(({ comes }) => !planned.includes(comes))).toEqual([]);
  expect(new Set(examples.map(({ name }) => name)).size).toBe(examples.length);
});

test("what is shown of a program goes on in the lines that a message about it names", () => {
  const programs = [...of("refused"), ...of("wrong")];
  for (const program of programs) {
    const [said = ""] = paragraphs(program);
    const line = Number(/--> \S+?:(\d+):/.exec(said)![1]);
    const [, shown = ""] = new RegExp(`^ *${line} \\|(.*)$`, "m").exec(said) ?? [];
    const { text, from } = own(program);
    // Where something goes over several lines, a line at the edge joins them.
    expect(text.split("\n")[line - from]?.trim(), program.name).toBe(shown.replace(/^ [/|]/, "").trim());
  }
  expect(new Set(programs.map((program) => own(program).from)).size).toBeGreaterThan(1);
});

/** What the code has to be that a message points at, for each program that is refused: what needs the feature, and not something beside it. */
const NEEDS: Record<string, RegExp> = {
  structs: /^Point \{/,
  arrays: /^\[/,
  references: /^(?:n|&mut n)$/,
  enums: /\bShape\b/,
  generics: /^(?:fn max<T: PartialOrd>.*|max)$/,
  closures: /^\|n: i32\|/,
  panics: /^panic!\(/,
  hello: /^(?:fn main\(\)|println!\(.*)$/,
  for: /^for n in /,
  floats: /^\d\.\d+$/,
};

/** The code that a message underlines, or the first line of it if that goes over several. */
function pointedAt(message: string): string {
  const [, line = ""] = /--> \S+?:(\d+):\d+$/m.exec(message) ?? [];
  const [, shown = "", under = ""] = new RegExp(`^ *${line} \\|(.*)(?:\n *\\|(.*))?$`, "m").exec(message) ?? [];
  const [marks = ""] = /\^+/.exec(under) ?? [];
  return marks ? shown.slice(under.indexOf(marks)).slice(0, marks.length) : shown.replace(/^ \//, "").trim();
}

test("every message about a missing feature points at the code that needs it, as the pages promise", () => {
  const refused = of("refused");
  expect(refused.map(({ name }) => name).toSorted()).toEqual(Object.keys(NEEDS).toSorted());
  for (const program of refused) {
    for (const message of paragraphs(program)) {
      expect(message, program.name).toMatch(/^error: ori does not support .+ yet\n/);
      expect(pointedAt(message), program.name).toMatch(NEEDS[program.name]!);
    }
  }
});

test("the lists of the notes are there, and one that is not is missed", () => {
  expect(listed("What works.").length).toBeGreaterThan(0);
  expect(listed("What does not work yet.").filter((point) => point.includes("\n") || point.startsWith("-"))).toEqual([]);
  expect(() => listed("What nobody wrote.")).toThrow("no list below a paragraph that begins with What nobody wrote.");
});

test("what the notes tell goes on to the end of its paragraph", () => {
  expect(told("The plain build takes")).toMatch(/^The plain build takes .*\)\.$/);
  expect(told("In one known case,")).toMatch(/^In one known case, .*\.$/);
  expect(() => told("plain build takes")).toThrow("say nothing that begins with plain build takes");
});

test("the factor beside a figure of the notes is the one that dividing both figures gives", () => {
  const [, table = ""] = newest.notes.split(/(?=\*\*What was measured\*\*)/)[1]!.split(/\n{2,}/);
  const rows = table.split("\n").slice(2).map((row) => row.split("|").slice(1, -1).map((cell) => cell.trim()));
  expect(rows).toHaveLength(2);
  [speed.small, speed.large].forEach(({ figures }, at) => {
    const [name, , theirs] = rows[at]!;
    expect(theirs, name).toMatch(new RegExp(`, ${inDebug(figures["compile.clean.clock"]!).times} times as long$`));
  });
});

test("every version says first, in a few words, what somebody can do with it", () => {
  const first = [...versions, ...plans].map(({ id, adds }) => ({ id, ends: adds.search(/\. [A-Z`]/) }));
  expect(first.filter(({ ends }) => ends < 0 || ends > 75)).toEqual([]);
});

test("what is only true until a version comes names one that is planned", () => {
  const ends = [...typed.values()].flatMap((text) => [...text.matchAll(/<Until version="([^"]*)">/g)].map(([, version]) => version!));
  expect(ends.length).toBeGreaterThan(0);
  expect(ends.filter((version) => !plans.some(({ id }) => id === version))).toEqual([]);
});

test("everything that a page shows by its name is there", () => {
  expect(["fibonacci", "gcd", "larger", "combine", "greet"].map((name) => picture(name).name)).toEqual(pictures.map(({ name }) => name));
  expect(() => picture("nothing")).toThrow("there is no picture of nothing");
  expect(of("runs").some(({ name }) => name === "letters")).toBe(true);
});

const FIGURE = new RegExp(
  [
    /\d[\d.,]*(?:\s|&nbsp;)*(?:[mµn]?s|[KMG]i?B|bytes|seconds?|minutes?|hours?|times|lines|functions|percent|%)(?![\w-])/,
    /\b(?:twice|half|tenths?|hundreds|hundredths?|thousands|thousandths?|millions)\b(?!\.)/,
  ].map(({ source }) => source).join("|"),
  "g",
);

test("no page has a figure typed into it that has to be measured", () => {
  expect([...typed].flatMap(([name, text]) => [...text.matchAll(FIGURE)].map(([figure]) => `${name}: ${figure}`))).toEqual([]);
  expect("4.2 times, 35 MB, 1&nbsp;ms, a few thousandths of a second".match(FIGURE)).toHaveLength(4);
});

test("the first aim names the version that is to reach it, and what the prototype does is said without a figure that no benchmark shows", () => {
  expect(plans.some(({ id }) => aims.first.startsWith(`By ${id}, `))).toBe(true);
  expect(aims.beyond.length).toBeGreaterThan(0);
  expect(aims.so_far).toContain("`--stay`");
  expect(aims.so_far.match(FIGURE)).toBeNull();
});

test("what was not measured by the benchmarks says on which machine it was, how often, and what", () => {
  const apart = newest.notes.split(/(?<=\.)\s+/).filter((sentence) => /\bmeasured separately\b/.test(sentence));
  expect(apart.length).toBeGreaterThan(0);
  expect(newest.notes).not.toContain("measured by hand");
  expect(apart.filter((sentence) => !/with the same programs on the same laptop: medians of \d+ builds/.test(sentence))).toEqual([]);
});

test("the figures belong to a version that is out, and leave nothing blank", () => {
  expect(versions.map(({ id }) => id)).toContain(speed.version);
  for (const { id } of speed.metrics) {
    for (const { middle } of [speed.small.figures[id]!, speed.large.figures[id]!]) {
      expect(Object.values(middle).filter((value) => !(value > 0)), id).toEqual([]);
    }
  }
});

/** Below this many ms, a program shows how long the system takes to start it. Where that is what is measured, it is the same each time. */
const TOO_SHORT = 1;
const ONLY_STARTS = "compile.start.clock";

/** The middle one of some numbers, or what lies halfway between the two in the middle. */
function median(numbers: number[]): number {
  const sorted = numbers.toSorted((a, b) => a - b);
  return (sorted[Math.ceil(sorted.length / 2) - 1]! + sorted[Math.floor(sorted.length / 2)]!) / 2;
}

test("no figure goes by programs that are over too soon to be measured, and dividing two medians says nearly the same as the median program does", () => {
  const { figures, programs } = speed.small;
  for (const { id, unit } of speed.metrics) {
    const { middle, goes_by } = figures[id]!;
    const all = programs.map((program) => program.figures[id]!);
    const counted = all.filter((of) => of["ori-debug"] >= (goes_by?.at_least_ms ?? 0));
    expect(goes_by?.programs ?? all.length, id).toBe(counted.length);
    if (unit === "ms" && id !== ONLY_STARTS) expect(Math.min(...counted.map((of) => of["ori-debug"])), id).toBeGreaterThanOrEqual(TOO_SHORT);
    for (const { ours, theirs } of MODES) {
      for (const build of [ours, theirs]) expect(middle[build] / median(counted.map((of) => of[build])), `${id} of ${build}`).toBeCloseTo(1, 3);
      // The pages divide what they show. Were that far from what the programs themselves say, they would have to show something else.
      const apart = middle[theirs] / middle[ours] / median(counted.map((of) => of[theirs] / of[ours]));
      expect(Math.abs(apart - 1), `${id} against ${theirs}`).toBeLessThan(0.05);
    }
  }
  // Somewhere there have to be such programs, or else this would notice nothing.
  expect(figures["run.clock"]!.goes_by!.programs).toBeLessThan(programs.length);
});

test("every question of the design has one answer", () => {
  expect(decisions.length).toBeGreaterThan(0);
  expect(decisions.filter(({ options }) => options.filter(({ chosen }) => chosen).length !== 1)).toEqual([]);
});

test("an answer comes with a version that is out or planned", () => {
  const known = [...versions, ...plans].map(({ id }) => id);
  expect(decisions.filter(({ release }) => !known.includes(release)).map(({ title }) => title)).toEqual([]);
});
