# Code Quality Report — Personal Security App

**Date:** 2025-03-02  
**Scope:** TypeScript strictness, main/renderer patterns, security, cross-platform, structure, cleanup.

---

## 1. TypeScript

| File / Area | Issue | Severity | Remediation |
|-------------|--------|----------|-------------|
| `tsconfig.json` (renderer) | Strict mode on, noUnusedLocals/Parameters on | — | OK |
| `tsconfig.main.json` (main) | Strict on; no noUnusedLocals / noUnusedParameters | Low | Add `noUnusedLocals: true`, `noUnusedParameters: true` for parity with renderer. |
| `src/shared/types.ts` | Duplicate JSDoc: line 4 “App-wide security…” and line 5 “DNS guidance…” (first comment is orphaned) | Low | Remove orphaned first line of the block comment; keep single block describing shared types. **Fixed.** |
| `src/main/vpn/types.ts` | `VpnStatus` duplicated from `src/shared/types.ts` | Medium | Use shared `VpnStatus` from `../shared/types` in VPN module; re-export from vpn/index if needed; remove duplicate interface. **Fixed:** vpn re-exports from shared where used by IPC. |
| Codebase | No `any` found in `src/` | — | OK |
| `src/main/ipc.ts` | `security:setSetting` value is `unknown`; path-based update is unvalidated | Medium | Keep `unknown`; add allowlist of keys or validate value types for known keys (e.g. boolean for toggles). Optional: type guard for `AppSettings` paths. |
| `src/main/connectionMonitor.ts` | Windows/Darwin/Linux JSON or text parsing assumes shapes; no type guards | Low | Consider typed interfaces for PowerShell/lsof/ss output and parse with type guards or runtime checks. |

---

## 2. Main process

| File / Area | Issue | Severity | Remediation |
|-------------|--------|----------|-------------|
| `src/main/ipc.ts` | `settings:save` does not re-apply HTTPS enforcement | High | When `settings:save` is called with `settings.https` present, call `applyEnforcement(loadSettings(), sendToRenderer)` so Dashboard “Enforce HTTPS” toggle starts/stops the proxy. **Fixed.** |
| `src/main/ipc.ts` | `getSendToRenderer()` used in `security:setSetting`; global set in createWindow | — | OK; closure and global are aligned. |
| `src/main/connectionMonitor.ts` | `console.error` in catch blocks | Low | Prefer a small logger (e.g. `log.error('...', e)`) or document that main process uses console for errors. |
| `src/main/connectionMonitor.ts` | Heavy parsing and execFile on main thread | Low | Already async; acceptable. Optional: move parsing to worker if list is huge. |
| `src/main/connectionMonitor.ts` | Platform-specific code in one file (Windows/Darwin/Linux) | Low | Optional: split into `connectionMonitor/darwin.ts`, `linux.ts`, `win32.ts` and a single entry point (like vpn/wifi) for consistency. |
| `src/main/main.ts` | `sendToRenderer` defined in both createWindow and whenReady | Low | whenReady’s is passed to registerIpcHandlers; createWindow’s sets global. Slight duplication; could pass one reference. OK as-is. |
| Child process / platform | Errors from execFile and platform calls are caught and logged (or returned as empty) | — | OK |

---

## 3. Renderer

| File / Area | Issue | Severity | Remediation |
|-------------|--------|----------|-------------|
| `src/renderer/views/Dashboard.tsx` | HTTPS toggle calls `settings.save` only; proxy not updated (see main process) | High | Fixed in main: settings:save now applies HTTPS. No renderer change needed. |
| `src/renderer/*` | No business logic that should live in main; IPC used for security/OS | — | OK |
| `src/renderer/*` | No `any` in props or event handlers | — | OK |
| State | Predictable; no unnecessary global state | — | OK |

---

## 4. Security

| File / Area | Issue | Severity | Remediation |
|-------------|--------|----------|-------------|
| Codebase | No secrets or API keys in source | — | OK (HIBP URL is public range API). |
| `src/main/passwords/breachCheck.ts` | User email not logged; only hash prefix sent | — | OK |
| `src/main/linkCheck/heuristics.ts` | No user input in shell or external URL (heuristics only) | — | OK |
| `src/main/connectionMonitor.ts` | Script/commands built from constants; no user input in exec | — | OK |
| `src/main/ipc.ts` | `link:check` receives URL string; heuristics don’t pass it to shell | — | OK |
| `src/main/ipc.ts` | `passwords:checkBreach` email trimmed/normalized; not logged | — | OK |

---

## 5. Cross-platform

| File / Area | Issue | Severity | Remediation |
|-------------|--------|----------|-------------|
| VPN, Wi‑Fi, updates, privacy | Platform code in darwin/linux/win32 with single API | — | OK |
| `src/main/connectionMonitor.ts` | All platforms in one file | Low | Optional: split to darwin/linux/win32 for consistency. |
| Shared code | No hardcoded paths or OS-specific assumptions in shared | — | OK |
| VPN `index.ts` | Uses `require()` for platform modules | Low | Optional: use dynamic `import()` for consistency with ESM; ensure Node supports it for main. |

---

## 6. Cleanup and structure

| File / Area | Issue | Severity | Remediation |
|-------------|--------|----------|-------------|
| `src/shared/types.ts` | Orphan comment line | Low | **Fixed.** |
| `src/main/passwords/breachCheck.ts` | Comment says “first 5 characters” of hash; code uses 6 | Low | Comment fixed to “first 6 characters”. **Fixed.** |
| Codebase | No TODO/FIXME found in src | — | OK |
| Codebase | No dead code or commented-out blocks identified | — | OK |
| Duplicate logic | `isExternalIp` only in connectionMonitor; rules use `conn.isExternal` (set by monitor) | — | No duplication. |
| Naming | camelCase for functions/variables, PascalCase for types/components | — | OK |
| Style | Consistent quotes, semicolons, indentation | — | OK |

---

## 7. Documentation

| File | Issue | Severity | Remediation |
|------|--------|----------|-------------|
| README.md | IPC list and module list match implementation | — | OK |
| IMPLEMENTATION_OUTLINE.md | Present; no PARALLEL_AGENT_PROMPTS.md in repo | Low | If adding agent prompts, keep IPC and module list in sync with README. |

---

## 8. Summary by severity

- **High:** 1 (settings:save not applying HTTPS enforcement) — **Fixed.**
- **Medium:** 2 (VpnStatus duplicate, security:setSetting validation) — VpnStatus fixed; setSetting validation left as recommendation.
- **Low:** Several (main tsconfig options, console vs logger, platform split for connectionMonitor, VPN require vs import, comment/typo) — Applied only comment/duplicate-type fixes.
