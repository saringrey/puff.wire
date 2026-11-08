# lab-ble — LABS lane (owned Peak Pro, scoped)

Status: **profile CBOR colors shipped offline in source; auto-installs on next connect; live write/read pending device power.**

## Auto-install on connect
`BlePuffcoDriver.connect()` now runs `autoInstallProfileColors()` after the
first telemetry poll: for slots 0..3 it reads `/u/app/hc/{slot}/colr` and,
only if that isn't decodable lamp CBOR, writes `encodeLampColor(0,0,255)`
(the live-observed factory blue). Existing colors are read back, never
clobbered; failures are non-fatal. `writeProfile()` also writes the profile
color. Set `Telemetry.labsColorInstalled` reports success.

## Installed: per-profile CBOR lamp colors
- `peak-desktop/src/lib/lorax.ts`: `PATH.profileColor(slot)` → `/u/app/hc/{slot}/colr`,
  `encodeLampColor(r,g,b)` / `decodeLampColor(bytes)`, `PATH.sessionColor` → `/p/app/thc/colr`.
- Format (35 B, verified against live reads fw AW/api 39):
  `{"lamp":{"name":"solid","param":{"color":H'RRGGBB'}}}`
  - `/p/app/ltrn/colr` …`430c1020` · `/u/app/hc/0/colr` …`430000ff` · `/p/app/thc/colr` …`43ffffff`
- Tests: `lorax.test.ts` — byte-exact vs all three live reads. **13/13 pass.**
- Live verification still needed (device dark at sweep time): read/write
  `/u/app/hc/{slot}/colr`, per-profile boost + live target. Use `sweep.py` read-only first.

## Sweep notes (do not trigger)
Never touch: `/p/app/facr` (factory reset), Pup trigger char, Silabs OTA.
Naive `FILE_*/STAT_SHORT/WATCH` probes return Lorax errors 22/17/88 — they need
proper file-handle framing (open → handle → read/write), not raw payloads.
`GET_LIMITS (0x02)` = `7d0028000800` → 125/40/8 (confirmed live).

## Live-confirmed VFS (fw AW, api 39, ser 721AD-BRBA283-00808)
Lorax `e276967f…`, Pup `420b9b40…` (hidden, filtered by official app).
Write-only: `/p/app/mc`, `/p/app/ltrn/cmd`, `/p/app/facr`.
Missing: `/u/app/hc/0/phcl`, `/p/app/ltrn/scpd`, `/p/fault`, `/d/`, `/p/dev/log`.

## Next
1. Power/pair device (hold power → blue bar, close phone app).
2. Run `sweep.py` read-only, then one CBOR color write + read-back.
3. Then sweep `STAT_SHORT/WATCH/FILE_*` with proper framing + Pup enumeration.
