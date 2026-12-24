/**
 * A form with a file of this phone's in it. The fetch the app has (expo/fetch)
 * cannot send one: it knows a file only by its bytes, and React Native's form
 * names it by its address, so the request failed before it left. The phone's
 * own XMLHttpRequest reads the file from there, and does.
 */
export function sendForm(url: string, init: { method?: string; headers: Record<string, string>; body: FormData }): Promise<Response> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open(init.method ?? 'POST', url);
    // The boundary is the request's own to say.
    for (const [k, v] of Object.entries(init.headers)) if (k.toLowerCase() !== 'content-type') x.setRequestHeader(k, v);
    x.timeout = 90_000;
    const lost = () => reject(new TypeError('Network request failed'));
    x.onerror = lost;
    x.ontimeout = lost;
    x.onabort = lost;
    x.onload = () => {
      const type = x.getResponseHeader('content-type');
      resolve({
        ok: x.status >= 200 && x.status < 300,
        status: x.status,
        headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? type : x.getResponseHeader(name)) },
        text: async () => x.responseText ?? '',
      } as unknown as Response);
    };
    x.send(init.body);
  });
}
