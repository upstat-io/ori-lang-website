/** Turns a function's graph into boxes that lie in each other: a loop holds its body, a choice a box for each way. */

import { type Flat, type Line, type Point, type Port, type Sized, flat } from "./flat.ts";
import type { Graph, Node } from "./graph.ts";
import { Meaning } from "./graph.ts";

export type Kind = "function" | "loop" | "choice" | "way" | "operation" | "constant" | "stop" | "name";

/** Which way the values run. */
export type Direction = "right" | "down";

export interface Box extends Sized {
  kind: Kind;
  text: string;
  /** What lies in it, seen from its own corner. */
  items: { item: Box; along: number; across: number }[];
  lines: Line[];
  /** The value whose line has this name. */
  names?: number;
  /** The way from the end of a loop to its start. */
  back?: Point[];
}

/** Heights and widths of texts, in the units of the drawing. */
const LETTER = 8.4;
const TEXT = { height: 25, least: 30, room: 14 };
const TITLE = { height: 20, letter: 7.4, room: 14 };
const NAME = { height: 17, letter: 7.4, room: 9 };
/** What is left free around the contents of a box, and beside those of a loop for the way back. */
const EDGE = 9;
const BACK = 12;
/** The operations that give the same when their operands change places. */
const COMMUTES = new Set(["add", "mul", "and", "or", "xor", "eq", "ne"]);

export const SIGNS: Record<string, string> = {
  add: "+",
  sub: "-",
  mul: "*",
  div: "/",
  rem: "%",
  and: "&",
  or: "|",
  xor: "^",
  shl: "<<",
  shr: ">>",
  neg: "-",
  not: "!",
  eq: "==",
  ne: "!=",
  lt: "<",
  le: "<=",
  gt: ">",
  ge: ">=",
  cast: "as",
  abort: "stop",
  tuple: "()",
};

/** Where the title of a box stands, seen from the corner of the box. */
export const plate = (text: string) => ({ x: 8, y: 5, width: text.length * TITLE.letter + TITLE.room, height: TITLE.height });

const key = (value: number): string => `v${value}`;
const out = (at: number): string => `out${at}`;
/** The line of a value before it has reached its name. */
const nameless = (value: number): string => `nameless${value}`;

export class Boxes {
  readonly graph: Graph;
  readonly direction: Direction;
  readonly meaning: Meaning;
  /**
   * What gets no line: a function that is called, since the call says itself which, a value that nobody looks at, and the
   * state where nothing has an order.
   */
  readonly #hidden: Set<number>;
  /** The variables whose line has its name already. One name for each is enough, since they differ in colour. */
  readonly #named = new Set<string>();

  constructor(graph: Graph, direction: Direction) {
    this.graph = graph;
    this.direction = direction;
    this.meaning = new Meaning(graph);
    this.#hidden = new Set(graph.nodes.flatMap((node) => (node.op === "call" ? [node.inputs![0]!] : node.op === "undef" ? node.outputs : [])));
    if (!this.meaning.hasOrder) graph.values.forEach((_, value) => this.meaning.isState(value) && this.#hidden.add(value));
  }

  /** The whole function. */
  whole(): Box {
    const { args, results } = this.graph.regions[0]!;
    const names = args.flatMap((value) => this.#name(value));
    const enters = this.#ordered(this.#shown(args)).map((value) => ({ key: this.#start(value, names), value }));
    const leaves = this.#ordered(this.#shown(results)).map((value) => ({ key: key(value), value }));
    return this.#framed("function", "", flat([...names, ...this.#items(0)], enters, leaves));
  }

  /** The name of a variable, on the line of the first value that it holds. */
  #name(value: number): Box[] {
    const text = this.meaning.name(value);
    if (text === undefined || this.#named.has(text) || this.#hidden.has(value)) return [];
    this.#named.add(text);
    const width = Math.max(NAME.height, text.length * NAME.letter + NAME.room);
    const [along, across] = this.direction === "right" ? [width, NAME.height] : [NAME.height, width];
    const port = (key: string): Port[] => [{ key, value, across: across / 2 }];
    return [{ kind: "name", text, names: value, along, across, enters: port(nameless(value)), leaves: port(key(value)), items: [], lines: [] }];
  }

  /** What the line of a value is called where it begins, given the names that follow there. */
  #start(value: number, names: Box[]): string {
    return names.some((name) => name.names === value) ? nameless(value) : key(value);
  }

  #ordered(values: number[]): number[] {
    return [...values].sort((a, b) => this.meaning.rank(a) - this.meaning.rank(b));
  }

  #shown(values: number[]): number[] {
    return values.filter((value) => !this.#hidden.has(value));
  }

  #items(region: number): Box[] {
    const nodes = this.graph.regions[region]!.nodes.map((at) => this.graph.nodes[at]!);
    return nodes.filter((node) => node.op !== "undef").flatMap((node) => {
      const box = this.#node(node);
      const names = this.#shown(node.outputs).flatMap((value) => this.#name(value));
      for (const port of box.leaves) port.key = this.#start(port.value, names);
      return [box, ...names];
    });
  }

  #node(node: Node): Box {
    if (node.op === "theta") return this.#loop(node);
    if (node.op === "gamma") return this.#choice(node);
    return this.#operation(node);
  }

  #operation(node: Node): Box {
    const isConstant = node.op === "const" || (node.op === "tuple" && !node.inputs?.length);
    const kind = isConstant ? "constant" : node.op === "abort" ? "stop" : "operation";
    const called = node.op === "call" ? this.graph.values[node.inputs![0]!]!.type : undefined;
    const text = called ?? node.constant ?? SIGNS[node.op] ?? node.op;
    const width = Math.max(TEXT.least, text.length * LETTER + TEXT.room);
    const [along, across] = this.direction === "right" ? [width, TEXT.height] : [TEXT.height, width];
    const spread = (values: number[]): Port[] => values.map((value, at) => ({ key: key(value), value, across: (across * (at + 1)) / (values.length + 1) }));
    const enters = spread(this.#shown(node.inputs ?? []));
    return { kind, text, along, across, enters, leaves: spread(node.outputs), commutes: COMMUTES.has(node.op), items: [], lines: [] };
  }

  /** What a region takes from around it, besides its own arguments. */
  #takes(region: number): number[] {
    const { args, nodes, results } = this.graph.regions[region]!;
    const inner = nodes.map((at) => this.graph.nodes[at]!);
    const made = new Set([...args, ...inner.flatMap((node) => node.outputs)]);
    const used = [...inner.flatMap((node) => [...(node.inputs ?? []), ...(node.regions ?? []).flatMap((region) => this.#takes(region))]), ...results];
    return this.#shown([...new Set(used)]).filter((value) => !made.has(value));
  }

  #loop(node: Node): Box {
    const region = node.regions![0]!;
    const { args, results } = this.graph.regions[region]!;
    const taken = this.#takes(region);
    const variables = this.#ordered(this.#shown(args));
    const enters = [...variables, ...taken].map((value) => ({ key: key(value), value }));
    const next = variables.map((arg) => results[args.indexOf(arg) + 1]!);
    const leaves = [results[0]!, ...next].map((value) => ({ key: key(value), value }));
    const inside = flat(this.#items(region), enters, leaves, this.#first("loop"));
    const box = this.#framed("loop", "loop", inside, this.direction === "down" ? BACK : 0);
    const again = box.leaves.shift()!;
    // Outside, a line that enters is the one that the variable starts with, and one that leaves is what it ends with.
    box.enters.slice(0, variables.length).forEach((port, at) => {
      const start = node.inputs![args.indexOf(variables[at]!)]!;
      Object.assign(port, { key: key(start), value: start });
    });
    box.leaves.forEach((port, at) => {
      const end = node.outputs[args.indexOf(variables[at]!)]!;
      Object.assign(port, { key: key(end), value: end });
    });
    // From where a round ends, the way back to the title runs along the edge.
    const { end } = this.#title("loop");
    const beside = this.direction === "right" ? end.across : BACK;
    const behind = box.along + EDGE;
    const back = [{ along: box.along, across: again.across }, { along: behind, across: again.across }, { along: behind, across: beside }, { along: end.along, across: beside }];
    stretch(box, behind + EDGE, again);
    return { ...box, back };
  }

  /** Where the title of a box lies: the point where a line from the start of the box reaches it, and the one behind it. */
  #title(text: string): { start: Point; end: Point } {
    const { x, y, width, height } = plate(text);
    const [middle, centre] = [y + height / 2, x + width / 2];
    return this.direction === "right"
      ? { start: { along: x, across: middle }, end: { along: x + width, across: middle } }
      : { start: { along: y, across: centre }, end: { along: y + height, across: centre } };
  }

  #choice(node: Node): Box {
    const [decides] = node.inputs!;
    const isBoolean = this.graph.values[decides!]!.type === "bool";
    // The way that is gone when the condition holds comes first, as it does in the source.
    const ways = isBoolean ? [...node.regions!].reverse() : node.regions!;
    const order = this.#ordered(this.#shown(node.outputs));
    const boxes = ways.map((region) => {
      const text = isBoolean ? String(region === node.regions![1]) : String(node.regions!.indexOf(region));
      return this.#way(region, text, order.map((value) => node.outputs.indexOf(value)));
    });
    const longest = Math.max(...boxes.map((box) => box.along));
    boxes.forEach((box) => stretch(box, longest));
    const taken = this.#ordered([...new Set(boxes.flatMap((box) => box.enters.map((port) => port.value)))]);
    const leaves = order.map((value) => ({ key: out(node.outputs.indexOf(value)), value }));
    const inside = flat(boxes, taken.map((value) => ({ key: key(value), value })), leaves, this.#first("if"), true);
    const box = this.#framed("choice", "if", inside);
    box.leaves.forEach((port) => (port.key = key(port.value)));
    const { start } = this.#title("if");
    box.lines.push({ value: decides!, points: [{ along: 0, across: start.across }, start] });
    box.enters.unshift({ key: key(decides!), value: decides!, across: start.across });
    return box;
  }

  /** One way through a choice. `order` says which of its results comes where. */
  #way(region: number, text: string, order: number[]): Box {
    const { results } = this.graph.regions[region]!;
    const taken = this.#ordered(this.#takes(region)).map((value) => ({ key: key(value), value }));
    const given = order.filter((at) => !this.#hidden.has(results[at]!));
    const leaves = given.map((at) => ({ key: key(results[at]!), value: results[at]! }));
    const inside = flat(this.#items(region), taken, leaves, this.#first(text));
    const box = this.#framed("way", text, inside);
    box.leaves.forEach((port, at) => (port.key = out(given[at]!)));
    const { end } = this.#title(text);
    if (this.direction === "right") stretch(box, end.along + 8);
    else box.across = Math.max(box.across, end.across + this.#first(text) / 2);
    return box;
  }

  /** How far from the edge the first line may enter. Downwards, the title stands beside the lines. */
  #first(title: string): number {
    return this.direction === "down" ? title.length * TITLE.letter + TITLE.room : 0;
  }

  /** Puts a frame around what lies in a region. The title stands above it, and beside it there can be more room. */
  #framed(kind: Kind, text: string, inside: Flat<Box>, beside = 0): Box {
    const isRight = this.direction === "right";
    const head = text === "" ? EDGE : TITLE.height + 12;
    const [along, across] = isRight ? [0, head] : [text === "" ? 0 : TITLE.height, EDGE + beside];
    const moved = <T extends Point>(point: T): T => ({ ...point, along: point.along + along, across: point.across + across });
    const port = (port: Port): Port => ({ ...port, across: port.across + across });
    // Every line begins at the edge, also where the title takes the first part of the way.
    const lines = inside.lines.map(({ value, points }) => {
      const [begin] = points;
      return { value, points: begin!.along === 0 && along > 0 ? [{ along: 0, across: begin!.across + across }, ...points.map(moved)] : points.map(moved) };
    });
    return {
      kind,
      text,
      along: inside.along + along,
      across: inside.across + across + EDGE,
      enters: inside.enters.map(port),
      leaves: inside.leaves.map(port),
      items: inside.items.map(moved),
      lines,
    };
  }
}

/** Makes a box longer, and with it the lines that leave it. The one that ends at `inside` does not leave it. */
function stretch(box: Box, along: number, inside?: Port): void {
  const more = along - box.along;
  if (more <= 0) return;
  for (const line of box.lines) {
    const end = line.points.at(-1)!;
    if (end.along === box.along && end.across !== inside?.across) end.along = along;
  }
  box.along = along;
}
