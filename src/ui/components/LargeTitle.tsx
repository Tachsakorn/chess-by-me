import type { CSSProperties } from 'react';
import styles from './LargeTitle.module.css';

/**
 * A screen's large title (2026-12-05): Fraunces 600 (src/styles/fonts.css), its letters rising in
 * one after another as the screen opens, under half a second in all. Read out as one word: the
 * heading's name is the title itself, the letters are hidden from screen readers. Words never break
 * in the middle. With reduced motion the title only fades in.
 */
export function LargeTitle({ children, className }: { children: string; className?: string }) {
  let index = 0;
  return (
    <h1 aria-label={children} className={`${styles.title}${className ? ` ${className}` : ''}`}>
      {children.split(' ').map((word, w, words) => (
        <span key={w} aria-hidden="true" className={styles.word}>
          {[...word].map((letter, l) => (
            <span key={l} className={styles.letter} style={{ '--i': index++ } as CSSProperties}>
              {letter}
            </span>
          ))}
          {w < words.length - 1 && ' '}
        </span>
      ))}
    </h1>
  );
}
