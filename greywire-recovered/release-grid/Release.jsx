/* Appended runtime: the cage that holds the rig, the charge readout, and the extra settings. */

/* Electrify rebuilt two fresh arrays every frame, even when nothing was arcing. */
function gwCompact(scene, now) {
  const arcs = scene.arcs, sparks = scene.sparks;
  let w = 0;
  for (let i = 0; i < arcs.length; i++) if (arcs[i].until > now) arcs[w++] = arcs[i];
  arcs.length = w;
  w = 0;
  for (let i = 0; i < sparks.length; i++) if (now - sparks[i].at < sparks[i].life) sparks[w++] = sparks[i];
  sparks.length = w;
}

function gwFieldDensity() { return je((s) => +(s.fieldDensity ?? 14)); }

const gwCage = { count: 0, cols: 0, rings: 0, edges: null, pts: null, lanes: [[], [], [], []] };

function gwCageTopo(scene) {
  const t = scene.tileData, n = t.length;
  if (gwCage.count === n) return true;
  if (!n || !t[0]) return false;
  const y0 = t[0].dir.y;
  let cols = 0;
  for (let i = 0; i < n && Math.abs(t[i].dir.y - y0) < 1e-6; i++) cols++;
  const rings = Math.floor(n / cols), edges = [];
  for (let r = 0; r < rings; r++) {
    for (let c = 0; c < cols; c++) {
      edges.push(r * cols + c, r * cols + (c + 1) % cols);
      if (rings > r + 1) edges.push(r * cols + c, (r + 1) * cols + c);
    }
  }
  gwCage.count = n, gwCage.cols = cols, gwCage.rings = rings, gwCage.edges = edges;
  gwCage.pts = new Float32Array(n * 3);
  return true;
}

/* The fragments are bars on a latitude/longitude grid; the lines between them are the chains.
   They tighten as the hold charges and snap outward from the middle when the rig comes loose. */
function gwDrawCage(scene) {
  const ctx = scene.fxCtx;
  if (!ctx || !scene.tiles) return;
  const W = scene._W || window.innerWidth, H = scene._H || window.innerHeight, now = performance.now();
  const zap = scene.input.zapAt ? (now - scene.input.zapAt) / 1e3 : -1;
  const hold = scene.input.hold || 0;
  const busy = scene.arcs.length > 0 || scene.sparks.length > 0 || (zap >= 0 && zap < 0.8);
  let alpha = 0.3 + hold * 0.42;
  if (zap >= 0) alpha *= Math.max(0, 1 - zap / 0.55);
  if (!scene.tiles.visible || alpha < 0.015) {
    if (scene.fxDirty && !busy) ctx.clearRect(0, 0, W, H), scene.fxDirty = false;
    return;
  }
  if (!gwCageTopo(scene)) return;
  if (!busy) ctx.clearRect(0, 0, W, H);
  const t = scene.tileData, p = gwCage.pts, e = gwCage.edges, v = scene.v, m = scene.tiles.matrixWorld, cam = scene.camera;
  for (let i = 0; i < t.length; i++) {
    v.copy(t[i].dir).multiplyScalar(t[i].r).applyMatrix4(m).project(cam);
    p[i * 3] = (v.x + 1) / 2 * W, p[i * 3 + 1] = (1 - v.y) / 2 * H, p[i * 3 + 2] = (v.z + 1) / 2;
  }
  const shudder = scene.input.reduced ? 0 : hold * hold * 2.6;
  const spread = zap >= 0 ? Math.min(1, zap / 0.55) : 0;
  const lanes = gwCage.lanes;
  for (let i = 0; i < 4; i++) lanes[i].length = 0;
  for (let k = 0; k < e.length; k += 2) {
    const a = e[k], b = e[k + 1];
    let ax = p[a * 3], ay = p[a * 3 + 1], bx = p[b * 3], by = p[b * 3 + 1];
    if (shudder) {
      const j = (((k * 2654435761) >>> 0) % 997) / 997 - 0.5;
      ax += j * shudder, ay -= j * shudder, bx -= j * shudder, by += j * shudder;
    }
    if (spread > 0) {
      const mx = (ax + bx) / 2, my = (ay + by) / 2;
      const dx = mx - W / 2, dy = my - H / 2, len = Math.hypot(dx, dy) || 1;
      const ox = dx / len * spread * 96, oy = dy / len * spread * 96;
      lanes[0].push(ax, ay, mx + ox * 0.4, my + oy * 0.4, mx + ox, my + oy, bx + ox * 1.5, by + oy * 1.5);
      continue;
    }
    const front = 1 - (p[a * 3 + 2] + p[b * 3 + 2]) / 2;
    lanes[Math.max(0, Math.min(3, Math.round(front * 3)))].push(ax, ay, bx, by);
  }
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineWidth = 1;
  ctx.lineCap = "round";
  for (let i = 0; i < 4; i++) {
    const seg = lanes[i];
    if (!seg.length) continue;
    ctx.strokeStyle = "rgba(245,247,248," + (alpha * (0.3 + 0.7 * (i / 3))).toFixed(3) + ")";
    ctx.beginPath();
    for (let q = 0; q < seg.length; q += 4) ctx.moveTo(seg[q], seg[q + 1]), ctx.lineTo(seg[q + 2], seg[q + 3]);
    ctx.stroke();
  }
  ctx.restore();
  scene.fxDirty = true;
}

(function gwCageMount() {
  const orig = cj.prototype.frame;
  cj.prototype.frame = function () { orig.call(this); gwDrawCage(this); };
})();

/* --- Settings rows. Each one drives a value the app used to keep hardcoded. --- */
/* An draws its own label header; inside a row the row already names the control, so the header label goes. */
function gwSlider(key, def, min, max, step, unit, label, hint) {
  const st = je(), v = st[key] ?? def;
  return h.jsx(pn, { label, hint, children: h.jsx("div", { className: "gw-ctl", children: h.jsx(An, { label, value: v, min, max, step, display: `${v}${unit}`, onChange: (n) => st.set(key, n) }) }) });
}
function gwChoice(key, def, options, label, hint) {
  const st = je(), v = st[key] ?? def;
  return h.jsx(pn, { label, hint, children: h.jsx(ea, { label, value: v, onChange: (n) => st.set(key, n), options }) });
}
function GwHeat() {
  return h.jsxs(ia, { children: [
    gwSlider("boostDeltaF", 10, 4, 24, 2, "\u00B0F", "Boost push", "How far above the profile a boost runs."),
    gwSlider("boostHoldS", 15, 5, 30, 1, "s", "Boost hold", "How long the boost holds before it settles back."),
    gwSlider("swabTempF", 135, 100, 180, 5, "\u00B0F", "Warm swab target", "Chamber temperature a warm swab aims for."),
    gwSlider("swabHoldS", 20, 10, 45, 1, "s", "Warm swab hold", "How long a warm swab runs before it stops itself."),
    gwSlider("warnLeadS", 10, 5, 30, 1, "s", "End warning", "Seconds of lead time before the session ends."),
  ] });
}
function GwLightPower() {
  return h.jsxs(ia, { children: [
    gwSlider("lightCeiling", 100, 30, 100, 5, "%", "Brightness ceiling", "Caps the brightest frame puff.wire will ever send to the Peak."),
  ] });
}
function GwField() {
  return h.jsxs(ia, { children: [
    gwChoice("fieldDensity", "14", [{ value: "11", label: "Dense" }, { value: "14", label: "Standard" }, { value: "18", label: "Relaxed" }, { value: "24", label: "Sparse" }], "Field density", "Size of each cell in the background field. Denser means more work per frame."),
    gwChoice("fieldFps", "0", [{ value: "0", label: "Auto" }, { value: "20", label: "20" }, { value: "30", label: "30" }, { value: "60", label: "60" }], "Field frame rate", "Auto eases off when the window is idle or on battery."),
  ] });
}
function GwPoll() {
  return h.jsxs(ia, { children: [
    gwChoice("telemetryPollMs", "300", [{ value: "150", label: "Instant" }, { value: "300", label: "Balanced" }, { value: "600", label: "Gentle" }, { value: "1200", label: "Quiet" }], "Telemetry rate", "How often the Peak is read while idle. Slower costs less battery and CPU."),
  ] });
}
const gwPanels = { peak: GwHeat, lights: GwLightPower, look: GwField, mac: GwPoll };
a2.forEach((chapter) => {
  const Extra = gwPanels[chapter.id];
  if (!Extra) return;
  const body = chapter.body;
  chapter.body = h.jsxs(R.Fragment, { children: [body, h.jsx(Extra, {})] });
});
