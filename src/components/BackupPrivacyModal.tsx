import React, { useRef, useState } from 'react';
import { Cloud, Download, RefreshCw, ShieldCheck, Upload, X } from 'lucide-react';
import {
  exportBackupSmart,
  exportProfileJson,
  getConflictBackup,
  importProfileJson,
  restoreConflictBackup,
} from '../game/storage';
import { colourDriveSync } from '../game/googleDriveSync';
import type { PlayerProfile } from '../game/types';

declare const __APP_VERSION__: string | undefined;

interface BackupPrivacyModalProps {
  onProfileRestored: (profile: PlayerProfile) => void;
  onClose: () => void;
}

export const BackupPrivacyModal: React.FC<BackupPrivacyModalProps> = ({
  onProfileRestored,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isDriveSignedIn, setIsDriveSignedIn] = useState(
    () => colourDriveSync.isSignedIn() || colourDriveSync.isSyncEnabled(),
  );
  const [conflict, setConflict] = useState<{
    localProfile: PlayerProfile;
    cloudProfile: PlayerProfile;
    fileId?: string;
  } | null>(() => colourDriveSync.getPendingConflict());
  const [hasConflictBackup, setHasConflictBackup] = useState(() => Boolean(getConflictBackup()));
  const [showTextBackup, setShowTextBackup] = useState(false);
  const [manualText, setManualText] = useState('');

  const handleExport = async () => {
    const res = await exportBackupSmart();
    setManualText(res.json);
    if (res.method === 'share') {
      setStatusMsg('Share sheet opened — save your backup JSON anywhere!');
    } else if (res.method === 'clipboard') {
      setStatusMsg('Backup JSON copied to clipboard! (Also shown below)');
      setShowTextBackup(true);
    } else if (res.method === 'download') {
      setStatusMsg(`Exported ${res.filename}`);
    } else {
      setShowTextBackup(true);
      setStatusMsg('Copy the JSON text below to save your backup.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 100 * 1024) {
      setStatusMsg('Backup file exceeds maximum allowable size (100 KB).');
      return;
    }
    const text = await file.text();
    const res = importProfileJson(text);
    if (!res.ok || !res.profile) {
      setStatusMsg(res.error ?? 'Failed to restore backup.');
      return;
    }
    onProfileRestored(res.profile);
    setStatusMsg('Backup restored successfully!');
  };

  const handleRestoreManualText = () => {
    if (!manualText.trim()) return;
    const res = importProfileJson(manualText);
    if (!res.ok || !res.profile) {
      setStatusMsg(res.error ?? 'Failed to restore backup.');
      return;
    }
    onProfileRestored(res.profile);
    setStatusMsg('Backup restored from pasted JSON!');
  };

  const handleDriveSignIn = async () => {
    setIsSyncing(true);
    setStatusMsg('Connecting to your Google Drive...');
    try {
      const authRes = await colourDriveSync.signInWithGoogleDrive();
      if (!authRes.success) {
        setStatusMsg(authRes.error ?? 'Google Drive sign-in cancelled.');
        return;
      }
      setIsDriveSignedIn(true);
      const syncRes = await colourDriveSync.sync();
      if (syncRes.status === 'conflict' && syncRes.localProfile && syncRes.cloudProfile) {
        setConflict({ localProfile: syncRes.localProfile, cloudProfile: syncRes.cloudProfile, fileId: syncRes.fileId });
      } else if (syncRes.success && syncRes.profile) {
        onProfileRestored(syncRes.profile);
        setHasConflictBackup(Boolean(getConflictBackup()));
      }
      setStatusMsg(syncRes.message);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDriveSync = async () => {
    setIsSyncing(true);
    setStatusMsg('Syncing with Google Drive...');
    try {
      const syncRes = await colourDriveSync.sync();
      if (syncRes.status === 'conflict' && syncRes.localProfile && syncRes.cloudProfile) {
        setConflict({ localProfile: syncRes.localProfile, cloudProfile: syncRes.cloudProfile, fileId: syncRes.fileId });
      } else if (syncRes.success && syncRes.profile) {
        onProfileRestored(syncRes.profile);
        setHasConflictBackup(Boolean(getConflictBackup()));
      }
      setStatusMsg(syncRes.message);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleResolveConflict = async (choice: 'local' | 'cloud') => {
    if (!conflict) return;
    setIsSyncing(true);
    try {
      const res = await colourDriveSync.resolveConflictChoice(choice, conflict.localProfile, conflict.cloudProfile, conflict.fileId);
      if (res.success && res.profile) {
        onProfileRestored(res.profile);
        setConflict(null);
        setHasConflictBackup(Boolean(getConflictBackup()));
      }
      setStatusMsg(res.message);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleUndoConflict = () => {
    const restored = restoreConflictBackup();
    if (restored) {
      onProfileRestored(restored);
      setHasConflictBackup(Boolean(getConflictBackup()));
      setStatusMsg('Restored pre-sync backup!');
    }
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(6, 8, 22, 0.82)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        zIndex: 1000,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 400,
          maxHeight: '90vh',
          overflowY: 'auto',
          background: '#171a36',
          border: '1px solid rgba(255,255,255,0.16)',
          borderRadius: 18,
          padding: 16,
          color: '#f8fafc',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={20} style={{ color: '#34d399' }} />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>
              Backup &amp; Privacy{' '}
              <span style={{ fontSize: 11, opacity: 0.75 }}>
                v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.1.0'}
              </span>
            </h2>
          </div>
          <button type="button" className="icon-pill" onClick={onClose} aria-label="Close backup modal">
            <X size={16} />
          </button>
        </div>

        <div style={{ background: 'rgba(0,0,0,0.28)', borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 13.5, fontWeight: 700 }}>Local Save Export &amp; Import</div>
          <p style={{ margin: 0, fontSize: 12, color: '#cbd5e1' }}>
            Export a JSON backup or copy your save text before switching devices.
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="speed-pill active" style={{ flex: 1, justifyContent: 'center', padding: '8px 10px' }} onClick={() => void handleExport()}>
              <Download size={14} />
              <span>Export JSON</span>
            </button>
            <button type="button" className="speed-pill" style={{ flex: 1, justifyContent: 'center', padding: '8px 10px' }} onClick={() => fileInputRef.current?.click()}>
              <Upload size={14} />
              <span>Import JSON</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json,text/plain"
              style={{ display: 'none' }}
              onChange={(e) => void handleFileChange(e)}
            />
          </div>
          <button
            type="button"
            onClick={() => {
              const next = !showTextBackup;
              setShowTextBackup(next);
              if (next && !manualText) setManualText(exportProfileJson());
            }}
            style={{ background: 'none', border: 'none', color: '#fde68a', fontSize: 11.5, textAlign: 'left', padding: 0, cursor: 'pointer', textDecoration: 'underline' }}
          >
            {showTextBackup ? 'Hide Copy / Paste Save Text' : 'Copy / Paste Save Text (Mobile Fallback)'}
          </button>
          {showTextBackup && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <textarea
                value={manualText}
                onChange={(e) => setManualText(e.target.value)}
                rows={3}
                style={{ width: '100%', fontSize: 11, fontFamily: 'monospace', background: 'rgba(0,0,0,0.4)', color: '#fff', borderRadius: 8, padding: 6 }}
              />
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="speed-pill"
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => {
                    const txt = exportProfileJson();
                    setManualText(txt);
                    void navigator.clipboard?.writeText(txt).then(() => setStatusMsg('Copied JSON to clipboard!')).catch(() => {});
                  }}
                >
                  Copy JSON
                </button>
                <button type="button" className="speed-pill active" style={{ flex: 1, justifyContent: 'center' }} onClick={handleRestoreManualText}>
                  Restore Pasted JSON
                </button>
              </div>
            </div>
          )}
          {statusMsg && <div style={{ fontSize: 12, color: '#fde68a', fontWeight: 600 }}>{statusMsg}</div>}
        </div>

        <div style={{ background: 'rgba(0,0,0,0.28)', borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13.5, fontWeight: 700 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Cloud size={15} style={{ color: '#93c5fd' }} />
              Google Drive Sync
            </span>
            <span style={{ fontSize: 11, opacity: 0.75 }}>
              {colourDriveSync.getNeedsReconnect()
                ? 'Reconnect Needed'
                : isDriveSignedIn
                  ? 'Auto-Sync On'
                  : 'Local Only'}
            </span>
          </div>
          <p style={{ margin: 0, fontSize: 12, color: '#cbd5e1' }}>
            Stores <code>colourcollector_save_v1.json</code> in your personal Google Drive AppData folder (zero developer servers).
          </p>
          {conflict && (
            <div style={{ padding: 8, borderRadius: 10, border: '1px solid #f59e0b', background: 'rgba(120,53,15,0.25)', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#fde68a' }}>Choose Which Save to Keep:</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="speed-pill" style={{ flex: 1, justifyContent: 'center' }} disabled={isSyncing} onClick={() => void handleResolveConflict('local')}>
                  Keep Device ({conflict.localProfile.points} pts)
                </button>
                <button type="button" className="speed-pill active" style={{ flex: 1, justifyContent: 'center' }} disabled={isSyncing} onClick={() => void handleResolveConflict('cloud')}>
                  Use Drive ({conflict.cloudProfile.points} pts)
                </button>
              </div>
            </div>
          )}
          {hasConflictBackup && !conflict && (
            <button
              type="button"
              onClick={handleUndoConflict}
              style={{ background: 'none', border: 'none', color: '#fde68a', fontSize: 11.5, textAlign: 'left', padding: 0, cursor: 'pointer', textDecoration: 'underline' }}
            >
              Undo last sync overwrite (restore pre-sync backup)
            </button>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            {isDriveSignedIn ? (
              <>
                <button type="button" className="speed-pill active" style={{ flex: 1, justifyContent: 'center', padding: '8px 10px' }} disabled={isSyncing} onClick={() => void handleDriveSync()}>
                  <RefreshCw size={14} />
                  <span>{isSyncing ? 'Syncing...' : 'Sync Drive'}</span>
                </button>
                <button
                  type="button"
                  className="speed-pill"
                  style={{ flex: 1, justifyContent: 'center', padding: '8px 10px' }}
                  disabled={isSyncing}
                  onClick={() => void colourDriveSync.signOut().then(() => { setIsDriveSignedIn(false); setStatusMsg('Disconnected from Google Drive.'); })}
                >
                  Disconnect
                </button>
              </>
            ) : (
              <button type="button" className="speed-pill active" style={{ width: '100%', justifyContent: 'center', padding: '8px 10px' }} disabled={isSyncing} onClick={() => void handleDriveSignIn()}>
                <Cloud size={15} />
                <span>{isSyncing ? 'Connecting...' : 'Sync with Google Drive'}</span>
              </button>
            )}
          </div>
        </div>

        <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
          Zero ads, zero trackers. <a href="/privacy.html" target="_blank" rel="noopener noreferrer" style={{ color: '#93c5fd' }}>Privacy Policy</a>
        </div>
      </div>
    </div>
  );
};
