/** Where a value stands on a scale on which every step multiplies: the same way is always the same factor. */

export interface Scale {
  from: number;
  to: number;
  /** How long the scale is. */
  long: number;
}

export const place = ({ from, to, long }: Scale, value: number): number => (Math.log(value / from) / Math.log(to / from)) * long;
