# Wi‑Fi module

Cross-platform Wi‑Fi status for the dashboard and “remind VPN on public” feature.

- **Data model**: `WifiStatus` from shared types (`ssid?`, `security: 'secure' | 'weak' | 'unknown'`). Secure = WPA2/WPA3; weak = open or WEP; unknown = could not determine.
- **Platform detection**: Windows (`netsh wlan show interfaces`), macOS (`system_profiler SPAirPortDataType` / `networksetup -getairportnetwork en0`), Linux (`nmcli` / `iwconfig`).
- **Refresh**: `getWifiStatus()` is polled every 45s; main process emits `wifi-status-changed` when the status changes. Dashboard subscribes via `security.onEvent` and shows status; if `wifi.remindVpnOnPublic` is on and security is weak/unknown and VPN is off, a banner suggests turning on VPN.
- **When not on Wi‑Fi**: If the machine is on Ethernet only or has no active wireless interface, the implementation returns `{ security: 'unknown' }` with no `ssid`. The UI can show “Not on Wi‑Fi” or similar; the VPN reminder does not treat “unknown” as public unless desired (current dashboard treats both weak and unknown as public for the banner).

## IPC

- `wifi:getStatus` → returns `WifiStatus`.
- Main process pushes `wifi-status-changed` (payload: `WifiStatus`) via `security:onEvent` so the renderer can update without polling.
