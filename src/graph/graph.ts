/** A function's graph as ori keeps it, and what a drawing has to know about it. Everything is counted from 0. */

export interface Graph {
  /** The function's own region comes first. */
  regions: Region[];
  nodes: Node[];
  values: Value[];
}

export interface Region {
  /** The values that come in, the nodes in an order in which they can run, and the values that go out. */
  args: number[];
  nodes: number[];
  results: number[];
}

export interface Node {
  op: string;
  /** A constant as it would stand in the source. */
  constant?: string;
  inputs?: number[];
  outputs: number[];
  /** The regions of a choice or a loop. */
  regions?: number[];
  /** The first byte of the source that it stands for, and the one behind the last. */
  source?: [number, number];
}

export interface Value {
  type: string;
  /** The variables that hold it, in the order in which they get it. */
  names?: string[];
}

/** What a value is to somebody who reads the drawing. */
export class Meaning {
  readonly graph: Graph;
  readonly #names: (string | undefined)[];
  readonly #variables: string[] = [];
  /** The values that say whether a loop goes round again. */
  readonly #again = new Set<number>();
  /** Whether anything in it has to happen in an order. Otherwise its state only passes through. */
  readonly hasOrder: boolean;

  constructor(graph: Graph) {
    this.graph = graph;
    this.#names = graph.values.map((value) => value.names?.[0]);
    for (const node of graph.nodes) if (node.op === "theta") this.#loop(node);
    for (const name of this.#names) if (name && !this.#variables.includes(name)) this.#variables.push(name);
    this.hasOrder = graph.nodes.some((node) => !node.regions && node.outputs.some((value) => this.isState(value)));
  }

  /** What leaves a round of a loop is what enters the next one, so it goes by the same name. */
  #loop(node: Node): void {
    const { args, results } = this.graph.regions[node.regions![0]!]!;
    args.forEach((arg, at) => {
      this.#names[results[at + 1]!] ??= this.#names[arg];
      this.#names[node.outputs[at]!] ??= this.#names[arg];
    });
    this.#decides(results[0]!);
  }

  #decides(value: number): void {
    this.#again.add(value);
    const choice = this.graph.nodes.find((node) => node.op === "gamma" && node.outputs.includes(value));
    choice?.regions!.forEach((region) => this.#decides(this.graph.regions[region]!.results[choice.outputs.indexOf(value)]!));
  }

  /** The variables of the function, in the order in which they first hold something. */
  get variables(): readonly string[] {
    return this.#variables;
  }

  name(value: number): string | undefined {
    return this.isState(value) ? "state" : this.#names[value];
  }

  isState(value: number): boolean {
    return this.graph.values[value]!.type === "state";
  }

  /** Where the line of a value has its place: what a loop goes by, then variables, what has no name, and the state. */
  rank(value: number): number {
    if (this.#again.has(value)) return -1;
    if (this.isState(value)) return 1e6;
    const name = this.#names[value];
    return name === undefined ? 1e3 + value : this.#variables.indexOf(name);
  }

  /** The class of its line: its variable, counted from 1, the state, or none of these. */
  line(value: number): string {
    if (this.isState(value)) return "state";
    const name = this.#names[value];
    return name === undefined ? "plain" : `variable-${this.#variables.indexOf(name) + 1}`;
  }
}
