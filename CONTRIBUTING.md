# Helping

## Tell me where it was wrong

This helps most and needs no code. [Open an issue](https://github.com/ParthSalian510/stillreads/issues/new/choose) with what Stillreads said and what you see. A cut-out picture is enough. Please send only pages you own or may show.

## Add a test page

1. Put a small page in `pages/`, with one thing in it that matters. No outside files, and only made-up words.
2. Look at it and decide the answer yourself. Write it in `pages/answers.json`: `hard`, `fine` or `unmeasured`. Add `unseen` for words nobody should see.
3. Run `npm run pages your-page`. If it fails, that is a find. Send it anyway, even without a fix.

Please do not change an answer to make the tool pass.

## Change the code

```
npm install
npm test              the judging, without a browser. A second
npm run command       the command as people run it. Half a minute
npm run pages         every test page. About a minute
npm run types
```

| Folder | What it does |
|---|---|
| `read/` | drives Chrome, holds the page still, finds the words, takes the pictures |
| `judge/` | contrast and the verdict. No browser here, so it is easy to test |
| `report/` | the answer in the terminal, and the page of pictures |

- Nothing extra to install for the people who use it: no packages at run time.
- When it cannot tell, it says "not measured". It never guesses "fine".
- It never clicks, types or sends anything.
- Plain JavaScript with types in comments, because Node does not run TypeScript from an installed package.
