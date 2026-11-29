/* ==========================================================================
   UU&Mixt · reading.js（文章页阅读辅助，2026-10-06）
   职责：阅读进度条、标题锚点链接；图片查看器由 article-images.js 负责。
   约束：
   · 零依赖、原生 ES5 语法，接管失败也不影响阅读（全部包 try / 判空）
   · 浮动层（进度条）挂 documentElement 而不是 body —— AGENTS 踩坑 16：
     body 上的 transform/filter 会让它成为 fixed 的包含块，浮动组件会被钉到页底
   · 滚动监听走 requestAnimationFrame 节流 + passive
   ========================================================================== */

(function () {
  "use strict";
  var doc = document;
  var root = doc.documentElement;

  function toast(msg) {
    if (window.uumToast) window.uumToast(msg);
  }

  /* ---------- 1. 阅读进度条（按正文区域，而不是整页含页脚） ---------- */
  (function () {
    var art = doc.querySelector(".prose");
    if (!art) return;
    var wrap = doc.createElement("div");
    wrap.className = "read-progress";
    wrap.setAttribute("aria-hidden", "true");
    var bar = doc.createElement("i");
    wrap.appendChild(bar);
    root.appendChild(wrap);

    var ticking = false;
    function update() {
      ticking = false;
      var rect = art.getBoundingClientRect();
      var start = window.pageYOffset + rect.top;
      var total = art.offsetHeight;
      if (total <= 0) { bar.style.width = "0%"; return; }
      var passed = window.pageYOffset + window.innerHeight - start;
      var pct = (passed / total) * 100;
      bar.style.width = Math.max(0, Math.min(100, pct)).toFixed(2) + "%";
    }
    function onScroll() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    update();
  })();

  /* ---------- 3. 标题锚点：hover 出现 #，点击复制该节链接 ---------- */
  (function () {
    var heads = [].slice.call(doc.querySelectorAll(".prose h2[id], .prose h3[id], .prose h4[id], .prose h5[id], .prose h6[id]"));
    if (!heads.length) return;
    heads.forEach(function (h) {
      var a = doc.createElement("a");
      a.className = "anchor";
      a.href = "#" + h.id;
      a.textContent = "#";
      a.title = "复制本节链接";
      a.setAttribute("aria-label", "复制本节链接");
      a.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey) return;      /* 保留新标签页打开 */
        e.preventDefault();
        var url = location.origin + location.pathname + "#" + h.id;
        try {
          history.replaceState(null, "", "#" + h.id);
        } catch (err) {}
        if (window.uumCopyText) {
          window.uumCopyText(url).then(function (ok) {
            if (window.uumCopyFeedback) window.uumCopyFeedback(a, ok);
            toast(ok ? "本节链接已复制" : "复制失败，地址栏已是本节链接");
          });
        } else toast("地址栏已定位到本节");
      });
      h.appendChild(a);
    });
  })();
})();
