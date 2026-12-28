/**
 * Which variable each register holds, found out by following the machine code beside the graph that it was made from. Where that cannot
 * be told for sure, the register stays without one.
 */

import type { Instruction } from "../data/data.ts";
import type { Graph } from "./graph.ts";

/** A part of an instruction: a register with the variable that it holds, or whatever stands around registers. */
export interface Piece {
  text: string;
  variable?: string;
}

/** An instruction, and what it does to the register that it writes. */
export interface Step {
  pieces: Piece[];
  /** That register, without what says how much of it is meant, and the value of the graph that it holds from here on. */
  to?: string;
  gives?: number;
}

/** For each register the values of the graph that are the same as what it holds. There is more than one for a constant, for example. */
type Held = Map<string, number[]>;

const REGISTER = /\b(?:([re]?[abcd]x|[re]?[sd]i|[abcd]l|[sd]il|r(?:8|9|1[0-5])[dwb]?))\b/;
/** The register of which this is all or a part. */
const whole = (name: string): string => (/\d/.test(name) ? name.replace(/\D$/, "") : name.replace(/^[re]/, "").replace(/[xl]$/, ""));
/** In which registers a function gets its arguments. */
const ARGUMENTS = ["rdi", "rsi", "rdx", "rcx", "r8", "r9"].map(whole);

const OPERATIONS: Record<string, string> = { add: "add", sub: "sub", imul: "mul", and: "and", or: "or", xor: "xor" };
const COMMUTES = new Set(["add", "mul", "and", "or", "xor"]);
/** What only looks at registers, and what is not followed by the instruction behind it. */
const LOOKS = /^(?:cmp|test|j\w+|ret|ud2)$/;
const LEAVES = /^(?:jmp|ret|ud2)$/;

export function follow(graph: Graph, code: Instruction[]): Step[] {
  const machine = new Machine(graph, code);
  return code.map((instruction) => machine.step(instruction));
}

export const registers = (graph: Graph, code: Instruction[]): Piece[][] => follow(graph, code).map(({ pieces }) => pieces);

class Machine {
  readonly #graph: Graph;
  /** The loop of the function with its first instruction, if there is just one. */
  readonly #loop: { at: number; node: Graph["nodes"][number] } | undefined;
  /** What the registers hold behind the last instruction, unless it never leads to the next one. */
  #held: Held | undefined;
  /** What they hold wherever a jump leads to. */
  readonly #arrives = new Map<number, Held>();
  /** The variable that a register has for as long as the loop runs. */
  readonly #home = new Map<string, string>();

  constructor(graph: Graph, code: Instruction[]) {
    this.#graph = graph;
    const loops = graph.nodes.filter(({ op }) => op === "theta");
    const starts = [...new Set(code.flatMap(({ at, to }) => (to !== undefined && to <= at ? [to] : [])))];
    this.#loop = loops.length === 1 && starts.length === 1 ? { at: starts[0]!, node: loops[0]! } : undefined;
    const given = graph.regions[0]!.args.filter((value) => graph.values[value]!.type !== "state");
    this.#held = new Map(ARGUMENTS.flatMap((register, at) => (given[at] === undefined ? [] : [[register, [given[at]]]])));
  }

  step({ at, text, to }: Instruction): Step {
    let before = both(this.#held, this.#arrives.get(at));
    if (at === this.#loop?.at) before = this.#enter(before, this.#loop.node);
    const [name = "", ...operands] = text.split(/,? /);
    const made = this.#made(before, name, operands);
    const behind: Held = made ? new Map([...before, [whole(operands[0]!), made]]) : LOOKS.test(name) ? before : new Map();
    if (to !== undefined && to > at) this.#arrives.set(to, both(behind, this.#arrives.get(to)));
    this.#held = LEAVES.test(name) ? undefined : behind;

    const isZero = name === "xor" && operands[0] === operands[1];
    const pieces = text.split(REGISTER).map((text, nth) => {
      const isOnlyWritten = isZero || (name === "mov" && nth === 1);
      const variable = nth % 2 === 0 ? undefined : this.#variable(isOnlyWritten ? behind : before, whole(text));
      return variable === undefined ? { text } : { text, variable };
    });
    return made?.[0] === undefined ? { pieces } : { pieces, to: whole(operands[0]!), gives: made[0] };
  }

  /** What the first operand holds behind an instruction that writes it and nothing else. */
  #made(held: Held, name: string, [to, from]: string[]): number[] | undefined {
    if (to === undefined || from === undefined || to.includes("[") || !REGISTER.test(to)) return undefined;
    if (name === "mov") return this.#is(held, from);
    if (name === "xor" && to === from) return this.#is(held, "0");
    const op = OPERATIONS[name];
    if (op === undefined) return undefined;
    const [a, b] = [this.#is(held, to), this.#is(held, from)];
    const fits = ([first, second]: number[]) => a.includes(first!) && b.includes(second!);
    const isThis = ({ op: other, inputs = [] }: Graph["nodes"][number]) => other === op && (fits(inputs) || (COMMUTES.has(op) && fits(inputs.toReversed())));
    return this.#graph.nodes.filter(isThis).map(({ outputs }) => outputs[0]!);
  }

  /** The values that are the same as an operand. */
  #is(held: Held, operand: string): number[] {
    const isConstant = ({ op, constant }: Graph["nodes"][number]) => op === "const" && Number(constant) === Number(operand);
    return held.get(whole(operand)) ?? this.#graph.nodes.filter(isConstant).map(({ outputs }) => outputs[0]!);
  }

  /** What was the start of a variable is that variable from here on. */
  #enter(held: Held, { inputs, regions }: Graph["nodes"][number]): Held {
    const { args } = this.#graph.regions[regions![0]!]!;
    const inside = new Map([...held].map(([register, values]) => {
      const variables = args.filter((_, at) => values.includes(inputs![at]!));
      return [register, variables.length > 0 ? variables : values];
    }));
    for (const register of inside.keys()) {
      const variable = this.#variable(inside, register);
      if (variable !== undefined) this.#home.set(register, variable);
    }
    return inside;
  }

  /** A value can belong to several variables, one after the other. In the register of one of them, it is that one. */
  #variable(held: Held, register: string): string | undefined {
    const names = (held.get(register) ?? []).map((value) => this.#graph.values[value]!.names ?? []).filter((names) => names.length > 0);
    const home = this.#home.get(register);
    if (home !== undefined && names.some((names) => names.includes(home))) return home;
    const first = new Set(names.map(([name]) => name!));
    return first.size === 1 ? [...first][0] : undefined;
  }
}

/** What is held for sure where two ways meet, or on the only one that there is. */
function both(a: Held | undefined, b: Held | undefined): Held {
  if (!a || !b) return a ?? b ?? new Map();
  return new Map([...a].map(([register, values]) => [register, values.filter((value) => b.get(register)?.includes(value))]));
}
