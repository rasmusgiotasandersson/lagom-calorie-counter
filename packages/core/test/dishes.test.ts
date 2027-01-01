import { describe, expect, it } from 'vitest';
import { againstDishes, amountsAgainstDishes, heldGrams, type RecognitionResult, type ServingDish } from '../src';

const bowl: ServingDish = { widthCm: 12, depthCm: 6, fullness: 0.5, gramsPerMl: 1 };
const held = heldGrams(bowl)!;
const answer = (items: readonly object[], dishes: readonly ServingDish[] = [bowl]) => ({ items: items.map((i) => ({ name: 'x', confidence: 1, kind: 'primitive', ...i })), dishes, modelId: 'm', usage: { inputTokens: 0, outputTokens: 0 } }) as unknown as RecognitionResult;
const grams = (r: RecognitionResult) => r.items.map((i) => i.grams);

describe('amounts set against what the food is served in', () => {
  it('weighs what a bowl holds by its size and how full it is, and nothing for a plate or without measures', () => {
    expect(held).toBeCloseTo(254, 0);
    expect(heldGrams({ ...bowl, widthCm: 6, depthCm: 3 })).toBeCloseTo(held / 8);
    expect(heldGrams({ ...bowl, depthCm: 0 })).toBeUndefined();
    expect(heldGrams({ ...bowl, widthCm: 0 })).toBeUndefined();
  });

  it('meets halfway between the foods\' own weights and the bowl, keeping their shares', () => {
    const r = againstDishes(answer([{ grams: 400, dish: 0, range: { low: 200, high: 800 } }, { grams: 100, dish: 0 }, { grams: 70 }]), 1);
    expect(r.items[0]!.grams + r.items[1]!.grams).toBeCloseTo(Math.sqrt(500 * held));
    expect(r.items[0]!.grams / r.items[1]!.grams).toBeCloseTo(4);
    expect(r.items[0]!.range!.high / r.items[0]!.grams).toBeCloseTo(2);
    expect(r.items[2]!.grams).toBe(70);
  });

  it('gives a little more for a little fuller', () => {
    const at = (fullness: number) => grams(againstDishes(answer([{ grams: 200, dish: 0 }], [{ ...bowl, fullness }]), 1))[0]!;
    expect(at(0.55)).toBeGreaterThan(at(0.5));
  });

  it('counts a known weight as part of the bowl but leaves it, and leaves food on a plate', () => {
    const r = againstDishes(answer([{ grams: 200, dish: 0, amountFrom: 'stated' }, { grams: 300, dish: 0 }]), 1);
    expect(r.items[0]!.grams).toBe(200);
    expect(r.items[1]!.grams).toBeCloseTo(300 * Math.sqrt(held / 500));
    expect(grams(againstDishes(answer([{ grams: 200, dish: 0 }], [{ ...bowl, depthCm: 0 }]), 1))).toEqual([200]);
  });

  it('sizes added foods with the others in the same bowl, without the one whose place is taken', () => {
    const others = [{ name: 'banana', grams: 100 }, { name: 'yoghurt', grams: 200 }, { name: 'bread', grams: 60 }];
    const r = amountsAgainstDishes({ foods: [{ grams: 300, stated: false, dish: 0, replaces: 1 }], others: [{ index: 0, grams: 100 }], dishes: [{ ...bowl, others: [0, 1] }] }, others, 1);
    expect(r.foods[0]!.grams).toBeCloseTo(300 * Math.sqrt(held / 400));
    expect(r.others).toEqual([]); // the same weight said back
  });
});
