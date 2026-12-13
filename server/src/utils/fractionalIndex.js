// Digits in ASCII order, so plain string comparison (JS and MongoDB) matches key order
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const ZERO = DIGITS[0];
const BASE = DIGITS.length;

function isValidKey(k) {
  return (
    typeof k === 'string' &&
    k.length > 0 &&
    k[k.length - 1] !== ZERO &&
    [...k].every((c) => DIGITS.includes(c))
  );
}

// a: lower bound ('' = start), b: upper bound (null = no limit). Requires a < b.
function midpoint(a, b) {
  if (b !== null) {
    // strip the shared prefix (treating missing digits of `a` as zeros)
    let n = 0;
    while ((a[n] || ZERO) === b[n]) n++;
    if (n > 0) return b.slice(0, n) + midpoint(a.slice(n), b.slice(n));
  }
  const digitA = a ? DIGITS.indexOf(a[0]) : 0;
  const digitB = b !== null ? DIGITS.indexOf(b[0]) : BASE;
  if (digitB - digitA > 1) {
    return DIGITS[Math.round(0.5 * (digitA + digitB))];
  }
  // first digits are consecutive
  if (b !== null && b.length > 1) return b.slice(0, 1);
  return DIGITS[digitA] + midpoint(a.slice(1), null);
}

// A key strictly between a and b. Pass null for "no neighbour on that side".
function keyBetween(a = null, b = null) {
  if (a !== null && !isValidKey(a)) throw new Error(`Invalid key: ${a}`);
  if (b !== null && !isValidKey(b)) throw new Error(`Invalid key: ${b}`);
  if (a !== null && b !== null && a >= b) throw new Error(`${a} must be less than ${b}`);
  return midpoint(a ?? '', b);
}

function encode(num, width) {
  let s = '';
  for (let i = 0; i < width; i++) {
    s = DIGITS[num % BASE] + s;
    num = Math.floor(num / BASE);
  }
  return s;
}

// n evenly spaced keys with room to insert between any two of them. Used to rebalance.
// step is a multiple of 62 and we add 1, so no key ever ends in '0'.
function evenlySpacedKeys(n) {
  if (n === 0) return [];
  let width = 2;
  while (BASE ** (width - 1) <= n + 1) width++;
  const step = Math.floor(BASE ** (width - 1) / (n + 1)) * BASE;
  return Array.from({ length: n }, (_, i) => encode((i + 1) * step + 1, width));
}

module.exports = { keyBetween, isValidKey, evenlySpacedKeys };