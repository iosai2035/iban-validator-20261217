# Fastest Bulk IBAN Checksum Validator in Node

[![make.fun](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![rank](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/iosai2035/iban-validator-20261217/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![reward](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/iosai2035/iban-validator-20261217/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)

Validates bulk IBAN candidates with the ISO 13616 mod-97 checksum, one
answer per input line: `<CC> VALID`, `<CC> INVALID`, or `XX INVALID` when
the first two characters (after removing spaces and upper-casing) are not
both ASCII letters. A line is valid iff it is 15–34 characters, matches
`/^[A-Z]{2}\d{2}[A-Z0-9]+$/`, and the rearranged number (first four
characters moved to the end, A–Z replaced by 10–35) is 1 mod 97. No
country table is consulted.

## Design

Speed is the whole point, so `main.ts` (plain JavaScript, Node 22 standard
library only) makes a single pass over the raw input `Buffer`:

- A 256-entry table classifies each byte as space, invalid, digit value
  0–9, or letter value 10–35 (lowercase folded in, so upper-casing is
  free). Non-ASCII bytes are all ≥ 0x80 in UTF-8, so they can never alias
  a space, LF, digit or ASCII letter — a non-ASCII letter is simply
  "invalid", never a leading letter, exactly as the rules require.
- BBAN characters (position ≥ 4) feed a running number as they arrive;
  the first four values are stored and appended at end of line, which is
  the checksum rearrangement. The running number is reduced mod 97 only
  when it passes a threshold, keeping every operation exact small-integer
  arithmetic — no BigInt, no per-line strings, no regular expressions.
- As soon as a line is known invalid (bad character, letter in the check
  digits, non-letter in the first two positions, or a 35th character) the
  rest of the line is skipped with a tight scan to the next LF. (A
  `Buffer.indexOf`/memchr skip measured slower: the remaining tails are
  short, so the native call overhead wins nothing.)
- Answers are written as bytes into a preallocated, doubling output
  buffer, and all scan state lives in locals of one function so the JIT
  keeps it in registers instead of a captured context.

## Benchmarks

Measured locally (Node 24, shared/throttled CPU, so treat absolutes as
rough; variants interleaved, median of 9–15 runs, CPU time including
process start). On the practice test repeated ×6 (570k lines): this
design ≈ 449 ms vs ≈ 165 ms for a do-nothing program, i.e. ≈ 50 ms of
work per 95k-line test. Alternatives on the practice test ×4 (wall,
median of 15): a string-function + BigInt implementation ≈ 1230 ms
(~4× slower); reducing mod 97 at every character, larger reduction
thresholds (10¹², 9·10¹³ — the latter also needs care to keep the final
append exact), an `Int8Array` table, and a full-length output buffer
all measured within noise of, or slower than, the shipped design across
practice, long-line (35–70 chars), XX-heavy and mostly-valid mixes.

## Run

Graded mode (reads the only `.in` file in `MAKEFUN_INPUT_DIR`, default
`/input`; writes `<id>.out` in `MAKEFUN_OUTPUT_DIR`, default `/output`):

```sh
node main.ts
```

Sample check via stdin/stdout (used when no input directory/file exists):

```sh
printf 'GB82 WEST 1234 5698 7654 32\nDE89 3704 0044 0532 0130 01\n12345\n' | node main.ts
# GB VALID
# DE INVALID
# XX INVALID
```

## Test

```sh
node test_entry.mjs
```

Checks the public examples, edge cases, and a randomized differential
test against a naive BigInt reference implementation.
