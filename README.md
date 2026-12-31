# Shelf

A small Chrome extension that saves websites you like as a link and a screenshot, and shows them all on one plain white page.

![The Shelf gallery: website screenshots standing in rows on a thin black line](docs/gallery.png)

- **Save in one step.** Click the icon or press <kbd>Alt</kbd>+<kbd>S</kbd>, pick a category, press Enter.
- **Find it by how it looked.** Filter by category or colour, or search. Colours are read from the screenshot.
- **Private.** Everything stays in your browser. There is no account, server or tracking.

## Install

Shelf isn't on the Chrome Web Store, so you load it yourself. You need Chrome 116 or newer.

1. On this page, choose **Code**, then **Download ZIP**, and unzip it somewhere permanent. Or clone the repository.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the folder that contains `manifest.json`.
4. Pin Shelf from the puzzle-piece menu in the toolbar.

## Use

<img src="docs/popup.png" width="320" alt="The save window, with a screenshot preview, a name, category buttons and a Save button">

- Click **Open gallery** in the save window to see everything you've saved, newest first.
- Press <kbd>/</kbd> in the gallery to search.
- Hover over a site to edit or remove it.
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
| `lib/image.js` | Screenshot resizing and colour detection |
| `lib/category.js` | Category buttons; edit `STARTERS` to change the defaults |

The `key` in `manifest.json` keeps the extension's ID the same wherever the folder is, so moving it doesn't lose your sites. If you publish your own version, remove it.

Bug reports and pull requests are welcome.

## Licence

[MIT](LICENSE). The Schibsted Grotesk font in `fonts/` has its own licence, the [SIL Open Font License](fonts/OFL.txt).
