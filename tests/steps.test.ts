import { expect, test } from "vitest";
import { type Build, speed } from "../src/data/data.ts";
import { middling, saved, savings, steps, sum } from "../src/data/steps.ts";

const BUILDS: [Build, Build] = ["ori-debug", "rustc-debug-plain"];

/** The large program, built in `whole` ms, with these steps. */
const measured = (whole: [number, number], timed: [string, number, number][]) => {
  const both = ([ours, theirs]: number[]) => ({ "ori-debug": ours!, "ori-release": 0, "rustc-debug-plain": theirs!, "rustc-release": 0 });
  return {
    ...speed.large,
    figures: { "compile.clean.clock": { middle: both(whole), factors: {} } },
    steps: timed.map(([id, ...values]) => ({ id, title: id, values: both(values) })),
  };
};

test("whoever adds up the steps gets the time of the build", () => {
  const { rows, whole } = steps(measured([10.4, 1040.2], [["read", 3.4, 12.6], ["types", 0, 1020.4], ["everything-else", 7, 7.2]]), BUILDS);
  expect(rows).toEqual([
    { title: "read", values: [3, 13], says: ["3\u00a0ms", "13\u00a0ms"] },
    { title: "type checking", values: [0, 1020], says: ["not done yet", "1,020\u00a0ms"] },
    { title: "everything-else", ways: "such as lowering to HIR", values: [7, 7], says: ["7\u00a0ms", "7\u00a0ms"] },
  ]);
  expect(whole).toEqual({ values: [10, 1040], says: ["10\u00a0ms", "1,040\u00a0ms"] });
});

test("steps that do not add up are not shown", () => {
  const off = measured([10, 40], [["read", 3, 12], ["everything-else", 7, 20]]);
  expect(() => steps(off, BUILDS)).toThrow("the steps of rustc-debug-plain do not add up to 40 ms: 28 ms are left over, and 20 ms were recorded");
  expect(() => steps(measured([10, 40], [["read", 12, 30], ["everything-else", 0, 10]]), BUILDS)).toThrow("do not add up to 10 ms");
  expect(() => steps(measured([10, 40], [["read", 10, 40]]), BUILDS)).toThrow("does not say how much of a clean build is left over");
});

test("the steps of the small programs come close to the time of the build, or one is missing", () => {
  const timed: [string, number, number][] = [["machine-code", 0.702, 3.284], ["borrows", 0, 2.954]];
  expect(middling(measured([0.71, 6.2], timed), BUILDS)).toEqual({
    rows: [
      { title: "code generation", ways: "MIR and LLVM, or Ori’s graph", values: [0.702, 3.284], says: ["0.70\u00a0ms", "3.3\u00a0ms"] },
      { title: "borrows", values: [0, 2.954], says: ["not done yet", "3.0\u00a0ms"] },
    ],
    whole: { values: [0.71, 6.2], says: ["0.71\u00a0ms", "6.2\u00a0ms"] },
  });
  expect(() => middling(measured([0.71, 9], timed), BUILDS)).toThrow("the steps come to 6.2\u00a0ms, and the build takes 9.0\u00a0ms");
});

test("what is said to save the most time does so, in that order", () => {
  const table = steps(measured([10, 100], [["read", 4, 14], ["check", 0, 40], ["write", 1, 41], ["everything-else", 5, 5]]), BUILDS);
  expect(savings(table, ["check", "write", "read"])).toEqual([40, 40, 10]);
  expect(() => savings(table, ["check", "read"])).toThrow("the most is saved by check, write, and not by check, read");
});

test("a sum is rounded only once all of it is added", () => {
  const large = measured([10, 100], [["write", 0.4, 877.4], ["link", 0.4, 49.4]]);
  expect(sum(large, "rustc-debug-plain", ["write", "link"])).toBeCloseTo(926.8);
  expect(sum(large, "ori-debug", ["write", "link"])).toBeCloseTo(0.8);
  expect(() => sum(large, "ori-debug", ["write", "bind"])).toThrow("the run has no step called bind");
});

test("the parts of what is saved come to all of it, and what Ori leaves out is marked", () => {
  const table = steps(measured([10, 110], [["read", 4, 14], ["check", 0, 50], ["write", 1, 41], ["everything-else", 5, 5]]), BUILDS);
  expect(saved(table, ["check", "write"])).toEqual([
    { title: "check", ms: 50, share: 0.5, isSkipped: true },
    { title: "write", ms: 40, share: 0.4, isSkipped: false },
    { title: "the rest", ms: 10, share: 0.1, isSkipped: false },
  ]);
  // What is next to nothing is left out.
  expect(saved(table, ["check", "write", "read"])).toHaveLength(3);
  const slower = steps(measured([20, 60], [["check", 0, 50], ["write", 15, 5], ["everything-else", 5, 5]]), BUILDS);
  expect(() => saved(slower, ["check"])).toThrow("these steps save 10 ms more than the whole build");
});
