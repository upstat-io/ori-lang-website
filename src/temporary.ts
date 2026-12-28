/**
 * What only lives as long as a browser or a test, such as a profile, stays out of the system's own folder for that. A browser asks for the
 * folder as soon as it is imported, so this has to be imported before.
 */

import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const temporary = fileURLToPath(new URL("../node_modules/.tmp/", import.meta.url));
mkdirSync(temporary, { recursive: true });
process.env["TMPDIR"] = temporary;
