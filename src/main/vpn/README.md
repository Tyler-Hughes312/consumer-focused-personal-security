# VPN module (Agent 3)

Cross-platform VPN **detection** and optional **connect/disconnect**.

## Detection

- **Windows**: PowerShell `Get-VpnConnection` for built-in VPN profiles and status. Third-party VPNs (e.g. OpenVPN GUI, NordVPN app) may not appear; document for users if needed.
- **macOS**: `scutil --nwi`, `ifconfig` (utun, ppp), and `networksetup` to infer VPN services. IKEv2/L2TP show as connected when interfaces are up.
- **Linux**: `nmcli connection show --active` when NetworkManager is present; otherwise interface names (ppp, wg, tun).

## Connect / Disconnect

- **Windows**: `rasdial "ProfileName"` and `rasdial /disconnect`. Works for built-in VPN; first disconnected profile is used if no name is passed.
- **macOS**: `networksetup -connectpppoeservice` / `-disconnectpppoeservice` for PPPoE; many IKEv2/L2TP VPNs have no public CLI — use **Open VPN settings** from the app.
- **Linux**: `nmcli connection up/down <id>`. Requires NetworkManager.

When full automation is not possible, the UI can call **Open VPN settings** to open the OS VPN/network settings.

## IPC

- `vpn:getStatus` → `VpnStatus` (connected, name?, names?)
- `vpn:connect` (optional profileName)
- `vpn:disconnect`
- `vpn:openSettings`

The main process polls every 12s and emits `vpn-status-changed` (via `security:onEvent`) when status changes, so the dashboard can update.
