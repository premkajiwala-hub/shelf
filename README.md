# Shelf

A small Chrome extension that saves websites you like as a link and a screenshot, and stands them on a shelf like books.

![The Shelf gallery: saved websites as colored book spines on black shelves, with one open to its screenshot](docs/gallery.png)

- **Save in one step.** Click the icon or press <kbd>Alt</kbd>+<kbd>S</kbd>, pick a category, press Enter.
- **Find it by how it looked.** Every spine is painted with its site's own colors. Filter by category or color, or search.
- **Private.** Everything stays in your browser. There is no account, server or tracking. The gallery contacts GitHub only to look for a new version of Shelf.

## Install

Shelf isn't on the Chrome Web Store, so you load it yourself. You need Chrome 116 or newer.

1. On this page, choose **Code**, then **Download ZIP**, and unzip it somewhere permanent. Or clone the repository.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the folder that contains `manifest.json`.
4. Pin Shelf from the puzzle-piece menu in the toolbar.

## Automatic updates

Chrome only updates extensions from its own store, so Shelf updates itself. You set this up once:

1. Open the gallery and choose **Set up** in the message, or **Turn on automatic updates** at the bottom.
2. Choose the folder you loaded into Chrome, the one with `manifest.json` in it, and select **Allow**.
3. The next time Shelf asks, select **Continue**, then **Allow on every visit**. That needs Chrome 122 or newer; older versions ask again after Chrome restarts.

From then on, opening the gallery installs whatever is new on the `main` branch and reopens with a short message. While the gallery stays open, it looks again every few minutes.

- **Your saved sites are kept.** They live in Chrome's storage, not in the folder, and Shelf refuses an update that would separate you from them.
- Every file is downloaded and checked before any is replaced.
- If you edited the files yourself, updates pause until you choose to replace your edits.
- For a copy made with `git clone`, use `git pull` and then the reload icon on the Shelf card instead.

If you have version 1.2.3 or older, update by hand one last time: download the ZIP, replace the files in the same folder, and click the reload icon on the Shelf card in `chrome://extensions`.

## Use

<img src="docs/popup.png" width="320" alt="The save window, with a screenshot preview, a name, category buttons and a Save button">

- Click **Open gallery** in the save window to see everything you've saved, grouped by category.
- Point at a spine to open it to its screenshot, and click to visit the site. The left and right arrow keys work too.
- Choose **Covers** to see every screenshot at once.
- Pull a ribbon to see only the sites with that color.
- Press <kbd>/</kbd> in the gallery to search.
- Use **Edit** on an open site to rename, move or remove it.
- Save the same page again to replace its screenshot.

The screenshot shows what's visible on screen, so close cookie banners and scroll to the part you like first.

## Your data

Sites are stored in your Chrome profile with IndexedDB. **Removing the extension deletes them**, so use **Download backup** at the bottom of the gallery first. **Restore backup** brings them back, on the same computer or another one.

Shelf asks for two permissions:

| Permission | Why |
| --- | --- |
| `activeTab` | To read the address and title of the current tab and take its screenshot, only when you open Shelf |
| `unlimitedStorage` | To keep screenshots without running into Chrome's storage limit |

## Code

Plain HTML, CSS and JavaScript, with no dependencies and no build step. Edit a file, then click the reload icon on the Shelf card in `chrome://extensions`.

| File | What it does |
| --- | --- |
| `popup.*` | The save window |
| `gallery.*` | The gallery page |
| `updater.js` | The update messages and settings in the gallery |
| `background.js` | Reopening the gallery after an update |
| `style.css` | All styling |
| `lib/db.js` | Storage and link clean-up |
| `lib/image.js` | Screenshot resizing and color detection |
| `lib/update.js` | Comparing with GitHub and installing updates |
| `lib/spine.js` | Drawing a site as a book spine |
| `lib/dom.js` | Two small helpers for making page elements |
| `lib/category.js` | Category buttons; edit `STARTERS` to change the defaults |

The `key` in `manifest.json` keeps the extension's ID the same wherever the folder is, so moving it doesn't lose your sites. If you publish your own version, remove it, and change `REPO` in `lib/update.js` to your repository.

Anything pushed to `main` reaches everyone who turned on automatic updates, so test it first. Raise `version` in `manifest.json` each time, and never change `key`.

Bug reports and pull requests are welcome.

## Licence

[MIT](LICENSE). The Archivo font in `fonts/` has its own licence, the [SIL Open Font License](fonts/OFL.txt).
