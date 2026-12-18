import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.LYRICS_STATUS_CONFIG_DIR = mkdtempSync(join(tmpdir(), 'lyrics-status-browser-'));

const { browserSourceFromProgId } = await import('../src/sources.js');

test('browserSourceFromProgId reconhece navegadores conhecidos', () => {
  assert.deepEqual(
    { ...browserSourceFromProgId('ChromeHTML'), warning: undefined },
    {
      id: 'browser-chrome',
      label: 'Chrome (todas as abas)',
      match: ['chrome.exe'],
      presetId: 'browser-chrome',
      warning: undefined,
    }
  );

  const edge = browserSourceFromProgId('MSEdgeHTM');
  assert.equal(edge.id, 'browser-edge');
  assert.equal(edge.label, 'Edge (todas as abas)');
  assert.deepEqual(edge.match, ['msedge.exe']);

  const firefox = browserSourceFromProgId('FirefoxURL-308046B0AF4A39CB');
  assert.equal(firefox.id, 'browser-firefox');
  assert.equal(firefox.label, 'Firefox (todas as abas)');
  assert.deepEqual(firefox.match, ['firefox.exe']);
});

test('browserSourceFromProgId gera fonte genérica para outros navegadores', () => {
  const vivaldi = browserSourceFromProgId('VivaldiHTM');
  assert.equal(vivaldi.id, 'browser-vivaldi');
  assert.equal(vivaldi.label, 'Vivaldi (todas as abas)');
  assert.deepEqual(vivaldi.match, ['vivaldi.exe', 'vivaldi']);
  assert.equal(vivaldi.presetId, null);

  assert.equal(browserSourceFromProgId(''), null);
  assert.equal(browserSourceFromProgId('HTML'), null);
});
