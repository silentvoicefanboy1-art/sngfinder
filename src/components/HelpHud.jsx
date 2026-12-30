// Keyboard Shortcut HUD — opened with the ? key.

import React, { useEffect } from 'react';
import { Icon } from './ui.jsx';

export const SHORTCUTS = [
  { keys: ['?'], label: 'Toggle this shortcut cheat-sheet' },
  { keys: ['Space'], label: 'Play / pause the current track (manual only)' },
  { keys: ['←', '→'], label: 'Swipe Deck: Skip / Save · Player: seek ∓5s' },
  { keys: ['↑', '↓'], label: 'Volume up / down' },
  { keys: ['L'], label: 'Loop the A/B hook range on / off' },
  { keys: ['S'], label: 'Fold / unfold the Studio Lab drawer' },
  { keys: ['F'], label: 'Fullscreen Aura Theater' },
  { keys: ['M'], label: 'Mute / unmute master' },
  { keys: ['T'], label: 'Cycle theme (Green → Violet → Orange → Cyan)' },
  { keys: ['G', 'W', 'D'], label: 'View: Spotify Grid / Swipe Deck / DJ Crossfader' },
  { keys: ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I'], label: 'Chop 8 pads when Chop Track mode is on' },
  { keys: ['Z', 'X', 'C', 'V', 'B', 'N', 'M', 'Q', 'W', 'E', 'R', 'T', 'Y'], label: 'Studio Lab synth keys (when drawer is open)' },
  { keys: ['C'], label: 'Open / close My Crate' },
  { keys: ['Esc'], label: 'Close drawers, theater and dialogs' },
];

export default function HelpHud({ open, onClose }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose && onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 px-4 backdrop-blur-md"
      onClick={onClose}
      data-testid="help-hud"
      role="dialog"
      aria-label="Keyboard shortcuts"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[86vh] w-full max-w-2xl overflow-hidden rounded-2xl border border-white/10 bg-[#181818]/95 shadow-[0_30px_90px_rgba(0,0,0,0.8)]"
      >
        <div className="flex items-center justify-between border-b border-white/8 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-[var(--accent)]/15 text-lg">⌨️</span>
            <div>
              <h2 className="text-base font-black text-white">Keyboard Shortcuts</h2>
              <p className="text-[11px] text-white/45">Press <kbd className="kbd">?</kbd> anytime to toggle · <kbd className="kbd">Esc</kbd> to close</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts"
            className="grid h-8 w-8 place-items-center rounded-full bg-[#242424] text-white/70 transition hover:bg-white/15 hover:text-white"
          >
            <Icon name="x" size={15} />
          </button>
        </div>
        <div className="max-h-[62vh] overflow-y-auto px-5 py-4">
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {SHORTCUTS.map((s) => (
              <li key={s.label} className="flex items-start justify-between gap-3 rounded-lg bg-[#121212]/70 px-3 py-2">
                <span className="text-[12px] leading-snug text-white/70">{s.label}</span>
                <span className="flex shrink-0 flex-wrap justify-end gap-1">
                  {s.keys.map((k) => (
                    <kbd key={k} className="kbd">{k}</kbd>
                  ))}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 rounded-lg border border-[var(--accent)]/20 bg-[var(--accent)]/8 px-3 py-2 text-[11px] leading-relaxed text-white/55">
            Zero-autoplay promise: SpotVibe never starts audio on load, after a search, on “More Like This”, or in the Swipe Deck. Only your own Play press (or the Space key) starts sound, and Auto-Play Next defaults to off.
          </p>
        </div>
      </div>
    </div>
  );
}
