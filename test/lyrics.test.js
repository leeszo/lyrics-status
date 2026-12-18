import test from 'node:test';
import assert from 'node:assert/strict';

const { parseLRC } = await import('../src/lyrics.js');

test('parseLRC converte timestamps em ms e ordena', () => {
  const lrc = [
    '[00:10.50] segunda linha',
    '[ar: alguém]',
    '[00:02.00] primeira linha',
    '[00:01.500] linha zero',
    '',
  ].join('\n');

  assert.deepEqual(parseLRC(lrc), [
    { timeMs: 1500, text: 'linha zero' },
    { timeMs: 2000, text: 'primeira linha' },
    { timeMs: 10500, text: 'segunda linha' },
  ]);
});

test('parseLRC devolve lista vazia para LRC inútil', () => {
  assert.deepEqual(parseLRC('sem timestamp nenhum'), []);
  assert.deepEqual(parseLRC(''), []);
});

test('parseLRC preserva acentos e símbolos', () => {
  const [line] = parseLRC('[00:03.00] coração — ação ♪');
  assert.equal(line.text, 'coração — ação ♪');
});