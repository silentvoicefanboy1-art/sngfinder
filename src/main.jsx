import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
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
    '<div style="padding:40px;font-family:system-ui;color:#f4f4f5;background:#121212">SpotVibe Trackify: APEX OMNIVERSE could not start. Please reload the page.</div>';
}

window.addEventListener('error', (e) => {
  if (e?.message) console.warn('[APEX OMNIVERSE] guarded error:', e.message);
});
window.addEventListener('unhandledrejection', (e) => {
  console.warn('[APEX OMNIVERSE] guarded rejection:', e?.reason?.message || e?.reason);
});
