import { beforeEach, describe, expect, it } from 'vitest';
import {
  exportProfileJson,
  getConflictBackup,
  importProfileJson,
  loadProfile,
  restoreConflictBackup,
  saveConflictBackup,
  saveProfile,
} from '../src/game/storage';
import { canonicalProfileSnapshot, profilesMatch } from '../src/game/googleDriveSync';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe('storage backup & Drive sync completeness', () => {
  beforeEach(() => {
    const mem = createMemoryStorage();
    Object.defineProperty(globalThis, 'localStorage', {
      value: mem,
      configurable: true,
      writable: true,
    });
  });

  it('exports and imports PlayerProfile JSON and rejects oversized or polluted payloads', () => {
    const profile = loadProfile();
    profile.points = 4200;
    profile.assists.shuffle = 7;
    profile.modeProgress.conveyor.highestUnlockedLevel = 4;
    saveProfile(profile);

    const exported = exportProfileJson();
    localStorage.clear();

    const imported = importProfileJson(exported);
    expect(imported.ok).toBe(true);
    expect(imported.profile?.points).toBe(4200);
    expect(imported.profile?.assists.shuffle).toBe(7);
    expect(imported.profile?.modeProgress.conveyor.highestUnlockedLevel).toBe(4);

    expect(importProfileJson('x'.repeat(100 * 1024 + 1)).ok).toBe(false);
    expect(importProfileJson('{"__proto__":{"polluted":true}}').ok).toBe(false);
  });

  it('preserves and restores conflict backups', () => {
    const original = loadProfile();
    original.points = 999;
    saveProfile(original);

    const overwritten = loadProfile();
    overwritten.points = 123;
    saveConflictBackup(overwritten);

    expect(getConflictBackup()?.points).toBe(123);
    const restored = restoreConflictBackup();
    expect(restored?.points).toBe(123);
    expect(loadProfile().points).toBe(123);
    expect(getConflictBackup()?.points).toBe(999);
  });

  it('detects changes across all synced fields in profilesMatch', () => {
    const base = loadProfile();
    const copy = structuredClone(base);
    expect(profilesMatch(base, copy)).toBe(true);
    expect(canonicalProfileSnapshot(base)).toBe(canonicalProfileSnapshot(copy));

    copy.assists.extraSlot += 1;
    expect(profilesMatch(base, copy)).toBe(false);

    const diffCopy = structuredClone(base);
    diffCopy.difficulty = 'master';
    expect(profilesMatch(base, diffCopy)).toBe(false);

    const mutedCopy = structuredClone(base);
    mutedCopy.muted = !base.muted;
    expect(profilesMatch(base, mutedCopy)).toBe(false);

    const skinCopy = structuredClone(base);
    skinCopy.skin = 'conveyor';
    expect(profilesMatch(base, skinCopy)).toBe(false);
  });
});
