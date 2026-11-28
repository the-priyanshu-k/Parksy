/**
 * Pure scroll-story timeline, easing, frame lookup, and keyframe blending math
 * shared conceptually with the single-file Mossline experience in /index.html.
 */

export function clamp(v: number, min = 0, max = 1): number {
  return v < min ? min : v > max ? max : v;
}

export function seg(p: number, a: number, b: number): number {
  if (b <= a) return p >= b ? 1 : 0;
  return clamp((p - a) / (b - a), 0, 1);
}

export function ease(t: number): number {
  const c = clamp(t, 0, 1);
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

export function findNearestCachedFrame(
  frames: Array<unknown | undefined>,
  want: number,
): number {
  const len = frames.length;
  if (len === 0) return -1;
  const target = clamp(Math.round(want), 0, len - 1);
  if (frames[target]) return target;
  for (let k = 1; k < len; k++) {
    if (target - k >= 0 && frames[target - k]) return target - k;
    if (target + k < len && frames[target + k]) return target + k;
  }
  return -1;
}

export interface KeyframeBlend {
  fromIndex: number;
  toIndex: number;
  blend: number;
  zoomFrom: number;
  zoomTo: number;
  doorCloseProgress: number;
}

/**
 * Computes the continuous 4-plate dusk sedan street-to-garage scroll blend
 * matching the 8-second user video beats:
 *  0.00 - 0.28: Street start -> cruise crossfade
 *  0.28 - 0.56: Street cruise -> garage entry crossfade
 *  0.56 - 0.80: Garage entry -> garage parked crossfade
 *  0.80 - 1.00: Parked inside garage as sectional door descends
 */
export function computeSequenceBlend(sp: number): KeyframeBlend {
  const p = clamp(sp, 0, 1);

  if (p < 0.28) {
    const local = seg(p, 0.0, 0.28);
    const blend = ease(seg(p, 0.17, 0.28));
    return {
      fromIndex: 0,
      toIndex: 1,
      blend,
      zoomFrom: 1.0 + local * 0.11,
      zoomTo: 1.0 + blend * 0.03,
      doorCloseProgress: 0,
    };
  }

  if (p < 0.56) {
    const local = seg(p, 0.28, 0.56);
    const blend = ease(seg(p, 0.44, 0.56));
    return {
      fromIndex: 1,
      toIndex: 2,
      blend,
      zoomFrom: 1.03 + local * 0.11,
      zoomTo: 1.0 + blend * 0.03,
      doorCloseProgress: 0,
    };
  }

  if (p < 0.82) {
    const local = seg(p, 0.56, 0.82);
    const blend = ease(seg(p, 0.68, 0.82));
    return {
      fromIndex: 2,
      toIndex: 3,
      blend,
      zoomFrom: 1.03 + local * 0.11,
      zoomTo: 1.05 - blend * 0.03,
      doorCloseProgress: 0,
    };
  }

  const endLocal = ease(seg(p, 0.82, 1.0));
  return {
    fromIndex: 3,
    toIndex: 3,
    blend: 0,
    zoomFrom: 1.02 - endLocal * 0.02,
    zoomTo: 1.0,
    doorCloseProgress: endLocal,
  };
}

export interface BeatState {
  heroOut: number;
  fog: number;
  visionIn: number;
  visionOut: number;
  acctIn: number;
  acctOut: number;
  stationIn: number;
  cardIn: number;
  carbonCount: number;
}

export function computeBeatState(sp: number): BeatState {
  const p = clamp(sp, 0, 1);
  const cardIn = ease(seg(p, 0.74, 0.86));
  return {
    heroOut: ease(seg(p, 0.0, 0.13)),
    fog: ease(seg(p, 0.38, 0.47)),
    visionIn: seg(p, 0.16, 0.27),
    visionOut: seg(p, 0.34, 0.42),
    acctIn: seg(p, 0.45, 0.55),
    acctOut: seg(p, 0.63, 0.68),
    stationIn: seg(p, 0.72, 0.82),
    cardIn,
    carbonCount: Math.round(24 * cardIn),
  };
}
