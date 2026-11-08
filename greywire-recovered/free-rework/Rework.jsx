/* free-rework runtime: session sub-menu placement. */
function gwSessionBar() {
  const nav = document.querySelector('.menu-navigation');
  const tb = document.querySelector('.session-toolbar');
  if (!nav || !tb) return;
  const tab = [...document.querySelectorAll('[role=tab]')].find((t) => /Session/i.test(t.textContent));
  const active = tab && tab.getAttribute('aria-selected') === 'true';
  if (active && tb.parentElement !== nav.parentElement) {
    nav.parentElement.insertBefore(tb, nav);
    tb.classList.add('gw-session-submenu');
  } else if (!active && tb.classList.contains('gw-session-submenu')) {
    const ws = document.querySelector('.session-workspace');
    if (ws) { ws.insertBefore(tb, ws.children[1] || null); tb.classList.remove('gw-session-submenu'); }
  }
}
new MutationObserver(gwSessionBar).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-selected'] });
gwSessionBar();