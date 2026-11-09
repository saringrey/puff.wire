import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DriverHandlers, PuffcoDriver, Telemetry } from '../services/types';

const h = vi.hoisted(() => ({
  driver: null as PuffcoDriver | null,
  createDriver: vi.fn(),
}));

vi.mock('../services/puffcoService', () => ({
  createDriver: () => h.createDriver(),
  isBluetoothAvailable: () => true,
}));

vi.mock('./useSettings', () => ({
  useSettings: { getState: () => ({ boostF: 10, boostS: 15 }) },
}));

const memory = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => memory.set(key, value),
  removeItem: (key: string) => memory.delete(key),
});

const { usePuffcoStore } = await import('./usePuffcoStore');

const idleTelemetry = (): Telemetry =>
  ({
    deviceName: 'Peak Pro (simulated)',
    firmware: 'SIM-1.0',
    phase: 'IDLE',
    tempF: 72,
    targetF: 500,
    timeRemainingS: null,
    totalTimeS: null,
    batteryPct: 90,
    charging: false,
    dabs: 0,
    chamber: '3DXL',
    resistanceOhm: null,
    powerW: null,
    dutyPct: null,
    voltageV: null,
    voltageIsEstimate: true,
    rssi: null,
    activeSlot: 0,
    profiles: [0, 1, 2, 3].map((slot) => ({ slot, name: `Profile ${slot + 1}`, tempF: 500, durationS: 45 })),
    stealth: false,
  }) as Telemetry;

function fakeDriver(overrides: Partial<PuffcoDriver> = {}): PuffcoDriver {
  let handlers: DriverHandlers | null = null;
  return {
    kind: 'mock',
    async connect(h) {
      handlers = h;
      h.onStage('CONNECTING');
      h.onTelemetry(idleTelemetry());
    },
    async disconnect() {
      handlers?.onDisconnect(null);
    },
    async writeProfile() {},
    async selectProfile() {},
    async startSession() {},
    async stopSession() {},
    async boost() {},
    async setLight() {},
    ...overrides,
  };
}

beforeEach(() => {
  memory.clear();
  h.createDriver.mockReset();
});

afterEach(async () => {
  await usePuffcoStore.getState().disconnect();
});

describe('stop during a busy command', () => {
  it('queues Stop behind Boost instead of dropping it', async () => {
    let releaseBoost!: () => void;
    const boostGate = new Promise<void>((resolve) => (releaseBoost = resolve));
    const stop = vi.fn(async () => undefined);
    h.createDriver.mockReturnValue(fakeDriver({ boost: () => boostGate, stopSession: stop }));
    await usePuffcoStore.getState().connect();

    const boosting = usePuffcoStore.getState().boost();
    await Promise.resolve();
    expect(usePuffcoStore.getState().busy).toBe(true);

    const stopping = usePuffcoStore.getState().stopSession();
    expect(stop).not.toHaveBeenCalled(); // not dropped: held until the device is free
    expect(usePuffcoStore.getState().busy).toBe(true);

    releaseBoost();
    await boosting;
    await stopping;

    expect(stop).toHaveBeenCalledTimes(1);
    expect(usePuffcoStore.getState().busy).toBe(false);
  });

  it('keeps the failed command error after the queued Stop runs', async () => {
    let failBoost!: () => void;
    const boostGate = new Promise<void>((_, reject) => (failBoost = () => reject(new Error('boost failed'))));
    const stop = vi.fn(async () => undefined);
    h.createDriver.mockReturnValue(fakeDriver({ boost: () => boostGate, stopSession: stop }));
    await usePuffcoStore.getState().connect();

    const boosting = usePuffcoStore.getState().boost();
    await Promise.resolve();
    const stopping = usePuffcoStore.getState().stopSession();

    failBoost();
    await boosting;
    await stopping;

    expect(stop).toHaveBeenCalledTimes(1);
    expect(usePuffcoStore.getState().error).toBe('boost failed');
  });

  it('stops immediately when nothing else is running', async () => {
    const stop = vi.fn(async () => undefined);
    h.createDriver.mockReturnValue(fakeDriver({ stopSession: stop }));
    await usePuffcoStore.getState().connect();

    await usePuffcoStore.getState().stopSession();

    expect(stop).toHaveBeenCalledTimes(1);
  });
});
