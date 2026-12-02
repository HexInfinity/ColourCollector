# Changelog

## [1.1.0] - 2026-12-02
- Aligned app versioning to `1.1.0` (with dynamic CI `versionName` `1.1.0.<run>` and progressive `ANDROID_VERSION_CODE = 100 + GITHUB_RUN_NUMBER`) and added `version:check`.
- Made Google Drive `appDataFolder` sync complete across all `PlayerProfile` fields (`assists`, settings, themes, difficulty, points, and per-mode progress).
- Added automatic background Drive sync on level completion, assist usage/purchase, mode/level selection, app startup, and foreground resume.
- Persisted Drive sync enabled state, token metadata, and last-synced snapshot hash in `@capacitor/preferences` + `localStorage` with silent re-auth so sync remains active post-upgrade.

## [0.2.0] - 2026-12-01
- Added native mobile Export/Import JSON (`@capacitor/filesystem`, `@capacitor/share`), `@capacitor/preferences` mirroring, 100 KB import validation, and a Copy/Paste JSON fallback.
- Added user-owned Google Drive `appDataFolder` sync (`colourcollector_save_v1.json`) via `@capgo/capacitor-social-login` and Google Identity Services with side-by-side conflict confirmation and local losing-save backup.
- Added `scripts/configure-android.mjs` and persistent keystore + automated `ANDROID_VERSION_CODE` CI signing for in-place updates.
- Added `public/privacy.html` and in-app Backup & Privacy modal.
