# Camera and microphone visibility (Agent 10)

Shows which apps recently used the camera or microphone for privacy awareness.

## Data model

- **CamMicEntry**: `appName`, `device` (`'camera' | 'microphone'`), `at` (ISO timestamp or `"now"`).
- **CamMicResult**: `camera: CamMicEntry[]`, `microphone: CamMicEntry[]`, optional `approximate?: boolean`.

When `approximate` is true, the UI should show “approximate” or “see system settings for full list.”

## Platform behavior

| Platform | Implementation | Fallback |
|----------|-----------------|----------|
| **macOS** | `log show` with TCC subsystem for recent Camera/Microphone access (last ~2h; Apple often retains TCC log entries only 1–2h). | Returns empty lists with `approximate: true`. `openPrivacySettings()` opens System Settings → Privacy & Security. |
| **Linux** | `fuser /dev/video*` for camera; `pactl list source outputs` / PipeWire for microphone. | If nothing is found, returns `approximate: true`. `openPrivacySettings()` launches GNOME/KDE/Xfce settings. |
| **Windows** | No simple API for “which app used camera last.” | Always returns empty lists with `approximate: true`. `openPrivacySettings()` opens Settings → Privacy → Camera. |

## IPC

- **`privacy:getCamMic`** → `{ camera, microphone, approximate? }`.
- **`privacy:openSettings`** → opens OS privacy/camera settings (no return).
- **Events**: When `privacy.camMicAlerts` is enabled, the main process polls every 30s and emits `security:onEvent` with type `privacy:camMicUsed` and payload `{ entry: CamMicEntry }` when new access is detected (so the UI can show “App X just used your camera.”).

## Integration

- Dashboard: one-line summary (e.g. “Camera used by Zoom, Teams”).
- Settings / Privacy view: full list plus “Open system settings” (calls `privacy.openSettings`) to revoke access.
- Respect `privacy.camMicAlerts` for optional notifications (used by the poll that emits `privacy:camMicUsed`).
