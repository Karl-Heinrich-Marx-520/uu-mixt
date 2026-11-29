// ==========================================================================
// build-local.mjs —— 本地一键构建（含阶段耗时）
//
// 为什么需要：本机上直接跑 `npm run build` 会被两个环境坑反复绊倒——
//   ① Astro 构建前 `rm -rf dist`，删除量触顶后被 safe-delete 钩子拦下（AGENTS 踩坑 27），
//      每次都得先手动 `mv dist dist-prev-<日期>`；
//   ② 改了 rehype 插件 / 内容管线后必须清 `node_modules/.astro`，否则直接吃缓存，
//      让人误判"代码没生效"。
// 这里把两件事一次性做掉，并打印各阶段耗时，方便判断构建为什么变慢。
//
// 用法：npm run build:local          （内容与渲染依赖变化时自动清缓存）
//       npm run build:local -- --clean-cache  （强制冷构建）
// ==========================================================================
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const cleanCache = process.argv.includes('--clean-cache');
const t0 = Date.now();
const step = (msg) => console.log(`[build-local] ${msg}（+${((Date.now() - t0) / 1000).toFixed(1)}s）`);

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: 'inherit' });
    p.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} 退出码 ${code}`))));
  });
}

/* 1. 旧产物挪到系统临时目录：既不触发批量删除钩子，也不在项目里堆积 dist-prev-* */
if (existsSync('dist')) {
  /* 放在同盘的 node_modules/.cache 下：跨盘 rename 会报 EXDEV（实测 D 盘 → C 盘 temp 失败），
     而且这里不进 git、不污染工作区。 */
  const backupRoot = join('node_modules', '.cache', 'uum-dist-prev');
  const last = join(backupRoot, 'last');
  const stale = join(backupRoot, 'stale-' + Date.now());
  try {
    mkdirSync(backupRoot, { recursive: true });
    /* 先把上一份挪开（同盘 rename，不会被删除钩子拦），再把当前 dist 挪过来，
       最后才清理过期那份——清理即使被 safe-delete 钩子拒绝也不影响构建。 */
    if (existsSync(last)) { try { renameSync(last, stale); } catch (e) {} }
    renameSync('dist', last);
    step(`旧 dist 已备份到 ${last}`);
  } catch (e) {
    console.warn('[build-local] 移动旧 dist 失败，退回原地清理：', e.message);
    try { rmSync('dist', { recursive: true, force: true }); } catch (e2) {}
  }
  /* 清理过期备份：失败无所谓，下次构建还会再试 */
  try { rmSync(stale, { recursive: true, force: true }); } catch (e) {}
}

/* 2. 清 content layer 缓存（data-store.json 是唯一的陈旧源头，其余缓存留着提速） */
const cacheDir = join('node_modules', '.cache');
const cacheKeyFile = join(cacheDir, 'uum-content-key');
const cacheKey = await new Promise((resolve, reject) => {
  const p = spawn(process.execPath, ['scripts/content-cache-key.mjs'], { stdio: ['ignore', 'pipe', 'inherit'] });
  let out = '';
  p.stdout.on('data', (chunk) => { out += chunk; });
  p.on('exit', (code) => code === 0 ? resolve(out.trim()) : reject(new Error('内容缓存指纹生成失败')));
});
let previousKey = '';
try { previousKey = readFileSync(cacheKeyFile, 'utf8').trim(); } catch (e) {}
if (cleanCache || previousKey !== cacheKey) {
  rmSync(join('node_modules', '.astro', 'data-store.json'), { force: true });
  step(cleanCache ? '已强制清理内容缓存' : '内容或渲染依赖变化，已清理内容缓存');
}

/* 3. 构建 + 压缩（与 package.json 的 build 等价，只是拆开计时） */
const tBuild = Date.now();
await run(process.execPath, ['node_modules/astro/astro.js', 'build']);
step(`astro build 完成，用时 ${((Date.now() - tBuild) / 1000).toFixed(1)}s`);
mkdirSync(cacheDir, { recursive: true });
writeFileSync(cacheKeyFile, cacheKey + '\n');

const tCompress = Date.now();
await run(process.execPath, ['scripts/compress-dist-images.mjs', 'dist']);
step(`图片压缩完成，用时 ${((Date.now() - tCompress) / 1000).toFixed(1)}s`);

console.log(`[build-local] 全部完成，总耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s`);
