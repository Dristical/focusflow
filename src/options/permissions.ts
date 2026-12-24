import { useEffect, useState } from 'react';
import { originPattern } from '../core/sites';

type Request = chrome.permissions.Permissions;

/** Must be called straight from a click, or Chrome refuses to show its prompt. */
export async function askFor(request: Request): Promise<boolean> {
  try {
    return await chrome.permissions.request(request);
  } catch {
    return false;
  }
}

export const siteRequest = (sites: string[]): Request => ({ origins: sites.map(originPattern) });

export function useGranted(request: Request): boolean {
  const [granted, setGranted] = useState(false);
  const key = JSON.stringify(request);
  useEffect(() => {
    const check = () => void chrome.permissions.contains(JSON.parse(key) as Request).then(setGranted);
    check();
    chrome.permissions.onAdded.addListener(check);
    chrome.permissions.onRemoved.addListener(check);
    return () => {
      chrome.permissions.onAdded.removeListener(check);
      chrome.permissions.onRemoved.removeListener(check);
    };
  }, [key]);
  return granted;
}
