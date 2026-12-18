import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.LYRICS_STATUS_CONFIG_DIR = mkdtempSync(join(tmpdir(), 'lyrics-status-logs-'));

const { addLog, getLogs, clearLogs, subscribeLogs } = await import('../src/logs.js');

test('addLog guarda a linha e notifica quem está escutando', () => {
  clearLogs();
  const received = [];
  const unsubscribe = subscribeLogs((entry) => received.push(entry));

  addLog('[Lyric] primeira linha', 'lyric');
  addLog('[Main] troca de faixa', 'main');

  const logs = getLogs();
  assert.equal(logs.length, 2);
  assert.equal(logs[0].text, '[Lyric] primeira linha');
  assert.equal(logs[0].level, 'lyric');
  assert.equal(typeof logs[0].time, 'number');
  assert.deepEqual(received.map((e) => e.text), ['[Lyric] primeira linha', '[Main] troca de faixa']);

  unsubscribe();
  addLog('[Lyric] depois de sair', 'lyric');
  assert.equal(received.length, 2);
});

test('clearLogs limpa o buffer compartilhado', () => {
  clearLogs();
  addLog('uma linha');
  assert.equal(getLogs().length, 1);
  clearLogs();
  assert.equal(getLogs().length, 0);
});

test('o buffer mantém só as 400 linhas mais recentes', () => {
  clearLogs();
  for (let i = 0; i < 450; i++) addLog(`linha ${i}`, 'info');
  const logs = getLogs();
  assert.equal(logs.length, 400);
  assert.equal(logs[0].text, 'linha 50');
  assert.equal(logs[logs.length - 1].text, 'linha 449');
});