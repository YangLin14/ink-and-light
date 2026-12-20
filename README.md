# 墨光 Ink & Light

Ink & Light is a bilingual photography portfolio with a featured slideshow, category filters, a full-screen photo viewer, and private favorites. The gallery combines the 墨光 album with the December night-sky shoot.

## Run locally

Open `public/index.html` with VS Code Live Server for a static preview. Likes in this preview stay in your browser. Addresses such as `/archive` and `/photo/<title>` work while browsing, but reloading one needs `npm run dev`.

For persistent favorites, use Node.js 22.13 or later. The gallery has no runtime package dependencies.

```sh
npm run dev
```

Open [the local gallery](http://localhost:3000). The development server stores likes in `.local/gallery.db`. Run `npm test` to check that favorites stay private to each browser and repeated saves are safe.

## Browsing

Highlights, Collections, About and Archive share one page. The header search jumps straight to the archive and searches titles, descriptions, subjects, tags, collection names and capture dates in both languages. Combine words and dates such as `剪影 2026.12`. The archive starts with 30 tiles and the viewer can advance through every matching photo. Back returns to the previous scroll position.

The default Archive places slideshow and Highlights entries last, including their frame groups. The grid and viewer follow the same order. Studio edits automatically update which entries appear last and preserve your ordering within both parts. Search, filters, collections, Favorites and date sorting keep their own order.

The archive offers Landscape, Portraits, Still Life, Everyday, Architecture and Night. Collections can offer more specific filters, such as Sunset on the coast. A filter appears when it narrows the current collection, date and search results to a nonempty subset. Older links to Night Sky, Stage and Anime Con still work.

In a collection, choose **篩選 / Filters** beside the photo count to open search, menus and subject filters. The number on the button counts the active search, subject, date and custom sort. **Reset** clears these choices within the collection. Choose **全部系列 / Collections** in the collection menu to return to the full Archive. The regular Archive and Favorites keep their controls visible.

Every view has its own address: `/highlights`, `/collections`, `/archive`, `/favorites` and `/about`. The navigation scrolls within one page and changes the address only when you choose a destination, never while you scroll. Back restores the filters, expanded sections and scroll position.

Copy link in the archive shares the selected filters and sort order, for example `/archive?category=人物&period=2026-11`. A collection uses its English title, for example `/collection/under-the-stars?category=剪影`. The viewer shares a single frame, for example `inkandlight.page/photo/you-were-there-at-dawn`. Photos, collections and sections have link previews. A collection's preview shows its cover, photo count, months and the first line of its story. Favorites differ for each browser, so `/favorites` has no preview and is excluded from search results. Canonical links name the view without its filters, because a static page cannot see the query string. Copy link keeps the filters. Older hash links, such as `#archive?series=stars`, `#about`, `#photos/<title>` and `#photo/<id>`, still open the same view and update to the current address. Use the deployed site's address when sharing externally.

Rename photographs in Studio to keep previously shared title links working. Studio records earlier names in `aliases` and assigns a numbered `slug` if a title is already taken. The build redirects earlier names to the current address. Keep each permanent photo ID unchanged so favorites and group references stay attached.

A **collection** brings together work on a theme. A photo can belong to several collections. A **frame group** puts 2–5 views of the same subject or moment behind one archive tile. Open the tile to switch frames or compare them side by side. Each frame keeps its own date, likes, link and collection memberships.

## Edit with Studio on macOS

1. Put finished RGB JPEG, PNG, WebP or TIFF exports in `~/Documents/Photography/墨光/`. Use one subfolder per shoot and a long edge of at least 2400 pixels. Keep RAW files in your normal photo library. Studio only reads originals. Moving or deleting a file from the inbox never removes a published photo.
2. Double-click **Edit Gallery.command** in Finder. Leave Terminal open. Studio opens on your Mac at `http://127.0.0.1:8734/` or the next available port. It requires Node 24, Python 3 with Pillow and the WebP `cwebp` encoder. The launchers support Homebrew and nvm, and the importer checks for Anaconda Python. Set `INK_INBOX` or `INK_PYTHON` to override the defaults.
3. Click any thumbnail to edit its text, date, subject, tags and collections. Use **Swap positions** and click another thumbnail to exchange their places. Choose **Show in** to assign a slide or highlight, then use **Position** and **Move**. Keep one landscape opening slide, at least one highlight and at least one member of each collection.
4. For new work, expand **Add or replace**. Pick a file, or choose a collection in the Archive menu and use **Add this folder** for the selected file’s siblings. Studio reads the capture date when available. Check the dates, default subjects and filename-based titles and descriptions before publishing. Use **Replace selected** for a re-edit that should keep the link and likes. For a different photograph, use **Add new photo** and remove the old one.
5. To group alternate shots, select a cover, click **Add frame**, then click another thumbnail. Use **Set cover** or the arrows to change their order. **Separate** releases one frame and **Ungroup** releases all of them. Both preserve the photos and their collection memberships.
6. To preview first, choose **Save locally**, then **Preview saved**. Studio keeps replaced or removed derivatives and prior metadata in `.local/history/`. Reload discards unsaved edits. Press Control-C in Terminal to stop Studio.
7. Click **Publish** and choose **Yes** to save any pending edits, run the checks and push the gallery changes to public GitHub. Cloudflare deploys from there. **No** closes the popup and leaves your edits in place. Previously published files remain in Git history even after removal. Studio and your originals stay on your Mac.

For future album imports, reuse the local `墨光.zip` in the inbox and check `.local/selection.csv` for already processed files. Studio ignores ZIPs. Only export individual files you want to add through the editor.

Studio reads the camera model, aperture, shutter speed, focal length and ISO when you add or replace a photo. The viewer shows the available settings with the open frame's caption. Unknown values are omitted. Replacing a photo with an export that has no EXIF clears its previous settings. The WebPs stay free of EXIF, and Studio leaves GPS coordinates and camera serial numbers out of the catalog.

## Edit the collection manually

1. Export each photograph as three WebPs with the same filename and framing. Use lowercase letters, digits, and hyphens for the filename stem. Keep the full camera files outside the website. Apply orientation before removing EXIF and location metadata. For Display P3 images, preserve the original ICC profile at every size. Untagged WebPs should contain sRGB pixels.

   Prefer the matching 墨光 export when available. Use the original color space when resizing, then encode with `cwebp -sharp_yuv -metadata icc -m 5`. The slideshow uses shadows on the text and controls so the photo keeps its original colors.

   | Category | Thumbnail quality | Medium quality | Large quality |
   | --- | ---: | ---: | ---: |
   | 星空 | 90 | 92 | 94 |
   | 風景、人物、動漫展、舞台 | 81 | 88 | 92 |
   | 日常、靜物 | 79 | 85 | 90 |

   | Directory | Long edge | Use |
   | --- | ---: | --- |
   | `public/photos/thumb/` | 720 px | Gallery tiles and instant viewer previews |
   | `public/photos/medium/` | 1440 px | Slideshow and smaller viewer displays |
   | `public/photos/` | 2400 px | Larger or high-density displays |

   Add the image to `public/photos/credits.json`. Record the original local capture date in `date` as `YYYY-MM-DD` before stripping metadata. Optional `capture` fields use this format `{"camera":"Canon EOS R8","aperture":7.1,"shutter":"1/125","focalLength":85,"iso":5000}`. Shutter speed is in seconds, such as `"1/125"`, `"0.3"` or `"15"`. The date and settings appear only when the photo is open. When updating an image, change its filename so cached copies expire independently.
2. Give each photo a permanent, unique `id`, plus a `file`, `title`, `alt` description, `category`, `width`, and `height`. Use Traditional Chinese for `title` and put the English title in `english` so both appear together. Assign a new ID when replacing a photo with a different work so the new work starts with its own likes.
3. List the photos in your preferred display order. Set the primary category for the caption and add any other subjects as tags. For example, a cosplay portrait can use `動漫展` as the category and `人物` and `扮裝` as tags. Both the category and tags count toward filters. Define general filters in `commonSubjects` and collection-specific ones in `collectionSubjects` in `public/curation.js`. Put their English labels in `subjectLabels` if they are not already in `names`.
4. Choose landscape photos for the slideshow. Set `featured` to the slide position, starting at 1. When replacing the first slide, update the image preload and opening title in `public/index.html`.
5. Set `heroPosition` to a CSS `object-position` value to adjust the slideshow crop. Thumbnails and the viewer use the original aspect ratio.
6. Give each photo one or more series IDs in `collections`. The order, bilingual names, cover photo IDs and optional cover crop positions live in `public/curation.js`. The first six are initially visible. One catalog entry can appear in multiple series and shares its files and likes everywhere.
7. Use consecutive `highlight` ranks starting at 1 to choose the photos following the slideshow. Use different photos for `featured` and `highlight`. Set `hidden` to true to exclude a work from the gallery and production build.

## Deploy

Cloudflare Workers builds the `ink-and-light` project from `main` with `npx wrangler deploy`. The configuration in `wrangler.jsonc` runs `npm run build` and serves `dist/public` with the shared likes Worker. Leave the separate dashboard build command empty. To check the deployment locally, run `npm ci`, `npm test` and `npx wrangler deploy --dry-run`.

The GitHub repository is public. Keep unpublished files and their metadata outside `public/`, for example in the ignored `.local/` directory. The `hidden` flag excludes a photo from the build but leaves any committed files visible on GitHub.

Run `npm run build` to generate the static gallery in `dist/public` and the likes Worker in `dist/server/index.js`. The build also writes a page for every address, such as `dist/public/archive.html`, `dist/public/collection/<title>.html` and `dist/public/photo/<title>.html`, with Open Graph tags, plus `_redirects` for renamed photo titles. Cloudflare serves them without the `.html` extension and without running the Worker. Each page is the gallery itself, with a relative `<base>` (`./` or `../`) so the build also works under a subfolder. Studio previews the same views under `/preview/` and returns 404 for addresses the site does not have. The page ships with `#section` links so navigation works before the script loads, and the script switches them to clean addresses. Previews use the medium WebP, or the 2400 px file when the medium one is narrower than 900 px. `scripts/pages.mjs` sets the canonical domain, `https://inkandlight.page`. Generated pages are not committed. Static hosting alone supports browser-local likes.

Wrangler binds the D1 database `ink-and-light-likes` as `DB` and static files as `ASSETS`. The first likes request creates the table from `drizzle/0001_photo_likes.sql` if needed. The Worker handles `/api/*` and advertises the shared API on `/photos/credits.json`. Image requests can go directly to static hosting. The Sites project ID lives in `.openai/hosting.json`. Use your own Site ID when creating an independent copy.

## How likes work

A first-party anonymous cookie identifies each browser. The database uses the photo ID and visitor ID as a composite primary key, so each browser can like a photo once. Clearing the cookie or switching browsers creates a new visitor identity. The API returns only the current visitor’s saved photographs. Favorites shows individual photographs, including saved alternates. The gallery opens in curated order. Collection introductions and opening and closing sequences are defined in public/curation.js.

## Collection controls

Apply `collection-control` to the interactive element for each new archive filter, sort selector, or similar toolbar action. Its shared rules in `public/style.css` define height, type, spacing, border, hover, and keyboard focus. Use `aria-pressed` for toggle buttons. Keep component-specific styles limited to layout and icon spacing. Check that bilingual labels fit and controls wrap on narrow screens.
