// Simulator + safeguards runtime, appended after the bundled renderer.
var gwSim = false;
var gwBatteryOverride = 0;

function gwTelemetry(over) {
  return Object.assign({
    deviceName: "Peak Pro (sim)", model: "Peak Pro", serial: "SIM-0001", firmware: "sim",
    phase: "IDLE", tempF: 72, targetF: null, timeRemainingS: null, totalTimeS: null,
    batteryPct: 82, charging: false, dabs: 120, chamber: "3DXL", resistanceOhm: null,
    powerW: null, dutyPct: null, voltageV: 3.9, voltageIsEstimate: true, rssi: -58,
    activeSlot: 0, stealth: false,
    profiles: [0, 1, 2, 3].map((slot) => ({ slot, name: ["Daily", "Evening", "Night", "Low"][slot], tempF: [490, 520, 460, 440][slot], durationS: 45 }))
  }, over || {});
}

class GwSimDriver {
  constructor() {
    this.kind = "mock";
    this.h = null; this.timer = null; this.t = gwTelemetry();
    this.battery = 82; this.phase = "IDLE"; this.temp = 72; this.target = 490;
    this.remaining = 0; this.total = 0; this.slot = 0;
    this.profiles = this.t.profiles.map((p) => ({ ...p }));
  }
  snap() {
    return gwTelemetry({
      phase: this.phase, tempF: Math.round(this.temp), targetF: this.phase === "IDLE" ? null : this.target,
      timeRemainingS: this.phase === "IDLE" ? null : Math.max(0, Math.round(this.remaining)),
      totalTimeS: this.phase === "IDLE" ? null : this.total,
      batteryPct: this.battery, activeSlot: this.slot, profiles: this.profiles.map((p) => ({ ...p }))
    });
  }
  emit() { this.h && this.h.onTelemetry(this.snap()); }
  async connect(h) {
    this.h = h; h.onStage("SCANNING"); await new Promise((r) => setTimeout(r, 250));
    h.onStage("CONNECTING"); await new Promise((r) => setTimeout(r, 200));
    this.timer = setInterval(() => this.step(), 400); this.emit();
  }
  step() {
    const dt = 0.4;
    if (this.phase === "PREHEAT") { this.temp += (this.target - this.temp) * 0.25; if (this.target - this.temp < 6) { this.phase = "ACTIVE"; this.remaining = this.total; } }
    else if (this.phase === "ACTIVE") { this.remaining -= dt; this.temp += (this.target - this.temp) * 0.1; if (this.remaining <= 0) { this.phase = "IDLE"; this.remaining = 0; } }
    else { this.temp += (72 - this.temp) * 0.06; }
    this.emit();
  }
  async disconnect() { clearInterval(this.timer); this.timer = null; const h = this.h; this.h = null; h && h.onDisconnect(null); }
  async writeProfile(p) { this.profiles[p.slot] = { ...p }; }
  async selectProfile(s) { this.slot = s; this.target = this.profiles[s].tempF; }
  async startSession() { if (this.phase !== "IDLE") return; this.target = this.profiles[this.slot].tempF; this.total = this.profiles[this.slot].durationS; this.remaining = this.total; this.phase = "PREHEAT"; }
  async stopSession() { this.phase = "IDLE"; this.remaining = 0; }
  async boost(df, ds) { this.target += df; this.remaining += ds; this.total += ds; }
  async setLight() {} async setLiveTarget(t) { this.target = t; } async setProfileLight() {}
  async releaseLights() {} async streamLight() {}
  setBattery(v) { this.battery = v; this.emit(); }
}

var gwSimDriver = null;
function gwSimChip() {
  let chip = document.getElementById("gw-sim-chip");
  if (!gwSim) { chip && chip.remove(); return; }
  if (chip) return;
  chip = document.createElement("div");
  chip.id = "gw-sim-chip";
  chip.innerHTML = '<span class="gw-sim-tag">Simulator</span><label class="gw-sim-batt">Battery<select aria-label="Simulator battery"><option>82</option><option>50</option><option>15</option><option>5</option></select></label><button type="button" class="gw-sim-exit">Exit</button>';
  chip.querySelector("select").addEventListener("change", (e) => { gwSimDriver && gwSimDriver.setBattery(Number(e.target.value)); });
  chip.querySelector(".gw-sim-exit").addEventListener("click", () => gwStopSim());
  document.body.appendChild(chip);
}
async function gwStartSim() {
  gwSim = true;
  await Ie.getState().connect();
  gwSimChip();
}
async function gwStopSim() {
  gwSim = false; gwSimDriver = null;
  try { await Ie.getState().disconnect(); } catch {}
  gwSimChip();
}

function gwBatteryGate() {
  const s = je.getState(), t = Ie.getState().telemetry;
  if (s.batteryWarn === false || !t || t.batteryPct == null || t.charging) return true;
  const limit = s.batteryWarnPct ?? 20;
  if (t.batteryPct >= limit) return true;
  if (Date.now() - gwBatteryOverride < 10000) return true;
  gwBatteryOverride = Date.now();
  Ie.setState({ notice: `Battery ${Math.round(t.batteryPct)}%. Charge soon — press again to heat anyway.` });
  vw("Low battery", `Battery ${Math.round(t.batteryPct)}%. Charge before heating.`);
  return false;
}

function gwInstallSafeguards() {
  const js = je.getState(), dp = {};
  if (js.batteryWarn === undefined) dp.batteryWarn = true;
  if (js.batteryWarnPct === undefined) dp.batteryWarnPct = 20;
  if (js.cooldownReminder === undefined) dp.cooldownReminder = true;
  if (js.cooldownReminderS === undefined) dp.cooldownReminderS = 60;
  if (Object.keys(dp).length) je.setState(dp);
  for (const k of ["runProfile", "warmSwab", "boost"]) {
    const orig = Ie.getState()[k];
    Ie.setState({ [k]: async (...a) => { if (!gwBatteryGate()) return; return orig(...a); } });
  }
  let prev = null, timer = null;
  Ie.subscribe((st) => {
    const s = st.session;
    if (s || st.connection === "DISCONNECTED") { clearTimeout(timer); timer = null; }
    else if (prev && !s && je.getState().cooldownReminder !== false) {
      clearTimeout(timer);
      timer = setTimeout(() => {
        Ie.setState({ notice: "Cooldown reminder: the chamber may still be hot." });
        vw("Cooldown reminder", "The chamber may still be hot. Give it a moment before handling.");
      }, (je.getState().cooldownReminderS ?? 60) * 1000);
    }
    prev = s;
  });
}
gwInstallSafeguards();
window.__sim = { start: gwStartSim, stop: gwStopSim, gate: gwBatteryGate, isSim: () => gwSim, setBattery: (v) => gwSimDriver && gwSimDriver.setBattery(v) };