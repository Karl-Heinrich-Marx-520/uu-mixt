/* Article code blocks: line links, range selection, wrap, collapse and copy. */
(function () {
  "use strict";
  var doc = document;
  var codeIndex = 0;

  [].slice.call(doc.querySelectorAll(".prose pre")).forEach(function (pre) {
    if (pre.closest(".code-block, .diagram-figure")) return;
    var wrapper = doc.createElement("div");
    wrapper.className = "code-block";
    pre.parentNode.insertBefore(wrapper, pre);
    wrapper.appendChild(pre);
    pre.removeAttribute("style");
  });

  [].slice.call(doc.querySelectorAll(".code-block")).forEach(function (block) {
    var pre = block.querySelector("pre");
    var code = pre && pre.querySelector("code");
    if (!pre || !code) return;
    var lang = pre.getAttribute("data-language") || "code";
    var lines = [].slice.call(pre.querySelectorAll(".line"));
    if (!lines.length) {
      var source = code.textContent.replace(/\n$/, "").split("\n");
      code.innerHTML = source.map(function (line) {
        return '<span class="line">' + escapeHtml(line || " ") + "</span>";
      }).join("");
      lines = [].slice.call(pre.querySelectorAll(".line"));
    }

    var id = block.id || "code-" + (++codeIndex);
    block.id = id;
    block.dataset.lineLinks = "true";
    block.dataset.lineCount = String(lines.length);
    block._codeLines = lines.map(function (line) { return line.textContent; });

    var head = block.querySelector(".code-head");
    if (!head) {
      head = doc.createElement("div");
      head.className = "code-head";
      block.insertBefore(head, pre);
    }
    var info = head.querySelector(".code-info");
    if (!info) {
      info = doc.createElement("span");
      info.className = "code-info";
      info.textContent = lang;
      head.insertBefore(info, head.firstChild);
    }
    var range = doc.createElement("span");
    range.className = "code-range";
    range.textContent = lines.length + " 行";
    info.appendChild(range);

    var tools = doc.createElement("span");
    tools.className = "code-tools";
    head.appendChild(tools);
    addButton(tools, "collapse-code", "折叠", "折叠代码块");
    addButton(tools, "link-code-range", "行链接", "复制代码行范围链接");
    addButton(tools, "wrap-code", "换行", "切换代码自动换行", true);
    addButton(tools, "copy-code", "复制", "复制代码");

    lines.forEach(function (line, index) {
      var number = index + 1;
      line.id = id + "L" + number;
      line.dataset.lineNumber = String(number);
      var anchor = doc.createElement("a");
      anchor.className = "code-line-link";
      anchor.href = "#" + line.id;
      anchor.textContent = String(number);
      anchor.title = "选择第 " + number + " 行 · Shift 点击选择范围";
      anchor.setAttribute("aria-label", "链接到第 " + number + " 行");
      line.appendChild(anchor);
    });
  });

  doc.addEventListener("click", function (e) {
    var lineLink = e.target.closest(".code-line-link");
    if (lineLink) {
      var line = lineLink.closest(".line");
      var lineBlock = lineLink.closest(".code-block");
      if (!line || !lineBlock) return;
      var end = Number(line.dataset.lineNumber);
      var start = e.shiftKey ? Number(lineBlock.dataset.selectionStart || end) : end;
      lineBlock.dataset.selectionStart = String(start);
      selectLines(lineBlock, Math.min(start, end), Math.max(start, end));
      history.replaceState(null, "", "#" + lineBlock.id + "L" + Math.min(start, end) + (start !== end ? "-L" + Math.max(start, end) : ""));
      e.preventDefault();
      return;
    }
    var button = e.target.closest("[data-action]");
    if (!button) return;
    var action = button.getAttribute("data-action");
    var block = button.closest(".code-block");
    if (!block) return;

    if (action === "wrap-code") {
      button.setAttribute("aria-pressed", String(block.classList.toggle("wrap-code")));
      window.dispatchEvent(new Event("uum:layoutchange"));
    } else if (action === "collapse-code") {
      setCollapsed(block, !block.classList.contains("is-collapsed"));
    } else if (action === "copy-code") {
      var selected = [].slice.call(block.querySelectorAll(".line.is-selected"));
      var text = selected.length ? selected.map(function (line) { return block._codeLines[Number(line.dataset.lineNumber) - 1]; }).join("\n") : block._codeLines.join("\n");
      copyText(text).then(function (ok) {
        if (window.uumCopyFeedback) window.uumCopyFeedback(button, ok);
        button.textContent = ok ? "已复制" : "复制失败";
        setTimeout(function () { button.textContent = selected.length ? "复制选中" : "复制"; }, 1500);
      });
    } else if (action === "link-code-range") {
      var selected = [].slice.call(block.querySelectorAll(".line.is-selected"));
      var first = selected.length ? Number(selected[0].dataset.lineNumber) : 1;
      var last = selected.length ? Number(selected[selected.length - 1].dataset.lineNumber) : Number(block.dataset.lineCount);
      var suffix = "#" + block.id + "L" + first + (last > first ? "-L" + last : "");
      copyText(location.origin + location.pathname + suffix).then(function (ok) {
        if (window.uumCopyFeedback) window.uumCopyFeedback(button, ok);
        button.textContent = ok ? "已复制" : "复制失败";
        setTimeout(function () { button.textContent = "行链接"; }, 1500);
      });
    }
  });

  function selectLines(block, first, last) {
    block.querySelectorAll(".line").forEach(function (line) {
      var n = Number(line.dataset.lineNumber);
      line.classList.toggle("is-selected", n >= first && n <= last);
    });
    var copy = block.querySelector('[data-action="copy-code"]');
    if (copy) copy.textContent = "复制选中";
  }

  function setCollapsed(block, collapsed) {
    block.classList.toggle("is-collapsed", collapsed);
    var button = block.querySelector('[data-action="collapse-code"]');
    button.setAttribute("aria-expanded", String(!collapsed));
    button.setAttribute("aria-label", collapsed ? "展开代码块" : "折叠代码块");
    button.textContent = collapsed ? "展开" : "折叠";
    window.dispatchEvent(new Event("uum:layoutchange"));
  }

  function restoreRange() {
    var match = location.hash.match(/^#(code-\d+)L(\d+)(?:-L(\d+))?$/);
    if (!match) return;
    var block = doc.getElementById(match[1]);
    if (!block) return;
    var max = Number(block.dataset.lineCount);
    var first = Math.max(1, Math.min(max, Number(match[2])));
    var last = Math.max(first, Math.min(max, Number(match[3] || first)));
    selectLines(block, first, last);
    block.dataset.selectionStart = String(first);
    setCollapsed(block, false);
    var target = doc.getElementById(match[1] + "L" + first);
    if (target) requestAnimationFrame(function () { target.scrollIntoView({ block: "center", behavior: "auto" }); });
  }
  window.addEventListener("hashchange", restoreRange);
  doc.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    doc.querySelectorAll(".code-block").forEach(function (block) {
      block.querySelectorAll(".line.is-selected").forEach(function (line) { line.classList.remove("is-selected"); });
      var button = block.querySelector('[data-action="copy-code"]');
      if (button) button.textContent = "复制";
      delete block.dataset.selectionStart;
    });
  });
  restoreRange();

  function addButton(parent, action, text, label, toggle) {
    var button = doc.createElement("button");
    button.className = "copy-btn" + (toggle ? " wrap-btn" : "");
    button.type = "button";
    button.setAttribute("data-action", action);
    button.setAttribute("aria-label", label);
    if (toggle) button.setAttribute("aria-pressed", "false");
    if (action === "collapse-code") button.setAttribute("aria-expanded", "true");
    button.textContent = text;
    parent.appendChild(button);
  }

  function copyText(text) {
    if (window.uumCopyText) return window.uumCopyText(text);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return false; });
    }
    return Promise.resolve(false);
  }

  function escapeHtml(value) {
    return value.replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  }
})();
