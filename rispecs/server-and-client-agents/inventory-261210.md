# Host inventory against the wheel, measured 2026-12-10

Measured by the lane t8-agent-kinds-plan-2612102223 on gaia, read-only, at 23:26 local (2026-12-11 04:26 UTC), after gaia restarted at 22:30. eury has been up since 2026-10-30 22:50.

## How it was measured

- The wheel: `GET http://127.0.0.1:8040/api/nodes?limit=all` (921 nodes), kept the nodes whose `metadata.kind` is `host`, `tenant` or `service`, and placed each on a host by the `host-<name>` part of its id.
- gaia: `systemctl --user list-units --type=service,timer --state=active --no-legend --plain` as `mia`.
- eury: the same command over `ssh -o BatchMode=yes eury`, as `mia`.
- Desktop session units (D-Bus, PipeWire, Plasma, xdg portals, gvfs, keyring, snap, fluidsynth) are left out on both hosts.
- Accounts: `getent passwd` and `loginctl list-users` on each host.

Repeat it with the same commands. The wheel's own `reconcile_infra_state` (medicine-wheel MCP) computes the same four states from a declared and an observed list.

## What the wheel holds

| host | host node | tenant nodes | service nodes | last written |
|---|---|---|---|---|
| gaia | `node:land:host:gaia` | `mia` only | 24 (hermes-gateway-laskmi twice) | 2026-10-03 (three nodes); the rest 2026-08-05 to 2026-08-12 |
| eury | `node:land:host:eury` | `mia` only | 13 | 2026-08-16 |
| ilex | two: `node:land:host:ilex` and `infra:host:ilex-android` | two for one account (`u0_a194`) | 17 | 2026-08-16 |
| none | | | 1 (`veritas-stc-surface`, no host) | 2026-08-02 |

ilex was not measured tonight.

## gaia

Host facts: the wheel says Ubuntu 22.04 and kernel 6.8.0-138. Measured: Ubuntu 22.04.5, kernel 6.8.0-149.

Accounts on gaia: `mia` (1007), `ava` (1212), `tushell` (1414), `guillaume` (1008), `jgi` (1000), `gmusic` (1004), `jeremy` (1005), `ellia` (1003). With a login or lingering session: jgi, mia, guillaume, ava, tushell. The wheel holds a tenant for `mia` only.

58 units run as `mia`.

### Running and registered (14)

- `asterion-server.service`
- `asterion-tailscale.service`
- `hermes-gateway.service`
- `iaip-server.service`
- `iaip-tailscale.service`
- `ilex-tunnel@fw.service`
- `ilex-tunnel@mw.service`
- `ilex-tunnel@prec.service`
- `miadi-server.service`
- `ngrok-miadi.service`
- `stateloom-tailscale.service`
- `tide-runtime.service`
- `tmux-server.service`
- `tmux-save.timer`

### Running, not on the wheel (44)

- `cloudflared-sanctuaireagentique.service`
- `eury-audio-push.service`
- `eury-episodes.service`
- `eury-studio.service`
- `kherix-api-relay.service`
- `kherix-episode-companion.service`
- `kherix-github-participant.service`
- `laskmi-api-proxy.service`
- `laskmi-webhook-relay.service`
- `miadi-connector.service`
- `miadi-mail-events.service`
- `miadi-phone-capture.service`
- `miadi-pi-network-hub.service`
- `miadi-receptions.service`
- `miadi-witness.service`
- `openclaw-gateway.service`
- `stateloom-canvas.service`
- `stateloom-hub.service`
- `tailnet-avadi.service`
- `tailnet-kherix.service`
- `tailnet-laskmi.service`
- `tailscale-svc-miadi.service`
- `trading-tailscale.service`
- `asterion-coaia-sync.timer`
- `asterion-pg-backup.timer`
- `asterion-tailscale-cert.timer`
- `factory-intake-deliver.timer`
- `iaip-tailscale-cert.timer`
- `miadi-data-backup-offsite.timer`
- `miadi-data-backup.timer`
- `miadi-delivery.timer`
- `miadi-feedback.timer`
- `miadi-inventory-nightly.timer`
- `miadi-redis-backup.timer`
- `miadi-run-drafts.timer`
- `miadi-watchdog.timer`
- `plasmashell-watchdog.timer`
- `stateloom-tailscale-cert.timer`
- `tailscale-vip-ensure.timer`
- `tide-agents-return.timer`
- `tide-store-prune.timer`
- `tmux-server-watch.timer`
- `trading-tailscale-cert.timer`
- `workspace-maintenance-nightly.timer`

### On the wheel, not running under that name (7 names)

- `voice-mcp fleet`, `jgt trading stack (docker compose)`: registered without a unit name, so a unit list cannot confirm them.
- `hermes-navigator.service`, `hermes-gateway-laskmi.service` (two nodes): no active unit of that name.
- `stateloom-mcp :4794`, `stateloom-canvas :4602`, `:4600`, `:4598`, `stateloom-hub (bridge)`: registered on 2026-08-06 as terminal-scope processes. Today `stateloom-canvas.service` (127.0.0.1:4598) and `stateloom-hub.service` (127.0.0.1:4599) run as user units, so the same services are registered under an older shape.

## eury

Host facts: the wheel says Ubuntu 24.04.4 and kernel 7.0.0-28. Measured: Ubuntu 24.04.5, kernel 7.0.0-38.

Accounts on eury: `gmusic` (1000, Jerry), `mia` (1007), `ava` (1212), `nyro` (1313), `paj` (1314, lingering), `masso` (1316), `jerry` (1317). The wheel holds a tenant for `mia` only. `gmusic` runs Claude Code, Codex and ChatGPT sessions (process names, not units, since his units need his account to read).

9 units run as `mia`.

### Running and registered (0)

None.

### Running, not on the wheel (9)

- `hermes-gateway.service`
- `ilex-tunnel@fw.service`
- `ilex-tunnel@mw.service`
- `miadi-server.service`
- `qmd-mcp-http.service`
- `qmd-mcp-tunnel.service`
- `tide-runtime.service`
- `tide-store-prune.timer`
- `workspace-maintenance-nightly.timer`

### On the wheel, not among the user units read (13)

Registered on 2026-08-16. Corrected 2026-12-11 by the A2 pass (jgwill/miadi-orchestration-kit#237): the 11 `tailnet-peer@` forwarders are system units and run, `docker-compose:tailnet-gw` runs under docker, and `pixel-recorder-eury` is a process of gmusic's. None of them is a user unit of `mia`, which is all this reading covered.

- `tailnet-peer@ilex-fw.service`
- `tailnet-peer@ilex-mw.service`
- `tailnet-peer@ilex-workspace.service`
- `tailnet-peer@ilex-clip.service`
- `tailnet-peer@ilex-ritual.service`
- `tailnet-peer@ilex-episodes.service`
- `tailnet-peer@ilex-synth.service`
- `tailnet-peer@ilex-jamai.service`
- `tailnet-peer@ilex-nyro.service`
- `tailnet-peer@ilex.service`
- `tailnet-peer-nat@ilex-aureon.service`
- `pixel-recorder-eury`
- `docker-compose:tailnet-gw`

## What this says

- The wheel's picture of gaia stopped in early October. The factory's own services added since (the connector, the witness service, mail events, phone capture, receptions, the Pi Network hub, the Kherix units, the eury apps served from gaia) and every timer except one are absent.
- The wheel's picture of eury is the August tailnet-peer layer. Its forwarders still run as system units (corrected above). The factory that runs there now (`miadi-server`, tide, hermes, the QMD MCP) is absent.
- Of the tenants, only `mia` is recorded on each host. The accounts of Ava, Tushell, Nyro and the people are not.
