/** What every workflow has to keep to, so that somebody else's change or action gets no further than it has to. */

import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

const folder = new URL("../.github/workflows/", import.meta.url);
const workflows = readdirSync(folder).map((name) => ({ name, text: readFileSync(new URL(name, folder), "utf8") }));

test.for(workflows)("$name has only the rights that it needs, and says which", ({ text }) => {
  const top = text.split("\njobs:\n")[0]!;
  expect(top).toMatch(/\npermissions: \{\}\n|\npermissions:\n {2}contents: read\n(?! )/);
  expect(text).not.toContain("pull_request_target");
  expect(text.match(/persist-credentials: false/g)).toHaveLength(text.match(/uses: actions\/checkout@/g)!.length);
});

test.for(workflows)("whatever $name takes from others is pinned to a commit", ({ text }) => {
  const used = [...text.matchAll(/uses: (.*)/g)].map(([, used]) => used!);
  expect(used.length).toBeGreaterThan(0);
  expect(used.filter((one) => !/^[\w./-]+@[0-9a-f]{40} # v[\d.]+$/.test(one))).toEqual([]);
});

test.for(workflows)("$name puts nothing from outside into a command", ({ text }) => {
  // The name of a branch can hold a command. As a value it stays a name.
  const values = /^\s*(?!run:)[\w-]+: .*\$\{\{/;
  expect(text.split("\n").filter((line) => line.includes("${{") && !values.test(line))).toEqual([]);
});
