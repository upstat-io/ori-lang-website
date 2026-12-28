/**
 * Finds places on a line for things that are tied to each other, so that the ties are as short as possible: the network
 * simplex method, as Gansner, Koutsofios, North and Vo use it to draw graphs. The answer is exact, so whatever can be
 * straight in a drawing is straight.
 */

/** `to` lies at least so far behind `from`. Whatever is more than that costs its weight. */
export interface Tie {
  from: number;
  to: number;
  least: number;
  weight: number;
}

/** The ties must not lead in a circle, and they have to hold everything together. */
export function tight(count: number, ties: Tie[]): number[] {
  const at = furthest(count, ties);
  const slack = ({ from, to, least }: Tie): number => at[to]! - at[from]! - least;
  const tree = spanning(at, ties, slack);
  for (let leaves = pulled(count, tree, ties); leaves; leaves = pulled(count, tree, ties)) {
    const ahead = side(count, tree, leaves);
    const back = ties.filter(({ from, to }) => ahead[from] && !ahead[to]);
    const enters = back.reduce((least, tie) => (slack(tie) < slack(least) ? tie : least));
    const moves = slack(enters);
    tree.splice(tree.indexOf(leaves), 1);
    tree.push(enters);
    ahead.forEach((is, one) => (at[one]! += is ? moves : 0));
  }
  const first = Math.min(...at);
  return at.map((place) => place - first);
}

/** Everything stands as far to the front as its ties allow. */
function furthest(count: number, ties: Tie[]): number[] {
  const at = Array.from({ length: count }, () => 0);
  for (let moved = true; moved; ) {
    moved = false;
    for (const { from, to, least } of ties) {
      if (at[to]! >= at[from]! + least) continue;
      at[to] = at[from]! + least;
      moved = true;
    }
  }
  return at;
}

/** Moves things until ties without any slack hold all of them together, and returns those ties. */
function spanning(at: number[], ties: Tie[], slack: (tie: Tie) => number): Tie[] {
  const held = at.map((_, one) => one === 0);
  const tree: Tie[] = [];
  while (tree.length < at.length - 1) {
    const edge = ties.filter(({ from, to }) => held[from] !== held[to]);
    const next = edge.reduce((least, tie) => (slack(tie) < slack(least) ? tie : least));
    const moves = held[next.from] ? slack(next) : -slack(next);
    held.forEach((is, one) => (at[one]! += is ? moves : 0));
    held[next.from] = held[next.to] = true;
    tree.push(next);
  }
  return tree;
}

/** A tie of the tree that would make all of them shorter together if it became longer. */
function pulled(count: number, tree: Tie[], ties: Tie[]): Tie | undefined {
  return tree.find((tie) => {
    const ahead = side(count, tree, tie);
    const pull = ties.reduce((sum, { from, to, weight }) => sum + (ahead[from] === ahead[to] ? 0 : ahead[to] ? weight : -weight), 0);
    return pull < -1e-9;
  });
}

/** What the tree holds together at the far end of a tie, if that one is cut. */
function side(count: number, tree: Tie[], cut: Tie): boolean[] {
  const ahead = Array.from({ length: count }, (_, one) => one === cut.to);
  for (let grown = true; grown; ) {
    grown = false;
    for (const tie of tree) {
      if (tie === cut || ahead[tie.from] === ahead[tie.to]) continue;
      ahead[tie.from] = ahead[tie.to] = grown = true;
    }
  }
  return ahead;
}
