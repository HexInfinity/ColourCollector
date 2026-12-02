import {
  exportProfileJson,
  hasMeaningfulProfile,
  importProfileJson,
  loadProfile,
  migrateProfile,
  saveConflictBackup,
  saveProfile,
} from './storage';
import type { PlayerProfile } from './types';

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const SAVE_FILE_NAME = 'colourcollector_save_v1.json';
const TOKEN_KEY = 'colourcollector_gdrive_token_v1';
const EXPIRY_KEY = 'colourcollector_gdrive_expiry_v1';
const SYNC_ENABLED_KEY = 'colourcollector_gdrive_sync_enabled_v1';
const LAST_SYNCED_HASH_KEY = 'colourcollector_gdrive_last_hash_v1';

const DEFAULT_WEB_CLIENT_ID =
  (typeof import.meta !== 'undefined' && (import.meta as { env?: Record<string, string> }).env?.VITE_GOOGLE_WEB_CLIENT_ID) ||
  '382808774337-s9t26779rt2oit1v9qpb6l3vihv55h36.apps.googleusercontent.com';

export interface ColourDriveSyncResult {
  success: boolean;
  status: 'synced' | 'uploaded' | 'downloaded' | 'conflict' | 'error';
  profile?: PlayerProfile;
  localProfile?: PlayerProfile;
  cloudProfile?: PlayerProfile;
  fileId?: string;
  message: string;
}

export interface PendingSyncConflict {
  localProfile: PlayerProfile;
  cloudProfile: PlayerProfile;
  fileId?: string;
}

function isNativeCapacitorPlatform(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean((window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.())
  );
}

function setLocalItem(key: string, value: string): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(key, value);
    } catch {}
  }
  if (isNativeCapacitorPlatform()) {
    import('@capacitor/preferences')
      .then(({ Preferences }) => Preferences.set({ key, value }))
      .catch(() => {});
  }
}

function removeLocalItem(key: string): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(key);
    } catch {}
  }
  if (isNativeCapacitorPlatform()) {
    import('@capacitor/preferences')
      .then(({ Preferences }) => Preferences.remove({ key }))
      .catch(() => {});
  }
}

async function getNativePreference(key: string): Promise<string | null> {
  if (!isNativeCapacitorPlatform()) return null;
  try {
    const { Preferences } = await import('@capacitor/preferences');
    const { value } = await Preferences.get({ key });
    return value ?? null;
  } catch {
    return null;
  }
}

export function canonicalProfileSnapshot(p: PlayerProfile): string {
  const sortedModeProgress = Object.keys(p.modeProgress)
    .sort()
    .reduce<Record<string, { currentLevel: number; highestUnlockedLevel: number }>>((acc, key) => {
      const k = key as keyof PlayerProfile['modeProgress'];
      acc[key] = {
        currentLevel: p.modeProgress[k].currentLevel,
        highestUnlockedLevel: p.modeProgress[k].highestUnlockedLevel,
      };
      return acc;
    }, {});

  return JSON.stringify({
    currentLevel: p.currentLevel,
    highestUnlockedLevel: p.highestUnlockedLevel,
    modeProgress: sortedModeProgress,
    points: p.points,
    assists: {
      extraSlot: p.assists.extraSlot,
      pickAny: p.assists.pickAny,
      clearColor: p.assists.clearColor,
      shuffle: p.assists.shuffle,
    },
    muted: p.muted,
    speed2x: p.speed2x,
    skin: p.skin,
    activeEngine: p.activeEngine,
    swarmTheme: p.swarmTheme,
    sorterTheme: p.sorterTheme,
    difficulty: p.difficulty,
  });
}

export function profilesMatch(a: PlayerProfile, b: PlayerProfile): boolean {
  return canonicalProfileSnapshot(a) === canonicalProfileSnapshot(b);
}

class ColourCollectorGoogleDriveSync {
  private accessToken: string | null = null;
  private expiresAt = 0;
  private syncEnabled = false;
  private lastSyncedHash: string | null = null;
  private needsReconnect = false;
  private pendingConflict: PendingSyncConflict | null = null;
  private initialized = false;
  private inFlightSync: Promise<ColourDriveSyncResult> | null = null;

  constructor() {
    this.restoreFromLocalStorage();
  }

  public isNativeCapacitor(): boolean {
    return isNativeCapacitorPlatform();
  }

  public isElectron(): boolean {
    return typeof navigator !== 'undefined' && /Electron/i.test(navigator.userAgent);
  }

  public isSignedIn(): boolean {
    return Boolean(this.accessToken && Date.now() < this.expiresAt - 30_000);
  }

  public isSyncEnabled(): boolean {
    return this.syncEnabled;
  }

  public getNeedsReconnect(): boolean {
    return this.needsReconnect;
  }

  public getPendingConflict(): PendingSyncConflict | null {
    return this.pendingConflict;
  }

  private restoreFromLocalStorage(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      this.syncEnabled = window.localStorage.getItem(SYNC_ENABLED_KEY) === 'true';
      this.lastSyncedHash = window.localStorage.getItem(LAST_SYNCED_HASH_KEY);
      const token = window.localStorage.getItem(TOKEN_KEY);
      const exp = Number(window.localStorage.getItem(EXPIRY_KEY) || '0');
      if (token && exp > Date.now() + 30_000) {
        this.accessToken = token;
        this.expiresAt = exp;
      } else {
        this.accessToken = null;
        this.expiresAt = 0;
      }
    } catch {
      this.accessToken = null;
      this.expiresAt = 0;
    }
  }

  /** Hydrate sync state from Capacitor Preferences so post-upgrade WebView resets keep sync enabled. */
  public async init(): Promise<void> {
    this.restoreFromLocalStorage();
    if (!isNativeCapacitorPlatform()) return;

    try {
      const [prefEnabled, prefHash, prefToken, prefExp] = await Promise.all([
        getNativePreference(SYNC_ENABLED_KEY),
        getNativePreference(LAST_SYNCED_HASH_KEY),
        getNativePreference(TOKEN_KEY),
        getNativePreference(EXPIRY_KEY),
      ]);

      if (!this.syncEnabled && prefEnabled === 'true') {
        this.syncEnabled = true;
        setLocalItem(SYNC_ENABLED_KEY, 'true');
      }
      if (!this.lastSyncedHash && prefHash) {
        this.lastSyncedHash = prefHash;
        setLocalItem(LAST_SYNCED_HASH_KEY, prefHash);
      }
      if (!this.accessToken && prefToken && prefExp) {
        const expNum = Number(prefExp);
        if (expNum > Date.now() + 30_000) {
          this.accessToken = prefToken;
          this.expiresAt = expNum;
          setLocalItem(TOKEN_KEY, prefToken);
          setLocalItem(EXPIRY_KEY, prefExp);
        }
      }
    } catch {}
  }

  private saveToken(token: string, expiresInSeconds = 3500): void {
    this.accessToken = token;
    this.expiresAt = Date.now() + expiresInSeconds * 1000;
    this.syncEnabled = true;
    this.needsReconnect = false;
    setLocalItem(TOKEN_KEY, token);
    setLocalItem(EXPIRY_KEY, String(this.expiresAt));
    setLocalItem(SYNC_ENABLED_KEY, 'true');
  }

  private saveLastSyncedHash(profile: PlayerProfile): void {
    const hash = canonicalProfileSnapshot(profile);
    this.lastSyncedHash = hash;
    setLocalItem(LAST_SYNCED_HASH_KEY, hash);
  }

  public clearToken(): void {
    this.accessToken = null;
    this.expiresAt = 0;
    removeLocalItem(TOKEN_KEY);
    removeLocalItem(EXPIRY_KEY);
  }

  private loadGsiScript(): Promise<void> {
    return new Promise((resolve, reject) => {
      const g = (window as { google?: { accounts?: { oauth2?: unknown } } }).google;
      if (g?.accounts?.oauth2) {
        resolve();
        return;
      }
      const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
      if (existing) {
        existing.addEventListener('load', () => resolve());
        existing.addEventListener('error', () => reject(new Error('Failed to load Google Identity Services')));
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Failed to load Google Identity Services'));
      document.head.appendChild(script);
    });
  }

  public async signInWithGoogleDrive(silent = false): Promise<{ success: boolean; error?: string }> {
    if (this.isElectron()) {
      return { success: false, error: 'Google OAuth is blocked inside Electron. Use Export / Import JSON on desktop.' };
    }

    if (this.isNativeCapacitor()) {
      try {
        const { SocialLogin } = await import('@capgo/capacitor-social-login');
        if (!this.initialized) {
          await SocialLogin.initialize({ google: { webClientId: DEFAULT_WEB_CLIENT_ID } });
          this.initialized = true;
        }
        const res = await Promise.race([
          SocialLogin.login({ provider: 'google', options: { scopes: [DRIVE_SCOPE] } }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Google sign-in timed out after 25s. Please try again.')), 25_000)
          ),
        ]);
        const token = (res?.result as { accessToken?: { token?: string } })?.accessToken?.token;
        if (!token) return { success: false, error: 'Google did not return a Drive access token.' };
        this.saveToken(token, 3500);
        return { success: true };
      } catch (err) {
        return { success: false, error: err instanceof Error ? err.message : 'Native Google Sign-In failed' };
      }
    }

    try {
      await this.loadGsiScript();
      return await new Promise((resolve) => {
        const oauth2 = (window as {
          google?: {
            accounts?: {
              oauth2?: {
                initTokenClient: (cfg: {
                  client_id: string;
                  scope: string;
                  callback: (r: { access_token?: string; error?: string; error_description?: string }) => void;
                }) => { requestAccessToken: (o?: { prompt?: string }) => void };
              };
            };
          };
        }).google?.accounts?.oauth2;
        if (!oauth2) {
          resolve({ success: false, error: 'Google Identity Services unavailable.' });
          return;
        }
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            resolve({ success: false, error: 'Google Drive sign-in timed out.' });
          }
        }, silent ? 8_000 : 45_000);

        const client = oauth2.initTokenClient({
          client_id: DEFAULT_WEB_CLIENT_ID,
          scope: DRIVE_SCOPE,
          callback: (resp) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (resp.access_token) {
              this.saveToken(resp.access_token, 3500);
              resolve({ success: true });
            } else {
              resolve({ success: false, error: resp.error_description || resp.error || 'Google Drive sign-in cancelled' });
            }
          },
        });
        client.requestAccessToken({ prompt: silent ? '' : 'consent' });
      });
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Google Drive sign-in failed' };
    }
  }

  public async ensureSignedIn(silent = false): Promise<{ success: boolean; error?: string }> {
    if (this.isSignedIn()) return { success: true };
    if (silent && !this.syncEnabled) {
      return { success: false, error: 'Google Drive sync is disabled.' };
    }
    const res = await this.signInWithGoogleDrive(silent);
    if (!res.success && this.syncEnabled) {
      this.needsReconnect = true;
    }
    return res;
  }

  public async signOut(): Promise<void> {
    this.syncEnabled = false;
    this.needsReconnect = false;
    this.lastSyncedHash = null;
    this.pendingConflict = null;
    removeLocalItem(SYNC_ENABLED_KEY);
    removeLocalItem(LAST_SYNCED_HASH_KEY);
    this.clearToken();
    if (this.isNativeCapacitor()) {
      try {
        const { SocialLogin } = await import('@capgo/capacitor-social-login');
        await SocialLogin.logout({ provider: 'google' });
      } catch {}
    }
  }

  private async fetchWithAuth(url: string, init: RequestInit = {}, allowRetry = true): Promise<Response> {
    if (!this.accessToken) throw new Error('Not signed in to Google Drive');
    const headers = new Headers(init.headers || {});
    headers.set('Authorization', `Bearer ${this.accessToken}`);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    let resp: Response;
    try {
      resp = await fetch(url, { ...init, headers, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
    if (resp.status === 401 && allowRetry) {
      this.clearToken();
      const reauth = await this.signInWithGoogleDrive(true);
      if (reauth.success && this.accessToken) {
        return this.fetchWithAuth(url, init, false);
      }
    }
    return resp;
  }

  private async findSaveFile(): Promise<{ id: string } | null> {
    const q = encodeURIComponent(`name='${SAVE_FILE_NAME}' and trashed=false`);
    const resp = await this.fetchWithAuth(
      `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id)&pageSize=1`
    );
    if (!resp.ok) throw new Error(`Drive lookup failed (${resp.status})`);
    const data = (await resp.json()) as { files?: Array<{ id?: string }> };
    const id = data.files?.[0]?.id;
    return id ? { id } : null;
  }

  private async downloadSaveFile(fileId: string): Promise<PlayerProfile> {
    const resp = await this.fetchWithAuth(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`
    );
    if (!resp.ok) throw new Error(`Drive download failed (${resp.status})`);
    const parsed = JSON.parse(await resp.text()) as { profile?: Partial<PlayerProfile> } & Partial<PlayerProfile>;
    return migrateProfile(parsed.profile ?? parsed);
  }

  private async uploadSaveFile(jsonStr: string, existingFileId?: string): Promise<string> {
    const metadata = existingFileId
      ? { name: SAVE_FILE_NAME }
      : { name: SAVE_FILE_NAME, parents: ['appDataFolder'] };
    const boundary = 'colourcollector_multipart_boundary';
    const body =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${jsonStr}\r\n` +
      `--${boundary}--`;
    const url = existingFileId
      ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=multipart`
      : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';
    const resp = await this.fetchWithAuth(url, {
      method: existingFileId ? 'PATCH' : 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    });
    if (!resp.ok) throw new Error(`Drive upload failed (${resp.status})`);
    const res = (await resp.json()) as { id?: string };
    return res.id || existingFileId || '';
  }

  public sync(options: { silent?: boolean } = {}): Promise<ColourDriveSyncResult> {
    if (this.inFlightSync) return this.inFlightSync;
    this.inFlightSync = this.runSync(options).finally(() => {
      this.inFlightSync = null;
    });
    return this.inFlightSync;
  }

  private async runSync(options: { silent?: boolean }): Promise<ColourDriveSyncResult> {
    if (!this.isSignedIn()) {
      const auth = await this.ensureSignedIn(Boolean(options.silent));
      if (!auth.success) {
        return {
          success: false,
          status: 'error',
          message: auth.error || 'Sign in with Google Drive first.',
        };
      }
    }

    try {
      const localProfile = loadProfile();
      const existing = await this.findSaveFile();
      if (!existing) {
        const fileId = await this.uploadSaveFile(exportProfileJson());
        this.saveLastSyncedHash(localProfile);
        this.pendingConflict = null;
        return {
          success: true,
          status: 'uploaded',
          profile: localProfile,
          fileId,
          message: 'Uploaded your ColourCollector save to Google Drive AppData.',
        };
      }

      const cloudProfile = await this.downloadSaveFile(existing.id);
      if (profilesMatch(localProfile, cloudProfile)) {
        this.saveLastSyncedHash(localProfile);
        this.pendingConflict = null;
        return {
          success: true,
          status: 'synced',
          profile: localProfile,
          fileId: existing.id,
          message: 'Device and Google Drive saves are in sync.',
        };
      }

      const localHas = hasMeaningfulProfile(localProfile);
      const cloudHas = hasMeaningfulProfile(cloudProfile);
      if (!localHas && cloudHas) {
        saveConflictBackup(localProfile);
        const imported = importProfileJson(JSON.stringify(cloudProfile));
        const finalProfile = imported.profile ?? cloudProfile;
        this.saveLastSyncedHash(finalProfile);
        this.pendingConflict = null;
        return {
          success: true,
          status: 'downloaded',
          profile: finalProfile,
          fileId: existing.id,
          message: `Restored Level ${cloudProfile.highestUnlockedLevel} save from Google Drive!`,
        };
      }
      if (localHas && !cloudHas) {
        saveConflictBackup(cloudProfile);
        await this.uploadSaveFile(exportProfileJson(), existing.id);
        this.saveLastSyncedHash(localProfile);
        this.pendingConflict = null;
        return {
          success: true,
          status: 'uploaded',
          profile: localProfile,
          fileId: existing.id,
          message: 'Updated Google Drive with your device progress.',
        };
      }

      // If Drive matches our last-synced snapshot, only this device progressed — upload seamlessly.
      const cloudHash = canonicalProfileSnapshot(cloudProfile);
      const localHash = canonicalProfileSnapshot(localProfile);
      if (this.lastSyncedHash && cloudHash === this.lastSyncedHash) {
        await this.uploadSaveFile(exportProfileJson(), existing.id);
        this.saveLastSyncedHash(localProfile);
        this.pendingConflict = null;
        return {
          success: true,
          status: 'uploaded',
          profile: localProfile,
          fileId: existing.id,
          message: 'Synced latest progress to Google Drive.',
        };
      }
      if (this.lastSyncedHash && localHash === this.lastSyncedHash) {
        saveConflictBackup(localProfile);
        const imported = importProfileJson(JSON.stringify(cloudProfile));
        const finalProfile = imported.profile ?? cloudProfile;
        this.saveLastSyncedHash(finalProfile);
        this.pendingConflict = null;
        return {
          success: true,
          status: 'downloaded',
          profile: finalProfile,
          fileId: existing.id,
          message: `Synced newer Level ${cloudProfile.highestUnlockedLevel} save from Google Drive.`,
        };
      }

      this.pendingConflict = {
        localProfile,
        cloudProfile,
        fileId: existing.id,
      };
      return {
        success: false,
        status: 'conflict',
        localProfile,
        cloudProfile,
        fileId: existing.id,
        message: 'Device and Google Drive have different progress. Choose which save to keep.',
      };
    } catch (err) {
      return {
        success: false,
        status: 'error',
        message: err instanceof Error ? err.message : 'Google Drive sync failed.',
      };
    }
  }

  public async resolveConflictChoice(
    choice: 'local' | 'cloud',
    localProfile: PlayerProfile,
    cloudProfile: PlayerProfile,
    fileId?: string
  ): Promise<ColourDriveSyncResult> {
    try {
      if (choice === 'cloud') {
        saveConflictBackup(localProfile);
        saveProfile(cloudProfile);
        this.saveLastSyncedHash(cloudProfile);
        this.pendingConflict = null;
        return {
          success: true,
          status: 'downloaded',
          profile: cloudProfile,
          message: 'Restored Google Drive save (previous device save backed up locally).',
        };
      } else {
        saveConflictBackup(cloudProfile);
        await this.uploadSaveFile(
          JSON.stringify({ schema: 'colourcollector_backup_v1', exportedAt: new Date().toISOString(), profile: localProfile }, null, 2),
          fileId
        );
        this.saveLastSyncedHash(localProfile);
        this.pendingConflict = null;
        return {
          success: true,
          status: 'uploaded',
          profile: localProfile,
          message: 'Kept device save & updated Google Drive (overwritten Drive save backed up locally).',
        };
      }
    } catch (err) {
      return {
        success: false,
        status: 'error',
        message: err instanceof Error ? err.message : 'Failed to resolve conflict.',
      };
    }
  }
}

export const colourDriveSync = new ColourCollectorGoogleDriveSync();
