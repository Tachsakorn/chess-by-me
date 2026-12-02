/**
 * Development page: every quality badge at 18, 30 and 44px on the wood board's two squares, with
 * the real mark drawing (BadgeMark) and the real colours, for checking that the book and the
 * sparkle still read at the smallest size (owner, 2026-12-01). Served only by the dev server
 * (http://localhost:5173/dev/badge-sizes/); the build never includes it.
 */
import { StrictMode, type CSSProperties } from 'react';
import { createRoot } from 'react-dom/client';
import type { MoveCategory } from '@/contract';
import '@/styles/fonts';
import '@/styles/tokens.css';
import '@/styles/base.css';
import { badgeFor } from '@/ui/review/badge';
import { BadgeMark } from '@/ui/review/BoardBadge';

const CATEGORIES: MoveCategory[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];
const SIZES = [18, 30, 44];
const TONE: Record<string, string> = {
  brilliant: 'var(--q-brilliant)',
  great: 'var(--q-great)',
  best: 'var(--q-best)',
  excellent: 'var(--q-excellent)',
  good: 'var(--q-good)',
  book: 'var(--q-book)',
  inaccuracy: 'var(--q-inaccuracy)',
  mistake: 'var(--q-mistake)',
  miss: 'var(--q-miss)',
  blunder: 'var(--q-blunder)',
};

function Badge({ category, size }: { category: MoveCategory; size: number }) {
  const badge = badgeFor(category)!;
  const style: CSSProperties = {
    boxSizing: 'border-box',
    width: size,
    height: size,
    borderRadius: '50%',
    border: 'var(--badge-border-width) solid var(--badge-mark)',
    background: TONE[badge.tone],
    color: 'var(--badge-mark)',
    boxShadow: 'var(--shadow-badge)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    font: `800 ${Math.round(size * 0.61)}px / 1 var(--font-num)`,
  };
  const icon: CSSProperties = { display: 'block', width: size * 0.64, height: size * 0.64 };
  return (
    <span style={style}>
      {badge.mark === 'star' || badge.mark === 'check' ? (
        <BadgeMark mark={badge.mark} iconClassName="dev-icon" />
      ) : (
        <BadgeMark mark={badge.mark} />
      )}
      <style>{`.dev-icon{display:block;width:${icon.width}px;height:${icon.height}px}`}</style>
    </span>
  );
}

function Page() {
  return (
    <div style={{ padding: 16, fontFamily: 'var(--font)', background: 'var(--ground)' }}>
      {CATEGORIES.map((category) => (
        <div key={category} style={{ display: 'flex', alignItems: 'center', gap: 0 }}>
          <span style={{ width: 92, fontSize: 13, fontWeight: 700 }}>{category}</span>
          {SIZES.map((size) =>
            ['var(--board-wood-l)', 'var(--board-wood-d)'].map((square) => (
              <span
                key={`${size}${square}`}
                style={{
                  width: 60,
                  height: 60,
                  background: square,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Badge category={category} size={size} />
              </span>
            )),
          )}
        </div>
      ))}
      <p style={{ fontSize: 12 }}>Sizes per pair of squares: 18 · 30 · 44 px (light, dark)</p>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
