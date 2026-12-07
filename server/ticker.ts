// Editable research & market ticker messages (Times Square / broadcast wire banner).
// Defaults live in content/ticker_messages.json; edits via /admin persist to Supabase (marketing_posts config row)
// and sync to disk when writable so changes survive restarts even in cloud containers.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { sbGet, sbInsert, sbPatch, supabaseConfigured } from './supabase.ts';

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

const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'content', 'ticker_messages.json');
const CONFIG_KEY = 'config:ticker';

let memOverride: TickerConfig | null = null;
let cache: { data: TickerConfig; at: number } | null = null;
const CACHE_MS = 15_000;

function sanitizeConfig(raw: unknown, fallbackUpdated?: string): TickerConfig {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const labelRaw = typeof obj.label === 'string' ? obj.label.trim() : '';
  const label = (labelRaw || 'Research Wire').replace(/[\r\n\t]+/g, ' ').slice(0, 32);

  const speedRaw = Number(obj.speed_seconds);
  const speed_seconds = Number.isFinite(speedRaw) ? Math.min(120, Math.max(15, Math.round(speedRaw))) : 45;

  const rawItems = Array.isArray(obj.items) ? obj.items : [];
  const items: TickerItem[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < rawItems.length && items.length < 24; i++) {
    const entry = rawItems[i];
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Record<string, unknown>;
    const text = typeof e.text === 'string' ? e.text.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 280) : '';
    if (!text) continue;
    const tag = typeof e.tag === 'string' ? e.tag.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 32) : '';
    const baseId = typeof e.id === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(e.id.trim())
      ? e.id.trim()
      : `msg_${i + 1}`;
    let id = baseId;
    while (seenIds.has(id)) id = `${baseId}_${items.length + 1}`;
    seenIds.add(id);
    items.push({
      id,
      tag,
      text,
      active: e.active !== false,
    });
  }

  const updatedRaw = typeof obj.updated_at === 'string' && !Number.isNaN(Date.parse(obj.updated_at))
    ? obj.updated_at
    : fallbackUpdated || new Date().toISOString();

  return { label, speed_seconds, updated_at: updatedRaw, items };
}

function readDiskConfig(): TickerConfig {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return sanitizeConfig(parsed);
  } catch {
    return {
      label: 'Research Wire',
      speed_seconds: 45,
      updated_at: new Date().toISOString(),
      items: [],
    };
  }
}

export async function getTicker(includeInactive = false): Promise<TickerConfig> {
  const envRaw = process.env.TICKER_MESSAGES?.trim();
  let cfg: TickerConfig | null = null;

  if (cache && Date.now() - cache.at < CACHE_MS) {
    cfg = cache.data;
  } else if (supabaseConfigured()) {
    try {
      const rows = await sbGet<{ text: string; created_at: string }>(
        `marketing_posts?select=text,created_at&key=eq.${encodeURIComponent(CONFIG_KEY)}&limit=1`,
      );
      if (rows[0]?.text) {
        cfg = sanitizeConfig(JSON.parse(rows[0].text), rows[0].created_at);
      }
    } catch {
      /* fall through to local file */
    }
  } else if (memOverride) {
    cfg = memOverride;
  }

  if (!cfg) {
    cfg = readDiskConfig();
    if (cfg.items.length === 0 && envRaw) {
      const parts = envRaw.split('|').map((s) => s.trim()).filter(Boolean);
      cfg.items = parts.slice(0, 20).map((text, i) => ({
        id: `env_${i + 1}`,
        tag: 'Note',
        text: text.slice(0, 280),
        active: true,
      }));
    }
  }

  cache = { data: cfg, at: Date.now() };
  return includeInactive ? cfg : { ...cfg, items: cfg.items.filter((i) => i.active) };
}

export async function saveTicker(input: unknown): Promise<TickerConfig> {
  const next = sanitizeConfig(input);
  next.updated_at = new Date().toISOString();
  if (next.items.length === 0) {
    throw new Error('Add at least one ticker message.');
  }

  const serialized = JSON.stringify(next);

  if (supabaseConfigured()) {
    const existing = await sbGet<{ id: number }>(
      `marketing_posts?select=id&key=eq.${encodeURIComponent(CONFIG_KEY)}&limit=1`,
    );
    if (existing[0]) {
      await sbPatch('marketing_posts', `id=eq.${existing[0].id}`, {
        text: serialized,
        posted_at: next.updated_at,
      });
    } else {
      await sbInsert('marketing_posts', {
        key: CONFIG_KEY,
        kind: 'manual',
        text: serialized,
        alt_text: null,
        status: 'posted',
        channel: 'ticker',
        post_id: null,
        error: null,
        posted_at: next.updated_at,
      });
    }
  } else {
    memOverride = next;
  }

  try {
    fs.writeFileSync(file, JSON.stringify(next, null, 2) + '\n', 'utf8');
  } catch {
    /* read-only filesystem in some production environments is fine when Supabase persists it */
  }

  cache = { data: next, at: Date.now() };
  return next;
}

export async function resetTickerToDefaults(): Promise<TickerConfig> {
  const disk = readDiskConfig();
  return saveTicker(disk);
}
