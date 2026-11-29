/* 跨文档转场：仅同一作者首页的文章卡片 ↔ 正文；翻面继续由 flip.js 负责。 */
(function () {
  var doc = document;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function skip(transition) {
    transition.ready.catch(function () {});
    transition.skipTransition();
  }
  function clearNames() {
    doc.documentElement.classList.remove('article-transition');
    doc.querySelectorAll('[data-transition-active]').forEach(function (el) {
      el.style.viewTransitionName = '';
      el.removeAttribute('data-transition-active');
    });
  }
  function prepare(transition, from, to) {
    if (!transition) return;
    transition.ready.catch(function () {});
    clearNames();
    var source = new URL(from), target = new URL(to);
    var post = /^\/(uu|mixt)\/posts\/[^/]+\/$/;
    var article = post.test(target.pathname) ? target : post.test(source.pathname) ? source : null;
    var home = article === target ? source : target;
    if (reduced || source.origin !== target.origin || !article || home.pathname !== '/' + article.pathname.split('/')[1] + '/') {
      skip(transition); return;
    }
    var surface, heading;
    if (location.pathname === article.pathname) {
      surface = doc.querySelector('.article-layout > article');
      heading = doc.querySelector('.article-header h1');
    } else {
      surface = Array.from(doc.querySelectorAll('a.post-card')).find(function (a) { return a.pathname === article.pathname; });
      heading = surface && surface.querySelector('h2');
    }
    if (!surface || !heading || surface.hidden) { skip(transition); return; }
    doc.documentElement.classList.add('article-transition');
    [surface, heading].forEach(function (el, i) {
      el.style.viewTransitionName = i ? 'article-heading' : 'article-surface';
      el.setAttribute('data-transition-active', '');
    });
    transition.finished.finally(clearNames).catch(function () {});
  }
  window.addEventListener('pageswap', function (event) {
    if (event.activation) prepare(event.viewTransition, location.href, event.activation.entry.url);
    else if (event.viewTransition) skip(event.viewTransition);
  });
  window.addEventListener('pagereveal', function (event) {
    var from = window.navigation && window.navigation.activation && window.navigation.activation.from;
    if (from) prepare(event.viewTransition, from.url, location.href);
    else if (event.viewTransition) skip(event.viewTransition);
  });
  window.addEventListener('pageshow', function (event) { if (event.persisted) clearNames(); });
})();
