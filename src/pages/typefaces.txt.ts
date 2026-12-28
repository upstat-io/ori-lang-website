import type { APIRoute } from "astro";
import code from "@fontsource-variable/martian-mono/LICENSE?raw";
import text from "@fontsource-variable/source-serif-4/LICENSE?raw";

/** Whoever hands the typefaces on has to hand on their licence as well, and every visitor gets them. */
export const GET: APIRoute = () => {
  const parts = Object.entries({ "Martian Mono": code, "Source Serif 4": text }).map(([name, licence]) => `${name}\n\n${licence.trim()}`);
  return new Response(`${parts.join(`\n\n${"=".repeat(60)}\n\n`)}\n`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
