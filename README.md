# ori-lang.com

This is the website of [Ori](https://github.com/upstat-io/ori-lang), a compiler for Rust. **Ori is an experimental project only.** It is built with
[Astro](https://astro.build) into plain pages without a script.

With [Node](https://nodejs.org) 22.18 or newer:

```sh
corepack enable pnpm
pnpm install
pnpm exec playwright-core install --only-shell chromium
pnpm dev
```

`pnpm build` builds the site into `dist`, `pnpm serve` shows it at <http://127.0.0.1:8741/>, and `pnpm test` builds it and looks at
every page, on a phone, on a desk and on paper. Building and testing need the browser that the third line brings: the
pictures beside a shared link are photographs of pages.

Whatever changes from version to version stands in `src/data`: figures, plans, examples and graphs. Programs write these files
whenever a version of Ori comes out, so a change by hand is gone with the next one. The examples come from the folder
`examples` in the repository of Ori.

Every version is one commit here as well. How a change gets in is said
[there](https://github.com/upstat-io/ori-lang/blob/main/CONTRIBUTING.md). What the site was before Ori became a compiler for
Rust lies on the branch `old_ori`.

The licence is [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), whichever suits you. The typefaces have
[one of their own](https://ori-lang.com/typefaces.txt).
