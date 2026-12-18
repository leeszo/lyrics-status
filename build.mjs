/**
 * Build script: ESM -> CJS bundle (esbuild) -> standalone .exe (pkg)
 * -> icon + version metadata (resedit)
 *
 * Output: dist/lyrics-status.exe
 * Users only need to double-click the .exe — no Node.js required.
 */

import { build } from 'esbuild';
import { execSync } from 'child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import * as ResEdit from 'resedit';

mkdirSync('dist', { recursive: true });

console.log('[1/3] Empacotando com esbuild...');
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

console.log('[2/3] Gerando executavel com pkg...');
execSync(
  'npx pkg dist/bundle.cjs --targets node18-win-x64 --output dist/lyrics-status.exe',
  { stdio: 'inherit' }
);
console.log('      dist/lyrics-status.exe gerado');

console.log('[3/3] Aplicando icone e metadados...');
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const version = String(pkg.version || '1.0.0');
const [major = 1, minor = 0, patch = 0] = version.split('.').map((n) => parseInt(n, 10) || 0);
const exePath = 'dist/lyrics-status.exe';

const exe = ResEdit.NtExecutable.from(readFileSync(exePath), { ignoreCert: true });
const res = ResEdit.NtExecutableResource.from(exe);

const iconFile = ResEdit.Data.IconFile.from(readFileSync('assets/icon.ico'));
const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
const groupId = groups.length ? groups[0].id : 101;
const groupLang = groups.length ? groups[0].lang : 1033;
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
  res.entries,
  groupId,
  groupLang,
  iconFile.icons.map((item) => item.data)
);

let vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
if (!vi) {
  vi = ResEdit.Resource.VersionInfo.create({
    lang: 1033,
    fixedInfo: {},
    strings: [{ lang: 1033, codepage: 1200, values: {} }],
  });
}
vi.setFileVersion(major, minor, patch, 0, 1033);
vi.setProductVersion(major, minor, patch, 0, 1033);
vi.setStringValues(
  { lang: 1033, codepage: 1200 },
  {
    FileDescription: 'Lyrics Status',
    ProductName: 'Lyrics Status',
    CompanyName: 'Lyrics Status contributors',
    OriginalFilename: 'lyrics-status.exe',
    InternalName: 'lyrics-status',
    LegalCopyright: 'MIT License',
    FileVersion: version,
    ProductVersion: version,
  },
  true
);
vi.outputToResourceEntries(res.entries);

res.outputResource(exe);
writeFileSync(exePath, Buffer.from(exe.generate()));
console.log('      icone e metadados aplicados');

console.log('\nBuild concluido. Execute: dist\\lyrics-status.exe');
