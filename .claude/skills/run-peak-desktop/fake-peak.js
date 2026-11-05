// A stand-in Peak Pro for driving the UI headlessly. The app ships no simulator: the driver's
// `fake` command evaluates this file in the renderer, which sets window.__GREYWIRE_TEST_DRIVER__,
// and createDriver() (src/services/puffcoService.ts) uses it instead of Bluetooth.
// It implements the PuffcoDriver interface from src/services/types.ts, loosely.
(() => {
  class FakePeak {
    kind = 'test';
    handlers = null;
    timer = null;
    frames = 0;
    t = {
      deviceName: 'Peak Pro 00808', firmware: 'fake', serial: '721AD-BRBA283-00808', model: 'Pearl Peak Pro',
      phase: 'IDLE', tempF: 72, targetF: 520, timeRemainingS: null, totalTimeS: null, batteryPct: 82, charging: false,
      dabs: 412, chamber: '3DXL', resistanceOhm: null, powerW: null, dutyPct: null, voltageV: 3.95, voltageIsEstimate: true,
      rssi: null, activeSlot: 1, stealth: false,
      profiles: [
        { slot: 0, name: 'Flavor', tempF: 490, durationS: 45 },
        { slot: 1, name: 'Balanced', tempF: 520, durationS: 45 },
        { slot: 2, name: 'Clouds', tempF: 545, durationS: 40 },
        { slot: 3, name: 'Hot Rip', tempF: 575, durationS: 30 },
      ],
      profileLamps: [
        { kind: 'solid', rgb: [0, 0, 255] }, { kind: 'solid', rgb: [105, 255, 0] },
        { kind: 'mood', name: 'pikaled2', fromPuffcoApp: false }, { kind: 'mood', name: 'migrtn1', fromPuffcoApp: true },
      ],
    };
    emit() { this.handlers?.onTelemetry(structuredClone(this.t)); }
    ok(detail) { this.handlers?.onLightStatus?.({ ok: true, detail, at: Date.now() }); }
    async connect(h) {
      this.handlers = h;
      h.onStage('CONNECTING');
      await new Promise((r) => setTimeout(r, 300));
      this.emit();
      this.timer = setInterval(() => this.step(0.25), 250);
    }
    step(dt) {
      const t = this.t;
      if (t.phase === 'IDLE') t.tempF += (72 - t.tempF) * 0.05;
      else {
        t.tempF += Math.min(30 * dt * 4, t.targetF - t.tempF);
        if (t.phase === 'PREHEAT' && t.tempF >= t.targetF - 2) t.phase = 'ACTIVE';
        if (t.phase === 'ACTIVE') {
          t.timeRemainingS = Math.max(0, t.timeRemainingS - dt);
          if (t.timeRemainingS === 0) (t.phase = 'IDLE'), (t.timeRemainingS = null);
        }
      }
      this.emit();
    }
    async disconnect() { clearInterval(this.timer); this.handlers?.onDisconnect(null); this.handlers = null; }
    async writeProfile(p) { this.t.profiles[p.slot] = { ...p }; this.emit(); }
    async selectProfile(s) { this.t.activeSlot = s; this.t.targetF = this.t.profiles[s].tempF; this.emit(); }
    async startSession() {
      const p = this.t.profiles[this.t.activeSlot];
      Object.assign(this.t, { phase: 'PREHEAT', targetF: p.tempF, totalTimeS: p.durationS, timeRemainingS: p.durationS });
      this.emit();
    }
    async stopSession() { Object.assign(this.t, { phase: 'IDLE', timeRemainingS: null }); this.emit(); }
    async boost(dF, dS) { this.t.targetF += dF; this.t.timeRemainingS += dS; }
    async setLight(mode) { this.t.stealth = mode === 'stealth'; this.ok(`fake: ${mode}`); }
    async setLiveTarget(f) { this.t.targetF = f; }
    async streamLight(frame) { this.frames++; window.__lastFrame = frame; this.ok(`fake: rgb(${frame.rgb.map(Math.round)})`); }
    async setProfileLight(slot, rgb) { this.t.profileLamps[slot] = { kind: 'solid', rgb: rgb.map(Math.round) }; this.ok('fake: profile'); this.emit(); }
    async releaseLights() { this.ok('fake: released'); }
  }
  window.__GREYWIRE_TEST_DRIVER__ = () => new FakePeak();
})();
