import { tabs, type Tab } from '@/components/tabs';

/** `/join` (also `/join/`, `?join` or `#join`) opens the phone page for participants. */
export function isJoinRoute(location: Pick<Location, 'pathname' | 'search' | 'hash'> = window.location) {
  return /\/join\/?$/i.test(location.pathname) || new URLSearchParams(location.search).has('join') || location.hash === '#join';
}

/**
 * The open tab lives in `?tab=`, never in a `#fragment`: after signing in, the hosting sign-in page
 * reopens the same address, and for an address with a fragment the browser only scrolls instead of
 * loading the app. A fragment from an older link is still read.
 */
export function tabFromLocation(location: Pick<Location, 'search' | 'hash'> = window.location): Tab {
  const id = new URLSearchParams(location.search).get('tab') ?? location.hash.replace('#', '');
  return tabs.some((tab) => tab.id === id) ? (id as Tab) : 'city';
}

/** The address for `tab`: same path and other query parameters, no fragment. */
export function tabUrl(tab: Tab, location: Pick<Location, 'pathname' | 'search'> = window.location) {
  const params = new URLSearchParams(location.search);
  if (tab === 'city') params.delete('tab');
  else params.set('tab', tab);
  const query = params.toString();
  return location.pathname + (query ? `?${query}` : '');
}
