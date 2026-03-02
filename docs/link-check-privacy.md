# Link check — privacy

## What is sent where

The link check feature in this app uses **heuristics only** (no safe-browsing API or blocklist service).

- **No data is sent to third parties.** The URL you paste is checked entirely on your device.
- Checks include: invalid URL, IP-address hostnames, too many subdomains, risky TLDs, very long hostnames, and non-ASCII characters (e.g. homograph-style domains). These run locally and do not contact any external server.

## If we add other checking methods later

- **Safe-browsing API (e.g. Google Safe Browsing v4):** If we integrate an external API, the app would send URL hashes or the URL to that provider. We would document that in this file and in the UI (e.g. Settings or the Check link view), and consider making it opt-in.
- **Blocklist (e.g. PhishTank):** A blocklist could be downloaded and stored locally, or checked via an API. If we use an API, we would document what is sent (e.g. hostname or hash) and to whom.

For the current implementation, **nothing is sent off your device.**
