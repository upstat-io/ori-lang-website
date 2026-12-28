import "./src/temporary.ts";
import { defineConfig } from "vitest/config";

/** Many times what the longest test takes, since the machine can be busy with other things. One that hangs still ends. */
const LONGEST = 120_000;

export default defineConfig({
  test: {
    include: ["tests/*.test.ts"],
    maxWorkers: 2,
    testTimeout: LONGEST,
    hookTimeout: LONGEST,
  },
});
