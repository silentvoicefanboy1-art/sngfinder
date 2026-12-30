import assert from 'node:assert/strict';
import {
  buildStreams,
  buildMixtapeStreams,
  blockedAsNonVocal,
  searchVibes,
  searchMixtape,
} from '../src/lib/itunes.js';

const APPLE_PREFIX = 'https://apple.com';
const BANNED_APPENDED = /\binstrumental\b|type[\s-]*beats?|\bbeats?\b/i;

const sample = (trackId, trackName, collectionName, artistName) => ({
  trackId,
  trackName,
  collectionName,
  artistName,
  previewUrl: 'https://audio.example/' + trackId + '.m4a',
  artworkUrl100: 'https://art.example/' + trackId + '/100x100bb.jpg',
  primaryGenreName: 'R&B/Soul',
  releaseDate: '2023-01-01T00:00:00Z',
});

const RESULTS = [
  sample(1, 'Snooze', 'SOS', 'SZA'),
  sample(2, 'Snooze (Instrumental)', 'SOS', 'SZA'),
  sample(3, 'SZA Type Beat 2024', 'Type Beat Collection', 'BeatMaker'),
  sample(4, 'Snooze (Karaoke Version)', 'SOS', 'SZA'),
  sample(5, 'Snooze (Backing Track)', 'SOS', 'SZA'),
  sample(6, 'Snooze (Sped Up)', 'SOS', 'SZA'),
  sample(7, 'Snooze (Slowed + Reverb)', 'SOS', 'SZA'),
  sample(8, 'Snooze (8D Audio)', 'SOS', 'SZA'),
];

const requestedTerms = [];
globalThis.fetch = async (url) => {
  const href = String(url);
  if (href.startsWith(APPLE_PREFIX)) {
    const start = APPLE_PREFIX.length;
    const end = href.indexOf('&media=');
    const term = decodeURIComponent(href.slice(start, end));
    requestedTerms.push(term);
  }
  return { ok: true, json: async () => ({ results: RESULTS }) };
};

/* ------------------------------------------------ query builder assertions */
const single = buildStreams('SZA');
assert.equal(single.length, 5, 'single seed must fan out into 5 streams');
const singleTerms = single.map((s) => s.term);
assert.ok(singleTerms.includes('SZA'), 'exact query must be kept');
assert.ok(singleTerms.includes('SZA top tracks'), 'top tracks query must be present');
assert.ok(singleTerms.includes('SZA official album tracks'), 'official album query must be present');
for (const term of singleTerms) {
  assert.ok(!BANNED_APPENDED.test(term.slice('SZA'.length)), `single query appended a banned term: ${term}`);
}

const blended = buildStreams('SZA', 'Drake');
assert.equal(blended.length, 5, 'two-seed blender must fan out into 5 streams');
const blendedTerms = blended.map((s) => s.term);
assert.ok(blendedTerms.includes('SZA'));
assert.ok(blendedTerms.includes('Drake'));
assert.ok(blendedTerms.includes('SZA Drake top tracks'));
assert.ok(blendedTerms.includes('SZA Drake official album tracks'));
for (const term of blendedTerms) {
  assert.ok(!/\binstrumental\b|type[\s-]*beats?|\bbeats?\b/i.test(term), `blended query appended a banned term: ${term}`);
}

const mixtape = buildMixtapeStreams('late night drive through a neon city');
assert.equal(mixtape.length, 5, 'mixtape must fan out into 5 streams');
for (const s of mixtape) {
  assert.ok(!/\binstrumental\b|type[\s-]*beats?|\bbeats?\b/i.test(s.term), `mixtape query appended a banned term: ${s.term}`);
}
assert.ok(mixtape.some((s) => s.term.endsWith('top tracks')));
assert.ok(mixtape.some((s) => s.term.endsWith('official album tracks')));

/* ------------------------------------------------ filter field assertions */
const nonVocalChecks = [
  ['trackName', 'Track (INSTRUMENTAL)'],
  ['collectionName', 'Artist Type Beat 2025'],
  ['artistName', 'Karaoke Allstars'],
  ['collectionName', 'Backing Track Sessions'],
  ['trackName', 'Track Sped Up'],
  ['trackName', 'Track Slowed'],
  ['trackName', 'Track 8D Audio'],
];
for (const [field, value] of nonVocalChecks) {
  const track = { trackName: '', collectionName: '', artistName: '' };
  track[field] = value;
  assert.equal(blockedAsNonVocal(track, 'SZA'), true, `${field}=${value} must be blocked`);
  assert.equal(blockedAsNonVocal(track, value), false, `${field}=${value} must pass when user typed it`);
}
assert.equal(blockedAsNonVocal(RESULTS[0], 'SZA'), false, 'official vocal release must pass');
assert.equal(blockedAsNonVocal(RESULTS[2], 'SZA instrumental'), true, 'typing instrumental must not allow type beats');

/* ------------------------------------------------ integrated search checks */
requestedTerms.length = 0;
const vocalOnly = await searchVibes('SZA', '', []);
assert.equal(requestedTerms.length, 5, 'searchVibes must fire 5 parallel queries');
for (const term of requestedTerms) {
  assert.ok(!BANNED_APPENDED.test(term.slice('SZA'.length)), `searchVibes sent banned term: ${term}`);
}
assert.deepEqual(vocalOnly.tracks.map((t) => t.id), ['1'], 'only the vocal song should survive default filtering');

const slowedQuery = await searchVibes('SZA slowed', '', []);
assert.deepEqual(
  slowedQuery.tracks.map((t) => t.id).sort(),
  ['1', '7'],
  'typing slowed should allow only the slowed track in addition to vocals'
);

const instrumentalQuery = await searchVibes('SZA instrumental', '', []);
assert.deepEqual(
  instrumentalQuery.tracks.map((t) => t.id).sort(),
  ['1', '2'],
  'typing instrumental should allow instrumentals but still block type beats/karaoke'
);

const mixtapeResult = await searchMixtape('late night drive', [], 15);
assert.deepEqual(mixtapeResult.tracks.map((t) => t.id), ['1'], 'mixtape must also drop non-vocal results');

console.log('discovery-check: OK — 5 vocal-focused queries, non-vocal filtering and user-typed overrides verified');
