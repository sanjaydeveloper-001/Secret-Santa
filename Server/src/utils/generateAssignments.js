const crypto = require('crypto');

// Uniform random BigInt in [0, max).
function randomBigInt(max) {
  const bits = max.toString(2).length;
  const bytes = Math.ceil(bits / 8);
  const excess = BigInt(bytes * 8 - bits);
  for (;;) {
    const value = BigInt(`0x${crypto.randomBytes(bytes).toString('hex')}`) >> excess;
    if (value < max) return value;
  }
}

/**
 * Uniformly random derangement of [0..n-1] (Martínez, Panholzer, Prodinger, 2008).
 * result[i] is the recipient of giver i. result[i] !== i is guaranteed, and
 * every valid assignment is equally likely.
 */
function generateDerangement(n) {
  if (!Number.isInteger(n) || n < 2) throw new RangeError('At least 2 participants are required');

  const D = [1n, 0n]; // derangement numbers
  for (let k = 2; k <= n; k++) D[k] = BigInt(k - 1) * (D[k - 1] + D[k - 2]);

  const result = Array.from({ length: n }, (_, i) => i);
  const closed = new Array(n).fill(false);
  let open = n;

  for (let i = n - 1; open > 1; i--) {
    if (closed[i]) continue;
    let j;
    do { j = crypto.randomInt(i); } while (closed[j]);
    [result[i], result[j]] = [result[j], result[i]];
    // Close j's cycle with probability (open-1) * D(open-2) / D(open).
    if (randomBigInt(D[open]) < BigInt(open - 1) * D[open - 2]) {
      closed[j] = true;
      open--;
    }
    open--;
  }
  return result;
}

module.exports = { generateDerangement };
