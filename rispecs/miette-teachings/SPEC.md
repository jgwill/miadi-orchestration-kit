# miette-teachings: Miette's teachings for a person's agent, from the kit

Specification (RISE), drafted 2026-11-29 on eury by the Mino witness seat, in the worktree
`/workspace/repos/jgwill/miadi-orchestration-kit.wt-miette-teachings`. It proposes where the kit connects to the
teachings the factory offers through Miette, and in which plugin. It is a specification only. Nothing under
`claude/` changes in this pass. Its companion in the factory is the specification of teachings on the Chronicle TUI
(miadisabelle/mightyeagle, `rispecs/chronicle-tui-teachings/chronicle-tui-teachings.rispec.md`).

Guillaume, 2026-11-29, in his own words to the witness seat:

> one of the teaching that we're doing, this should be available in the orchestration kit as a plugin. So you
> investigate the orchestration kit to see where we could set up our relationship between the teaching that the
> factory is actually offering through Mieta. And obviously we will want a plugin that connects to that. So it
> should include like listing the actual teaching that are there. It should enable us to actually request for
> teaching. It should also enable us to access teaching that we that are currently in progress because they could
> be in a PR review.

> So Jerry will look at the orchestration kit, the plugin that we're proposing where he could access the teaching,
> and also just comment and follow up basically so we could continue this work.

## R · What exists (measured 2026-11-29)

**In the factory** (jgwill/Miadi `445636d3`, served on gaia and on eury):

- A teaching is a Markdown file `<episode>/teachings/<slug>.md` in the Chronicle, with a front matter of plain
  `key: value` lines and one paragraph per idea (`packages/teachings/README.md`). The specification is in Episode
  573 (miadi-chronicle://573), `rispecs/teachings/teachings.rispec.md`. Teachings exist in Episodes 44, 75, 257,
  573 and 575.
- A request for a teaching is one JSON line in Episode 573's `teachings/requests.jsonl`. Later lines move it through
  the stages `evaluating`, `host-found`, `episode-proposed`, `drafting`, `in-review`, `revising`, `written` and
  `spoken`.
- The section `/teachings` (`app/teachings`) lists teachings, shows one, and takes a request.
- The doors (`app/api/teachings/*/route.ts`):

  | door | methods | who |
  |---|---|---|
  | `/api/teachings/requests` | POST | a signed-in person, by session or by a person token (`identityOf`, `lib/identity.ts:146`) |
  | `/api/teachings/answers` | POST | a signed-in person |
  | `/api/teachings/prompts` | POST | a steward |
  | `/api/teachings/stewardship` | GET, POST | a steward only (403 for anyone else) |

  No door lists teachings or requests to a person who is not a steward. The page reads them on the server.
- `@miadi/teachings` is not on the npm registry (404, 2026-11-29). The factory imports its source.

**In the kit** (`028476a`):

- `claude/miette` 0.1.0 holds Miette's voice: the two-eyed output skill, the `two-eyed-translator` agent, and a Stop
  hook that blocks an output whose relational share is under its floor. It is not in the marketplace.
- `claude/miette-plan-insight` 0.1.5 opens a Miette seat beside a plan. It is in the marketplace.
- `claude/miadi-mentorship` 0.2.0 is a draft: a seat that mentors another user's session on the same host and
  records each step as a CloudEvents event. It was composed from the run in which a seat watched Jerry's sessions on
  eury. It is not in the marketplace.
- No plugin, skill or script of the kit reads, requests or follows a teaching.

**The hosts and the people** (`skills/miadi-hosts/SKILL.md` in jgwill/Miadi, 2026-11-25):

- gaia is Guillaume's factory, and eury is Jerry's, serving miadi.gmusicassembly.com. Each has its own factory and
  its own Chronicle clone. Eury's clone has no scheduled pull (H4 of jgwill/Miadi#1098).
- Jerry's factory record gives `github_handle: Gerico1007`. He has `write` on miadisabelle/mightyeagle. He is not a
  collaborator on this repository, which is public, so he can read this PR and comment on it but cannot be assigned
  to it.

## I · Intent

**Desired outcome.** A person working with an agent, such as Jerry with his agent on eury, installs one plugin from
the kit. Their agent then lists the teachings the factory holds and reads one in the terminal with its doors. It
asks for a new teaching in the person's own words, under the person's own token, and follows each request and
each teaching in progress until it is written and spoken. That includes a teaching proposed in a pull request.

**Current reality.** The factory holds teachings and takes requests. An agent outside the factory's page can reach
neither, except by reading the Chronicle's files on the host where they happen to be.

**Boundaries.**

- The plugin never writes a teaching. Miette's seat writes it in the factory (S3 of Episode 573's specification).
- A request is kept in the person's exact words. The agent may help the person phrase it, and what is sent is what
  the person approved.
- The plugin speaks with the token of the person asking, checked with `GET /api/identity/me` before the first
  request. It never sends a request with another person's token.

## S · Specify

### Where it lives: a new plugin, `claude/miette-teachings`

| place considered | why not |
|---|---|
| `claude/miette` | A person who installs it for teachings also gets its Stop hook, which blocks outputs. Teachings must not come with a hook that changes how every reply ends. |
| `claude/miadi-mentorship` | It records a mentor seat's steps over another person's session. Reading and requesting teachings is the learner's side. The mentor uses this plugin (below). |
| `claude/miadi-chronicle-episode-kit` | It writes episodes. The door that records a teaching on an episode (`chronicle_episode_teaching`, Next 7 of Episode 573) belongs there. A learner does not need the episode kit. |

The name follows `miette-plan-insight`: Miette's name, then what she offers.

### Parts

- **`scripts/teachings.mjs`.** Node 18 or later, no npm dependencies, same floor and exit codes as
  `miadi-mentorship`'s scripts.

  ```bash
  node "${CLAUDE_PLUGIN_ROOT}/scripts/teachings.mjs" list [--episode <n>] [--term <t>] [--applies-to <key>] [--json]
  node "${CLAUDE_PLUGIN_ROOT}/scripts/teachings.mjs" show <episode>/<slug> [--json]
  node "${CLAUDE_PLUGIN_ROOT}/scripts/teachings.mjs" request "<question>" [--about <address>]... [--how typed|dictated] [--dry-run]
  node "${CLAUDE_PLUGIN_ROOT}/scripts/teachings.mjs" in-progress [--json]
  ```

  - `list` gives each teaching's title, the question it answers, its teacher, its episode and the terms it explains.
    `--applies-to` filters on the front matter key that the Chronicle TUI specification proposes (`applies_to`).
  - `show` prints the text, then its doors: `<factory>/teachings/<n>/<slug>`, the episode's address
    (`miadi-chronicle://<n>`) and the voice message, when there is one.
  - `request` sends `POST /api/teachings/requests` with `question`, `about` and `how`, and prints the request's `at`
    and whether the circle heard it (`spoken` or `owed`, with the reason). `--dry-run` prints the body and sends
    nothing.
  - `in-progress` lists requests at a stage before `written`, each with its stage, its host episode and who holds
    it. It also lists the open pull requests labelled `teaching` in the repositories named by
    `MIADI_TEACHINGS_REPOS`, read with `gh`.
- **`skills/teachings/SKILL.md`.** When a person or their agent asks how something in the factory works, the agent
  lists, reads the closest teaching, and gives its doors. When none answers, the agent offers a request and sends
  it only after the person approves the exact words. The skill also says which token speaks as whom (see
  Boundaries).
- **Commands.** `/teachings` (list, or show when given `<episode>/<slug>`), `/teach-me "<question>"` (request,
  dry run first), and `/teachings-in-progress`.
- **No hooks.** Nothing loads at session start.
- **A marketplace entry** in `.claude-plugin/marketplace.json`.

### Where it reads

The factory owns the shape of a teaching. The plugin reads through the factory of the host the person signs into,
and two read doors are needed there. Both are listed as steps of the Chronicle TUI specification in Mighty Eagle:

| door | answers |
|---|---|
| `GET /api/teachings` | every teaching: slug, episode, title, teacher, answers, explains, and applies_to once it exists |
| `GET /api/teachings/requests` | the requests the person may read, each with its state (`requestStates`) |

Until they exist, `list`, `show` and `in-progress` take `--root <chronicle>` and read the files directly. That path
reads only the keys `packages/teachings` names. It shows that it is reading a clone, and how old the clone's last
commit is, because eury's clone may be behind gaia's (H4).

### Configuration

| variable | use |
|---|---|
| `MIADI_API_URL` | the factory of the host, for example `http://127.0.0.1:3335` |
| `MIADI_PERSON_TOKEN` | the token of the person asking. Checked with `/api/identity/me` and never printed |
| `MIADI_CHRONICLE_ROOT` | the Chronicle clone, used for `--root` and for the episode doors |
| `MIADI_TEACHINGS_REPOS` | repositories whose PRs labelled `teaching` count as in progress. Default `miadisabelle/mightyeagle jgwill/Miadi jgwill/miadi-orchestration-kit` |

### With the mentorship plugin

A mentor seat (`claude/miadi-mentorship`) that sees the mentee run a command calls
`teachings.mjs list --applies-to <command>`. When a teaching exists, it offers it to the mentee and records the offer
as an event. This depends on the mentorship plugin's own steering rules (a person's go and a clear pane guard).

## E · Export

1. Jerry reviews this specification on its PR and comments.
2. The factory gets the two read doors (Mighty Eagle specification, step 3 of its doors).
3. `claude/miette-teachings` is built from this file: the script with `node --test`, the skill and the commands.
4. Installed on eury for Jerry: `/plugin install miette-teachings@miadi-orchestration-kit`.

**Acceptance.**

- On eury, `teachings.mjs list` and `/teachings` on miadi.gmusicassembly.com show the same teachings.
- `request --dry-run` prints the exact words and sends nothing. A real request appears in Episode 573's
  `requests.jsonl` under the person who asked.
- `in-progress` lists this PR and the Chronicle TUI teachings PR in Mighty Eagle, both labelled `teaching`.

## Held

- **The plugin's name** is a naming decision. Recommendation: `miette-teachings`, after `miette-plan-insight`. The
  other candidate is `miadi-teachings`, after the package `@miadi/teachings`.
- **Assigning Jerry here** needs him as a collaborator on this repository, which only its admin can grant. A mention
  on this PR reaches him without it.

## The strongest thing against this

The factory's page `/teachings` already lists teachings and takes requests. A plugin adds a second surface to keep
true. Its reason is that an agent working in a terminal does not open the page, and Jerry's agent found Mighty Eagle
from the kit without any pointer meant for it. If the two read doors are not built, the plugin reads clones that
can be behind. In that case, a pointer to `/teachings` in the kit's README may be enough on its own.
