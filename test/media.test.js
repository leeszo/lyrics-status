import test from 'node:test';
import assert from 'node:assert/strict';

process.env.LYRICS_STATUS_CONFIG_DIR = process.env.LYRICS_STATUS_CONFIG_DIR || `${process.pid}-media`;

const { makeTrackId } = await import('../src/media.js');

test('makeTrackId é estável e diferencia fonte', () => {
  const a = makeTrackId('spotify', 'Song Name', 'Artist');
  const b = makeTrackId('spotify', 'Song  Name', 'Artist');
  assert.equal(a, b, 'espaços repetidos não podem gerar IDs diferentes');
  assert.notEqual(a, makeTrackId('deezer', 'Song Name', 'Artist'));
});

test('makeTrackId não quebra com metadados vazios ou estranhos', () => {
  assert.equal(makeTrackId('spotify', '', ''), 'spotify');
  assert.ok(makeTrackId('spotify', '曲名', '歌手').length > 0);
  assert.equal(makeTrackId('', '', ''), 'unknown');
});