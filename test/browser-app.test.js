import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.LYRICS_STATUS_CONFIG_DIR = mkdtempSync(join(tmpdir(), 'lyrics-status-appwin-'));

const { parseExecutableFromCommand, isChromiumExecutable, buildAppWindowArgs } = await import(
  '../src/browser-app.js'
);

test('parseExecutableFromCommand extrai o caminho do navegador', () => {
  assert.equal(
    parseExecutableFromCommand(
      '"C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe" --single-argument %1'
    ),
    'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe'
  );
  assert.equal(
    parseExecutableFromCommand('"C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe" --single-argument %1'),
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  );
  assert.equal(
    parseExecutableFromCommand('C:\\Program Files\\Mozilla Firefox\\firefox.exe -osint -url "%1"'),
    'C:\\Program Files\\Mozilla Firefox\\firefox.exe'
  );
  assert.equal(parseExecutableFromCommand(''), '');
});

test('isChromiumExecutable reconhece navegadores com modo app', () => {
  assert.equal(isChromiumExecutable('C:\\Apps\\chrome.exe'), true);
  assert.equal(isChromiumExecutable('C:\\Apps\\msedge.exe'), true);
  assert.equal(isChromiumExecutable('C:\\Apps\\brave.exe'), true);
  assert.equal(isChromiumExecutable('C:\\Apps\\vivaldi.exe'), true);
  assert.equal(isChromiumExecutable('C:\\Apps\\opera.exe'), true);
  assert.equal(isChromiumExecutable('C:\\Apps\\firefox.exe'), false);
});

test('buildAppWindowArgs monta a janela em modo app com perfil proprio', () => {
  const args = buildAppWindowArgs('http://localhost', 'C:\\Temp\\perfil');
  assert.ok(args.includes('--app=http://localhost'));
  assert.ok(args.includes('--user-data-dir=C:\\Temp\\perfil'));
  assert.ok(args.includes('--no-first-run'));
  assert.ok(args.includes('--no-default-browser-check'));
});
