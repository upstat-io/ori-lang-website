import type { APIRoute } from "astro";
import script from "../install.sh?raw";

/** What `curl https://ori-lang.com/install.sh | sh` runs. */
export const GET: APIRoute = () => new Response(script, { headers: { "Content-Type": "text/x-sh" } });
