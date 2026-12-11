# 05 Specify: each host's inventory on the wheel

The measured state is in `inventory-261210.md`. In short: on gaia 44 of 58 running units are absent from the wheel, and on eury none of the 9 running user units is registered, while 11 of the 13 registered ones are system forwarders that run (F9, corrected 2026-12-11).

## Who keeps it

**D17. The server agent that serves a host's owner keeps that host's inventory. Every other server agent registers what it installs in its own account.**

| host | owner | keeper | until then |
|---|---|---|---|
| gaia | Guillaume | Mia, through `mia@gaia` | |
| eury | Jerry | Nyro, through `nyro@eury`, once Jerry defines him (03, D8) | Mia's seat on eury keeps the tenant `mia@eury` only |
| ilex | Guillaume | Mia, from gaia (ilex runs the wheel itself) | |

- Ava and Tushell register the units of their own accounts on gaia when they install them. A unit that runs in Mia's account and carries another agent (Kherix's three units, 03 D3) is Mia's to register, with a métis note naming that agent.
- A person's own account (`guillaume`, `jgi`, `gmusic`, `jerry`, `jeremy`, `masso`, `paj`, `ellia`) is registered as a tenant only with that person's word. On eury that is Jerry's word, since the machine is his (hosted-witness boundary: say who can read before anything is read).

Ground: Guillaume, take 261210215324: a server agent has "a responsibility to manage and maintain the medicine wheel infrastructure inventory of the host". The `miadi-hosts` skill of jgwill/Miadi already asks the same of host facts: "When a fact here has moved, correct it here, in the same turn."

## How

**D18. An inventory pass uses the wheel's own tools, carried by the server plugin.** The wheel MCP in `claude/miadi-chronicle-episode-kit` offers them (F10).

1. Observe what the keeper's account runs: `systemctl --user list-units --type=service,timer --state=active --no-legend --plain`, then `systemctl --user cat <unit>` for its working directory and stop command, and `ss -ltnp` for the ports its processes hold.
2. Read what is declared: `list_infra_topology` with `perspective: host`.
3. Pass both to `reconcile_infra_state`. It answers each unit as `converged`, `drifted`, `unrealized` (declared, not running) or `undeclared` (running, not declared), and names port collisions.
4. `register_service` each `undeclared` unit under its tenant, and re-register each `drifted` one. Registration merges, so a métis note someone held stays.
5. For each `unrealized` unit, `hold_metis` a note: not running since the pass, by whom. Retiring or deleting the node waits for the host owner's word.
6. `register_host` with the measured OS and kernel.
7. Check tenants against the factory (03, D7): every `local_accounts` entry of an agent on this host has a tenant node, and every tenant of an agent names one.
8. Record the pass as an observation in the episode that holds the work, with the counts of each state.

**D19. When.** In the same turn as the keeper installs, renames or removes a unit, and one whole pass a week. No timer is added until two passes by hand show what one costs. When jgwill/medicine-wheel#118 ships its service-manager adapter, step 1 uses it.

## The first pass

| code | what | by | waits on |
|---|---|---|---|
| A1 | gaia, tenant `mia`: register the 44 undeclared units, note the 7 unrealized names, re-register the stateloom canvas and hub as the units they now are, update the host's OS and kernel | Mia | this plan's review |
| A2 | eury, tenant `mia`: register the 9 undeclared units, re-read the 13 registered ones (11 are system units that run), update the host | Mia's seat on eury | A1, to use the same steps |
| A3 | gaia, tenants `ava` and `tushell` | Ava's and Tushell's seats, or Mia with Guillaume's word | A1 |
| A4 | eury, the tenants other than `mia` | Nyro, with Jerry's word | Nyro's definition (03, D8) |
| A5 | ilex: measure it, then note the second host node (`infra:host:ilex-android`) and tenant node (`infra:tenant:ilex:u0_a194`) as duplicates of the first | Mia | Guillaume's word on deleting them |
| A6 | `veritas-stc-surface`, a service with no host | Mia asks Guillaume where it runs | |

The writes of A1 and A2 go to the chronicle wheel on ilex, which Guillaume owns. They are registrations that merge and can be registered again. Deleting a node is not part of any step.
