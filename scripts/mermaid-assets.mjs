import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { readFile, readdir, mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const source = dirname(require.resolve('mermaid'));
const { version } = JSON.parse(await readFile(join(source, '..', 'package.json'), 'utf8'));
export const mermaidModuleUrl = `/vendor/mermaid-${version}/mermaid.esm.min.mjs`;

export default function mermaidAssets() {
  return {
    name: 'uum-mermaid-assets',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        const target = join(fileURLToPath(dir), 'vendor', `mermaid-${version}`);
        await mkdir(join(target, 'chunks', 'mermaid.esm.min'), { recursive: true });
        await copyFile(join(source, 'mermaid.esm.min.mjs'), join(target, 'mermaid.esm.min.mjs'));
        const chunks = join(source, 'chunks', 'mermaid.esm.min');
        await Promise.all((await readdir(chunks)).filter((name) => name.endsWith('.mjs')).map((name) => copyFile(join(chunks, name), join(target, 'chunks', 'mermaid.esm.min', name))));
      },
      'astro:server:setup': ({ server }) => {
        server.middlewares.use(async (request, response, next) => {
          const url = (request.url || '').split('?')[0];
          const prefix = `/vendor/mermaid-${version}/`;
          if (!url.startsWith(prefix)) return next();
          const rel = url.slice(prefix.length);
          if (!/^(mermaid\.esm\.min\.mjs|chunks\/mermaid\.esm\.min\/[\w.-]+\.mjs)$/.test(rel)) return next();
          try { response.setHeader('Content-Type', 'text/javascript'); response.end(await readFile(join(source, rel))); }
          catch { next(); }
        });
      },
    },
  };
}
