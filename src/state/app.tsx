import { createContext, use } from 'react';
import type { Builder } from './builder';
import type { Route } from './route';

export type Panel = { kind: 'view' | 'edit'; id: string } | { kind: 'new' } | null;
export interface AppActions {
  builder: Builder;
  openPanel(panel: Panel): void;
  go(route: Route): void;
}

const AppContext = createContext<AppActions | null>(null);
export const AppActionsProvider = AppContext;
export function useApp(): AppActions {
  const value = use(AppContext);
  if (!value) throw new Error('useApp needs the app context above it');
  return value;
}
