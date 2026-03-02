# Consumer-Focused Personal Cybersecurity Tool — Implementation Outline

A desktop application that lets everyday consumers view, control, and configure their personal cyber security: VPN, SSL, connection monitoring, link safety, Wi‑Fi awareness, DNS security, camera/mic visibility, update status, and password-breach awareness.

---

## Phase 1: Foundation & Architecture

### 1.1 Project Setup
- **Stack choice**: Desktop app (e.g. Electron + React/TypeScript, or Tauri + React) for cross-platform (Windows, macOS, Linux).
- **Repo structure**: Monorepo or single app with clear modules: `core/`, `ui/`, `services/`, `config/`.
- **Tooling**: TypeScript, ESLint, Prettier, build (Vite or similar), packaging (electron-builder / Tauri).
- **Permissions**: Plan for elevated/admin permissions only where needed (e.g. network hooks, VPN); document and minimize scope.

### 1.2 Core Abstractions
- **Security “controls”**: VPN state, SSL enforcement, connection allow/block, link safety, Wi‑Fi awareness, DNS hardening, camera/mic visibility, update status, breach awareness.
- **Events**: Connection attempts, SSL failures, VPN state changes, link checks, Wi‑Fi changes, cam/mic use, update status — all as events the UI can subscribe to.
- **Settings store**: Persistent user preferences (which controls are on, allowlists, link-check on/off, DNS options, etc.) with safe defaults.

### 1.3 Security & Privacy by Design
- No telemetry or external calls unless user opts in; all logic local-first.
- Sensitive data (e.g. VPN credentials) in OS keychain/credential store, not plain config files.
- Code review checklist for any code that touches network or system APIs.

---

## Phase 2: Connection & Network Visibility

### 2.1 Connection Monitor
- **Goal**: “See what’s connecting” — list active and recent connections (process, remote host, port, protocol).
- **Implementation**: 
  - **Windows**: Use Windows API or netsh/Get-NetTCPConnection (with clear UX when admin required).
  - **macOS**: Use `lsof`, `netstat`, or system extensions (NetworkExtension) if you need deep visibility.
  - **Linux**: `/proc/net`, `ss`, `lsof`, or similar.
- **Output**: Normalize to a simple model: `ProcessName`, `RemoteAddress`, `RemotePort`, `Protocol`, `State`, `Timestamp`.
- **Refresh**: Polling or event-driven updates; throttle to avoid UI/CPU churn.

### 2.2 “External” vs “Local” Classification
- **Define**: “External” = outside local network (e.g. not 10.x, 172.16–31.x, 192.168.x, 127.x, link-local).
- **UI**: Show badges or filters: “External” / “Local” so users can focus on outbound internet traffic.
- **Optional**: Simple allowlist (e.g. “only these domains/IPs”) for power users.

### 2.3 Block / Allow Controls (Optional for v1)
- **Allowlist/blocklist**: Per-process or per-domain rules stored in your settings.
- **Enforcement**: 
  - **Option A**: Integrate with OS firewall (e.g. Windows Firewall, pf on macOS, iptables/nftables on Linux) to block by rule.
  - **Option B**: v1 = “monitor only” with clear “block this” UX that you implement in a later phase.

---

## Phase 3: SSL / HTTPS Enforcement

### 3.1 HTTP Request Interception (Concept)
- **Goal**: Warn or block plain HTTP (non-HTTPS) when user expects encryption.
- **Reality**: Browser traffic is hard to intercept without a local proxy or system-level TLS inspection (complex and risky).
- **Pragmatic approach**: 
  - **Option A**: Built-in **local HTTPS proxy** (e.g. small Node service) that browser or system points to; proxy blocks or redirects HTTP to HTTPS where possible and logs violations.
  - **Option B**: **Browser extension** (companion) that detects HTTP vs HTTPS and shows a badge or blocks (simpler, per-browser).
  - **Option C**: **Monitor only**: Scan local proxy logs or use OS/network APIs to report “HTTP connections” (e.g. by port 80 vs 443) from your connection monitor — no interception, just visibility.

### 3.2 SSL/TLS Health Checks
- **Out-of-band checks**: For domains user cares about, run periodic TLS checks (cert validity, protocol version, cipher strength) and show “SSL health” in UI.
- **Libraries**: Use a TLS library in your stack (e.g. Node `tls`) to connect and report expiry, chain, protocol.

### 3.3 User-Facing Controls
- **Toggle**: “Enforce HTTPS where possible” (if using proxy: redirect HTTP→HTTPS or block).
- **Alerts**: “Connection to example.com was over HTTP” with option to open in browser or add to allowlist.

---

## Phase 4: VPN Integration

### 4.1 VPN Status & Control
- **Goal**: Show “VPN on/off”, and optionally let user turn system VPN on/off from the app.
- **Implementation**: 
  - **Windows**: RasDial API or PowerShell/NetShell for built-in VPN; store-bought VPNs often have CLI or config files.
  - **macOS**: `scutil`, NetworkExtension, or vendor CLI.
  - **Linux**: `nmcli`, `systemd`, or vendor CLI.
- **Abstraction**: “VPN adapter” or “VPN profile” — name, state (connected/disconnected), optional “connect/disconnect” action.

### 4.2 VPN-Through-App (Optional / Later)
- **Option**: Ship or integrate an open-source VPN (e.g. WireGuard) and have the app create tunnels and manage keys.
- **Scope**: Key generation, config, “connect/disconnect” from UI; minimal key handling (prefer OS or WireGuard defaults).

### 4.3 Kill Switch (Optional)
- **Idea**: If VPN drops, “block all external traffic” until VPN is back (via firewall rules).
- **Implementation**: Use OS firewall to block outbound (except VPN interface) when VPN state becomes disconnected.

---

## Phase 4b: Link & Phishing Safety

### 4b.1 Link / URL checker
- **Goal**: Help users avoid malicious or phishing links before they click (e.g. paste a URL and get a safety verdict).
- **Implementation**: 
  - **Option A**: Integrate with a safe-browsing API (e.g. Google Safe Browsing, or an open blocklist) to check URLs; show “Looks safe” / “Reported” / “Unknown” with plain-language copy.
  - **Option B**: Local blocklist of known-bad domains/hosts (e.g. from PhishTank or similar), updated periodically; check pasted URLs against it.
- **UX**: “Check a link” input in the app; optional browser extension or share-target that sends URLs to the app for checking. No need to upload full browsing history—only what the user pastes or sends.

### 4b.2 Optional: Warn on suspicious patterns
- **Heuristic**: Flag URLs with misleading domains (e.g. “paypa1.com”), excessive subdomains, or known risky TLDs when user pastes them. Do not block—warn and suggest “double-check before clicking.”

---

## Phase 4c: Wi‑Fi & Network Safety

### 4c.1 Wi‑Fi awareness
- **Goal**: Tell users when they’re on open or untrusted Wi‑Fi and nudge them to use VPN.
- **Implementation**: 
  - **Windows**: WlanAPI or `netsh wlan show interfaces` to get current SSID and security type (WEP, WPA2, Open, etc.).
  - **macOS**: `system_profiler SPAirPortDataType` or `networksetup` to get current network and security.
  - **Linux**: `nmcli` or `iwconfig` to get SSID and security.
- **Classification**: “Secure” (WPA2/WPA3), “Weak” (WEP, or open), “Unknown.” Show on dashboard: “You’re on [SSID] — Secure” or “You’re on public Wi‑Fi. Consider turning on VPN.”

### 4c.2 Public Wi‑Fi reminder
- **Toggle**: “Remind me to use VPN on public Wi‑Fi.” When on open/weak Wi‑Fi and VPN is off, show a one-time toast or dashboard banner: “You’re on public Wi‑Fi. Turn on VPN for safer browsing?”

---

## Phase 4d: DNS Security & Privacy

### 4d.1 DNS hardening
- **Goal**: Encourage or enforce encrypted DNS (DoH / DoT) so ISPs and others can’t easily see which sites users visit.
- **Implementation**: 
  - **Detection**: Check if system or browser is using DoH/DoT (e.g. OS network config, or document “check your browser settings”).
  - **Guidance**: In-app instructions or deep links to enable DoH in Chrome/Firefox/Edge; recommend providers (e.g. Cloudflare 1.1.1.1, Quad9).
- **Optional**: If the app runs a local proxy or has system-level hooks, offer “Use encrypted DNS through this app” (e.g. forward DNS to a DoH endpoint and expose as local resolver).

### 4d.2 Ad / tracker blocking via DNS (optional)
- **Idea**: Optional “Block known ads and trackers” using a DNS blocklist (e.g. blocklist for DNS). Can be implemented as local DNS proxy or by guiding user to set DNS to a privacy-focused resolver that blocks ads/trackers.
- **Scope**: Clearly label “may break some sites”; allowlist for domains user wants to allow.

---

## Phase 4e: Camera & Microphone Visibility

### 4e.1 Who used my camera or mic?
- **Goal**: Privacy visibility—show which applications recently accessed camera or microphone so users can spot unexpected use.
- **Implementation**: 
  - **macOS**: Use `log show` (Camera, Microphone) or system APIs to detect recent access; or show “currently in use” via system indicators and document how to check in System Settings.
  - **Windows**: Use audit events or documented “App permissions” / Settings → Privacy; optionally enumerate processes that have handles to camera/mic devices.
  - **Linux**: v4l2, PulseAudio/PipeWire, or permission UIs; list recent or active access where possible.
- **UX**: “Privacy” or “Camera & mic” section: “These apps have used your camera recently” / “These apps have used your microphone recently” with timestamps or “right now.” Link to OS settings to revoke access.

### 4e.2 Alerts (optional)
- **Toggle**: “Notify me when an app uses my camera or microphone” (if OS or APIs support real-time or near-real-time events).

---

## Phase 4f: Software & OS Updates

### 4f.1 Update status
- **Goal**: Nudge users to keep OS and important software updated so known vulnerabilities are patched.
- **Implementation**: 
  - **OS**: Check for pending updates (e.g. Windows Update status, macOS Software Update, Linux package manager). Use OS commands or APIs; avoid parsing GUI. Show “Updates available” / “Up to date” / “Check failed.”
  - **Optional**: List a few “important apps” (e.g. browser, Zoom) and check version vs “latest” from a small manifest or update endpoint—only for apps the app explicitly knows about.
- **UX**: Dashboard card: “Your system: 3 updates available” with “Open update settings” link. Copy: “Keeping your device updated helps protect you.”

### 4f.2 Don’t be noisy
- **Frequency**: Check every 24–48 hours; don’t spam. Let user dismiss “remind me later” for 7 days.

---

## Phase 4g: Password & Breach Awareness

### 4g.1 Breach check (optional, privacy-safe)
- **Goal**: Let users check if an email (or username) has appeared in known data breaches so they can change passwords.
- **Implementation**: Use Have I Been Pwned (HIBP) API or similar with **k-anonymity**: send only a prefix of the hash of the email, get list of matching hash suffixes, check locally. No need to send full email to third party.
- **UX**: “Check if your email was in a breach” — user enters email, app shows “No known breaches” or “Found in N breaches” with short advice (“Change your password on those sites”).

### 4g.2 Password-manager nudge
- **In-app copy**: “Use a password manager to keep unique, strong passwords for each site.” Link to 1Password, Bitwarden, or similar. Optional: “Have you set up a password manager?” in onboarding or settings.

---

## Phase 5: User Experience & Dashboard

### 5.1 Main Dashboard
- **At a glance**: VPN status, “Enforce HTTPS” on/off, number of current external connections, last SSL warning; **Wi‑Fi status** (secure / public); **OS updates** (available / up to date); **Link check** shortcut; **Camera/mic** recent use summary.
- **Shortcuts**: Turn VPN on/off, open “Connection list”, “Check a link”, open “Settings”, open OS update settings.

### 5.2 Connection List / Log
- **Table**: Process, remote host, port, protocol, external/local, time.
- **Filters**: External only, by process, by port, time range.
- **Export**: Optional CSV for user’s own records.

### 5.3 Settings Screen
- **Sections**: VPN (default profile, auto-connect); HTTPS (enforce on/off, allowlist); Connections (monitor on/off, block/allow rules if any); **Link safety** (check links on paste, safe-browsing source); **Wi‑Fi** (remind VPN on public Wi‑Fi); **DNS** (encrypted DNS guidance, optional ad/tracker block); **Privacy** (camera/mic visibility, optional alerts); **Updates** (check frequency, “open update settings”); **Passwords** (breach check on/off, password-manager nudge); Notifications (toast on HTTP, on VPN drop, on cam/mic use).
- **Danger zone**: Reset to defaults, clear logs.

### 5.4 Onboarding & Safety
- **First run**: Short explanation of what the app does (monitoring, optional blocking, VPN status); request only the permissions you need.
- **Copy**: Plain language; avoid jargon (“See which apps talk to the internet” instead of “Network flow inspection”).

---

## Phase 6: Quality, Packaging & Distribution

### 6.1 Testing
- **Unit**: Core logic (classification external/local, settings load/save, event emission).
- **Integration**: Mock OS/network responses where possible; optional E2E with Playwright for critical flows.
- **Manual**: Test on at least Windows and macOS (and Linux if target).

### 6.2 Packaging & Signing
- **Electron**: Use electron-builder; sign app (e.g. Windows code signing, macOS notarization) for distribution.
- **Tauri**: Follow Tauri’s signing and notarization guides.
- **Updates**: Consider update mechanism (e.g. electron-updater or Tauri updater) with signed updates.

### 6.3 Documentation
- **User**: In-app “Help” or “?” with short explanations and links to a simple docs site or README.
- **Developer**: README (setup, build, run, architecture), CONTRIBUTING if open source.

---

## Suggested Order of Implementation

| Step | Deliverable | Depends On |
|------|-------------|------------|
| 1 | Project scaffold (Electron or Tauri + UI framework), settings store, basic window | — |
| 2 | Connection monitor (read-only list of connections, external vs local) | 1 |
| 3 | Dashboard UI (VPN placeholder, connection count, link to connection list) | 1, 2 |
| 4 | VPN status detection + optional connect/disconnect | 1 |
| 5 | HTTPS enforcement (proxy or extension) + SSL health checks | 1 |
| 6 | Link safety (URL checker, blocklist or safe-browsing API) | 1 |
| 7 | Wi‑Fi awareness (current network, secure vs public, VPN reminder) | 1 |
| 8 | DNS guidance (DoH/DoT, optional ad/tracker block) | 1 |
| 9 | Camera & microphone visibility (recent/active access list) | 1 |
| 10 | OS/software update status (pending updates, “open update settings”) | 1 |
| 11 | Password/breach awareness (k-anonymity breach check, password-manager nudge) | 1 |
| 12 | User controls (toggles, allowlists, notifications for all features) | 3–11 |
| 13 | Block/allow rules + firewall integration (optional) | 2, 12 |
| 14 | Polish, packaging, signing, docs | All |

---

## Technology Suggestions (Concise)

- **Desktop**: Electron (faster to ship) or Tauri (smaller binary, Rust backend).
- **UI**: React + TypeScript; state: Zustand or React Query for server-like state.
- **Styling**: Tailwind or similar; ensure accessibility (contrast, focus, labels).
- **Persistence**: JSON or SQLite for logs/settings; keychain for secrets.
- **VPN**: Prefer integrating with OS VPN first; custom tunnel (e.g. WireGuard) as phase 2.

---

## Risks & Mitigations

- **Admin rights**: Needed for some monitoring/firewall features; request only when user enables those features and explain why.
- **False sense of security**: Clearly label “monitor only” vs “blocking” and that the app cannot protect against all threats.
- **Performance**: Throttle connection list updates; lazy-load and virtualize large tables.
- **Privacy**: No upload of connection data; all processing local; document this in UI and privacy policy. For breach check, use k-anonymity (e.g. HIBP) so full email is never sent.
- **Link check**: If using a third-party safe-browsing API, document what is sent (e.g. URL or hash) and let user opt in/out.
- **Camera/mic**: Only surface existing OS data; don’t inject code into other apps. Clarify “recent use” may be approximate depending on OS.

---

*Next: Use the companion `PARALLEL_AGENT_PROMPTS.md` to assign work to parallel agents for each major component.*
