import type { Blocklist } from './schema';

/** Turns anything a person might paste into a bare host, or null if it is not a website. */
export function normalizeSite(input: string): string | null {
  const text = input.trim().toLowerCase();
  if (!text || /\s/.test(text)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//.test(text) ? text : `https://${text}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  const host = url.hostname.replace(/\.$/, '').replace(/^www\./, '');
  return host.includes('.') && !host.includes('..') && /^[a-z0-9.-]+$/.test(host) ? host : null;
}

export function matchesSite(host: string, site: string): boolean {
  return host === site || host.endsWith(`.${site}`);
}

/** Every site that should be blocked right now. */
export function activeSites(lists: Blocklist[], focusing: boolean): string[] {
  const sites = lists.filter((l) => l.mode === 'always' || (l.mode === 'focus' && focusing)).flatMap((l) => l.sites);
  return [...new Set(sites)].sort();
}

/** The match pattern that covers a site and all of its subdomains. */
export const originPattern = (site: string) => `*://*.${site}/*`;

export const BLOCKED_PAGE = '/blocked.html';

/**
 * Chrome ignores `redirect` rules on hosts the extension has no access to, without any error.
 * `block` rules need no access, so they are the default and the friendly page is an upgrade.
 */
export function buildRules(sites: string[], hasAccess: (site: string) => boolean): chrome.declarativeNetRequest.Rule[] {
  const plain = sites.filter((s) => !hasAccess(s));
  const friendly = sites.filter(hasAccess);
  const resourceTypes = ['main_frame' as chrome.declarativeNetRequest.ResourceType];
  const rules: chrome.declarativeNetRequest.Rule[] = [];
  if (plain.length) {
    rules.push({
      id: 1,
      priority: 1,
      action: { type: 'block' },
      condition: { requestDomains: plain, resourceTypes },
    });
  }
  friendly.forEach((site, i) => {
    rules.push({
      id: i + 2,
      priority: 2,
      action: {
        type: 'redirect',
        redirect: { extensionPath: `${BLOCKED_PAGE}?site=${encodeURIComponent(site)}` },
      },
      condition: { requestDomains: [site], resourceTypes },
    });
  });
  return rules;
}
