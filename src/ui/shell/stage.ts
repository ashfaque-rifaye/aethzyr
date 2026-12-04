// The desktop tapes are laid out on a stage 1440 px wide, the width of the reference designs, and
// scaled to fit the browser window with one uniform scale: nothing is stretched, cropped or
// scrolled. The stage's height follows the window's shape between 16:10 (900 px, the designs) and
// 16:9 (810 px), so laptop screens are filled; anything wider or taller than that is letterboxed.
// At 1366 x 768 the scale is 0.95, so 15 px text stays above 14 px on screen.
export const STAGE_W = 1440;
export const STAGE_MIN_H = 810;
export const STAGE_MAX_H = 900;

export interface StageSize {
  readonly w: number;
  readonly h: number;
  readonly scale: number;
  /** Where the scaled stage sits in the window, in screen pixels. */
  readonly left: number;
  readonly top: number;
}

export function stageSize(viewW: number, viewH: number): StageSize {
  const w = STAGE_W;
  const h = Math.min(STAGE_MAX_H, Math.max(STAGE_MIN_H, Math.round((w * viewH) / Math.max(1, viewW))));
  const scale = Math.min(viewW / w, viewH / h);
  return { w, h, scale, left: Math.floor((viewW - w * scale) / 2), top: Math.floor((viewH - h * scale) / 2) };
}

/** Phones and narrow windows get the GhostPilot handheld layout instead (spec 06, requirement 8.1). */
export const PHONE_MAX_W = 767;

export function isPhoneWidth(viewW: number): boolean {
  return viewW <= PHONE_MAX_W;
}
