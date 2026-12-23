'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { SupportRequestView } from '@vertex/shared';
import AppShell from '@/components/AppShell';
import { Icon } from '@/components/Icon';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { ContactSupport, TOPIC_OF } from '@/components/help/ContactSupport';
import { authFetch, getToken } from '@/lib/client';
import { formatDate } from '@/lib/format';
import { HELP, HELP_ARTICLES, HELP_CATEGORIES, article, articleCount, articlesIn, helpLocale, searchHelp, type HelpArticle, type HelpCategory } from '@/lib/help';

const isCategory = (v: string | null): v is HelpCategory => HELP_CATEGORIES.some((c) => c.id === v);

function ArticleRow({ a, href }: { a: HelpArticle; href: string }) {
  return (
    <li>
      <Link href={href} className="group flex items-start gap-3 rounded-[14px] px-3 py-3 hover:bg-elevated" data-testid="help-article">
        <Icon name="file-text" size={17} className="mt-0.5 shrink-0 text-muted group-hover:text-accent" />
        <span className="min-w-0 flex-1">
          <span className="block text-md font-medium text-ink">{a.title}</span>
          <span className="mt-0.5 block text-base leading-relaxed text-muted">{a.summary}</span>
        </span>
        <Icon name="arrow" size={16} className="mt-1 shrink-0 text-muted rtl:-scale-x-100" />
      </Link>
    </li>
  );
}

/**
 * The help center: search the articles, browse them by topic, or write to a
 * person. Its own messages are listed below with whether they were answered.
 */
export default function HelpPage() {
  const router = useRouter();
  const { locale: appLocale } = useLocale();
  const locale = helpLocale(appLocale);
  const strings = HELP[locale];
  const ui = strings.ui;
  const [q, setQ] = useState('');
  const [category, setCategory] = useState<HelpCategory | null>(null);
  const [contactOpen, setContactOpen] = useState(false);
  const [email, setEmail] = useState<string>();
  const [requests, setRequests] = useState<SupportRequestView[] | null>(null);

  // The query and topic live in the address, so a search can be linked to and Back works.
  useEffect(() => {
    const read = () => {
      const p = new URLSearchParams(window.location.search);
      setQ(p.get('q') ?? '');
      const topic = p.get('topic');
      setCategory(isCategory(topic) ? topic : null);
      if (p.get('contact') === '1') setContactOpen(true);
    };
    read();
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, []);

  useEffect(() => {
    // Help is open to visitors too; their own requests are only for someone signed in.
    if (!getToken()) return;
    authFetch<{ email: string }>('/auth/me').then((m) => setEmail(m.email)).catch(() => {});
    authFetch<SupportRequestView[]>('/support/requests').then(setRequests).catch(() => setRequests([]));
  }, []);

  const setQuery = (v: string) => {
    setQ(v);
    const url = new URL(window.location.href);
    if (v.trim()) url.searchParams.set('q', v);
    else url.searchParams.delete('q');
    url.searchParams.delete('topic');
    setCategory(null);
    window.history.replaceState(null, '', url);
  };

  const results = useMemo(() => (q.trim() ? searchHelp(locale, q) : null), [locale, q]);
  const popular = useMemo(() => HELP_ARTICLES.filter((a) => a.popular).map((a) => article(locale, a.slug)!), [locale]);
  const articleHref = (slug: string) => `/help/${slug}`;

  return (
    <AppShell
      title={ui.title}
      action={
        <button type="button" onClick={() => setContactOpen(true)} aria-label={ui.contact} className="v-btn">
          <Icon name="message" size={16} />
          <span className="hidden sm:inline">{ui.contact}</span>
        </button>
      }
    >
      <div className="mx-auto max-w-[920px]">
        <section className="v-card px-5 py-8 text-center max-md:!border-0 max-md:!px-0 max-md:!pb-0 max-md:!pt-2 sm:px-10 sm:py-10">
          <h2 className="text-2xl font-semibold text-ink">{ui.ask}</h2>
          <p className="mt-2 text-md text-muted">{ui.subtitle}</p>
          <div className="relative mx-auto mt-6 max-w-[560px]">
            <Icon name="search" size={16} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={ui.search}
              aria-label={ui.searchLabel}
              className="v-field h-12 w-full !ps-10 text-md"
              dir={q ? 'auto' : undefined}
              autoFocus
            />
          </div>
        </section>

        {results ? (
          <section className="mt-6" aria-live="polite">
            <div className="mb-2 flex items-center justify-between gap-2 px-1">
              <h2 className="text-md font-semibold text-ink">{results.length ? articleCount(locale, results.length) : ui.results_zero}</h2>
              <button type="button" onClick={() => setQuery('')} className="text-base font-medium text-accent hover:underline">
                {ui.clear}
              </button>
            </div>
            {results.length ? (
              <ul className="v-card p-1.5">
                {results.map((a) => (
                  <ArticleRow key={a.slug} a={a} href={articleHref(a.slug)} />
                ))}
              </ul>
            ) : (
              <div className="v-card px-5 py-8 text-center">
                <p className="text-md font-medium text-ink">{ui.noResults.replace('{{q}}', q.trim())}</p>
                <p className="mt-1 text-base text-muted">{ui.noResultsHint}</p>
                <button type="button" onClick={() => setContactOpen(true)} className="v-btn v-btn-primary mt-4">
                  {ui.contact}
                </button>
              </div>
            )}
          </section>
        ) : category ? (
          <section className="mt-6">
            <button
              type="button"
              onClick={() => {
                router.replace('/help');
                setCategory(null);
              }}
              className="mb-3 inline-flex items-center gap-1.5 text-base font-medium text-muted hover:text-ink"
            >
              <Icon name="arrow-left" size={16} className="rtl:-scale-x-100" /> {ui.home}
            </button>
            <h2 className="text-lg font-semibold text-ink">{strings.categories[category].title}</h2>
            <p className="mt-1 text-md text-muted">{strings.categories[category].desc}</p>
            <ul className="mt-4 v-card p-1.5">
              {articlesIn(locale, category).map((a) => (
                <ArticleRow key={a.slug} a={a} href={articleHref(a.slug)} />
              ))}
            </ul>
          </section>
        ) : (
          <>
            <section className="mt-8">
              <h2 className="mb-3 text-xl font-semibold text-ink">{ui.browse}</h2>
              <ul className="grid grid-cols-[minmax(0,1fr)] max-sm:divide-y max-sm:divide-line sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
                {HELP_CATEGORIES.map((c) => (
                  <li key={c.id} className="min-w-0">
                    <Link
                      href={`/help?topic=${c.id}`}
                      onClick={() => setCategory(c.id)}
                      className="flex h-full gap-x-4 max-sm:items-center max-sm:py-3 sm:flex-col sm:rounded-[22px] sm:bg-elevated sm:p-5 md:bg-surface"
                      data-testid="help-category"
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-accent/10 text-accent" aria-hidden>
                        <Icon name={c.icon} size={20} />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-lg font-semibold text-ink sm:mt-3.5">{strings.categories[c.id].title}</span>
                        <span className="mt-0.5 flex-1 text-base leading-relaxed text-muted max-sm:truncate">{strings.categories[c.id].desc}</span>
                        <span className="mt-3 text-sm text-muted max-sm:hidden">{articleCount(locale, articlesIn(locale, c.id).length)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>

            <section className="mt-8">
              <h2 className="mb-3 text-xl font-semibold text-ink">{ui.popular}</h2>
              <ul className="grid v-card p-1.5 md:grid-cols-2">
                {popular.map((a) => (
                  <ArticleRow key={a.slug} a={a} href={articleHref(a.slug)} />
                ))}
              </ul>
            </section>
          </>
        )}

        <section className="mt-8 flex flex-col items-start gap-4 v-card p-5 sm:flex-row sm:items-center">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent" aria-hidden>
            <Icon name="message" size={18} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-md font-semibold text-ink">{ui.stillStuck}</span>
            <span className="mt-0.5 block text-base leading-relaxed text-muted">{ui.contactBody}</span>
          </span>
          <button type="button" onClick={() => setContactOpen(true)} className="v-btn v-btn-primary">
            {ui.contact}
          </button>
        </section>

        {!!requests?.length && (
          <section className="mt-8">
            <h2 className="mb-3 text-xl font-semibold text-ink">{ui.yourRequests}</h2>
            <ul className="v-card divide-y divide-line" data-testid="support-requests">
              {requests.map((r) => (
                <li key={r.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-md font-medium text-ink" dir="auto">
                      {r.subject}
                    </span>
                    <span className="mt-0.5 block text-sm text-muted">
                      <bdi className="tabular">{r.ref}</bdi> · {ui.topics[r.topic]} · {formatDate(r.createdAt, appLocale)}
                    </span>
                  </span>
                  <span className={`v-badge ${r.status === 'OPEN' ? 'v-badge-accent' : 'v-badge-success'}`}>{r.status === 'OPEN' ? ui.open : ui.closed}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <ContactSupport
        open={contactOpen}
        onClose={() => setContactOpen(false)}
        locale={locale}
        email={email}
        topic={category ? TOPIC_OF[category] : 'other'}
        subject={results && !results.length ? q.trim() : ''}
        onSent={(r) => setRequests((rs) => [r, ...(rs ?? [])])}
      />
    </AppShell>
  );
}
