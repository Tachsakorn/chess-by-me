import { useEffect, useRef, type ReactNode } from 'react';

const HOLD_DELAY = 400;
const HOLD_STEP = 120;

/**
 * Holding a step button keeps stepping every 120ms (BRIEF-UI 6.2, item 9). A tap steps once; a
 * press from the keyboard (Enter, Space) arrives as a click and also steps once.
 */
export function HoldButton({
  label,
  disabled,
  className,
  primary = false,
  onStep,
  children,
}: {
  label: string;
  disabled: boolean;
  className: string;
  /** The main action of its bar (ActionBar.tsx). */
  primary?: boolean;
  onStep(repeat: boolean): void;
  children: ReactNode;
}) {
  const timer = useRef<number | null>(null);
  const step = useRef(onStep);
  useEffect(() => {
    step.current = onStep;
  });
  const stop = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);
  useEffect(() => {
    if (disabled) stop();
  }, [disabled]);

  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      data-primary={primary ? '' : undefined}
      // the blue button has its own pressed and disabled look (base.css .btn-primary)
      className={primary ? className : `${className} pressable`}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        step.current(false);
        const repeat = () => {
          step.current(true);
          timer.current = window.setTimeout(repeat, HOLD_STEP);
        };
        timer.current = window.setTimeout(repeat, HOLD_DELAY);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(event) => event.preventDefault()}
      onClick={(event) => {
        if (event.detail === 0) step.current(false); // keyboard
      }}
    >
      {children}
    </button>
  );
}
