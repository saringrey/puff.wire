function gwRgb(hex) {
  const h = String(hex).replace('#', '');
  const v = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  const n = parseInt(v.slice(0, 6), 16);
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [255, 255, 255];
}
function gwLum(c) {
  const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
  return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]);
}
// Lift a profile color toward white until it reads on black at 4.5:1.
function gwReadable(hex) {
  let c = gwRgb(hex);
  for (let i = 0; i < 24 && (gwLum(c) + .05) / .05 < 4.5; i++) c = c.map(v => Math.round(v + (255 - v) * .12));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}
function gwAccentSource() {
  const s = qe.getState();
  switch (s.source) {
    case 'preset': { const p = li.find(x => x.id === s.presetId) ?? li[0]; return p?.swatch?.[1] ?? p?.swatch?.[0] ?? '#ffffff'; }
    case 'custom': return s.customPresets.find(x => x.id === s.customId)?.colors?.[0] ?? '#ffffff';
    case 'show': return s.shows.find(x => x.id === s.showId)?.tracks?.mid?.[0]?.color ?? '#ffffff';
    case 'audio': return s.audio?.mid ?? '#ffffff';
    case 'pad': return s.pad?.colors?.[0] ?? '#ffffff';
    default: return '#ffffff';
  }
}
// var, not let: patched choke points run during module init, before this appended block evaluates.
var gwAccentValue = null;
function gwAccent() { return gwAccentValue ?? '#8fa6d8'; }
function gwApplyAccent() {
  gwAccentValue = gwReadable(gwAccentSource());
  const root = document.documentElement;
  root.style.setProperty('--gw-accent', gwAccentValue);
  root.style.setProperty('--color-accent', gwAccentValue);
  document.getElementById('greywire-intro')?.style.setProperty('--gw-accent', gwAccentValue);
}
function ScrollArrow() {
  return <svg className="mono-scroll-arrow" width="18" height="26" viewBox="0 0 18 26" fill="none" aria-hidden="true"><path d="M9 1v20M2 15l7 8 7-8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
gwApplyAccent();
qe.subscribe(gwApplyAccent);