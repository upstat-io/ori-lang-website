/** The drawings of graphs: whatever the graph, somebody has to be able to follow each line from where it begins to where it ends. */

import { expect, test } from "vitest";
import { pictures } from "../src/data/data.ts";
import { type Box, Boxes, plate } from "../src/graph/boxes.ts";
import { draw, turns } from "../src/graph/draw.ts";
import type { Point } from "../src/graph/flat.ts";
import { Meaning } from "../src/graph/graph.ts";
import { tight } from "../src/graph/tight.ts";

const drawings = pictures.flatMap(({ name, graph }) => (["right", "down"] as const).map((direction) => ({ name, direction, graph })));
const within = (box: Box): Box[] => [box, ...box.items.flatMap(({ item }) => within(item))];
const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.01;

/** Points on a line as it is drawn, from each of its turns to the next. */
function* along(points: Point[]): Generator<Point> {
  const all = turns(points);
  for (const [at, to] of all.slice(1).entries()) {
    const from = all[at]!;
    for (let part = 0; part <= 1; part += 1 / 32) yield { along: from.along + (to.along - from.along) * part, across: from.across + (to.across - from.across) * part };
  }
}

test.for(drawings)("in $name, drawn $direction, no box covers another one", ({ graph, direction }) => {
  for (const box of within(new Boxes(graph, direction).whole())) {
    box.items.forEach((a, at) => {
      expect(Math.min(a.along, a.across)).toBeGreaterThanOrEqual(-0.01);
      expect(a.along + a.item.along).toBeLessThanOrEqual(box.along + 0.01);
      expect(a.across + a.item.across).toBeLessThanOrEqual(box.across + 0.01);
      for (const b of box.items.slice(at + 1)) {
        const apart = a.along + a.item.along <= b.along + 0.01 || b.along + b.item.along <= a.along + 0.01 || a.across + a.item.across <= b.across + 0.01 || b.across + b.item.across <= a.across + 0.01;
        expect(apart, `${a.item.text} and ${b.item.text}`).toBe(true);
      }
    });
  }
});

test.for(drawings)("in $name, drawn $direction, every line begins and ends where its value does", ({ graph, direction }) => {
  for (const box of within(new Boxes(graph, direction).whole())) {
    const begins = [...box.enters.map(({ across }) => ({ along: 0, across })), ...box.items.flatMap(({ item, along, across }) => item.leaves.map((port) => ({ along: along + item.along, across: across + port.across })))];
    const ends = [...box.leaves.map(({ across }) => ({ along: box.along, across })), ...box.items.flatMap(({ item, along, across }) => item.enters.map((port) => ({ along, across: across + port.across })))];
    if (box.kind === "choice") ends.push(direction === "right" ? { along: plate(box.text).x, across: box.enters[0]!.across } : { along: plate(box.text).y, across: box.enters[0]!.across });
    // Where a round of the loop ends, the way back begins.
    if (box.back) ends.push(box.back[0]!);
    const is = (places: Point[], point: Point) => places.some((place) => near(place.along, point.along) && near(place.across, point.across));
    for (const { value, points } of box.lines) {
      // What passes other boxes is drawn in pieces, one behind the other.
      const pieces = box.lines.filter((line) => line.value === value);
      const [first, last] = [points[0]!, points.at(-1)!];
      expect(is([...begins, ...pieces.map((line) => line.points.at(-1)!)], first), `${box.kind} ${box.text}, from ${JSON.stringify(first)}`).toBe(true);
      expect(is([...ends, ...pieces.map((line) => line.points[0]!)], last), `${box.kind} ${box.text}, to ${JSON.stringify(last)}`).toBe(true);
    }
  }
});

test.for(drawings)("in $name, drawn $direction, no line runs behind a box", ({ graph, direction }) => {
  for (const box of within(new Boxes(graph, direction).whole())) {
    for (const { value, points } of box.lines) {
      for (const point of along(points)) {
        const hidden = box.items.find(({ item, along, across }) => point.along > along + 0.1 && point.along < along + item.along - 0.1 && point.across > across && point.across < across + item.across);
        expect(hidden?.item.text, `the line of ${value} in ${box.kind} ${box.text}`).toBeUndefined();
      }
    }
  }
});

/** Where two lines keep their order from one layer to the next, both can be seen as a whole, with some ground between them. */
test.for(drawings)("in $name, drawn $direction, no line comes too close to the one beside it", ({ graph, direction }) => {
  const LEAST = 4.5;
  for (const box of within(new Boxes(graph, direction).whole())) {
    const bends = box.lines.flatMap(({ value, points }) => (points.length < 3 ? [] : [{ value, ends: [points.at(-3)!, points.at(-2)!], drawn: [...along(points.slice(-3, -1))] }]));
    for (const [nth, a] of bends.entries()) {
      for (const b of bends.slice(nth + 1)) {
        const [before, behind] = a.ends.map(({ across }, at) => across - b.ends[at]!.across) as [number, number];
        const areSideBySide = Math.abs(a.ends[0]!.along - b.ends[0]!.along) < 40 && before * behind > 0 && Math.min(Math.abs(before), Math.abs(behind)) > LEAST;
        if (a.value === b.value || !areSideBySide) continue;
        const closest = Math.min(...a.drawn.flatMap((one) => b.drawn.map((other) => Math.hypot(one.along - other.along, one.across - other.across))));
        expect(closest, `the lines of ${a.value} and ${b.value} in ${box.kind} ${box.text}`).toBeGreaterThan(LEAST);
      }
    }
  }
});

test.for(drawings)("in $name, drawn $direction, every variable of the source has its name and its colour once", ({ graph, direction }) => {
  const names = within(new Boxes(graph, direction).whole()).filter(({ kind }) => kind === "name").map(({ text }) => text);
  const { variables, hasOrder } = new Meaning(graph);
  expect(names.toSorted()).toEqual([...variables, ...(hasOrder ? ["state"] : [])].toSorted());
  expect(variables.length).toBeLessThanOrEqual(4);
});

test("the drawing says what it shows, whatever stands in that", () => {
  const { svg, width, height } = draw(pictures[0]!.graph, "right", 'a < b & "c"');
  expect(svg).toContain('role="img" aria-label="a &lt; b &amp; &quot;c&quot;"');
  expect(svg).toContain(`viewBox="0 0 ${Math.round(width * 10) / 10} ${Math.round(height * 10) / 10}"`);
});

test("places are as close together as the ties allow, and the heavier tie wins", () => {
  // Two that both want to be right behind the first one, and must keep apart.
  const places = tight(3, [
    { from: 0, to: 1, least: 5, weight: 1 },
    { from: 0, to: 2, least: 5, weight: 9 },
    { from: 2, to: 1, least: 10, weight: 0 },
  ]);
  expect([places[1]! - places[0]!, places[2]! - places[0]!]).toEqual([15, 5]);
});
