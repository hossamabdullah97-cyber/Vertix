import { execFileSync } from 'node:child_process';
import { pictures, why } from './pictures';

describe('the library that cuts pictures', () => {
  it('works here, and says which it is', async () => {
    const { sharp, is } = await pictures();
    expect(sharp).not.toBeNull();
    expect(['native', 'wasm']).toContain(is);
  });

  it('says what failed without the folders it was in', () => {
    const e = Object.assign(new Error("Cannot find module 'sharp'\nRequire stack:\n- /home/u1234/app/dist/uploads/pictures.js"), { code: 'MODULE_NOT_FOUND' });
    expect(why(e)).toBe("MODULE_NOT_FOUND | Cannot find module 'sharp' | Require stack: | - pictures.js");
  });

  it('still reads, cuts and writes where its own program may not run', () => {
    const script = `
      const M = require('module'), load = M._load;
      M._load = function (name, ...rest) {
        if (/sharp-(?!wasm32)[a-z]+-/.test(name)) throw Object.assign(new Error('not allowed here'), { code: 'ERR_DLOPEN_FAILED' });
        return load.call(this, name, ...rest);
      };
      const sharp = require('sharp');
      sharp({ create: { width: 400, height: 300, channels: 3, background: '#e4572e' } }).jpeg().toBuffer()
        .then((b) => sharp(b).extract({ left: 10, top: 10, width: 200, height: 100 }).jpeg().toBuffer({ resolveWithObject: true }))
        .then(({ info }) => console.log('emscripten' in sharp.versions, info.width, info.height));`;
    expect(execFileSync(process.execPath, ['-e', script], { cwd: __dirname, encoding: 'utf8' }).trim()).toBe('true 200 100');
  });
});
