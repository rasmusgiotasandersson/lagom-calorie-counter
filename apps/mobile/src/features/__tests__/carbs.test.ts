import { describe, expect, it } from 'vitest';
import { defaultCarbStyle, loadCarbStyle, shownCarbs } from '../carbs';

describe('carbohydrate display', () => {
  it('defaults to total carbohydrate in North America and available elsewhere', () => {
    expect(defaultCarbStyle(['US'])).toBe('total');
    expect(defaultCarbStyle([null, 'ca'])).toBe('total');
    expect(defaultCarbStyle(['SE', 'US'])).toBe('available');
    expect(defaultCarbStyle(['GB'])).toBe('available');
    expect(defaultCarbStyle([])).toBe('available');
  });
  it('adds fibre only for the total style, and a saved choice wins over the region', async () => {
    const t = { kcal: 0, protein: 0, fat: 0, carbs: 40, fibre: 6, alcohol: 0 };
    expect(shownCarbs(t, 'available')).toBe(40);
    expect(shownCarbs(t, 'total')).toBe(46);
    expect(await loadCarbStyle({ getSetting: async () => 'available' }, ['US'])).toBe('available');
    expect(await loadCarbStyle({ getSetting: async () => undefined }, ['US'])).toBe('total');
  });
});
