# Shelf

A small Chrome extension that saves websites you like as a link and a screenshot, and stands them on a shelf like books.

![The Shelf gallery: saved websites as colored book spines on black shelves, with one open to its screenshot](docs/gallery.png)

- **Save in one step.** Click the icon or press <kbd>Alt</kbd>+<kbd>S</kbd>, pick a category, press Enter.
- **Find it by how it looked.** Every spine is painted with its site's own colors. Filter by category or color, or search.
- **Private.** Everything stays in your browser. There is no account, server or tracking.

## Install

Shelf isn't on the Chrome Web Store, so you load it yourself. You need Chrome 116 or newer.

1. On this page, choose **Code**, then **Download ZIP**, and unzip it somewhere permanent. Or clone the repository.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the folder that contains `manifest.json`.
4. Pin Shelf from the puzzle-piece menu in the toolbar.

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
| `style.css` | All styling |
| `lib/db.js` | Storage and link clean-up |
| `lib/image.js` | Screenshot resizing and color detection |
| `lib/spine.js` | Drawing a site as a book spine |
| `lib/dom.js` | Two small helpers for making page elements |
| `lib/category.js` | Category buttons; edit `STARTERS` to change the defaults |

The `key` in `manifest.json` keeps the extension's ID the same wherever the folder is, so moving it doesn't lose your sites. If you publish your own version, remove it.

Bug reports and pull requests are welcome.

## Licence

[MIT](LICENSE). The Archivo font in `fonts/` has its own licence, the [SIL Open Font License](fonts/OFL.txt).
