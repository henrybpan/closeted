import { useSyncExternalStore } from 'react';

export const ROUTES = ['closet', 'outfits', 'saved', 'packing', 'gaps'] as const;
export type Route = (typeof ROUTES)[number];
export const ROUTE_LABEL: Record<Route, string> = {
  closet: 'Closet', outfits: 'Outfits', saved: 'Saved', packing: 'Packing', gaps: 'Gaps',
};

const read = (): Route => {
  const name = window.location.hash.replace(/^#\/?/, '');
  return ROUTES.find((r) => r === name) ?? 'closet';
};
const subscribe = (onChange: () => void) => {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
};

export const useRoute = (): Route => useSyncExternalStore(subscribe, read);
export const goTo = (route: Route): void => { window.location.hash = `/${route}`; };
