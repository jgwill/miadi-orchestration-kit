# What a page of Miadi Companion can hold

Miadi Companion is Chapbook 2.3.1 with seven commands of ours. Everything Chapbook reads works as its guide says. Text is Markdown, and `[[words->passage]]` is a link.

| you write | the reader sees |
|---|---|
| `{miadi film p-loan}` | the button that opens the film at the first phrase of this page, in another tab. After it, a line says that they are back and when the film was opened |
| `{miadi reading p-loan}` | what the page claims: what the film showed, what was found since, and the question left open |
| `{miadi decision p-loan}` | a decision table: its facts, each with its choices, the answer, and the rules with the one that answers. The reader changes a fact and reads which rule answers then. Since 1.1.0 |
| `{miadi sources p-loan}` | where the page comes from, folded |
| `{miadi scenes}` | every scene of the film with its pages, those already read, and a way to start again. It is at the foot of each page |
| `{miadi flag p-loan}`, `{miadi return}` | two buttons for the page that holds the film and the book side by side. A book read alone does not show them |

`{miadi label}`, at the head of each page, writes the page's name.

The word after the command is the name of the passage. There is no colon: Chapbook runs what follows a colon as code.

## Where the times and sources come from

From one passage named `companion-data`. `companion book` writes it, and the commands read it. A page you add in Twine that is not in `companion-data` shows its text and links, and its commands draw nothing. To give it a moment of the film and sources, add its concept to `companion.json` and build again.

- **The film's address** is `film.media_ref` in `companion-data`, an `https:` address. Without one, the page says the time and offers no button.
- **The words of the buttons** follow `language`: English or French.

## A decision on a page

A passage of `companion.json` can hold a `decision`: the question it asks, the facts with their choices and the choice of the day, the bars, the rules and the outcomes. The rules and the bars are copied from a decision model (a `.dmdf.json`, jgwill/smcraft `rispecs/85`), and `source` names where that model is. The first rule that holds answers. `companion lint` refuses a table that a choice would leave without an answer (LN9). Nothing the reader chooses is sent or kept after the book is closed.

## Change the look or the options

Chapbook's options go at the top of the first passage, before a line of two hyphens:

```
config.header.left: ""
--
```

Your story's own stylesheet comes after ours, so it can change it. The colours are variables: `--mg` the ground, `--mt` the text, `--mau` the links and buttons.

No command brings what you change in Twine back to `companion.json`. You can still play the story you changed, and publish it from Twine. The next `companion book` is written from `companion.json`, without your change.

## The reader's place

The book keeps it in the reader's browser, by the story's title and identifier. Two addresses are two places. **Start again** forgets it. A newer version that has no page of that name opens on its first page. When the browser keeps nothing, or has no room left, the book opens and plays without it.
