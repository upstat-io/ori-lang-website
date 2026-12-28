/** The language that had this name before. */

/** Its last version. All of them are called after the day on which they came out. */
export const LAST = "v2026.04.26.1-alpha";

export const month = (day: string): string => new Date(day).toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" });
export const ended = month(LAST.slice(1, 11).replaceAll(".", "-"));
