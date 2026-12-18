import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'lyrics-status-config-'));
process.env.LYRICS_STATUS_CONFIG_DIR = dir;

const { getToken, saveToken, getConfig, updateConfig } = await import('../src/config.js');

test('config recarrega quando outro processo altera o arquivo', () => {
  const file = join(dir, 'config.json');
  writeFileSync(file, JSON.stringify({ userToken: 'token-a', sources: [] }), 'utf8');
  assert.equal(getToken(), 'token-a');

  writeFileSync(file, JSON.stringify({ userToken: 'token-novo-maior', sources: [] }), 'utf8');
  assert.equal(getToken(), 'token-novo-maior');
});

test('saveToken e updateConfig gravam no disco e atualizam o cache', () => {
  saveToken('token-salvo');
  assert.equal(getToken(), 'token-salvo');
  assert.equal(JSON.parse(readFileSync(join(dir, 'config.json'), 'utf8')).userToken, 'token-salvo');

  updateConfig({ preferences: { theme: 'toji-fushiguro' } });
  assert.equal(getConfig().preferences.theme, 'toji-fushiguro');
});
