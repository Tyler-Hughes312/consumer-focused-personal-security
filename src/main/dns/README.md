# DNS security (Agent 9)

This module provides:

1. **Guidance** — How to enable encrypted DNS (DoH/DoT) for the current OS and major browsers (Chrome, Firefox, Edge). Content is static and includes links to Cloudflare 1.1.1.1, Quad9, and browser settings. Exposed via IPC `dns:getGuidance`; when `dns.showGuidance` is false, the handler returns empty steps/links.

2. **Ad/tracker blocking (Option B)** — When `dns.blockAdsTrackers` is true, guidance includes links to DNS providers that block ads/trackers (e.g. AdGuard DNS). No local DNS proxy; the app only recommends external providers and setup links.

3. **Detection** — Best-effort check whether system DNS is set to a known DoH/DoT provider (e.g. 1.1.1.1, 9.9.9.9, 127.0.0.1). Exposed via `dns:getStatus` and included in security state for the dashboard. Browser DoH cannot be detected from the main process.

4. **Settings** — `dns.showGuidance` and `dns.blockAdsTrackers` are respected; toggling blocking only changes which links/steps are included in guidance (no proxy to start/stop).

**User-facing note**: If you enable “Block ads and trackers,” point your system or browser DNS to a provider that supports it (e.g. AdGuard DNS). Some sites may break; use an allowlist or disable blocking if needed.
