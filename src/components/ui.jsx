// SpotVibe Trackify: APEX OMNIVERSE — shared UI primitives.

import React from 'react';

const PATHS = {
  play: 'M8 5v14l11-7z',
  pause: 'M6 5h4v14H6zm8 0h4v14h-4z',
  heart:
    'M12 21C7 17.5 3 14 3 9.5 3 6.5 5.3 4 8.2 4c1.6 0 3 .8 3.8 2 .8-1.2 2.2-2 3.8-2C18.7 4 21 6.5 21 9.5 21 14 17 17.5 12 21z',
  heartLine:
    'M12 20.6 10.8 19.6C6.2 15.8 3 13 3 9.5A4.9 4.9 0 0 1 7.9 4.6c1.6 0 3.1.8 4.1 2.1 1-1.3 2.5-2.1 4.1-2.1A4.9 4.9 0 0 1 21 9.5c0 3.5-3.2 6.3-7.8 10.1zM7.9 6.6A2.9 2.9 0 0 0 5 9.5c0 2.3 2.5 4.6 7 8.4 4.5-3.8 7-6.1 7-8.4a2.9 2.9 0 0 0-2.9-2.9c-1.5 0-2.9.9-3.4 2.4h-1.4C10.8 7.5 9.4 6.6 7.9 6.6z',
  plus: 'M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z',
  external: 'M14 4h6v6h-2V7.4l-7.3 7.3-1.4-1.4L16.6 6H14zM5 6h5v2H7v9h9v-3h2v5H5z',
  spotify:
    'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4.5 14.4a.8.8 0 0 1-1.1.3c-2.6-1.6-5.9-1.9-9.7-1a.8.8 0 1 1-.4-1.5c4.2-1 7.9-.5 10.8 1.2a.8.8 0 0 1 .4 1zm1.2-2.9a1 1 0 0 1-1.3.3c-3-1.8-7.4-2.4-10.9-1.3a1 1 0 1 1-.6-1.9c4-1.2 8.9-.6 12.5 1.5a1 1 0 0 1 .3 1.4zm.1-3a1.2 1.2 0 0 1-1.6.4C12.6 9 7.7 8.4 4.6 9.4a1.2 1.2 0 1 1-.8-2.3c3.6-1.1 9-.5 12.9 1.9a1.2 1.2 0 0 1 .4 1.6z',
  search:
    'M10 4a6 6 0 1 0 3.8 10.7l4.7 4.7 1.4-1.4-4.7-4.7A6 6 0 0 0 10 4zm0 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8z',
  close: 'M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12 19 6.4 17.6 5 12 10.6z',
  chevron: 'M8.6 5.6 7.2 7l5 5-5 5 1.4 1.4L15 12z',
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zm-6 9h2a4 4 0 0 0 8 0h2a6 6 0 0 1-5 5.9V21h3v2H8v-2h3v-3.1A6 6 0 0 1 6 12z',
  rec: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  film: 'M4 5h16v14H4zm2 2v2h2V7zm0 4v2h2v-2zm0 4v2h2v-2zm10-8v2h2V7zm0 4v2h2v-2zm0 4v2h2v-2zm-6-8h4v10h-4z',
  footer: 'M4 6h16v2H4zm0 5h16v2H4zm0 5h10v2H4z',
  copy: 'M8 3h11v13h-2V5H8zM5 7h9v14H5zm2 2v10h5V9z',
  download: 'M11 3h2v9.2l3.6-3.6 1.4 1.4L12 16.6 6 10.6l1.4-1.4L11 12.2zM5 19h14v2H5z',
  upload: 'M12 3.4 18 9.4l-1.4 1.4L13 7.2V17h-2V7.2L7.4 10.8 6 9.4zM5 19h14v2H5z',
  save: 'M5 4h11l3 3v13H5zm2 2v4h8V6zm2 7v4h6v-4z',
  trash: 'M9 3h6l1 2h4v2H4V5h4zM6 8h12l-1 13H7z',
  image:
    'M4 5h16v14H4zm2 2v9.6l3.6-3.6 2.8 2.8 3-3 3.6 3.6V7zm10 1.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z',
  grid: 'M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z',
  cards: 'M7 5h10l2 14H5zM9 3h6l1 2H8z',
  decks: 'M3 6h8v12H3zm10 0h8v12h-8zm-8 2v8h6V8zm10 0v8h6V8z',
  fx: 'M6 3h2v6h2v2H8v10H6V11H4V9h2zm10 0h2v10h2v2h-2v6h-2v-6h-2v-2h2zM11 9h2v12h-2z',
  sparkle: 'M12 2l2.2 6.1L20 10l-5.8 1.9L12 18l-2.2-6.1L4 10l5.8-1.9z',
  cloud: 'M19 17h1a3 3 0 0 0 0-6 5 5 0 0 0-9.6-1.4A4 4 0 0 0 8 17z',
  youtube:
    'M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8C22 15.2 22 12 22 12s0-3.2-.4-4.8zM10 15.5v-7l6 3.5z',
  key: 'M14 4a6 6 0 1 0-5.6 8.2L4 16.6V20h4v-2h2v-2h2v-2.1A6 6 0 0 0 14 4zm1.5 4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z',
  loop: 'M7 7h9.2l-2.6-2.6L15 3l5 5-5 5-1.4-1.4L16.2 9H7a2 2 0 0 0-2 2v2H3v-2a4 4 0 0 1 4-4zm10 10H7.8l2.6 2.6L9 21l-5-5 5-5 1.4 1.4L7.8 15H17a2 2 0 0 0 2-2v-2h2v2a4 4 0 0 1-4 4z',
  theater: 'M3 5h18v12H3zm2 2v8h14V7zm4 9h6v2H9z',
};

export function Icon({ name, size = 16, className = '', filled = true }) {
  const d = PATHS[name] || PATHS.sparkle;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      focusable="false"
      fill={filled ? 'currentColor' : 'none'}
      stroke={filled ? 'none' : 'currentColor'}
      strokeWidth={filled ? 0 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  );
}

export function cx(...parts) {
  return parts.filter(Boolean).join(' ');
}

export function fmtTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

const TONE = {
  accent: 'bg-[var(--accent)] text-[var(--accent-ink)] hover:brightness-110',
  accentSoft: 'bg-[var(--accent)]/15 text-[var(--accent-2)] hover:bg-[var(--accent)]/25',
  card: 'bg-[#181818] text-white hover:bg-[#242424] border border-white/5',
  chip: 'bg-[#242424] text-white/80 hover:bg-[#2e2e2e] hover:text-white border border-white/5',
  ghost: 'bg-transparent text-white/65 hover:text-white hover:bg-[#242424]',
  danger: 'bg-red-500/15 text-red-300 hover:bg-red-500/25 border border-red-500/30',
};

export function Btn({ children, onClick, title, className = '', tone = 'chip', active = false, disabled = false, type = 'button', ...rest }) {
  return (
    <button
      type={type}
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold transition select-none',
        'disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/70',
        active ? TONE.accent : TONE[tone] || TONE.chip,
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Pill({ children, active, onClick, title, className = '', ...rest }) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={cx(
        'rounded-full px-3 py-1 text-[11.5px] font-semibold whitespace-nowrap transition border',
        active
          ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-transparent shadow-[0_0_18px_-6px_var(--accent)]'
          : 'bg-[#242424] text-white/70 border-white/5 hover:bg-[#2e2e2e] hover:text-white',
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Badge({ children, tone = 'neutral', title, className = '' }) {
  const tones = {
    neutral: 'bg-white/8 text-white/70 border-white/10',
    accent: 'bg-[var(--accent)]/15 text-[var(--accent-2)] border-[var(--accent)]/30',
    hot: 'bg-orange-500/15 text-orange-300 border-orange-400/30',
    violet: 'bg-violet-500/15 text-violet-300 border-violet-400/30',
    cyan: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30',
  };
  return (
    <span
      title={title}
      className={cx(
        'inline-flex items-center gap-1 rounded-md border px-1.5 py-[2px] text-[10px] font-bold uppercase tracking-wide',
        tones[tone] || tones.neutral,
        className
      )}
    >
      {children}
    </span>
  );
}

export function SkeletonCard() {
  return (
    <div className="rounded-xl border border-white/5 bg-[#181818] p-3">
      <div className="skel aspect-square w-full rounded-lg" />
      <div className="skel mt-3 h-3.5 w-4/5 rounded" />
      <div className="skel mt-2 h-3 w-3/5 rounded" />
      <div className="mt-3 flex gap-2">
        <div className="skel h-5 w-14 rounded-md" />
        <div className="skel h-5 w-12 rounded-md" />
        <div className="skel h-5 w-16 rounded-md" />
      </div>
      <div className="mt-3 flex gap-2">
        <div className="skel h-8 w-16 rounded-full" />
        <div className="skel h-8 flex-1 rounded-full" />
        <div className="skel h-8 w-10 rounded-full" />
      </div>
    </div>
  );
}

export function SkeletonGrid({ count = 8 }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonCard key={i} />
      ))}
    </div>
  );
}

export function SectionTitle({ icon, title, sub, right }) {
  return (
    <div className="mb-2.5 flex items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-[0.14em] text-white/85">
          {icon ? <Icon name={icon} size={14} className="text-[var(--accent)]" /> : null}
          {title}
        </h2>
        {sub ? <p className="mt-0.5 text-[11.5px] text-white/45">{sub}</p> : null}
      </div>
      {right}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide = false, headerExtra }) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-black/70 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={cx(
          'my-4 w-full rounded-2xl border border-white/10 bg-[#181818] shadow-2xl',
          wide ? 'max-w-6xl' : 'max-w-lg'
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/8 px-5 py-3.5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <Icon name="sparkle" size={15} className="text-[var(--accent)]" />
            {title}
          </h3>
          <div className="flex items-center gap-2">
            {headerExtra}
            <button
              type="button"
              onClick={onClose}
              title="Close (Esc)"
              className="rounded-full p-1.5 text-white/60 transition hover:bg-[#242424] hover:text-white"
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        </div>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  );
}
