/**
 * Lays out what lies side by side in one region: boxes in layers, each behind everything it needs, and a line for every
 * value from where it is made to where it is used.
 *
 * Positions are given along the flow and across it, so the same drawing can run to the right or downwards.
 */

import { type Tie, tight } from "./tight.ts";

/** Where a line enters or leaves a box. Lines connect what has the same key. */
export interface Port {
  key: string;
  /** The value that the line stands for. */
  value: number;
  across: number;
}

export interface Sized {
  along: number;
  across: number;
  enters: Port[];
  leaves: Port[];
  /** Whether the two lines that enter it may change places. */
  commutes?: boolean;
}

export interface Point {
  along: number;
  across: number;
}

/** A line through these points. Between two that are not at the same height it bends. */
export interface Line {
  value: number;
  points: Point[];
}

export interface Flat<Item> {
  along: number;
  across: number;
  items: { item: Item; along: number; across: number }[];
  enters: Port[];
  leaves: Port[];
  lines: Line[];
}

/** What has a place in a layer: a box, a line that only passes, or the end of a line at the edge. */
interface Element {
  item?: number;
  along: number;
  across: number;
  enters: Port[];
  leaves: Port[];
  commutes?: boolean | undefined;
  /** Its upper edge. */
  at: number;
}

interface Link {
  from: Element;
  leaves: Port;
  to: Element;
  enters: Port;
}

const BETWEEN = { boxes: 9, lines: 13, box_and_line: 10 };
const GAP = { least: 16, most: 56, slope: 0.5 };
/** How far apart two lines bend that go the same way, so that they stay two where they are steep. */
const APART = 5;

/** `first` is how far from the edge the first line may enter. Boxes whose order is `fixed` stay in it. */
export function flat<Item extends Sized>(items: Item[], enters: Omit<Port, "across">[], leaves: Omit<Port, "across">[], first = 0, fixed = false): Flat<Item> {
  const layers = layered(items, enters, leaves);
  const links = layers.slice(1).map((layer, at) => linked(layers[at]!, layer));
  if (!fixed) arrange(layers, links);
  place(layers, links, first);
  return drawn(items, layers, links);
}

const lane = (port: Omit<Port, "across">): Element => {
  const ports = [{ ...port, across: 0 }];
  return { along: 0, across: 0, enters: ports, leaves: ports, at: 0 };
};

/** Every box goes into the layer behind the last thing it needs. A constant stands right before whoever needs it. */
function layered(items: Sized[], enters: Omit<Port, "across">[], leaves: Omit<Port, "across">[]): Element[][] {
  const maker = new Map(items.flatMap((item, at) => item.leaves.map((port) => [port.key, at] as const)));
  const depth = items.map(() => 1);
  // The boxes come in an order in which they can run, so what one needs is behind it already.
  items.forEach((item, at) => {
    const needs = item.enters.flatMap((port) => (maker.has(port.key) ? [depth[maker.get(port.key)!]!] : []));
    depth[at] = 1 + Math.max(0, ...needs);
  });
  const last = Math.max(0, ...depth);
  const users = (key: string) => items.flatMap((item, at) => (item.enters.some((port) => port.key === key) ? [depth[at]!] : []));
  items.forEach((item, at) => {
    if (item.enters.length === 0) depth[at] = Math.min(last + 1, ...item.leaves.flatMap((port) => users(port.key))) - 1;
  });

  const layers: Element[][] = Array.from({ length: last + 2 }, () => []);
  layers[0] = enters.map(lane);
  layers[last + 1] = leaves.map(lane);
  items.forEach((item, at) => layers[depth[at]!]!.push({ ...item, item: at, at: 0 }));
  const made = [...enters.map((port) => ({ port, layer: 0 })), ...items.flatMap((item, at) => item.leaves.map((port) => ({ port, layer: depth[at]! })))];
  for (const { port, layer } of made) {
    const end = leaves.some(({ key }) => key === port.key) ? last + 1 : Math.max(layer, ...users(port.key));
    for (let passes = layer + 1; passes < end; passes++) layers[passes]!.push(lane(port));
  }
  return layers;
}

const linked = (before: Element[], behind: Element[]): Link[] =>
  before.flatMap((from) =>
    from.leaves.flatMap((leaves) => behind.flatMap((to) => to.enters.filter((enters) => enters.key === leaves.key).map((enters) => ({ from, leaves, to, enters })))),
  );

/**
 * Finds an order within the layers that lets few lines cross, and brings close together what belongs together. It begins in
 * three ways, since from each of them the search can end where no single exchange is better any more.
 */
function arrange(layers: Element[][], links: Link[][]): void {
  const start = layers.map((layer) => [...layer]);
  const begin = (order: Element[][]) => order.forEach((layer, at) => layers[at]!.splice(0, layer.length, ...layer));
  const found = [start, sorted(start, links, true), sorted(start, links, false)].map((order) => {
    begin(order);
    exchange(layers, links);
    return { order: layers.map((layer) => [...layer]), tangle: tangle(layers, links) };
  });
  begin(found.reduce((best, one) => (one.tangle < best.tangle - 1e-9 ? one : best)).order);
}

/** Puts each layer in the order of what its lines lead to in the one before it, or in the one behind it. */
function sorted(layers: Element[][], links: Link[][], forwards: boolean): Element[][] {
  const order = layers.map((layer) => [...layer]);
  const inner = order.slice(1, -1);
  for (const layer of forwards ? inner : inner.reverse()) {
    const place = new Map(order.flatMap((layer) => layer.map((element, at) => [element, at / layer.length] as const)));
    const middle = (element: Element): number => {
      const ends = links.flat().flatMap(({ from, to }) => (forwards ? (to === element ? [from] : []) : from === element ? [to] : []));
      return ends.length === 0 ? place.get(element)! : ends.reduce((sum, end) => sum + place.get(end)!, 0) / ends.length;
    };
    const middles = new Map(layer.map((element) => [element, middle(element)]));
    layer.sort((a, b) => middles.get(a)! - middles.get(b)!);
  }
  return order;
}

/** Exchanges two of a layer, or the two lines that enter a box, for as long as that makes it better. */
function exchange(layers: Element[][], links: Link[][]): void {
  const swaps = layers.slice(1, -1).flatMap((layer) => [
    ...pairs(layer.length).map(([a, b]) => () => ([layer[a], layer[b]] = [layer[b]!, layer[a]!])),
    ...layer.filter((element) => element.commutes).map(({ enters }) => () => ([enters[0]!.across, enters[1]!.across] = [enters[1]!.across, enters[0]!.across])),
  ]);
  let least = tangle(layers, links);
  for (let before = Infinity; least < before; ) {
    before = least;
    for (const swap of swaps) {
      swap();
      const now = tangle(layers, links);
      if (now < least - 1e-9) least = now;
      else swap();
    }
  }
}

const pairs = (count: number): [number, number][] =>
  Array.from({ length: count }, (_, a) => a).flatMap((a) => Array.from({ length: count - a - 1 }, (_, b) => [a, a + b + 1] as [number, number]));

/** Crossings count most. Among orders with as many of them, the one with the shorter ways is better. */
function tangle(layers: Element[][], links: Link[][]): number {
  const place = new Map(layers.flatMap((layer) => layer.map((element, at) => [element, (at + 0.5) / layer.length] as const)));
  const position = (element: Element, port: Port) => place.get(element)! + (port.across - element.across / 2) * 1e-4;
  return links.reduce((sum, between) => {
    const ways = between.map((link) => [position(link.from, link.leaves), position(link.to, link.enters)] as const);
    const crossings = pairs(ways.length).filter(([a, b]) => (ways[a]![0] - ways[b]![0]) * (ways[a]![1] - ways[b]![1]) < 0).length;
    return sum + crossings + ways.reduce((length, [from, to]) => length + Math.abs(from - to), 0) * 0.01;
  }, 0);
}

const distance = (a: Element, b: Element): number =>
  a.item !== undefined && b.item !== undefined ? BETWEEN.boxes : a.item !== undefined || b.item !== undefined ? BETWEEN.box_and_line : BETWEEN.lines;

/** What a drawing pays for: a bend in a line, by what it connects, room between neighbours, and its whole height. */
const COST = { passes: 8, enters: 3, joins: 2, room: 0.05, height: 1 };

/** Moves everything to where its lines run as straight as possible, without changing the order. */
function place(layers: Element[][], links: Link[][], first: number): void {
  const elements = layers.flat();
  const number = new Map(elements.map((element, at) => [element, at]));
  const [top, bottom] = [elements.length, elements.length + 1];
  const ties: Tie[] = [{ from: top, to: bottom, least: 0, weight: COST.height }];
  layers.forEach((layer, depth) => {
    layer.forEach((element, at) => {
      const [here, above, below] = [number.get(element)!, layer[at - 1], layer[at + 1]];
      if (above) ties.push({ from: number.get(above)!, to: here, least: above.across + distance(above, element), weight: COST.room });
      else ties.push({ from: top, to: here, least: depth === 0 ? first : 0, weight: 0 });
      if (!below) ties.push({ from: here, to: bottom, least: element.across, weight: 0 });
    });
  });
  // A link ties both of its ends to a place of its own before them, which is as near to them as it can be.
  links.flat().forEach(({ from, leaves, to, enters }, at) => {
    const own = bottom + 1 + at;
    const before = Math.max(leaves.across, enters.across);
    ties.push({ from: own, to: number.get(from)!, least: before - leaves.across, weight: weight(from, to) });
    ties.push({ from: own, to: number.get(to)!, least: before - enters.across, weight: weight(from, to) });
  });
  const places = tight(bottom + 1 + links.flat().length, ties);
  elements.forEach((element, at) => (element.at = places[at]! - places[top]!));
}

/** A line that only passes should not bend. */
const weight = (from: Element, to: Element): number =>
  from.item === undefined && to.item === undefined ? COST.passes : from.item === undefined || to.item === undefined ? COST.enters : COST.joins;

/** Where a link leaves and where it arrives, across the flow. */
const ends = ({ from, leaves, to, enters }: Link): [number, number] => [from.at + leaves.across, to.at + enters.across];

/**
 * How far each link that bends runs straight before it does, and behind that. Of lines that go the same way, the one that is ahead turns
 * first, so none of them comes close to the one beside it.
 */
function turns(between: Link[]): Map<Link, { before: number; behind: number }> {
  const going = (sign: 1 | -1) =>
    between
      .map((link) => ({ link, start: sign * ends(link)[0], end: sign * ends(link)[1] }))
      .filter(({ start, end }) => end - start > 0.05)
      .sort((a, b) => b.start - a.start || b.end - a.end)
      .map(({ link }, at, all) => [link, { before: at * APART, behind: (all.length - 1 - at) * APART }] as const);
  return new Map([...going(1), ...going(-1)]);
}

/** Gives every layer its place along the flow, and every link its line. */
function drawn<Item extends Sized>(items: Item[], layers: Element[][], links: Link[][]): Flat<Item> {
  const bends = links.map(turns);
  /** Where every layer begins, and where it is over. */
  const first: number[] = [];
  const last: number[] = [];
  layers.forEach((layer, at) => {
    const furthest = Math.max(0, ...(links[at - 1] ?? []).map(ends).map(([start, end]) => Math.abs(start - end)));
    const beside = Math.max(0, ...[...(bends[at - 1]?.values() ?? [])].map(({ before, behind }) => before + behind));
    const gap = at === 0 ? 0 : Math.min(GAP.most, Math.max(GAP.least, furthest * GAP.slope)) + beside;
    first.push((last.at(-1) ?? 0) + gap);
    last.push(first[at]! + Math.max(0, ...layer.map((element) => element.along)));
  });
  // A box that is shorter than its layer stands in the middle of it, and a constant at the end, near its user.
  const begins = (element: Element, layer: number): number => {
    if (element.item === undefined) return first[layer]!;
    const room = last[layer]! - first[layer]! - element.along;
    return first[layer]! + (element.enters.length === 0 ? room : room / 2);
  };
  const lines = links.flatMap((between, at) =>
    between.map((link) => {
      const [here, there] = ends(link);
      const { before, behind } = bends[at]!.get(link) ?? { before: 0, behind: 0 };
      const points = [
        { along: begins(link.from, at) + link.from.along, across: here },
        { along: last[at]! + before, across: here },
        { along: first[at + 1]! - behind, across: there },
        { along: begins(link.to, at + 1), across: there },
      ];
      return { value: link.leaves.value, points };
    }),
  );
  const placed = layers.flatMap((layer, at) => layer.flatMap((element) => (element.item === undefined ? [] : [{ item: items[element.item]!, along: begins(element, at), across: element.at }])));
  const edge = (layer: Element[], side: "enters" | "leaves") => layer.map((element) => ({ ...element[side][0]!, across: element.at }));
  return {
    along: last.at(-1)!,
    across: Math.max(0, ...layers.flat().map((element) => element.at + element.across)),
    items: placed,
    enters: edge(layers[0]!, "leaves"),
    leaves: edge(layers.at(-1)!, "enters"),
    lines,
  };
}
