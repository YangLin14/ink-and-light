# Ink & Light

Ink & Light is a photography portfolio with a featured slideshow, category filters, a full-screen photo viewer, and shared like counts. The gallery includes nine licensed sample photographs. Photographer credits and source links appear in the footer dialog and in `public/photos/credits.json`.

## Run locally

Use Node.js 22.13 or later. The project has no npm package dependencies.

```sh
npm run dev
```

Open [the local gallery](http://localhost:3000). The development server stores likes in `.local/gallery.db`. Run `npm test` to check that visitors share the same totals, repeated likes count once, and removing a like updates the count.

## Edit the collection

1. Put your WebP images in `public/photos/` and update `credits.json` in that directory.
2. Give each photo a permanent, unique `id`, plus a `file`, `title`, `alt` description, `category`, `width`, and `height`. Assign a new ID when replacing a photo with a different work so the new work starts with its own likes.
3. List the photos in your preferred display order. Each distinct category gets a filter button. Use `photographer` and `source` for attribution.
4. To include a photo in the slideshow, set `featured` to its position, starting at 1. When replacing the first slide, update the image preload link in `public/index.html`. After replacing the sample photos, review the About and Photo credits dialogs.
5. Set the optional `position` field to a CSS `object-position` value to adjust the thumbnail crop. The full-screen viewer shows the entire image.

## Deploy

Run `npm run build` to generate `dist/server/index.js`, an ES module Worker that includes the static assets. Deploy it to a Cloudflare Workers-compatible environment, bind a D1 database as `DB`, and apply `drizzle/0001_photo_likes.sql`. The Sites configuration lives in `.openai/hosting.json`. Use your own Site ID when creating an independent copy. GitHub Pages alone cannot run the Worker.

## How likes work

A first-party anonymous cookie identifies each browser. The database uses the photo ID and visitor ID as a composite primary key, so each browser can like a photo once. Clearing the cookie or switching browsers creates a new visitor identity. The gallery opens in curated order. Sorting by likes preserves that order for photos with equal counts.
