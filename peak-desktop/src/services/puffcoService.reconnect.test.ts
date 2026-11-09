import { describe, expect, it, vi } from 'vitest';
import { MODE, OP, PATH } from '../lib/lorax';
import { BlePuffcoDriver } from './puffcoService';

function handlers() {
  return { onStage: vi.fn(), onTelemetry: vi.fn(), onDisconnect: vi.fn() };
}

function fakeDevice() {
  return { gatt: { connected: false }, addEventListener: vi.fn(), removeEventListener: vi.fn() };
}

describe('macOS GATT write fallback', () => {
  it('retries with a response write when write-without-response is unsupported', async () => {
    const d = new BlePuffcoDriver();
    const x = d as unknown as Record<string, any>;
    const without = vi.fn().mockRejectedValue(new DOMException('unsupported', 'NotSupportedError'));
    const withResponse = vi.fn().mockResolvedValue(undefined);
    x.cmdChar = { writeValueWithoutResponse: without, writeValueWithResponse: withResponse };

    const reply = x.send(OP.GET_ACCESS_SEED);
    await new Promise((r) => setImmediate(r));
    expect(without).toHaveBeenCalledTimes(1);
    expect(withResponse).toHaveBeenCalledTimes(1);
    expect(x.needResponse).toBe(true);

    const [seq] = [...x.pending.keys()] as number[];
    x.onReply({ target: { value: new DataView(new Uint8Array([seq! & 0xff, (seq! >> 8) & 0xff, 0]).buffer) } });
    await expect(reply).resolves.toMatchObject({ status: 0 });
  });

  it('uses response writes directly once the stack has rejected without-response', async () => {
    const d = new BlePuffcoDriver();
    const x = d as unknown as Record<string, any>;
    const without = vi.fn().mockResolvedValue(undefined);
    const withResponse = vi.fn().mockResolvedValue(undefined);
    x.cmdChar = { writeValueWithoutResponse: without, writeValueWithResponse: withResponse };
    x.needResponse = true;

    const reply = x.send(OP.GET_ACCESS_SEED);
    await new Promise((r) => setImmediate(r));
    expect(without).not.toHaveBeenCalled();
    expect(withResponse).toHaveBeenCalledTimes(1);

    const [seq] = [...x.pending.keys()] as number[];
    x.onReply({ target: { value: new DataView(new Uint8Array([seq! & 0xff, (seq! >> 8) & 0xff, 0]).buffer) } });
    await reply;
  });
});

describe('automatic reconnect', () => {
  it('does not reconnect after an intentional disconnect', async () => {
    const d = new BlePuffcoDriver();
    const x = d as unknown as Record<string, any>;
    const h = handlers();
    x.handlers = h;
    x.polling = true;
    x.device = fakeDevice();

    await d.disconnect();
    x.onGattDisconnected();

    expect(h.onDisconnect).toHaveBeenCalledTimes(1);
    expect(h.onDisconnect).toHaveBeenCalledWith(null);
  });

  it('re-attaches to the dropped device without asking again', async () => {
    const d = new BlePuffcoDriver();
    const x = d as unknown as Record<string, any>;
    const h = handlers();
    x.handlers = h;
    x.polling = true;
    x.device = fakeDevice();
    x.reconnectDelaysMs = [0];
    const attach = vi.fn().mockResolvedValue(undefined);
    x.attach = attach;

    x.onGattDisconnected();
    await new Promise((r) => setTimeout(r, 20));

    expect(attach).toHaveBeenCalledTimes(1);
    expect(h.onStage).toHaveBeenCalledWith('CONNECTING');
    expect(h.onDisconnect).not.toHaveBeenCalled();
  });

  it('holds Stop pressed during backoff and sends it once re-attached', async () => {
    const d = new BlePuffcoDriver();
    const x = d as unknown as Record<string, any>;
    const h = handlers();
    x.handlers = h;
    x.polling = true;
    x.device = fakeDevice();
    x.reconnectDelaysMs = [30];
    x.cmdChar = null;
    x.attach = vi.fn(async () => {
      x.cmdChar = {};
    });
    const write = vi.fn().mockResolvedValue(undefined);
    x.write = write;

    x.onGattDisconnected();
    await d.stopSession(); // the device is still backing off, so this cannot be sent yet
    expect(write).not.toHaveBeenCalled();

    await new Promise((r) => setTimeout(r, 80));

    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith(PATH.modeControl, new Uint8Array([MODE.STOP]));
    expect(x.t.phase).toBe('IDLE');
  });

  it('retries a held Stop after a failed attempt and drops it if reconnection gives up', async () => {
    const d = new BlePuffcoDriver();
    const x = d as unknown as Record<string, any>;
    const h = handlers();
    x.handlers = h;
    x.polling = true;
    x.device = fakeDevice();
    x.reconnectDelaysMs = [0, 0];
    x.cmdChar = null;
    x.attach = vi.fn().mockRejectedValue(new Error('still gone'));
    const write = vi.fn().mockResolvedValue(undefined);
    x.write = write;

    x.onGattDisconnected();
    await d.stopSession();
    await new Promise((r) => setTimeout(r, 40));

    expect(write).not.toHaveBeenCalled();
    expect(h.onDisconnect).toHaveBeenCalledTimes(1);
    expect(x.pendingStop).toBe(false);
  });

  it('does not hide a Stop when no reconnect is in progress', async () => {
    const d = new BlePuffcoDriver();
    await expect(d.stopSession()).rejects.toThrow('Device is not connected.');
  });

  it('gives up after the bounded backoff and reports the drop', async () => {
    const d = new BlePuffcoDriver();
    const x = d as unknown as Record<string, any>;
    const h = handlers();
    x.handlers = h;
    x.polling = true;
    x.device = fakeDevice();
    x.reconnectDelaysMs = [0, 0];
    const attach = vi.fn().mockRejectedValue(new Error('still gone'));
    x.attach = attach;

    x.onGattDisconnected();
    await new Promise((r) => setTimeout(r, 40));

    expect(attach).toHaveBeenCalledTimes(2);
    expect(h.onDisconnect).toHaveBeenCalledTimes(1);
    expect(h.onDisconnect).toHaveBeenCalledWith('The Peak Pro dropped the Bluetooth connection.');
  });
});
