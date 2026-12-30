// Spotify-style filter bar + custom vibe pills + saved searches.

import React from 'react';
import { Badge, Icon, Pill } from './ui.jsx';
import { ERA_OPTIONS, RARITY_OPTIONS, VIBE_PILLS } from '../lib/catalog.js';

function Group({ label, children }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-[10px] font-bold uppercase tracking-[0.16em] text-white/35">{label}</span>
      {children}
    </div>
  );
}

export default function FilterBar({
  filters,
  setFilters,
  seedArtist = '',
  refCamelot = '',
  count = 0,
  total = 0,
  vibes = [],
  savedSearches = [],
  activeVibe = '',
  onVibe,
  onSaveSearch,
  onRemoveVibe,
  onRemoveSearch,
}) {
  const patch = (p) => setFilters((f) => ({ ...f, ...p }));

  return (
    <section
      className="rounded-xl border border-white/5 bg-[#181818] px-3.5 py-3"
      aria-label="Filters and vibes"
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
        <Group label="Artist Mix">
          <Pill active={filters.artistMix === 'other'} onClick={() => patch({ artistMix: 'other' })} title="Hide the seed artist">
            Other Artists Only
          </Pill>
          <Pill active={filters.artistMix === 'include'} onClick={() => patch({ artistMix: 'include' })} title="Allow the seed artist">
            Include Seed Artist
          </Pill>
        </Group>

        <Group label="Rarity">
          {RARITY_OPTIONS.map((o) => (
            <Pill key={o.id} active={filters.rarity === o.id} onClick={() => patch({ rarity: o.id })}>
              {o.label}
            </Pill>
          ))}
        </Group>

        <Group label="Era">
          {ERA_OPTIONS.map((o) => (
            <Pill key={o.id} active={filters.era === o.id} onClick={() => patch({ era: o.id })}>
              {o.label}
            </Pill>
          ))}
        </Group>

        <Group label="Harmonic">
          <Pill
            active={!!filters.keyMatch}
            onClick={() => patch({ keyMatch: !filters.keyMatch })}
            title={refCamelot ? `Only keys compatible with ${refCamelot}` : 'Search a seed first to anchor the harmonic filter'}
          >
            <Icon name="key" size={11} className="mr-1 -mt-0.5 inline" />
            Key Match{refCamelot ? ` · ${refCamelot}` : ''}
          </Pill>
        </Group>

        <span className="ml-auto flex items-center gap-2 text-[11.5px] font-semibold text-white/50">
          <Badge tone="accent">{count} shown</Badge>
          {total !== count ? <span className="text-white/35">of {total} vocal tracks</span> : null}
          {seedArtist ? <span className="hidden text-white/35 md:inline">seed: {seedArtist}</span> : null}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/5 pt-3">
        <span className="mr-1 text-[10px] font-bold uppercase tracking-[0.16em] text-white/35">Vibe Pills</span>
        {VIBE_PILLS.map((v) => (
          <Pill
            key={v.label}
            active={activeVibe === v.label}
            onClick={() => onVibe && onVibe(v)}
            title={`Discover: ${v.seed1}`}
            className="!bg-[#242424] data-[on=true]:!bg-[var(--accent)]"
          >
            {v.label}
          </Pill>
        ))}

        <BtnSave onClick={onSaveSearch} />

        {vibes.length ? (
          <span className="ml-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/35">My Vibes</span>
            {vibes.map((v) => (
              <span key={v.id} className="inline-flex items-center overflow-hidden rounded-full border border-[var(--accent)]/25 bg-[var(--accent)]/10">
                <button
                  type="button"
                  onClick={() => onVibe && onVibe(v)}
                  className="px-2.5 py-1 text-[11.5px] font-semibold text-[var(--accent-2)] hover:text-white"
                  title={v.seed1}
                >
                  {v.label}
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveVibe && onRemoveVibe(v.id)}
                  className="px-1.5 py-1 text-[var(--accent-2)]/60 hover:text-white"
                  title="Delete vibe"
                >
                  ×
                </button>
              </span>
            ))}
          </span>
        ) : null}

        {savedSearches.length ? (
          <span className="ml-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/35">Saved Searches</span>
            {savedSearches.map((s) => (
              <span key={s.id} className="inline-flex items-center overflow-hidden rounded-full border border-white/10 bg-[#242424]">
                <button
                  type="button"
                  onClick={() => onVibe && onVibe(s)}
                  className="max-w-[180px] truncate px-2.5 py-1 text-[11.5px] font-semibold text-white/80 hover:text-white"
                  title={`${s.seed1}${s.seed2 ? ' + ' + s.seed2 : ''}`}
                >
                  <Icon name="search" size={10} className="mr-1 -mt-0.5 inline" />
                  {s.label}
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveSearch && onRemoveSearch(s.id)}
                  className="px-1.5 py-1 text-white/40 hover:text-white"
                  title="Delete saved search"
                >
                  ×
                </button>
              </span>
            ))}
          </span>
        ) : null}
      </div>
    </section>
  );
}

function BtnSave({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Save the current seed blend as a reusable search"
      className="rounded-full border border-dashed border-[var(--accent)]/50 px-3 py-1 text-[11.5px] font-semibold text-[var(--accent-2)] transition hover:bg-[var(--accent)]/15"
    >
      + Save Search
    </button>
  );
}
