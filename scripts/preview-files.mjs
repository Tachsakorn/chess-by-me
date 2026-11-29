// Adds to dist/ the files the trial copy at preview.chessbyme.workers.dev needs (owner,
// 2026-11-15). Run by `npm run build:preview`, after the normal build. The same security and
// cache headers as chessby.me (scripts/site-files.mjs), plus "X-Robots-Tag: noindex" on every
// file, so search engines leave the trial alone. (No Cloudflare Access: it would make the
// home-screen and offline tests unreliable.)
//
// A shared trial link shows the trial's own picture (2026-11-28): index.html names chessby.me's,
// which shows what production serves (an older picture, or none yet for a new file name).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { writeSiteFiles } from './site-files.mjs';

const PREVIEW = 'https://preview.chessbyme.workers.dev';

// fileURLToPath, not URL.pathname: on Windows .pathname gives "/D:/..." (2026-11-15).
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
writeSiteFiles(dist, { noindex: true });

const page = `${dist}index.html`;
const html = readFileSync(page, 'utf8');
const picture = /https:\/\/chessby\.me\/(og[\w-]*\.png)/g;
if (!html.match(picture)) throw new Error('index.html names no share picture on chessby.me');
writeFileSync(page, html.replace(picture, `${PREVIEW}/$1`));
