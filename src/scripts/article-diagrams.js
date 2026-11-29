const figures = [...document.querySelectorAll(".diagram-figure")];
if (figures.length) {
  let engine;
  let queue = Promise.resolve();
  let renderId = 0;
  const mode = () => document.documentElement.dataset.mode === "dark" ? "dark" : "default";
  const enqueue = (figure) => { queue = queue.then(() => renderFigure(figure)); };
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      enqueue(entry.target);
    }
  }, { rootMargin: "200px 0px" });

  for (const figure of figures) {
    const source = figure.querySelector(".diagram-source code").textContent;
    figure.querySelector('[data-action="diagram-copy"]').addEventListener("click", async (event) => {
      const button = event.currentTarget;
      const ok = await window.uumCopyText(source);
      window.uumCopyFeedback?.(button, ok);
      button.textContent = ok ? "已复制" : "复制失败";
      setTimeout(() => { button.textContent = "复制源码"; }, 1400);
    });
    figure.querySelector('[data-action="diagram-fullscreen"]').addEventListener("click", () => {
      const svg = figure.querySelector(".diagram-canvas svg");
      if (!svg) return;
      const dialog = document.createElement("dialog");
      dialog.className = "diagram-dialog";
      const close = document.createElement("button");
      close.className = "diagram-action";
      close.textContent = "关闭图表 · Esc";
      close.addEventListener("click", () => dialog.close());
      const content = document.createElement("div");
      content.className = "diagram-dialog-content";
      const image = document.createElement("img");
      const url = URL.createObjectURL(new Blob([svg.outerHTML], { type: "image/svg+xml" }));
      image.src = url;
      image.alt = "Mermaid 图表放大预览";
      content.append(image);
      dialog.append(close, content);
      document.documentElement.append(dialog);
      dialog.addEventListener("close", () => { URL.revokeObjectURL(url); dialog.remove(); });
      dialog.showModal();
    });
    observer.observe(figure);
    figure.dataset.state = "waiting";
  }

  new MutationObserver(() => {
    for (const figure of figures) {
      if (figure.dataset.state === "ready" && figure.dataset.mode !== mode()) enqueue(figure);
    }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode"] });

  async function renderFigure(figure) {
    const canvas = figure.querySelector(".diagram-canvas");
    const source = figure.querySelector(".diagram-source code").textContent;
    const theme = mode();
    figure.dataset.state = "loading";
    try {
      engine ||= import(/* @vite-ignore */ document.querySelector('.prose').dataset.mermaidModule);
      const { default: mermaid } = await engine;
      mermaid.initialize({ startOnLoad: false, securityLevel: "strict", suppressErrorRendering: true,
        theme, fontFamily: "system-ui, sans-serif", flowchart: { htmlLabels: false, curve: "basis" } });
      const { svg } = await mermaid.render("uum-diagram-" + (++renderId), source);
      canvas.innerHTML = svg;
      figure.dataset.state = "ready";
      figure.dataset.mode = theme;
      window.dispatchEvent(new Event("uum:layoutchange"));
      if (theme !== mode()) enqueue(figure);
    } catch (error) {
      canvas.textContent = "图表暂时无法显示，请展开源码检查语法或刷新重试。";
      figure.dataset.state = "error";
      figure.querySelector(".diagram-source").open = true;
      console.warn("Mermaid 渲染失败", error);
    }
  }
}
