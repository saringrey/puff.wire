#!/usr/bin/env python3
"""Read-only LABS sweep for owned Peak Pro. Never writes, never triggers facr/OTA.
Requires puffco-ble installed + device in pairing mode (blue bar), phone app closed.
Usage: TARGET=<CoreBluetooth-id> python3 sweep.py [--write-color R G B SLOT]
"""
import asyncio, os, sys

def lamp_cbor(r, g, b):
    def text(s):
        e = s.encode(); return bytes([0x60 | len(e)]) + e
    return (b'\xa1' + text('lamp') + b'\xa2' + text('name') + text('solid')
            + text('param') + b'\xa1' + text('color') + b'\x43' + bytes([r, g, b]))

READ_PATHS = [
    '/p/app/ltrn/colr', '/u/app/hc/0/colr', '/p/app/thc/colr', '/p/app/thc/name',
    '/p/sys/fw/api', '/p/sys/hw/ser', '/p/app/led/aclr', '/u/app/hc/0/btmp', '/u/app/hc/0/btim',
]

async def main():
    from puffco_ble.client import PuffcoClient
    target = os.environ.get('TARGET')
    if not target:
        print('Set TARGET=<CoreBluetooth-id>'); return
    write = '--write-color' in sys.argv
    async with PuffcoClient(target) as client:
        ble = client.bleak
        for p in READ_PATHS:
            try:
                v = await ble.lorax_read_short(p)
                print(f'READ {p:22s} len={len(v):3} hex={bytes(v).hex()[:80]}')
            except Exception as e:
                print(f'READ {p:22s} ERR {e}')
        if write:
            i = sys.argv.index('--write-color')
            r, g, b, slot = map(int, sys.argv[i+1:i+5])
            path = f'/u/app/hc/{slot}/colr'
            await ble.lorax_write_short(path, lamp_cbor(r, g, b))
            back = await ble.lorax_read_short(path)
            print(f'WRITE+READBACK {path} -> {bytes(back).hex()}')
            assert bytes(back) == lamp_cbor(r, g, b), 'readback mismatch'

if __name__ == '__main__':
    asyncio.run(main())
