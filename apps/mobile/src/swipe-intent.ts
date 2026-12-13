// The photo surface claims touches; horizontal travel decides the answer.
// Vertical/diagonal reading gestures must never count as an answer.
export function swipeIntent(dx: number, dy: number): boolean | null {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
  return Math.abs(dx) > 95 && Math.abs(dx) > Math.abs(dy) * 1.4 ? dx > 0 : null;
}
