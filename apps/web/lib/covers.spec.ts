import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { keptCover, READY_COVERS, readyCoverOf, readyCoverThumb, readyCoverUrl, withCover } from './covers';

describe('a cover', () => {
  it('goes back to its photo after a colour, own or ready', () => {
    const mine = 'https://files.example/uploads/a.png';
    const colour = withCover(withCover<Record<string, string>>({ fullName: 'Mona' }, mine), '');
    expect(colour).toMatchObject({ fullName: 'Mona', coverImage: '', coverPhoto: mine });
    expect(keptCover(colour)).toBe(mine);
    expect(withCover(colour, keptCover(colour)).coverImage).toBe(mine);
  });

  it('keeps the photo of a card made before this was remembered', () => {
    expect(keptCover(withCover({ coverImage: 'https://files.example/old.jpg' }, ''))).toBe('https://files.example/old.jpg');
  });

  it('keeps the owner’s own photo beside a ready one', () => {
    const own = 'https://files.example/uploads/a.png';
    const ready = withCover(withCover({}, own), readyCoverUrl('towers', 'https://app.example'));
    expect(ready).toMatchObject({ coverImage: 'https://app.example/covers/towers.jpg', coverOwn: own });
  });

  it('knows a ready photo from any other', () => {
    expect(readyCoverOf('https://app.example/covers/gym.jpg')).toBe('gym');
    expect(readyCoverOf('https://elsewhere.example/covers/nothing.jpg')).toBeNull();
    expect(readyCoverOf('')).toBeNull();
  });

  it('has a file for each ready photo and its small picture', () => {
    for (const key of READY_COVERS) {
      expect(existsSync(join(__dirname, '../public', readyCoverUrl(key, ''))), key).toBe(true);
      expect(existsSync(join(__dirname, '../public', readyCoverThumb(key))), key).toBe(true);
    }
  });
});
