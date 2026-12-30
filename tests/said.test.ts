/** What a reader who does not believe everything asks, and where the pages answer it. */

import { expect, test } from "vitest";
import { inRelease, withoutBorrows } from "../src/data/against.ts";
import { MODES, OURS, RELEASE, THEIRS } from "../src/data/builds.ts";
import { aims, command, decisions, empty, lasting, missing, newest, plans, published, rustc, shared, speed, told } from "../src/data/data.ts";
import { GRAPH, ofLarge, partsOfLarge, partsOfSmall, share } from "../src/data/gains.ts";
import { REPOSITORY, SOURCE, WEBSITE } from "../src/places.ts";
import { count, digits, ratio, time, times, withCode } from "../src/words.ts";
import { pages, text } from "./site.ts";

const SIGNS: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };

/** A piece of HTML as somebody reads it. */
const read = (html: string): string =>
  html.replace(/<[^>]*>/g, "").replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, (sign) => SIGNS[sign]!).replace(/\s+/g, " ").trim();

/** What a page says between its head and its foot, or in the part of it that has this name. */
function part(address: string, id?: string): string {
  const page = text(address).replace(/^.*?<main/s, "<main").replace(/<\/main>.*$/s, "");
  if (!id) return page;
  const found = page.split(/(?=<(?:section|div)\b)/).findIndex((piece) => piece.split(">")[0]!.includes(`id="${id}"`));
  if (found < 0) throw new Error(`${address} has no part called ${id}`);
  return page.split(/(?=<(?:section|div)\b)/).slice(found).join("").split("</section>")[0]!;
}

const said = (address: string, id?: string): string => read(part(address, id));

/** What a version is planned to bring. */
const brings = (version: string): string => plans.find(({ id }) => id === version)!.adds;

/** What the first page says first, below its title. */
const lead = (): string => read(part("/").match(/<p class="lead"[^>]*>(.*?)<\/p>/s)?.[1] ?? "");

test("is all of it written from nothing? Its parser and type checker are rustc’s own, which the first screen says, and the text above the drawing of both paths", () => {
  expect(lead()).toBe("Ori uses rustc’s own parser and type checker, then generates machine code without LLVM and links simple programs itself.");
  expect(said("/")).toContain("A shorter path to machine code Ori uses rustc’s own front end up to and including type checking, and replaces what comes after it with a single graph.");
  expect(said("/how-it-works/")).toMatch(/For this part, the front end, Ori uses rustc’s code, with some changes\./);
});

test("why is it so fast? The page on speed begins with what saves the most time, and the graph gets no more than its share", () => {
  const large = ["type checking", "borrow checking", GRAPH].map((step) => share(partsOfLarge, step));
  expect(said("/")).toMatch(new RegExp(`Why the large program builds faster ?Type checking accounts for ${large[0]} .* Borrow checking, which Ori doesn’t do yet, accounts for ${large[1]}, and generating code from the graph for ${large[2]}\\.`));
  const saved = said("/speed/", "saved");
  expect(saved).toContain(`For small programs, linking accounts for the largest share of the savings. For the large one, it is type checking. Generating code from the graph accounts for ${share(partsOfSmall, GRAPH)} of the time saved on a small program and for ${large[2]} on the large one. All of this is about clean builds in debug mode.`);
  // What the drawing says of it, and what is only saved because Ori leaves it out.
  for (const [parts, step] of [[partsOfSmall, "linking"], [partsOfSmall, GRAPH], [partsOfLarge, "type checking"], [partsOfLarge, GRAPH]] as const) {
    expect(saved).toMatch(new RegExp(`${step} [\\d.,]+ m?s ${share(parts, step)}`));
  }
  expect(saved.match(/borrow checking [\d.,]+ m?s \d+% not done by Ori yet/g)).toHaveLength(2);
});

test("then what is the graph for? The first page says it once, beside the drawing: what it does today, and what is still to come", () => {
  const [, drawn = ""] = part("/").match(/<figcaption[^>]*>(.*?)<\/figcaption>/s) ?? [];
  expect(read(drawn)).toMatch(/Today, Ori generates machine code from it\. Later versions will also use it to check borrows and to optimize\./);
  expect(brings("0.2.0")).toMatch(/optimiz/);
  expect(brings("0.3.0")).toMatch(/borrow checking/);
  expect(said("/").match(/Later versions/g)).toHaveLength(1);
  expect(read(drawn)).not.toMatch(/fast|quick|\bms\b|time/i);
});

test("how much comes from using more cores? The CPU time stands beside the clock, and nobody claims a share that was not measured", () => {
  const { middle } = speed.large.figures["compile.clean.processor"]!;
  const [ours, theirs] = [time(middle[OURS]), time(middle[THEIRS])];
  const factor = times(ratio(theirs, ours));
  for (const address of ["/", "/speed/"]) {
    expect(said(address), address).toContain(`The gap in CPU time is smaller: ${read(theirs)} for rustc and ${read(ours)} for Ori, also in debug mode.`);
    expect(said(address), address).toMatch(/Ori uses more cores.* several threads.* If your cores are busy, you will gain less/);
  }
  expect(said("/")).toContain("For the large program, it checks types on several threads, where rustc uses one by default. We haven’t measured how much that saves.");
  expect(said("/speed/")).toContain("By default, rustc uses several threads only to generate code.");
  expect(said("/speed/", "saved")).toContain("Ori also checks types on several threads. We haven’t measured how much the shortcut and the threads each save.");
  expect(newest.notes).toContain(`${read(ours)} with Ori and ${read(theirs)} with rustc in debug mode, which is ${factor} times as much`);
});

test("does Ori check types that much faster in my code, too? Not in general, which stands right below the bar, and on the first page", () => {
  const { says } = ofLarge.rows.find(({ title }) => title === "type checking")!;
  const [above = "", below = ""] = said("/speed/", "saved").split("The large program builds");
  const [, caveat = ""] = below.match(/^[^.]*\.[^.]*type checking (?:[\d.,]+ m?s \d+%.{1,120}) \d+% ?(Type checking is .*)/s) ?? [];
  expect(caveat).toContain(`Type checking is ${times(ratio(says[1], says[0]))} times as fast here as with rustc: ${read(says[0])} instead of ${read(says[1])}. Don’t expect that for all code.`);
  expect(caveat).toMatch(/For operators on plain numbers, Ori has a shortcut that skips traits, .* Once Ori supports generics, code that uses them will go through the same steps as in rustc\./);
  // Nobody has measured the shortcut on its own, so it is only given as what is probably the reason, together with why.
  expect(above).toContain("Ori checks programs this small on one thread, so the savings in type checking probably come from the shortcut described below.");
  expect(part("/")).toMatch(/of the time saved, partly because Ori has\s+a\s+<a href="\/speed\/#saved"[^>]*>shortcut for operators on plain numbers<\/a>/);
  expect(said("/speed/", "caveats")).toContain("Once Ori supports structs and generics, code that is full of them will give different figures, above all for type checking.");
  expect(said("/how-it-works/")).toContain("the type checker no longer looks for a trait when an operator is used on plain numbers");
});

test("what is in the time that no step claims? Both pages that show it say so, and the parts of a clean build come to all of it", () => {
  expect(said("/speed/", "saved")).toMatch(/Everything else What is left of the total\. For the large program, Ori spends most of it on lowering the syntax tree to HIR, rustc’s simplified form of it, and some on freeing the memory at the end\./);
  const [, small, large] = said("/speed/", "saved").match(/everything else such as (.*?) Ori, .*everything else such as (.*?) Ori, /)!;
  expect([small, large]).toEqual(["starting the compiler", "lowering to HIR"]);
  const [front, between] = [took(OURS, "reading", "macros-and-names", "types", "borrows", "checks"), took(OURS, "everything-else")];
  const whole = read(time(speed.large.figures["compile.clean.clock"]!.middle[OURS]));
  expect(said("/roadmap/", "speed")).toContain(`Ori takes ${whole} today, and ${front} of that are steps of rustc’s front end. Another ${between} fall outside the steps that the benchmarks track, most of it front-end work, too: lowering the syntax tree to HIR, rustc’s simplified form of it.`);
  const parts = [front, between, took(OURS, "machine-code", "linking")].map((ms) => Number.parseFloat(ms));
  expect(Math.abs(parts.reduce((sum, ms) => sum + ms) - Number.parseFloat(whole))).toBeLessThanOrEqual(1);
});

test("what are these programs? Who wrote them, how long they are, and where one can read them", () => {
  const lengths = speed.small.programs.map(({ lines }) => lines);
  const [least, most] = [Math.min(...lengths), Math.max(...lengths)];
  // The lines that all of them share sound like a trick, unless one hears at once what they are.
  const long = `Each has ${least} to ${most} lines, including a shared module of about ${shared} lines for printing and arithmetic\\.`;
  expect(said("/")).toMatch(new RegExp(`Both times are medians, from clean builds of ${lengths.length} tiny programs\\. ${long}`));
  expect(said("/speed/")).toMatch(new RegExp(`These ${lengths.length} programs are tiny\\. ${long}`));
  expect(said("/speed/")).toContain("Both times are medians.");
  expect(said("/speed/")).toContain("We wrote these programs for this comparison, using only what Ori can compile.");
  for (const address of ["/", "/speed/", "/examples/"]) expect(part(address), address).toContain(`href="${SOURCE}/benchmarks/own"`);
});

test("what does a build cost that has nothing to do? The program that does nothing is named with its times", () => {
  const clock = empty.figures["compile.clean.clock"]!;
  const [ours, theirs] = [time(clock[OURS]), time(clock[THEIRS])].map(read);
  expect(said("/speed/")).toContain(`One of the programs does nothing. In debug mode, building its ${empty.lines} lines takes ${ours} with Ori and ${theirs} with rustc.`);
});

test("why 400 times? Because that is how far we want to get, and nothing else. Each aim says what it would mean for the large program and what it takes", () => {
  const goals = [...part("/roadmap/", "speed").matchAll(/<dt[^>]*>(.*?)<\/dt>\s*<dd[^>]*>(.*?)<\/dd>\s*<dd[^>]*>(.*?)<\/dd>/gs)].map((goal) => goal.slice(1).map((html) => read(html)));
  expect(goals.map(([about, what]) => `${about}: ${what}`.toLowerCase())).toEqual(aims.beyond.map((aim) => read(withCode(aim)).toLowerCase()));
  // What each of them would come to is worked out from the time that rustc takes for the same thing.
  const large = (metric: string) => speed.large.figures[metric]!.middle[THEIRS];
  const theirs = [large("compile.changed.clock"), ["machine-code", "linking"].map((id) => speed.large.steps.find((step) => step.id === id)!.values[THEIRS]).reduce((sum, ms) => sum + ms), large("compile.clean.clock")];
  goals.forEach(([about, , why], at) => expect(why, about).toContain(read(time(theirs[at]! / 400))));
  for (const [about, , why] of goals) expect(why, about).toMatch(/[Ff]or this aim, .* (?:has|have) to /);
  expect(goals.map(([, , why]) => why!.match(/compile only the changed function, and leave the rest of the executable unchanged\. The prototype already works like that|keep its data in columns, as the graph already does|front end has to be replaced step by step/)?.[0]).filter(Boolean)).toHaveLength(3);
  // A clean build depends on the front end, so it is no promise of the same kind.
  expect(goals.map(([, what]) => /^400 times as fast as/.test(what!))).toEqual([true, true, false]);
  // The first goal is a bar that has to be reached, and the number behind it an aim that comes from no measurement.
  expect(said("/roadmap/", "speed")).toMatch(
    /10 times as fast is only the first goal\. Beyond that, we aim for 400 times\. We haven’t derived that number from any measurement, and nobody has shown yet that the last two of these aims are possible\. The times are for the large program in debug mode\./,
  );
  expect(aims.first).toMatch(/ 10 times as fast as with rustc/);
  expect(said("/roadmap/").match(/[Nn]obody has shown/g)).toHaveLength(1);
  expect(brings("1.0.0")).toMatch(/After a change to one function, we aim to rebuild 400 times as fast as rustc\.$/);
  expect(part("/roadmap/")).toMatch(/400 times as fast as rustc\.\s*<a href="#speed"/);
});

test("the download uses rustc’s front end and the experimental replacement covers a subset", () => {
  expect(said("/roadmap/", "front-end")).toContain(`Ori ${newest.id} uses rustc’s front end. An experimental replacement already builds graphs for a subset of Rust. Ori will replace each part once its own version accepts the same programs, finds the same errors, and is faster.`);
  const steps = [...part("/roadmap/", "front-end").matchAll(/<li[^>]*>(.*?)<\/li>/gs)].map(([, step]) => read(step!));
  expect(steps.length).toBeGreaterThan(3);
  expect(steps.filter((step) => !/^[^.]* will /.test(step))).toEqual([]);
  // What rustc's type checker needs cannot go before the type checker does.
  const [last, before] = steps.toReversed();
  expect(before).toMatch(/^Ori will build the graph directly from the syntax tree\. rustc’s type checker still needs HIR, so until the last step, HIR will be made for the type checker alone\.$/);
  expect(last).toMatch(/^Type checking and trait solving will be replaced last, .* Then nothing will need HIR anymore\.$/);
});

/** What steps of the large program take together: added as they were measured, and only then rounded. */
const took = (build: typeof OURS | typeof THEIRS, ...ids: string[]): string =>
  read(time(ids.map((id) => speed.large.steps.find((step) => step.id === id)!.values[build]).reduce((sum, ms) => sum + ms)));

test("how long do code generation and linking take together? What was measured is added before it is rounded", () => {
  const [ours, theirs] = [OURS, THEIRS].map((build) => took(build as typeof OURS, "machine-code", "linking"));
  expect(said("/roadmap/", "speed")).toMatch(new RegExp(`instead of ${theirs!}\\. Ori takes ${ours!} today, already on several cores\\.`));
});

test("how much of the front end runs on several cores today? As much as the steps of the large program say", () => {
  const [spread, all] = [took(OURS, "types", "checks"), took(OURS, "reading", "macros-and-names", "types", "borrows", "checks")];
  expect(said("/roadmap/", "front-end")).toContain(
    `Today, only type checking and the other checks do. For the large program, they take ${spread} of the front end’s ${all}.`,
  );
});

test("what does the prototype do? The page on speed says it, the roadmap leads there, and both say that no benchmark shows it", () => {
  expect(said("/speed/", "prototype")).toContain(read(withCode(aims.so_far)));
  expect(part("/speed/", "prototype")).toContain('href="/how-it-works/#stay"');
  expect(part("/roadmap/", "speed")).toContain('href="/speed/#prototype"');
  for (const address of ["/speed/", "/roadmap/"]) expect(said(address), address).toMatch(/it rebuilds only that function[^.]*\. The benchmarks don’t measure th(?:at|is) yet\./);
});

test("can I try the compiler that keeps running? Whoever reads its option also reads that it is unstable, and finds the whole command", () => {
  for (const address of pages.filter((address) => said(address).includes("--stay"))) expect(said(address), address).toMatch(/\bunstable option --stay\b|\boption --stay is unstable\b/);
  // It is the command that all programs here are compiled with, so it has all that Ori asks for.
  const all = `${command} --stay program.rs`;
  expect(all).toMatch(/^RUSTC_BOOTSTRAP=1 ori .*-Z unstable-options /);
  expect(said("/how-it-works/", "stay")).toContain(`Started like this, it builds again each time you press Enter: ${all}`);
  expect(said("/how-it-works/", "stay")).toContain("The option --stay is unstable, so Ori refuses it without RUSTC_BOOTSTRAP=1 and -Z unstable-options.");
  expect(said("/changelog/")).toContain("With the unstable option --stay, Ori doesn’t exit after a build. Like every unstable option, it needs RUSTC_BOOTSTRAP=1 in the environment and -Z unstable-options.");
  const about = `href="${SOURCE}/compiler/design/staying.md"`;
  for (const address of ["/how-it-works/", "/changelog/"]) expect(part(address), address).toContain(about);
  expect(text("/changelog.xml")).toContain(about);
});

test("whatever names a document of the project leads to it", () => {
  for (const address of pages) {
    const named = [...part(address).matchAll(/<code[^>]*>((?:(?!<\/code>).)*\.md(?:(?!<\/code>).)*)<\/code>(<\/a>)?/gs)];
    expect(named.filter(([, , link]) => !link).map(([, name]) => read(name!)), address).toEqual([]);
  }
});

test("why does the standard library come so late? There is a reason, and a price, also for whoever does without std", () => {
  expect(said("/roadmap/")).toMatch(/Then the features that Ori exists for ?These features are the reason why Ori is being built: [^.]+\. None of them needs the standard library, so they come first\. ?The price is that until 0\.15\.0, Ori is only useful for programs that use none of Rust’s libraries\./);
  expect(said("/roadmap/")).toContain("Even core is missing until then, so ordinary no_std crates won’t build either.");
  expect(said("/roadmap/")).toContain("General for loops need iterators from core. Development builds handle some integer ranges directly.");
  expect(said("/try/")).toContain("Ordinary no_std crates won’t build any sooner, because even core is missing until 0.15.0.");
  for (const says of [brings("0.3.0"), said("/try/")]) expect(says).toMatch(/projects that use no other crate, not even `?core/);
  expect(brings("0.15.0")).toMatch(/^The standard library\. `core`, `alloc` and `std`/);
});

test("which Rust is this? The one of the front end, which is not the newest, and no page names a newer one, since that would grow old", () => {
  const { rustc, version } = speed;
  expect(said("/speed/")).toContain(`Ori’s front end comes from rustc ${rustc}, so Ori ${version} is compared with the official build of that version. There are newer versions of Rust.`);
  expect(said("/try/")).toContain(`${rustc}, the version that Ori’s front end comes from. Ori doesn’t support anything that later versions added, and there is no plan yet to move to one.`);
  expect(said("/")).toContain(`The first command installs the libraries of Rust ${rustc}, and the second puts one file into`);
  expect(said("/changelog/")).toContain(`rustc ${rustc} in its official build, both called without Cargo. Ori’s front end comes from that version.`);
  // No newer one is planned either, which the plan says next to the systems that have none.
  expect(said("/roadmap/")).toContain(`nor for a newer Rust than ${rustc}, the version that Ori’s front end comes from.`);
  const named = pages.flatMap((address) => said(address).match(/\b1\.\d{2,3}(?:\.\d+)?\b(?! ?(?:m?s|[KM]B|times)\b)/g) ?? []);
  expect(new Set(named)).toEqual(new Set([rustc]));
});

test("would another linker help rustc? That was not measured, and the page says so and claims no gain", () => {
  const linking = speed.small.steps.find(({ id }) => id === "linking")!;
  expect(said("/speed/")).toMatch(new RegExp(`Other linkers ?rustc linked with cc and the LLD that comes with rustc\\. mold or wild may be faster, and neither was measured\\. rustc would still start cc first, which is part of the ${read(time(linking.values[THEIRS]))}\\.`));
});

test("will real projects build that need a newer Rust? The versions that bring them say which Rust they mean, and that no plan says more", () => {
  const settled = [brings("0.16.0"), brings("1.0.0")];
  expect(settled[0]).toMatch(/Projects .* build and pass their own tests, unless they need a newer Rust than the one that Ori follows\./);
  expect(settled[1]).toMatch(/^Ready for real projects\. .* as they do with rustc, for the version of Rust that Ori follows by then\. There is no plan yet for moving to a newer one\./);
  for (const says of settled) expect(said("/roadmap/")).toContain(says.slice(says.indexOf("Projects ")));
});

test("how long does a compiler take to start, and a program to run? The table says it for all programs, and how many are over at once", () => {
  const rows = (title: string) => {
    const table = [...part("/speed/").matchAll(/<tbody[^>]*>(.*?)<\/tbody>/gs)].map(([, body]) => body!).find((body) => read(body).startsWith(title))!;
    return [...table.matchAll(/<th scope="row"[^>]*>(.*?)<\/th>/gs)].map(([, name]) => read(name!));
  };
  expect(rows("Clean build: wall-clock time")).toEqual(["Small", "Large"]);
  expect(rows("Starting the compiler")).toEqual(["Any"]);
  expect(rows("Running the program")).toEqual(["Small", "Large"]);
  const { programs, at_least_ms } = speed.small.figures["run.clock"]!.goes_by!;
  const says = said("/speed/");
  expect(says).toContain(`Here, “small” includes only the ${programs} programs that run for at least ${at_least_ms} ms with Ori. The others finish too soon to say much about the code.`);
  // Both compilers are taken in the mode that the sentence names.
  const [, named, slower, all] = says.match(/In (\w+ mode), (\d+) of the (\d+) run slower than with rustc\./) ?? [];
  const mode = MODES.find((one) => one.mode.toLowerCase() === named)!;
  expect([Number(slower), Number(all)]).toEqual([lasting.filter((clock) => clock[mode.ours] > clock[mode.theirs]).length, programs]);
});

test("how much slower are compiled programs? Both pages say it for the large one and for the small ones, and by how many of them that goes", () => {
  const [small, large] = [speed.small, speed.large].map(({ figures }) => inRelease(figures["run.clock"]!));
  const { programs, at_least_ms } = speed.small.figures["run.clock"]!.goes_by!;
  // Each time with both figures, so that everybody sees what the factor comes from.
  for (const address of ["/", "/speed/"]) {
    expect(said(address), address).toContain(
      `Compiled programs run slower Ori doesn’t optimize yet. In release mode, the large program takes ${read(large!.theirs)} to run with rustc and ${read(large!.ours)} with Ori, ${large!.times} times as long. ` +
        `The small ones take ${read(small!.theirs)} with rustc and ${read(small!.ours)} with Ori, ${small!.times} times as long (medians of the ${programs} that run for at least ${at_least_ms} ms with Ori).`,
    );
  }
  const worst = Math.max(...lasting.map((clock) => clock["ori-release"] / clock[RELEASE]));
  const [, slowest] = said("/speed/", "caveats").match(/Also in release mode, the worst of them takes [\d.]+ ms with rustc and [\d.]+ ms with Ori, ([\d.]+) times as long, and the file/) ?? [];
  expect(slowest).toBe(times(worst));
  const file = inRelease(speed.large.figures["program.size"]!, "bytes");
  expect(said("/speed/", "caveats")).toContain(`and the file of the large program is ${read(file.theirs)} with rustc and ${read(file.ours)} with Ori, ${file.times} times as large.`);
  // Nothing else in the table speaks against Ori, or it would have to stand there, too.
  const lost = speed.metrics.flatMap(({ id }) => [speed.small, speed.large].flatMap(({ figures }) => MODES.filter(({ ours, theirs }) => figures[id]!.middle[ours] > figures[id]!.middle[theirs]).map(({ mode }) => `${id}, ${mode}`)));
  expect(lost).toEqual(["program.size, Release mode", "run.clock, Release mode", "run.clock, Release mode"]);
  // The notes say it, too: most programs lose, whether they are over soon or not.
  expect(newest.notes).toContain("The programs run slower than those that rustc optimizes, the large one as well as most of the small ones.");
  const { middle } = speed.large.figures["run.clock"]!;
  const [released, debug] = [[RELEASE, "ori-release"], [THEIRS, OURS]].map((builds) => builds.map((build) => read(time(middle[build as typeof OURS]))));
  expect(newest.notes).toContain(`In release mode, the large one takes ${released![0]!} to run with rustc and ${released![1]!} with Ori, ${large!.times} times as long. In debug mode, it takes ${debug![0]!} with rustc and ${debug![1]!} with Ori.`);
  const lose = speed.small.programs.filter(({ figures }) => figures["run.clock"]!["ori-release"] > figures["run.clock"]![RELEASE]);
  expect(lose.length).toBeGreaterThan(speed.small.programs.length / 2);
});

test("how were the steps timed? By the compilers themselves, in builds of their own, and what comes without borrow checking is worked out from that", () => {
  const says = said("/speed/", "method");
  expect(says).toMatch(/How the steps were timed Both compilers timed them, with -Z time-passes\. That slows a build down, so each round had an extra build just for this, and its total wasn’t used\. All times are wall-clock times, however many threads work on a step\./);
  expect(says).toContain(`LLVM runs in parallel with other steps, for ${read(time(speed.large.llvm[THEIRS]))} with the large program. Only the time that rustc waits for it counts, as part of code generation.`);
  const [small, large] = [speed.small, speed.large].map(withoutBorrows);
  expect(says).toContain(`The factors ${small!.times} and ${large!.times} at the top of this page are calculated: rustc’s total minus the step “borrow checking”, divided by Ori’s total.`);
  // And that is what they are, also to whoever takes the step away from the whole before anything is rounded.
  for (const [pair, { figures, steps, without_borrows }] of [[small!, speed.small], [large!, speed.large]] as const) {
    const [ours, theirs] = [OURS, THEIRS].map((build) => figures["compile.clean.clock"]!.middle[build as typeof OURS]);
    expect(pair.times).toBe(times((theirs! - steps.find(({ id }) => id === "borrows")!.values[THEIRS]) / ours!));
    expect(pair.times).toBe(times(without_borrows));
  }
});

test("who takes how many times as long as whom without borrow checking? The sentence says both, and that nobody has run rustc like that", () => {
  const [small, large] = [speed.small, speed.large].map(withoutBorrows);
  const step = `Without that step, rustc would take ${read(small!.theirs)}`;
  // What Ori leaves out is a step of rustc, which has to be said before anybody can take it away.
  expect(said("/")).toContain(`Ori doesn’t check borrows yet, and rustc does. ${step}, still ${small!.times} times as long as Ori.`);
  expect(said("/speed/")).toContain(`doesn’t check borrows yet. ${step} for these programs, still ${small!.times} times as long as Ori, and ${read(large!.theirs)} for the program with ${count(speed.large.lines)} lines, still ${large!.times} times as long.`);
  expect(newest.notes).toContain(`Even without it, rustc would take ${small!.times} times as long as Ori for the small programs, and ${large!.times} times as long for the large one.`);
  // It is worked out and not measured, so it never stands there as something that rustc did.
  for (const address of pages) expect(said(address), address).not.toMatch(/\b[Ww]ithout (?:that step|it), rustc (?!would\b)/);
});

test("what works, so that nothing has to be taken back? The first screen names the loops that work, and what everybody would try first and cannot", () => {
  const [first = ""] = said("/").split("What works today");
  expect(first).toContain("It compiles functions on integers, with if, while and loop, but no structs or generics yet. It has no standard library, so no println! or for loops.");
  expect(newest.adds).toContain("`if`, `while` and `loop` work");
  // Loops without a word about which would take in the one that everybody means, and that one is planned for much later.
  const loose = pages.filter((address) => address !== "/how-it-works/").flatMap((address) => [...said(address).matchAll(/(?:functions|conditions|branches),? (?:and )?loops\b/g)].map(([found]) => `${address}: ${found}`));
  expect(loose).toEqual([]);
});

test("who thought of this graph? The papers stand in the text, and what Ori does differently beside them", () => {
  const text = part("/how-it-works/").replace(/<details.*?<\/details>/gs, "");
  for (const paper of ["https://arxiv.org/abs/1912.05036", "https://doi.org/10.1145/2693261"]) expect(text).toContain(`href="${paper}"`);
  expect(read(text)).toMatch(/it is called an RVSDG, .* What Ori does differently In the papers,/);
  expect(text).toContain('href="#why"');
});

test("why not a sea of nodes? It is among the answers that were possible, with what is alike, and whoever says that V8 left it links to why", () => {
  const { options } = decisions.find(({ title }) => title.startsWith("What form does a program take"))!;
  expect(options.map(({ title }) => title)).toEqual([expect.stringContaining("RVSDG"), expect.stringContaining("sea of nodes"), expect.stringContaining("basic blocks")]);
  const [, sea, blocks] = options;
  expect(sea!.for).toContain("operations that don't depend on each other have no order there, either");
  expect(sea!.against).toContain("[go back to basic blocks](https://v8.dev/blog/leaving-the-sea-of-nodes)");
  // With one state edge, side effects have a fixed order in Ori's graph as well, so that is no argument against anybody else.
  expect(sea!.against).toContain("applies to our graph, too, as long as a single state edge orders all side effects");
  expect(blocks!.against).not.toMatch(/side effects/);
  expect(part("/how-it-works/", "why")).toMatch(/<a href="https:\/\/v8\.dev\/blog\/leaving-the-sea-of-nodes"[^>]*>go back to basic blocks<\/a>/);
  for (const address of pages) expect(said(address), address).not.toMatch(/\]\(http/);
});

test("what is a region? The page says it at the first one, and what the dashed line is, before either comes up again", () => {
  const [region, edge] = [said("/how-it-works/").indexOf("region"), said("/how-it-works/").indexOf("state edge")];
  expect(said("/how-it-works/").slice(region - 20)).toMatch(/^.*? with a region inside for each branch\./);
  expect(said("/how-it-works/").slice(edge - 30)).toMatch(/^.*? dashed line, called the state edge,/);
});

test("can I get the Ori that was measured? The way to build it is there, and what it costs to take the short one", () => {
  const [command] = newest.notes.match(/cargo run -p \w+ -- /) ?? [];
  expect(said("/try/", "source")).toContain(command!.replace("run ", "run --locked "));
  const [, slower] = told("The plain build takes").match(/^The plain build takes ([\d.]+) times as long as the measured one to compile a small program/) ?? [];
  expect(said("/try/", "source")).toContain(`takes about ${slower!} times as long as the downloaded one to compile a small program.`);
  expect(part("/try/", "source")).toContain('href="/speed/#plain-build"');
  expect(said("/speed/", "plain-build")).toContain(told("The plain build takes"));
  expect(part("/speed/", "plain-build")).toContain('href="/try/#source"');
  // Before that, nobody knows the programs and the laptop that it speaks of. And a size says little without another one.
  expect(newest.notes.indexOf("The plain build takes")).toBeGreaterThan(newest.notes.indexOf("**What was measured**"));
  expect(told("The plain build takes")).toMatch(/needs [\d.]+ MB of memory for a small one instead of [\d.]+ MB/);
});

test("where is Ori slower? The case that is known stands among the caveats", () => {
  const [, what, why] = told("In one known case,").match(/^(.*?)\. (.*)$/)!.map((text) => read(withCode(text)));
  expect(said("/speed/", "caveats")).toContain(`${what!} ${why!}`);
  expect(why).toMatch(/^This happens in a function with/);
});

test("when can I use it for my own project? Three pages name the version, and what has no plan yet", () => {
  for (const address of ["/", "/roadmap/", "/try/"]) {
    const [, version] = said(address).match(/Ordinary projects won’t build (?:with Ori )?before (\d+\.\d+\.\d+)\./) ?? [];
    expect(version, address).toBe(plans.find(({ adds }) => adds.includes("ordinary projects"))!.id);
  }
  for (const address of ["/roadmap/", "/try/"]) expect(said(address), address).toMatch(/There is no plan yet for macOS, Windows or ARM\b/);
});

test("what became of the old language? When it ended, that this is final, why, and links that say what is behind them", () => {
  expect(said("/old-ori/")).toMatch(
    /Its last release came out in [A-Z][a-z]+ \d{4}, and there won’t be another\. The time that went into the language now goes into the compiler for Rust, and there isn’t enough for both\./,
  );
  // Whoever has a question is told where to ask it, and whoever would carry the code on, under which licenses it stands.
  expect(said("/old-ori/")).toContain("If you have a question about the language, you can still ask it in the discussions on GitHub.");
  expect(part("/old-ori/")).toContain(`href="${REPOSITORY}/discussions"`);
  expect(said("/old-ori/")).toMatch(/The source code of the compiler and the standard library, licensed under MIT and Apache-2\.0,/);
  const links = [...part("/old-ori/").matchAll(/<a [^>]*>(.*?)<\/a>/gs)].map(([, words]) => read(words!));
  expect(links).toEqual(["the discussions on GitHub", "The guide", "the specification", "The source code", "The last release", "all releases before it", "The source of the old website"]);
});

test("where are the single figures? In the file for download, for every program and every step, as the page says", async () => {
  expect(said("/speed/", "method")).toContain("speed.json has every figure in the table above, for each small program as well, and every step of a clean build.");
  const { small, large, metrics } = JSON.parse(text("/speed.json")) as typeof speed;
  const whole = metrics.map(({ id }) => id).toSorted();
  for (const { name, figures } of [{ name: "large", figures: large.figures }, { name: "small", figures: small.figures }, ...small.programs]) {
    expect(Object.keys(figures).toSorted(), name).toEqual(whole);
  }
  expect(small.steps.map(({ id }) => id)).toEqual(large.steps.map(({ id }) => id));
});

test("were both compilers called in the same way? With the options of Cargo but for two, and one note says all of that", () => {
  const calls = part("/speed/").match(/<dd[^>]*>(?:(?!<\/dd>).)*<code[^>]*>cargo build --release<\/code>.*?<\/dd>/gs)!.map(read).filter((says) => says.includes("options"));
  expect(calls).toHaveLength(1);
  for (const says of calls) {
    expect(says).toMatch(/^Directly, because Cargo can’t use Ori yet\. .*, except for two\. Panics abort, because Ori can’t unwind yet\. And in debug mode, rustc wrote no debug info, because Ori can’t write any yet\./);
  }
  // These are the two that differ from what Cargo passes: it has no option for how a panic ends, and `-C debuginfo=2` in debug mode.
  const flags = (build: string) => speed.builds.find(({ id }) => id === build)!.flags.join(" ");
  expect(flags(THEIRS)).toContain("panic=");
  expect(flags(THEIRS)).not.toContain("debuginfo=2");
});

test("where do all figures stand, and how are both modes called? The changelog leads to the figures, and the modes have one name each", () => {
  expect(part("/changelog/")).toMatch(/All figures, and how they were measured: <a href="[^"]*\/speed\/#figures"/);
  expect(part("/speed/")).toContain('id="figures"');
  for (const address of pages) expect(said(address), address).not.toMatch(/(?:Ori|rustc), (?:debug|release) options/);
});

test("no sign is left alone on a line: none of them ends a text", () => {
  expect(pages.flatMap((address) => part(address).match(/.{0,60}<code[^>]*>[^\w<]{1,2}<\/code>\s*[.,]?\s*<\/(?:li|p|dd)>/g) ?? [])).toEqual([]);
});

test("why is Ori called with an option for debug info that it cannot write? One sentence below the options says so", () => {
  const { flags } = speed.builds.find(({ id }) => id === OURS)!;
  expect(flags.join(" ")).toContain("debuginfo=2");
  const [, options = ""] = part("/speed/", "method").split("<details");
  expect(read(options)).toMatch(/Ori ignores -C debuginfo=2, apart from a warning\. It is there so that the figures include debug info as soon as Ori writes any\./);
});

test("can I debug what Ori compiles? Two pages say that it writes no debug info, and two when it will", () => {
  const { comes } = missing.find(({ title }) => title === "Debug info")!;
  expect(brings(comes!)).toMatch(/debug info/i);
  expect(said("/speed/", "caveats")).toMatch(/Ori does less .* writes no debug info, .* So rustc was measured without debug info as well\./);
  expect(said("/examples/", "silent")).toContain("-g gives you a warning, but no debug info.");
  expect(said("/")).toMatch(new RegExp(`${comes!.replaceAll(".", "\\.")} (?:(?!\\d\\.\\d).)*Debug info`));
});

test("how many threads did each of them use? The page says it for each mode", () => {
  const { threads } = speed.large;
  expect(said("/speed/", "caveats")).toContain(`Ori ran up to ${threads[OURS]} threads at once. rustc ran up to ${threads[THEIRS]} in debug mode and up to ${threads[RELEASE]} in release mode.`);
});

test("how do I compile one of the examples? The command for Ori stands before the first of them, and leads to how Ori is installed", () => {
  const before = part("/examples/", "runs").split("<article")[0]!;
  const [shown, folded] = before.split("<details");
  expect(read(shown!)).toContain(`these commands compile and run the program, and print its exit code: ${command} program.rs ./program echo $?`);
  expect(shown).toContain('href="/try/"');
  expect(read(folded!)).toMatch(/Compile with rustc instead .*rustc/);
});

test("how much of what people write compiles? The drawing shows all tasks that were looked at, and both pages say that the programs were made to fit", async () => {
  const { tasks, unwritten, small } = speed;
  const solved = small.programs.length;
  const incomparable = tasks - solved - published - unwritten;
  const shares = [solved, published, incomparable, unwritten];
  const [head = ""] = part("/examples/").split("</section>");
  expect(read(head)).toContain(`We wrote programs for ${solved} of the ${tasks} tasks on Rosetta Code whose names start with A to E, using only what Ori supports.`);
  // Release results and the development coverage probe count different things.
  expect(read(head)).toContain(`Ori ${newest.id} couldn’t build any published solution unchanged.`);
  expect(read(head)).toContain("A new front end linked five of 441 unchanged Rust files.");
  expect(said("/")).toContain("The released compiler couldn’t build any of the published solutions unchanged.");
  expect(said("/")).toContain(`programs that we wrote for ${solved} of the ${tasks} tasks whose names start with A to E on Rosetta Code, a collection of tasks solved in many languages.`);
  expect(said("/")).toContain("They use only what Ori can compile.");
  expect([...head.matchAll(/<strong[^>]*>(?:(?!<\/strong>).)*?(\d+)\s*<\/strong>/gs)].map(([, many]) => Number(many))).toEqual(shares);
  // Each task is a square of its own, in the drawing for a desk and in the one for a phone.
  const drawings = head.split("<ul")[0]!.split("<svg").slice(1);
  expect(drawings).toHaveLength(2);
  for (const drawing of drawings) {
    const squares = ["runs", "refused", "other", "none"].map((kind) => [...drawing.match(new RegExp(`<path class="${kind}"[^>]* d="([^"]*)"`))![1]!.matchAll(/M/g)].length);
    expect(squares).toEqual(shares);
  }
  // Only what somebody has published and rustc compiles is something that Ori cannot do. What rustc alone refuses as well says nothing about Ori.
  expect(read(head)).toContain(`${published} others have a published solution that rustc compiles unchanged and Ori can’t compile yet ${incomparable} have only solutions that can’t be compared: most need other crates or are only part of a program ${unwritten} have no published solution in Rust`);
  expect(read(head)).toContain(`Ori ${newest.id} lacks fn main.`);
  // The run counts what Ori has named, which is not all that a program uses, so the page gives no numbers for the rest.
  expect(read(head)).toMatch(/Many of the published programs also use println!, for loops, references and vec!\./);
  expect(read(head)).not.toMatch(/need most often|\(\d+/);
  // How many examples there are says nothing, so nobody counts them.
  expect(said("/examples/")).not.toMatch(/\b(?:20|twenty) (?:small )?(?:programs|examples)\b/);
});

test("does Ori let a program through that rustc’s borrow checker refuses? One place says it, and it is linked where borrows come up", () => {
  const [, borrows = ""] = part("/examples/", "not-yet").match(/<li id="borrows"[^>]*>(.*?)<\/li>/s) ?? [];
  expect(read(borrows)).toBe("Borrow checking. Still, no program with a borrow error gets through today. Ori checks the code of every function, even one that nothing calls, and rejects whatever such an error needs, such as references, closures, generics, and values of your own types");
  // Whatever goes unreported has no room for such an error, which is said where somebody would look for a way through.
  for (const says of [said("/examples/", "silent"), said("/changelog/"), read(text("/changelog.xml").replaceAll("&lt;", "<").replaceAll("&gt;", ">"))])
    expect(says).toContain("An unsupported feature causes no error if it only appears in a declaration, such as a struct that is never used. In the body of a function, it always causes one, even if nothing calls that function.");
  for (const address of ["/", "/speed/"]) expect(part(address), address).toMatch(/<a href="\/examples\/#borrows"[^>]*>doesn’t\s+check borrows<\/a> yet\b/);
});

test("what is missing without an error? There is a list of it, and wherever an error is promised, it is only for features of the language", () => {
  const points = [...part("/examples/", "silent").matchAll(/<li[^>]*>(.*?)<\/li>/gs)].map(([, point]) => read(point!));
  expect(points[0]).toBe("Arithmetic that always fails, such as 255u8 + 1, compiles and aborts at run time, while rustc rejects it.");
  expect(points).toContain("Backtraces stop at the first function compiled by Ori, because there are no unwind tables.");
  const promise = "If a language feature is missing, Ori stops with an error that points at the code that needs it";
  for (const address of ["/", "/try/", "/examples/", "/changelog/"]) expect(said(address), address).toContain(promise);
  // Whoever reads it is told in the same place that there are exceptions, and where.
  for (const address of ["/", "/try/"]) expect(part(address), address).toMatch(/Some\s+other differences cause no error\.\s+Here is <a href="\/examples\/#silent"[^>]*>what Ori doesn’t tell you<\/a>/);
  expect(said("/examples/", "silent")).toMatch(new RegExp(`^What Ori doesn’t tell you ?${promise}\\. These things cause no error:`));
  expect(said("/changelog/")).toMatch(new RegExp(`${promise}\\. .* And there are things that Ori doesn’t tell you with an error: `));
  // Each of them is a whole sentence, so that nobody takes what is said for what is wrong.
  expect(points.filter((point) => !/\.$/.test(point))).toEqual([]);
  // Nowhere is more promised than that: some messages name a type or a function instead of the feature.
  const promised = /\b(?:says so|errors? (?:that )?names?|names (?:it|what|the (?:missing )?feature))\b/;
  const more = pages.flatMap((address) => said(address).replaceAll(promise, "").split(/(?<=[.:])\s/).filter((says) => promised.test(says)).map((says) => `${address}: ${says}`));
  expect(more).toEqual([]);
});

test("Cranelift measurements belong to the development build, separate from the release figures", () => {
  const says = said("/speed/", "not-compared");
  expect(says).toContain("We measured it separately against the development build.");
  const development = said("/speed/", "development");
  expect(development).toContain("unreleased columnar front end");
  expect(development).toContain("36.54× and 11.71× as long");
  expect(development).toContain("Ori lost one edit pair");
  expect(development).toContain("These results don’t predict Cargo build times.");
  expect(said("/how-it-works/", "assistant")).toContain("Typed navigation records cover 71 compiler modules");
  expect(said("/how-it-works/", "assistant")).toContain("2.53 ms per question");
  expect(says).toMatch(/rustc’s parallel front end .* That would probably narrow the gap in type checking, which accounts for \d+% of the time saved on the large program\./);
  const saved = said("/speed/", "saved");
  for (const share of says.match(/\d+%/g)!) expect(saved).toContain(share);
  // Whoever wants to try either of them has to know that it takes a nightly rustc, and which options.
  expect(says).toMatch(/Cranelift is a second code generator for rustc, available on nightly/);
  expect(says).toMatch(/On nightly, with -Z unstable-options and --jobs-frontend, rustc checks types on several threads, as Ori does\./);
});

test("why the letters A to E? Every place that names the tasks says so, and one says when they were chosen", () => {
  const { tasks } = speed;
  const [, title = ""] = part("/examples/").match(/<p class="label"[^>]*>(.*?)<\/p>/s) ?? [];
  expect(read(title)).toBe(`The ${tasks} tasks on Rosetta Code whose names start with A to E. A gold square is a task that we wrote a program for.`);
  for (const address of ["/", "/examples/", "/speed/"]) expect(said(address), address).toMatch(new RegExp(`of the ${tasks} tasks (?:on Rosetta Code )?whose names start with A to E`));
  expect(said("/speed/", "small")).toMatch(/Each one solves one of the tasks on Rosetta Code whose names start with A to E, .* We chose these letters before we measured anything\./);
  // A letter without the name that begins with it could be a grade, or a kind of task. A page that names Rosetta Code first leads to it.
  for (const address of pages) {
    const says = said(address);
    expect([...says.matchAll(/\bA to E\b/g)].length, address).toBe([...says.matchAll(/\btasks (?:on Rosetta Code )?whose names start with A to E\b/g)].length);
    expect(says, address).not.toMatch(/\btasks (?:on|from) Rosetta Code(?! whose names)/);
    if (says.includes("Rosetta Code") && address !== "/changelog/") expect(part(address), address).toMatch(/<a href="https:\/\/rosettacode\.org"[^>]*>Rosetta Code<\/a>/);
  }
});

test("which edition does Ori assume? The oldest, as rustc does, and both commands name the one that the programs are written for", () => {
  const named = /--edition (\d{4})/;
  const [, edition] = rustc.command.match(named)!;
  expect(command.match(named)?.[1]).toBe(edition);
  for (const address of ["/try/", "/examples/"]) expect(said(address).match(new RegExp(`--edition ${edition}`, "g")), address).toHaveLength(2);
  expect(said("/examples/", "works")).toContain("Every edition of Rust, by default 2015, as in rustc");
  expect(said("/speed/", "method")).toContain(`Both compilers got --edition ${edition}.`);
});

test("how long does it take to read? Whoever adds something to a page takes something else away", () => {
  /** How many words each of them may have, together with what is folded. Only the changelog grows with every version. */
  const MOST: Record<string, number> = { "/": 860, "/examples/": 1520, "/how-it-works/": 3650, "/old-ori/": 235, "/roadmap/": 1560, "/speed/": 2500, "/try/": 1120 };
  expect([...Object.keys(MOST), "/404.html", "/changelog/"].toSorted()).toEqual(pages);
  const words = (address: string): number => said(address).split(" ").filter((word) => /\w/.test(word)).length;
  expect(Object.entries(MOST).filter(([address, most]) => words(address) > most).map(([address]) => `${address}: ${words(address)}`)).toEqual([]);
});

test("whoever lands on any page hears before what it says that Ori is an experimental project only", () => {
  for (const address of pages) expect(read(text(address).split(/<main\b/)[0]!), address).toContain("Experimental project only. Not for real work.");
});

test("the name of whoever makes Ori stands at the foot and nowhere else, so that no other sentence with it has to go public", () => {
  for (const address of pages) {
    const [above = "", foot = ""] = text(address).split(/(?=<footer)/);
    const [, name = "no name"] = />(\w+)<\/a> open source project/.exec(foot) ?? [];
    expect(read(above), address).not.toContain(name);
    expect(read(foot).split(name).length - 1, address).toBe(2);
  }
});

test("whoever wants the old Ori is sent to the branch old_ori, for its code, its install script and its website alike", () => {
  const [page, words] = [part("/old-ori/"), said("/old-ori/")];
  for (const link of [`${REPOSITORY}/tree/old_ori"`, `${WEBSITE}/tree/old_ori"`]) expect(page).toContain(`href="${link}`);
  expect(words).toContain("https://raw.githubusercontent.com/upstat-io/ori-lang/old_ori/install.sh");
  expect(words).not.toMatch(/branch (?:master|earlier)\b/);
});

test("is this download the real one? The foot of every page names the place where the code lies, and whose account that is", () => {
  const { host, pathname } = new URL(REPOSITORY);
  for (const address of pages) {
    const foot = text(address).replace(/^.*<footer/s, "<footer");
    expect(read(foot), address).toMatch(new RegExp(`an experimental Elucidsoft open source project\\. Its code is at ${host}${pathname}\\. The repository belongs to the GitHub organization of Upstat, another Elucidsoft product\\.`));
  }
  expect(said("/try/")).toContain(`The script downloads the release from ${host}${pathname}, which is also where Ori’s source code lives.`);
});

test("my shell doesn’t find ori: the line for it has a frame of its own, right behind the commands that install it", () => {
  const frames = part("/try/").split("<details")[0]!.match(/<pre.*?<\/pre>/gs)!.map(read);
  expect(frames.slice(0, 2).map((frame) => frame.split(" ")[0])).toEqual(["rustup", "export"]);
  expect(frames[1]).toBe('export PATH="$HOME/.local/bin:$PATH"');
  expect(said("/try/")).toMatch(/If your shell can’t find ori, log out and back in\. .* add this line to your shell’s startup file, such as ~\/\.bashrc, and open a new terminal: ?export PATH=/);
});

test("where are the overflow checks? Both pages with machine code that has none say so", () => {
  for (const address of ["/", "/how-it-works/"]) expect(said(address), address).toContain("Overflow checks are off here, as in a release build.");
});

test("the page on speed says each thing once", () => {
  const says = said("/speed/");
  const often = (words: RegExp): number => says.match(new RegExp(words, "g"))?.length ?? 0;
  const once = [/Without that step/, /unwind tables/, /panic messages/, /[Pp]anics abort/, /no debug info, because/, /gap in CPU time/, /Ori doesn’t optimize yet\./, /except for two/, /called directly|Directly, because/];
  expect(once.filter((words) => often(words) !== 1).map((words) => `${words}: ${often(words)}`)).toEqual([]);
  // How long the large program runs stands in its drawing and in the table, and where it is slower, among the caveats as well.
  for (const [build, places] of [[OURS, 2], [THEIRS, 2], ["ori-release", 3], [RELEASE, 3]] as const) {
    expect(often(new RegExp(`(?<![\\d.,])${read(time(speed.large.figures["run.clock"]!.middle[build]))}`)), build).toBe(places);
  }
});

/** Descriptions of things that everybody who writes Rust has a word for, and that word. */
const DESCRIBED: [RegExp, string][] = [
  [/from checked source to machine code/i, "code generation"],
  [/tables for unwinding/i, "unwind tables"],
  [/methods with a body in a trait/i, "default methods"],
  [/variable number of arguments/i, "variadic"],
  [/matched with what (?:it|they) stands? for/i, "names are resolved"],
  [/\bhand(?:s|ed)? (?:it |them |[ab] )?on\b/i, "to pass on"],
  [/what it rests on/i, "references"],
  [/speaks? against/i, "arguments against, caveats"],
  [/shorter way to machine code/i, "path"],
  [/\bcolours?\b/i, "color"],
  [/profile of its own runs/i, "profile-guided optimization (PGO)"],
  [/most memory that .* held/i, "peak memory"],
];

/** Sentences that were not English, or that said something else than they meant, and what is meant. */
const MISTAKEN: [RegExp, string][] = [
  [/(?:every|each) (?:Rust )?function into one graph/i, "each function into a single graph"],
  [/prints? the same (?:with|as|when)\b/i, "prints the same output"],
  [/\bsince version [\d.]+, it is\b/i, "since version …, it has been"],
  [/\bcalled as for\b/i, "with the options for"],
  [/\bwhichever (?:compiler|of the two)\b/i, "regardless of the compiler, whichever was higher"],
  [/it takes hundreds of both/i, "you only notice it with hundreds of both"],
  [/nothing has shown/i, "we don’t know"],
  [/may get through without one/i, "without an error"],
  [/program(?:s|) that starts? with std, which calls/i, "the standard library’s startup code, which calls"],
  [/has to be shown again/i, "has to be proved again"],
  [/\bversion that rustup installs/i, "rustc in its official build"],
  [/with both compilers/i, "whether Ori or rustc compiled it"],
  [/only generates code that way/i, "uses several threads only to generate code"],
  [/That is [\d.]+ times as long\./, "…, … times as long as …"],
  [/one intermediate form after the other/i, "one intermediate form after another"],
  [/stands at the time that/i, "is placed at its build time"],
  [/the sum is only close/i, "they add up only roughly"],
  [/, of which this program is full/i, "and this program is full of them"],
  [/(?:see|give) other (?:times|figures)/i, "differ, different figures"],
  [/only of use for/i, "only useful for"],
  [/is refused with the reason/i, "Ori refuses it and says why"],
  [/given to others|linked as a whole/i, "that you ship, linked from scratch"],
  [/place then jumps to/i, "with a jump to it from the old address"],
  [/as fast as the front end allows/i, "as far as the front end allows"],
  [/would still take|without its borrow checker|don’t count its|borrow checker out\b/i, "even without that step, rustc would take …, … times as long as Ori"],
  [/Subtract the time|\bstill takes [\d.]+ times/i, "even without that step, rustc would take …, … times as long as Ori"],
  [/error names it|the error names/i, "an error that points at the code that needs the missing feature"],
  [/can differ from the quotient/i, "a factor is what dividing both figures gives"],
  [/that they can be\b/i, "that they are possible"],
  [/takes? this many times as long/i, "both figures, and the factor beside the larger one"],
  [/largest saving is\b/i, "comes from"],
  [/as long in both/i, "the same time in both"],
  [/programs suit\b/i, "were written for"],
  [/\band with them methods/i, "that includes core, so methods … are missing, too"],
  [/nothing of it has|\ba part will be\b/i, "none of it has …, each part will be"],
  [/(?<!\b(?:plan|goal|aim) )\b(?:is|are) to (?!come\b)[a-z]+/i, "will, or: the plan is that"],
  [/patch the program where it lies/i, "patch the executable in place"],
  [/one letter after the other/i, "one letter at a time"],
  [/build is done/i, "finishes"],
  [/the very same arrays/i, "just as they are in memory"],
  [/is only a part of/i, "is only part of"],
  [/wrote them (?:ourselves, and only )?with what/i, "wrote them using only what"],
  [/costs at least/i, "the minimum cost"],
  [/\bcover each other/i, "overlap"],
  [/It’s one machine/i, "only one machine"],
  [/The Ori that was measured ?It/i, "which build of Ori was measured"],
  [/\. Meanwhile, other processes/i, "while the benchmarks ran"],
  [/holds every figure/i, "has every figure"],
  [/take the folder/i, "use the … folder in the repository"],
  [/shares the first of them/i, "shares the first few"],
  [/makes of it/i, "turns it into"],
  [/still has to be measured|hasn’t been measured/i, "we haven’t measured …"],
  [/something may move to/i, "features may move from one to another"],
  [/The goal comes to/i, "that would be"],
  [/know what later versions/i, "doesn’t support anything that later versions added"],
  [/What else it costs/i, "what else gets slower"],
  [/tries whether|gets to its place/i, "checks that, is moved into place"],
  [/that a macro wrote/i, "generated by a macro"],
  [/In CPU time, rustc/, "the gap in CPU time is smaller"],
  [/with other numbers/i, "with different constants in each copy"],
  [/of which they all share|the same in all of them/i, "including a shared module of about … lines"],
  [/\bbound to fail/i, "that always fails"],
  [/pass between its first/i, "takes … from start to finish"],
  [/With those for a/, "with its release options"],
  [/finish within a millisecond|Such a time says/i, "finish in under a millisecond, which is too short to say much"],
  [/must never divide|shows that check like/i, "panics if …, so that check is part of the graph, too"],
  [/back to loop says so/i, "as long as the value on the line back to loop is true"],
  [/what Ori is being built for/i, "the features that Ori exists for"],
  [/goes into a running program/i, "is loaded into a running program"],
  [/No plan says/i, "there is no plan yet for"],
  [/code is, too/i, "which is also where … lives"],
  [/logging in again is enough/i, "log out and back in"],
  [/behaves differently than/i, "doesn’t behave as it does with rustc"],
  [/\bas it is\b(?!,)/i, "unchanged"],
  [/missing without an error|silently missing/i, "what Ori doesn’t tell you"],
  [/what it takes to make one/i, "everything you would need to write one"],
  [/, either, and are adding/i, "we will add this to the benchmarks, too"],
  [/what is saved in/i, "the savings in"],
  [/says how many times as much/i, "“… times” beside a figure means … times the other compiler’s figure"],
  [/belongs to no step|part of any step/i, "isn’t attributed to any step, falls outside the steps"],
  [/\bruns? for [\d.,]+ m?s/i, "takes … to run"],
  [/leaves out those that/i, "skips programs that"],
  [/\bThat is final\b/i, "and there won’t be another"],
  [/\bprograms? gains?\b/i, "builds faster, saves the most time in"],
  [/settled on those letters/i, "we chose A to E"],
  [/\d more like this/i, "… more errors like this"],
  [/work as well\. So do/i, "this version also adds …"],
  [/goal for a build/i, "the goal is to rebuild"],
  [/different approach/i, "it is a different project"],
  [/program does without/i, "doesn’t use"],
  [/code that (?:is never used|nothing uses)/i, "an unsupported feature … only appears in a declaration"],
  [/\bas Cranelift is\b/i, "unlike Cranelift, like Cranelift"],
  [/\bbranches that follow test\b/i, "every later branch checks that number"],
  [/[Nn]othing has to [^.]*, neither\b/, "nothing …, either … or …"],
  [/ for Ori, in the same mode/i, "also in debug mode"],
  [/accounts for \d+% and \d+%/i, "… of the time saved on a small program and … on the large one"],
  [/\bis the first bar\b/i, "the first goal"],
  [/aim is to rebuild after/i, "after …, we aim to rebuild"],
  [/lines, about [\d,]+ of which/i, "each has … lines, including a shared module of about …"],
  [/line, the state edge, sees to|\bsees? to that\b/i, "called the state edge, enforces that order"],
  [/there are no pointers/i, "nodes refer to each other by number, not by pointer"],
  [/, the large one in\b/i, "for the large one, it is"],
  [/the more times as long/i, "a longer line means a larger factor"],
  [/its cache from that/i, "the cache from that build"],
  [/on the account of/i, "belongs to the GitHub organization of"],
  [/How close is that/i, "what is missing for that"],
  [/once that accepts/i, "once its own version accepts"],
];

test("why is it no backend for rustc, like Cranelift? The first page says how much no backend could make faster, and leads to the answer", () => {
  const { steps, figures } = speed.large;
  const whole = figures["compile.clean.clock"]!.middle[THEIRS];
  const backend = ["machine-code", "linking"].map((id) => steps.find((step) => step.id === id)!.values[THEIRS]).reduce((sum, ms) => sum + ms);
  expect(said("/")).toContain(`Unlike Cranelift, Ori isn’t a backend for rustc. When rustc builds the large program in debug mode, ${digits(100 * (1 - backend / whole))}% of the time goes into work that no backend could make any faster.`);
  expect(part("/")).toMatch(/<a href="\/how-it-works\/#why"[^>]*>Why Ori is a compiler of its own<\/a>/);
  // It is what everybody asks first, so it is the first question there, with what speaks against the answer.
  const [first = ""] = part("/how-it-works/", "why").split("<details").slice(1);
  expect(read(`<details${first}`)).toMatch(/^Why isn’t Ori a backend for rustc, like Cranelift\?/);
  expect(read(`<details${first}`)).toMatch(/What Ori does .*Against: .* The alternative .*For: .*Against: /);
});

test("how do I hear that I can use it? The plan and the changelog say where to look, and there is a feed that a reader finds by itself", () => {
  for (const address of ["/roadmap/", "/changelog/"]) {
    expect(said(address), address).toContain("To hear about new versions, watch the releases on GitHub, or subscribe to the changelog’s feed.");
    expect(part(address), address).toMatch(new RegExp(`<a href="${REPOSITORY}/releases"[^>]*>the releases on GitHub</a>, .*?<a href="/changelog\\.xml"[^>]*>the changelog’s feed</a>`, "s"));
  }
  // Whoever has a question reads at the foot what the place is for, and on the page for trying it as well.
  for (const address of pages) expect(text(address), address).toMatch(new RegExp(`<a href="${REPOSITORY}/discussions"[^>]*>Questions and ideas</a>`));
  expect(said("/try/")).toContain("For questions and ideas, there are the discussions on GitHub.");
});

test("in which mode was that? Every sentence that sets a build time of Ori beside one of rustc says it, or the one before it does", () => {
  const compared = /(?:with|for) Ori\b.*(?:with|for) rustc\b|(?:with|for) rustc\b.*(?:with|for) Ori\b/;
  const says = ["/", "/speed/", "/roadmap/"].flatMap((address) => {
    const sentences = said(address).split(/(?<=[a-z\d)]\.) (?=[A-Z“])/);
    return sentences.map((sentence, at) => ({ sentence: `${address}: ${sentence}`, near: `${sentences[at - 1] ?? ""} ${sentence}` }));
  });
  const all = says.filter(({ sentence }) => compared.test(sentence) && /\d m?s\b/.test(sentence));
  expect(all.length).toBeGreaterThan(3);
  expect(all.filter(({ near }) => !/(?:debug|release|same) mode/.test(near)).map(({ sentence }) => sentence)).toEqual([]);
});

test("can I use it? Whoever lands on the page about speed hears what Ori lacks before any figure, in the words of the first page", () => {
  const states = ["/", "/speed/"].map((address) => {
    const [before = "", state = ""] = part(address).split(/(?=<p class="state")/);
    expect(read(before), address).not.toMatch(/\d m?s\b/);
    return read(state.split("</p>")[0]!);
  });
  expect(states[0]).toMatch(/^Ori \d+\.\d+\.\d+ is an experiment for x86-64 Linux\. .* no structs or generics yet\. .* no println! .* Ordinary projects won’t build before 0\.16\.0\.$/);
  expect(states[1]).toBe(`${states[0]!} What works`);
  // What Ori cannot compile is never spoken of as if it only took longer.
  const sentences = said("/speed/").split(/(?<=[a-z\d)]\.) (?=[A-Z“])/).filter((sentence) => /\bgenerics?\b|\bstructs?\b/.test(sentence));
  expect(sentences.length).toBeGreaterThan(2);
  expect(sentences.filter((sentence) => !/\b(?:yet|once)\b/i.test(sentence))).toEqual([]);
});

test("rustc checks borrows on MIR, so where does Ori? Nowhere yet, which stands where MIR falls away, and no answer sounds as if it did", () => {
  const [open = "", why = ""] = said("/how-it-works/").split("Why it is built this way These are the questions");
  expect(open).toMatch(/on which rustc checks borrows\..* What Ori does instead .*? Ori doesn’t check borrows or optimize yet\. Both are planned, on the same graph\. .*What comes last/);
  expect(why).toContain("so later versions can check borrows and optimize on it");
  expect(why).not.toMatch(/\bOri can (?:check borrows|optimize)/);
});

test("what is HIR? Every page that uses the word says it", () => {
  const uses = pages.filter((address) => /\bHIR\b/.test(said(address)));
  expect(uses).toEqual(["/", "/how-it-works/", "/roadmap/", "/speed/"]);
  for (const address of uses) expect(said(address), address).toMatch(/\bHIR, rustc’s simplified form of it\b|\bHIR, THIR and MIR are rustc’s own forms of a program\b/);
});

test("things that have a usual name are called by it", () => {
  const found = pages.flatMap((address) => [...DESCRIBED, ...MISTAKEN].filter(([described]) => described.test(said(address))).map(([, word]) => `${address}: ${word}`));
  expect(found).toEqual([]);
});
