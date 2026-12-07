import { useState } from 'react';
import { Pause, Play } from 'lucide-react';
import type { TickerConfig } from '../types/feed';

export function TickerBanner({ ticker }: { ticker: TickerConfig | null }) {
  const [paused, setPaused] = useState(false);

  if (!ticker || ticker.items.length === 0) return null;

  const items = ticker.items;

  return (
    <div
      role="region"
      aria-label={ticker.label || 'Research Wire'}
      className="border-b border-slate-800 bg-slate-900/95"
    >
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2">
        <div className="shrink-0 border-r border-slate-800 pr-3 text-xs font-semibold tracking-tight text-amber-300 whitespace-nowrap">
          {ticker.label || 'Research Wire'}
        </div>

        <div className="ticker-viewport relative min-w-0 flex-1 overflow-hidden">
          <div
            className="pointer-events-none absolute inset-y-0 left-0 z-10 w-6 bg-gradient-to-r from-slate-900 to-transparent"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-y-0 right-0 z-10 w-6 bg-gradient-to-l from-slate-900 to-transparent"
            aria-hidden="true"
          />

          <div
            className="ticker-track flex w-max items-center"
            style={{
              animationDuration: `${ticker.speed_seconds}s`,
              animationPlayState: paused ? 'paused' : 'running',
            }}
          >
            {[0, 1].map((pass) => (
              <div
                key={pass}
                aria-hidden={pass === 1}
                className="flex shrink-0 items-center gap-6 pr-6"
              >
                {items.map((item) => (
                  <div key={`${pass}-${item.id}`} className="flex items-center gap-2 whitespace-nowrap text-xs">
                    {item.tag && (
                      <>
                        <span className="font-mono text-[11px] font-medium text-amber-400">
                          {item.tag}
                        </span>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                      </>
                    )}
                    <span className="text-slate-200 tabular-nums">{item.text}</span>
                    <span className="ml-4 text-slate-700" aria-hidden="true">◆</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-pressed={paused}
          aria-label={paused ? 'Resume moving banner' : 'Pause moving banner'}
          className="flex shrink-0 items-center gap-1.5 rounded-md border border-slate-800 bg-slate-950/60 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 whitespace-nowrap"
        >
          {paused ? <Play size={11} aria-hidden="true" /> : <Pause size={11} aria-hidden="true" />}
          <span>{paused ? 'Resume' : 'Pause'}</span>
        </button>
      </div>
    </div>
  );
}
