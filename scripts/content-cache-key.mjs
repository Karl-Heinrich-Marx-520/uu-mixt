import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

const roots = ['src/content', 'src/config', 'src/lib'];
const files = [
  'src/content.config.ts',
  'astro.config.mjs',
  'package.json',
  'package-lock.json',
  'scripts/content-cache-key.mjs',
  'scripts/rehype-lazy-img.mjs',
  'scripts/rehype-table-wrap.mjs',
  'scripts/rehype-mermaid-source.mjs',
  'scripts/mermaid-assets.mjs',
];

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  }));
  return nested.flat();
}

const allFiles = [...files, ...(await Promise.all(roots.map(walk))).flat()].sort((a, b) => a.localeCompare(b));
const hash = createHash('sha256');
for (const file of allFiles) {
  hash.update(relative(process.cwd(), file).split(sep).join('/'));
  hash.update('\0');
  hash.update(await readFile(file));
  hash.update('\0');
}
console.log(hash.digest('hex'));
