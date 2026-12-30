// SpotVibe Trackify: APEX OMNIVERSE — 1-click theme switcher.
// Spotify dark base (#121212 / #181818 / #242424 / #1DB954) with 4 accents.

export const THEMES = [
  { id: 'green', label: 'Spotify Green', accent: '#1DB954', accent2: '#1ED760', accent3: '#14833B', swatch: '#1DB954', ink: '#04140a' },
  { id: 'violet', label: 'Pluggnb Violet', accent: '#A855F7', accent2: '#E879F9', accent3: '#7C3AED', swatch: '#A855F7', ink: '#150522' },
  { id: 'orange', label: 'SoundCloud Orange', accent: '#FF5500', accent2: '#FFA400', accent3: '#FF3300', swatch: '#FF5500', ink: '#1b0700' },
  { id: 'cyan', label: 'Cyber Cyan', accent: '#22D3EE', accent2: '#67E8F9', accent3: '#0EA5E9', swatch: '#22D3EE', ink: '#02141a' },
];

const STORE_KEY = 'svt2:theme';

export function loadThemeId() {
  try {
    const saved = localStorage.getItem(STORE_KEY);
    if (saved && THEMES.some((t) => t.id === saved)) return saved;
  } catch (err) {}
  return 'green';
}

export function applyTheme(id) {
  const theme = THEMES.find((t) => t.id === id) || THEMES[0];
  try {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme.id);
    root.style.setProperty('--accent', theme.accent);
    root.style.setProperty('--accent-2', theme.accent2);
    root.style.setProperty('--accent-3', theme.accent3);
    root.style.setProperty('--accent-ink', theme.ink);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', '#121212');
    localStorage.setItem(STORE_KEY, theme.id);
  } catch (err) {}
  return theme;
}

export function themeById(id) {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}
