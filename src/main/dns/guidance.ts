/**
 * Encrypted DNS (DoH/DoT) guidance per OS and optional ad/tracker blocking recommendations.
 * Returns steps and links for the current platform; when blockAdsTrackers is true,
 * includes AdGuard DNS and similar providers (Option B: recommendation-only, no local proxy).
 */

import type { DnsGuidance } from '../../shared/types';

const ENCRYPTED_DNS_LINKS: { name: string; url: string }[] = [
  { name: 'Cloudflare 1.1.1.1', url: 'https://1.1.1.1/dns/' },
  { name: 'Quad9', url: 'https://www.quad9.net/news/blog/quad9-dns-with-encryption/' },
  { name: 'Google Public DNS (DoH)', url: 'https://developers.google.com/speed/public-dns/docs/doh' },
];

const AD_BLOCKING_DNS_LINKS: { name: string; url: string }[] = [
  { name: 'AdGuard DNS', url: 'https://adguard-dns.com/en/public-dns.html' },
  { name: 'AdGuard DNS setup (filtering)', url: 'https://adguard-dns.com/en/article/installing-adguard-dns.html' },
];

const BROWSER_LINKS: { name: string; url: string }[] = [
  { name: 'Chrome: Use secure DNS', url: 'chrome://settings/security' },
  { name: 'Firefox: DNS over HTTPS', url: 'about:preferences#privacy' },
  { name: 'Edge: Use secure DNS', url: 'edge://settings/privacy' },
];

function baseLinks(blockAdsTrackers: boolean): { name: string; url: string }[] {
  const links = [...ENCRYPTED_DNS_LINKS, ...BROWSER_LINKS];
  if (blockAdsTrackers) {
    links.push(...AD_BLOCKING_DNS_LINKS);
  }
  return links;
}

export function getGuidance(blockAdsTrackers: boolean): DnsGuidance {
  const platform = process.platform;
  const links = baseLinks(blockAdsTrackers);

  if (platform === 'darwin') {
    return {
      steps: [
        'On macOS you can use encrypted DNS in several ways:',
        '1. System: Open System Settings → Network → your connection (Wi‑Fi or Ethernet) → Details → DNS. Add a DoH-capable server (e.g. Cloudflare 1.1.1.1 or Quad9) if your macOS version supports it.',
        '2. Browser: Enable "Use secure DNS" or "DNS over HTTPS" in your browser (Chrome, Firefox, or Edge) and choose a provider like Cloudflare or Quad9.',
        '3. App: Some apps (e.g. 1.1.1.1 app from Cloudflare) configure encrypted DNS for the whole system.',
        blockAdsTrackers
          ? 'For ad/tracker blocking over DNS, use a provider like AdGuard DNS and set it in System Settings or your browser (see links below).'
          : 'Using encrypted DNS helps prevent eavesdropping and tampering with your DNS queries.',
      ],
      links,
    };
  }

  if (platform === 'win32') {
    return {
      steps: [
        'On Windows you can use encrypted DNS in several ways:',
        '1. System: Settings → Network & Internet → your connection → DNS settings. Choose a custom DNS (e.g. Cloudflare 1.1.1.1 or Quad9). Windows 11 can use DNS over HTTPS in Settings → Privacy & security → Security → Use secure DNS.',
        '2. Browser: Enable "Use secure DNS" in Chrome/Edge or "DNS over HTTPS" in Firefox and select a provider.',
        '3. App: Install a DoH-capable app (e.g. 1.1.1.1 from Cloudflare) to secure DNS system-wide.',
        blockAdsTrackers
          ? 'For ad/tracker blocking, use a provider like AdGuard DNS and configure it in Windows DNS or your browser (see links below).'
          : 'Encrypted DNS helps protect your queries from snooping and manipulation.',
      ],
      links,
    };
  }

  if (platform === 'linux') {
    return {
      steps: [
        'On Linux you can use encrypted DNS in several ways:',
        '1. systemd-resolved: If your distro uses systemd-resolved, configure DoH (e.g. with resolvectl or /etc/systemd/resolved.conf).',
        '2. Browser: Enable DNS over HTTPS in Chrome, Firefox, or Edge and choose Cloudflare, Quad9, or another provider.',
        '3. NetworkManager: Some setups allow setting DNS per connection; use a DoH-capable resolver if available.',
        blockAdsTrackers
          ? 'For ad/tracker blocking, use a DNS provider like AdGuard DNS and set it in your network config or browser (see links below).'
          : 'Encrypted DNS improves privacy and reduces spoofing risks.',
      ],
      links,
    };
  }

  return {
    steps: [
      'Enable DNS over HTTPS (DoH) or DNS over TLS (DoT) in your browser or system network settings.',
      'Choose a provider such as Cloudflare 1.1.1.1 or Quad9 (see links below).',
    ],
    links,
  };
}
