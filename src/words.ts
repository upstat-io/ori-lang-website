/** How figures and code are written on the pages. */

import { message, type Piece } from "./message.ts";

/** A number with as many digits as somebody can use. */
export function digits(value: number, many = 2): string {
  const places = value === 0 ? 0 : Math.max(0, many - 1 - Math.floor(Math.log10(Math.abs(value))));
  return value.toLocaleString("en", { minimumFractionDigits: places, maximumFractionDigits: places });
}

/** How many times as much something is. The figures behind it have two or three digits, so it has no more either. */
export const times = (factor: number): string => digits(factor);

const PARTS = ["half", "a third", "a quarter", "a fifth", "a sixth", "a seventh", "an eighth", "a ninth", "a tenth"];

/** Which part of something is left when it becomes so many times smaller, in words. */
export function part(factor: number): string {
  const found = PARTS[Math.round(factor) - 2];
  if (!found) throw new Error(`there is no word for a part that is ${factor} times smaller`);
  return found;
}

/** One, two or many things in a sentence. */
export const list = (words: readonly string[]): string =>
  words.length < 3 ? words.join(" and ") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;

/** A figure stays on one line with its unit. */
const together = (figure: string, unit: string): string => `${figure}\u00a0${unit}`;

/**
 * A time given in ms, in the unit that suits it. Nobody can choose how many digits it has, so no figure is met in two forms: the notes of
 * a version say it like this, too, and the file for download has all of its digits.
 */
export const time = (ms: number): string => (ms < 1000 ? together(digits(ms), "ms") : together(digits(ms / 1000, 3), "s"));

/** A size given in bytes, by the same rule. */
export const size = (bytes: number): string => (bytes < 1e6 ? together(digits(bytes / 1e3), "KB") : together(digits(bytes / 1e6, bytes < 1e7 ? 2 : 3), "MB"));

const UNITS = new Map([["ms", 1], ["s", 1e3], ["KB", 1e3], ["MB", 1e6]]);

/** What a time or a size says as it is shown, in ms or bytes. */
export function shownAs(figure: string): number {
  const [value = "", unit = ""] = figure.split(/\s/);
  const amount = Number(value.replaceAll(",", "")) * (UNITS.get(unit) ?? Number.NaN);
  if (Number.isNaN(amount)) throw new Error(`${figure} is no time and no size`);
  return amount;
}

/** How many times one figure is another, both as they are shown: whoever divides what they read gets the same. */
export const ratio = (one: string, other: string): number => shownAs(one) / shownAs(other);

export const count = (n: number): string => n.toLocaleString("en");

export const day = (at: string): string =>
  new Date(at).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/**
 * An option stays with what follows it, the bar at the end of a command with what stands before it, and everything else that a space
 * parts can go onto a line of its own. An address that is longer than a line goes on behind a slash.
 */
const words = (line: string): string =>
  line.replace(/(?:-[A-Z] )?\S+(?: \|$)?/g, (word) => `<span class="word">${escaped(word).replace(/(?<=\w\/)(?=\w)/g, "<wbr>")}</span>`);

/** Code within a line stays on one, unless it is so long that a phone has no room for it. */
export const code = (text: string): string =>
  text.length > 30 ? `<code class="long">${words(text)}</code>` : `<code>${escaped(text)}</code>`;

/** Text in which code stands between backquotes, as HTML. */
export const withCode = (text: string): string =>
  text
    .split(/`([^`]+)`/)
    .map((part, at) => (at % 2 === 1 ? code(part) : escaped(part).replace(/(?<=\w)'(?=\w)/g, "’")))
    .join("");

/** HTML in which every `[words](https://…)` has become a link. */
export const withLinks = (html: string): string => html.replace(/\[([^\]]+)\]\((https:\/\/[^)\s"]+)\)/g, '<a href="$2">$1</a>');

/** HTML that begins with a capital letter, unless code comes first, in which that would be another word. */
export const capital = (html: string): string => html.replace(/^(?:<a [^>]*>)?[a-z]/, (first) => first.slice(0, -1) + first.at(-1)!.toUpperCase());

/** Texts with code in them as HTML, in which each of these words leads to its place on the page, the first time that it comes up. */
export function linked(texts: readonly string[], places: Iterable<readonly [words: string, id: string]>): string[] {
  const html = texts.map(withCode);
  for (const [words, id] of places) {
    const shown = withCode(words);
    const at = html.findIndex((text) => text.includes(shown));
    if (at < 0) throw new Error(`none of these says ${words}: ${texts.join("; ")}`);
    html[at] = html[at]!.replace(shown, () => `<a href="#${id}">${shown}</a>`);
  }
  return html;
}

/** In what a compiler says, lines that show the source have a place for its number, and what stands below each other belongs together. */
const showsSource = (line: string): boolean => /^\s*(?:\d+\s*)?(?:\||-->)|^\.\.\.$/.test(line);

/** What a compiler says, with the colors that a terminal gives it. */
const colored = (pieces: readonly Piece[]): string =>
  pieces.map(({ is, text }) => (is ? `<span class="${is}">${escaped(text)}</span>` : escaped(text))).join("");

/**
 * Such a line where it goes on in the next one: a word stays whole, and what goes on begins below the first word of what is said, so
 * behind the sign before a note.
 */
function explained(pieces: readonly Piece[]): string {
  const line = pieces.map(({ text }) => text).join("");
  const parts = pieces.flatMap(({ is, text }) => [...text].map(() => is));
  const html = line.replace(/\S+/g, (word, at: number) => {
    const own: Piece[] = [];
    for (const [nth, letter] of [...word].entries()) {
      const is = parts[at + nth]!;
      if (own.at(-1)?.is === is) own.at(-1)!.text += letter;
      else own.push({ is, text: letter });
    }
    return `<span class="word">${colored(own)}</span>`;
  });
  const behind = /^\s*=\s*/.exec(line)?.[0].length;
  return `<span class="line"${behind ? ` style="--behind-sign:${behind}ch"` : ""}>${html}</span>`;
}

/** What a block can hold: a program, a script to read, commands to type, the options of a command, or what a compiler says. */
export type Kind = "rust" | "script" | "commands" | "options" | "message";
/** How much of a line that stays whole the narrowest phone shows. */
const FITS = 41;
/** How much room the number of a line takes with the space behind it. */
const NUMBER = 4;

/**
 * Lines as they are. Commands and explanations go on in the next line where there is little room. All other lines are scrolled, and
 * somebody without a mouse has to get there too. `says` is what the last command prints. `from` is the number of the first line of a
 * program, for a message below it that names one of them.
 */
export function block(text: string, is: Kind, variables?: readonly string[], says?: string, from?: number): string {
  const lines = text.split("\n");
  const isKept = (line: string): boolean => is === "rust" || is === "script" || (is === "message" && showsSource(line));
  const beside = from === undefined ? 0 : NUMBER;
  const longest = Math.max(0, ...lines.filter(isKept).map((line) => line.length + beside));
  const size = longest > 0 ? ` style="--longest:${longest}"` : "";
  const reached = longest > FITS ? ' tabindex="0"' : "";
  const said = is === "message" ? message(text) : [];
  const line = (line: string, at: number): string => {
    if (is === "message") return isKept(line) ? `<span class="line kept">${colored(said[at]!)}</span>` : explained(said[at]!);
    if (isKept(line)) return `<span class="line kept">${escaped(line)}</span>`;
    // A command that the line above has begun gets no sign of its own.
    const goes = is === "commands" && lines[at - 1]?.endsWith("|") ? " goes" : "";
    return `<span class="line${goes}">${words(line)}</span>`;
  };
  const answer = says === undefined ? "" : `\n<span class="line says">${escaped(says)}</span>`;
  const numbered = (line: string, at: number): string => `<span class="numbered" data-line="${from! + at}">${rust(line, variables)}</span>`;
  const program = (): string => (from === undefined ? rust(text, variables) : lines.map(numbered).join("\n"));
  return `<pre class="${is}"${size}${reached}><code>${is === "rust" ? program() : lines.map(line).join("\n")}${answer}</code></pre>`;
}

const WORDS = /\/\/[^\n]*|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)'|\b[A-Za-z_][A-Za-z0-9_]*\b/g;
const KEYWORDS = new Set("as break const continue else enum extern fn for if impl in let loop match mod mut pub return self static struct trait unsafe use where while".split(" "));

/** Rust as HTML. A variable gets the colour that its line has in the drawing beside it. */
export function rust(source: string, variables: readonly string[] = []): string {
  let html = "";
  let done = 0;
  for (const found of source.matchAll(WORDS)) {
    const [word] = found;
    const variable = variables.indexOf(word) + 1;
    const kind = word.startsWith("//") ? "comment" : variable > 0 ? `name variable-${variable}` : KEYWORDS.has(word) ? "keyword" : "";
    html += escaped(source.slice(done, found.index)) + (kind ? `<span class="${kind}">${escaped(word)}</span>` : escaped(word));
    done = found.index + word.length;
  }
  return html + escaped(source.slice(done));
}
