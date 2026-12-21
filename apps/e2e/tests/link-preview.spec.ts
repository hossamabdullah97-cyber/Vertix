import { expect, test, WEB } from './support';

/** The card page's link preview tags: what WhatsApp and the rest read. */
async function previewOf(slug: string) {
  const html = await (await fetch(`${WEB}/c/${slug}`)).text();
  const meta = (property: string) => html.match(new RegExp(`property="${property}" content="([^"]*)"`))?.[1]?.replace(/&amp;/g, '&');
  return { image: meta('og:image'), title: meta('og:title'), locale: meta('og:locale'), url: meta('og:url') };
}

// Sending a card's link in a chat shows a picture of the card. The picture's
// address changes with what it draws, so an edited card is never shown stale.
test('a card link previews as a picture of the card, and a fresh one after an edit', async ({ account }) => {
  const created = await account.api<{ id: string; slug: string }>('/cards', { body: { templateId: 'swiss-blue', fullName: 'Preview Person', title: 'Head of Sales' } });
  const { id } = created.data;
  const card = (await account.api<{ slug: string; vcardData: Record<string, unknown> }>(`/cards/${id}`)).data;
  await account.api(`/cards/${id}`, { method: 'PATCH', body: { isPublished: true } });

  const before = await previewOf(card.slug);
  expect(before.title).toBe('Preview Person');
  expect(before.locale).toBe('en_US');
  expect(before.url).toMatch(new RegExp(`/c/${card.slug}$`));
  expect(before.image).toMatch(new RegExp(`/c/${card.slug}/og\\?lang=en&v=\\w+$`));

  const res = await fetch(before.image!);
  expect(res.status).toBe(200);
  expect(res.headers.get('content-type')).toBe('image/png');
  // Small enough for WhatsApp, which skips large pictures.
  expect((await res.arrayBuffer()).byteLength).toBeLessThan(300 * 1024);

  await account.api(`/cards/${id}`, { method: 'PATCH', body: { vcardData: { ...card.vcardData, title: 'Sales Director' } } });
  const after = await previewOf(card.slug);
  expect(after.image).not.toBe(before.image);
});
