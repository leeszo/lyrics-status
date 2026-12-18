/**
 * Build script: ESM -> CJS bundle (esbuild) -> standalone .exe (pkg)
 *
 * Output: dist/lyrics-status.exe
 * Users only need to double-click the .exe — no Node.js required.
 */

import { build } from 'esbuild';
import { execSync } from 'child_process';
import { mkdirSync } from 'fs';

mkdirSync('dist', { recursive: true });

console.log('[1/2] Empacotando com esbuild...');
await build({
  entryPoints: ['src/index.js'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: 'dist/bundle.cjs',
  // Keep dynamic requires working (express, etc.)
  // No minify — keeps stack traces readable
  external: [],
});
console.log('      dist/bundle.cjs gerado');

console.log('[2/2] Gerando executavel com pkg...');
execSync(
  'npx pkg dist/bundle.cjs --targets node18-win-x64 --output dist/lyrics-status.exe',
  { stdio: 'inherit' }
);
console.log('      dist/lyrics-status.exe gerado');
console.log('\nBuild concluido. Execute: dist\\lyrics-status.exe');
