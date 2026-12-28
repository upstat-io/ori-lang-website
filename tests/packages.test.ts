/** What the website is built with. */

import { readFileSync, readdirSync } from "node:fs";
import { expect, test } from "vitest";
import { isBefore } from "../src/data/data.ts";

const at = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

/** Every package that is installed, with its version. Most are named twice: once with where they come from, once with what they need. */
const installed = [...at("pnpm-lock.yaml").matchAll(/^ {2}'?(@?[^@\s']+)@(\d[^:'(\s]*)/gm)].map(([, name, version]) => ({
  name: name!,
  version: version!,
}));

/**
 * The first versions in which a known weakness is mended, and where one can read about it. `pnpm audit` finds new ones. This holds without
 * a network that none of these comes back, also when a package that others bring asks for an older one again.
 */
const MENDED = [
  { name: "astro", version: "7.4.7", weakness: "GHSA-r3h5-4585-7x3w" },
  { name: "css-what", version: "8.1.0", weakness: "GHSA-4x64-245j-54h4" },
  { name: "domutils", version: "4.1.0", weakness: "GHSA-42h4-gpjh-8xhf" },
];

test.for(MENDED)("$name is only there in versions without $weakness", ({ name, version }) => {
  const versions = installed.filter((one) => one.name === name).map((one) => one.version);
  expect(versions.length).toBeGreaterThan(0);
  expect(versions.filter((one) => isBefore(one, version))).toEqual([]);
});

test("the workflows run on one version of Node, and the types are those of the same major one", () => {
  const folder = ".github/workflows/";
  const asked = readdirSync(new URL(`../${folder}`, import.meta.url)).flatMap((name) => at(folder + name).match(/(?<=node-version: )\S+/g) ?? []);
  expect(new Set(asked).size).toBe(1);
  const { devDependencies } = JSON.parse(at("package.json")) as { devDependencies: Record<string, string> };
  expect(devDependencies["@types/node"]!.split(".")[0]).toBe(asked[0]!.split(".")[0]);
});
