/* 原生 dialog 灯箱，按需创建：缩放、拖动、双指缩放与相邻图片导航。 */
(function () {
  var images = Array.from(document.querySelectorAll('.prose img')).filter(function (img) { return !img.closest('.diagram-figure, a'); });
  if (!images.length) return;
  var active = 0, dialog, preview, stage, counter, caption, zoom, previous, next, opener;
  var scale = 1, x = 0, y = 0, pointers = new Map(), gesture;
  function paint() { preview.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')'; zoom.textContent = Math.round(scale * 100) + '%'; }
  function reset() { scale = 1; x = 0; y = 0; paint(); }
  function zoomAt(value, px, py) {
    var s = Math.max(1, Math.min(5, value));
    var box = stage.getBoundingClientRect();
    var cx = px - box.left - box.width / 2, cy = py - box.top - box.height / 2;
    x = cx - (cx - x) * s / scale; y = cy - (cy - y) * s / scale;
    scale = s;
    if (scale === 1) x = y = 0;
    paint();
  }
  function show(index) {
    active = index;
    var img = images[active];
    preview.src = img.currentSrc || img.src;
    preview.alt = img.alt;
    caption.textContent = img.alt || '双击放大 · 拖动查看 · 双指缩放';
    counter.textContent = (active + 1) + ' / ' + images.length;
    previous.disabled = active === 0;
    next.disabled = active === images.length - 1;
    pointers.clear(); reset();
  }
  function button(text, label, action) {
    var el = document.createElement('button');
    el.type = 'button'; el.textContent = text; el.setAttribute('aria-label', label);
    el.addEventListener('click', action); return el;
  }
  function build() {
    dialog = document.createElement('dialog'); dialog.className = 'image-lightbox'; dialog.setAttribute('aria-label', '文章图片查看器');
    var toolbar = document.createElement('div'); toolbar.className = 'lightbox-toolbar';
    counter = document.createElement('span'); counter.className = 'lightbox-counter'; counter.setAttribute('aria-live', 'polite');
    previous = button('←', '上一张图片', function () { show(Math.max(0, active - 1)); });
    next = button('→', '下一张图片', function () { show(Math.min(images.length - 1, active + 1)); });
    zoom = button('100%', '恢复图片默认大小', reset);
    toolbar.append(counter, previous, next, button('−', '缩小图片', function () { zoomAt(scale / 1.3, innerWidth / 2, innerHeight / 2); }), zoom,
      button('+', '放大图片', function () { zoomAt(scale * 1.3, innerWidth / 2, innerHeight / 2); }), button('关闭', '关闭图片查看器', function () { dialog.close(); }));
    stage = document.createElement('div'); stage.className = 'lightbox-stage';
    preview = document.createElement('img'); preview.draggable = false; stage.append(preview);
    caption = document.createElement('p'); caption.className = 'lightbox-caption';
    dialog.append(toolbar, stage, caption); document.documentElement.append(dialog);
    dialog.addEventListener('close', function () { document.documentElement.classList.remove('lightbox-open'); pointers.clear(); if (opener) opener.focus({preventScroll:true}); });
    dialog.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowLeft' && active > 0) { event.preventDefault(); show(active - 1); }
      if (event.key === 'ArrowRight' && active < images.length - 1) { event.preventDefault(); show(active + 1); }
    });
    stage.addEventListener('wheel', function (event) { event.preventDefault(); zoomAt(scale * Math.exp(-event.deltaY * .002), event.clientX, event.clientY); }, {passive:false});
    stage.addEventListener('dblclick', function (event) { zoomAt(scale > 1 ? 1 : 2, event.clientX, event.clientY); });
    function startGesture() {
      var points = Array.from(pointers.values());
      if (!points.length) return;
      gesture = { x:x, y:y, scale:scale, point:points[0] };
      if (points.length > 1) {
        gesture.distance = Math.hypot(points[1].x-points[0].x, points[1].y-points[0].y);
        gesture.center = {x:(points[0].x+points[1].x)/2,y:(points[0].y+points[1].y)/2};
      }
    }
    stage.addEventListener('pointerdown', function (event) { stage.setPointerCapture(event.pointerId); pointers.set(event.pointerId, {x:event.clientX,y:event.clientY}); startGesture(); });
    stage.addEventListener('pointermove', function (event) {
      if (!pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
      var points = Array.from(pointers.values());
      if (points.length > 1 && gesture.distance) {
        var mid = {x:(points[0].x+points[1].x)/2,y:(points[0].y+points[1].y)/2};
        var rect = stage.getBoundingClientRect();
        scale = Math.max(1, Math.min(5, gesture.scale * Math.hypot(points[1].x-points[0].x,points[1].y-points[0].y) / gesture.distance));
        x = mid.x - rect.left - rect.width/2 - (gesture.center.x-rect.left-rect.width/2-gesture.x)*scale/gesture.scale;
        y = mid.y - rect.top - rect.height/2 - (gesture.center.y-rect.top-rect.height/2-gesture.y)*scale/gesture.scale;
        if (scale === 1) x=y=0;
      } else if (scale > 1) { x=gesture.x+event.clientX-gesture.point.x; y=gesture.y+event.clientY-gesture.point.y; }
      paint();
    });
    function end(event) { pointers.delete(event.pointerId); startGesture(); }
    stage.addEventListener('pointerup',end); stage.addEventListener('pointercancel',end);
    stage.addEventListener('lostpointercapture',end);
    window.addEventListener('resize', function () { if (dialog.open) reset(); });
  }
  images.forEach(function (img, index) {
    img.dataset.lightbox = '';
    img.tabIndex = 0; img.setAttribute('role','button'); img.setAttribute('aria-haspopup','dialog');
    img.setAttribute('aria-label','放大图片' + (img.alt ? '：' + img.alt : ''));
    function open() { if (!dialog) build(); opener=img; show(index); document.documentElement.classList.add('lightbox-open'); dialog.showModal(); }
    img.addEventListener('click',open);
    img.addEventListener('keydown',function (event) { if(event.key==='Enter'||event.key===' ') { event.preventDefault(); open(); } });
  });
})();
