import { useLayoutEffect, useRef, useState } from 'react';
import type { PositionEval } from '@/contract';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { graphPoints, graphX, graphY } from '@/ui/review/graph';
import type { KeyMoment } from '@/ui/review/panel';
import { chipColors, diamondPoints, markShape } from './graphMarks';
import styles from './HomeGraph.module.css';

interface HomeGraphProps {
  positions: readonly (PositionEval | undefined)[];
  lastPly: number;
  /** The move the review stopped at, drawn as a thin line; null for none. */
  ply: number | null;
  moments: readonly KeyMoment[];
}

const MARK_R = 4.5;
/** Extra room kept between a mark's edge (with its stroke) and the plot's top and bottom. */
const MARK_INSET = 3;

/** Keeps a mark whole inside the plot: at least `reach` from the top and the bottom. */
function clampY(y: number, reach: number, height: number): number {
  return Math.min(Math.max(y, reach), Math.max(reach, height - reach));
}

/**
 * The game's shape on Home (direction C, 2026-12-05): White's winning chances across the game,
 * drawn with the review graph's geometry so both read the same way (top = White ahead). Labels
 * sit at the trailing edge and the plot takes the width (Apple HIG, Charts). It only shows: the
 * turning-point chips and the button under it are the ways in.
 */
export function HomeGraph({ positions, lastPly, ply, moments }: HomeGraphProps) {
  const text = useMessages().home;
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const { width, height } = size;
  const points = graphPoints(positions, lastPly).map((point) => ({
    ply: point.ply,
    x: graphX(point.x, width),
    y: graphY(point.y, height),
  }));
  const first = points[0];
  const last = points.at(-1);
  // White's share runs edge to edge: the first and last evaluations are carried out to the box's
  // sides, so no strip of Black's colour is left past the last move.
  const area =
    points.length > 1 && first && last
      ? `M0 ${height} L0 ${first.y} L${points.map((p) => `${p.x} ${p.y}`).join(' L')} L${width} ${last.y} L${width} ${height} Z`
      : '';
  const cursor = ply != null && lastPly > 0 ? graphX(ply / lastPly, width) : null;

  return (
    <div ref={box} role="img" aria-label={text.graphLabel} className={styles.plot}>
      {width > 0 && (
        <svg aria-hidden="true" width={width} height={height} className={styles.svg}>
          {area && <path d={area} className={styles.area} />}
          <line x1={0} x2={width} y1={height / 2} y2={height / 2} className={styles.mid} />
          {cursor != null && (
            <line x1={cursor} x2={cursor} y1={0} y2={height} className={styles.cursor} />
          )}
          {moments.map((moment) => {
            const point = points.find((p) => p.ply === moment.ply);
            if (!point) return null;
            const fill = chipColors(moment.category).mark;
            const diamond = markShape(moment.category) === 'diamond';
            const reach = (diamond ? MARK_R + 1 : MARK_R) + MARK_INSET;
            const y = clampY(point.y, reach, height);
            return diamond ? (
              <polygon
                key={moment.ply}
                points={diamondPoints(point.x, y, MARK_R + 1)}
                className={styles.mark}
                style={{ fill }}
              />
            ) : (
              <circle
                key={moment.ply}
                cx={point.x}
                cy={y}
                r={MARK_R}
                className={styles.mark}
                style={{ fill }}
              />
            );
          })}
        </svg>
      )}
      <span aria-hidden="true" className={`${styles.label} ${styles.labelBlack}`}>
        {text.graphBlack}
      </span>
      <span aria-hidden="true" className={`${styles.label} ${styles.labelWhite}`}>
        {text.graphWhite}
      </span>
      <span aria-hidden="true" className={styles.edge} />
    </div>
  );
}
