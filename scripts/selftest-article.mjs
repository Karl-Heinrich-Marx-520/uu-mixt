// ==========================================================================
// selftest-article.mjs —— 文章页脚本的回归自测（2026-10-07）
//
// 为什么需要：article.js 原先是 245 行一个 IIFE，混着分享 / 代码块 / 目录 / 拖宽
//   四个职责。2026-10-07 把它拆成 article-share / article-code / article-view 三个
//   脚本，并把重复的 execCommand 降级收归 core.js 的 window.uumCopyText。
//   "只是搬家"最容易在搬家时丢东西，所以这里用最小 DOM 桩把代码块与目录两段逻辑
//   真跑一遍：包装结构、按钮注入、折叠、目录高亮。
// 用法：node scripts/selftest-article.mjs
// ==========================================================================
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

let pass = 0;
let fail = 0;
function check(name, cond, extra = '') {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; console.log(`  FAIL ${name}${extra ? ' — ' + extra : ''}`); }
}

/** 极简元素：够 article-*.js 用的那几个 DOM API */
function el(tag, attrs = {}, children = []) {
  const node = {
    tagName: tag,
    children,
    attrs,
    dataset: attrs.dataset || {},
    style: { setProperty() {}, removeProperty() {} },
    classList: new Set((attrs.class || '').split(' ').filter(Boolean)),
    listeners: {},
    _html: attrs.innerHTML || '',
  };
  children.forEach((c) => { c.parentNode = node; });
  node.id = attrs.id || '';   /* article-view.js 会读 heading.id 反查目录项 */
  /* Set 自带 add/has/delete，这里只补 DOM 的 toggle 语义 */
  node.classList.toggle = function (c, on) {
    const want = on === undefined ? !node.classList.has(c) : on;
    if (want) node.classList.add(c); else node.classList.delete(c);
    return want;
  };
  node.classList.contains = (c) => node.classList.has(c);
  node.classList.remove = (c) => node.classList.delete(c);
  node.setAttribute = (k, v) => { node.attrs[k] = String(v); };
  node.getAttribute = (k) => (k in node.attrs ? node.attrs[k] : null);
  node.removeAttribute = (k) => { delete node.attrs[k]; };
  node.appendChild = (c) => { children.push(c); c.parentNode = node; return c; };
  node.insertBefore = (c, ref) => { children.splice(Math.max(0, children.indexOf(ref)), 0, c); c.parentNode = node; return c; };
  node.addEventListener = (t, h) => { (node.listeners[t] ||= []).push(h); };
  node.closest = function (sel) {
    let n = node;
    while (n) {
      if (sel.split(',').some((s) => match(n, s.trim()))) return n;
      n = n.parentNode;
    }
    return null;
  };
  Object.defineProperty(node, 'className', {
    get: () => [...node.classList].join(' '),
    set: (v) => {
      node.classList.clear();
      String(v).split(' ').filter(Boolean).forEach((c) => node.classList.add(c));
      node._class = String(v);
    },
  });
  Object.defineProperty(node, 'firstChild', { get: () => children[0] || null });
  Object.defineProperty(node, 'innerHTML', { get: () => node._html, set: (v) => { node._html = v; } });
  /* 一律用 classList 判定：className 赋值也要能查到 */
  const match = (c, s) => {
    if (s.startsWith('.')) return s.slice(1).split('.').every((cl) => c.classList.has(cl));
    if (s.startsWith('[')) { const [, key, value] = s.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/) || []; return key in c.attrs && (value === undefined || c.attrs[key] === value); }
    return c.tagName === s;
  };
  node.querySelectorAll = (s) => children.flatMap((c) => [...(match(c, s) ? [c] : []), ...c.querySelectorAll(s)]);
  node.querySelector = (s) => node.querySelectorAll(s)[0] || null;
  node._class = attrs.class || '';
  return node;
}

function makeDoc() {
  const code = el('code');
  code.textContent = 'int main(){}';
  const line = el('span', { class: 'line' }); line.textContent = 'int main(){}'; code.appendChild(line);
  const pre = el('pre', { 'data-language': 'c' }, [code]);
  const prose = el('div', { class: 'prose' }, [pre]);

  const h2 = el('h2', { id: 'sec-a' }); h2.textContent = 'Section A';
  const h2b = el('h2', { id: 'sec-b' }); h2b.textContent = 'Section B';
  const h4 = el('h4', { id: 'sec-deep' }); h4.textContent = 'Deep section';
  const h6 = el('h6', { id: 'sec-deepest' }); h6.textContent = 'Deepest section';
  const tocA = el('a', { href: '#sec-a' });
  const tocB = el('a', { href: '#sec-b' });
  const tocDeep = el('a', { href: '#sec-deep' });
  const tocDeepest = el('a', { href: '#sec-deepest' });
  const tocNav = el('nav', {}, [tocA, tocB, tocDeep, tocDeepest]);
  tocNav.scrollTop = 0;
  tocNav.getBoundingClientRect = () => ({ top: 100, bottom: 200 });
  [tocA, tocB, tocDeep, tocDeepest].forEach((a, i) => {
    a.getBoundingClientRect = () => ({ top: 105 + i * 30, bottom: 125 + i * 30 });
  });
  const toc = el('aside', { class: 'toc' }, [tocNav]);
  const tocCurrent = el('div', { 'data-toc-current': '' });
  const tocProgress = el('span', { 'data-toc-progress': '' });

  const byId = { 'sec-a': h2, 'sec-b': h2b, 'sec-deep': h4, 'sec-deepest': h6 };
  const doc = {
    documentElement: { dataset: {} },
    body: el('body'),
    _byId: byId,
    getElementById: (id) => byId[id] || null,
    querySelector: (s) => {
      if (s === '.prose pre') return pre;
      if (s === '.article-page .page') return null;
      if (s === '[data-toc-current]') return tocCurrent;
      if (s === '[data-toc-progress]') return tocProgress;
      if (s === '#toc-nav') return tocNav;
      return null;
    },
    querySelectorAll: (s) => {
      if (s === '.prose pre') return [pre];
      if (s === '.code-block') return prose.children.filter((c) => (c._class || '').includes('code-block'));
      if (s === '.toc a') return [tocA, tocB, tocDeep, tocDeepest];
      return [];
    },
    createElement: (t) => el(t),
    addEventListener: (t, h) => { (doc._l ||= {}), (doc._l[t] ||= []).push(h); },
  };
  return { doc, pre, prose, toc, tocNav, tocA, tocB, tocDeep, tocDeepest, tocCurrent, tocProgress, byId };
}

function makeReaderDoc() {
  const page = el('div', { class: 'article-page' });
  const up = el('button', { 'data-reader-size': 'up', dataset: { readerSize: 'up' } });
  const down = el('button', { 'data-reader-size': 'down', dataset: { readerSize: 'down' } });
  const reset = el('button', { 'data-reader-size': 'reset', dataset: { readerSize: 'reset' } });
  const label = el('span', { 'data-reader-size-label': '' });
  const top = el('button', { 'data-reader-top': '' });
  page.style.setProperty = (key, value) => { page.style[key] = value; };
  const doc = {
    querySelector: (s) => s === '.article-page' ? page : s === '[data-reader-size-label]' ? label : s === '[data-reader-top]' ? top : null,
    querySelectorAll: (s) => s === '[data-reader-size]' ? [up, down, reset] : [],
    getElementById: () => null,
    addEventListener() {},
  };
  return { doc, page, up, down, reset, label, top };
}

function run(file, env, extra = {}) {
  const win = {
    scrollY: 0,
    innerHeight: 800,
    pageYOffset: 0,
    matchMedia: () => ({ matches: false }),
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    requestAnimationFrame: (fn) => { fn(); return 1; },
    addEventListener: (t, h) => { (win._l ||= {}), (win._l[t] ||= []).push(h); },
    dispatchEvent: (event) => { (win._l?.[event.type] || []).forEach((fn) => fn()); },
    uumCopyText: () => Promise.resolve(true),
    uumToast: () => {},
    ...extra,
  };
  const sandbox = {
    document: env.doc,
    window: win,
    navigator: { clipboard: { writeText: () => Promise.resolve() } },
    localStorage: win.localStorage,
    console,
    setTimeout,
    Promise,
    Event: class { constructor(type) { this.type = type; } },
    /* 浏览器里 requestAnimationFrame / matchMedia / location 是全局的，桩也要给 */
    requestAnimationFrame: win.requestAnimationFrame,
    matchMedia: win.matchMedia,
    location: { href: 'https://uuandmixt.com/x/', origin: 'https://uuandmixt.com', pathname: '/x/', hash: '' },
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(file, 'utf8'), sandbox, { filename: file });
  return { win, sandbox };
}

console.log('文章页脚本回归自测：');

/* ---------- article-code.js ---------- */
{
  const env = makeDoc();
  const { win } = run('public/scripts/article-code.js', env);

  const blocks = env.doc.querySelectorAll('.code-block');
  check('pre 被包成 .code-block', blocks.length === 1);
  const head = blocks[0] && blocks[0].querySelector('.code-head');
  check('注入了 .code-head', !!head);
  check('head 带复制按钮', !!head.querySelector('[data-action="copy-code"]'));
  check('head 带折叠按钮', !!head.querySelector('[data-action="collapse-code"]'));

  /* 折叠：点 fold-code 后加 is-collapsed，aria-expanded 翻转 */
  const fold = head.querySelector('[data-action="collapse-code"]');
  const wrap = head.querySelector('[data-action="wrap-code"]');
  const clickHandlers = env.doc._l.click || [];
  clickHandlers.forEach((h) => h({ target: fold, preventDefault() {} }));
  check('折叠后加 is-collapsed', blocks[0].classList.has('is-collapsed'));
  check('折叠后 aria-expanded=false', fold.attrs['aria-expanded'] === 'false');
  clickHandlers.forEach((h) => h({ target: wrap, preventDefault() {} }));
  check('换行按钮为代码块切换 wrap-code', blocks[0].classList.has('wrap-code') && wrap.attrs['aria-pressed'] === 'true');
}

/* ---------- article-view.js（目录高亮） ---------- */
{
  const env = makeDoc();
  /* 两个标题分别位于文档 100 与 1200 处 */
  env.byId['sec-a'].getBoundingClientRect = () => ({ top: 100 });
  env.byId['sec-b'].getBoundingClientRect = () => ({ top: 1200 });
  env.byId['sec-deep'].getBoundingClientRect = () => ({ top: 1800 });
  env.byId['sec-deepest'].getBoundingClientRect = () => ({ top: 2400 });
  const { win } = run('public/scripts/article-view.js', env);

  check('初始高亮第一节', env.tocA.classList.has('active'));

  /* 滚到第二节之后（判定线 = scrollY + 25% 视口高） */
  win.scrollY = 1200;
  win.pageYOffset = 1200;
  (win._l.scroll || []).forEach((h) => h());
  check('滚动后高亮切到第二节', env.tocB.classList.has('active') && !env.tocA.classList.has('active'));

  win.scrollY = 1800;
  win.pageYOffset = 1800;
  (win._l.scroll || []).forEach((h) => h());
  check('滚动后高亮四级标题', env.tocDeep.classList.has('active'));
  win.scrollY = 2400;
  win.pageYOffset = 2400;
  (win._l.scroll || []).forEach((h) => h());
  check('滚动后高亮六级标题', env.tocDeepest.classList.has('active'));
  check('目录显示当前标题和阅读进度', env.tocCurrent.textContent === 'Deepest section' && env.tocProgress.style.transform === 'scaleX(1)');
  check('深层目录项自动滚入可视区域', env.tocNav.scrollTop > 0);

  /* 回到顶部应回到第一节 */
  win.scrollY = 0;
  win.pageYOffset = 0;
  (win._l.scroll || []).forEach((h) => h());
  check('回到顶部再高亮第一节', env.tocA.classList.has('active'));
}

/* ---------- article-view.js（阅读控制） ---------- */
{
  const env = makeReaderDoc();
  const win = {
    matchMedia: () => ({ matches: false }),
    scrollTo: (opts) => { win.scrollTarget = opts.top; },
    addEventListener() {},
    innerWidth: 390,
  };
  const sandbox = { document: env.doc, window: win, localStorage: { getItem: () => null, setItem() {} }, setTimeout, requestAnimationFrame() {} };
  vm.createContext(sandbox);
  vm.runInContext(readFileSync('public/scripts/article-view.js', 'utf8'), sandbox);
  (env.up.listeners.click || []).forEach((fn) => fn());
  check('字号增大并显示 110%', String(env.page.style['--reader-scale']) === '1.1' && env.label.textContent === '110%');
  (env.reset.listeners.click || []).forEach((fn) => fn());
  check('字号恢复 100%', String(env.page.style['--reader-scale']) === '1' && env.label.textContent === '100%');
  (env.top.listeners.click || []).forEach((fn) => fn());
  check('文章顶部按钮滚回页面开头', win.scrollTarget === 0);
}

console.log(`\n${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
