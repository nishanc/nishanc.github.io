# nishanc.com

My portfolio. The first three chapters are a 3D scene built from 5,700 small photo tiles. After that the page is plain to read, with the same tiles as a faint landscape behind it, and at the end they come together as my photo.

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

Edit [src/theme.ts](src/theme.ts). Each palette has a dark and a light side of seven hex codes each, and `journey` says which chapter uses which palette. Everything else, including the 3D tiles, is worked out from those. Then run `npm run build` and `npm run check`, which warns if any text would be hard to read.

`startWith` in the same file sets what new visitors see: dark, light, or whatever their device uses. The switch at the bottom of the side nav is remembered.

Two files keep their own copy of the colours: `public/404.html` and the social preview picture `public/og.jpg`.

## Change the text

All text is in [src/content](src/content), one JSON file per chapter.

- **New job:** add it at the top of `experience.json`, then set `ROLES` in [src/scene/shapes.ts](src/scene/shapes.ts) to the new number of roles.
- **Case studies:** the ones for TCMS are in `tcms-case-studies.md`. To update them, replace that file. The first `#` line becomes the panel's title and every `##` part becomes one that folds open; a "Contents" part is left out, because the folded list does its job. Another role gets a button of its own with a `cases` entry in `experience.json` that names its file and the button's text.
- **New project:** add it to `projects.json`, newest first. With a `client` it gets a large screenshot under its year; without one it goes in the short list and needs a one-line `short`.
- **New talk:** add it at the top of `talks.json`. With `videos` it gets a "Watch" link and needs a picture called `media/video-<YouTube id>`; with only slides it needs `media/talk-<id>`. With `photos` (and a `body` text) it also gets a "Photos and details" panel. `shown` is how many talks stay visible before "Show earlier talks".
- **New volunteering entry:** add it at the top of `volunteering` in `community.json`, either with a `url` and `image`, or with `photos` and a `body` text for a panel of its own.
- **Social links:** the list is in `site.json`. `icon` is the name of a shape in `icons.json`; leave it out for a link without an icon. Shapes for other services are at simpleicons.org.
- **Skills:** each skill in `skills.json` points to projects, roles and talks by their `id`, so the build stops if one doesn't exist. Every article under `written` needs an `image` from `media/`; don't use the `article-` ones, because the monthly refresh deletes them when they are no longer new. The Stack Overflow counts come from `stats.json`.
- **Publications:** the papers are in `recognition.json`, newest first. `profile` is the Google Scholar button above them.
- **New place on the map:** add it to `places` in `community.json` with its latitude and longitude, top to bottom as the names should appear.
- **New picture:** put a `.webp`, `.jpg` or `.png` file in `media/` and use its name without the ending. The build makes the smaller versions.

## Change the portrait

There are two photos:

- **Opening portrait:** the tiles are made from `media/portrait.webp`, a photo with its background removed. To use another one, replace the file and set `BOX` in [scripts/build-assets.mjs](scripts/build-assets.mjs) to the part with the face. `FACE` just below it outlines the face, and `FRONT` the glasses, nose and mouth, which get tiles of half the size. `npm run check` says if that needs more tiles than there are. How the pieces shrink towards the edge, and the loose ones around it, is in [src/scene/portrait.ts](src/scene/portrait.ts).
- **Photo at the end and in the About panel:** `media/nishan.jpeg`. If a new one has another shape, also set `PHOTO_COLS` and `PHOTO_ROWS` in [src/scene/shapes.ts](src/scene/shapes.ts) to match it.

## Change the logo

The "NW" logo plays every time the page loads. A click, key or scroll ends it early, and visitors who turned animations off on their device don't see it. Its shapes are in `src/content/logo.json`, one path per stroke in the order they are drawn. The timing is under `#logo` in [src/style.css](src/style.css).

## Articles, GitHub and Stack Overflow

`npm run refresh` brings in the newest articles and the numbers for the profiles linked in `site.json`. The deploy workflow does this on the 1st of every month. To see a new post sooner, press "Run workflow" on the repository's Actions page. An ordinary push publishes the copy saved last.

- **Which articles:** the newest three from the blog, then the newest three on Medium that aren't already shown. A post published on both counts once.
- **Your own words:** an article that is also listed in `community.json` keeps the text and picture from there. When it is no longer among the newest, it moves to "More articles".
- **If a site is down:** the saved copy in `src/content` is used, and the workflow run shows a warning.
- **Automatic commits:** the monthly run commits what changed, so run `git pull` before you edit. The commit also keeps the schedule alive: GitHub stops it after 60 days without activity.

On your own computer this needs the GitHub command line tool, signed in.

## Old addresses

`/portfolio`, `/more` and `/contact` send visitors to the matching chapter. They are printed on the CV, so keep those files in `public/`.
