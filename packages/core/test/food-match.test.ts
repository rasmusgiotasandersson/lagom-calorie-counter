import { describe, expect, it } from 'vitest';
import { AUTO_MATCH_THRESHOLD, foodMatchScore } from '../src';

const NAMES = [
  'Nöt kött rå', 'Nöt el. gris kött stekt', 'Nöt högrev kokt m. salt', 'Nöt talg', 'Nöt lever stekt m. salt', 'Kalv högrev rå', 'Kalv filé stekt', 'Gris fläskkarré tillagad u. sky',
  'Gris kött rå', 'Nöt färs fett 10% stekt m. salt', 'Lasagne nötfärs', 'Räka kokt', 'Sill inlagd u. lag', 'Smör fett 80%', 'Deg smördeg frysvara', 'Olivolja', 'Oliver svarta m. olja avrunna',
  'Kaffedrink Irish coffee m.whiskey vispad grädde', 'Vispgrädde fett 40%', 'Matlagningsgrädde fett 15%', 'Mjölk fett 3% berikad', 'Kokosmjölk fett ca 6%', 'Pasta okokt', 'Pasta kokt u. salt', 'Squash',
  'Löksås', 'Lök röd', 'Lök gul', 'Färskpotatis kokt u. salt', 'Hare stek stekt', 'Ost hårdost parmesan fett 30% typ Parmiggiano Reggiano', 'Ost hårdost fett 28%',
];
const link = (query: string): string | undefined => {
  const top = NAMES.map((n) => ({ n, s: foodMatchScore(query, n) })).sort((a, b) => b.s - a.s)[0]!;
  return top.s >= AUTO_MATCH_THRESHOLD ? top.n : undefined;
};

describe('foodMatchScore', () => {
  it('finds the cut, and the plain meat when there is no such cut', () => {
    expect(link('nötkött, högrev, kokt')).toBe('Nöt högrev kokt m. salt');
    expect(link('nötkött, högrev, stekt')).toMatch(/^Nöt högrev/);
    for (const q of ['nötkött, oxkind, kokt', 'nötkött, märgben', 'nötkött, tunnskivat', 'benfritt nötkött', 'oxkött, kokt']) expect(link(q)).toMatch(/^Nöt (el\. gris )?kött/);
    expect(link('fläskkött, tärnat')).toBe('Gris kött rå');
    expect(link('fläskkarré, stekt')).toBe('Gris fläskkarré tillagad u. sky');
  });

  it('ignores peeling and uses the database\'s word for it', () => {
    expect(link('räkor, skalade')).toBe('Räka kokt');
    expect(link('zucchini, stekt')).toBe('Squash');
  });

  it('does not take the front of a compound, a cut or a preparation for the food', () => {
    expect(link('smör')).toBe('Smör fett 80%');
    expect(link('oliver')).toBe('Oliver svarta m. olja avrunna');
    expect(link('ansjovisfilé')).toBe('Sill inlagd u. lag');
    expect(link('nötfärs, stekt')).toBe('Nöt färs fett 10% stekt m. salt');
    expect(link('tempeh, stekt')).toBeUndefined();
    expect(link('chokladsås')).toBeUndefined();
    expect(link('mjölk')).toBe('Mjölk fett 3% berikad');
  });

  it('follows the stated fat content', () => {
    expect(link('grädde, 15%')).toBe('Matlagningsgrädde fett 15%');
    expect(link('grädde 40%')).toBe('Vispgrädde fett 40%');
    expect(link('grädde')).toBe('Vispgrädde fett 40%');
  });

  it('never takes dry for cooked', () => {
    expect(link('spaghetti, kokt')).toBe('Pasta kokt u. salt');
    expect(foodMatchScore('pasta, kokt', 'Pasta okokt')).toBeLessThan(AUTO_MATCH_THRESHOLD);
  });

  it('keeps the variety when there is one', () => {
    expect(link('rödlök')).toBe('Lök röd');
    expect(link('ost, parmesan, riven')).toMatch(/parmesan/);
  });
});

describe('stand-ins', () => {
  it('lets the food itself match when the database has it, and the stand-in when it does not', () => {
    expect(foodMatchScore('svartpeppar', 'Svartpeppar')).toBe(1);
    expect(foodMatchScore('svartpeppar', 'Spiskummin frö torkad')).toBeGreaterThanOrEqual(AUTO_MATCH_THRESHOLD);
    expect(foodMatchScore('oregano, torkad', 'Oregano, torkad')).toBe(1);
  });
});
