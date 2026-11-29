import assert from 'node:assert/strict';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import config from '../astro.config.mjs';

const processor = await createMarkdownProcessor(config.markdown);
const markdown = `> [!TIP]\n> Useful note\n\n## Section\n\n### Subsection\n\n#### Detail\n\n##### More detail\n\n###### Deep detail\n\nInline $x^2$ and display math:\n\n$$\n\\int_0^1 x^2 dx\n$$`;
const { code, metadata } = await processor.render(markdown);

assert.match(code, /markdown-alert-tip/);
assert.match(code, /class="katex"/);
assert.match(code, /katex-display/);
assert.deepEqual(metadata.headings.filter((h) => h.depth >= 2).map((h) => h.depth), [2, 3, 4, 5, 6]);
const diagram = await processor.render('```mermaid\nflowchart LR\n A[客户端] --> B[服务器]\n```');
assert.match(diagram.code, /class="diagram-figure"/);
assert.match(diagram.code, /data-action="diagram-copy"/);
assert.match(diagram.code, /A\[客户端\] --&#x3E; B\[服务器\]|A\[客户端\] --> B\[服务器\]/);
assert.doesNotMatch(diagram.code, /astro-code/);
console.log('Markdown extensions: alerts, math, headings and Mermaid passed');
