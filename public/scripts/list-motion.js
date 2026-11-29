(function () {
  var doc = document;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var seen = new WeakSet();
  function reveal(items) {
    var fresh = items.filter(function (el) { return !el.hidden && !seen.has(el); });
    fresh.slice(0, 6).forEach(function (el, index) {
      seen.add(el);
      if (reduced) return;
      el.style.setProperty('--arrive-delay', (index * 45) + 'ms');
      el.classList.add('list-arriving');
      el.addEventListener('animationend', function () { el.classList.remove('list-arriving'); }, { once: true });
    });
    fresh.slice(6).forEach(function (el) { seen.add(el); });
  }
  var observer = !reduced && new IntersectionObserver(function (entries) {
    var visible = entries.filter(function (entry) { return entry.isIntersecting; }).map(function (entry) { observer.unobserve(entry.target); return entry.target; });
    reveal(visible);
  });
  function watch(container) {
    container.querySelectorAll('.post-card, .result-item, .cat-card, .archive-row').forEach(function (el) {
      if (observer) observer.observe(el);
    });
  }
  watch(doc);
  var results = doc.querySelector('[data-search-results]');
  if (results) new MutationObserver(function () { watch(results); }).observe(results, { childList: true });

  doc.querySelectorAll('[data-category-filter]').forEach(function (bar) {
    var scope = bar.closest('[data-filter-scope]') || bar.closest('main');
    var buttons = Array.from(bar.querySelectorAll('button'));
    var indicator = bar.querySelector('.filter-indicator');
    var active = buttons[0];
    function position() {
      indicator.style.width = active.offsetWidth + 'px';
      indicator.style.height = active.offsetHeight + 'px';
      indicator.style.transform = 'translate(' + active.offsetLeft + 'px,' + active.offsetTop + 'px)';
    }
    function choose(button, updateHash) {
      active = button;
      buttons.forEach(function (item) { item.setAttribute('aria-pressed', String(item === active)); });
      var items = Array.from(scope.querySelectorAll('[data-post-category]'));
      items.forEach(function (item) { item.hidden = !!active.dataset.filter && item.dataset.postCategory !== active.dataset.filter; });
      var visible = items.filter(function (item) { return !item.hidden; });
      visible.forEach(function (item) { seen.delete(item); item.classList.remove('list-arriving'); });
      reveal(visible);
      position();
      if (updateHash && scope.matches('main')) history.replaceState(null, '', active.dataset.anchor ? '#' + active.dataset.anchor : location.pathname);
      window.dispatchEvent(new Event('uum:layoutchange'));
    }
    bar.hidden = false;
    position();
    bar.addEventListener('click', function (event) {
      var button = event.target.closest('button');
      if (button) choose(button, true);
    });
    bar.addEventListener('keydown', function (event) {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      var index = buttons.indexOf(active);
      var next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
      buttons[next].focus(); choose(buttons[next], true);
    });
    function fromHash() {
      var button = buttons.find(function (item) { return '#' + item.dataset.anchor === location.hash; });
      if (button) choose(button, false);
    }
    scope.addEventListener('click', function (event) {
      var card = event.target.closest('.cat-card');
      if (!card) return;
      var button = buttons.find(function (item) { return '#' + item.dataset.anchor === card.hash; });
      if (button) choose(button, false);
    });
    window.addEventListener('hashchange', fromHash);
    new ResizeObserver(position).observe(bar);
    fromHash();
  });
})();
