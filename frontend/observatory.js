(() => {
  const $ = s => document.querySelector(s);
  const chart = $('.chart-sidebar');
  const desktop = matchMedia('(min-width:900px)');
  const menu = $('#settings-dropdown');
  menu.insertAdjacentHTML('beforeend','<button type="button" class="dropdown-action-btn" id="try-observatory">Try Observatory</button>');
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
  function aspects() {
    if (chart.dataset.view !== 'aspects') return;
    const list = $('#obs-aspects');
    const items = getActiveProfile()?.birthChartData?.aspects || [];
    list.replaceChildren();
    for (const item of items) {
      if (!item?.planet1 || !item.planet2 || !item.aspect) continue;
      const row = document.createElement('p');
      row.textContent = [item.planet1,item.aspect,item.planet2].join('  ·  ');
      list.append(row);
    }
    if (!list.childElementCount) list.textContent = 'No aspects available for this chart.';
  }
  new MutationObserver(aspects).observe($('#chart-wheel-container'),{childList:true});
  function panel(name) {
    chart.dataset.view = name;
    restoreSelection();
    document.querySelectorAll('[data-panel]').forEach(b => b.setAttribute('aria-pressed',b.dataset.panel === name));
    aspects();
  }
  const tabs = $('.obs-tabs');
  const buttons = [...tabs.querySelectorAll('[data-panel]')];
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
    slide(buttons.find(b => b.dataset.panel === chart.dataset.view) || buttons[0]);
  }
  buttons.forEach(button => {
    button.addEventListener('pointerenter', () => slide(button));
    button.addEventListener('focus', () => slide(button));
    button.onclick = () => panel(button.dataset.panel);
  });
  tabs.addEventListener('pointerleave', restoreSelection);
  tabs.addEventListener('focusout', e => {
    if (!tabs.contains(e.relatedTarget)) restoreSelection();
  });
  let requested = location.hash === '#observatory';
  function sync() {
    const on = requested && desktop.matches;
    if (on === document.body.classList.contains('observatory')) return;
    closeAllHeaderDropdowns();
    const feed = $('#chat-messages');
    const bottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 10;
    document.body.classList.toggle('observatory', on);
    if (on) {
      panel('wheel');
    } else {
      delete chart.dataset.view;
    }
    $('#try-observatory').textContent = on ? 'Back to Classic' : 'Try Observatory';
    resizeMessageInput();
    if (bottom) feed.scrollTop = feed.scrollHeight;
    refreshWheelForLayout();
  }
  function toggle() {
    requested = !requested;
    history.replaceState(null,'',location.pathname + location.search + (requested ? '#observatory' : ''));
    sync();
  }
  $('#try-observatory').onclick = toggle;
  desktop.addEventListener('change',sync);
  window.addEventListener('hashchange',()=>{requested = location.hash === '#observatory'; sync();});
  sync();
})();
