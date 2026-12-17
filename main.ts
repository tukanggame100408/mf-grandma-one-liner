#!/usr/bin/env node
/**
 * make.fun — Grandma's Funniest One-Liner
 *
 * Writes the fixed entry text to /output/entry.txt.
 *
 * Scorer contract:
 *   - UTF-8 text file at /output/entry.txt
 *   - 1..120 characters inclusive
 *   - not whitespace-only
 *
 * The entry string below is FIXED. Do not reword, reflow, or "improve" it —
 * only the plumbing around it may change.
 */

// Runtime is Node 24 with native type-stripping. This repo deliberately commits
// no tsconfig / package.json / @types/node (no extra files allowed), so the few
// Node globals in use are declared locally and the module imports are ignored by
// the type checker — runtime resolution is unaffected.
// @ts-ignore -- node:fs resolves at runtime; types are not shipped in-repo
import { mkdirSync, writeFileSync, readFileSync, statSync, rmSync } from "node:fs";
// @ts-ignore -- node:path resolves at runtime; types are not shipped in-repo
import { dirname } from "node:path";

declare const process: {
  stdout: { write(chunk: string): void };
  stderr: { write(chunk: string): void };
  exit(code?: number): never;
};
declare const Buffer: {
  byteLength(value: string, encoding?: string): number;
};

// --- Fixed competition entry -------------------------------------------------
const ENTRY =
  "Grandma: Hello dear. I saw your face on the internet. Why are you so thin? Call me. P.S. How do I delete this message.";

// --- Output target -----------------------------------------------------------
const OUTPUT_PATH = "/output/entry.txt";

const MIN_CHARS = 1;
const MAX_CHARS = 120;

// --- Validation --------------------------------------------------------------
// Count by code point, not UTF-16 units: a surrogate pair is one visible
// character to the scorer but length 2 in JS. This entry is pure ASCII, but
// the guard must stay correct if the text is ever swapped.
function charCount(value: string): number {
  return [...value].length;
}

function validate(value: string): void {
  const length = charCount(value);

  if (length < MIN_CHARS) {
    throw new Error(`entry too short: ${length} chars (min ${MIN_CHARS})`);
  }
  if (length > MAX_CHARS) {
    throw new Error(`entry too long: ${length} chars (max ${MAX_CHARS})`);
  }
  if (value.trim().length === 0) {
    throw new Error("entry is whitespace-only");
  }
}

// --- Write -------------------------------------------------------------------
function writeEntry(value: string, target: string): void {
  // 0o755 so any scorer process — not only the writer's uid — can read it.
  mkdirSync(dirname(target), { recursive: true, mode: 0o755 });
  writeFileSync(target, value, { encoding: "utf8", flag: "w" });
}

// --- Verify ------------------------------------------------------------------
// Read the file back and assert byte-for-byte equality. A write that silently
// drops a trailing character still "succeeds" at the syscall level, so the
// contract is only met once the on-disk bytes match the fixed entry.
function verify(target: string, expected: string): void {
  // Byte-size gate: cheap, and it catches truncation before the content
  // comparison allocates anything.
  const expectedBytes = Buffer.byteLength(expected, "utf8");
  const actualBytes = statSync(target).size;

  if (actualBytes !== expectedBytes) {
    throw new Error(
      `size mismatch at ${target}: expected ${expectedBytes} bytes, got ${actualBytes}`,
    );
  }

  const actual = readFileSync(target, "utf8");

  if (actual !== expected) {
    throw new Error(
      `readback mismatch at ${target}: wrote ${expected.length} chars, read ${actual.length}`,
    );
  }
}

// --- Main --------------------------------------------------------------------
function main(): void {
  validate(ENTRY);
  writeEntry(ENTRY, OUTPUT_PATH);
  verify(OUTPUT_PATH, ENTRY);

  process.stdout.write(
    `wrote ${OUTPUT_PATH} (${charCount(ENTRY)} chars, ${Buffer.byteLength(ENTRY, "utf8")} bytes)\n`,
  );
}

try {
  main();
} catch (error) {
  // Leave no half-written artifact behind on failure.
  try {
    rmSync(OUTPUT_PATH, { force: true });
  } catch {
    /* best effort */
  }
  process.stderr.write(`${(error as Error).message}\n`);
  process.exit(1);
}
