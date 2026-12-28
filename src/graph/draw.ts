/** Draws a function's graph as SVG. The colours come from the style sheet, by the classes that stand here. */

import { type Box, Boxes, type Direction, plate } from "./boxes.ts";
import type { Line, Point } from "./flat.ts";
import type { Graph, Meaning } from "./graph.ts";

export interface Drawing {
  /** The size at which its texts are as large as those around it. */
  width: number;
  height: number;
  svg: string;
}

const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
const rounded = (n: number): string => String(Math.round(n * 10) / 10);

/** What stops the program has the corners of a stop sign. This is how much of each is cut off. */
const STOP_CUT = 7;

const sign = (width: number, height: number): string => {
  const [cut, right, bottom] = [STOP_CUT, rounded(width - STOP_CUT), rounded(height - STOP_CUT)];
  const [far, low] = [rounded(width), rounded(height)];
  return `<polygon points="${cut} 0 ${right} 0 ${far} ${cut} ${far} ${bottom} ${right} ${low} ${cut} ${low} 0 ${bottom} 0 ${cut}"/>`;
};

/** Which part of the way between two places a line goes straight on for, before it turns towards the other one and behind that. */
const STRAIGHT = 0.15;

/** Every point at which a line turns that leads through these places. */
export const turns = (points: Point[]): Point[] =>
  points.flatMap((to, at) => {
    const from = points[at - 1];
    if (!from || Math.abs(from.across - to.across) < 0.05) return [to];
    const straight = (to.along - from.along) * STRAIGHT;
    return [{ along: from.along + straight, across: from.across }, { along: to.along - straight, across: to.across }, to];
  });

export function draw(graph: Graph, direction: Direction, label: string): Drawing {
  const boxes = new Boxes(graph, direction);
  const whole = boxes.whole();
  const [width, height] = direction === "right" ? [whole.along, whole.across] : [whole.across, whole.along];
  const inside = new Pen(direction, boxes.meaning).inside(whole);
  const size = `viewBox="0 0 ${rounded(width)} ${rounded(height)}" width="${rounded(width)}" height="${rounded(height)}"`;
  return { width, height, svg: `<svg class="graph" ${size} role="img" aria-label="${escaped(label).replaceAll('"', "&quot;")}">${inside}</svg>` };
}

class Pen {
  readonly direction: Direction;
  readonly meaning: Meaning;

  constructor(direction: Direction, meaning: Meaning) {
    this.direction = direction;
    this.meaning = meaning;
  }

  #at({ along, across }: Point): string {
    return this.direction === "right" ? `${rounded(along)} ${rounded(across)}` : `${rounded(across)} ${rounded(along)}`;
  }

  /** What lies in a box: its lines, and over them the boxes in it. */
  inside(box: Box): string {
    const back = box.back ? `<path class="back" d="${this.#way(box.back)}"/>` : "";
    return back + this.#lines(box.lines) + box.items.map(({ item, along, across }) => this.#box(item, { along, across })).join("");
  }

  #box(box: Box, at: Point): string {
    const [width, height] = this.direction === "right" ? [box.along, box.across] : [box.across, box.along];
    const edge = box.kind === "operation" ? this.#edge(0, height, width) : "";
    const frame = box.kind === "stop" ? sign(width, height) : `<rect width="${rounded(width)}" height="${rounded(height)}"/>${edge}`;
    const isLeaf = !["loop", "choice", "way"].includes(box.kind);
    const text = isLeaf
      ? `<text x="${rounded(width / 2)}" y="${rounded(height / 2)}" dy=".35em">${escaped(box.text)}</text>`
      : this.#title(box);
    const kind = box.names === undefined ? box.kind : `${box.kind} ${this.meaning.line(box.names)}`;
    return `<g class="${kind}" transform="translate(${this.#at(at)})">${frame}${this.inside(box)}${text}</g>`;
  }

  /** What does something has an edge below it, as every word that a page points at. */
  #edge(x: number, bottom: number, width: number): string {
    return `<path class="edge" d="M${rounded(x)} ${rounded(bottom - 1)}h${rounded(width)}"/>`;
  }

  /** A loop and a choice have a plate, at which a line ends that says what happens. */
  #title({ kind, text }: Box): string {
    const { x, y, width, height } = plate(text);
    const label = `<text x="${rounded(x + width / 2)}" y="${rounded(y + height / 2)}" dy=".35em">${escaped(text)}</text>`;
    const board = `<rect x="${x}" y="${y}" width="${rounded(width)}" height="${height}"/>${this.#edge(x, y + height, width)}`;
    return `<g class="title">${kind === "way" ? "" : board}${label}</g>`;
  }

  /** One path for each value, so that a line that forks is one line. Each has a rim, which parts it from those it crosses. */
  #lines(lines: Line[]): string {
    const ways = new Map<number, string>();
    for (const line of lines) ways.set(line.value, (ways.get(line.value) ?? "") + this.#way(turns(line.points)));
    return [...ways].map(([value, way]) => `<path class="rim" d="${way}"/><path class="${this.meaning.line(value)}" d="${way}"/>`).join("");
  }

  #way(points: Point[]): string {
    return points.map((point, at) => `${at === 0 ? "M" : "L"}${this.#at(point)}`).join("");
  }
}
