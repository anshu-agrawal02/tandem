const { keyBetween, isValidKey, evenlySpacedKeys } = require('../src/utils/fractionalIndex');


// small deterministic random generator, so the test is never flaky
function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const strictlyAscending = (list) => list.every((k, i) => i === 0 || list[i - 1] < k);

describe('keyBetween', () => {
  it('gives a middle key for an empty list', () => {
    expect(keyBetween(null, null)).toBe('V');
  });

  it('places keys before and after a neighbour', () => {
    expect(keyBetween(null, 'V') < 'V').toBe(true);
    expect(keyBetween('V', null) > 'V').toBe(true);
  });

  it('finds a key between two neighbours, even adjacent ones', () => {
    const k = keyBetween('V', 'W');
    expect('V' < k && k < 'W').toBe(true);
  });

  it('keeps order across 2000 random insertions and never ends in zero', () => {
    const rand = rng(42);
    const list = [];
    for (let n = 0; n < 2000; n++) {
      const i = Math.floor(rand() * (list.length + 1));
      list.splice(i, 0, keyBetween(list[i - 1] ?? null, list[i] ?? null));
    }
    expect(strictlyAscending(list)).toBe(true);
    expect(list.some((k) => k.endsWith('0'))).toBe(false);
  });

  it('keeps order when always inserting at the front or the back', () => {
    const front = ['V'];
    const back = ['V'];
    for (let n = 0; n < 200; n++) {
      front.unshift(keyBetween(null, front[0]));
      back.push(keyBetween(back[back.length - 1], null));
    }
    expect(strictlyAscending(front)).toBe(true);
    expect(strictlyAscending(back)).toBe(true);
  });

  it('rejects out-of-order bounds and keys ending in zero', () => {
    expect(() => keyBetween('b', 'a')).toThrow();
    expect(() => keyBetween('V', 'V')).toThrow();
    expect(() => keyBetween('a0', null)).toThrow();
  });
});

describe('evenlySpacedKeys', () => {
  it.each([0, 1, 2, 3, 10, 61, 62, 100, 1000])(
    'gives %i valid, ascending keys with room between them',
    (n) => {
      const keys = evenlySpacedKeys(n);
      expect(keys).toHaveLength(n);
      expect(keys.every(isValidKey)).toBe(true);
      expect(strictlyAscending(keys)).toBe(true);
      if (n > 0) {
        expect(keyBetween(null, keys[0]) < keys[0]).toBe(true);
        expect(keyBetween(keys[n - 1], null) > keys[n - 1]).toBe(true);
      }
      for (let i = 1; i < n; i++) {
        const k = keyBetween(keys[i - 1], keys[i]);
        expect(k > keys[i - 1] && k < keys[i]).toBe(true);
      }
    }
  );

  it('keeps keys short', () => {
    expect(Math.max(...evenlySpacedKeys(1000).map((k) => k.length))).toBeLessThanOrEqual(3);
  });
});