/**
 * Which kind of input the user used last: `data-input="pointer"` (a finger, a mouse, a pen) or
 * `"keyboard"` on <html> (owner, 2026-11-27, iPhone screenshot). A sheet focuses its safe button
 * when it opens; Safari then draws the keyboard focus ring even after a tap, a square black frame
 * on a round button. base.css hides that ring on buttons after a pointer only; any key brings it
 * back, so keyboard users keep it everywhere.
 */
export function watchInputMode(root: HTMLElement = document.documentElement): () => void {
  const pointer = () => {
    root.dataset.input = 'pointer';
  };
  const keyboard = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    root.dataset.input = 'keyboard';
  };
  document.addEventListener('pointerdown', pointer, true);
  document.addEventListener('keydown', keyboard, true);
  return () => {
    document.removeEventListener('pointerdown', pointer, true);
    document.removeEventListener('keydown', keyboard, true);
  };
}
