import { defineCollection } from "astro:content";
import { z } from "astro/zod";
import { versions } from "./data/data.ts";
import { block, code } from "./words.ts";

const unescaped = (html: string): string =>
  html.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&amp;", "&");

/** A block with a function in it is a program, and any other one holds commands. */
const shown = (html: string): string => {
  const text = unescaped(html).trimEnd();
  return block(text, /\bfn\b/.test(text) ? "rust" : "commands");
};

/** How the paragraph begins that stands above a list of what works, or above one of what does not. */
const SIGNS = new Map([
  ["What works.", "plus"],
  ["What does not work yet.", "minus"],
  ["And there are things that Ori doesn", "minus"],
]);

/** A list with the signs of what the paragraph above it is about. */
const signed = (above: string, list: string): string => {
  const [, sign = ""] = [...SIGNS].find(([begins]) => above.replace(/^<p>(?:<strong>)?/, "").startsWith(begins)) ?? [];
  return `${above}${list}<ul class="${`signs ${sign}`.trim()}">`;
};

/** What Markdown cannot say. */
const finished = (html: string): string =>
  html
    .replace(/(<p>(?:(?!<\/p>).)*<\/p>)(\s*)<ul>/gs, (_, above: string, between: string) => signed(above, between))
    // It knows no table without a head over its first column. An empty one would be read out as if it said something.
    .replace(/<th([^>]*)><\/th>/g, "<td$1></td>")
    .replace(/<th(?=[ >])/g, '<th scope="col"')
    .replace(/<code>([^<]*)<\/code>(?!<\/pre>)/g, (_, html: string) => code(unescaped(html)))
    .replace(/<pre[^>]*><code[^>]*>([^<]*)<\/code><\/pre>/g, (_, html: string) => shown(html))
    // A figure stays on one line with its unit, and so does the name of the machine.
    .replace(/(\d) (?=(?:ms|s|KB|MB|times|cores)\b)/g, "$1\u00a0")
    .replaceAll("x86-64", '<span class="whole">x86-64</span>');

/** The notes of every version, turned from Markdown into HTML. */
const notes = defineCollection({
  loader: {
    name: "versions",
    async load({ store, renderMarkdown }) {
      store.clear();
      for (const { id, notes } of versions) {
        const { html } = await renderMarkdown(notes);
        store.set({ id, data: {}, rendered: { html: finished(html) } });
      }
    },
  },
  schema: z.object({}),
});

export const collections = { notes };
