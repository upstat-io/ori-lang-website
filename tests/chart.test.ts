/** The chart of every small program: whoever holds a ruler to it reads the times that were measured. */

import { expect, test } from "vitest";
import { OURS, THEIRS, shown } from "../src/data/builds.ts";
import type { Speed } from "../src/data/data.ts";
import { place } from "../src/scale.ts";
import { shownAs } from "../src/words.ts";
import { files, text } from "./site.ts";

const { small } = JSON.parse(files.get("/speed.json")!.body.toString()) as Speed;

/** The drawing as it stands in the page: the marks of the scale with what they say, the lines, and on them the dots of each build. */
const [drawing = ""] = text("/speed/").split('class="chart"').slice(1);
const pairs = (path: string, pattern: RegExp): number[][] => [...path.matchAll(pattern)].map((found) => found.slice(1).map(Number));
const marks = [...drawing.matchAll(/<path class="tick"[^>]* d="M0 ([\d.]+)H/g)].map(([, y]) => Number(y));
const says = [...drawing.matchAll(/<span class="says"[^>]*>\s*([^<]*?)\s*<\/span>/g)].map(([, says]) => shownAs(says!.replace("&nbsp;", " ")));
const lines = pairs(drawing.match(/<path class="ways"[^>]* d="([^"]*)"/)![1]!, /M([\d.]+) ([\d.]+)V([\d.]+)/g);
const rows = shown.map((build) => pairs(drawing.match(new RegExp(`<path class="dots ${build}"[^>]* d="([^"]*)"`))![1]!, /M([\d.]+) ([\d.]+)h0/g));

/** Which time a place in the drawing stands for, going only by its scale. */
const read = (y: number): number => says[0]! * (says.at(-1)! / says[0]!) ** ((y - marks[0]!) / (marks.at(-1)! - marks[0]!));

test("the marks of the scale stand where they belong", () => {
  expect(marks.length).toBeGreaterThan(2);
  expect(marks).toHaveLength(says.length);
  marks.forEach((y, at) => expect(read(y) / says[at]!).toBeCloseTo(1, 3));
});

test("each program has a line of its own, with a dot at every time that was measured", () => {
  const measured = small.programs.map(({ figures }) => shown.map((build) => figures["compile.clean.clock"]![build]!));
  const drawn = lines.map(([x], at) => rows.map((row) => (expect(row[at]![0]).toBe(x), read(row[at]![1]!))));
  expect(new Set(lines.map(([x]) => x)).size).toBe(measured.length);
  const inOrder = (times: number[][]) => times.toSorted(([a = 0, b = 0], [c = 0, d = 0]) => a - c || b - d).flat();
  const [seen, real] = [inOrder(drawn), inOrder(measured)];
  expect(seen).toHaveLength(real.length);
  // Two that take the same time with Ori can stand the other way around once they are read from the drawing.
  expect(seen.toSorted((a, b) => a - b).filter((ms, at) => Math.abs(ms / real.toSorted((a, b) => a - b)[at]! - 1) > 0.001)).toEqual([]);
});

test("a line runs from the time of a program with Ori to that with rustc in the same mode, and no further", () => {
  const [ours, theirs] = ([OURS, THEIRS] as const).map((build) => rows[shown.indexOf(build)]!);
  lines.forEach(([, low, high], at) => {
    const dots = [ours![at]![1]!, theirs![at]![1]!];
    expect([low, high]).toEqual([Math.max(...dots), Math.min(...dots)]);
  });
  // Whoever hears the page is told the same: which mode is compared, and that the other one is something else.
  expect(drawing).toMatch(/with rustc, both in debug mode, on a logarithmic scale\. .* In release mode, rustc takes between /);
});

test("on the scale, the same factor is always the same way", () => {
  const scale = { from: 1, to: 1000, long: 300 };
  expect([1, 10, 100, 1000].map((value) => Math.round(place(scale, value)))).toEqual([0, 100, 200, 300]);
});
