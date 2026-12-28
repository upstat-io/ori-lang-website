/** The colours of registers: whoever reads the machine code beside the source has to find each variable where it really is. */

import { expect, test } from "vitest";
import { type Instruction, picture, pictures } from "../src/data/data.ts";
import { follow, registers } from "../src/graph/registers.ts";

const { graph } = picture("fibonacci");
/** Each instruction as text, in which a register has its variable behind it. */
const said = (code: Instruction[]) =>
  registers(graph, code).map((pieces) => pieces.map(({ text, variable }) => (variable ? `${text}=${variable}` : text)).join(""));

/** One way to compile fibonacci. */
const CODE: Instruction[] = [
  { at: 0, text: "xor esi, esi" },
  { at: 2, text: "mov r8d, edi" },
  { at: 5, text: "mov edi, 0x1" },
  { at: 10, text: "test r8d, r8d" },
  { at: 13, text: "jbe", to: 36 },
  { at: 15, text: "add esi, edi" },
  { at: 17, text: "mov r9d, r8d" },
  { at: 20, text: "sub r9d, 0x1" },
  { at: 24, text: "mov r8d, r9d" },
  { at: 27, text: "mov rax, rsi" },
  { at: 30, text: "mov esi, edi" },
  { at: 32, text: "mov edi, eax" },
  { at: 34, text: "jmp", to: 10 },
  { at: 36, text: "mov eax, esi" },
  { at: 38, text: "ret" },
];

test("a register has the variable that it holds, read before it is written", () => {
  expect(said(CODE)).toEqual([
    "xor esi=a, esi=a",
    "mov r8d=n, edi=n",
    "mov edi=b, 0x1",
    "test r8d=n, r8d=n",
    "jbe",
    "add esi=a, edi=b",
    "mov r9d=n, r8d=n",
    "sub r9d=n, 0x1",
    "mov r8d=n, r9d=n",
    "mov rax=next, rsi=next",
    "mov esi=a, edi=b",
    "mov edi=b, eax=next",
    "jmp",
    "mov eax=a, esi=a",
    "ret",
  ]);
});

test("each instruction says which value it leaves in which register", () => {
  const { graph } = picture("combine");
  const code = ["mov r8d, edx", "imul edi, esi", "imul r8d, ecx", "add edi, r8d", "mov eax, edi", "ret"].map((text, at) => ({ at, text }));
  const by = (op: string) => graph.nodes.filter((node) => node.op === op).map(({ outputs }) => outputs[0]);
  const [first, second] = by("mul");
  const [sum] = by("add");
  const given = graph.regions[0]!.args[2];
  expect(follow(graph, code).map(({ to, gives }) => [to, gives])).toEqual([["r8", given], ["di", first], ["r8", second], ["di", sum], ["a", sum], [undefined, undefined]]);
});

test("behind an instruction that nobody here knows, a register has no variable", () => {
  const [first, second, ...rest] = CODE;
  const said_then = said([first!, { at: 2, text: "xchg esi, edi" }, ...rest.slice(1, 2)]);
  expect(second!.text).not.toContain("xchg");
  expect(said_then).toEqual(["xor esi=a, esi=a", "xchg esi=a, edi=n", "test r8d, r8d"]);
});

test("where two ways meet, only what is the same on both is known", () => {
  const code: Instruction[] = [
    { at: 0, text: "mov eax, edi" },
    { at: 2, text: "test edi, edi" },
    { at: 4, text: "je", to: 8 },
    { at: 6, text: "mov eax, 0x7" },
    { at: 8, text: "test eax, edi" },
  ];
  expect(said(code).at(-1)).toBe("test eax, edi=n");
});

test.for(pictures)("no register of $name has a name that is not a variable of it", ({ graph, machine }) => {
  const names = new Set(graph.values.flatMap(({ names }) => names ?? []));
  const pieces = registers(graph, machine);
  expect(pieces.map((pieces) => pieces.map(({ text }) => text).join(""))).toEqual(machine.map(({ text }) => text));
  expect(pieces.flat().filter(({ variable }) => variable !== undefined && !names.has(variable))).toEqual([]);
});

test("in the first picture, every variable is found again in the machine code", () => {
  const { graph, machine } = picture("fibonacci");
  const found = new Set(registers(graph, machine).flat().flatMap(({ variable }) => variable ?? []));
  expect([...found].toSorted()).toEqual(["a", "b", "n", "next"]);
});
