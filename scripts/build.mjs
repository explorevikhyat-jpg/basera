import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

await mkdir('dist', { recursive: true });
await build({
  entryPoints: ['src/main.jsx'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2018',
  loader: { '.js': 'jsx' },
  jsx: 'automatic',
  outfile: 'dist/bundle.js',
});

const apiBase = (process.env.BASERA_API_URL || '').trim().replace(/\/$/, '');
const configScript = `<script>window.BASERA_API_URL = window.BASERA_API_URL || ${JSON.stringify(apiBase)};</script>`;
const html = await readFile('index.html', 'utf8');
if (!html.includes('<!-- BASERA_API_CONFIG -->')) throw new Error('The API configuration placeholder is missing from index.html.');
await writeFile('dist/index.html', html.replace('<!-- BASERA_API_CONFIG -->', configScript));
