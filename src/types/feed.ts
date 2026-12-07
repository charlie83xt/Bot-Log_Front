export interface FeedItem {
  id: number;
  type: 'overnight' | 'signal' | 'trade_open' | 'trade_close' | 'bot_status';
  occurred_at: string;
  public_at: string;
  account_type: 'simulation' | 'live' | 'unknown';
  data: Record<string, string | number | boolean | null>;
  narration: string;
  narration_source: 'template' | 'llm';
}

export interface MarketSnapshot {
  symbol: string;
  delay_minutes: number;
  as_of: string;
  last: number;
  previous_close: number | null;
  previous_gap: { last_day_on_file: string } | null;
  change: number | null;
  change_pct: number | null;
  session: {
    day: string;
    status: 'open' | 'closed';
    open: number;
    close: number | null;
    high: number;
    low: number;
    vwap: number | null;
    opening_range: { high: number; low: number } | null;
  };
  previous: { day: string; high: number; low: number; close: number } | null;
  average: { days: number; value: number | null; days_available: number; price_above: boolean | null };
  chart: { t: string; c: number }[];
  stale: boolean;
}

export interface ResearchStats {
  updated: string;
  note: string;
  items: { title: string; value: string; detail: string; sample: string; period: string }[];
}

export interface SupportInfo {
  x_handle: string | null;
  paypal: string | null;
  paypal_handle: string | null;
  paypal_amounts: { label: string; url: string }[];
  crypto: { coin: string; address: string }[];
}

export interface Night {
  night: string;
  decision: 'in' | 'in_test' | 'out';
  reason: string | null;
  account: string;
  entry: number | null;
  exit: number | null;
  exit_day: string | null;
  points: number | null;
  source: 'fill' | 'prices' | 'pending' | null;
}

export interface Scorecard {
  since: string | null;
  nights_in: number;
  nights_out: number;
  completed: number;
  total_points: number;
  total_after_costs: number;
  avg_points: number | null;
  up_share: number | null;
  worst_night: number | null;
  max_drawdown: number;
  longest_losing_run: number;
  cost_points: number;
  curve: { night: string; total: number }[];
  nights: Night[];
}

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

export interface TickerItem {
  id: string;
  tag: string;
  text: string;
  active: boolean;
}

export interface TickerConfig {
  label: string;
  speed_seconds: number;
  updated_at: string;
  items: TickerItem[];
}
