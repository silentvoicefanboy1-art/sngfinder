import React, { useMemo, useState } from 'react';
import {
  tasteDNA,
  cratesToTxt,
  cratesToCsv,
  downloadCratePoster,
  downloadText,
} from '../lib/poster.js';
import { Label } from './ui.jsx';

function Bars({ title, rows, color }) {
  if (!rows.length) return null;
  return (
    <div>
      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">{title}</p>
      <div className="space-y-1.5">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center gap-2">
            <span className="w-28 shrink-0 truncate text-[11px] font-bold text-zinc-300">{r.label}</span>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/5">
              <span
                className="block h-full rounded-full"
                style={{ width: Math.max(4, r.pct) + '%', background: color }}
              />
            </span>
            <span className="w-9 shrink-0 text-right text-[10px] font-bold text-zinc-500">{r.pct}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function CratesVault({
  crates,
  activeCrateId,
  palette,
  skippedCount,
  onClose,
  onSelectCrate,
  onCreateCrate,
  onDeleteCrate,
  onClearCrate,
  onRemoveTrack,
  onResetSkipped,
  onPlay,
  toast,
}) {
  const [newName, setNewName] = useState('');
  const active = crates.find((c) => c.id === activeCrateId) || crates[0];
  const dna = useMemo(() => tasteDNA((active && active.tracks) || []), [active]);
  const paletteKey = palette.join(',');

  if (!active) return null;

  const copyList = async () => {
    const text = (active.tracks || []).map((t) => `${t.artist} - ${t.title}`).join('\n');
    if (!text) {
      toast('Crate is empty — nothing to copy');
      return;
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        toast(`📋 Copied ${active.tracks.length} tracks`);
        return;
      }
      throw new Error('no clipboard');
    } catch (err) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        toast(ok ? `📋 Copied ${active.tracks.length} tracks` : 'Clipboard blocked — use Export .txt');
      } catch (e2) {
        toast('Clipboard blocked — use Export .txt');
      }
    }
  };

  const exportTxt = () => {
    try {
      const ok = downloadText(
        (active.name || 'crate').replace(/[^a-z0-9-_]+/gi, '_') + '.txt',
        cratesToTxt(active)
      );
      toast(ok ? '⬇ Exported .txt list' : 'Export failed in this browser');
    } catch (err) {
      toast('Export failed in this browser');
    }
  };

  const exportCsv = () => {
    try {
      const ok = downloadText(
        (active.name || 'crate').replace(/[^a-z0-9-_]+/gi, '_') + '.csv',
        cratesToCsv(active),
        'text/csv'
      );
      toast(ok ? '⬇ Exported .csv file' : 'Export failed in this browser');
    } catch (err) {
      toast('Export failed in this browser');
    }
  };

  const poster = () => {
    let ok = false;
    try {
      ok = downloadCratePoster(active, palette);
    } catch (err) {
      ok = false;
    }
    toast(ok ? '🖼 Crate poster PNG downloaded' : 'Poster render failed — add a track and retry');
  };

  const createCrate = (e) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    onCreateCrate(name);
    setNewName('');
  };

  return (
    <div
      className="fixed inset-0 z-[80] overflow-y-auto bg-black/80 p-3 backdrop-blur-md sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Crate Vault"
        className="glass-strong mx-auto w-full max-w-4xl rounded-3xl border border-white/10 p-4 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black tracking-wide text-white">🗄 Multi-Crate Vault</h2>
            <p className="text-[11px] text-zinc-500">
              Saved locally in your browser · {crates.length} crate{crates.length === 1 ? '' : 's'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-white/5 px-4 py-1.5 text-xs font-bold text-zinc-300 hover:bg-white/10 hover:text-white"
          >
            Close ✕
          </button>
        </div>

        {/* Crate tabs */}
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          {crates.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelectCrate(c.id)}
              className={
                'rounded-full border px-3 py-1.5 text-xs font-bold transition ' +
                (c.id === active.id
                  ? 'border-[#1db954]/60 bg-[#1db954]/20 text-white'
                  : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white')
              }
            >
              {c.name} <span className="text-[10px] text-zinc-500">({c.tracks.length})</span>
            </button>
          ))}
        </div>

        <form onSubmit={createCrate} className="mb-4 flex flex-wrap gap-2">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New crate name (e.g. Late Night 808s)"
            maxLength={40}
            className="min-w-[200px] flex-1 rounded-full border border-white/10 bg-black/50 px-4 py-2 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-[#1db954]/60"
          />
          <button
            type="submit"
            className="rounded-full bg-gradient-to-r from-[#8b5cf6] to-[#22d3ee] px-4 py-2 text-xs font-black text-black"
          >
            + Create Crate
          </button>
        </form>

        {/* Actions */}
        <div className="mb-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={copyList}
            className="rounded-full bg-white/5 px-3.5 py-1.5 text-[11px] font-bold text-zinc-200 hover:bg-white/10"
          >
            📋 Copy Artist - Track list
          </button>
          <button
            type="button"
            onClick={exportTxt}
            className="rounded-full bg-white/5 px-3.5 py-1.5 text-[11px] font-bold text-zinc-200 hover:bg-white/10"
          >
            ⬇ Export .txt
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="rounded-full bg-white/5 px-3.5 py-1.5 text-[11px] font-bold text-zinc-200 hover:bg-white/10"
          >
            ⬇ Export .csv
          </button>
          <button
            type="button"
            onClick={poster}
            className="rounded-full bg-gradient-to-r from-[#1db954] to-[#22d3ee] px-3.5 py-1.5 text-[11px] font-black text-black shadow-[0_0_18px_-6px_#1db954]"
          >
            🖼 Download Crate Poster
          </button>
          <button
            type="button"
            onClick={() => onClearCrate(active.id)}
            className="ml-auto rounded-full bg-white/5 px-3.5 py-1.5 text-[11px] font-bold text-zinc-400 hover:bg-white/10"
          >
            Clear crate
          </button>
          {crates.length > 1 && (
            <button
              type="button"
              onClick={() => onDeleteCrate(active.id)}
              className="rounded-full bg-[#f43f5e]/15 px-3.5 py-1.5 text-[11px] font-bold text-[#fda4af] hover:bg-[#f43f5e]/25"
            >
              Delete crate
            </button>
          )}
        </div>

        {/* Taste DNA */}
        <div className="mb-4 rounded-2xl border border-white/10 bg-black/40 p-3">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <Label>🧬 Taste DNA</Label>
            <div className="flex gap-2 text-[10px] font-bold">
              <span className="rounded-full bg-white/5 px-2 py-0.5 text-zinc-300">{dna.total} tracks</span>
              <span className="rounded-full bg-[#8b5cf6]/20 px-2 py-0.5 text-[#c4b5fd]">
                {dna.gemPct}% deep cuts
              </span>
            </div>
          </div>
          {dna.total === 0 ? (
            <p className="py-2 text-xs text-zinc-500">
              Save tracks from any card and your taste breakdown builds itself here.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <Bars title="Top genres" rows={dna.genres} color="#1db954" />
              <Bars title="Era spread" rows={dna.eras} color="#8b5cf6" />
            </div>
          )}
        </div>

        {/* Track list */}
        <div className="mb-3">
          <Label>{active.name} · track list</Label>
          {active.tracks.length === 0 ? (
            <p className="mt-2 rounded-2xl border border-dashed border-white/10 p-6 text-center text-sm text-zinc-500">
              Empty crate. Hit “+ Crate” on any track card or swipe right in Rapid Swipe Deck.
            </p>
          ) : (
            <ul className="mt-2 max-h-[38vh] space-y-1.5 overflow-y-auto pr-1">
              {active.tracks.map((t, i) => (
                <li
                  key={t.id}
                  className="flex items-center gap-2 rounded-xl border border-white/5 bg-white/[0.03] p-1.5"
                >
                  <span className="w-5 shrink-0 text-center text-[10px] font-bold text-zinc-600">{i + 1}</span>
                  <span className="h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-black/50">
                    {t.art ? (
                      <img
                        src={t.art}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.opacity = '0';
                        }}
                      />
                    ) : null}
                  </span>
                  <button
                    type="button"
                    onClick={() => onPlay(t)}
                    className="min-w-0 flex-1 text-left"
                    title="Play preview"
                  >
                    <span className="block truncate text-xs font-bold text-white hover:text-[#1db954]">
                      {t.title}
                    </span>
                    <span className="block truncate text-[10px] text-zinc-400">
                      {t.artist} · {t.album} · {t.year || '—'}
                    </span>
                  </button>
                  {t.isGem && (
                    <span className="hidden shrink-0 rounded-full bg-[#8b5cf6]/20 px-2 py-0.5 text-[9px] font-black text-[#c4b5fd] sm:inline">
                      💎 deep cut
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onRemoveTrack(active.id, t.id)}
                    aria-label={'Remove ' + t.title}
                    className="shrink-0 rounded-full bg-white/5 px-2.5 py-1 text-[10px] font-bold text-zinc-400 hover:bg-[#f43f5e]/20 hover:text-[#fda4af]"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-[11px] text-zinc-500">
          <span>
            {skippedCount} track{skippedCount === 1 ? '' : 's'} skipped — skipped songs never repeat in discovery.
          </span>
          <button
            type="button"
            onClick={onResetSkipped}
            disabled={skippedCount === 0}
            className="rounded-full bg-white/5 px-3 py-1 text-[11px] font-bold text-zinc-300 hover:bg-white/10 disabled:opacity-30"
          >
            Reset skipped list
          </button>
        </div>
        <span data-palette={paletteKey} className="hidden" />
      </div>
    </div>
  );
}
