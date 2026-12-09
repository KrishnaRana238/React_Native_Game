# TicTacToe07 — Final Delivery Report

_Last updated: 2026-12-10 (Asia/Shanghai)_

## 1. GitHub

| Item | Value |
| --- | --- |
| Repository | `https://github.com/KrishnaRana238/React_Native_Game` |
| Working branch | `deploy/render-backend` |
| Push status | **Pushed successfully** (`4c0e78d..c45e293`) |
| Local == remote | yes — HEAD `c45e293` |
| Force-push used | no |

Commits on the branch:

```
c45e293  Add TicTacToe07 production delivery report
16adcfd  Add persistent Postgres storage and production backend config for TicTacToe07
4c0e78d  Add Render backend deployment setup
```

Verified before pushing: no `.env`, keystore, service-account file or database password is tracked, and `TicTacToe07/.gitignore` correctly excludes `backend/.env`. Nothing was force-pushed or discarded.

Note: the CI workflow (`.github/workflows/tic-tac-toe-07.yml`) could **not** be pushed with the current OAuth app token because it lacks the GitHub `workflow` scope. It is preserved intact on the local branch `ci-workflow-commit` (`795cf3e`). See §7.

## 2. Render

| Item | Value |
| --- | --- |
| Service | `https://tictactoe07-backend.onrender.com` (id `srv-dccpnpnavr4c739qs050`) |
| Account | "Krishna's workspace" — `krishnarana3002@gmail.com` |
| Repository connection | `KrishnaRana238/React_Native_Game`, branch `deploy/render-backend`, root dir `TicTacToe07/backend` |
| Auto-deploy | **enabled**, trigger = `commit` (verification push made with this report) |
| Deployed commit | `c45e293` — deploy `dep-dccrf7vb9u1s739trod0`, status `live` |
| Health check | `200 {"ok":true}` |

## 3. Database — persistence is **ACTIVE**

| Item | Value |
| --- | --- |
| Instance | Render Postgres `tictactoe07-db`, id `dpg-dccpvcdg1s2s73fegl50-a`, Singapore, v16 |
| `DATABASE_URL` | Set on the service (internal connection string) |
| Schema initialization | Automatic on boot via `CREATE TABLE IF NOT EXISTS` (`user_profiles`, `matches`) — non-destructive |
| Production persistence | **Verified active** (see proof) |
| Expiry | Free plan expires **2027-01-08** — upgrade before then |

**Proof that data survives a restart (not just "configured"):** created match `m_9d0838716a9ffda2` with board `["X",null,null,null,"O",null,null,null,null]`, then restarted the service via the Render API (HTTP 200). After the restart, `GET /api/matches/m_9d0838716a9ffda2` returned the identical board and `GET /api/matches/active` listed the same match.

```
matchIdSurvived=true  boardSurvived=true  activeStateSurvived=true
```

If the database is ever unreachable the backend degrades to in-memory storage instead of failing (logged as `[persistence] database unavailable, continuing in memory`).

## 4. Android

| Item | Value |
| --- | --- |
| APK | [TicTacToe07-release.apk](computer:///Users/krishnarana/Desktop/react/TicTacToe07/TicTacToe07-release.apk) — 68,205,908 bytes, SHA-256 `29f3748f286c0014a0052081af5055a6efd201ec796ad0b2a0f3bd37c17f0ae2` |
| AAB | `android/app/build/outputs/bundle/release/app-release.aab` — 50,477,589 bytes, SHA-256 `7ffcadf5b38a1399569db0de1ae9bba564ed7f0a33eab6aac426a2d1849dd486` |
| Package | `com.tictactoe07` |
| Version | versionCode `1`, versionName `1.0` |
| Signing | V2, Android **debug** keystore (SHA-256 `fac61745…33b9c`) — installable/shareable, not Play-Store-ready |
| Release `BuildConfig` | `DEBUG=false`, `AUTH_API_URL="https://tictactoe07-backend.onrender.com"` |
| Emulator/debug address in release | none — `10.0.2.2:8787` is absent from the release DEX |
| JS bundle | Embedded (`assets/index.android.bundle`) — no Metro required |

## 5. Testing

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | 0 errors |
| `npx eslint .` | 0 errors (82 warnings) |
| `npx jest --ci` | 3 suites, 22/22 tests pass |
| Backend `npm run build` | success |
| Backend health (production) | `200 {"ok":true}` |
| Auth probes | unauth `401`, bad token `401`, bad body `400`, guest mint `200` |
| Online matchmaking (two real clients, production) | pass |
| Move sync / turn enforcement | pass (`409` out of turn, `400` occupied cell) |
| Win detection (identical on both clients) | pass |
| Rematch | pass (new match id) |
| WebSocket `wss://` auth + ping/pong | pass |
| **Production persistence across restart** | pass (`matchIdSurvived=true boardSurvived=true activeStateSurvived=true`) |
| Emulator run | **Not possible** — sandbox denies hardware virtualization (`HVF error: HV_DENIED`) |
| Physical two-device test | **Not performed** — no device attached (`adb devices` empty) |

## 6. Security review

- No API secrets tracked in git; the database password is not in any commit.
- Discord client secret and Firebase Admin private key are **not** present in the APK.
- Discord secret remains server-side only (`.env` → Render env vars).
- `.env` correctly gitignored; only `.env.example` placeholders are committed.
- Release build contains the production HTTPS URL and no emulator/localhost address.

## 7. Remaining work (only what genuinely needs you)

1. **Release keystore** — only the debug keystore exists. Create a real keystore and reference it in `signingConfigs.release` before publishing to Play. (Never overwrite the existing keys.)
2. **CI workflow** — grant the GitHub token the `workflow` scope, then push branch `ci-workflow-commit` (the workflow runs backend build, app type-check/lint/test, and an Android debug build).
3. **Upgrade the Render Postgres plan** before 2027-01-08.
4. **Device testing** — install the APK on a real phone to confirm startup, login, offline play and online play. This could not be done here (no device; emulator blocked by the sandbox).
