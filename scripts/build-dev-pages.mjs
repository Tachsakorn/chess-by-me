// Adds the development measurement page dev/bg-spike/ (R4 plan, 2026-12-09) to the trial copy
// at preview.chessbyme.workers.dev, so the owner can open it on a real iPad. Run by
// `npm run build:preview` only, after the normal build; `npm run build` and
// `npm run build:production` never run it, so chessby.me never gets the page or its fixture games.
//
// A second, separate Vite build: the app's own files in dist/ are left exactly as the normal build
// wrote them (no shared chunks, no change to index.html, sw.js or THIRD-PARTY-NOTICES.txt). The
// page goes to dist/dev/bg-spike/index.html and its scripts to dist/dev/bg-spike/assets/. The
// public folder is not copied again (it would put back sw.js without its cache names).
//
// Where the page is not there (the public repository leaves it out), nothing is built.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const page = 'dev/bg-spike/index.html';

if (!existsSync(`${root}${page}`)) {
  console.log(`build-dev-pages: ${page} is not here, nothing to add`);
} else {
  if (!existsSync(`${root}dist/index.html`)) {
    throw new Error('build-dev-pages: run the normal build first (dist/index.html is missing)');
  }
  await build({
    configFile: false,
    root,
    base: '/',
    publicDir: false,
    logLevel: 'warn',
    resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      copyPublicDir: false,
      assetsDir: 'dev/bg-spike/assets',
      rolldownOptions: { input: page },
    },
  });
  console.log(`build-dev-pages: added /${page.replace(/index\.html$/, '')}`);
}
