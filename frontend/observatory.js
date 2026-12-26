(() => {
  const $ = s => document.querySelector(s);
  const chart = $('.chart-sidebar');
  const desktop = matchMedia('(min-width:900px)');
  const title = $('.chat-header .app-title');
  const identity = $('#chart-identity');
  identity.insertAdjacentHTML('afterend',`
    <div class="obs-only obs-tabs" role="group" aria-label="Chart view">
      <button data-panel="wheel" type="button" title="Wheel" aria-label="Wheel"><svg width="48" height="40" viewBox="-24 -20 48 40" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.4">
<circle r="14"/><circle r="8"/><path transform="rotate(0)" d="M0 -8V-14"/><path transform="rotate(30)" d="M0 -8V-14"/><path transform="rotate(60)" d="M0 -8V-14"/><path transform="rotate(90)" d="M0 -8V-14"/><path transform="rotate(120)" d="M0 -8V-14"/><path transform="rotate(150)" d="M0 -8V-14"/><path transform="rotate(180)" d="M0 -8V-14"/><path transform="rotate(210)" d="M0 -8V-14"/><path transform="rotate(240)" d="M0 -8V-14"/><path transform="rotate(270)" d="M0 -8V-14"/><path transform="rotate(300)" d="M0 -8V-14"/><path transform="rotate(330)" d="M0 -8V-14"/></g></svg></button>
      <button data-panel="placements" type="button" title="Placements" aria-label="Placements"><svg width="48" height="40" viewBox="-24 -20 48 40" aria-hidden="true"><g fill="currentColor"><g stroke="currentColor" fill="none"><path d="M-1 -13H21 M-1 0H21 M-1 13H21" stroke-width="2.4" stroke-linecap="round"/><circle cx="-13" cy="-13" r="4" stroke-width=".65"/></g><circle cx="-13" cy="-13" r=".95"/><path fill="none" stroke="currentColor" transform="rotate(-34 -13 0)" stroke-width=".65" stroke-linejoin="round" d="M-10.1 -4.25 A4.8 4.8 0 1 0 -8.8 3.35 A3.93 3.93 0 0 1 -10.1 -4.25Z"/><text x="-13" y="16" font-family="Arial,sans-serif" font-size="8" font-weight="400" text-anchor="middle">ASC</text></g></svg></button>
      <button data-panel="aspects" type="button" title="Aspects" aria-label="Aspects"><svg width="48" height="40" viewBox="-24 -20 48 40" aria-hidden="true"><g><g fill="none" stroke="currentColor" stroke-width="1.15" stroke-linejoin="round"><path d="M16 0L8 13.856H-8L-16 0L-8 -13.856H8Z M-16 0H16 M-8 -13.856L8 13.856 M8 -13.856L-8 13.856"/><path d="M-16 0L8 -13.856V13.856Z M16 0L-8 13.856V-13.856Z" stroke-width=".85" stroke-dasharray="1.5 1"/><g fill="currentColor" stroke="none"><circle cx="-16" r="1.45"/><circle cx="16" r="1.45"/><circle cx="8" cy="-13.856" r="1.45"/><circle cx="-8" cy="13.856" r="1.45"/><circle cx="8" cy="13.856" r="1.45"/></g><circle cx="-8" cy="-13.856" r="1.25" fill="var(--icon-bg,#080f22)" stroke-width=".85"/><circle r="1.1" fill="var(--icon-bg,#080f22)" stroke-width=".8"/></g></g></svg></button>

    </div>
    <section id="obs-aspects" class="obs-only" aria-label="Aspects"></section>
`);
  function aspectOrb(value) {
    if (value == null || String(value).trim() === '' || !Number.isFinite(Number(value))) return '';
    const minutes = Math.round(Math.abs(Number(value)) * 60);
    return Math.floor(minutes / 60) + '°' + String(minutes % 60).padStart(2, '0') + '′';
  }
  function aspectPart(value, middle = false) {
    const key = String(value).trim().toLowerCase();
    const part = document.createElement('td');
    part.className = middle ? 'aspect-link' : 'aspect-body';
    if (middle) part.dataset.aspect = key;
    const mark = document.createElement('span');
    mark.className = 'aspect-mark';
    mark.innerHTML = finePositions.icon(key);
    const label = document.createElement('span');
    label.textContent = chartLabel(key);
    part.append(mark, label);
    return part;
  }
  const aspectPanel = $('#obs-aspects');
  aspectPanel.innerHTML = '<div class="aspect-toolbar"><h3>Aspects</h3>' +
    '<div class="aspect-layout" role="group" aria-label="Aspect layout">' +
    '<button type="button" data-mode="table" title="Table" aria-label="Table"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M3 4h18v16H3z M3 9h18 M3 14.5h18 M9 4v16"/></svg></button>' +
    '<button type="button" data-mode="grid" title="Grid" aria-label="Grid"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M3 3h6v6h6v6h6v6H3z M3 9h6v12 M3 15h12v6"/></svg></button></div></div>' +
    '<div class="aspect-scroll"><div id="aspect-results"></div></div>';
  const layout = aspectPanel.querySelector('.aspect-layout');
  const layoutKey = 'astroguide.observatory.aspectLayout';
  let gridMode = false;
  const modes = [...layout.querySelectorAll('button')];
  const restoreLayout = attachSlider(layout, modes, b => (b.dataset.mode === 'grid') === gridMode);
  try { gridMode = sessionStorage.getItem(layoutKey) === 'grid'; } catch {}
  layout.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.getAttribute('aria-pressed') === 'true') return;
    gridMode = button.dataset.mode === 'grid';
    try { sessionStorage.setItem(layoutKey, button.dataset.mode); } catch {}
    switchLayout();
  });

  function aspectQuery(item) {
    return [chartLabel(item.planet1), item.aspect.toLowerCase(), chartLabel(item.planet2)].join(' ');
  }
  function aspectGrid(items, data) {
    const normalize = value => String(value).trim().toLowerCase();
    const title = key => chartLabel(key);
    const pair = (a,b) => [a,b].sort().join('|');
    const points = new Set(Object.keys(chartBodies(data)).map(normalize));
    const pairs = new Map();
    for (const item of items) {
      const a = normalize(item.planet1), b = normalize(item.planet2);
      points.add(a); points.add(b);
      pairs.set(pair(a,b), item);
    }
    const order = [...new Set([...CHART_TABLE_PLANET_ORDER, ...points])].filter(p => points.has(p));
    const wrap = document.createElement('div');
    wrap.className = 'aspect-matrix';
    const info = document.createElement('div');
    info.className = 'matrix-info';
    const hint = 'Hover over or focus a symbol to see the planets and orb.';
    info.textContent = hint;
    const matrix = document.createElement('div');
    matrix.className = 'matrix-cells';
    const bind = finePositions.chatTargets(matrix, queryChartElement);
    matrix.style.setProperty('--count', order.length);
    const labels = order.map(key => {
      const label = document.createElement('div');
      label.className = 'matrix-planet';
      label.title = title(key);
      label.setAttribute('aria-label', title(key));
      label.innerHTML = finePositions.icon(key);
      if (!label.childElementCount) label.textContent = title(key).slice(0,3);
      return label;
    });
    order.forEach((a,i) => {
      for (let j = 0; j <= i; j++) {
        const b = order[j], item = pairs.get(pair(a,b));
        let cell;
        if (i === j) cell = labels[i];
        else if (!item) {
          cell = document.createElement('div');
          cell.setAttribute('aria-hidden','true');
        } else {
          cell = document.createElement('button');
          cell.type = 'button';
          cell.className = 'aspect-link';
          const kind = normalize(item.aspect);
          cell.dataset.aspect = kind;
          const mark = document.createElement('span');
          mark.className = 'aspect-mark';
          mark.innerHTML = finePositions.icon(kind);
          if (!mark.childElementCount) mark.textContent = kind.slice(0,3);
          const orb = document.createElement('small');
          orb.textContent = aspectOrb(item.orb);
          cell.append(mark,orb);
          const description = [title(b), title(kind), title(a)].join(' · ') +
            (orb.textContent ? '  —  Orb ' + orb.textContent : '');
          cell.setAttribute('aria-label',description);
          function highlight() {
            for (const label of labels) label.classList.remove('paired');
            labels[i].classList.add('paired');
            labels[j].classList.add('paired');
            info.textContent = description;
          }
          function clear() {
            labels[i].classList.remove('paired');
            labels[j].classList.remove('paired');
            info.textContent = hint;
          }
          cell.onpointerenter = cell.onfocus = highlight;
          bind(cell, aspectQuery(item), cell);
          cell.onpointerleave = cell.onblur = clear;
        }
        cell.style.gridArea = (i+1) + ' / ' + (j+1);
        matrix.append(cell);
      }
    });
    const scroller = document.createElement('div');
    scroller.className = 'matrix-scroll';
    scroller.append(matrix);
    wrap.append(info,scroller);
    return wrap;
  }
  function aspects() {
    if (chart.dataset.view !== 'aspects') return;
    layoutMotion?.cancel();
    layoutMotion = null;
    syncLayout();
    renderLayout();
  }
  const list = $('#aspect-results');
  const viewport = list.parentElement;
  const enterTiming = {duration: 340, easing: 'cubic-bezier(.16,1,.3,1)'};
  const exitTiming = {duration: 200, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards'};
  let layoutMotion;
  function syncLayout() {
    restoreLayout();
    for (const button of modes) {
      button.setAttribute('aria-pressed', (button.dataset.mode === 'grid') === gridMode);
    }
  }
  function switchLayout() {
    syncLayout();
    const opacity = getComputedStyle(list).opacity;
    layoutMotion?.cancel();
    if (reduced.matches || !list.animate) {
      renderLayout();
      viewport.scrollTo(0, 0);
      return;
    }
    const outgoing = list.animate([{opacity}, {opacity: 0}], exitTiming);
    layoutMotion = outgoing;
    outgoing.onfinish = () => {
      if (layoutMotion !== outgoing) return;
      renderLayout();
      viewport.scrollTo(0, 0);
      outgoing.cancel();
      layoutMotion = list.animate([{opacity: 0}, {opacity: 1}], enterTiming);
    };
  }
  function renderLayout() {
    const data = getActiveProfile()?.birthChartData;
    const items = chartDisplayAspects(data).filter(item => item?.planet1 && item.planet2 && item.aspect);
    if (!items.length && !(gridMode && chartBodies(data).northnode)) {
      list.textContent = 'No aspects available for this chart.';
      return;
    }
    if (gridMode) {
      list.replaceChildren(aspectGrid(items, data));
      return;
    }
    const table = document.createElement('table');
    table.className = 'aspect-table';
    table.setAttribute('aria-label', 'Aspects');
    table.innerHTML = '<thead><tr>' +
      '<th scope="col">Planet</th><th scope="col">Aspect</th>' +
      '<th scope="col">Planet</th><th scope="col">Orb</th></tr></thead>';
    const wrapper = document.createElement('div');
    wrapper.className = 'aspect-rows';
    wrapper.append(table);
    const bind = finePositions.chatTargets(wrapper, queryChartElement);
    const body = table.createTBody();
    for (const item of items) {
      const row = body.insertRow();
      row.append(aspectPart(item.planet1), aspectPart(item.aspect, true), aspectPart(item.planet2));
      row.insertCell().textContent = aspectOrb(item.orb) || '—';
      bind(row, aspectQuery(item));
    }
    list.replaceChildren(wrapper);
  }
  new MutationObserver(aspects).observe($('#chart-wheel-container'),{childList:true});
  const panels = {
    wheel: $('#chart-wheel-container'),
    placements: $('#chart-table-details'),
    aspects: $('#obs-aspects')
  };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let selected, motion;
  function stopMotion() {
    motion?.cancel();
    motion = null;
  }
  function reveal(name) {
    chart.dataset.view = name;
    aspects();
  }
  const sectionKey = 'astroguide.observatory.section';
  function savedSection() {
    try {
      const name = sessionStorage.getItem(sectionKey);
      if (Object.hasOwn(panels, name)) return name;
    } catch { /* Storage may be disabled. */ }
    return 'wheel';
  }
  function panel(name) {
    if (selected === name) return;
    selected = name;
    // Save on selection so a reload during the fade restores the intended view.
    try { sessionStorage.setItem(sectionKey, name); } catch { /* Storage is optional. */ }
    restoreSelection();
    buttons.forEach(b => b.setAttribute('aria-pressed', b.dataset.panel === name));
    const current = panels[chart.dataset.view];
    if (!current || reduced.matches || !current.animate) {
      stopMotion();
      reveal(name);
      return;
    }
    // If interrupted, continue from the frame currently on screen.
    const style = getComputedStyle(current);
    const frame = {opacity: style.opacity, transform: style.transform};
    stopMotion();
    function fadeIn(from) {
      reveal(name);
      motion = panels[name].animate([from, {opacity: 1, transform: 'scale(1)'}],
        enterTiming);
    }
    if (current === panels[name]) {
      fadeIn(frame);
      return;
    }
    const small = {opacity: 0, transform: 'scale(.92)'};
    const outgoing = current.animate([frame, small],
      exitTiming);
    motion = outgoing;
    outgoing.onfinish = () => {
      if (motion !== outgoing) return;
      stopMotion();
      fadeIn(small);
    };
  }
  const tabs = $('.obs-tabs');
  const buttons = [...tabs.querySelectorAll('[data-panel]')];
  function attachSlider(tabs, buttons, isSelected) {
    // Clip a second set of glyphs to the moving pill so contrast follows its edge.
    const ink = document.createElement('div');
    ink.className = 'obs-ink';
    ink.setAttribute('aria-hidden', 'true');
    for (const button of buttons) ink.append(button.querySelector('svg').cloneNode(true));
    tabs.append(ink);
    function slide(button) {
      tabs.style.setProperty('--slide', buttons.indexOf(button));
    }
    function restoreSelection() {
      slide(buttons.find(b => isSelected(b)) || buttons[0]);
    }
    buttons.forEach(button => {
      button.addEventListener('pointerenter', () => slide(button));
      button.addEventListener('focus', () => slide(button));
    });
    tabs.addEventListener('pointerleave', restoreSelection);
    tabs.addEventListener('focusout', e => {
      if (!tabs.contains(e.relatedTarget)) restoreSelection();
    });
    return restoreSelection;
  }
  const restoreSelection = attachSlider(tabs, buttons, b => b.dataset.panel === selected);
  buttons.forEach(button => { button.onclick = () => panel(button.dataset.panel); });
  let requested = location.hash === '#observatory';
  function sync(initial = false) {
    const on = requested && desktop.matches;
    if (on === document.body.classList.contains('observatory')) return;
    closeAllHeaderDropdowns();
    const feed = $('#chat-messages');
    const bottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 10;
    document.body.classList.toggle('observatory', on);
    if (on) {
      chart.prepend(title);
      panel(savedSection());
    } else {
      stopMotion();
      selected = null;
      $('.chat-header').prepend(title);
      delete chart.dataset.view;
    }
    $('#try-observatory').textContent = on ? 'Back to Classic' : 'Try Observatory';
    resizeMessageInput();
    if (bottom) feed.scrollTop = feed.scrollHeight;
    if (initial && on) {
      // Render the saved profile in the final layout before showing the workspace.
      const data = getActiveProfile()?.birthChartData;
      if (data) renderChartWheel(data);
    } else {
      refreshWheelForLayout();
    }
  }
  function toggle() {
    requested = !requested;
    history.replaceState(null,'',location.pathname + location.search + (requested ? '#observatory' : ''));
    sync();
  }
  $('#try-observatory').onclick = toggle;
  desktop.addEventListener('change', () => sync());
  window.addEventListener('hashchange',()=>{requested = location.hash === '#observatory'; sync();});
  sync(true);
  document.documentElement.classList.remove('restoring-observatory');
})();
