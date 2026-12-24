import { afterEach, describe, expect, it } from '@jest/globals';
import { sendForm } from './send-form';

class Fake {
  static last: Fake;
  static answer: { status: number; text: string } | null = null;
  headers: Record<string, string> = {};
  status = 0;
  responseText = '';
  timeout = 0;
  sent: unknown;
  opened: string[] = [];
  onload?: () => void;
  onerror?: () => void;
  constructor() {
    Fake.last = this;
  }
  open(method: string, url: string) {
    this.opened = [method, url];
  }
  setRequestHeader(k: string, v: string) {
    this.headers[k] = v;
  }
  getResponseHeader(name: string) {
    return name === 'content-type' ? 'application/json' : null;
  }
  send(body: unknown) {
    this.sent = body;
    if (!Fake.answer) return this.onerror?.();
    this.status = Fake.answer.status;
    this.responseText = Fake.answer.text;
    this.onload?.();
  }
}
const real = globalThis.XMLHttpRequest;
afterEach(() => void (globalThis.XMLHttpRequest = real));

describe('sending a file of this phone', () => {
  const form = new FormData();
  const init = { method: 'POST', headers: { Authorization: 'Bearer t', 'Content-Type': 'application/json' }, body: form };
  it('hands the form over as it is, signed in, and leaves its type to the phone', async () => {
    globalThis.XMLHttpRequest = Fake as never;
    Fake.answer = { status: 201, text: '{"url":"x"}' };
    const res = await sendForm('https://api.test/uploads', init);
    expect(res.ok).toBe(true);
    expect(await res.text()).toBe('{"url":"x"}');
    expect(Fake.last.sent).toBe(form);
    expect(Fake.last.opened).toEqual(['POST', 'https://api.test/uploads']);
    expect(Fake.last.headers).toEqual({ Authorization: 'Bearer t' });
  });
  it('says what the server refused, and that it was not reached', async () => {
    globalThis.XMLHttpRequest = Fake as never;
    Fake.answer = { status: 400, text: '{"message":"Too large"}' };
    await expect(sendForm('https://api.test/uploads', init)).resolves.toMatchObject({ ok: false, status: 400 });
    Fake.answer = null;
    await expect(sendForm('https://api.test/uploads', init)).rejects.toBeInstanceOf(TypeError);
  });
});
