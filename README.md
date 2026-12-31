# nishanc.com

My portfolio. The first three chapters are a 3D scene built from 2,400 small photo tiles; the rest is a plain page.

Built with Vite, TypeScript and WebGL2, with no runtime libraries. GitHub Actions publishes every push to `master`.

## Run it

Needs Node 24 or newer.

```
npm install
npm run dev      # live preview while editing
npm run build    # finished site in dist/
npm run check    # colours readable, no missing files, page still small
```

## Change the colours

Edit [src/theme.ts](src/theme.ts). Each palette is seven hex codes, and `journey` says which chapter uses which palette. Everything else, including the 3D tiles, is worked out from those. Then run `npm run build` and `npm run check`, which warns if any text would be hard to read.

Two files keep their own copy of the colours: `public/404.html` and the social preview picture `public/og.jpg`.

## Change the text

All text is in [src/content](src/content), one JSON file per chapter.

- **New job:** add it at the top of `experience.json`, then set `ROLES` in [src/scene/shapes.ts](src/scene/shapes.ts) to the new number of roles.
- **New project:** add it to `projects.json`, newest first. With a `client` it gets a large screenshot under its year; without one it goes in the short list and needs a one-line `short`.
- **New place on the map:** add it to `places` in `community.json` with its latitude and longitude, top to bottom as the names should appear.
- **New picture:** put a `.webp` file in `media/` and use its name without the ending. The build makes the smaller versions.

## Articles, GitHub and Stack Overflow

`npm run refresh` brings in the newest articles and the numbers for the profiles linked in `site.json`. The deploy workflow does this on the 1st of every month. To see a new post sooner, press "Run workflow" on the repository's Actions page. An ordinary push publishes the copy saved last.

- **Which articles:** the newest three from the blog, then the newest three on Medium that aren't already shown. A post published on both counts once.
- **Your own words:** an article that is also listed in `community.json` keeps the text and picture from there. When it is no longer among the newest, it moves to "More articles".
- **If a site is down:** the saved copy in `src/content` is used, and the workflow run shows a warning.
- **Automatic commits:** the monthly run commits what changed, so run `git pull` before you edit. The commit also keeps the schedule alive: GitHub stops it after 60 days without activity.

On your own computer this needs the GitHub command line tool, signed in.

## Old addresses

`/portfolio`, `/more` and `/contact` send visitors to the matching chapter. They are printed on the CV, so keep those files in `public/`.
