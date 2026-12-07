// Live Google News RSS aggregator focused on S&P 500 Futures (ES/MES, macro, VIX) and the Solana ecosystem.
// Server-side fetch + in-memory cache keeps visitor loads fast and avoids browser CORS limits.

export type NewsTopic = 'sp500' | 'solana';

export interface NewsArticle {
  id: string;
  topic: NewsTopic;
  cue: string;
  title: string;
  source: string;
  url: string;
  published_at: string;
}

export interface NewsSnapshot {
  updated_at: string;
  articles: NewsArticle[];
  counts: { all: number; sp500: number; solana: number };
  errors: string[];
}

const FEEDS: { topic: NewsTopic; query: string }[] = [
  {
    topic: 'sp500',
    query: '("S&P 500" OR "ES futures" OR "E-mini S&P" OR "Federal Reserve" OR VIX) when:2d',
  },
  {
    topic: 'solana',
    query: '(Solana OR "SOL crypto" OR "Solana DeFi" OR "Solana ETF") when:3d',
  },
];

const CACHE_TTL_MS = 5 * 60_000;
const REFRESH_COOLDOWN_MS = 25_000;

let cached: NewsSnapshot | null = null;
let cachedAt = 0;
let lastForcedAt = 0;
let inFlight: Promise<NewsSnapshot> | null = null;

function decodeEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, d) => {
      const code = Number(d);
      return Number.isFinite(code) && code > 31 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => {
      const code = parseInt(h, 16);
      return Number.isFinite(code) && code > 31 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeHttpUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return u.toString();
  } catch {
    return null;
  }
}

function extractTag(block: string, tag: string): string {
  const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i').exec(block);
  return m ? decodeEntities(m[1]) : '';
}

function inferCue(topic: NewsTopic, title: string): string {
  const t = title.toLowerCase();
  if (topic === 'sp500') {
    if (/\b(fed|fomc|powell|rate|cpi|inflation|payroll|jobs|treasury|yield)\b/.test(t)) return 'Macro & Fed';
    if (/\b(vix|volatility|selloff|plunge|spike|hedge|options)\b/.test(t)) return 'Volatility';
    if (/\b(es|e-mini|futures|premarket|overnight)\b/.test(t)) return 'ES Futures';
    return 'S&P 500';
  }
  if (/\b(etf|sec|institutional|treasury|blackrock|fidelity|grayscale)\b/.test(t)) return 'Institutional';
  if (/\b(defi|tvl|dex|jupiter|raydium|jito|stablecoin|payment|validator|firedancer)\b/.test(t)) return 'Solana Ecosystem';
  return 'Solana';
}

function cleanHeadline(rawTitle: string, source: string): string {
  if (!source) return rawTitle;
  const suffix = ` - ${source}`;
  if (rawTitle.endsWith(suffix) && rawTitle.length > suffix.length + 10) {
    return rawTitle.slice(0, -suffix.length).trim();
  }
  return rawTitle;
}

function isBadHeadline(title: string): boolean {
  if (title.length < 14) return true;
  if (/^(META_TITLE_QUOTE|null|undefined|loading)/i.test(title)) return true;
  if (!/[a-zA-Z]{3,}/.test(title)) return true;
  return false;
}

function parseRss(xml: string, topic: NewsTopic): NewsArticle[] {
  const items: NewsArticle[] = [];
  const itemRe = /<item>([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;
  while ((match = itemRe.exec(xml)) !== null) {
    const block = match[1];
    const rawTitle = extractTag(block, 'title');
    const source = extractTag(block, 'source') || 'Google News';
    const title = cleanHeadline(rawTitle, source);
    if (isBadHeadline(title)) continue;

    const url = safeHttpUrl(extractTag(block, 'link'));
    if (!url) continue;

    const pubRaw = extractTag(block, 'pubDate');
    const pubMs = Date.parse(pubRaw);
    const published_at = Number.isFinite(pubMs) ? new Date(pubMs).toISOString() : new Date().toISOString();
    const guid = extractTag(block, 'guid') || `${topic}:${url}`;

    items.push({
      id: `${topic}:${guid.slice(0, 64)}`,
      topic,
      cue: inferCue(topic, title),
      title,
      source,
      url,
      published_at,
    });
    if (items.length >= 18) break;
  }
  return items;
}

async function fetchFeed(topic: NewsTopic, query: string): Promise<NewsArticle[]> {
  const endpoint = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`;
  const res = await fetch(endpoint, {
    headers: { 'User-Agent': 'SPFuturesBotLog/1.0 (+news-reader)' },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Google News ${topic} HTTP ${res.status}`);
  const xml = await res.text();
  return parseRss(xml, topic);
}

async function refreshSnapshot(): Promise<NewsSnapshot> {
  const errors: string[] = [];
  const results = await Promise.allSettled(FEEDS.map((f) => fetchFeed(f.topic, f.query)));
  const combined: NewsArticle[] = [];

  results.forEach((r, idx) => {
    if (r.status === 'fulfilled') {
      combined.push(...r.value);
    } else {
      errors.push(`${FEEDS[idx].topic}: ${(r.reason as Error)?.message ?? 'fetch failed'}`);
    }
  });

  // Deduplicate by normalized title so syndicated duplicates don't crowd the canvas.
  const seenTitles = new Set<string>();
  const deduped = combined
    .sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at))
    .filter((a) => {
      const norm = a.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (!norm || seenTitles.has(norm)) return false;
      seenTitles.add(norm);
      return true;
    })
    .slice(0, 24);

  const sp500Count = deduped.filter((a) => a.topic === 'sp500').length;
  const solanaCount = deduped.filter((a) => a.topic === 'solana').length;

  // Keep prior cached articles if both upstream requests briefly failed.
  if (deduped.length === 0 && cached && cached.articles.length > 0) {
    return { ...cached, errors };
  }

  const snap: NewsSnapshot = {
    updated_at: new Date().toISOString(),
    articles: deduped,
    counts: { all: deduped.length, sp500: sp500Count, solana: solanaCount },
    errors,
  };
  cached = snap;
  cachedAt = Date.now();
  return snap;
}

export async function getNews(forceRefresh = false): Promise<NewsSnapshot> {
  const now = Date.now();
  const canForce = forceRefresh && now - lastForcedAt > REFRESH_COOLDOWN_MS;
  if (!canForce && cached && now - cachedAt < CACHE_TTL_MS) {
    return cached;
  }
  if (canForce) lastForcedAt = now;
  if (!inFlight) {
    inFlight = refreshSnapshot().finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}
