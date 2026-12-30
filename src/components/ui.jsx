import React from 'react';

export function Pill({ active, onClick, children, tone = 'green', title }) {
  const tones = {
    green: 'from-[#1db954] to-[#0f8f3f]',
    violet: 'from-[#8b5cf6] to-[#6d28d9]',
    cyan: 'from-[#22d3ee] to-[#0891b2]',
  };
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={
        'shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold tracking-wide transition-all duration-200 border ' +
        (active
          ? `bg-gradient-to-r ${tones[tone]} text-white border-white/20 shadow-[0_0_18px_-4px_rgba(29,185,84,0.8)]`
          : 'bg-white/[0.03] text-zinc-400 border-white/10 hover:text-white hover:bg-white/[0.07]')
      }
    >
      {children}
    </button>
  );
}

export function Glass({ className = '', children, ...rest }) {
  return (
    <div className={'glass rounded-2xl ' + className} {...rest}>
      {children}
    </div>
  );
}

export function Label({ children }) {
  return (
    <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">{children}</span>
  );
}

export function Skeletons({ count = 8 }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="glass overflow-hidden rounded-2xl">
          <div className="skeleton aspect-square w-full" />
          <div className="space-y-2 p-3">
            <div className="skeleton h-3.5 w-4/5 rounded" />
            <div className="skeleton h-3 w-3/5 rounded" />
            <div className="skeleton h-3 w-2/5 rounded" />
            <div className="flex gap-1.5 pt-1">
              <div className="skeleton h-6 flex-1 rounded-full" />
              <div className="skeleton h-6 flex-1 rounded-full" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function Toast({ message }) {
  if (!message) return null;
  return (
    <div className="pointer-events-none fixed bottom-40 left-1/2 z-[80] -translate-x-1/2">
      <div className="glass-strong grad-border rounded-full px-5 py-2.5 text-sm font-semibold text-white shadow-2xl">
        {message}
      </div>
    </div>
  );
}

export function fmtTime(s) {
  if (!isFinite(s) || s < 0) return '0:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return m + ':' + String(sec).padStart(2, '0');
}
