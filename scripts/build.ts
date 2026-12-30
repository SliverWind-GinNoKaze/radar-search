import { mkdir, copyFile, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

await mkdir('dist', { recursive: true });
const notice = await readFile('THIRD_PARTY_NOTICES.md', 'utf8');
const banner = `/*! ${notice} */`;

// Keep bundle output independent of the Bun version running the build.
// 由锁定版本的打包器输出，避免运行脚本的 Bun 版本影响产物。
await build({
  entryPoints: ['src/main.ts'],
  outfile: 'dist/main.js',
  bundle: true,
  platform: 'browser',
  target: 'es2022',
  format: 'cjs',
  external: ['obsidian'],
  banner: { js: banner },
});
await copyFile('manifest.json', 'dist/manifest.json');
const svg = await readFile('assets/search-radar.svg', 'utf8');
const css = await readFile('styles.css', 'utf8');
await writeFile('dist/styles.css', banner + '\n' + css.replaceAll('__PRIMECORE_SEARCH_SVG__', `data:image/svg+xml,${encodeURIComponent(svg)}`));
console.log('Built dist/main.js, dist/manifest.json and dist/styles.css');
