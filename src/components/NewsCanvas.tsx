import { useState } from 'react';
import { Check, Copy, ExternalLink, Newspaper, RefreshCw, Share2 } from 'lucide-react';
import type { NewsArticle, NewsSnapshot } from '../types/feed';
import { ago, etDateTime } from '../format';

type TopicFilter = 'all' | 'sp500' | 'solana';

const TOPIC_LABEL: Record<NewsArticle['topic'], string> = {
  sp500: 'S&P 500 Futures',
  solana: 'Solana Space',
};

function shareOnXUrl(article: NewsArticle): string {
  const prefix = article.topic === 'sp500' ? 'ES/S&P 500 context' : 'Solana watch';
  const text = `${prefix}: ${article.title}`;
  return `https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(article.url)}`;
}

export function NewsCanvas({
  news,
  error,
  loading,
  onRefresh,
}: {
  news: NewsSnapshot | null;
  error: string | null;
  loading: boolean;
  onRefresh: () => void;
}) {
  const [filter, setFilter] = useState<TopicFilter>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const handleCopy = async (article: NewsArticle) => {
    try {
      await navigator.clipboard.writeText(article.url);
      setCopiedId(article.id);
      setTimeout(() => {
        setCopiedId((cur) => (cur === article.id ? null : cur));
      }, 2000);
    } catch {
      /* clipboard permission denied */
    }
  };

  const articles = (news?.articles ?? []).filter((a) => filter === 'all' || a.topic === filter);
  const lead = articles[0] ?? null;
  const rest = showAll ? articles.slice(1) : articles.slice(1, 8);
  const hasMore = articles.length > 8;

  const counts = news?.counts ?? { all: 0, sp500: 0, solana: 0 };

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Newspaper size={15} className="shrink-0 text-amber-400" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-200">Market &amp; Solana News Canvas</h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Live Google News headlines that may move S&amp;P 500 futures or the Solana ecosystem.
            {news?.updated_at ? ` Updated ${ago(news.updated_at)}.` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-white disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 whitespace-nowrap"
        >
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
          <span>{loading ? 'Refreshing' : 'Refresh'}</span>
        </button>
      </div>

      {/* Topic filter tabs */}
      <div
        role="tablist"
        aria-label="Filter news by market"
        className="mt-4 grid grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-slate-950/70 p-1"
      >
        {(
          [
            { key: 'all', label: 'All News', count: counts.all },
            { key: 'sp500', label: 'S&P 500', count: counts.sp500 },
            { key: 'solana', label: 'Solana', count: counts.solana },
          ] as const
        ).map((tab) => {
          const active = filter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setFilter(tab.key);
                setShowAll(false);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 ${
                active
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>{tab.label}</span>
              {news && (
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Loading skeleton */}
      {!news && !error && (
        <div className="mt-4 space-y-3" aria-busy="true" aria-label="Loading Google News headlines">
          <div className="h-32 animate-pulse rounded-xl border border-slate-800 bg-slate-950/50" />
          <div className="h-20 animate-pulse rounded-lg border border-slate-800 bg-slate-950/40" />
          <div className="h-20 animate-pulse rounded-lg border border-slate-800 bg-slate-950/40" />
        </div>
      )}

      {/* Error state */}
      {error && !news && (
        <div className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200">
          <p>Could not load Google News feed ({error}).</p>
          <button
            type="button"
            onClick={onRefresh}
            className="mt-2 rounded-md border border-rose-400/40 px-2.5 py-1 text-xs font-medium text-rose-100 hover:bg-rose-500/20"
          >
            Try again
          </button>
        </div>
      )}

      {/* Empty state */}
      {news && articles.length === 0 && (
        <div className="mt-4 rounded-lg border border-slate-800 bg-slate-950/40 p-4 text-xs text-slate-400">
          No recent headlines found for this filter. Try switching to All News or refreshing.
        </div>
      )}

      {/* Featured Lead Banner */}
      {lead && (
        <article className="mt-4 rounded-xl border border-slate-800 bg-gradient-to-br from-slate-950 via-slate-900/90 to-slate-950/70 p-4">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400">
            <span className={lead.topic === 'sp500' ? 'font-medium text-sky-300' : 'font-medium text-emerald-300'}>
              {TOPIC_LABEL[lead.topic]}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-300">{lead.cue}</span>
            <span aria-hidden="true">·</span>
            <span>{lead.source}</span>
            <span aria-hidden="true">·</span>
            <time dateTime={lead.published_at} title={etDateTime(lead.published_at)} className="tabular-nums">
              {ago(lead.published_at)}
            </time>
          </div>

          <h3 className="mt-2 text-base font-semibold leading-snug text-white">
            <a
              href={lead.url}
              target="_blank"
              rel="noopener noreferrer"
              referrerPolicy="no-referrer"
              className="transition-colors hover:text-amber-300 focus-visible:outline-none focus-visible:underline"
            >
              {lead.title}
            </a>
          </h3>

          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3">
            <a
              href={lead.url}
              target="_blank"
              rel="noopener noreferrer"
              referrerPolicy="no-referrer"
              className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-300 transition-colors hover:bg-amber-500/25 whitespace-nowrap"
            >
              <span>Read story</span>
              <ExternalLink size={11} aria-hidden="true" />
            </a>

            <button
              type="button"
              onClick={() => handleCopy(lead)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-xs text-slate-300 transition-colors hover:border-slate-700 hover:text-white whitespace-nowrap"
            >
              {copiedId === lead.id ? <Check size={11} className="text-emerald-400" aria-hidden="true" /> : <Copy size={11} aria-hidden="true" />}
              <span>{copiedId === lead.id ? 'Link copied' : 'Copy link'}</span>
            </button>

            <a
              href={shareOnXUrl(lead)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-xs text-slate-300 transition-colors hover:border-sky-500/50 hover:text-sky-300 whitespace-nowrap"
            >
              <Share2 size={11} aria-hidden="true" />
              <span>Share</span>
            </a>
          </div>
        </article>
      )}

      {/* Headline Banner Stream */}
      {rest.length > 0 && (
        <ul className="mt-3 divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-slate-950/40">
          {rest.map((item) => {
            const copied = copiedId === item.id;
            return (
              <li key={item.id} className="p-3.5 transition-colors hover:bg-slate-900/50">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                  <span className={item.topic === 'sp500' ? 'font-medium text-sky-300' : 'font-medium text-emerald-300'}>
                    {TOPIC_LABEL[item.topic]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-400">{item.cue}</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.source}</span>
                  <span aria-hidden="true">·</span>
                  <time dateTime={item.published_at} title={etDateTime(item.published_at)} className="tabular-nums">
                    {ago(item.published_at)}
                  </time>
                </div>

                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  referrerPolicy="no-referrer"
                  className="mt-1.5 block text-[13px] font-medium leading-snug text-slate-200 transition-colors hover:text-amber-300 focus-visible:outline-none focus-visible:underline"
                >
                  {item.title}
                </a>

                <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    referrerPolicy="no-referrer"
                    className="inline-flex items-center gap-1 hover:text-amber-300 whitespace-nowrap"
                  >
                    <span>Open</span>
                    <ExternalLink size={10} aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    onClick={() => handleCopy(item)}
                    className="inline-flex items-center gap-1 hover:text-white whitespace-nowrap"
                  >
                    {copied ? <Check size={10} className="text-emerald-400" aria-hidden="true" /> : <Copy size={10} aria-hidden="true" />}
                    <span>{copied ? 'Copied' : 'Copy link'}</span>
                  </button>
                  <a
                    href={shareOnXUrl(item)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:text-sky-300 whitespace-nowrap"
                  >
                    <Share2 size={10} aria-hidden="true" />
                    <span>Share</span>
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {hasMore && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="mt-3 w-full rounded-lg border border-slate-800 bg-slate-950/50 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-white"
        >
          {showAll ? 'Show fewer headlines' : `Show all ${articles.length} headlines`}
        </button>
      )}
    </section>
  );
}
