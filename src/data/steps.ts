import { time } from "../words.ts";
import type { Build, Speed } from "./data.ts";

/** A step of a clean build with its time in ms for two builds, and how that is written. */
export interface Step {
  title: string;
  /** What each compiler does there, where they take different ways. */
  ways?: string;
  values: [number, number];
  says: [string, string];
}

export interface Steps {
  rows: Step[];
  whole: Pick<Step, "values" | "says">;
}

/** What no step is timed for. */
const REST = "everything-else";

/** What people who build compilers call these steps. */
const CALLED = new Map([
  ["types", "type checking"],
  ["machine-code", "code generation"],
]);

const WAYS = new Map([["code generation", "MIR and LLVM, or Ori’s graph"]]);

/** What belongs to no step. Next to a large program, the start of a compiler is nothing, and there it is something else that counts. */
const LEFT_OVER = { small: "such as starting the compiler", large: "such as lowering to HIR" };

/** What is there in place of a time that a compiler does not take. */
const NOT_DONE = "not done yet";

const row = (id: string, title: string, values: [number, number], says: [string, string], of: keyof typeof LEFT_OVER): Step => {
  const ways = id === REST ? LEFT_OVER[of] : WAYS.get(title);
  return { title, values, says, ...(ways && { ways }) };
};

/**
 * Where the time of a clean build goes, in whole milliseconds. Whoever adds up what they read gets the time of the whole build: what is
 * left over is worked out from the others as they are shown, and has to be what was recorded, but for the rounding.
 */
export function steps({ steps, figures }: Speed["large"], builds: [Build, Build]): Steps {
  const each = (value: (build: Build) => number) => builds.map(value) as [number, number];
  const inMs = (values: [number, number]) => values.map((ms) => (ms === 0 ? NOT_DONE : `${ms.toLocaleString("en")}\u00a0ms`)) as [string, string];
  const timed = steps.filter(({ id }) => id !== REST);
  const rest = steps.find(({ id }) => id === REST);
  if (!rest) throw new Error("the run does not say how much of a clean build is left over");
  const whole = each((build) => Math.round(figures["compile.clean.clock"]!.middle[build]));
  const rounded = timed.map(({ id, title, values }) => ({ id, title: CALLED.get(id) ?? title, values: each((build) => Math.round(values[build])) }));
  const left = each((build) => whole[builds.indexOf(build)]! - rounded.reduce((sum, { values }) => sum + values[builds.indexOf(build)]!, 0));
  builds.forEach((build, at) => {
    const recorded = rest.values[build];
    if (left[at]! < 0 || Math.abs(left[at]! - recorded) > (timed.length + 2) / 2) {
      throw new Error(`the steps of ${build} do not add up to ${whole[at]} ms: ${left[at]} ms are left over, and ${recorded} ms were recorded`);
    }
  });
  const rows = [...rounded, { ...rest, values: left }].map(({ id, title, values }) => row(id, title, values, inMs(values), "large"));
  return { rows, whole: { values: whole, says: inMs(whole) } };
}

/**
 * The same for the small programs. Each time is the middle one of all of them, so the rows only come close to the time of the whole build.
 * If they are further away than a twentieth, one of them is missing.
 */
export function middling({ steps, figures }: Pick<Speed["small"], "steps" | "figures">, builds: [Build, Build]): Steps {
  const each = (values: Record<Build, number>) => builds.map((build) => values[build]) as [number, number];
  const says = (values: [number, number]) => values.map((ms) => (ms === 0 ? NOT_DONE : time(ms))) as [string, string];
  const rows = steps.map(({ id, title, values }) => row(id, CALLED.get(id) ?? title, each(values), says(each(values)), "small"));
  const whole = each(figures["compile.clean.clock"]!.middle);
  whole.forEach((ms, at) => {
    const sum = rows.reduce((sum, { values }) => sum + values[at]!, 0);
    if (Math.abs(sum - ms) > ms / 20) throw new Error(`the steps come to ${time(sum)}, and the build takes ${time(ms)}`);
  });
  return { rows, whole: { values: whole, says: says(whole) } };
}

/** What some of the recorded steps take together. The times are added as they were recorded, and only the sum is rounded. */
export const sum = ({ steps }: Speed["large"], build: Build, ids: readonly string[]): number =>
  ids.reduce((ms, wanted) => {
    const step = steps.find(({ id }) => id === wanted);
    if (!step) throw new Error(`the run has no step called ${wanted}`);
    return ms + step.values[build];
  }, 0);

/** A part of the time that the first build saves against the second. */
export interface Saved {
  /** The step in which it does so. */
  title: string;
  ms: number;
  /** Of all that is saved, from 0 to 1. */
  share: number;
  /** Whether the first build only saves it because it leaves this step out. */
  isSkipped: boolean;
}

/** What all others save together is next to nothing if it is less than this part of the whole. */
const NOTHING = 0.02;

/** What is saved in these steps, which have to be those that save the most, and in all others together if that is worth a word. */
export function saved(steps: Steps, titles: string[]): Saved[] {
  const all = steps.whole.values[1] - steps.whole.values[0];
  const named = savings(steps, titles).map((ms, at): Saved => {
    const { values } = steps.rows.find(({ title }) => title === titles[at])!;
    return { title: titles[at]!, ms, share: ms / all, isSkipped: values[0] === 0 };
  });
  const rest = all - named.reduce((sum, { ms }) => sum + ms, 0);
  if (rest < -NOTHING * all) throw new Error(`these steps save ${-rest} ms more than the whole build`);
  return rest < NOTHING * all ? named : [...named, { title: "the rest", ms: rest, share: rest / all, isSkipped: false }];
}

/**
 * How many ms the first build saves in each of these steps against the second. A text names them as those that save the most, so they have
 * to be that, in this order.
 */
export function savings({ rows }: Steps, titles: string[]): number[] {
  const saved = rows.map(({ title, values: [ours, theirs] }) => ({ title, ms: theirs - ours })).toSorted((a, b) => b.ms - a.ms);
  const most = saved.slice(0, titles.length);
  const found = most.map(({ title }) => title).join(", ");
  if (found !== titles.join(", ")) throw new Error(`the most is saved by ${found}, and not by ${titles.join(", ")}`);
  return most.map(({ ms }) => ms);
}
