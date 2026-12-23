---
name: host-inventory
description: Keep a host's inventory on the medicine wheel equal to what runs there. Load when you install, rename, move or remove a service, timer or port on gaia, eury, hu or ilex, for the weekly pass, or when asked what runs on a host. Triggers on "infra inventory", "register the service", "reconcile_infra_state", "what runs on gaia".
---

# A host's inventory on the wheel

A server agent keeps the inventory of the host it serves (Guillaume, take 261210215324 of Episode 587, miadi-chronicle://587). The design is `rispecs/server-and-client-agents/05-specify-host-inventory.md` in this kit, D17 to D19. The issue is jgwill/miadi-orchestration-kit#237, which holds the record of each pass.

## Who keeps what

| host | keeper | limit |
|---|---|---|
| gaia, ilex | Mia, from `mia@gaia` | |
| eury | Mia's account keeps the tenant `mia@eury` | The other tenants wait for Jerry. It is his machine |
| hu | nobody yet | measure, and say so |

An agent in another account registers what it installs in that account, in the same turn. A person's own account becomes a tenant only when that person says so.

## When

In the same turn as the change, for one unit. Once a week for the whole host. No timer runs it.

## The pass

The tools are the wheel's, `mcp__plugin_miadi-chronicle-episode-kit_medicine-wheel-miadi-chronicle__*`. Load the ones you need with ToolSearch.

1. **Observe**, as the account:

   ```bash
   systemctl --user list-units --type=service,timer --state=active --no-legend --plain
   systemctl --user cat <unit>      # working directory, stop command
   ss -ltnp                         # ports, with the address each one binds
   systemctl list-units --type=service --state=active --no-legend --plain   # system units the keeper installed
   ```

2. **Read what is declared**: `list_infra_topology` with `perspective: host`.
3. **Compare**: `reconcile_infra_state` answers `converged`, `drifted`, `unrealized` (declared, not running) or `undeclared` (running, not declared).
4. **Register** each `undeclared` unit with `register_service`, one at a time, and each `drifted` one again. Registering merges, so a note someone held stays.
5. **Note** each `unrealized` unit with `hold_metis`: not running since when, seen by whom. Deleting a node is the host owner's decision.
6. **Update the host** with `register_host`: the measured system and kernel.
7. **Check the tenants** against each agent's `local_accounts` in the factory.
8. **Record the pass** as a comment on jgwill/miadi-orchestration-kit#237, with the count of each state before and after.

## What the first two passes taught (2026-12-11)

- Name the tenant by its full node id. `owned_by: "mia"` matched the tenant of the other host and wrote gaia's values on eury's service.
- A declared `execStop` can hold a person's guidance on how to stop a service. It reads `drifted`. Leave it.
- An empty value does not clear a stored one. Clear it with `update_relational_node`.
- The same port on two addresses is not a collision. Say so in the note.
- A list of user units does not show system units. The first reading of eury called eleven running forwarders stopped.

🌸: The person who asks what runs on a machine reads an answer that was compared with the machine.
