import { describe, expect, it } from 'vitest';
import { brandInk, hexChannels, luminance, readableOn, shade, textOn } from './color';

describe('hexChannels', () => {
  it('splits a hex colour into space-separated channels', () => {
    expect(hexChannels('#2563eb')).toBe('37 99 235');
    expect(hexChannels('0F172A')).toBe('15 23 42');
  });

  it('falls back to the house blue for anything else', () => {
    expect(hexChannels('#abc')).toBe('37 99 235');
    expect(hexChannels('rgb(1, 2, 3)')).toBe('37 99 235');
    expect(hexChannels('')).toBe('37 99 235');
  });
});

describe('shade', () => {
  it('moves every channel by the same amount and clamps at the ends', () => {
    expect(shade('#2563eb', 16)).toBe('#3573fb');
    expect(shade('#101010', -32)).toBe('#000000');
    expect(shade('#f0f0f0', 32)).toBe('#ffffff');
  });

  it('leaves anything that is not a six-digit hex alone', () => {
    expect(shade('red', 20)).toBe('red');
  });
});

describe('readableOn', () => {
  it('picks dark text on light colours and white on dark ones', () => {
    expect(readableOn('#ffffff')).toBe('#141414');
    expect(readableOn('#e5e5e5')).toBe('#141414');
    expect(readableOn('#2563eb')).toBe('#ffffff');
    expect(readableOn('#09090b')).toBe('#ffffff');
  });
});

describe('textOn', () => {
  it('is white on the deeper card colours and dark where white could not be read', () => {
    for (const c of ['#2563eb', '#15803d', '#7c3aed', '#d85a30', '#1d9e75']) expect(textOn(c)).toBe('#ffffff');
    for (const c of ['#fbbf24', '#60a5fa', '#5dcaa5', '#4ade80', '#ed93b1', '#ffffff']) expect(textOn(c)).toBe('#141414');
    expect(textOn('red')).toBe('#ffffff');
  });
});

describe('brandInk', () => {
  it('keeps a brand colour that reads on the card', () => {
    expect(brandInk('#0A66C2', 'light')).toBe('#0A66C2');
    expect(brandInk('#0A66C2', 'dark')).toBe('#0A66C2');
    expect(brandInk('#010101', 'light')).toBe('#010101');
  });

  it('swaps a near-black mark on a dark card, and a white one on a light card, for the card text colour', () => {
    expect(brandInk('#010101', 'dark')).toBe('var(--p-fg)');
    expect(brandInk('#181717', 'dark')).toBe('var(--p-fg)');
    expect(brandInk('#ffffff', 'light')).toBe('var(--p-fg)');
  });

  it('measures luminance from black to white', () => {
    expect(luminance('#000000')).toBe(0);
    expect(luminance('#ffffff')).toBeCloseTo(1);
  });
});
