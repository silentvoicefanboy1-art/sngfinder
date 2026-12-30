import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './theme.css';
import App from './App.jsx';

const rootEl = document.getElementById('root');

try {
  createRoot(rootEl).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
} catch (err) {
  // Never leave the user on a blank screen.
  rootEl.innerHTML =
    '<div style="padding:40px;font-family:system-ui;color:#f4f4f5;background:#020204">SpotVibe TRANSCENDENCE could not start. Please reload the page.</div>';
}

window.addEventListener('error', (e) => {
  if (e?.message) console.warn('[TRANSCENDENCE] guarded error:', e.message);
});
window.addEventListener('unhandledrejection', (e) => {
  console.warn('[TRANSCENDENCE] guarded rejection:', e?.reason?.message || e?.reason);
});
