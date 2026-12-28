/** The site as it was built: its files by the address under which they are served, and a browser without a window that gets them there. */

import "./temporary.ts";
import { readdirSync, readFileSync } from "node:fs";
import { extname } from "node:path";
import { type Browser, type Page, type Route, chromium } from "playwright-core";
import { ADDRESS } from "./places.ts";

export const TYPES: Record<string, string> = {
  ".css": "text/css",
  ".html": "text/html; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".sh": "text/x-sh",
  ".svg": "image/svg+xml",
  ".txt": "text/plain",
  ".woff2": "font/woff2",
  ".xml": "application/xml",
};

export type Files = ReadonlyMap<string, { type: string | undefined; body: Buffer }>;

/** Everything in a folder. A page has the address of the folder in which it lies. */
export const built = (folder: string): Files =>
  new Map(
    readdirSync(folder, { recursive: true, encoding: "utf8", withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => `${entry.parentPath}/${entry.name}`)
      .map((path) => [path.slice(folder.length).replace(/^\/*/, "/").replace(/\/index\.html$/, "/"), { type: TYPES[extname(path)], body: readFileSync(path) }]),
  );

const NO_BROWSER = "no browser starts. `pnpm exec playwright-core install --only-shell chromium` brings the one that is needed";
/** Many times what a page takes, since the machine can be busy with other things. One that hangs still ends. */
const LONGEST = 120_000;

export const DESK = { width: 1280, height: 800 };

export class Site {
  readonly #files: Files;
  readonly #browser: Browser;
  /** What pages have asked for that is not here. */
  readonly missing: string[] = [];

  private constructor(files: Files, browser: Browser) {
    this.#files = files;
    this.#browser = browser;
  }

  static async open(files: Files): Promise<Site> {
    const browser = chromium.launch({ args: ["--disable-gpu"] });
    return new Site(files, await browser.catch((cause) => Promise.reject(new Error(NO_BROWSER, { cause }))));
  }

  close(): Promise<void> {
    return this.#browser.close();
  }

  /** Opens a page on which nothing moves, hands it on, and closes it. */
  async on<Found>(address: string, look: (page: Page) => Promise<Found>, viewport = DESK): Promise<Found> {
    const context = await this.#browser.newContext({ viewport, reducedMotion: "reduce" });
    context.setDefaultTimeout(LONGEST);
    try {
      await context.route("**/*", (route) => this.#answer(route));
      const page = await context.newPage();
      await page.goto(ADDRESS + address, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      return await look(page);
    } finally {
      await context.close();
    }
  }

  /** Nothing is ever asked of anybody else. */
  #answer(route: Route): Promise<void> {
    const { origin, pathname } = new URL(route.request().url());
    const file = origin === ADDRESS ? this.#files.get(pathname) : undefined;
    if (file) return route.fulfill({ status: 200, contentType: file.type ?? "application/octet-stream", body: file.body });
    this.missing.push(route.request().url());
    return route.abort();
  }
}
