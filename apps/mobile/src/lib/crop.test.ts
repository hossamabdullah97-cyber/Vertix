import { describe, expect, it } from '@jest/globals';
import { covering, kept, partIn } from './crop';

const frame = { width: 300, height: 300 };
const base = covering({ width: 3000, height: 4000 }, frame);

describe('framing a photo', () => {
  it('covers its frame to begin with, and takes the middle', () => {
    expect(base).toEqual({ width: 300, height: 400 });
    expect(partIn({ scale: 1, x: 0, y: 0 }, base, frame)).toEqual({ x: 0, y: 0.125, w: 1, h: 0.75 });
  });
  it('never leaves a part of the frame empty', () => {
    expect(kept({ scale: 0.4, x: 90, y: -900 }, base, frame)).toEqual({ scale: 1, x: 0, y: -50 });
    expect(kept({ scale: 2, x: 900, y: 0 }, base, frame)).toEqual({ scale: 2, x: 150, y: 0 });
    expect(kept({ scale: 50, x: 0, y: 0 }, base, frame).scale).toBe(5);
  });
  it('takes what is seen when it is moved down: the top of the photo', () => {
    const part = partIn(kept({ scale: 1, x: 0, y: 999 }, base, frame), base, frame);
    expect(part.y).toBeCloseTo(0);
    const zoomed = partIn({ scale: 2, x: 150, y: 250 }, base, frame);
    expect([zoomed.x, zoomed.y, zoomed.w, zoomed.h].map((v) => +v.toFixed(4))).toEqual([0, 0, 0.5, 0.375]);
  });
});
