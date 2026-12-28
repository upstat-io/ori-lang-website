/** The two typefaces: one for whatever is code or is read like code, and one for what is said about it. */

import code from "@fontsource-variable/martian-mono/files/martian-mono-latin-wdth-normal.woff2?url";
import text from "@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2?url";

const face = (name: string, src: string, more: string): string => `@font-face{font-family:"${name}";src:${src};${more}}`;
const arrives = (name: string, file: string, more: string): string => face(name, `url("${file}") format("woff2")`, `${more};font-display:swap`);

/** A typeface of ours: how far its letters reach above and below their line, if one of them is 1 high. */
interface Ours {
  name: string;
  above: number;
  below: number;
}
const CODE: Ours = { name: "Martian Mono", above: 1, below: 0.2 };
const TEXT: Ours = { name: "Source Serif 4", above: 1.036, below: 0.335 };

/**
 * Until one of ours has arrived, a typeface that the machine has stands in for it: the first one of these that is there. Its letters
 * become so many times larger that as many of them fit into a line as later on, and the lines are as high as later on. So the letters
 * change, and nothing moves. The sizes hold for the text of this site, and the tests compare them with the typefaces themselves.
 */
const until = (ours: Ours, named: string, larger: number, which: string, has: readonly string[]): string => {
  const percent = (part: number): string => `${(100 * part).toFixed(1)}%`;
  const size = `size-adjust:${percent(larger)};ascent-override:${percent(ours.above / larger)};descent-override:${percent(ours.below / larger)};line-gap-override:0%`;
  return face(`${ours.name} ${named}`, has.map((one) => `local("${one}")`).join(), `${which};${size}`);
};

/** Each has a name for people and one for programs, and browsers differ in which of them they go by. In all of these, a letter is 0.6 wide. */
const SAME_WIDTH = ["Menlo", "Menlo-Regular", "DejaVu Sans Mono", "DejaVuSansMono", "Courier New", "CourierNewPSMT", "Liberation Mono", "LiberationMono", "Noto Sans Mono", "NotoSansMono-Regular", "Droid Sans Mono", "DroidSansMono"];
/** How wide a letter of ours is in each of the widths that the pages use, in percent of the ordinary one. */
const WIDTHS = [[75, 0.6], [87.5, 0.65], [100, 0.7]] as const;

export const files = [code, text];
export const faces = [
  arrives(CODE.name, code, "font-weight:100 800;font-stretch:75% 112.5%"),
  arrives(TEXT.name, text, "font-weight:200 900"),
  ...WIDTHS.map(([stretch, wide]) => until(CODE, "at first", wide / 0.6, `font-weight:100 800;font-stretch:${stretch}%`, SAME_WIDTH)),
  // Liberation Serif was made with the widths of Times New Roman, for machines that lack that one. Phones with Android have neither.
  until(TEXT, "at first", 1.168, "font-weight:400", ["Times New Roman", "TimesNewRomanPSMT", "Liberation Serif", "LiberationSerif"]),
  until(TEXT, "at first", 1.118, "font-weight:600", ["Times New Roman Bold", "TimesNewRomanPS-BoldMT", "Liberation Serif Bold", "LiberationSerif-Bold"]),
  until(TEXT, "on Android", 0.993, "font-weight:400", ["Noto Serif", "Noto Serif Regular", "NotoSerif-Regular", "NotoSerif"]),
  until(TEXT, "on Android", 0.95, "font-weight:600", ["Noto Serif Bold", "NotoSerif-Bold"]),
].join("");
