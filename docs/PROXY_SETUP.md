# HTTPS proxy setup

When **Enforce HTTPS** is enabled in Settings, the app runs a local HTTP/HTTPS proxy. To have your traffic go through it (so that plain HTTP can be blocked or redirected to HTTPS), set your system or browser proxy to point at this app’s proxy.

## Proxy address

- **Host:** `127.0.0.1` or `localhost`
- **Port:** `8080`

So the proxy URL is: **localhost:8080** (or `127.0.0.1:8080`).

## Behavior

- **HTTPS:** Passed through unchanged (CONNECT tunnel).
- **HTTP:**  
  - If the same host supports HTTPS, the proxy responds with a **302 redirect** to `https://…` and the app emits an `http-redirected` event.  
  - Otherwise the request is **blocked** with a “Blocked: HTTP not allowed” page and the app emits an `http-blocked` event.

The app uses these events to show toasts or entries in the dashboard when HTTP is redirected or blocked (if notifications are enabled).

## How to set the proxy

### System-wide (macOS)

1. **System Settings** → **Network** → **Wi‑Fi** (or your connection) → **Details** → **Proxies**.
2. Enable **Web Proxy (HTTP)** and **Secure Web Proxy (HTTPS)**.
3. Set both to **localhost** and port **8080** (or leave HTTPS proxy blank if you only want HTTP enforced through the app).
4. Click **OK** / **Apply**.

### System-wide (Windows)

1. **Settings** → **Network & Internet** → **Proxy**.
2. Under “Manual proxy setup”, turn **Use a proxy server** on.
3. Address: `127.0.0.1`, Port: `8080`.
4. Save.

### Browser only (Chrome / Edge)

1. Install an extension that lets you set a proxy (e.g. “Proxy SwitchyOmega”), or use the OS proxy and only use this browser when you want enforcement.
2. Or: **Settings** → search “proxy” → **Open proxy settings** and configure as above for the OS (browser will follow system proxy).

### Browser only (Firefox)

1. **Settings** → **Network Settings** → **Settings**.
2. Choose **Manual proxy configuration**.
3. HTTP Proxy: `127.0.0.1`, Port: `8080`.
4. Check “Also use this proxy for HTTPS” if you want all traffic through the proxy (HTTPS is still tunneled; the app does not decrypt it).

## When Enforce HTTPS is off

The proxy is not started. You can leave your system/browser set to localhost:8080; nothing will listen until you turn **Enforce HTTPS** back on.

## Troubleshooting

- **“Connection refused”:** Make sure the app is running and **Enforce HTTPS** is on in Settings.
- **Port 8080 in use:** Another app may be using 8080. Stop it or change the proxy port in a future version if the app supports it.
- **Some sites break:** A few legacy or local HTTP-only sites will be blocked when enforcement is on. You can turn **Enforce HTTPS** off when you need to use them.
