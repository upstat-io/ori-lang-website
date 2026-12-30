/** What has to hold for every page, looked at in the site as it was built. */

import { gzipSync } from "node:zlib";
import axe from "axe-core";
import { HtmlValidate, type RuleConfig, StaticConfigLoader } from "html-validate";
import type { Page } from "playwright-core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { DESK, Site } from "../src/built.ts";
import { MODES, OURS, THEIRS } from "../src/data/builds.ts";
import { lacks } from "../src/cards.ts";
import { isYoung, newest, speed, versions } from "../src/data/data.ts";
import { ADDRESS, CARD } from "../src/places.ts";
import { digits, ratio, shownAs, size, time, times } from "../src/words.ts";
import { files, old, pages, text } from "./site.ts";

/** What a page says of itself, and what it needs. */
interface About {
  title: string;
  description: string;
  canonical: string;
  /** The picture that stands beside a link to it, and what somebody hears who does not see that. */
  card: { image: string; shows: string };
  /** The levels of its headings, from the first to the last. */
  headings: number[];
  links: string[];
  /** Where the name at its foot leads to. */
  behindIt: string;
  ids: string[];
  /** The addresses of everything that it has loaded. */
  loads: string[];
}

let site: Site;
const about = new Map<string, About>();

beforeAll(async () => {
  site = await Site.open(files);
  for (const address of pages) {
    const look = (): About => ({
      title: document.title,
      description: document.querySelector<HTMLMetaElement>("meta[name=description]")?.content ?? "",
      canonical: document.querySelector<HTMLLinkElement>("link[rel=canonical]")?.href ?? "",
      card: {
        image: document.querySelector<HTMLMetaElement>("meta[property='og:image']")?.content ?? "",
        shows: document.querySelector<HTMLMetaElement>("meta[property='og:image:alt']")?.content ?? "",
      },
      headings: [...document.querySelectorAll("h1, h2, h3, h4")].map(({ tagName }) => Number(tagName[1])),
      links: [...document.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? ""),
      behindIt: document.querySelector("footer p a")?.getAttribute("href") ?? "",
      ids: [...document.querySelectorAll("[id]")].map(({ id }) => id),
      loads: performance.getEntriesByType("resource").map(({ name }) => new URL(name).pathname),
    });
    about.set(address, await site.on(address, (page) => page.evaluate(look)));
  }
});
// Where no browser starts, there is no site either.
afterAll(() => site?.close());

const PHONE = { width: 390, height: 844 };

/** The only hosts that a link may lead to, apart from that of whoever is named at the foot. What the design rests on lies in
 * several places. */
const HOSTS = ["github.com", "rosettacode.org", "rustup.rs", "arxiv.org", "doi.org", "kristoff.it", "bazel.build", "v8.dev"];

/** Shows everything on a page that can be shown. */
const open = (page: Page): Promise<void> => page.evaluate(() => document.querySelectorAll("details").forEach((one) => one.setAttribute("open", "")));

/** What a page may weigh with everything that it needs, as it comes over the line. */
const HEAVIEST = 150_000;
/** And the picture beside a link to it. Some do not show one that is larger. */
const HEAVIEST_CARD = 300_000;

test("the pages are all there", () => {
  expect(pages).toEqual(["/", "/404.html", "/changelog/", "/examples/", "/how-it-works/", "/old-ori/", "/roadmap/", "/speed/", "/try/"]);
});

test.for(pages)("%s is valid HTML", async (address) => {
  const rules: RuleConfig = {
    // A bar gets its length from the figure that it shows.
    "no-inline-style": "off",
    // What a compiler says has spaces at the end of some lines.
    "no-trailing-whitespace": "off",
    // There is no element for either of these two.
    "prefer-native-element": ["error", { exclude: ["group", "img"] }],
  };
  const checker = new HtmlValidate(new StaticConfigLoader({ extends: ["html-validate:recommended"], rules }));
  const { results } = await checker.validateString(text(address));
  expect(results.flatMap(({ messages }) => messages.map(({ line, ruleId, message }) => `${line}: ${ruleId}: ${message}`))).toEqual([]);
});

test.for(pages)("%s says what it is, once and like no other", (address) => {
  const { title, description, canonical, headings } = about.get(address)!;
  expect(description).not.toBe("");
  if (address !== "/404.html") expect(canonical).toBe(ADDRESS + address);
  expect(headings.filter((level) => level === 1)).toEqual([1]);
  headings.forEach((level, at) => expect(level).toBeLessThanOrEqual((headings[at - 1] ?? 0) + 1));
  const all = [...about.values()];
  expect(all.filter((other) => other.title === title || other.description === description)).toHaveLength(1);
});

test.for(pages)("a link to %s comes with a picture wherever it is shared", (address) => {
  const { image, shows } = about.get(address)!.card;
  const { origin, pathname } = new URL(image);
  const { type, body } = files.get(pathname)!;
  expect([origin, type, body.readUInt32BE(16), body.readUInt32BE(20)]).toEqual([ADDRESS, "image/png", CARD.width, CARD.height]);
  expect(body.length).toBeLessThan(HEAVIEST_CARD);
  expect(shows).not.toBe("");
});

test("the picture beside a link says that this is experimental, and shows all that it draws", async () => {
  // What tells a time tells that as well, or else the build ends without a picture. Whoever hears it is told the same.
  expect(lacks("8.1 ms with Ori. Experimental project: no standard library yet", [])).toEqual([]);
  expect(lacks("8.1 ms with Ori, 34 ms with rustc", [])).toEqual(["that this is experimental"]);
  expect(lacks("The old Ori", ["<path>"])).toEqual(["room for <path>"]);
  for (const address of pages) {
    const { image, shows } = about.get(address)!.card;
    expect(/experimental project without a standard library/.test(shows), address).toBe(address !== "/old-ori/");
    expect(new URL(image).pathname.endsWith("/old-ori.png"), address).toBe(address === "/old-ori/");
  }
});

test("every version stands in the feed, with its notes, and every page names the feed", async () => {
  const feed = await site.on("/", (page) =>
    page.evaluate((xml) => {
      const read = new DOMParser().parseFromString(xml, "application/xml");
      const say = (one: Element, name: string) => one.querySelector(name)?.textContent ?? "";
      return {
        wrong: read.querySelector("parsererror")?.textContent ?? "",
        is: read.documentElement.namespaceURI,
        entries: [...read.querySelectorAll("entry")].map((one) => ({ title: say(one, "title"), id: say(one, "id"), to: one.querySelector("link")!.getAttribute("href")!, at: say(one, "updated"), says: new DOMParser().parseFromString(say(one, "content"), "text/html").body.textContent })),
      };
    }, text("/changelog.xml")),
  );
  expect([feed.wrong, feed.is]).toEqual(["", "http://www.w3.org/2005/Atom"]);
  expect(feed.entries.map(({ title }) => title)).toEqual(versions.map(({ id }) => `Ori ${id}`));
  for (const { id, to, at, says } of feed.entries) {
    expect([id, new URL(to).pathname, Number.isNaN(Date.parse(at)), says.includes("What works.")]).toEqual([to, "/changelog/", false, true]);
    expect(about.get("/changelog/")!.ids).toContain(new URL(to).hash.slice(1));
  }
  for (const address of pages) expect(text(address), address).toMatch(/<link rel="alternate" href="\/changelog\.xml" type="application\/atom\+xml"/);
});

/** Everything measured that the notes of the newest version tell stands among the figures as well. */
test("the notes and the page on speed give the same figures", async () => {
  const measured = newest.notes.slice(newest.notes.indexOf("**What was measured**"));
  const figures = measured.match(/\d[\d.,]* (?:ms|s|KB|MB|times)\b/g) ?? [];
  expect(figures.length).toBeGreaterThan(10);
  const shown = await site.on("/speed/", async (page) => {
    await open(page);
    return page.evaluate(() => document.body.innerText.replaceAll("\u00a0", " "));
  });
  const words = new Set(shown.match(/\d[\d.,]* (?:ms|s|KB|MB|times)\b/g));
  // The table of all figures has a digit more than the notes.
  for (const [, figure, unit] of [...words].join("; ").matchAll(/(\d[\d.]*) (ms|KB)\b/g)) words.add(`${digits(Number(figure))} ${unit}`);
  expect(figures.filter((figure) => !words.has(figure))).toEqual([]);
});

/** What stands in one piece of a page: a row, the bars of a drawing, or a paragraph. */
const PIECES = "tr, ul:has(.bar), p, dd, li:not(:has(.bar)), h1, h2, h3, h4";

/** The pieces of a page that say how many times as much something is, as somebody reads them. */
const saying = (address: string): Promise<string[]> =>
  site.on(address, (page) =>
    page.evaluate((pieces) => {
      const found = new Map<Element, string>();
      const walker = document.createTreeWalker(document.querySelector("main")!, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const piece = walker.currentNode.parentElement!.closest(pieces);
        if (piece) found.set(piece, `${found.get(piece) ?? ""} ${walker.currentNode.textContent}`);
      }
      return [...found.values()].map((says) => says.replace(/\s+/g, " ").trim()).filter((says) => /\d times\b/.test(says));
    }, PIECES),
  );

/** What comes from no two figures that are shown: goals, what a table means by it, a repetition, and what was measured apart from the rest. */
const NO_RESULT = [
  /\b(?:10|400) times as fast as\b|As close to 400 times|\b10 times as fast is only the first goal\. Beyond that, we aim for 400 times\b/g,
  /“[\d.]+ times” beside a figure means [\d.]+ times the other/g,
  /The factors [\d.]+ and [\d.]+ at the top of this page/g,
  /The plain build takes [^(]*\(measured separately,/g,
  /takes about [\d.]+ times as long as the downloaded one/g,
];

interface Stated {
  factor: string;
  /** The figure that the factor speaks of, and those around it that it can be compared with. */
  of: string;
  around: string[];
  says: string;
}

/** Every factor of a piece with the figure that stands right before it, or else the next one, and all others there. */
function stated(says: string): Stated[] {
  const left = NO_RESULT.reduce((text, words) => text.replace(words, (found) => " ".repeat(found.length)), says);
  const figures = [...left.matchAll(/(?<![\d.,-])\d[\d.,]* (?:m?s|[KM]B)\b/g)];
  return [...left.matchAll(/(\d[\d.]*) times\b/g)].map(({ 1: factor, index }) => {
    const of = figures.findLast((figure) => figure.index < index) ?? figures.at(-1);
    return { factor: factor!, of: of?.[0] ?? "", around: figures.filter((figure) => figure !== of).map(([figure]) => figure), says };
  });
}

const gives = (larger: string, smaller: string, factor: string): boolean => shownAs(larger) > shownAs(smaller) && times(ratio(larger, smaller)) === factor;

test("whoever divides the two figures beside a factor gets that factor, and it is always the larger one that is so many times the other", async () => {
  const all = new Map<string, Stated[]>();
  for (const address of pages) all.set(address, (await saying(address)).flatMap(stated));
  const lone = [...all].flatMap(([address, found]) => found.filter(({ factor, of, around }) => !around.some((other) => gives(of, other, factor))).map((one) => ({ address, ...one })));
  // What rustc would take without a step is compared with what Ori takes, and that stands above it or in the drawing of the same builds.
  expect(lone.filter(({ says }) => !/[Ww]ithout (?:that step|it), rustc would/.test(says)).map(({ address, says }) => `${address}: ${says}`)).toEqual([]);
  expect(lone.map(({ address }) => address)).toEqual(["/", "/changelog/", "/changelog/", "/speed/", "/speed/"]);
  const { small, large } = JSON.parse(files.get("/speed.json")!.body.toString()) as typeof speed;
  const ours = [small, large].map(({ figures }) => time(figures["compile.clean.clock"]!.middle[OURS]).replace(/\s/, " "));
  for (const address of ["/", "/changelog/", "/speed/"]) {
    const read = text(address).replace(/&nbsp;|\s+/g, " ");
    lone.filter((one) => one.address === address).forEach(({ of, factor }, at) => {
      expect(read, address).toContain(ours[at]!);
      if (address !== "/changelog/") expect(gives(of, ours[at]!, factor), `${of} against ${ours[at]!}`).toBe(true);
    });
  }
  // The changelog names the step instead, so there it has to be taken from the whole first.
  const step = lone.filter(({ address }) => address === "/changelog/");
  const theirs = [small, large].map(({ figures }) => shownAs(time(figures["compile.clean.clock"]!.middle[THEIRS])));
  const borrows = step.flatMap(({ of, around }) => [...around, of]).slice(0, 2);
  expect(step.map(({ factor }) => factor)).toEqual(borrows.map((took, at) => times((theirs[at]! - shownAs(took)) / shownAs(ours[at]!))));
  // The others say nothing if there are none.
  expect(all.get("/speed/")!.length).toBeGreaterThan(25);
  for (const address of ["/", "/roadmap/", "/changelog/"]) expect(all.get(address)!.length, address).toBeGreaterThan(3);
});

test("a factor that does not fit its figures is noticed, and one that says it the other way round", () => {
  const fits = (says: string): boolean => stated(says).every(({ of, around, factor }) => around.some((other) => gives(of, other, factor)));
  expect(fits("Ori 658 ms rustc 867 ms 1.3 times as long")).toBe(true);
  expect(fits("Ori, 658 ms. In release mode, it takes 2.9 times as long as with rustc, 214 ms")).toBe(false);
  expect(fits("Large 611 ms 214 ms 0.35 times")).toBe(false);
  expect(fits("The programs take 2.9 times as long to run")).toBe(false);
});

test("the table and the drawings show the figures of the file for download, for Ori in the same mode as for rustc", async () => {
  const { small, large, metrics } = JSON.parse(files.get("/speed.json")!.body.toString()) as typeof speed;
  const read = (address: string, of: string) => site.on(address, (page) => page.locator(of).evaluateAll((all) => all.map((one) => one.textContent.replace(/\s+/g, " ").trim())));
  const table = metrics.flatMap(({ id, unit }) => {
    const says = (value: number) => (unit === "bytes" ? size(value) : time(value)).replace(/\s/g, " ");
    return (id === "compile.start.clock" ? [small] : [small, large]).flatMap(({ figures }) => MODES.flatMap((mode) => [mode.ours, mode.theirs]).map((build) => says(figures[id]!.middle[build])));
  });
  expect(table.length).toBeGreaterThan(50);
  expect((await read("/speed/", "table.all td")).filter(Boolean).map((says) => says.replace(/ [\d.]+ times$/, ""))).toEqual(table);
  expect(await read("/speed/", "table.all thead th")).toEqual(["Debug mode", "Release mode (Ori doesn’t optimize yet)", "Ori", "rustc", "Ori", "rustc"]);
  // A build for a release has no factor, neither there nor in a drawing, since rustc does more in it. A program that runs or lies on the disk has one.
  const rows = await site.on("/speed/", (page) => page.locator("table.all tbody").evaluateAll((all) => all.map((one) => ({ title: one.querySelector("th")!.textContent.trim(), times: [...one.querySelectorAll("tr:has(td)")].map((row) => [...row.querySelectorAll("td")].map((cell) => /times$/.test(cell.textContent.trim()))) }))));
  expect(rows).toHaveLength(metrics.length);
  for (const { title, times } of rows) {
    const isFair = !/^(?:Clean build|Build after|Starting)/.test(title);
    for (const [ours, theirs, released, compared] of times) expect([ours !== theirs, released !== compared], title).toEqual([true, isFair]);
  }
  for (const address of ["/", "/speed/"]) {
    const charts = await site.on(address, (page) => page.locator("main .bars").evaluateAll((all) => all.map((one) => ({ title: one.querySelector("h2, h3")!.textContent.trim(), modes: [...one.querySelectorAll("li")].map((bar) => /^(Ori|rustc), (debug|release) mode/.exec(bar.textContent.trim())?.[0]) }))));
    expect(charts.length, address).toBeGreaterThan(2);
    for (const { title, modes } of charts) expect(modes, title).toEqual(["Ori, debug mode", "rustc, debug mode", ...(title === "Running the program" ? ["Ori, release mode", "rustc, release mode"] : [])]);
  }
  // Where it is the program that is measured, Ori's options for a release have a bar of their own beside rustc's.
  const { middle } = large.figures["run.clock"]!;
  const [bars = ""] = (await read("/speed/", "#large ul:has(.bar)")).filter((says) => says.includes("Ori, release mode"));
  expect(bars.match(/(?:Ori|rustc), \w+ mode [\d.]+ ms/g)).toEqual(
    ([["Ori, debug mode", OURS], ["rustc, debug mode", THEIRS], ["Ori, release mode", "ori-release"], ["rustc, release mode", "rustc-release"]] as const).map(([name, build]) => `${name} ${time(middle[build]).replace(/\s/g, " ")}`),
  );
});

test("a figure has one form, on every page and in the notes of a version", async () => {
  const figures = [speed.small, speed.large].flatMap(({ figures }) => speed.metrics.flatMap(({ id, unit }) => Object.values(figures[id]!.middle).map((value) => ({ value, unit }))));
  const other = new Set(
    figures.flatMap(({ value, unit }) => {
      const [each, name] = unit === "bytes" ? (value < 1e6 ? [1e3, "KB"] : [1e6, "MB"]) : value < 1e3 ? [1, "ms"] : [1e3, "s"];
      const right = (unit === "bytes" ? size(value) : time(value)).replace(/\s/g, " ");
      return [2, 3, 4].map((many) => `${digits(value / (each as number), many)} ${name}`).filter((form) => form !== right);
    }),
  );
  const right = new Set(figures.map(({ value, unit }) => (unit === "bytes" ? size(value) : time(value)).replace(/\s/g, " ")));
  const wrong = [...other].filter((form) => !right.has(form));
  expect(wrong).toContain("8.05 ms");
  for (const address of pages) {
    const says = ` ${text(address).replace(/<[^>]*>/g, " ").replace(/&nbsp;|\s+/g, " ")} `;
    expect(wrong.filter((form) => new RegExp(`(?<![\\d.,])${form.replaceAll(".", "\\.")}(?!\\w)`).test(says)), address).toEqual([]);
  }
});

test("nobody takes the rustc that was measured for one that was built without optimization", () => {
  const wrong = pages.filter((address) => /(?:builds? (?:of|from)|(?:debug|release) builds? with) (?:a )?rustc\b(?!’)|rustc, (?:debug|release) build/.test(text(address).replace(/\s+/g, " ")));
  expect(wrong).toEqual([]);
});

test("every link leads somewhere", () => {
  const hosts = [...HOSTS, new URL(about.get("/")!.behindIt).hostname];
  const isBroken = (link: string, address: string) => {
    const { origin, hostname, protocol, pathname, hash } = new URL(link, ADDRESS + address);
    if (origin !== ADDRESS) return protocol !== "https:" || !hosts.includes(hostname);
    return !files.has(pathname) || (hash !== "" && !about.get(pathname)?.ids.includes(hash.slice(1)));
  };
  const broken = [...about].flatMap(([address, { links }]) => links.filter((link) => isBroken(link, address)).map((link) => `${address}: ${link}`));
  expect(broken).toEqual([]);
});

/** Words that say nothing about where a link leads. */
const SMALL_WORDS = new Set(["a", "and", "the", "to", "with", "without"]);

test("every link of the two lists on the first page leads to a place that names what the link names", async () => {
  const links = await site.on("/", (page) => page.locator(".works .plain a").evaluateAll((all) => all.map((a) => ({ to: a.getAttribute("href")!, words: a.textContent }))));
  expect(links.length).toBeGreaterThan(15);
  const places = await site.on("/examples/", (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("[id]")].map((one) => [one.id, { is: one.tagName, says: (one.closest("details") ?? one).textContent.toLowerCase() }]))));
  const strayed = links.filter(({ to, words }) => {
    const [address, name = ""] = to.split("#");
    return address !== "/examples/" || !words.toLowerCase().split(/[^\w-]+/).filter((word) => word && !SMALL_WORDS.has(word)).every((word) => places[name]?.says.includes(word));
  });
  expect(strayed).toEqual([]);
  // What is silently missing has a line of its own, and not only a list that it stands in.
  const { to } = links.find(({ words }) => words === "Debug info")!;
  expect(places[to.split("#")[1]!]!.is).toBe("LI");
  const shown = await site.on(to, (page) =>
    page.evaluate(() => {
      const [point, title] = [document.querySelector(":target")!, document.querySelector(":target")!.closest("[id]:not(li)")!.querySelector("h2")!];
      return [title, point].map((one) => one.getBoundingClientRect()).every(({ top, bottom }) => top >= 0 && bottom <= innerHeight);
    }),
  );
  expect(shown).toBe(true);
});

test("whoever follows an old link hears what became of the language", () => {
  expect(old).toEqual(["/blog/", "/docs/", "/guide/", "/journeys/", "/playground/", "/proposals/", "/tutorial/"]);
  for (const address of old) expect(text(address)).toContain('content="0;url=/old-ori/"');
  expect(text("/404.html")).toContain('href="/old-ori/"');
});

test("no page has a script, or asks somebody else for anything", () => {
  for (const address of [...pages, ...old]) expect(text(address), address).not.toMatch(/<script|<iframe|\son[a-z]+=/i);
  expect(site.missing).toEqual([]);
});

test.for(pages)("%s is light", (address) => {
  const weight = [address, ...new Set(about.get(address)!.loads)].reduce((sum, name) => {
    const { type, body } = files.get(name)!;
    return sum + (type === "font/woff2" ? body.length : gzipSync(body).length);
  }, 0);
  expect(weight).toBeLessThan(HEAVIEST);
});

test.for(pages)("%s fits on every screen, from a small phone on", async (address) => {
  await site.on(address, async (page) => {
    await open(page);
    for (const width of [320, 360, PHONE.width, 640, 768, 1024, DESK.width, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      const [needs, has] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth] as const);
      expect(needs, `${width} px`).toBeLessThanOrEqual(has);
    }
  });
});

test.for(pages)("where %s does not show the whole of something, it says so, and the keyboard gets there", async (address) => {
  await site.on(address, async (page) => {
    await open(page);
    for (const width of [320, PHONE.width, 768, 820, 1024, 1440, 2560]) {
      await page.setViewportSize({ width, height: 800 });
      const cut = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("body *")]
          // What is one pixel wide is only there for somebody who hears the page.
          .filter((one) => one.checkVisibility() && one.clientWidth > 1 && one.scrollWidth > one.clientWidth + 1 && getComputedStyle(one).overflowX !== "visible")
          .map((one) => ({ says: one.textContent.trim().slice(0, 40), hasShade: getComputedStyle(one).backgroundAttachment.includes("local"), isReached: one.tabIndex === 0 })),
      );
      expect(cut.filter(({ hasShade, isReached }) => !hasShade || !isReached), `${width} px`).toEqual([]);
      // A desk has room for everything.
      if (width >= DESK.width) expect(cut, `${width} px`).toEqual([]);
    }
  });
});

test("on every screen, the first page shows an expression, the graph below it, and the machine code below that", async () => {
  await site.on("/", async (page) => {
    for (const width of [320, PHONE.width, 640, 768, 820, 960, 1024, 1090, 1180, DESK.width, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      const place = (of: string) => page.locator(`figure ${of}`).evaluateAll((all) => all.map((one) => one.getBoundingClientRect()).map(({ top, bottom }) => ({ top, bottom })));
      const [letters, boxes, code] = [await place(".letter"), await place(".operation"), await place("table")];
      expect([letters.length, boxes.length, code.length], `${width} px`).toEqual([7, 3, 1]);
      expect(Math.max(...letters.map(({ bottom }) => bottom)), `${width} px`).toBeLessThan(Math.min(...boxes.map(({ top }) => top)));
      expect(Math.max(...boxes.map(({ bottom }) => bottom)), `${width} px`).toBeLessThan(code[0]!.top);
    }
  });
});

/** The screens at which a designer looks: two phones, a tablet, a small and a large desk, and one that is wider than any page. */
const SCREENS = [320, PHONE.width, 820, DESK.width, 1440, 2560];

test("on every screen and on paper, the way to machine code is a change: what Ori leaves out is struck through, and what takes its place comes after it", async () => {
  for (const address of ["/", "/how-it-works/"]) {
    await site.on(address, async (page) => {
      const drawn = () =>
        page.locator("main .way:has(del)").evaluate((way) => {
          const forms = [...way.querySelectorAll("li")];
          const boxes = forms.map((one) => one.querySelector("del, ins, span:last-child")!.getBoundingClientRect());
          return {
            forms: forms.map((one) => one.querySelector("del, ins, span:last-child")!).map((one) => `${one.tagName === "DEL" ? "-" : one.tagName === "INS" ? "+" : ""}${one.textContent.trim()}`),
            isStruck: [...way.querySelectorAll("del")].every((one) => getComputedStyle(one).textDecorationLine === "line-through"),
            signs: [...way.querySelectorAll(".sign")].filter((one) => one.checkVisibility()).map((one) => one.textContent),
            isInOrder: boxes.every(({ top }, at) => at === 0 || top >= boxes[at - 1]!.bottom - 1),
            begin: new Set(boxes.map(({ left }) => Math.round(left))).size,
          };
        });
      const whole = {
        forms: ["Source", "Tokens", "Syntax tree", "Checked HIR", "-THIR", "-MIR", "-LLVM IR", "+One graph", "Machine code"],
        isStruck: true,
        signs: ["-", "-", "-", "+"],
        isInOrder: true,
        begin: 1,
      };
      for (const width of SCREENS) {
        await page.setViewportSize({ width, height: 800 });
        expect(await drawn(), `${address} at ${width} px`).toEqual(whole);
      }
      await page.setViewportSize({ width: 718, height: 1000 });
      await page.emulateMedia({ media: "print" });
      expect(await drawn(), `${address} on paper`).toEqual(whole);
    });
  }
});

test("on every screen and on paper, a bar is as many times as long as another as its figure is larger", async () => {
  for (const [address, atLeast] of [["/", 4], ["/speed/", 5]] as const) {
    await site.on(address, async (page) => {
      const charts = () =>
        page.locator("main ul:has(.bar)").evaluateAll((all) => all.map((one) => [...one.querySelectorAll("li")].map((li) => ({ says: li.querySelector("strong")!.textContent, long: li.querySelector(".bar")!.getBoundingClientRect().width }))));
      const compare = async (where: string) => {
        const all = await charts();
        expect(all.length, where).toBeGreaterThanOrEqual(atLeast);
        for (const chart of all) {
          const longest = chart.reduce((one, other) => (other.long > one.long ? other : one));
          for (const { says, long } of chart) {
            const [drawn, said] = [long / longest.long, 1 / ratio(longest.says, says)];
            // The figures are rounded, and so is the factor behind the bars of the first title.
            expect(Math.abs(drawn / said - 1), `${where}: ${says} against ${longest.says}`).toBeLessThan(0.03);
          }
        }
      };
      for (const width of SCREENS) {
        await page.setViewportSize({ width, height: 800 });
        await compare(`${address} at ${width} px`);
      }
      await page.setViewportSize({ width: 718, height: 1000 });
      await page.emulateMedia({ media: "print" });
      await compare(`${address} on paper`);
    });
  }
});

test("on a phone, code is only made smaller where all of it can then be seen", async () => {
  const [normal, least] = [13, 10.7];
  let small = 0;
  for (const address of pages) {
    await site.on(address, async (page) => {
      await open(page);
      for (const width of [320, 360, PHONE.width, 430]) {
        await page.setViewportSize({ width, height: 800 });
        const shown = await page.locator("main pre").evaluateAll((all) => all.map((one) => ({ size: Number.parseFloat(getComputedStyle(one).fontSize), isCut: one.scrollWidth > one.clientWidth + 1 })));
        for (const { size, isCut } of shown) {
          expect(size, `${address} at ${width} px`).toBeGreaterThanOrEqual(isCut ? normal : least);
          if (size < normal) small++;
        }
      }
    });
  }
  expect(small).toBeGreaterThan(0);
});

/** Titles of which no word says more than the others. What stands below them is about all of the title, and hangs from nothing. */
const PLAIN = ["/changelog/", "/roadmap/", "/try/"];

test.for(pages)("on %s, whatever is said about a word of the title hangs from that word", async (address) => {
  await site.on(address, async (page) => {
    const words = await page.locator("h1 .pointed-at").allTextContents();
    expect(await page.locator(".pointed > .note").count()).toBe(words.length);
    expect(words.length > 0).toBe(!PLAIN.includes(address));
    // Nobody wonders what one half of a word has that the other one does not.
    const title = (await page.locator("h1").textContent())!.replace(/\s+/g, " ").trim();
    for (const word of words) expect(` ${title} `.replace(/[,.]/g, ""), title).toContain(` ${word} `);
    for (const width of [768, 820, 1024, DESK.width, 1440, 2560]) {
      await page.setViewportSize({ width, height: 800 });
      const found = await page.evaluate(() => {
        const at = (one: Element) => one.getBoundingClientRect();
        return [...document.querySelectorAll("h1 .pointed-at")].map((word) => {
          const note = [...document.querySelectorAll(".pointed > .note")].find((one) => (word.matches(".measured") ? one.matches(".measured") : one.querySelector(".about")?.textContent === word.textContent))!;
          return { says: word.textContent, aside: at(note).left - at(word).left, below: at(note).top - at(word).bottom, isBehind: at(note).right > at(word).left + 240 };
        });
      });
      expect(found.map(({ says }) => says)).toEqual(words);
      for (const { says, aside, below, isBehind } of found) {
        expect(Math.abs(aside), `${says} at ${width} px`).toBeLessThan(2);
        expect([below > -2, isBehind], `${says} at ${width} px: ${below}`).toEqual([true, true]);
      }
    }
    // A phone has no room for that. There the notes are paragraphs below the title, no word of which looks as if it led somewhere, and no
    // word stands alone above one of them. Whoever hears the page is still told what each of them is about.
    for (const width of [320, PHONE.width, 640]) {
      await page.setViewportSize({ width, height: 800 });
      const found = await page.evaluate(() => ({
        lines: [...document.querySelectorAll("h1 .pointed-at")].map((word) => getComputedStyle(word).borderBottomWidth),
        hooks: [...document.querySelectorAll(".pointed > .note")].map((note) => getComputedStyle(note, "::before").content),
        labels: [...document.querySelectorAll(".pointed > .note > .about")].map((label) => ({ says: label.textContent, isSeen: label.clientWidth > 1 || label.clientHeight > 1, isHeard: getComputedStyle(label).display !== "none" })),
      }));
      expect([new Set(found.lines), new Set(found.hooks)], `${width} px`).toEqual(words.length > 0 ? [new Set(["0px"]), new Set(["none"])] : [new Set(), new Set()]);
      const measured = await page.locator("h1 .pointed-at.measured").allTextContents();
      expect(found.labels.map(({ says }) => says).toSorted(), `${width} px`).toEqual(words.filter((word) => !measured.includes(word)).toSorted());
      expect(found.labels.filter(({ isSeen, isHeard }) => isSeen || !isHeard), `${width} px`).toEqual([]);
    }
  });
});

test("wherever a word of a title is underlined, the line lies below its longest letters", async () => {
  for (const address of pages.filter((address) => !PLAIN.includes(address))) {
    await site.on(address, async (page) => {
      for (const width of [...SCREENS.filter((width) => width >= 768), 768]) {
        await page.setViewportSize({ width, height: 800 });
        const words = await page.locator("h1 .pointed-at:not(.measured)").evaluateAll((all) =>
          all.map((word) => {
            const { fontSize, fontFamily, borderBottomWidth } = getComputedStyle(word);
            const pen = document.createElement("canvas").getContext("2d")!;
            pen.font = `${fontSize} ${fontFamily}`;
            const foot = document.createElement("span");
            foot.style.display = "inline-block";
            word.append(foot);
            const baseline = foot.getBoundingClientRect().bottom;
            foot.remove();
            return { says: word.textContent, thick: Number.parseFloat(borderBottomWidth), room: word.getBoundingClientRect().bottom - Number.parseFloat(borderBottomWidth) - baseline - pen.measureText(word.textContent).actualBoundingBoxDescent };
          }),
        );
        expect(words.length, address).toBeGreaterThan(0);
        for (const { says, thick, room } of words) expect([thick > 0, room >= 0], `${says} at ${width} px: ${room}`).toEqual([true, true]);
      }
    });
  }
});

test("what is there has a plus and what is missing a minus, and in the changelog a dot is neither", async () => {
  const signs = (address: string, lists: string) =>
    site.on(address, (page) =>
      page.locator(lists).evaluateAll((all) => all.map((list) => ({ begins: (list.previousElementSibling ?? list).textContent.replace(/\s+/g, " ").trim().slice(0, 40), signs: [...new Set([...list.querySelectorAll(":scope > li")].map((one) => getComputedStyle(one, "::before").content.replaceAll('"', "")))] }))),
    );
  expect((await signs("/examples/", ".list > ul")).map(({ signs }) => signs)).toEqual([["+"], ["-"], ["-"]]);
  const notes = await signs("/changelog/", ".notes ul");
  const meant = (begins: string): string => (begins.startsWith("What works.") ? "+" : /^(?:What does not work yet\.|And there are things that)/.test(begins) ? "-" : "·");
  expect(notes.map(({ signs }) => signs)).toEqual(notes.map(({ begins }) => [meant(begins)]));
  expect(new Set(notes.flatMap(({ signs }) => signs))).toEqual(new Set(["+", "-", "·"]));
  // So does what speaks for an answer and against it. What can be unfolded has an arrow, since a plus would be taken for one of these.
  const { lists, folds } = await site.on("/how-it-works/", async (page) => {
    await open(page);
    return page.evaluate(() => {
      const sign = (one: Element, part: string) => getComputedStyle(one, part).content.replaceAll('"', "");
      return {
        lists: [...document.querySelectorAll("#why details")].map((one) => [...one.querySelectorAll(".signs li")].map((point) => `${sign(point, "::before")} ${point.textContent.trim().split(":")[0]}`)),
        folds: [...document.querySelectorAll("summary")].flatMap((one) => ["::before", "::after"].map((part) => sign(one, part))),
      };
    });
  });
  expect(lists.length).toBeGreaterThan(5);
  for (const points of lists) expect(points).toEqual(points.map((_, at) => (at % 2 === 0 ? "+ For" : "- Against")));
  expect(folds.filter((sign) => /[+\u2212-]/.test(sign))).toEqual([]);
  // The first answer is the one that Ori gives, or will give, and it says so.
  const answers = await site.on("/how-it-works/", async (page) => (await open(page), page.locator("#why details").evaluateAll((all) => all.map((one) => [...one.querySelectorAll(".label")].map((label) => label.textContent.trim())))));
  for (const [chosen, ...others] of answers) expect([/^What Ori (?:does|will do)$/.test(chosen!), others.length === 1 && /^The alternatives?$/.test(others[0]!)]).toEqual([true, true]);
});

test("what is only planned does not have the color of Ori, and neither does the time that rustc takes", async () => {
  const colors = (address: string, of: string, part?: string) => site.on(address, (page) => page.locator(of).evaluateAll((all, part) => [...new Set(all.map((one) => getComputedStyle(one, part)[one.matches(".bar") ? "backgroundColor" : "color"]))], part));
  const gold = await colors("/roadmap/", ".here > .in-gutter");
  expect(gold).toHaveLength(1);
  for (const of of ["li:not(.here) > .in-gutter", "#speed dl .what", "#front-end li"]) {
    const found = await colors("/roadmap/", of);
    expect(found, of).toHaveLength(1);
    expect(found, of).not.toEqual(gold);
  }
  expect(await colors("/roadmap/", "#front-end li", "::before")).not.toEqual(gold);
  // Where the time is saved, every piece is time of rustc's, and one that is only skipped is hatched.
  expect(await colors("/speed/", "#saved .gains li:not(.skipped) > .bar")).toEqual(await colors("/speed/", "#saved .rustc .bar, #small ul .theirs .bar, .bars li:not(.ours) .bar"));
});

test("on a phone, code keeps its distance from the line before it", async () => {
  for (const address of ["/examples/", "/changelog/", "/try/", "/"]) {
    await site.on(address, async (page) => {
      await open(page);
      for (const width of [320, 360, PHONE.width]) {
        await page.setViewportSize({ width, height: 800 });
        const beside = await page.locator("main pre:is(.rust, .commands, .script, .message)").evaluateAll((all) => all.map((one) => Number.parseFloat(getComputedStyle(one).paddingLeft)));
        expect(beside.length, address).toBeGreaterThan(0);
        // Where a line is scrolled anyway, there is no reason for less room than beside any other code.
        const scrolled = await page.locator("main pre[tabindex]").evaluateAll((all) => all.filter((one) => one.scrollWidth > one.clientWidth + 1).map((one) => Number.parseFloat(getComputedStyle(one).paddingLeft)));
        expect(Math.min(...beside), `${address} at ${width} px`).toBeGreaterThanOrEqual(8);
        for (const room of scrolled) expect(room, `${address} at ${width} px`).toBeCloseTo(12, 0);
      }
    });
  }
});

test("on every screen, what the first page says of its speed is as long as the word for it, or as there is room for", async () => {
  await site.on("/", async (page) => {
    for (const width of SCREENS) {
      await page.setViewportSize({ width, height: 800 });
      const [word, ours, theirs, room] = await page.evaluate(() => {
        const wide = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().width;
        return [wide("h1 .measured"), wide(".note.measured .ours .bar"), wide(".note.measured li:not(.ours) .bar"), wide(".note.measured")] as const;
      });
      expect(theirs, `${width} px`).toBeLessThanOrEqual(room + 0.5);
      const isWhole = Math.abs(ours / word - 1) < 0.02;
      expect(isWhole || Math.abs(theirs - room) < 1, `${width} px: ${ours} against ${word}`).toBe(true);
    }
  });
});

test("on every screen, whatever begins near the middle of a page begins at the same place", async () => {
  for (const address of pages) {
    await site.on(address, async (page) => {
      await open(page);
      for (const width of SCREENS.filter((width) => width > PHONE.width)) {
        await page.setViewportSize({ width, height: 800 });
        const starts = await page.evaluate(() => {
          const { left, width } = document.querySelector("main section > *")!.getBoundingClientRect();
          // What hangs from a word of the title begins where that does, a part of a bar where the one before it ends, and so do things in a row.
          const all = [...document.querySelectorAll("main :is(h2, h3, h4, p, dt, dd, li, ol, table, figure, pre, .metric span, .all td:nth-child(3))")].filter(
            (one) => one.checkVisibility() && !one.parentElement!.closest("table:not(.all), details .steps") && !one.closest(".pointed, .plain, .chart, .gains, nav"),
          );
          return all.flatMap((one) => {
            const from = one.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(one).paddingLeft) * (one.matches("td") ? 1 : 0);
            const share = (from - left) / width;
            return share > 0.4 && share < 0.6 ? [{ from: Math.round(from), says: one.textContent.trim().slice(0, 30) }] : [];
          });
        });
        const places = new Map(starts.map(({ from, says }) => [from, says]));
        expect([...places].slice(1).filter(([from]) => Math.abs(from - [...places.keys()][0]!) > 1), `${address} at ${width} px, against ${[...places][0]}`).toEqual([]);
      }
    });
  }
});

test("the two bars below the title are there in full from the start, light up at the same speed, so the shorter one is done first, and end as they stand still", async () => {
  await site.on("/", async (page) => {
    const bars = page.locator(".note.measured .bar");
    /** How wide each of them is, and how much of it is lit. */
    const look = () =>
      bars.evaluateAll((all) =>
        all.map((one) => {
          const { backgroundImage, backgroundSize } = getComputedStyle(one);
          const { width } = one.getBoundingClientRect();
          return { width, lit: width * (backgroundImage === "none" ? 1 : 1 - Number.parseFloat(backgroundSize) / 100) };
        }),
      );
    const still = await look();
    expect(still.map(({ width, lit }) => lit === width && width > 0)).toEqual([true, true]);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const lasts = await page.evaluate(() => Math.max(...document.getAnimations().map(({ effect }) => Number(effect!.getComputedTiming().endTime))));
    // Nobody waits for it, and nothing on the page goes on moving.
    expect([lasts > 0, lasts < 2_000]).toEqual([true, true]);
    for (const part of [0, 0.2, 0.3, 0.4, 0.6, 0.8, 1]) {
      await page.evaluate((ms) => document.getAnimations().forEach((one) => (one.pause(), (one.currentTime = ms))), part * lasts);
      const [ours, theirs] = await look();
      expect([ours!.width, theirs!.width], `after ${part * lasts} ms`).toEqual(still.map(({ width }) => width));
      expect(Math.abs(ours!.lit - Math.min(theirs!.lit, ours!.width)), `after ${part * lasts} ms`).toBeLessThan(1);
    }
    expect((await look()).map(({ width, lit }) => Math.abs(width - lit) < 1)).toEqual([true, true]);
  });
});

test("a long page begins with a list of its parts, and each of them has an address", async () => {
  for (const address of ["/examples/", "/how-it-works/", "/roadmap/", "/speed/"]) {
    const [listed, parts] = await site.on(address, (page) =>
      page.evaluate(() => [
        [...document.querySelectorAll("main nav[aria-label='On this page'] a")].map((link) => link.getAttribute("href")),
        [...document.querySelectorAll("main section:not(.head) h2")].map((title) => `#${title.closest("[id]:not(main)")?.id}`),
      ]),
    );
    expect(parts!.length, address).toBeGreaterThan(4);
    expect(listed, address).toEqual(parts);
  }
  const links = await site.on("/", (page) => page.locator("main a[href^='/speed/']").evaluateAll((all) => all.map((one) => `${one.textContent.replace(/\s+/g, " ")}: ${one.getAttribute("href")}`)));
  expect(new Set(links)).toEqual(new Set(["All figures: /speed/#figures", "how they were measured: /speed/#method", "shortcut for operators on plain numbers: /speed/#saved", "Cranelift results: /speed/#development"]));
});

test("a link to a program that is folded opens it, and paper shows whatever is folded", async () => {
  const names = await site.on("/examples/", (page) => page.locator("details > [id]").evaluateAll((all) => all.map(({ id }) => id)));
  expect(names.length).toBeGreaterThan(5);
  for (const name of [names[1]!, names.at(-1)!]) {
    const [isSeen, others] = await site.on(`/examples/#${name}`, (page) =>
      page.evaluate((name) => {
        const { top, bottom } = document.getElementById(name)!.getBoundingClientRect();
        return [bottom > 0 && top < innerHeight && bottom > top, document.querySelectorAll("details:not([open])").length] as const;
      }, name),
    );
    expect([isSeen, others > 0], name).toEqual([true, true]);
  }
  for (const address of ["/examples/", "/speed/", "/try/"]) {
    const hidden = await site.on(address, async (page) => {
      await page.emulateMedia({ media: "print" });
      return page.locator("details > :not(summary)").evaluateAll((all) => all.filter((one) => !one.checkVisibility()).length);
    });
    expect(hidden, address).toBe(0);
  }
});

test("on every screen, whoever looks at the drawing of the tasks sees which words belong to which number", async () => {
  for (const width of SCREENS) {
    const [drawings, words] = await site.on(
      "/examples/",
      (page) =>
        page.evaluate(() => {
          const box = (one: Element) => one.getBoundingClientRect().toJSON() as DOMRect;
          return [
            [...document.querySelectorAll("main .tasks > svg")].filter((one) => one.checkVisibility()).length,
            [...document.querySelectorAll("main .tasks li")].map((li) => ({ says: box(li.querySelector("a, span")!), many: box(li.querySelector("strong")!), sign: box(li.querySelector("strong svg")!) })),
          ] as const;
        }),
      { width, height: 900 },
    );
    expect([drawings, words.length], `${width}`).toEqual([1, 4]);
    const away = (one: DOMRect, other: DOMRect) => Math.max(0, one.top - other.bottom, other.top - one.bottom) + Math.max(0, one.left - other.right, other.left - one.right);
    for (const [at, { says, many, sign }] of words.entries()) {
      expect([sign.left >= many.left - 0.5, sign.bottom <= many.bottom + 0.5], `${width}: ${at}`).toEqual([true, true]);
      const others = words.filter((_, other) => other !== at).map(({ many }) => away(says, many));
      expect(Math.min(...others) - away(says, many), `${width}: ${at}`).toBeGreaterThanOrEqual(8);
    }
  }
});

test("before anybody scrolls, the first page says what this is, that it is experimental, how fast it is, and how to try it", async () => {
  await site.on("/", async (page) => {
    for (const size of [DESK, PHONE]) {
      await page.setViewportSize(size);
      // Right behind the name of the version stands that it is an experiment, and what it runs on. For somebody who hears the page or has a phone,
      // that comes before any figure.
      for (const what of ["h1", "main li:has(.bar) >> nth=1", "main a[href='/try/'] >> nth=0", "main strong:text('an experiment')"]) {
        const end = await page.locator(what).evaluate((one) => one.getBoundingClientRect().bottom);
        expect(end, `${what} at ${size.width} px`).toBeLessThan(size.height);
      }
    }
    const [title, note, bars] = await page.evaluate(() => ["h1", ".note:has(strong)", ".note.measured"].map((what) => [...document.querySelectorAll("main *")].indexOf(document.querySelector(`main ${what}`)!)));
    expect([title! < note!, note! < bars!]).toEqual([true, true]);
    const above = await page.evaluate(() => [".note:has(strong)", ".note.measured"].map((what) => document.querySelector(what)!.getBoundingClientRect().top));
    expect(above[0]).toBeLessThan(above[1]!);
    expect(await page.locator("main strong:text('an experiment')").textContent()).toMatch(/^Ori \d+\.\d+\.\d+ is an experiment for x86-64 Linux\.$/);
  });
});

test("whoever comes to the page about speed first sees that Ori is experimental before they scroll, and before any figure", async () => {
  for (const size of [DESK, PHONE, { width: 360, height: 640 }]) {
    const { ends, figures } = await site.on("/speed/", (page) => page.evaluate(() => ({ ends: document.querySelector(".state")!.getBoundingClientRect().bottom, figures: [...document.querySelectorAll("main .lead, main .bar")].map((one) => one.getBoundingClientRect().top) })), size);
    expect(ends, `${size.width} px`).toBeLessThan(size.height);
    expect(Math.min(...figures), `${size.width} px`).toBeGreaterThan(ends);
  }
});

test("on a phone, no figure of a table falls apart, none touches the next one, and the name of a row takes two lines at the most", async () => {
  for (const [address, table] of [["/speed/", "table.all"], ["/roadmap/", "#speed table"]] as const) {
    await site.on(address, async (page) => {
      for (const width of [320, 360, 390, 430]) {
        await page.setViewportSize({ width, height: 800 });
        const rows = await page.locator(`${table} tr:has(td):not(thead tr)`).evaluateAll((all) =>
          all.map((row) => {
            const lines = (one: Node) => {
              const range = document.createRange();
              range.selectNodeContents(one);
              return [...range.getClientRects()].filter(({ width }) => width > 0).map(({ left, right, top, bottom }) => ({ left, right, top, bottom }));
            };
            const cells = [...row.querySelectorAll("td")].map((cell) => [...cell.childNodes].filter((one) => one.textContent!.trim()).map((one) => ({ says: one.textContent!.trim(), lines: lines(one) })));
            return { name: new Set(lines(row.querySelector("th")!).map(({ top }) => Math.round(top))).size, cells };
          }),
        );
        expect(rows.length, address).toBeGreaterThan(3);
        for (const { name, cells } of rows) {
          expect(name).toBeLessThanOrEqual(2);
          for (const { says, lines } of cells.flat()) expect(new Set(lines.map(({ top }) => Math.round(top))).size, `${address} at ${width} px: ${says}`).toBe(1);
          const boxes = cells.map((cell) => cell.flatMap(({ lines }) => lines));
          for (const [at, box] of boxes.entries()) {
            for (const one of box) {
              expect(one.right, `${address} at ${width} px`).toBeLessThanOrEqual(width);
              for (const other of boxes[at + 1] ?? []) if (one.top < other.bottom && other.top < one.bottom) expect(other.left - one.right, `${address} at ${width} px`).toBeGreaterThanOrEqual(5);
            }
          }
        }
      }
    });
  }
});

test("only what a compiler shows in red is red: the word error, and what it points at as the mistake", async () => {
  let found = 0;
  for (const address of pages) {
    const red = await site.on(address, (page) =>
      page.evaluate(() => {
        const probe = document.body.appendChild(document.createElement("i"));
        probe.style.color = "var(--error)";
        const { color } = getComputedStyle(probe);
        probe.remove();
        return [...document.querySelectorAll("main *")].filter((one) => one.children.length === 0 && one.textContent.trim() && getComputedStyle(one).color === color).map((one) => ({ says: one.textContent, isSaid: one.closest(".message") !== null }));
      }),
    );
    // Either it is the word itself, or signs with what they say, or the line that is drawn along a longer mistake.
    expect(red.filter(({ says, isSaid }) => !isSaid || !/^error\b|^\|?_*\^|^[/|]$/.test(says.trim())), address).toEqual([]);
    found += red.length;
  }
  expect(found).toBeGreaterThan(20);
});

test("in a message, everything stands in the column in which the compiler prints it, and a line that goes on begins below what is said", async () => {
  for (const address of ["/", "/examples/"]) {
    await site.on(address, async (page) => {
      await open(page);
      for (const width of [320, PHONE.width, 820, 1440]) {
        await page.setViewportSize({ width, height: 800 });
        const words = await page.locator("pre.message .line").evaluateAll((all) =>
          all.flatMap((line) => {
            const says = line.textContent;
            const text = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
            const letters: { letter: string; left: number; top: number }[] = [];
            const range = document.createRange();
            for (let node = text.nextNode(); node; node = text.nextNode()) {
              for (let at = 0; at < node.textContent!.length; at++) {
                range.setStart(node, at);
                range.setEnd(node, at + 1);
                const { left, top } = range.getBoundingClientRect();
                letters.push({ letter: node.textContent![at]!, left, top });
              }
            }
            const style = getComputedStyle(line);
            const wide = 0.6 * Number.parseFloat(style.fontSize);
            const start = line.getBoundingClientRect().left;
            const said = /^\s*=\s*/.exec(says)?.[0].length ?? (line.matches(".kept") ? 0 : 2);
            const first = letters.find(({ letter }) => letter.trim());
            return letters.flatMap(({ letter, left, top }, at) => {
              if (!letter.trim() || (at > 0 && letters[at - 1]!.letter.trim())) return [];
              const isFirst = Math.abs(top - first!.top) < 2;
              // Of a line that goes on, only its first word has a place of its own.
              const before = letters.slice(0, at).findLast(({ letter }) => letter.trim());
              if (!isFirst && Math.abs(before!.top - top) < 2) return [];
              return [{ says: says.slice(at, at + 20), isFirst, off: (left - start) / wide - (isFirst ? at : said) }];
            });
          }),
        );
        expect(words.length).toBeGreaterThan(20);
        expect(words.filter(({ off }) => Math.abs(off) > 0.1), `${address} at ${width} px`).toEqual([]);
        if (address === "/examples/" && width === 320) expect(words.filter(({ isFirst }) => !isFirst).length).toBeGreaterThan(10);
      }
    });
  }
});

test("until the typefaces arrive, others stand in for them whose letters take as much room", async () => {
  const says = text("/").replace(/^.*?<main/s, "<main").replace(/<\/main>.*$/s, "").replace(/<svg.*?<\/svg>|<pre.*?<\/pre>|<[^>]*>/gs, " ").replace(/\s+/g, " ").trim();
  const found = await site.on("/", (page) =>
    page.evaluate(async (says) => {
      const room = (family: string, style: string) => {
        const one = document.body.appendChild(document.createElement("span"));
        one.style.cssText = `position:absolute;white-space:nowrap;font:400 100px/1 "${family}";${style}`;
        one.textContent = says;
        const inner = one.appendChild(document.createElement("span"));
        inner.textContent = "x";
        const { width, height } = one.getClientRects()[0]!;
        const high = inner.getBoundingClientRect().height;
        one.remove();
        return { width, height, high };
      };
      const styles = [["Martian Mono", "font-stretch:75%"], ["Martian Mono", "font-stretch:87.5%"], ["Martian Mono", "font-stretch:100%"], ["Source Serif 4", "font-weight:400"], ["Source Serif 4", "font-weight:600"]] as const;
      const names = [...new Set([...document.fonts].map(({ family }) => family.replaceAll('"', "")))];
      const all = [];
      for (const [name, style] of styles) {
        for (const other of names.filter((one) => one !== name && one.startsWith(name))) {
          const [way, value] = style.split(":") as [string, string];
          const font = way === "font-weight" ? `${value} 100px "${other}"` : `400 100px "${other}"`;
          // A machine that does not have this one takes the next.
          const has = await document.fonts.load(font).then((faces) => faces.length > 0, () => false);
          if (has) all.push({ name, other, style, ours: room(name, style), theirs: room(other, style) });
        }
      }
      return all;
    }, says),
  );
  expect(new Set(found.map(({ name, style }) => `${name} ${style}`)).size).toBe(5);
  for (const { other, style, ours, theirs } of found) {
    expect(Math.abs(theirs.width / ours.width - 1), `${other}, ${style}: the width of a line`).toBeLessThan(0.01);
    expect(Math.abs(theirs.high - ours.high), `${other}, ${style}: how high a letter 100 px high stands`).toBeLessThan(1.5);
  }
});

/** From here on, people who measure websites no longer call it good if a page moves while somebody reads it. */
const MOVES = 0.1;

test("a page stays where it is when its typefaces arrive after it can be read", async () => {
  for (const address of pages) {
    for (const size of [PHONE, DESK]) {
      const moved = await site.on(
        address,
        async (page) => {
          let tell = (): void => undefined;
          const isRead = new Promise<void>((done) => (tell = done));
          await page.exposeFunction("isRead", () => tell());
          await page.addInitScript(() => {
            const here = window as unknown as { isRead: () => void; moved: number };
            here.moved = 0;
            new PerformanceObserver((seen) => seen.getEntries().some(({ name }) => name === "first-contentful-paint") && here.isRead()).observe({ type: "paint", buffered: true });
            new PerformanceObserver((seen) => seen.getEntries().forEach((one) => (here.moved += (one as PerformanceEntry & { value: number }).value))).observe({ type: "layout-shift", buffered: true });
          });
          let late = 0;
          await page.route("**/*.woff2", async (route) => {
            await isRead;
            late++;
            await route.fallback();
          });
          await page.reload({ waitUntil: "networkidle" });
          await page.evaluate(() => document.fonts.ready.then(() => undefined));
          await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
          expect(late, address).toBe(2);
          return page.evaluate(() => (window as unknown as { moved: number }).moved);
        },
        size,
      );
      expect(moved, `${address} at ${size.width} px`).toBeLessThan(MOVES);
    }
  }
}, 120_000);

test("where the pages have no room in one row, a button shows them, also to the keyboard", async () => {
  await site.on("/speed/", async (page) => {
    const links = page.locator("header nav a");
    const seen = () => links.evaluateAll((all) => all.filter((one) => one.checkVisibility()).map((one) => one.textContent));
    const all = await seen();
    expect(all.length).toBeGreaterThan(5);
    await page.setViewportSize(PHONE);
    expect(await seen()).toEqual([]);
    const button = page.getByRole("button", { name: "Menu" });
    await button.focus();
    await page.keyboard.press("Enter");
    expect(await seen()).toEqual(all);
    const places = await links.evaluateAll((all) => all.map((one) => one.getBoundingClientRect()).map(({ left, right, height }) => ({ left, right, height })));
    for (const { left, right, height } of places) {
      expect([left >= 0, right <= PHONE.width]).toEqual([true, true]);
      expect(height).toBeGreaterThanOrEqual(44);
    }
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement!.textContent)).toBe(all[0]);
    await page.keyboard.press("Escape");
    expect(await seen()).toEqual([]);
  });
});

test.runIf(isYoung)("whoever looks for the language that had this name finds the way before they scroll", async () => {
  await site.on("/", async (page) => {
    for (const size of [DESK, PHONE]) {
      await page.setViewportSize(size);
      const end = await page.locator("main a[href='/old-ori/']").first().evaluate((link) => link.getBoundingClientRect().bottom);
      expect(end, `${size.width} px`).toBeLessThan(size.height);
    }
  });
});

test("on every screen, the compiler takes the place of the old language as in a change, and both say when", async () => {
  await site.on("/old-ori/", async (page) => {
    for (const width of SCREENS) {
      await page.setViewportSize({ width, height: 800 });
      const signs = await page.locator(".lives .sign").evaluateAll((all) => all.map((one) => [one.textContent, one.getBoundingClientRect().left >= 0, one.getBoundingClientRect().right < one.parentElement!.querySelector("strong")!.getBoundingClientRect().left]));
      expect(signs, `${width} px`).toEqual([["-", true, true], ["+", true, true]]);
    }
    const years = await page.locator(".lives li").evaluateAll((all) => all.map((one) => /in [A-Z][a-z]+ \d{4}$/.test(one.textContent.trim())));
    expect(years).toEqual([true, true]);
  });
});

test("what is stored in columns is shown in columns, and there is room for all of them on every screen", async () => {
  await site.on("/how-it-works/", async (page) => {
    const table = page.locator("table:has(th:text-is('operation'))");
    expect(await table.locator("thead th").allTextContents()).toEqual(["number", "operation", "takes", "gives", "comes from"]);
    expect((await table.locator("tbody tr > :nth-child(2)").allTextContents()).map((cell) => cell.trim())).toEqual(["mul", "mul", "add"]);
    for (const width of [320, 360, PHONE.width, 768, DESK.width]) {
      await page.setViewportSize({ width, height: 800 });
      const [ends, room] = await table.evaluate((one) => [one.getBoundingClientRect().right, one.parentElement!.querySelector(".flow")!.getBoundingClientRect().right] as const);
      if (width <= PHONE.width) expect(ends, `${width} px`).toBeLessThanOrEqual(room + 0.5);
    }
  });
});

test("on every screen, the times of a step say whose they are", async () => {
  await site.on("/speed/", async (page) => {
    await open(page);
    for (const width of [320, PHONE.width, 720, 820, DESK.width]) {
      await page.setViewportSize({ width, height: 800 });
      const named = await page.locator("table:has(.bar) td").evaluateAll((cells) =>
        cells.map((cell) => [cell.querySelector(".who"), cell.closest("table")!.tHead].some((name) => name?.checkVisibility())),
      );
      // It would be as wrong if there were none at all.
      expect(new Set(named), `${width} px`).toEqual(new Set([true]));
    }
  });
});

/**
 * How bright a first screen may be on average, from 0 for black to 1 for white. A page full of text comes to 0.03 on a desk and to 0.045
 * on a phone, where the text has less ground around it. There is room for more words above that, but not for a bright field: one of the
 * colour of the name reaches the limit when it covers a tenth of the screen.
 */
const BRIGHTEST = { desk: 0.04, phone: 0.055 };

/** The average brightness of a picture as the eye takes it, weighed by how bright red, green and blue seem. */
const brightness = (page: Page, picture: Buffer): Promise<number> =>
  page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const pen = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
    pen.drawImage(image, 0, 0);
    const points = pen.getImageData(0, 0, image.width, image.height).data;
    const light = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    const sums = [0, 0, 0];
    points.forEach((value, at) => at % 4 < 3 && (sums[at % 4]! += light(value / 255)));
    return (0.2126 * sums[0]! + 0.7152 * sums[1]! + 0.0722 * sums[2]!) / (points.length / 4);
  }, picture.toString("base64"));

test.for(pages)("%s is dark and calm, whatever the system asks for", async (address) => {
  await site.on(address, async (page) => {
    for (const [size, most] of [[DESK, BRIGHTEST.desk], [PHONE, BRIGHTEST.phone]] as const) {
      await page.setViewportSize(size);
      await page.emulateMedia({ colorScheme: "light" });
      const [light, isSame] = [await page.screenshot(), async () => light.equals(await page.screenshot())];
      expect(await brightness(page, light), `${size.width} px`).toBeLessThan(most);
      await page.emulateMedia({ colorScheme: "dark" });
      expect(await isSame(), `${size.width} px`).toBe(true);
    }
  });
});

test("the pictures beside a link are as dark and calm as the pages", async () => {
  const cards = [...files].filter(([name]) => name.startsWith("/cards/") && name.endsWith(".png"));
  expect(cards.length).toBeGreaterThan(1);
  await site.on("/", async (page) => {
    for (const [name, { body }] of cards) expect(await brightness(page, body), name).toBeLessThan(BRIGHTEST.phone);
  });
});

test.for(pages)("with a contrast theme, dark or light, %s still shows whatever is drawn, in the colors of that theme", async (address) => {
  for (const colorScheme of ["dark", "light"] as const) {
    const [ground, faint, bars] = await site.on(address, async (page) => {
      await page.emulateMedia({ forcedColors: "active", colorScheme });
      return page.evaluate(() => {
        for (const one of document.querySelectorAll("details")) one.open = true;
        const pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
        const light = (color: string): number => {
          pen.clearRect(0, 0, 1, 1);
          pen.fillStyle = color;
          pen.fillRect(0, 0, 1, 1);
          const parts = [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3).map((one) => one / 255);
          const [r, g, b] = parts.map((one) => (one <= 0.04045 ? one / 12.92 : ((one + 0.055) / 1.055) ** 2.4)) as [number, number, number];
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const ground = light(getComputedStyle(document.body).backgroundColor);
        const isFaint = (color: string): boolean => {
          const own = light(color);
          return (Math.max(own, ground) + 0.05) / (Math.min(own, ground) + 0.05) < 3;
        };
        const seen = (selector: string) => [...document.querySelectorAll(selector)].filter((one) => one.checkVisibility());
        const name = (one: Element): string => `${one.tagName} ${one.getAttribute("class")}`;
        const lines = seen("main svg :is(path, line, circle, rect, polygon)").filter((one) => {
          const { stroke, fill } = getComputedStyle(one);
          // Some shapes only part a line or a word from whatever lies behind it.
          return !one.matches(".rim, .name > rect") && [stroke, fill].every((color) => color === "none" || isFaint(color));
        });
        const letters = seen("main svg text").filter((one) => isFaint(getComputedStyle(one).fill));
        const bars = seen("main .bar, main .key").map((one) => {
          const own = getComputedStyle(one);
          const before = getComputedStyle(one, "::before");
          const isDrawn = [own, before].some((style) => style.backgroundImage !== "none" || (style.backgroundColor !== "rgba(0, 0, 0, 0)" && !isFaint(style.backgroundColor)));
          return isDrawn ? "" : name(one);
        });
        return [ground, [...lines, ...letters].map(name), bars] as const;
      });
    });
    expect(ground > 0.5, colorScheme).toBe(colorScheme === "light");
    expect(faint, colorScheme).toEqual([]);
    expect(bars.filter((one) => one !== ""), colorScheme).toEqual([]);
    if (["/", "/speed/"].includes(address)) expect(bars.length, colorScheme).toBeGreaterThan(5);
  }
});

test("a bright field would be noticed, even on the page that has the least on it", async () => {
  await site.on("/404.html", async (page) => {
    await page.evaluate(() => document.body.insertAdjacentHTML("beforeend", '<div style="position: fixed; inset: 88% 0 0; background: var(--copper)"></div>'));
    for (const [size, most] of [[DESK, BRIGHTEST.desk], [PHONE, BRIGHTEST.phone]] as const) {
      await page.setViewportSize(size);
      expect(await brightness(page, await page.screenshot()), `${size.width} px`).toBeGreaterThan(most);
    }
  });
});

test.for(pages)("on paper, %s is dark ink on white, and still has every surface that says something", async (address) => {
  await site.on(address, async (page) => {
    await open(page);
    await page.emulateMedia({ media: "print" });
    const lost = await page.evaluate(() => {
      /** From 0 for black to 1 for white, or nothing where there is no colour. */
      const light = (colour: string): number | undefined => {
        const [red = 0, green = 0, blue = 0, seen = 1] = (colour.match(/[\d.]+/g) ?? []).map(Number);
        return seen === 0 ? undefined : (red + green + blue) / 765;
      };
      return [...document.querySelectorAll("body *")].filter((one) => one.checkVisibility()).flatMap((one) =>
        [undefined, "::before", "::after"].flatMap((part) => {
          const { backgroundColor, color, content, printColorAdjust } = getComputedStyle(one, part);
          if (part !== undefined && content === "none") return [];
          const surface = light(backgroundColor);
          // A printer leaves out surfaces unless it is told otherwise. It does no harm to a tint, but a bar would be gone.
          const isGone = surface !== undefined && surface < 0.85 && printColorAdjust !== "exact";
          const isPale = light(color)! > 0.5 && one.textContent.trim() !== "";
          return isGone || isPale ? [`${one.className}: ${one.textContent.trim().slice(0, 20)}: ${color} on ${backgroundColor}`] : [];
        }),
      );
    });
    expect(lost).toEqual([]);
  });
});

test("on paper, a drawing stays with its title, nothing is cut off, and nothing asks to be unfolded", async () => {
  for (const address of pages) {
    await site.on(address, async (page) => {
      await page.setViewportSize({ width: 718, height: 1000 });
      await page.emulateMedia({ media: "print" });
      const found = await page.evaluate(() => {
        const names = (all: Element[]) => all.map((one) => `${one.tagName} ${one.className}: ${one.textContent.trim().slice(0, 20)}`);
        const [every, shown] = [[...document.querySelectorAll("main *")], (one: Element) => one.checkVisibility()];
        return {
          // A shadow is printed as a picture, with edges where none are meant to be.
          shadows: names(every.filter((one) => [undefined, "::before", "::after"].some((part) => getComputedStyle(one, part).boxShadow !== "none"))),
          torn: names(every.filter((one) => one.matches(".bars, .tasks:not(:has(.tasks)), div.way:has(del):not(.explained), .explained.way > div") && getComputedStyle(one).breakInside !== "avoid")),
          alone: names(every.filter((one) => one.matches("h1, h2, h3, summary, p:has(+ pre)") && getComputedStyle(one).breakAfter !== "avoid")),
          cut: names(every.filter((one) => one.matches("pre, .scroll") && shown(one) && one.scrollWidth > one.clientWidth + 1)),
          arrows: names(every.filter((one) => one.matches("summary") && (getComputedStyle(one, "::after").content !== "none" || getComputedStyle(one).listStyleType !== "none"))),
          // A grid that does not fit goes to the next sheet as a whole, and leaves the rest of this one empty.
          grids: names(every.filter((one) => one.matches(".rows, .facts") && getComputedStyle(one).display !== "block")),
        };
      });
      expect(found, address).toEqual({ shadows: [], torn: [], alone: [], cut: [], arrows: [], grids: [] });
    });
  }
});

test("on paper, the sum of a table comes once, nothing below a table is printed over it, and a title stays with its text", async () => {
  await site.on("/speed/", async (page) => {
    await page.emulateMedia({ media: "print" });
    // What is a foot for the browser comes again on every page, and a grid within a grid is broken between two pages without its height.
    const [feet, grids, facts] = await page.evaluate(() => {
      const style = (of: string) => [...document.querySelectorAll(of)].map((one) => getComputedStyle(one));
      const grids = style("*").filter(({ display, gridTemplateRows }) => display === "grid" && gridTemplateRows.startsWith("subgrid"));
      return [style("tfoot").map(({ display }) => display), grids.length, style(".facts > div, #prototype").map(({ breakInside }) => breakInside)] as const;
    });
    expect(facts.length).toBeGreaterThan(15);
    expect(new Set(facts)).toEqual(new Set(["avoid"]));
    expect(new Set(feet)).toEqual(new Set(["table-row-group"]));
    expect(grids).toBe(0);
  });
});

test("on a phone, the sign of a command stands at its first line, however that breaks", async () => {
  await site.on("/try/", async (page) => {
    await open(page);
    const signs = await page.locator(".commands .line:not(.goes, .says)").evaluateAll((lines) =>
      lines.map((line) => {
        const { content, position, top, left } = getComputedStyle(line, "::before");
        return { content, position, top, left, isIn: getComputedStyle(line).position, breaks: line.getBoundingClientRect().height > 1.9 * parseFloat(getComputedStyle(line).lineHeight) };
      }),
    );
    expect(signs.some(({ breaks }) => breaks)).toBe(true);
    for (const { breaks, ...sign } of signs) expect(sign).toEqual({ content: '"$"', position: "absolute", top: "0px", left: "0px", isIn: "relative" });
  }, PHONE);
});

test.for(pages)("%s can be used by everybody, on a desk and on a phone", async (address) => {
  await site.on(address, async (page) => {
    await open(page);
    await page.evaluate(axe.source);
    for (const size of [DESK, PHONE]) {
      await page.setViewportSize(size);
      const { violations } = await page.evaluate(() => (globalThis as unknown as { axe: typeof axe }).axe.run(document, { resultTypes: ["violations"] }));
      const said = violations.flatMap(({ id, nodes }) => nodes.map(({ target, failureSummary }) => `${id}: ${target.join(" ")}: ${failureSummary}`));
      expect(said, `${size.width} px`).toEqual([]);
    }
  });
});

test.for(pages)("%s can be used with the keyboard alone", async (address) => {
  await site.on(address, async (page) => {
    const places = await page.evaluate(() => [...document.querySelectorAll("a[href], summary, [tabindex='0']")].filter((one) => one.checkVisibility()).length);
    const focused = () =>
      page.evaluate(() => {
        const element = document.activeElement!;
        const { outlineStyle, outlineWidth } = getComputedStyle(element);
        const { top, bottom, left, right } = element.getBoundingClientRect();
        const isInView = bottom > 0 && right > 0 && top < innerHeight && left < innerWidth;
        return { name: element.textContent.trim().slice(0, 40), isMarked: outlineStyle !== "none" && outlineWidth !== "0px", isInView };
      });
    await page.keyboard.press("Tab");
    expect(await focused()).toEqual({ name: "Skip to content", isMarked: true, isInView: true });
    for (let at = 1; at < places; at++) {
      await page.keyboard.press("Tab");
      const { name, ...seen } = await focused();
      expect(seen, `${at}: ${name}`).toEqual({ isMarked: true, isInView: true });
    }
    await page.goto(ADDRESS + address);
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await page.waitForURL(`${ADDRESS}${address}#content`);
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement!.closest("header"))).toBeNull();
  });
});

test.for(pages)("nothing on %s is too small to read, and only the drawing on the first page has larger letters than the text", async (address) => {
  await site.on(address, async (page) => {
    await open(page);
    for (const [size, least] of [[DESK, 11], [{ ...DESK, width: 820 }, 11], [PHONE, 11], [{ ...PHONE, width: 320 }, 9.5]] as const) {
      await page.setViewportSize(size);
      const small = await page.evaluate((least) => {
        const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        const found: string[] = [];
        while (texts.nextNode()) {
          const [text, parent] = [texts.currentNode.textContent!.trim(), texts.currentNode.parentElement!];
          if (text === "" || !parent.checkVisibility()) continue;
          const scale = parent instanceof SVGGraphicsElement ? parent.getScreenCTM()!.a : 1;
          const size = Number.parseFloat(getComputedStyle(parent).fontSize) * scale;
          const isTooLarge = parent instanceof SVGGraphicsElement && !parent.closest("svg:has(.letter)") && size > Number.parseFloat(getComputedStyle(document.body).fontSize);
          if (size < least || isTooLarge) found.push(`${text.slice(0, 20)}: ${size.toFixed(1)} px`);
        }
        return found;
      }, least);
      expect(small, `${size.width} px`).toEqual([]);
    }
  });
});
