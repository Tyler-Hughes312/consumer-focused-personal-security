# Personal Security

Consumer-focused personal cybersecurity desktop app. Monitor connections, enforce HTTPS, control VPN, check links, Wi‑Fi safety, DNS guidance, camera/mic use, update status, and password-breach awareness. Single codebase for Windows, macOS, and Linux.

## Stack

- **Electron** — main process and window
- **React** + **TypeScript** — renderer UI
- **Vite** — renderer build and dev server
- **electron-store** — persisted settings

## Project structure

- `src/main/` — Electron main process (window, IPC, settings store)
- `src/renderer/` — React app (Dashboard, Connections, Check link, Settings)
- `src/shared/` — types and constants used by both (e.g. `SecurityState`, `ConnectionEntry`, `AppSettings`)

## Setup

```bash
npm install
```

## Run

**Development** (Vite dev server + Electron):

```bash
npm run dev
```

**Production build**:

```bash
npm run build
npm start
```

Use `npm start` (not `npx electron .`) so the app runs in production mode and loads the built UI correctly.

**Package** (distributable app):

```bash
npm run package
```

Platform-specific:

- `npm run package:mac`
- `npm run package:win`
- `npm run package:linux`

## End-to-End Encryption (E2EE)

User data (app settings, including rules and preferences) is **encrypted locally before storage** when the OS supports it:

- **Crypto**: [TweetNaCl](https://github.com/dchest/tweetnacl-js) (NaCl secretbox, XSalsa20-Poly1305) for authenticated symmetric encryption.
- **Key storage**: The data encryption key (DEK) is protected with [Electron safeStorage](https://www.electronjs.org/docs/latest/api/safe-storage) (macOS Keychain, Windows DPAPI, or Linux libsecret when available).
- **Behavior**: Settings are serialized to JSON, encrypted with a random key, and only the ciphertext is written to disk. The key is stored in the OS keychain. If safeStorage is unavailable (e.g. some Linux setups), settings are stored in plain form; no passphrase is required for normal use.
- **Migration**: Existing plain settings are automatically re-saved in encrypted form on first load when E2EE is available.

IPC: `settings:isE2EEEnabled` returns whether E2EE is active for the current session.

## IPC channels (for other agents)

- `security:getState` — get current security state
- `security:setSetting` — update a setting by key
- `security:onEvent` — subscribe to security events (push from main)
- `connections:list` — get current connection list (main pushes `connections-updated` via `security:onEvent`)
- `settings:load` / `settings:save` — load/save full settings
- `settings:isE2EEEnabled` — whether settings are stored with E2EE (keychain available)
- `link:check`, `wifi:getStatus`, `dns:getGuidance`, `privacy:getCamMic`, `updates:getStatus`, `passwords:checkBreach`

### Secure networking

All outbound HTTPS from the main process uses a **secure HTTP client** so traffic is never sent over weaker TLS or with disabled certificate validation:

- **TLS 1.3** — minimum (and only) version for HTTPS; latest secure HTTP encryption.
- **HSTS** — we only connect over HTTPS; HTTP Strict Transport Security is respected where servers send it.
- **Certificates** — validated by default (`rejectUnauthorized: true`); no custom CAs unless documented.

Implementation: `src/main/secureNetworking/secureFetch.ts` (Node `https` with `minVersion: 'TLSv1.3'` and default cert validation). Breach check, HTTPS proxy “supports HTTPS?” probe, and any other main-process HTTPS should use `secureFetch`. SSL health checks use TLS 1.3 and report cert validity without sending user data over the probe connection.

If other platforms are added: **Android** — OkHttp + TLS 1.3 extensions; **iOS** — URLSession with App Transport Security (ATS); **Web** — Fetch/XHR with strong TLS (browser-enforced).

### Breach check (passwords)

The **breach check** uses [k-anonymity](https://blog.mozilla.org/security/2018/06/25/scanning-breached-accounts-k-anonymity/): we hash your email with SHA-1 and send only the first 6 characters of the hash to the Have I Been Pwned range API. Your full email is never sent. No breach data is stored; the check is one-time per request. Requests use the secure fetch (TLS 1.3, certificate validation).

### Connection monitor (admin / elevation)

- **Windows**: `Get-NetTCPConnection` works for the current user; full process names for all users may require running as Administrator.
- **macOS**: `lsof -i` may require Full Disk Access for some process names.
- **Linux**: `ss -tunap` and `/proc` require no elevation; connection data is readable.

Shared types are in `src/shared/types.ts` for use by connection monitor, VPN, HTTPS, link checker, Wi‑Fi, DNS, camera/mic, updates, and breach-check modules.

### Block/allow rules (monitor-only)

In **Settings → Rules** you can define allowlist and blocklist rules by **process name** (e.g. `chrome.exe`) or **domain/host** (e.g. `example.com` or `192.168.1.1`). Matching is substring-based and case-insensitive.

- **Block by default** (advanced): when enabled, only allowlisted processes/domains are considered allowed for external connections; everything else is treated as “would block”.
- **Enforcement**: The app currently runs in **monitor-only** mode: the Connections view shows which connections **would be blocked** or **allowed** according to your rules, but no OS firewall rules are added and no traffic is actually blocked. This avoids requiring admin rights or modifying system firewall configuration. A future version may offer an optional “Enable firewall rules” toggle to enforce blocking via the OS firewall (Windows Firewall, macOS pf, or Linux iptables/ufw); that would require administrator privileges and clear user consent.
