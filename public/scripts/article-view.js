/* ==========================================================================
   UU&Mixt · article-view.js（文章页视图：目录跟随高亮 + 正文方框拖宽）
   从原 article.js 拆出：这两个都是"阅读视图"层面的事，与分享/代码块无关。
   ========================================================================== */

(function () {
  "use strict";
  var doc = document;

  /* 阅读字号保存到本机浏览器，不改文章源文件。 */
  (function () {
    var page = doc.querySelector(".article-page");
    var controls = [].slice.call(doc.querySelectorAll("[data-reader-size]"));
    if (!page || !controls.length) return;
    var key = "uum-reader-scale";
    var scale = 1;
    try { scale = Math.max(0.9, Math.min(1.3, Number(localStorage.getItem(key)) || 1)); } catch (e) {}
    function render() {
      page.style.setProperty("--reader-scale", String(scale));
      var label = doc.querySelector("[data-reader-size-label]");
      if (label) label.textContent = Math.round(scale * 100) + "%";
    }
    controls.forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (btn.dataset.readerSize === "up") scale = Math.min(1.3, +(scale + 0.1).toFixed(1));
        else if (btn.dataset.readerSize === "down") scale = Math.max(0.9, +(scale - 0.1).toFixed(1));
        else scale = 1;
        try { localStorage.setItem(key, String(scale)); } catch (e) {}
        render();
      });
    });
    var topButton = doc.querySelector("[data-reader-top]");
    if (topButton) topButton.addEventListener("click", function () {
      var behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
      window.scrollTo({ top: 0, behavior: behavior });
    });
    render();
  })();

  /* 专注模式隐藏站点外壳和目录，保留正文阅读设置；F / Esc 可快速退出。 */
  (function () {
    var button = doc.querySelector("[data-focus-mode]");
    var root = doc.documentElement;
    if (!button) return;
    var shortcuts = doc.querySelector("[data-focus-shortcuts]");
    var exit = null;
    function setFocus(enabled) {
      root.classList.toggle("focus-mode", enabled);
      button.setAttribute("aria-pressed", String(enabled));
      button.setAttribute("aria-label", enabled ? "退出专注阅读模式" : "进入专注阅读模式");
      button.textContent = enabled ? "退出专注" : "专注";
      if (shortcuts) shortcuts.hidden = !enabled;
      if (enabled && !exit) {
        exit = doc.createElement("button");
        exit.className = "focus-exit";
        exit.type = "button";
        exit.textContent = "退出专注阅读";
        exit.setAttribute("aria-label", "退出专注阅读模式");
        exit.addEventListener("click", function () { setFocus(false); button.focus(); });
        doc.body.appendChild(exit);
      } else if (!enabled && exit) {
        exit.remove();
        exit = null;
      }
      window.dispatchEvent(new Event("uum:layoutchange"));
    }
    button.addEventListener("click", function () { setFocus(button.getAttribute("aria-pressed") !== "true"); });
    doc.addEventListener("keydown", function (event) {
      var target = event.target;
      var typing = target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable);
      if (typing || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key.toLowerCase() === "f") { event.preventDefault(); setFocus(root.classList.contains("focus-mode") ? false : true); }
      else if (event.key === "Escape" && root.classList.contains("focus-mode")) setFocus(false);
    });
  })();

  /* ---------- 目录：点击即时高亮 + 滚动位置追踪 ---------- */
  var tocLinks = [].slice.call(doc.querySelectorAll(".toc a"));
  if (tocLinks.length) {
    var tocHeads = tocLinks
      .map(function (a) { return doc.getElementById((a.getAttribute("href") || "").slice(1)); })
      .filter(Boolean);

    function setActive(id) {
      var activeIndex = -1;
      tocLinks.forEach(function (a) {
        var active = a.getAttribute("href") === "#" + id;
        a.classList.toggle("active", active);
        if (active) {
          activeIndex = tocLinks.indexOf(a);
          a.setAttribute("aria-current", "location");
        } else {
          a.removeAttribute("aria-current");
        }
      });
      var heading = doc.getElementById(id);
      var current = doc.querySelector("[data-toc-current]");
      var progress = doc.querySelector("[data-toc-progress]");
      if (current && heading) current.textContent = heading.textContent.replace(/\s*#\s*$/, "").trim();
      if (progress) progress.style.transform = "scaleX(" + (activeIndex < 0 ? 0 : (activeIndex + 1) / tocLinks.length) + ")";
      var nav = doc.querySelector("#toc-nav");
      var activeLink = activeIndex >= 0 ? tocLinks[activeIndex] : null;
      if (nav && !nav.hidden && activeLink && activeLink.getBoundingClientRect) {
        var navRect = nav.getBoundingClientRect();
        var linkRect = activeLink.getBoundingClientRect();
        if (linkRect.top < navRect.top) nav.scrollTop -= navRect.top - linkRect.top;
        else if (linkRect.bottom > navRect.bottom) nav.scrollTop += linkRect.bottom - navRect.bottom;
      }
    }

    tocLinks.forEach(function (a) {
      a.addEventListener("click", function () {
        setActive(a.getAttribute("href").slice(1));
      });
    });

    /* 标题距文档顶部的距离缓存起来：此前每帧对每个标题 getBoundingClientRect()，
       69 条目录就是每帧 69 次强制读布局。判定语义完全不变（仍是"越过 25% 线"），
       只是把布局读取从"每帧"降到"布局真的变化时"。 */
    var tops = [];
    function measure() {
      tops = tocHeads.map(function (h) { return h.getBoundingClientRect().top + window.scrollY; });
    }
    var tocTicking = false;
    function tocTrack() {
      tocTicking = false;
      var line = window.scrollY + window.innerHeight * 0.25;
      var current = tocHeads.length ? 0 : -1;
      for (var i = 0; i < tops.length; i++) {
        if (tops[i] <= line) current = i;
      }
      if (current >= 0) setActive(tocHeads[current].id);
    }
    window.addEventListener("scroll", function () {
      if (!tocTicking) {
        tocTicking = true;
        requestAnimationFrame(tocTrack);
      }
    }, { passive: true });
    /* 布局变化的三个时机都要重算：视口变化、图片/字体加载完（懒加载图片撑开正文）、
       代码块折叠展开——否则缓存会带着旧位置算错当前节。 */
    window.addEventListener("resize", function () { measure(); tocTrack(); }, { passive: true });
    window.addEventListener("load", function () { measure(); tocTrack(); });
    window.addEventListener("uum:layoutchange", function () { measure(); tocTrack(); });
    if (window.ResizeObserver) {
      var prose = doc.querySelector(".prose");
      if (prose) new ResizeObserver(function () { measure(); tocTrack(); }).observe(prose);
    }
    measure();
    tocTrack();
  }

  /* ---------- 正文方框：拖边界调宽（双击恢复默认） ---------- */
  var articlePage = doc.querySelector(".article-page .page");
  var frame = articlePage && articlePage.querySelector(".article-layout > article");
  if (articlePage && frame) {
    try {
      var savedW = parseInt(localStorage.getItem("uum-article-w"), 10);
      if (savedW >= 680) articlePage.style.setProperty("--article-w", savedW + "px");
    } catch (e) {}

    var clampW = function (w) {
      var maxW = Math.min(1400, window.innerWidth - 64);
      return Math.max(680, Math.min(w, maxW));
    };

    ["left", "right"].forEach(function (side) {
      var edge = doc.createElement("div");
      edge.className = "frame-edge frame-edge--" + side;
      edge.setAttribute("role", "separator");
      edge.setAttribute("aria-label", "拖动调整阅读宽度");
      edge.title = "拖动调整阅读宽度 · 双击恢复默认";
      frame.appendChild(edge);

      var startX = 0, startW = 0, dragging = false;
      edge.addEventListener("pointerdown", function (e) {
        dragging = true;
        startX = e.clientX;
        startW = articlePage.getBoundingClientRect().width;
        edge.classList.add("is-dragging");
        doc.body.classList.add("is-resizing");
        try { edge.setPointerCapture(e.pointerId); } catch (err) {}
        e.preventDefault();
      });
      edge.addEventListener("pointermove", function (e) {
        if (!dragging) return;
        var delta = (e.clientX - startX) * 2 * (side === "right" ? 1 : -1);
        var w = clampW(Math.round(startW + delta));
        articlePage.style.setProperty("--article-w", w + "px");
        try { localStorage.setItem("uum-article-w", String(w)); } catch (err) {}
      });
      var stop = function () {
        if (!dragging) return;
        dragging = false;
        edge.classList.remove("is-dragging");
        doc.body.classList.remove("is-resizing");
      };
      edge.addEventListener("pointerup", stop);
      edge.addEventListener("pointercancel", stop);
      edge.addEventListener("dblclick", function () {
        articlePage.style.removeProperty("--article-w");
        try { localStorage.removeItem("uum-article-w"); } catch (err) {}
        if (window.uumToast) window.uumToast("已恢复默认阅读宽度");
      });
    });
  }
})();
