---
name: store-the-checked-version
description: Store the version of a film that was checked in the factory's media storage, and write its address in the film's record (film.json), so the film opens at media.sanctuaireagentique.com for a person signed in to Miadi. Use after a version is checked, and when asked to "store the film", "put v4 online", "make the film open in the episode", "give me the link of the film", or when an episode's page or list_episode_media says a version is not stored. Also says where another finished piece goes (a song, an explainer). Never for a take, a capture, a ceremony file or a companion's voice.
---

# Store the version that was checked

A render is not in git, so a film that only sits in `exports/` is on one machine. This step comes after a
version is checked and before anyone is told it can be watched.

```bash
S="${CLAUDE_PLUGIN_ROOT}/scripts/store_version.py"
python3 "$S" <episode>/film/<folder> --dry-run      # what it would store, and the address
python3 "$S" <episode>/film/<folder> --by "<who>"   # the version in force, or --version vN
```

1. **On gaia.** The storage is reached there, by `miadi-media`. When the film was rendered on another host, copy
   the render to gaia and give it with `--file`. The script refuses a file whose sha256 is not the one
   `film.json` holds under `made[]` for that version.
2. **Only a checked version.** A version whose `state` is not `checked` is refused. Finish the check first. So is a film
   whose `name` cannot be an address (lowercase letters without accents, digits, hyphens): the script says which name can.
3. **One place for the address.** The script writes `versions[].media` in `film.json` and nothing else. A film has
   no entry under `media:` in `episode.yaml`: the episode's page, the media door and the connector read `film.json`.
4. **Commit and push** `film.json`, by the command the script prints. The film's address is read from the record,
   so an uncommitted one is on this host only.
5. **Look.** Open `https://media.sanctuaireagentique.com/<episode number>/<film name>` in a browser signed in to
   Miadi. It opens the version in force. `/<film name>/v3` opens that version when it is stored. Give the person
   this address, never one from `miadi-media url`, which ends after minutes and opens for anyone who holds it.

## A finished piece that is not a film

A song, an explainer or a picture sheet is stored with

    miadi-media put <file> --nature rendering --stage distributed --episode <episode folder name> --title "<title>" --by "<who>"

The command prints the entry to add under `media:` in the episode's `episode.yaml`. Add `name: <short-name>` to it when
the piece should open at `/<episode number>/<short-name>`. Commit that file and push.

## What is never stored

Takes, captures, ceremony files and a companion's voice. Who reads them is settled in
miadi-ceremony://fa3864d2-e47e-4b3c-86d4-af7b8ed85d39. `miadi-media` refuses their folders, and a file copied out of
them is still one of them. A link for someone without an account is created by a person, not by an agent.

jgwill/Miadi#1218 holds the storage, jgwill/miadi-orchestration-kit#255 the film's workspace.
