/**
 * What a compiler says about a program, in the parts to which a terminal gives a color. The text alone tells which part is which: rustc and
 * Ori print it by the same rules, and the tests compare what is found here with the colors that Ori has printed.
 */

/**
 * What a part is: `wrong` is the mistake itself, `warned` what is only suspicious, `hint` a note or a help with the place that it is about
 * and the code that it adds, `aside` the frame and what is worth knowing at another place, and `said` the sentence that sums it up.
 */
export type Part = "wrong" | "warned" | "hint" | "aside" | "said" | "";
export interface Piece {
  is: Part;
  text: string;
}

const HEADS: [RegExp, Part][] = [
  [/^error(?:\[\w+\])?(?=:)/, "wrong"],
  [/^warning(?=:)/, "warned"],
  [/^(?:note|help)(?=:)/, "hint"],
];
/** The frame of a line: the number that it has in the source, and what parts that from the rest. */
const FRAME = /^(\s*\d*\s*(?:-->|:::|\||=)|\.\.\.)( ?)(.*)$/;

/** The signs below a piece of the source, and the line that draws in more than one line of it. */
const SIGNS = /\|?_*(?:\^+|-+)|\++/y;
/** What is said about a sign ends with the line, or before other signs. */
const LABEL = /.*?(?=\s{2,}(?:\^+|-+)(?:\s|$)|$)/y;
/** The sign that a longer piece of the source begins with, in the lines that it goes through. */
const ALONG = /[/|]/;

/** Each letter of a line has a color, and what stands side by side in the same one is a piece. */
const pieces = (text: string, parts: readonly Part[]): Piece[] => {
  const all: Piece[] = [];
  for (const [at, letter] of [...text].entries()) {
    const is = parts[at] ?? "";
    const last = all.at(-1);
    if (last && (last.is === is || letter === " ")) last.text += letter;
    else all.push({ is, text: letter });
  }
  return all;
};

/** The pieces of each line. */
export function message(text: string): Piece[][] {
  const lines = text.split("\n");
  const parts: Part[][] = lines.map((line) => Array<Part>(line.length).fill(""));
  const paint = (line: number, from: number, to: number, is: Part) => parts[line]?.fill(is, from, to);
  /** What the signs of a caret mean here, which the last heading has said. */
  let main: Part = "";
  /** The signs below the last line of the source, by where they begin. What they say can stand further down. */
  let hanging = new Map<number, Part>();

  for (const [nth, line] of lines.entries()) {
    const head = HEADS.map(([begins, is]) => ({ long: begins.exec(line)?.[0].length ?? 0, is })).find(({ long }) => long > 0);
    if (head) {
      main = head.is;
      paint(nth, 0, head.long, main);
      if (main !== "hint") paint(nth, head.long, line.length, "said");
      continue;
    }
    const [, frame, space = "", rest = ""] = FRAME.exec(line) ?? [];
    if (frame === undefined) {
      // The last sentence of all stands in no frame. What is indented goes on with the line above.
      if (/^[A-Z]/.test(line)) paint(nth, 0, line.length, "said");
      continue;
    }
    paint(nth, 0, frame.length, "aside");
    const from = frame.length + space.length;
    if (frame.endsWith("=")) paint(nth, from, from + (/^\w+(?=:)/.exec(rest)?.[0].length ?? 0), "said");
    if (!frame.endsWith("|")) continue;
    if (/\d/.test(frame)) {
      hanging = new Map();
      continue;
    }
    let last: Part = "";
    for (let at = from; at < line.length; at++) {
      if (line[at] === " ") continue;
      SIGNS.lastIndex = at;
      const [signs = ""] = SIGNS.exec(line) ?? [];
      if (!signs) {
        // Either a line that leads down from a sign, or what there is to say about one: that before it, or the one above it.
        const is = last || (hanging.get(at) ?? "");
        LABEL.lastIndex = at;
        const long = line[at] === "|" ? 1 : LABEL.exec(line)![0].length;
        paint(nth, at, at + long, is);
        at += long - 1;
        continue;
      }
      last = signs.endsWith("^") ? main : signs.endsWith("-") ? "aside" : "hint";
      paint(nth, at, at + signs.length, last);
      hanging.set(at, last);
      // What is added stands in the line above.
      if (signs.endsWith("+")) paint(nth - 1, at, at + signs.length, "hint");
      if (signs.startsWith("|_")) for (let up = nth - 1; ALONG.test(lines[up]?.[at] ?? ""); up--) {
        paint(up, at, at + 1, last);
        if (lines[up]![at] === "/") break;
      }
      at += signs.length - 1;
    }
  }
  return lines.map((line, nth) => pieces(line, parts[nth]!));
}
