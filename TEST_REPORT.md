# Test Report — Personal Security App

**Date:** 2025-03-02  
**Scope:** Full codebase (main, renderer, shared). Read-mostly review + recommended test layout.

---

## 1. Current test status

- **No application tests exist.** The only test files found are inside `node_modules` (dependencies).
- **package.json** has no `test` or `scripts.test` entry. No test runner (Vitest, Jest, etc.) is configured.
- **Recommendation:** Add a test script and a test layout before or in parallel with feature work.

---

## 2. Recommended test layout

### 2.1 Tooling

- **Runner:** Vitest (fits Vite/ESM, fast, same config as renderer).
- **Main/renderer:** Use Vitest for both; for main process tests, use a separate config or `vitest.config.main.ts` that targets `src/main` and `src/shared` with Node environment.
- **Optional:** Playwright or Electron-specific E2E later for one critical flow.

### 2.2 Directory structure

```
src/
  main/           → unit tests alongside or in __tests__/
  shared/         → unit tests in __tests__/ or *.test.ts
  renderer/       → component tests next to components or in __tests__/
```

Suggested locations:

| Area | Location | Notes |
|------|----------|--------|
| Main unit | `src/main/__tests__/` or `src/main/**/*.test.ts` | Mock `child_process`, `electron` (ipcMain, etc.), `fs` |
| Shared unit | `src/shared/__tests__/` or `src/shared/*.test.ts` | Pure logic; no mocks needed for types/rules |
| Renderer | `src/renderer/__tests__/` or `*.test.tsx` | Mock `window.electronAPI` |

### 2.3 Concrete files and scenarios to add

**Shared (high value, no I/O):**

| File | Scenarios |
|------|-----------|
| `src/shared/rules.test.ts` | `wouldBeBlocked`: local conn → false; blocklist match → true; allowlist match when blockByDefault → false; empty rules → not blocked. |
| (optional) `src/shared/types.test.ts` | Validate `DEFAULT_SETTINGS` shape or schema if you add runtime validation. |

**Main – connection monitor:**

| File | Scenarios |
|------|-----------|
| `src/main/connectionMonitor.test.ts` | `isExternalIp`: 10.0.0.1, 192.168.1.1, 127.0.0.1, ::1 → false; 8.8.8.8, 1.2.3.4 → true; empty, *, 0.0.0.0 → false; fe80:: → false. Mock `execFile`; `getConnections` Windows/Darwin/Linux return normalized `ConnectionEntry[]`. |

**Main – link check (pure heuristics):**

| File | Scenarios |
|------|-----------|
| `src/main/linkCheck/heuristics.test.ts` | `checkHeuristics`: empty → safe: false; invalid URL → safe: false; valid https → safe: true; IP hostname → suspicious; risky TLD (e.g. .tk) → suspicious; too many subdomains → suspicious; non-ASCII hostname → suspicious. |

**Main – store:**

| File | Scenarios |
|------|-----------|
| `src/main/store.test.ts` | Mock electron-store. `loadSettings()` returns merged defaults; `saveSettings(partial)` then `loadSettings()` reflects partial; `mergeRules` with invalid raw (non-array, wrong types) falls back to defaults. |

**Main – IPC:**

| File | Scenarios |
|------|-----------|
| `src/main/ipc.test.ts` | Mock ipcMain, connectionMonitor, vpn, store, etc. Handlers: `security:getState` returns current state; `connections:list` returns connections; `settings:load` returns loadSettings(); `link:check` with URL returns LinkCheckResult; `passwords:checkBreach` when disabled returns checked: false; validate `security:setSetting` updates and persists. No real timers; mock sendToRenderer. |

**Renderer (component/integration):**

| File | Scenarios |
|------|-----------|
| `src/renderer/views/CheckLink.test.tsx` | Mock `window.electronAPI.link.check`, `settings.load`. Submit URL → check called; result displays safe/suspicious and reason. |
| `src/renderer/views/Settings.test.tsx` | Mock `window.electronAPI.settings.load/save`. Load shows defaults; toggle section saves partial; restore defaults calls save with DEFAULT_SETTINGS. |
| (integration) | One full flow: e.g. “get connections → IPC → renderer displays list” or “change setting → save → reload → setting persisted” (can be Vitest + mocked IPC or E2E). |

---

## 3. Coverage gaps (critical paths)

| Path | Coverage | Notes |
|------|----------|--------|
| Connection monitor | None | Platform-specific `getConnections*` and `isExternalIp` untested. |
| VPN status | None | Platform impls (darwin/linux/win32) untested; should be mocked in unit tests. |
| Settings load/save | None | Store merge and persistence untested. |
| IPC handlers | None | No tests for channel names, payload shapes, or error paths. |
| Link check | None | Heuristics and invalid/malformed URL handling untested. |
| Breach check | None | k-anonymity flow, network errors, 404, invalid JSON response untested (mock fetch). |
| Rules (wouldBeBlocked) | None | Block/allow and blockByDefault logic untested. |

---

## 4. Determinism and best practices

- **No existing tests to audit.** For new tests:
  - Use mocks for: `child_process.execFile`, `fetch`, `ipcMain`/`ipcRenderer`, `electron-store`, and any platform-specific APIs.
  - Avoid real timeouts: use fake timers (Vitest `vi.useFakeTimers`) for intervals/polls in IPC or connection monitor.
  - Do not depend on live VPN, Wi‑Fi, or real network unless in a documented, optional E2E suite.
  - Prefer **describe-scenario** naming, e.g. `describe('isExternalIp', () => { it('returns false for 10.0.0.1', ...) })`.
  - Share setup in `beforeEach` or helpers (e.g. create mock store, default SecurityState) to avoid duplication.

---

## 5. Integration test (recommended)

Add at least one flow that goes through IPC and renderer:

- **Option A:** “Connections list”: mock `security.getState()` and `security.onEvent('connections-updated', list)`; render Connections view; assert table shows expected rows and “External” column.
- **Option B:** “Settings persist”: mock `settings.load` and `settings.save`; change a setting in Settings view, call save; in test, reload (or call load again) and assert the changed value is present.

Both can be done with Vitest + mocked `window.electronAPI` and no real Electron main process.

---

## 6. Summary

| Item | Status |
|------|--------|
| Existing tests | None in app code |
| Test script in package.json | Missing — add `"test": "vitest run"` (or similar) |
| Recommended new tests | See tables above (shared rules + types, connectionMonitor isExternalIp + getConnections mocks, link heuristics, store, IPC handlers, CheckLink/Settings components, one integration flow) |
| Flaky / live dependencies | N/A (no tests yet); ensure new tests mock IPC, network, and OS. |
