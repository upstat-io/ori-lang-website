import type { APIRoute } from "astro";
import { speed } from "../data/data.ts";

/** All figures, for whoever wants to work with them. */
export const GET: APIRoute = () => new Response(JSON.stringify(speed), { headers: { "Content-Type": "application/json" } });
