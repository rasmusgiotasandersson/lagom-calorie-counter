import { describe, expect, it } from 'vitest';
import { AUTO_MATCH_THRESHOLD, nameMatchScore, parseName } from '../src';

/** Rank real Livsmedelsverket names for a query, best first. */
const rank = (query: string, names: string[]) => [...names].sort((a, b) => nameMatchScore(query, b) - nameMatchScore(query, a));

describe('parseName', () => {
  it('splits main food, accompaniments and exclusions', () => {
    expect(parseName('Färskpotatis kokt u. salt')).toEqual({ head: ['färskpotatis', 'kokt'], side: [], excluded: ['salt'] });
    expect(parseName('Bakad potatis m. skagenröra sallad')).toEqual({ head: ['bakad', 'potatis'], side: ['skagenröra', 'sallad'], excluded: [] });
    expect(parseName('Almond potato boiled w/ salt')).toEqual({ head: ['almond', 'potato', 'boiled'], side: ['salt'], excluded: [] });
  });
});

describe('nameMatchScore', () => {
  it('ignores word order', () => {
    expect(nameMatchScore('kokt potatis', 'Potatis kokt')).toBeGreaterThan(0.95);
  });

  it('prefers the plain food over the same food with extras', () => {
    expect(rank('kokt potatis', ['Potatis kokt m. smör', 'Bakad potatis m. skagenröra sallad', 'Potatis kokt'])[0]).toBe('Potatis kokt');
  });

  it('handles plural and inflected forms', () => {
    expect(nameMatchScore('boiled potatoes', 'Potato boiled')).toBeGreaterThan(AUTO_MATCH_THRESHOLD);
    expect(nameMatchScore('kokta potatisar', 'Potatis kokt')).toBeGreaterThan(AUTO_MATCH_THRESHOLD);
  });

  it('matches a Swedish compound by its ending', () => {
    expect(nameMatchScore('kokt potatis', 'Färskpotatis kokt u. salt')).toBeGreaterThan(AUTO_MATCH_THRESHOLD);
  });

  it('ranks a dish containing the food below the food itself', () => {
    expect(rank('potatis', ['Chips potatis naturell', 'Cowboysoppa m. potatis köttfärs', 'Potatis rå'])[0]).toBe('Potatis rå');
  });

  it('does not match unrelated foods', () => {
    expect(nameMatchScore('kyckling', 'Potatis kokt')).toBe(0);
    expect(nameMatchScore('chicken breast fried', 'Rice white boiled')).toBeLessThan(0.2);
  });

  it('counts an explicit exclusion against the candidate', () => {
    expect(nameMatchScore('potatis med salt', 'Potatis kokt m. salt')).toBeGreaterThan(nameMatchScore('potatis med salt', 'Färskpotatis kokt u. salt'));
  });

  it('does not take a compound for its first part', () => {
    expect(rank('mjölk', ['Mjölkchoklad', 'Mjölk fett 4,2% typ lantmjölk'])[0]).toBe('Mjölk fett 4,2% typ lantmjölk');
    expect(nameMatchScore('mjölk', 'Mjölkchoklad')).toBe(0);
  });

  it('does not take a negated word for the word', () => {
    expect(rank('white rice, cooked', ['Rice white pre-boiled dried uncooked', 'Rice white boiled'])[0]).toBe('Rice white boiled');
  });

  it('splits a query compound against the candidate', () => {
    expect(rank('stekt kycklingfilé', ['Kyckling lever stekt', 'Kyckling bröstfilé färsk stekt u. skinn'])[0]).toBe('Kyckling bröstfilé färsk stekt u. skinn');
  });

  it('ignores how the food is cut', () => {
    expect(nameMatchScore('cucumber slices', 'Cucumber')).toBe(1);
  });
});
