# Stillreads

It scrolls through your page and shows you where the words are hard to read against the picture behind them.

For pages with 3D, video or large pictures behind the text. There the background never stays the same: white words that are clear over a night sky cross a bright window two seconds later. Most of us check the first screen by eye and miss the rest.

```
npx github:ParthSalian510/stillreads https://your-page.example
```

You need [Node](https://nodejs.org) 22 or newer, and Chrome or Edge. It installs nothing else.

![The same place on a page before and after: white words lost on a pale ledge, then clear](docs/before-after.png)

## What it found on my own site

I made [a portfolio](https://parth-salian.parthsalian.workers.dev/) where you scroll through a 3D street. I had looked at it many times. Stillreads found 10 texts that fell below the contrast rule somewhere along the way, and one sentence that people who ask for less motion never got to see at all. Four small changes fixed them.

```
Computer, 1280 wide: 36 texts measured at 33 stops

  Hard to read
    "The culture, quiet courtyards, white sa…"  at its one stop        3.1, needs 4.5
    "Account tokens stay encrypted, with key…"  1 of 2 stops           1.7, needs 4.5
    "Sound on"                                  11 of 33 stops         worst 1.7, needs 4.5
    ...

With less motion: these texts never appear
    "I wanted everything about my own life in one place: mail, s…"
```

You also get one file with pictures, `stillreads-report.html`. The line across the top is your page from top to end. Red stops have a problem; press one to see it.

![The report: a line of stops, the page at the chosen stop with the hard words framed, and the list beside it](docs/report.png)

## How it decides

At each stop it holds the page still and takes the same picture three times: as it is, without letters, and with the letters in one loud colour. That shows exactly which pixels lie next to each letter. Then it uses the [W3C's contrast rule](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html): 4.5 to 1, or 3 to 1 for large words.

- A shadow or dark edge around the letters counts in their favour.
- One thin thing behind one letter is let go. Trouble across about two letters in a row is not.
- Words on their way in or out are judged only where they rest.
- Text it finds but cannot judge is listed under **Not measured**. It is never counted as fine.

It checks a computer size and a phone size, and goes through once more as someone who has asked for less motion.

The usual accessibility checkers are still worth running. They cover far more, but text over a picture is [left for you to look at](https://dequeuniversity.com/rules/axe/4.9/color-contrast).

## What it does not do

- **It does not prove a page is accessible.** It checks one thing.
- Contrast is not all of readability. Thin or tiny letters can pass and still be hard work.
- **Some words it does not see at all, and does not say so:** those drawn inside a canvas or picture. Frames, hints in empty fields and words added by a style sheet are listed under **Not measured**.
- It only scrolls. Whatever opens on a click is not checked, and a cookie notice stays where it is.
- A scene that moves by itself differs from run to run, so small numbers of stops can too.
- It stops about twice a screen, so something shorter than that can be missed. `--stops 120` looks closer.
- Heavy 3D pages need a computer with a graphics card. If it cannot take the picture it says so and stops.

## Options

| | |
|---|---|
| `--stops 60` | how many places to stop at, from 2 to 200 |
| `--wait 5` | extra seconds before it starts, for a page with an intro |
| `--report file.html` | where the pictures go |
| `--no-report` | only the answer in the terminal |

It ends with 0 if all is well, 1 if something is hard to read or goes missing with less motion, and 2 if it could not check. So a build can stop on it.

If you know about a case and want to keep it, say why in `stillreads.json`. It then shows as accepted:

```json
{ "accept": [{ "text": "Play", "why": "the same control is in the menu, on a plain ground" }] }
```

## Your page stays yours

It starts Chrome with an empty profile, opens your page and scrolls. It does not click, type or sign in, and sends nothing anywhere. The report stays on your computer. It is full of pictures of your page, so look before you share it. Use it on pages you own or may test.

## How it is tested

[`pages/`](pages) holds small pages with known answers: a bright window behind half a line, a film, a 3D scene, words that fade, words that never stop. [The answers](pages/answers.json) were written before the code, and every one must match, at both sizes.

Those pages show that it measures what it claims to. They do not show that a person would agree.

So I marked 20 cut-outs from my own site as easy or hard, without seeing the tool's answers. It had called 9 of them hard. **I called all 20 easy**, so we agreed on 11. That is one reader, who wrote the words and knows them by heart. Three of the nine were close to the limit. In others, part of the text crosses something pale.

Read "hard to read" as "below the W3C's number". That number is there for people who see less contrast than I do, too. It does not mean that everyone will struggle.

**If it is wrong about your page, that is the best thing you can send me.** No code needed: [tell me what it said and what you see](https://github.com/ParthSalian510/stillreads/issues/new/choose). Each one becomes a new test page. [How to help](CONTRIBUTING.md).

I built this with Claude. The idea, the decisions and the mistakes are mine to answer for.

[Apache-2.0](LICENSE)
