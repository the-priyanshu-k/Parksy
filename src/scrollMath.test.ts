import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clamp,
  seg,
  ease,
  findNearestCachedFrame,
  computeSequenceBlend,
  computeBeatState,
} from './scrollMath';

test('clamp and seg constrain ranges accurately', () => {
  assert.equal(clamp(-0.5), 0);
  assert.equal(clamp(1.5), 1);
  assert.equal(clamp(0.4), 0.4);
  assert.equal(seg(0.16, 0.16, 0.27), 0);
  assert.equal(seg(0.27, 0.16, 0.27), 1);
  assert.ok(Math.abs(seg(0.215, 0.16, 0.27) - 0.5) < 1e-6);
});

test('ease produces symmetric smoothstep-like quadratic ease', () => {
  assert.equal(ease(0), 0);
  assert.equal(ease(0.5), 0.5);
  assert.equal(ease(1), 1);
  assert.ok(ease(0.25) < 0.25);
  assert.ok(ease(0.75) > 0.75);
});

test('findNearestCachedFrame searches outward cleanly', () => {
  const frames: Array<string | undefined> = [
    'f0',
    undefined,
    undefined,
    'f3',
    undefined,
    'f5',
  ];
  assert.equal(findNearestCachedFrame(frames, 0), 0);
  assert.equal(findNearestCachedFrame(frames, 1), 0);
  assert.equal(findNearestCachedFrame(frames, 2), 3);
  assert.equal(findNearestCachedFrame(frames, 4), 3);
  assert.equal(findNearestCachedFrame([], 0), -1);
});

test('computeSequenceBlend progresses through all 4 sedan beats and door close', () => {
  const start = computeSequenceBlend(0);
  assert.equal(start.fromIndex, 0);
  assert.equal(start.blend, 0);
  assert.equal(start.doorCloseProgress, 0);

  const cruise = computeSequenceBlend(0.35);
  assert.equal(cruise.fromIndex, 1);
  assert.equal(cruise.toIndex, 2);

  const entry = computeSequenceBlend(0.62);
  assert.equal(entry.fromIndex, 2);
  assert.equal(entry.toIndex, 3);

  const end = computeSequenceBlend(1.0);
  assert.equal(end.fromIndex, 3);
  assert.equal(end.doorCloseProgress, 1);
});

test('computeBeatState matches exact Mossline beat thresholds', () => {
  const hero = computeBeatState(0);
  assert.equal(hero.heroOut, 0);
  assert.equal(hero.visionIn, 0);
  assert.equal(hero.fog, 0);

  const vision = computeBeatState(0.27);
  assert.equal(vision.visionIn, 1);
  assert.equal(vision.visionOut, 0);

  const acct = computeBeatState(0.55);
  assert.equal(acct.fog, 1);
  assert.equal(acct.acctIn, 1);
  assert.equal(acct.acctOut, 0);

  const station = computeBeatState(0.9);
  assert.equal(station.stationIn, 1);
  assert.equal(station.cardIn, 1);
  assert.equal(station.carbonCount, 24);
});
