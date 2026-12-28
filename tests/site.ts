/** The site as it was built. */

import { fileURLToPath } from "node:url";
import { TYPES, built } from "../src/built.ts";

export const files = built(fileURLToPath(new URL("../dist", import.meta.url)));
export const text = (address: string): string => files.get(address)!.body.toString();

const html = [...files].filter(([, { type }]) => type === TYPES[".html"]).map(([address]) => address);
const leads = (address: string) => text(address).includes('http-equiv="refresh"');

/** The pages that people read, and those that only lead to another one. */
export const pages = html.filter((address) => !leads(address)).toSorted();
export const old = html.filter(leads).toSorted();
