import { describe, expect, it } from 'vitest';
import { stepLevels } from '../src/core/catalog';

describe('stepLevels', () => {
  it('spreads steps from floor to ceiling, rounding down', () => {
    expect(stepLevels(10, 130, 3)).toEqual([10, 70, 130]);
    expect(stepLevels(1, 150, 4)).toEqual([1, 50, 100, 150]);
    expect(stepLevels(20, 120, 7)).toEqual([20, 36, 53, 70, 86, 103, 120]);
  });
  it('puts a single step halfway', () => {
    expect(stepLevels(10, 131, 1)).toEqual([70]);
  });
  it('repeats levels when there are more steps than levels', () => {
    expect(stepLevels(10, 12, 5)).toEqual([10, 10, 11, 11, 12]);
  });
});
