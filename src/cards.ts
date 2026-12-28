/** The pictures that stand beside a link to the site wherever somebody shares one. They show what the pages show, so each build makes them anew. */

import { rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { AstroIntegration } from "astro";
import type { Page } from "playwright-core";
import { Site, built } from "./built.ts";
import { CARD } from "./places.ts";

/** Where the pages lie that are only built to have their picture taken. */
const CARDS = "/cards/";

/** What a picture lacks: a time says nothing about a compiler that hardly anybody can use yet, and what does not fit is not seen. */
export function lacks(says: string, outside: string[]): string[] {
  const isAlone = /\d\s?m?s\b/.test(says) && !/\bexperimental\b/i.test(says);
  return [...(isAlone ? ["that this is experimental"] : []), ...outside.map((what) => `room for ${what}`)];
}

/** What of a page lies outside of its picture, at least in part. */
const outside = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll("body *")]
      .filter((one) => one.checkVisibility() && (one instanceof SVGPathElement || one.children.length === 0))
      .filter((one) => {
        const { left, top, right, bottom } = one.getBoundingClientRect();
        return left < 0 || top < 0 || right > innerWidth || bottom > innerHeight;
      })
      .map((one) => `<${one.tagName.toLowerCase()}> ${one.textContent.trim()}`.trim()),
  );

export const cards = (): AstroIntegration => ({
  name: "cards",
  hooks: {
    "astro:build:done": async ({ dir }) => {
      const files = built(fileURLToPath(dir));
      const site = await Site.open(files);
      try {
        for (const address of [...files.keys()].filter((address) => address.startsWith(CARDS))) {
          const path = fileURLToPath(new URL(`.${address.slice(0, -1)}.png`, dir));
          const lacking = await site.on(address, async (page) => (await page.screenshot({ path }), lacks(await page.evaluate(() => document.body.innerText), await outside(page))), CARD);
          if (lacking.length > 0) throw new Error(`the picture ${address} lacks ${lacking.join(", ")}`);
          await rm(new URL(`.${address}`, dir), { recursive: true });
        }
      } finally {
        await site.close();
      }
      if (site.missing.length > 0) throw new Error(`the pictures lack ${site.missing.join(", ")}`);
    },
  },
});
