import type { ReactNode } from 'react';
import { Navigate } from 'react-router';
import { useApp } from './appStore';

/**
 * Home needs a connected account: without one the app opens the landing page, whose button goes
 * on to Connect (owner, 2026-12-19; Connect itself before). Nothing shows until the device storage
 * has been read, which is quick.
 */
export function RequireAccount({ children }: { children: ReactNode }) {
  const loaded = useApp((state) => state.loaded);
  const accounts = useApp((state) => state.accounts);
  if (!loaded) return null;
  if (!accounts) return <Navigate to="/welcome" replace />;
  return children;
}
