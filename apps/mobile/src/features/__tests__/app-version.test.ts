import { describe, expect, it } from 'vitest';
import { versionLine } from '../app-version';

describe('the version line in settings', () => {
  const base = { version: '1.0.0', updatesEnabled: true, embedded: false, updateId: '01a2699c-b0ee-7a4a-8a0d-b1035633a6b0', createdAt: new Date('2026-12-12T09:40:00Z') };

  it('names a downloaded update by the start of its id and when it was published', () => {
    expect(versionLine(base)).toEqual({ kind: 'update', version: '1.0.0', id: '01a2699c', createdAt: base.createdAt });
  });
  it('says the installed code runs when no update has been applied', () => {
    expect(versionLine({ ...base, embedded: true })).toEqual({ kind: 'installed', version: '1.0.0' });
    expect(versionLine({ ...base, updateId: null })).toEqual({ kind: 'installed', version: '1.0.0' });
  });
  it('says development when updates are off, as in Expo Go', () => {
    expect(versionLine({ ...base, updatesEnabled: false })).toEqual({ kind: 'dev', version: '1.0.0' });
  });
});
