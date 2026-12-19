# life-banner

A Game of Life world that a GitHub Action advances every hour. It redraws a banner for my GitHub profile and keeps going live on [tho-ple.github.io/life-banner](https://tho-ple.github.io/life-banner/).

[![Game of Life banner, updated hourly](https://raw.githubusercontent.com/tho-ple/life-banner/output/banner.svg)](https://tho-ple.github.io/life-banner/)

## How it works

```
every hour (cron :07)
  ├─ load state.json from the output branch
  ├─ advance the world (gensPerRun generations)
  │    └─ settles, repeats or thins out → a mutation drops random cells in
  │       (the world never restarts; it keeps evolving)
  ├─ render banner.svg
  └─ force-push banner.svg + state.json to the output branch
```

- `life.js`: rules, colours and state encoding, shared by Node and the browser
- `generate.mjs`: the hourly step and the SVG renderer
- `config.json`: name, headline, code line, palette, cell size, projects
- `index.html`: the live page, which continues from the latest state
- `studio.html`: pick colours, run it and save a 1584×396 PNG for LinkedIn

Text limits keep the banner readable: name 26, headline 90 (two lines; parts separated by ` | `, as on LinkedIn, break between parts), code line 44, link 40 characters. The renderer refuses longer text instead of shrinking it.

Run locally: `node generate.mjs`. `node generate.mjs --linkedin ".NET developer | Building X"` writes `linkedin.svg` from the same world, without the hourly numbers.
