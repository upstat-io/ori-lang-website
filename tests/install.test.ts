/** The script that installs ori, against stand-ins for GitHub, for the machine and for ori itself. */

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { onTestFinished, test, expect } from "vitest";
import { newest } from "../src/data/data.ts";
import { files, text } from "./site.ts";

const NAME = "ori-9.8.7-x86_64-unknown-linux-gnu";
const SCRIPT = text("/install.sh");

/** Hands on the file that an address stands for, or puts it into the folder in which somebody is, and notes the address. */
const CURL = `#!/bin/sh
for address; do :; done
echo "$address" >> "$WORLD/asked"
case $1 in *O) exec > "\${address##*/}" ;; esac
exec cat "$WORLD/web/\${address#https://github.com/upstat-io/ori-lang/releases/}"
`;
const ORI = {
  works: `#!/bin/sh
if [ "$1" = -V ] || [ "$1" = -vV ]; then echo "ori 9.8.7"; else printf '#!/bin/sh\\n' > "$6" && chmod +x "$6"; fi
`,
  "has no libraries": `#!/bin/sh
if [ "$1" = -V ]; then echo "ori 9.8.7"; else echo "error: the libraries of Rust were not found" >&2; exit 1; fi
`,
  "does not run": `#!/bin/sh
echo "libc.so.6: version 'GLIBC_2.34' not found" >&2
exit 1
`,
};

/** A machine with an older ori on it, and a release that it can load. */
class World {
  readonly #root = mkdtempSync(join(tmpdir(), "install-"));
  readonly place = join(this.#root, "me/.local/bin");

  constructor(ori: keyof typeof ORI = "works") {
    onTestFinished(() => rmSync(this.#root, { recursive: true }));
    this.put("bin/curl", CURL);
    this.put("me/.local/bin/ori", "an older one");
    this.put(`made/${NAME}/bin/ori`, ORI[ori]);
    const file = `web/download/v9.8.7/${NAME}.tar.gz`;
    this.put(file, "");
    spawnSync("tar", ["-czf", join(this.#root, file), "-C", join(this.#root, "made"), NAME]);
    const sum = createHash("sha256").update(readFileSync(join(this.#root, file))).digest("hex");
    this.sums(`${sum}  ${NAME}.tar.gz\n`);
  }

  put(name: string, text: string): void {
    const path = join(this.#root, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text, { mode: 0o755 });
  }

  sums(text: string): void {
    for (const release of ["latest/download", "download/v9.8.7"]) this.put(`web/${release}/SHA256SUMS`, text);
  }

  /** What was loaded. */
  asked(): string[] {
    const path = join(this.#root, "asked");
    return existsSync(path) ? readFileSync(path, "utf8").trim().split("\n") : [];
  }

  /** Does what somebody does who pipes the script into a shell. `finds` are folders of this machine that are in PATH too. */
  install(options: string[] = [], finds: string[] = ["me/.local/bin"], script = SCRIPT, shell = "sh"): { said: string; went: boolean } {
    const path = ["bin", ...finds].map((folder) => join(this.#root, folder));
    const env = { WORLD: this.#root, HOME: join(this.#root, "me"), PATH: [...path, "/usr/bin", "/bin"].join(":") };
    const { status, stdout, stderr } = spawnSync(shell, ["-s", "--", ...options], { input: script, env, encoding: "utf8" });
    return { said: (stdout + stderr).replaceAll(this.#root, ""), went: status === 0 };
  }

  /** Types commands into a shell, one after the other, in a home without anything in it. */
  type(commands: string): { said: string; has: string } {
    const home = join(this.#root, "new");
    mkdirSync(join(home, "downloads"), { recursive: true });
    const env = { WORLD: this.#root, HOME: home, PATH: [join(this.#root, "bin"), join(home, ".local/bin"), "/usr/bin", "/bin"].join(":") };
    const { stdout, stderr } = spawnSync("sh", ["-e"], { input: commands, cwd: join(home, "downloads"), env, encoding: "utf8" });
    const place = join(home, ".local/bin/ori");
    return { said: stdout + stderr, has: existsSync(place) ? readFileSync(place, "utf8") : "" };
  }

  installed(): string {
    // Nothing else is left lying there.
    expect(readdirSync(this.place)).toEqual(["ori"]);
    return readFileSync(join(this.place, "ori"), "utf8");
  }
}

test("the newest release takes the place of what was there", () => {
  const world = new World();
  const { said, went } = world.install();
  expect(said).toBe(`Ori is experimental.
Downloading Ori 9.8.7
Installed ori 9.8.7 as /me/.local/bin/ori
It has compiled a first program. What to do next: https://ori-lang.com/try/
`);
  expect(went).toBe(true);
  expect(world.installed()).toBe(ORI.works);
  const releases = "https://github.com/upstat-io/ori-lang/releases";
  expect(world.asked()).toEqual([`${releases}/latest/download/SHA256SUMS`, `${releases}/download/v9.8.7/${NAME}.tar.gz`]);
});

test.for(["9.8.7", "v9.8.7"])("a release can be named, here %s", (version) => {
  const world = new World();
  expect(world.install(["--version", version]).went).toBe(true);
  expect(world.asked()[0]).toBe("https://github.com/upstat-io/ori-lang/releases/download/v9.8.7/SHA256SUMS");
  expect(world.installed()).toBe(ORI.works);
});

/** Shells that people have besides the one that is called `sh`, as far as they are here. */
const SHELLS = ["bash", "dash", "ksh", "zsh"].filter((shell) => spawnSync(shell, ["-c", ":"]).status === 0);

test.for(SHELLS)("%s can run the script as well", (shell) => {
  const world = new World();
  const { said, went } = world.install(["--version", "9.8.7"], undefined, undefined, shell);
  expect(said).toContain("Installed ori 9.8.7 as /me/.local/bin/ori\n");
  expect(went).toBe(true);
  expect(world.installed()).toBe(ORI.works);
  const broken = new World();
  broken.sums(`${"0".repeat(64)}  ${NAME}.tar.gz\n`);
  expect(broken.install(undefined, undefined, undefined, shell).went).toBe(false);
  expect(broken.installed()).toBe("an older one");
});

test("if something is wrong, it says what, and everything stays as it was", () => {
  const refused = (says: string, { ori, change = () => {}, options }: { ori?: keyof typeof ORI; change?: (world: World) => void; options?: string[] }) => {
    const world = new World(ori);
    change(world);
    const { said, went } = world.install(options);
    expect(said).toContain(`error: ${says}`);
    expect(went, says).toBe(false);
    expect(world.installed()).toBe("an older one");
  };
  const releases = "https://github.com/upstat-io/ori-lang/releases";
  const other = `${"0".repeat(64)}  ${NAME}.tar.gz\n`;
  refused(`${NAME}.tar.gz does not match the checksum of the release`, { change: (world) => world.sums(other) });
  refused(`${releases}/latest/download has no program for x86-64 Linux`, { change: (world) => world.sums("<html>Log in first</html>\n") });
  refused("this program does not run here. It needs glibc 2.34 or newer", { ori: "does not run" });
  refused("Ori runs on x86-64 Linux so far, and this is Darwin arm64", { change: (world) => world.put("bin/uname", '#!/bin/sh\n[ "$1" = -s ] && echo Darwin || echo arm64\n') });
  refused(`cannot download ${releases}/download/v1.0.0/SHA256SUMS`, { options: ["--version", "1.0.0"] });
  for (const options of [["--nightly"], ["--version"], ["--version", "1", "2"]]) refused("the only option is --version", { options });
});

test("what is still missing is said at the end", () => {
  const { said, went } = new World("has no libraries").install([], []);
  expect(went).toBe(true);
  expect(said).toContain("error: the libraries of Rust were not found");
  expect(said).toContain("It cannot compile a program here yet. The error above says what it needs\n");
  expect(said).toContain("Your shell does not find it yet. Add /me/.local/bin to your PATH\n");
  const world = new World();
  world.put("other/ori", "");
  expect(world.install([], ["other", "me/.local/bin"]).said).toContain("Your shell finds another one first: /other/ori\n");
});

test("a script that was cut off on its way does nothing", () => {
  const world = new World();
  const lines = [...SCRIPT.matchAll(/\n/g)].map(({ index }) => index);
  const end = SCRIPT.trimEnd().length;
  for (const length of [...lines.filter((at) => at < end), ...Array.from({ length: end - lines.at(-2)! }, (_, back) => end - 1 - back)]) {
    world.install([], [], SCRIPT.slice(0, length));
    expect(world.asked(), `after ${length} characters`).toEqual([]);
  }
  expect(world.installed()).toBe("an older one");
});

test("whoever installs ori without the script has it where the script puts it, and the shell finds it", () => {
  const block = text("/try/").split("Install Ori without the script")[1]!.match(/<pre class="commands"[^>]*>(.*?)<\/pre>/s)![1]!;
  const commands = block.replace(/<[^>]*>/g, "").replaceAll(newest.id, "9.8.7");
  expect(commands.trim().split("\n").at(-1)).toBe("ori -vV");
  const { said, has } = new World().type(commands);
  expect(said).toBe(`${NAME}.tar.gz: OK\nori 9.8.7\n`);
  expect(has).toBe(ORI.works);
  const wrong = new World();
  wrong.sums(`${"0".repeat(64)}  ${NAME}.tar.gz\n`);
  expect(wrong.type(commands).has).toBe("");
  const page = text("/try/").replace(/<[^>]*>/g, "").replace(/\s+/g, " ");
  expect(page).toContain("If your shell can’t find ori, log out and back in.");
});

test("the script asks for the same system as the page about it", () => {
  expect(files.get("/install.sh")!.type).toBe("text/x-sh");
  for (const needed of ["glibc 2.34 or newer", "x86-64 Linux", "https://github.com/upstat-io/ori-lang"]) {
    expect(SCRIPT).toContain(needed);
    expect(text("/try/").replace(/<[^>]*>/g, "")).toContain(needed);
  }
});
