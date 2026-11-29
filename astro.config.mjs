import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import rehypeLazyImg from './scripts/rehype-lazy-img.mjs';
import rehypeWrapTable from './scripts/rehype-table-wrap.mjs';
import remarkAlert from 'remark-github-blockquote-alert';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeMermaidSource from './scripts/rehype-mermaid-source.mjs';
import mermaidAssets from './scripts/mermaid-assets.mjs';

// UU&Mixt · Astro 配置
// 说明：纯静态输出；无框架集成、无 SSR。
// markdown：Shiki 用 css-variables 主题 → 代码块配色由 article.css 的 CSS 变量接管
//           （与 demo 的双面主题色代码高亮一致）。
//           代码块工具条由 /scripts/article-code.js 注入，保留 Shiki 的逐行高亮节点。
export default defineConfig({
  site: 'https://uuandmixt.com',
  trailingSlash: 'always',
  /* sitemap：只收录公开内容页。写作台（/admin/*）是管理入口，不进 sitemap 也不该被收录 */
  integrations: [
    mermaidAssets(),
    sitemap({
      filter: (page) => !page.includes('/admin/') && !page.endsWith('/404/'),
    }),
  ],
  build: {
    format: 'directory',
  },
  markdown: {
    remarkPlugins: [remarkAlert, remarkMath],
    /* 正文图片补 loading="lazy" + decoding="async"（零依赖，见 scripts/rehype-lazy-img.mjs）。
       只影响 Markdown 里的 ![]()，不碰页面手写的头像 <img>。 */
    rehypePlugins: [rehypeKatex, rehypeMermaidSource, rehypeLazyImg, rehypeWrapTable],
    shikiConfig: {
      theme: 'css-variables',
      // 保留 Shiki 的逐行 .line，供运行时行号、范围选择与行链接使用。
      wrap: true,
      // 语言别名：文章里的描述性栅栏标签 → Shiki 真实语言。
      // Shiki 按标签全名精确匹配（kgadget_ioctl ≠ kgadget），匹配失败会
      // 静默回落 plaintext 整块失去着色——按实际出现过的标签逐一登记。
      langAlias: {
        redis: 'sh',
        gdb: 'text',
        exp: 'python',
        read: 'python',
        init: 'sh',
        kgadget_ioctl: 'c',
        kgadget_write: 'c',
        kgadget_read: 'c',
        kgadget_open: 'c',
        pt_rgs: 'c',
        pt_regs: 'c',
        struct: 'c',
        run_vm: 'c',
        read_u64_le: 'c',
        vm_push: 'c',
        vm_pop: 'c',
        qmemcpy: 'asm',
        regs: 'asm',
        return: 'text',
      },
    },
  },
});
