import { useEffect, useLayoutEffect, useRef, type RefObject, type SyntheticEvent } from 'react';

/**
 * A bottom sheet on a native modal dialog that moves both ways (2026-12-06): it rises when it
 * opens and sinks away when it closes, instead of vanishing (`.sheet-motion` in base.css; with
 * reduced motion it fades). Escape, a tap above the sheet and the sheet's own buttons all close it
 * through the screen's `open`, so every way out shows the same motion.
 *
 * `onOpen` runs right after the sheet opens (the screen puts the keyboard on its first choice).
 * Returns the dialog's `onCancel` (Escape).
 */
export function useSheet(
  dialog: RefObject<HTMLDialogElement | null>,
  open: boolean,
  onClose: () => void,
  onOpen?: () => void,
): (event: SyntheticEvent<HTMLDialogElement>) => void {
  const opened = useRef(onOpen);
  // Before the effect below: the open step uses the screen's newest onOpen.
  useLayoutEffect(() => {
    opened.current = onOpen;
  });

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open) {
      element.removeAttribute('data-closing');
      if (!element.open) {
        element.showModal();
        opened.current?.();
      }
      return;
    }
    if (!element.open) return;
    element.setAttribute('data-closing', '');
    let stopped = false;
    // Reading the animations also makes the browser apply data-closing first.
    const moving = (element.getAnimations?.() ?? []).map((animation) => animation.finished);
    void Promise.allSettled(moving).then(() => {
      if (stopped || !element.hasAttribute('data-closing')) return;
      element.removeAttribute('data-closing');
      element.close();
    });
    return () => {
      stopped = true;
    };
  }, [dialog, open]);

  // Escape: closed by the screen like every other way out, so the sheet sinks instead of
  // vanishing.
  return (event) => {
    event.preventDefault();
    onClose();
  };
}
