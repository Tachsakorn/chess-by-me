import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/styles/fonts';
import '@/styles/tokens.css';
import '@/styles/base.css';
import '@/styles/board.css';
import { App } from '@/ui/app/App';
import { watchForNewVersion } from '@/ui/app/appUpdate';
import { watchInputMode } from '@/ui/app/inputMode';
import { listenForFirstTap } from '@/ui/sound/player';

// Focus rings for the keyboard only, Safari included (owner, 2026-11-27).
watchInputMode();

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Move sounds start at the first tap, as browsers require (owner, 2026-11-16).
listenForFirstTap();

// Offline support (public/sw.js). Not in development, where it would hold on to old files.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // A new version taking over this page reloads it, or says so while something runs (B1-02).
  watchForNewVersion();
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // The app works without it, only not offline.
    });
  });
}
