import { expect, test } from "vitest";
import { message } from "../src/message.ts";
import { block, capital, day, digits, linked, list, part, ratio, rust, size, time, times, withCode } from "../src/words.ts";
import printed from "./printed.json" with { type: "json" };

test("a number has as many digits as somebody can use", () => {
  expect([0, 0.0123, 0.72, 4.011, 33.39, 104.4, 1507].map((n) => digits(n))).toEqual(["0", "0.012", "0.72", "4.0", "33", "104", "1,507"]);
  expect(digits(1.129, 3)).toBe("1.13");
});

test("a factor has no more digits than the figures behind it", () => {
  expect([0.744, 1, 1.349, 1.996, 4.04, 12.3].map(times)).toEqual(["0.74", "1.0", "1.3", "2.0", "4.0", "12"]);
});

test("a factor is what somebody gets who divides the two figures that they read", () => {
  // Before they are rounded, it would be 2.9.
  expect(times(ratio(time(24.4), time(8.55)))).toBe("2.8");
  expect(ratio(time(1200), time(600))).toBe(2);
  expect(ratio(size(2_300_000), size(460_000))).toBe(5);
  expect(ratio("1,020\u00a0ms", "10 ms")).toBe(102);
  expect(() => ratio("3.4 times", time(1))).toThrow("3.4 times is no time and no size");
});

test("a part of something is said in a word, or not at all", () => {
  expect([2.2, 4.23, 9.6].map(part)).toEqual(["half", "a quarter", "a tenth"]);
  expect(() => part(1.2)).toThrow("there is no word for a part that is 1.2 times smaller");
  expect(() => part(40)).toThrow("40 times smaller");
});

test("things in a sentence are joined as somebody would say them", () => {
  expect([["a"], ["a", "b"], ["a", "b", "c"]].map(list)).toEqual(["a", "a and b", "a, b and c"]);
});

test("a word of a list leads to its place the first time that it comes up, and has to be there", () => {
  expect(linked(["`if` and loops", "more loops"], [["loops", "loop"], ["`if`", "if"]])).toEqual([
    '<a href="#if"><code>if</code></a> and <a href="#loop">loops</a>',
    "more loops",
  ]);
  expect(() => linked(["`if` and loops"], [["structs", "struct"]])).toThrow("none of these says structs");
});

test("a point begins with a capital letter, but code stays as it is", () => {
  expect(["loops", '<a href="#int">integers</a> and more', "<code>std</code>", '<a href="#std"><code>std</code></a>'].map(capital)).toEqual([
    "Loops",
    '<a href="#int">Integers</a> and more',
    "<code>std</code>",
    '<a href="#std"><code>std</code></a>',
  ]);
});

test("times and sizes stand in the unit that suits them", () => {
  const joined = (texts: string[]) => texts.map((text) => text.replace(" ", "\u00a0"));
  expect([0.7745, 8.275, 999, 1132, 7525].map(time)).toEqual(joined(["0.77 ms", "8.3 ms", "999 ms", "1.13 s", "7.53 s"]));
  expect([4104, 320_300, 2_789_000, 35_250_000, 457_900_000].map(size)).toEqual(joined(["4.1 KB", "320 KB", "2.8 MB", "35.3 MB", "458 MB"]));
});

test("a day is the same wherever the page is made", () => {
  expect([day("2026-12-24T23:59:59Z"), day("2026-12-24T00:00:00Z")]).toEqual(["December 24, 2026", "December 24, 2026"]);
});

test("code in a text is marked, and nothing in it is taken for HTML", () => {
  expect(withCode("`a < b` & <c>")).toBe("<code>a &lt; b</code> &amp; &lt;c&gt;");
});

test("an apostrophe looks like one, but not in code", () => {
  expect(withCode("rustc's `'a'` and `x'y`")).toBe("rustc’s <code>'a'</code> and <code>x'y</code>");
});

const word = (text: string) => `<span class="word">${text}</span>`;

test("code within a line is broken only if it is long, and then between its words", () => {
  expect(withCode("with `-C incremental`")).toBe("with <code>-C incremental</code>");
  expect(withCode("`rustup toolchain install --profile minimal`")).toBe(
    `<code class="long">${["rustup", "toolchain", "install", "--profile", "minimal"].map(word).join(" ")}</code>`,
  );
});

test("a command goes on in the next line only between words that do not belong together", () => {
  expect(block("ori -C panic=abort a.rs\n./a", "commands")).toBe(
    `<pre class="commands"><code><span class="line">${word("ori")} ${word("-C panic=abort")} ${word("a.rs")}</span>\n` +
      `<span class="line">${word("./a")}</span></code></pre>`,
  );
});

test("an address that is longer than a line goes on behind a slash", () => {
  expect(block("curl https://ori-lang.com/install.sh", "commands")).toContain(word("https://ori-lang.com/<wbr>install.sh"));
});

test("a script to read is scrolled, like a program", () => {
  expect(block("if true; then\n    echo yes\nfi", "script")).toBe(
    '<pre class="script" style="--longest:13"><code><span class="line kept">if true; then</span>\n' +
      '<span class="line kept">    echo yes</span>\n<span class="line kept">fi</span></code></pre>',
  );
  expect(block('echo "a line that no phone shows as a whole"', "script")).toContain('<pre class="script" style="--longest:44" tabindex="0">');
});

test("a message is broken where it explains, and scrolled where it shows the source", () => {
  const source = "14 |     let origin = Point { x: 0, y: 0, z: 0 };";
  const html = block(`error: ori does not support this yet\n  --> a.rs:14:9\n   |\n${source}`, "message");
  expect(html).toContain('<span class="line"><span class="word"><span class="wrong">error</span><span class="said">:</span></span> <span class="word"><span class="said">ori</span></span>');
  // Options are not what goes wrong.
  expect(block("-C panic=abort --edition 2024", "options")).toBe(`<pre class="options"><code><span class="line">${word("-C panic=abort")} ${word("--edition")} ${word("2024")}</span></code></pre>`);
  expect(html).toContain('<span class="line kept"><span class="aside">14 |     </span>let origin');
  // What goes on in the next line begins below the first word of the note, and not below the sign before it.
  expect(block("   = note: so it is", "message")).toContain('<span class="line" style="--behind-sign:5ch">   <span class="word"><span class="aside">=</span></span> <span class="word"><span class="said">note</span>:</span> ');
  expect(html).toContain(`<pre class="message" style="--longest:${source.length}" tabindex="0">`);
  expect(block("error: something that is far too long for a phone to show", "message")).not.toContain("tabindex");
});

/** The codes for colors in what Ori and rustc 1.99.1 print with `--color always`, and what a part in that color is called here. */
const CODES = new Map([["0", ""], ["1", "said"], ["1;91", "wrong"], ["1;33", "warned"], ["1;92", "hint"], ["1;96", "hint"], ["92", "hint"], ["1;94", "aside"]]);

test.for(Object.entries(printed))("every letter of a message has the color that a terminal gives it: %s", ([, raw]) => {
  const theirs: { letter: string; is: string }[] = [];
  let is = "";
  for (const piece of raw.split(/(\u001b\[[\d;]+m)/)) {
    const [, code] = /^\u001b\[([\d;]+)m$/.exec(piece) ?? [];
    if (code === undefined) theirs.push(...[...piece].map((letter) => ({ letter, is })));
    else if (CODES.has(code)) is = CODES.get(code)!;
    else throw new Error(`nothing here has the color ${code}`);
  }
  const lines = message(theirs.map(({ letter }) => letter).join(""));
  const ours = lines.flatMap((pieces, nth) => [...(nth > 0 ? [{ letter: "\n", is: "" }] : []), ...pieces.flatMap(({ is, text }) => [...text].map((letter) => ({ letter, is: is as string })))]);
  // A space has no color.
  const seen = (all: typeof ours) => all.map(({ letter, is }) => ({ letter, is: letter.trim() ? is : "" }));
  expect(seen(ours)).toEqual(seen(theirs));
  expect(theirs.some(({ letter, is }) => letter === "^" && is !== "" && is !== "aside")).toBe(true);
});

test("a bar stays with the command before it, and what it leads to gets no sign of a new command", () => {
  const html = block("curl https://a.b/c.sh |\n  sh -s", "commands");
  expect(html).toContain(word("https://a.b/<wbr>c.sh |"));
  expect(html).toContain(`<span class="line goes">  ${word("sh")} ${word("-s")}</span>`);
});

test("what a command prints stands below it, and is not one", () => {
  expect(block("echo $?", "commands", undefined, "21")).toContain(`${word("$?")}</span>\n<span class="line says">21</span></code></pre>`);
});

test("a program is scrolled only where the narrowest phone does not show the whole of it", () => {
  const wide = "x".repeat(41);
  expect(block(wide, "rust")).toBe(`<pre class="rust" style="--longest:41"><code>${wide}</code></pre>`);
  expect(block(`${wide}x`, "rust")).toContain('tabindex="0"');
});

test("a program that a message speaks of has the numbers of its lines, which nobody copies with it and for which there has to be room", () => {
  const html = block("fn a() {\n}", "rust", [], undefined, 9);
  expect(html).toBe(
    '<pre class="rust" style="--longest:12"><code><span class="numbered" data-line="9"><span class="keyword">fn</span> a() {</span>\n' +
      '<span class="numbered" data-line="10">}</span></code></pre>',
  );
  expect(block("x".repeat(38), "rust", [], undefined, 1)).toContain('tabindex="0"');
});

test("Rust gets its keywords and variables marked, but not within texts and comments", () => {
  const source = "let a = \"let a\"; // let a\nfn b(a: &'static str) {}";
  expect(rust(source, ["a"])).toBe(
    '<span class="keyword">let</span> <span class="name variable-1">a</span> = "let a"; <span class="comment">// let a</span>\n' +
      '<span class="keyword">fn</span> b(<span class="name variable-1">a</span>: &amp;\'<span class="keyword">static</span> str) {}',
  );
});
