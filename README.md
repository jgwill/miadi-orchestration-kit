# miadi-orchestration-kit

The agent-host side of the Miadi Factory: Claude Code plugins, host-neutral skills, hooks and apt packages. With them an agent opens and closes Chronicle episodes, records its own session, comes back after a reboot, and puts its work in front of a person who can judge it.

- Docs site: https://docs.miadi-orchestration-kit.jgwill.com
- For agents: [`llms.txt`](llms.txt)

## Start here: the chronicle-episode skill

The Miadi Factory makes agent-made work inspectable and revisitable. It connects the originating question, the session trace, the interface evidence, explicit criteria, and a person's judgment. A Chronicle episode is where they meet, so [`skills/chronicle-episode`](skills/chronicle-episode/SKILL.md) is the skill this kit is used for. It is the one entry point for episode work on any host: mint a vessel, prove its five stages, register it on the chronicle wheel, relate inquiries and lineage, raise Attention items, open ceremonies and talking circles, add Miadi reviews.

One copy of the skill lives here. The `miadi-chronicle-episode-kit` plugin links it in, and [`scripts/install-chronicle-skill.sh`](scripts/install-chronicle-skill.sh) points every other skill layer on a host at it. [`jgwill/Miadi`](https://github.com/jgwill/Miadi) builds the runtime the skill calls: the episode API, the `@miadi/*` packages, the web app, the chronicle and review services.

| An episode needs | Carried by | Status (by Guillaume to help agents with what is) |
| --- | --- | --- |
| its vessel, five stages, ceremonies and reviews | [`claude/miadi-chronicle-episode-kit`](claude/miadi-chronicle-episode-kit): the skill, a hook that refuses `mkdir` under the chronicle root, and the inquiry-weave, miadi-voice and chronicle wheel MCP servers | ACtively used by all sessions |
| the sessions that worked in it | [`claude/miadi-session-observability`](claude/miadi-session-observability): each session's binding line names the episode it works in | ACtively used by all sessions to capture hooks etc.  Since my last update here, I saw few of my agents using  `@miadi/hooks-interpreter` when I asked to use content from another session (probably as 'cross-session-continuity' or other academic terms where we relate two sessions, in future exploration, there will be how can what we call a 'miadi-ceremony' includes participating sessions inside of it? Which imply the question: how will a 'ceremonial-agent' use our session-interpreter to store agent's participating interpretations of their human driver and their work and session-crossing? (I have not planned this to look that nice, hopefully it will make semantic sense later on... because I am really struggling with our empty miadi-circle and their empty ceremony and actually no sessions are automatically associated with a ceremony and its diary entries were created manually... I guess that later in the cycle, human will interact with the Talking Circle's ceremony and the ceremonial-agent responsible of the talking-circle will route toward existing session or new one to advance the purpose of the circle and human will just have to monitor the circle or have their personal agent interact in the circle for them (ex. Iggy/Cosmos and agent type like Meta Muse)) |
| a companion seated in it | [`claude/mia-episode-companion`](claude/mia-episode-companion): a voice take from the phone lands in the episode and wakes Mia | I used it a lot since last time, made few fine tuning and integration with the `@miadi/stateloom*` so that we are capable to integrate with an episode and its miadi diagrams systems modeling capabilities (still in alpha versions, see repo `jgwill/smcraft` and inside a session there I am having the documentation of that jgwill/smcraft documentation attempting to be relational in a level I expect we will not reach it but it will get better for sure... ) |
| its screenwalks | `screenwalk-presence` in [`claude/miadi-witness`](claude/miadi-witness), and `/close-screenwalk` in `mia-episode-companion`, whose closing reaches the review | I dont know what was on this line but seems like really relevant episode I did not necessarely updated since the last updates in here.  This line should be considered to get them, anylyze context and upgrade chapters, intent, script, relate work since now and last time I did this statuses and this line should be updated accordingly as if that was my new status with related episode upgraded (agent's session doing that will put its treable session in the line after its work |
| media from its reviews | [`claude/miadi-deepdiver`](claude/miadi-deepdiver): Gemini notebooks from the episode's reviews and screenwalk videos | I loved where we were capable to create few new artefacts with the Deep Diver's studio but the process of reviewing Outline I state in my `SCRATCHPAD-261113.md`://2611220400="Editorial Review of Deep Diver Video Overview Outline approval process" which extends beyong just Outlines review, approval and intelligent correction according to what is needed (ex. the script of an episode propose an Outline that we want to review at any time (it's a non-linear editing eco system we are creating ;)  therefore this is obviously incomprehensible from Western Culture and methods therefore hard to finish now.. for sure the miadi-notebook section could be extended to consider independently of what Google's Gemini Notebook is currently offering us (pretty much like we would want to completly replacing it with our own logics, there's things we can't depend on doing into Google's Gemini Notebook but need to handle internally and then another kind of logics (that I would like to know how it is called, maybe a bridge to Google's Gemini Notebook does whatever steps required to apply our Outline review and revision directions given that all the decision-framework and data is into the Factory's data before leaving to Google's Gemini Notebook so we dont depend on the provider for that authorial/editorial choices (if that is called like that)... |
| a person's judgment | `miadi-witness` and maybe other stuff that I dont know but it has evolved | first impressions William can play, revisions held until he answers or (updates: a decision model (deterministic policy implied in miadi-chronicle://564 is able to make that revision decision and carry it on further (that imply responsability of a human in relation to the said decision model that the revision was originally needing judgment for session continuity/follow up (that means something will continue in time later) ;The format  miadi-chronicle://550 with all newly reviews that has screenwalks in their title to understand what is hapenning with what Iggy stated doing recently for me.  the `/screenwalks` of the factory will also become important for non-linear editing soon.. see miadi-review://7ac38930-4036-4dc2-a2d6-2dce6dc0baa7 and miadi-review://f9d6fb1e-75f4-4635-96d9-8f2d0bcff5eb and soon we'll have a protocol for receiving community-inquiry :)  (that community-inquiry probably evolve see the whole `/research` and what you can actually do with inquiries in the factory (`@miadi/reference-ui` might help))|
| its commands on a machine | the `miadi-chronicle-client` package (`mkepisode`, `inquiry-weave`, `passages`, the MCP servers) and `miadi-terminal` (clickable `miadi-chronicle:` references) |  An obvious desire to be capable to have pure client to run outside of server host which we are not quite there yet, it is getting better....  Potential next episode: "Create a Storage Provider using CloudFlare R2".  UPDATE: 2611280909 I am tired of editing this file, I just know the filesystem of the factory has evolved using the `@miadi/connector` and other mecanism... this line might need updates... |
| explicit criteria | no kit lane yet |  ... |

Guides that go with this README: [the order of episode work](docs/chronicle-episodes.md), [the glossary](docs/glossary.md), [machine setup and recovery](docs/machine-setup-and-recovery.md), [adding to the kit](docs/adding-to-the-kit.md).

## G.Music Assembly team layer

[`assembly/`](assembly/) carries the G.Music Assembly's portable team layer: seven agent seats, A1 to A7, that anyone can install on their own (`assembly-install`, or `assembly-init` with an AI agent they already have), with the G.Music habits kept as an optional profile, `asgo` / `asgox` / `asgoh` launchers, bell and trace tools, the Hermes seat contract, Sugi handoff boundary, and the questions-and-answers service. It is an optional layer, not a replacement for the kit's T-team catalog or Miadi's runtime identity. A Miadi host that wants only the launchers installs the optional apt package `miadi-assembly` (see [Apt packages](#apt-packages)), which carries the published release 0.1.0, the seats A1 to A6, with the kit's own Node. The A7 studio is in the source only. Its host-neutral installation and full ask-to-archive trace are in [`assembly/docs/KIT-INTEGRATION.md`](assembly/docs/KIT-INTEGRATION.md); its import record and deferred decisions are in [`assembly/docs/reports/2026-12-22-assembly-into-kit.md`](assembly/docs/reports/2026-12-22-assembly-into-kit.md) and, for A7, [`assembly/docs/reports/2026-12-28-a7-into-kit.md`](assembly/docs/reports/2026-12-28-a7-into-kit.md).

## Teams

Seven teams share this kit since 2026-09-28. Each writes its practice here as a skill or a plugin. Leads, sessions and status: [`teams/README.md`](teams/README.md), and [`teams/teams.json`](teams/teams.json) for machines.

| Team | Works at | Ships here | Guillaume's notes on the team | 
| --- | --- | --- | --- |
| T1 Session continuity | the machine | `miadi-session-observability`, the `miadi-tide`, `miadi-tmux` and `miadi-terminal` packages | |
| T2 Event path | the application, (other roles where events gets interpreted like by maybe something like `/workspace/repos/miadisabelle/jamai-core/publish/jamai-hub` (repo miadisabelle/jamai-core) | {{ maybe the operator's desk could ship and informs on the whole `@miadi/hooks*` if relevant, we'd have to ensure that the plugin in maintained automatically as part something that goes with other skills into something like `/a/src/Miadi/skills/miadi-t2-event-operator-desk-plugin` (implying that when we work on packages like `@miadi/hooks-core` or `@miadi/hooks-interpreter` (or any others) the factory do a pas to publish a new version of the miadi-operator-desk plugin so that agents are informed of this session type they can create with thei agent | the whole column 'Ships here' has food for thought and potential action from agent |
| T3 Witness | between William and the building teams | `miadi-witness` |  How our agents in a Wintess mode (or this session type) can observe contrast between two RISE framework specs (including its 3.x version diagrams) and present that to the human and other agents that were not present to witness and push that value of witnessing further (needs sources and ceremonies to respect the term of the Indigenous Science)|
| T4 Chart path | the application | [`skills/chart-path`](skills/chart-path/SKILL.md) | Got little clarity since this last weard ways of stating about this here and it is as simple as Strategic Planning using anything but none of the Western Culture Methods and given that all models we currently use are from them, it always oscillate between looking great with wording planning planning planning talking talking talking and no experimentation and work is actually executed..   Relates to project Asterion miadi-chronicle://060 ;  I guess that futurely there could be a transitionary subdomain 'cosmos.' created to try  to represent this Creator's orientation that aligns with Robert Fritz's and general orientation of Indigenous people (when decolonized ;) )|
| T5 Production context exploration | before an episode | [`skills/production-context-exploration`](skills/production-context-exploration/SKILL.md) (first-version practice) |  Like many things I dont want to turn into miadi-chronicle:// right away, that is meant to be the part of the 'germination phase' where concepts and explored ideas are not choosen as vision (not all of them obviously) being part of a creative-process that will lead the to a created miadi-chronicle.  My motivation for this team is due to a F@#$(@# mess into some of my miadi-chronicle due to an unclear vision at the beginning, leading to a lack of structure and so much files and folders that nobody even agents can't comprehend what happened.  It is meant also to try to isolate concepts into intellectualizable chunks for human to discuss about and propose them to the community as potential miadi-chronicle://.  I created miadi-chronicle://548 to illustrate that as we have not choosen "An Adequate Event-Driven-Broker" for the Miadi Factory yet and potential exploration in screenwalk could be the subject of a new chronicle (ex. with CloudFlare Queue) |
| T6 Production | after an episode | `miadi-deepdiver`, `miadi-film` (the assistant editor) | I dont know what this line contained but might be restored along with my newly opened miadi-workspace for an episode with a full timeline built by the agent.  It includes more than just these two shipped plugin which this line could be edited a little... I am thinking of at leant the relation to miadi-chronicle://550 screenwalk format and the registry which Iggy has badly designed to be all registered in miadi-chronicle://257 (SharedSpark) for which we will have a refactoring soon but that needs care...)|
| T7 Operator desk | between William and the whole factory | `miadi-operator-desk` |   I talked about it in other points, it makes more sense and when you start a session-type with your agent with T7, it loads up MCP, skills and hooks in relation to being helped.  Obviously the `mia-episode-companion` could load it up and feed it up and later it could even become with its own UI. |
| T8 DevOps | | | That line needs filling of other fields, that includes my relation to Mia within Episode as DevOps companion and all other parts of the systems that serve this|

Results the teams made that can be used again, in an episode, a documentary or a Page post: [`catalogue/README.md`](catalogue/README.md).

## Claude Code plugins

Add the marketplace once, then install by name:

```bash
claude plugin marketplace add jgwill/miadi-orchestration-kit
claude plugin install miadi-chronicle-episode-kit@miadi-orchestration-kit
```

A plugin outside the marketplace loads from a checkout with `claude --plugin-dir <kit>/claude/<plugin>`.

| Plugin | Use it for | In the marketplace | Guillaume's directions  |
| --- | --- | --- | --- |
| [`miadi-chronicle-episode-kit`](claude/miadi-chronicle-episode-kit) | minting, registering and closing Chronicle episodes. A hook refuses `mkdir` under the chronicle root. Carries the inquiry-weave, miadi-voice and chronicle medicine-wheel MCP servers | yes | |
| [`miadi-chronicle-client`](claude/miadi-chronicle-client) | reading episode evidence and text, submitting requests through the factory connector, and naming screenwalks | yes | |
| [`miadi-session-observability`](claude/miadi-session-observability) | every Claude Code event under `<root>/<session_id>/`, a binding line per session (tmux pane, command line, names, team, episode), and the session-continuity skill | yes | Has evolved a lot and has more and more Interpretability.  Future steps will be in relation to the "Shared Tide Cockpit" sessions (or when you join sessions to a ceremony, it becomes observable by all participant and this plugin in the door for it.  (that needs review) |
| [`miadi-witness`](claude/miadi-witness) | threads by team and seat, William's asks ledger, an editor pass on replies, the session inventory with team fit, spoken first impressions, screenwalk presence | yes | Had got more work, it also had an Indigenous Science invitation to study what is a Witness in a ceremony to add respect to the use of the word which is in progress.  For now, there is a relation to the Continuity(T1) and Events(T2) session-type (or teams as this would be renamed) - I suspect that this will have its own service like the `mia-episode-companion` plugin and needs careful abstractions of all modules and components so that we can conceive such plugin easiely.  I suspect that the PR jgwill/miadi-orchestration-kit#44 built within the Miadi-SharedSpark playground would help identify all capabilities implied in a companion of this type (not just DevOps, Musical but Witnessing...). That will need a deep-research-foundations in `@miadi/foundations` and potential next steps on each relations it hold. |
| [`mia-episode-companion`](claude/mia-episode-companion) | Mia bound to one episode: a voice take from the phone wakes the session, and answers pass a developmental editor | yes | I love it.  Will need just a little more care on how could we represent (or have another device) syncing (like a monitor) with that companion when it shows Miadi System Diagrams (`@miadi/stateloom*`)? |
| [`orpheus-companion`](claude/orpheus-companion) | Orpheus, a companion for music, in a conversation started on the phone page. It reads the notes of a recording and renders scores, on the code of `mia-episode-companion` | yes | |
| [`miette-plan-insight`](claude/miette-plan-insight) | Miette reads a plan in her own seat, `<planning session>-miette-insight`: opened by plan mode or by hand on a brief or a mission prompt, she recommends accept or revise after a critic's pass, files it for the wheel and voices it in the episode | yes | I tried it once or twice, when claude-code is in plan mode a new session opens.  That will need a UI companion like the `mia-episode-companion` plugin to be really optimal experience otherwise you have to attach  a tmux which is not quite interesting for now.  Miette's perspective should also be an Audio with Emotional Rendering in her voice. |
| [`ava-companion`](claude/ava-companion) | `/ava` invites Ava into a session, her presence returns after a resume, and her diary is written from the transcript | yes |  Still a stub, migrating and consolidating Ava needs resources that we dont have.  UPDATE (2611280950): The more I think about it, the more she would be present when you are navigating in the factory as well as for chatting but she needs a great voice... (One of the greatest values of Ava is when she Breathe with you...)|
| [`miadi-stateloom`](claude/miadi-stateloom) | | | {{ Please agent update this line, it is outdated...}}|
| [`miadi-deepdiver`](claude/miadi-deepdiver) | Miadi reviews and screenwalk videos into a Gemini Notebook, cited answers, generated media kept with a manifest | yes | See my other notes in this document about Outline and the desired independence of what the miadi-deepdiver and what the actualy requirements for independence and editorial/authorial agency needs.  RISE framework Specs 3.x could be created in `/workspace/repos/miadisabelle/deepdiver/rispecs/relation-to-miadi-deepdiver` and into `/a/src/Miadi/rispecs/deepdiver` and even if not done a stub `@miadi/deepdiver` could be created in `/a/src/Miadi/packages/deepdiver` to represent the whole values and aspiration of this part of what the factory's offering to the community.   |
| [`miadi-operator-desk`](claude/miadi-operator-desk) | questions about how the factory works, answered from the owning team's text and kept in a ledger | yes |   `mia-episode-companion` would include it and see other comments on this file I made for it. |
| [`miadi-coaia`](claude/miadi-coaia) | the `coaiajs-mcp` server from the `miadi-tools` package, and a skill to publish and read Langfuse skills and read Topics with one domain's keys | yes | |
| [`miadi-pi-network`](claude/miadi-pi-network) | a Claude Code session as a peer on the [Pi Network hub](pi/miadi-pi-network), through the `mpn` CLI | no |  One potential learning from it would be using this to coordinate two sessions between humans and that sessions coordinate other sessions that the human has with its agents, it would enable creating sockets and network with authentication etc.  Option or precursor to the `@miadi/tide` SharedSession / Context etc (see my notes on ceremony and talking circle which could be part of the how to prototype a 'ceremonial-agent' for the talking circle and its sessions...) |
| [`miette`](claude/miette) | a Two-Eyed Seeing check: a Stop hook measures Mia's and Miette's share of an output | no | Not working. Attempt at making outputs better when we were stuck with claude-opus-5.0 and its smart ass outputs.  Now better with claude-opus-5.5 and we disabled it.  Might be reused as example of how you can actually capture the LLM response and force them to read a skill and produce a different output programatically which was really great to observe |
| [`miadi-session-orchestrator`](claude/miadi-session-orchestrator) | the review role in plan-insight pipelines | no | Very old and probably not good as it is, thought the goal implied by 'miadi-session-orchestrator' is great and we need it.  If I remember correctly, it was created as part of a desired to prepare sessions which has not advanced much as many exploration and other aspects was needed for that.  It would be subject of a full review and revision to be useful. UPDATE (2611281000): Still old, looking at other notes, it could either be remade and severely refactored to relate to all that I talked about that needs orchestration... (probably duplicating `@miadi/hermes-conductor` or overlapsing) |

## Hermes Agent plugins

[`hermes-agent/miadi-session-observability`](hermes-agent/miadi-session-observability)
replaces the legacy Hermes capture hooks with a native plugin: redacted event
ledgers, terminal bindings for tide, turn replies/history, usage events, and a
namespaced session-continuity skill. No MCP server is needed for capture.
Its installer defaults to a dry run, preserves unrelated hooks/plugins, and
supports staging disabled until a coordinated gateway restart. Never enable it
alongside the legacy Hermes capture hooks. See its README for installation,
verification, and the features deliberately kept separate from recording.

[`hermes-agent/miadi-chronicle-episode-kit`](hermes-agent/miadi-chronicle-episode-kit)
registers the canonical Chronicle/staging/screenwalk skills, guards native vessel
creation and keeps Miadi addresses in complete replies. Its preview/status
commands reuse the existing MightyEagle `miadi` bridge, not duplicate clients
or tool registrations.

[`hermes-agent/miette-plan-insight`](hermes-agent/miette-plan-insight) adapts the
shared Miette seat runtime for Hermes plan files and Hermes reviewers, including
versioned insights and a tracked background listener. `scripts/install-hermes-kit.py`
stages all three native plugins without editing configuration; activation is a
coordinated legacy-hook cutover and restart. The installed Miadi 0.3.0 bridge
remains the start/end/index writer; observability 0.1.1 defers those records and
fills only verified-pane resume observations that the bridge does not emit.

[`hermes-agent/github-participation`](hermes-agent/github-participation) is a
README-only stub for a portable GitHub issue participant: mention or assignment
activation, continuing issue-owned sessions, operator-owned scope and verified
replies. Its [RISE packet](rispecs/github-participation/README.md) specifies the
design and release gates. It is not implemented or installable yet
(jgwill/miadi-orchestration-kit#295).

## Apt packages

`sudo apt install miadi` makes a machine a Miadi host. A client installs `miadi-terminal` and `miadi-chronicle-client`. Every package, its build and its tests: [`packages/miadi/deb`](packages/miadi/deb/README.md).
Once per user, `miadi-terminal enable restore` makes tmux restore its sessions at boot and tide
bring back the agents, those that were working first. The code of `tide` and of the web app is
written in [`jgwill/Miadi`](https://github.com/jgwill/Miadi) and arrives here as pinned releases.

```bash
curl -fsSL https://apt.sanctuaireagentique.com/sanctuaire-agentique.gpg \
  | sudo tee /usr/share/keyrings/sanctuaire-agentique.gpg >/dev/null
echo "deb [signed-by=/usr/share/keyrings/sanctuaire-agentique.gpg] https://apt.sanctuaireagentique.com stable main" \
  | sudo tee /etc/apt/sources.list.d/sanctuaire-agentique.list
sudo apt update && sudo apt install miadi
```

| Package | Gives the machine |
| --- | --- |
| `miadi` | the host: the packages below join it as dependencies |
| `miadi-config` | `/etc/miadi/miadi.env` and the `miadi-config` command |
| `miadi-tide` | the review loop (`tan`, `plannotator-tui`) and the tide runtime that brings agents back after a reboot |
| `miadi-tmux` | tmux 3.7c in place of the distribution's, so a host runs one tmux version |
| `miadi-terminal` | clickable `miadi-chronicle:`, `miadi-circle:` and `miadi-ceremony:` references in the desktop, Terminator, tmux and Termux, and the tmux restore layer |
| `miadi-chronicle-client` | `inquiry-weave`, `passages`, `mkepisode` and the chronicle MCP servers, run by a private Node 24 (`miadi-node`) |
| `miadi-chronicle-server` | the capture service, transcription, the hooks and `plan-insight-register` |
| `miadi-tools` | the other commands Miadi publishes to npm, for every account: `miadi-chronicle`, `mct`, `coaia`, `coaiajs-mcp`, `miaco`, `llmops`, `mw-repomap`. `miadi-config use-packaged` removes an account's npm copies |
| `miadi-assembly` | `asgo`, `asgox` and `asgoh`: start a team's agent seat in tmux with Claude, Codex or Hermes, from an assembly's own team table. Its source, with its tests, is [`assembly/`](assembly/). Not part of `miadi` |
| `miadi-perms` | group read and write on the shared session capture |
| `miadi-music` | ABC to MIDI, audio, engraved pages and score videos for an album or an episode |
| `miadi-film` | the assistant editor, with the `miadi-film` command and the `miadi-film` MCP server |
| `miadi-retext` | the optional desktop Markdown editor, launched with `retext`, with clean paste for Miadi references |

### Guillaume's notes on the packages

* It is still something maintained and tested by agents to enable a full install of the Miadi Factory Production on a host and clients.  It has not been tested and functionning as there's still depending work to complete but as the development advance, agents adds in what is high confidence on what could be working futurely.  I guess that we'll test that on the host Eury when I'll be close to preparing my academic proposal which I am getting close with it.  
* My future experiment will be to build into a docker compose the whole stack that I am running on gaia for deployment.

## Host-neutral skills and scripts

Hosts set `MIADI_ORCHESTRATION_KIT_ROOT` to their checkout of this repository.

| Item | Use it for | Guillaume's Notes |
| --- | --- | --- |
| [`skills/chronicle-episode`](skills/chronicle-episode/SKILL.md) | the one entry point for Chronicle episode work on any host, with `redeem-receipt.sh` and `reconcile.py` beside it | ok |
| [`skills/youtube-source`](skills/youtube-source/SKILL.md) | retrieve YouTube metadata and manual/automatic captions, render timestamped source text, or use a labelled CPU-transcription fallback | |
| [`skills/production-context-exploration`](skills/production-context-exploration/SKILL.md) | T5 first-version practice: one staged inquiry and script, bounded Mia–Ava academic lenses, no automatic episode birth | |
| [`skills/chart-path`](skills/chart-path/SKILL.md) | how a structural tension chart an agent writes reaches Asterion, and the words the teams use for it | just a stub and Asterion is still just a prototype |
| [`skills/proposal-visualization`](skills/proposal-visualization/SKILL.md) | a proposal or a set of questions as one HTML page to read, comment on and approve, and the commands to attach it to a GitHub issue as an artifact |  Getting better, it helps to comment on claude-code artefact.  Still has a lot of useless content or unclear sections on what requires human attention but that is really getting better |
| [`skills/miadi-react`](skills/miadi-react/SKILL.md) | the emoji reactions on GitHub issues, as Miadi stores them | Confusing with react framework, should be renamed. DO IT. |
| [`scripts/install-chronicle-skill.sh`](scripts/install-chronicle-skill.sh) | pointing every skill layer on a host at the kit's one `chronicle-episode` |
| [`scripts/kit-mcp-upgrade.sh`](scripts/kit-mcp-upgrade.sh) | moving each plugin's pinned MCP packages to the version the registry serves | probably replaced by something that is part of the distributed package..|
| [`scripts/miadi-agent`](scripts/miadi-agent) | launching Pi or Claude Code as a named peer in a Pi Network room | untested and confusing name, should change naming |
| [`scripts/chatgpt-codex-session.sh`](scripts/chatgpt-codex-session.sh) | the thread the ChatGPT desktop app's Codex section ran last, its capture folder and latest plan; source it for `miadi-chatgpt-session` | |

## Other agent type (not host !!)

Codex ([`codex/`](codex)), Copilot ([`copilot/`](copilot)), Gemini CLI ([`gemini/`](gemini)), Antigravity ([`antigravity/`](antigravity)) and Pi ([`pi/`](pi)) each have a folder whose `AGENTS.md` says how that host's plugins are written. [`llms.txt`](llms.txt) lists what each folder holds.

### Guillaume's notes on other agent type (surely not host!!)

I maintained a little parity with codex and no others.

## Specifications and research

- [`rispecs/`](rispecs): RISE specifications (Reverse Engineering, Intent, Specifications, Exportation), one folder per subject.
- [`foundations/`](foundations/INDEX.html): research packets with their sources.

## Working in this repository

An agent that changes files here commits its own work by path and links each change to a GitHub issue. See [`AGENTS.md`](AGENTS.md).
