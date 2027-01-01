# The G.Music Assembly's profile

The habits of the Assembly this software was first written for: Gerico1007's music atelier, on a host
called eury. It is an example, and what that host uses. It is not needed to run an Assembly.

```
ASSEMBLY_PROFILE=gmusic
```

What it adds, beside the core agents:

| seat | adds |
|---|---|
| A1 JamAI | the composition and recording folders, the two watches, the closing brief for Nyro |
| A4 Nyro | the date its autonomy was widened |
| A6 Populus | the Berceuse studio, the two sessions it leads, Tilia as a remote |
| A7 Studio | the threads at the messenger's, the Fil app on Tilia, the television and iPad rules |

`profile.conf` calls the messenger Sugi, turns Suno on and points at jamai-core's checkout. Each of
these needs its program on the host. When one is not there, that part is left out and the seat opens.

## What is not here

- **The permissions.** The lead of the G.Music Assembly lets Populus publish a finished film, JamAI
  publish a melody and the studio show a score on a public page. Those are that person's words, on that
  host. They are in `~/.config/assembly/permissions/` there, and nowhere in this repository.
- **The folders and devices.** They are in that host's `~/.config/assembly/teams.json`.
