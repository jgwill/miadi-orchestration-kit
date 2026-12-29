# miadi-twine: Miadi Companion, and books that go with a film

A book for a film: short pages, each opens the film at the moment it speaks of, says where its words come from, and keeps the reader's place. An agent builds it with one command. A person opens the same book in Twine, reads its map and changes its words.

- **Miadi Companion** is our story format for Twine 2: one `format.js`, with Chapbook 2.3.1 unchanged inside and our commands and look on top.
- **`companion`** builds the book from one manifest, without Twine, and says what a host has and lacks.

The specification is [`rispecs/film-companion-toolchain/`](../../rispecs/film-companion-toolchain/README.md). The manifest is specified in jgwill/Miadi, `rispecs/film-companion/`.

## Install

```bash
sudo apt install miadi-twine
companion doctor          # what this host has and lacks. It changes nothing
```

The package places the format and the compiler in `/var/lib/miadi-twine/<lock>/`. An upgrade adds a folder and leaves the earlier one, because Twine keeps the address of a format.

## Add the format in Twine, once

1. In Twine, open the **Twine** menu, then **Story Formats**, then **Add**.
2. Paste the address that `companion doctor` prints, for example `file:///var/lib/miadi-twine/0.2.4/formats/miadi-companion-1.2.0/format.js`, and choose **Add**.
3. In the **Library** menu choose **Import**, and take `/usr/share/miadi-twine/starter/seed-library.html`.

Add the format before you import a book. A book imported first receives your default format instead: choose Miadi Companion in the story's **Details**.

A `file:` address works in the desktop application. Twine in a browser cannot read it.

## Build a book

```bash
companion check companion.json --film <the film's folder>
companion book  companion.json --film <the film's folder> --title "The title a reader sees"
```

It writes three files in `book/<version>/` beside the manifest: `book.html` to read, to send or to import in Twine, `book.twee` its source, and `book.json` with what was checked. A check that could not be taken is said as not taken. When nobody was asked who may open its sources, C11 names those that are for fewer people than the book: ask before you send it. A version that was built is never changed: raise `companion_version`.

The film is never copied into the book. `film.media_ref` in the manifest is the address where the film plays, and the book opens it in another tab at the second of the page. When that address asks people to sign in, the book changes nothing to it.

What a page can hold is in [`format/GRAMMAR.md`](format/GRAMMAR.md).

## On a phone

Send `book.html`, or put it at an address, and open it in the phone's browser. The format adds nothing to install. The pages fit from 400 px, and the film's address needs the phone's own sign-in. A phone that shows an attached file in a preview may not keep the reader's place: an address does.

## Work on it

```bash
node scripts/fetch-upstream.mjs .upstream            # the two files of the lock, compared with their digests, and the format built
node --test tests/companion.test.mjs
node scripts/fetch-upstream.mjs .upstream --relock   # after a change in format/, words/ or notices/: the format has a new digest
MIADI_TWINE_ROOT=... node scripts/example-digests.mjs --write
PLAYWRIGHT_CORE=<folder> node tests/walk.mjs book.html --browser chromium|firefox|webkit
```

A format that people have received does not change under the same version: raise `version` in `format/format.json` and in the lock, and `lock_version`.

## Licence

Our part is MIT. Chapbook (MIT, Chris Klimas) and the libraries in its file keep their notices in `notices/`, and in every book. Tweego is BSD-2-Clause and is not in a book.
