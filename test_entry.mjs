// Tests for main.ts: public examples, hand-picked edge cases, and a
// randomized differential test against a naive BigInt reference that
// implements the brief literally (strip spaces, upper-case, pattern,
// rearrange, BigInt mod 97).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const main = path.join(here, 'main.ts');
const kitExamples = path.join(
  here, '..',
  'u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9-kit',
  'u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9-kit',
  'examples',
);

let failures = 0;
function check(name, actual, expected) {
  if (actual === expected) {
    console.log(`ok   ${name}`);
  } else {
    failures++;
    console.log(`FAIL ${name}`);
    const a = actual.split('\n'), e = expected.split('\n');
    for (let k = 0; k < Math.max(a.length, e.length); k++) {
      if (a[k] !== e[k]) {
        console.log(`  line ${k + 1}: got ${JSON.stringify(a[k])}, want ${JSON.stringify(e[k])}`);
        break;
      }
    }
  }
}

// Run main.ts in graded mode over the given input text; return output text.
function runGraded(inputText) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iban-test-'));
  const inDir = path.join(dir, 'in'), outDir = path.join(dir, 'out');
  fs.mkdirSync(inDir); fs.mkdirSync(outDir);
  fs.writeFileSync(path.join(inDir, 'case.in'), inputText);
  const r = spawnSync(process.execPath, [main], {
    env: { ...process.env, MAKEFUN_INPUT_DIR: inDir, MAKEFUN_OUTPUT_DIR: outDir },
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(`main.ts exited ${r.status}: ${r.stderr}`);
  const out = fs.readFileSync(path.join(outDir, 'case.out'), 'utf8');
  fs.rmSync(dir, { recursive: true, force: true });
  return out;
}

// Naive reference, straight from the brief.
function referenceLine(line) {
  const s = line.replaceAll(' ', '').toUpperCase();
  const chars = [...s];
  const isLetter = (c) => c >= 'A' && c <= 'Z';
  if (chars.length < 2 || !isLetter(chars[0]) || !isLetter(chars[1])) {
    return 'XX INVALID';
  }
  const cc = chars[0] + chars[1];
  if (chars.length < 15 || chars.length > 34) return `${cc} INVALID`;
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(s)) return `${cc} INVALID`;
  const rearranged = s.slice(4) + s.slice(0, 4);
  let digits = '';
  for (const c of rearranged) {
    digits += c >= 'A' && c <= 'Z' ? String(c.charCodeAt(0) - 55) : c;
  }
  return BigInt(digits) % 97n === 1n ? `${cc} VALID` : `${cc} INVALID`;
}

// 1. Public examples, byte-exact.
for (const name of ['ex1-brief', 'ex2-edges', 'p1-practice']) {
  const input = fs.readFileSync(path.join(kitExamples, 'input', `${name}.in`), 'utf8');
  const expected = fs.readFileSync(path.join(kitExamples, 'reference', `${name}.out`), 'utf8');
  check(`public example ${name}`, runGraded(input), expected);
}

// 2. Brief sample via stdin fallback.
{
  const r = spawnSync(process.execPath, [main], {
    input: 'GB82 WEST 1234 5698 7654 32\nDE89 3704 0044 0532 0130 01\n12345\n',
    env: { ...process.env, MAKEFUN_INPUT_DIR: '/nonexistent-iban-input-dir' },
    encoding: 'utf8',
  });
  check('brief sample via stdin', r.stdout, 'GB VALID\nDE INVALID\nXX INVALID\n');
}

// 3. Hand-picked edge cases, checked against the reference.
const edges = [
  '', ' ', '   ', 'A', 'AB', 'A1', '1A', 'a', 'ab',
  'GB82WEST12345698765432',
  'gb82 west 1234 5698 7654 32',
  '  GB82  WEST 1234 5698 7654 32  ',
  'GB82WEST12345698765433', // one digit off
  'XX831234567890123456', // XX can be valid
  'VA005729125735O2340', // check digits 00
  'RS01W904999B58R535IJ490L756', // check digits 01
  'IL9997128536H0L0OD3097218XA133605', // check digits 99
  'NO71Q1223811277', // 15 chars, valid
  'AZ17206969X829', // 14 chars, checksum passes, too short
  'AL273010411261D26162815820287B11031', // 35 chars, checksum passes, too long
  'GB8AWEST12345698765432', // letter in check digits
  'GB82-WEST-1234-5698-7654-32', // dashes
  'GB82WEST1234569876543@', // punctuation at end
  'G[B82WEST12345698765432', // '[' is not a letter
  'g{b82west12345698765432', // '{' must not upper-case to '['
  '`GB82WEST12345698765432',
  'ÉB363604407884533003', // non-ASCII first
  'GÉ82540050944221304033634906526', // non-ASCII second
  'GI811427Ü393U9019L7W', // non-ASCII inside
  'ΩΩ1234567890123456789',
  'юю1234567890123456789',
  'DE89370400440532013000',
  'DE89 3704 0044 0532 0130 01',
];
check(
  'edge cases vs reference',
  runGraded(edges.join('\n') + '\n'),
  edges.map(referenceLine).join('\n') + '\n',
);

// 4. Stdin edges: no trailing LF still answers the last line; empty
// input produces empty output; a lone LF is one empty line.
{
  const env = { ...process.env, MAKEFUN_INPUT_DIR: '/nonexistent-iban-input-dir' };
  const noLf = spawnSync(process.execPath, [main], {
    input: 'GB82WEST12345698765432', env, encoding: 'utf8',
  });
  check('stdin without trailing LF', noLf.stdout, 'GB VALID\n');
  const empty = spawnSync(process.execPath, [main], { input: '', env, encoding: 'utf8' });
  check('stdin empty input', empty.stdout, '');
  const loneLf = spawnSync(process.execPath, [main], { input: '\n', env, encoding: 'utf8' });
  check('stdin lone LF', loneLf.stdout, 'XX INVALID\n');
}

// 5. Randomized differential test against the naive BigInt reference.
// Seeded PRNG so failures reproduce exactly.
{
  let seed = 0x12345678;
  const rnd = () => { // mulberry32
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const ri = (n) => Math.floor(rnd() * n);
  const pick = (arr) => arr[ri(arr.length)];
  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const ALNUM = LETTERS + '0123456789';
  const randAlnum = (len) => Array.from({ length: len }, () => ALNUM[ri(36)]).join('');

  // A checksum-passing string of total length len (any len >= 5), with a
  // chosen country code. Check digits computed the textbook way.
  function makeValid(len, cc) {
    const bban = randAlnum(len - 4);
    const rearranged = bban + cc + '00';
    let digits = '';
    for (const c of rearranged) digits += c >= 'A' ? String(c.charCodeAt(0) - 55) : c;
    const check = String(98 - Number(BigInt(digits) % 97n)).padStart(2, '0');
    return cc + check + bban;
  }
  // A valid IBAN whose check digits are exactly the given pair (00/01/99
  // included): search a two-digit BBAN suffix that makes mod 97 == 1.
  function makeValidWithCheck(cc, check) {
    const base = randAlnum(14);
    for (let s = 0; s < 100; s++) {
      const candidate = cc + check + base + String(s).padStart(2, '0');
      if (referenceLine(candidate) === `${cc} VALID`) return candidate;
    }
    throw new Error('no suffix found');
  }
  // Random layout: spaces anywhere (doubled/leading/trailing), case flips.
  function layout(s) {
    let out = '';
    for (const c of s) {
      if (rnd() < 0.18) out += ' '.repeat(1 + ri(2));
      out += rnd() < 0.3 ? c.toLowerCase() : c;
    }
    if (rnd() < 0.2) out += ' ';
    return out;
  }

  const lines = [];
  for (let k = 0; k < 4000; k++) { // valid, lengths 15..34, some XX
    const cc = rnd() < 0.1 ? 'XX' : LETTERS[ri(26)] + LETTERS[ri(26)];
    lines.push(layout(makeValid(15 + ri(20), cc)));
  }
  for (const check of ['00', '01', '02', '97', '98', '99']) {
    for (let k = 0; k < 60; k++) {
      lines.push(layout(makeValidWithCheck(LETTERS[ri(26)] + LETTERS[ri(26)], check)));
    }
  }
  for (let k = 0; k < 800; k++) { // checksum passes, wrong length
    lines.push(layout(makeValid(pick([13, 14, 35, 36, 50, 70]), 'GB')));
  }
  for (let k = 0; k < 4000; k++) { // one-error mutations of valid IBANs
    const s = makeValid(15 + ri(20), LETTERS[ri(26)] + LETTERS[ri(26)]);
    const at = ri(s.length);
    const kind = ri(4);
    let mutated;
    if (kind === 0) mutated = s.slice(0, at) + ALNUM[ri(36)] + s.slice(at + 1);
    else if (kind === 1 && at + 1 < s.length) {
      mutated = s.slice(0, at) + s[at + 1] + s[at] + s.slice(at + 2);
    } else if (kind === 2) mutated = s.slice(0, at) + pick([...'-.@[]`{}~']) + s.slice(at + 1);
    else mutated = s.slice(0, at) + pick([...'éüñçΩю']) + s.slice(at + 1);
    lines.push(layout(mutated));
  }
  for (let k = 0; k < 4000; k++) { // junk of every flavour
    const alphabet = ALNUM + ALNUM.toLowerCase() + '0123456789 -.@[]`{}~éüΩю';
    const len = ri(41);
    lines.push(Array.from({ length: len }, () => alphabet[ri(alphabet.length)]).join(''));
  }
  for (let k = 0; k < 500; k++) lines.push(pick(['', ' ', '    ', 'A', 'AB', 'a', '1', 'É', 'GÉ']));
  // Shuffle so kinds interleave like the hidden tests.
  for (let k = lines.length - 1; k > 0; k--) {
    const j = ri(k + 1);
    [lines[k], lines[j]] = [lines[j], lines[k]];
  }
  check(
    `randomized differential (${lines.length} lines)`,
    runGraded(lines.join('\n') + '\n'),
    lines.map(referenceLine).join('\n') + '\n',
  );
}

if (failures > 0) {
  console.log(`${failures} failure(s)`);
  process.exit(1);
}
console.log('all tests passed');
