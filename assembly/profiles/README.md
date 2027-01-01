# Profiles

A profile adds one Assembly's habits to the core agents. None is in force by default. A host names
the ones it wants in `~/.config/assembly/config`:

```
ASSEMBLY_PROFILE=gmusic
```

`assembly-install --profile gmusic` writes that line.

| a profile holds | where |
|---|---|
| how the Assembly is called and which tools it uses | `profile.conf`, limited to `ASSEMBLY_NAME`, `ASSEMBLY_MESSENGER_NAME`, `ASSEMBLY_JAMAI_MCP`, `ASSEMBLY_SUNO`, `ASSEMBLY_STUDIO_ROOT` |
| text and tools added to an agent | `agents/<core agent>.md`, the same format as `integrations/` |

**A profile never holds a permission, a person's name, an address or a token.** The other keys of a
`profile.conf` are ignored, and permissions are read from one place only, the person's own
`~/.config/assembly/permissions/`, where each one names who gave it and on which host. See
"Standing permissions" in the [README](../README.md).

A person's own profile lives in `~/.config/assembly/profiles/<name>/` and is found first. For a few
lines about one agent, a profile is not needed: `~/.config/assembly/agents/<agent>.extend.md` is added
to that agent.

[`gmusic/`](gmusic/) is the G.Music Assembly's, kept as an example of a lived-in Assembly.
