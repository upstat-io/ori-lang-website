import { defineConfig } from "astro/config";
import { cards } from "./src/cards.ts";
import { ADDRESS } from "./src/places.ts";

/** Where the site about the language that had this name before kept its pages. Whoever follows an old link hears what became of it. */
const OLD = ["blog", "docs", "guide", "journeys", "playground", "proposals", "tutorial"];

export default defineConfig({
  site: ADDRESS,
  trailingSlash: "always",
  devToolbar: { enabled: false },
  compressHTML: true,
  markdown: { syntaxHighlight: false },
  integrations: [cards()],
  redirects: Object.fromEntries(OLD.map((name) => [`/${name}/`, "/old-ori/"])),
});
