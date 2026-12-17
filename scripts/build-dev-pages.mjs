// Adds the development pages to the trial copy at preview.chessbyme.workers.dev, so the owner can
// open them on a real iPad: dev/bg-spike/ (the R4 measurement page, 2026-12-09) and
// dev/engine-cache/ (is the engine file kept on this device, 2026-12-16). Run by
// `npm run build:preview` only, after the normal build; `npm run build` and
// `npm run build:production` never run it, so chessby.me never gets these pages or their fixture
// games.
//
// One separate Vite build per page: the app's own files in dist/ are left exactly as the normal
// build wrote them (no shared chunks, no change to index.html, sw.js or THIRD-PARTY-NOTICES.txt).
// Each page goes to dist/dev/<name>/index.html and its scripts to dist/dev/<name>/assets/. The
// public folder is not copied again (it would put back sw.js without its cache names).
//
// A page that is not here (the public repository leaves them out) is skipped.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const pages = ['bg-spike', 'engine-cache'];

if (!existsSync(`${root}dist/index.html`)) {
  throw new Error('build-dev-pages: run the normal build first (dist/index.html is missing)');
}

for (const name of pages) {
  const page = `dev/${name}/index.html`;
  if (!existsSync(`${root}${page}`)) {
    console.log(`build-dev-pages: ${page} is not here, nothing to add`);
    continue;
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
      assetsDir: `dev/${name}/assets`,
      rolldownOptions: { input: page },
    },
  });
  console.log(`build-dev-pages: added /dev/${name}/`);
}
