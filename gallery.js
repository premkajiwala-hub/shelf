import { allSites, cleanUrl, deleteSite, domainOf, onChange, putSite, setLook } from "./lib/db.js";
import { COLORS, PALETTE, readLook } from "./lib/image.js";
import { categoryPicker } from "./lib/category.js";
import { $, el } from "./lib/dom.js";
import { heightOf, paint, spine, thickness, toneOf } from "./lib/spine.js";

const UNSORTED = "Unsorted";
const filter = { text: "", category: null, color: null };
let sites = [];
let loaded = false;
let view = "spines";
try {
  if (localStorage.getItem("view") === "covers") view = "covers";
} catch {}

const categoryOf = (site) => site.category || UNSORTED;
const clamp = (low, value, high) => Math.max(low, Math.min(value, high));

// Chrome keeps a tab's icon by its address, so an address that never changes can
// go on showing an old picture. The version makes it a new one after an update.
const { version } = chrome.runtime.getManifest();
document.head.append(el("link", { rel: "icon", href: `icons/32.png?v=${version}` }));

/* ---------- Drawing ---------- */

// One image address per screenshot, reused until the screenshot changes.
const shots = new Map();
function shotUrl({ id, shot }) {
  const cached = shots.get(id);
  if (cached?.size === shot.size) return cached.url;
  if (cached) URL.revokeObjectURL(cached.url);
  const entry = { url: URL.createObjectURL(shot), size: shot.size };
  shots.set(id, entry);
  return entry.url;
}

async function refresh() {
  sites = await allSites();
  loaded = true;
  draw();
  updateOldSites();
}

// Sites saved by an older version may have no spine colors, or colors read the
// old way. Read their screenshots again, once.
let reading = false;
async function updateOldSites() {
  const old = sites.filter((site) => site.shot && (site.palette !== PALETTE || !site.tone));
  if (reading || !old.length) return;
  reading = true;
  for (const site of old) {
    try {
      const { colors, tone } = await readLook(site.shot);
      const look = { colors, tone: site.tone ?? tone, palette: PALETTE };
      await setLook(site.id, look);
      const current = sites.find((s) => s.id === site.id);
      if (current) Object.assign(current, look);
    } catch (error) {
      console.warn("Couldn’t read colors:", site.url, error);
    }
  }
  reading = false;
  draw();
}

function draw() {
  if (!loaded) return;
  // A filter can point at something that was just removed or renamed.
  if (filter.category && !sites.some((s) => categoryOf(s) === filter.category)) {
    filter.category = null;
  }
  if (filter.color && !sites.some((s) => s.colors.includes(filter.color))) filter.color = null;

  drawFilters();

  const words = filter.text.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = sites.filter((site) => {
    if (filter.category && categoryOf(site) !== filter.category) return false;
    if (filter.color && !site.colors.includes(filter.color)) return false;
    const text = `${site.title} ${site.url} ${site.category}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });

  // A filter that leaves only a few sites shows them all open.
  const filtered = words.length > 0 || filter.category || filter.color;
  drawShelves(shown, view === "covers" || (filtered && shown.length <= 6));

  for (const id of ["filters", "views", "search", "export"]) $(id).hidden = sites.length === 0;
  $("view-spines").ariaPressed = String(view === "spines");
  $("view-covers").ariaPressed = String(view === "covers");
  $("count").textContent = sites.length
    ? shown.length === sites.length
      ? `${sites.length} saved`
      : `${shown.length} of ${sites.length}`
    : "";

  $("empty").hidden = shown.length > 0;
  $("clear").hidden = sites.length === 0;
  $("empty-text").textContent = sites.length
    ? "Nothing on the shelf matches."
    : "Nothing here yet. Open a website you like and click the Shelf icon in your toolbar, or press Alt+S.";
}

// Category names in alphabetical order, with "Unsorted" last.
const categoryNames = () =>
  [...new Set(sites.map(categoryOf))].sort(
    (a, b) => (a === UNSORTED) - (b === UNSORTED) || a.localeCompare(b),
  );

function drawFilters() {
  const tab = (label, value) => {
    const button = el("button", { type: "button", textContent: label });
    button.ariaPressed = String(filter.category === value);
    button.addEventListener("click", () => {
      filter.category = value;
      draw();
      // Drawing replaces the buttons, so put keyboard focus back where it was.
      $("categories").querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
    return button;
  };
  $("categories").replaceChildren(
    tab("All", null),
    ...categoryNames().map((name) => tab(name, name)),
  );

  drawRibbons();
}

// One bookmark ribbon for each color found in the saved sites. Ribbons stay in
// the page while the set of colors is the same, so their length can animate.
function drawRibbons() {
  const bar = $("colors");
  const present = Object.keys(COLORS).filter((name) => sites.some((s) => s.colors.includes(name)));

  if ([...bar.children].map((ribbon) => ribbon.dataset.color).join() !== present.join()) {
    bar.replaceChildren(
      ...present.map((name) => {
        const label = name[0].toUpperCase() + name.slice(1);
        const ribbon = el("button", { type: "button", className: "ribbon", title: label });
        ribbon.ariaLabel = label;
        ribbon.dataset.color = name;
        ribbon.style.setProperty("--color", COLORS[name]);
        ribbon.addEventListener("click", () => {
          filter.color = filter.color === name ? null : name;
          draw();
        });
        return ribbon;
      }),
    );
  }
  for (const ribbon of bar.children) {
    ribbon.ariaPressed = String(ribbon.dataset.color === filter.color);
  }
}

/* ---------- Shelves ---------- */

const GAP = 24; // between categories, and between covers; matches style.css
const opened = new Set();

const pen = document.createElement("canvas").getContext("2d");
function labelWidth(text) {
  pen.font = "600 15px Archivo, system-ui, sans-serif";
  return pen.measureText(text).width + 6;
}

// Packs books onto shelves, category by category. In the spines view each shelf
// always has exactly one open book, so its total width never changes and the
// books stay put under the pointer.
function drawShelves(shown, covers) {
  const room = $("shelves").clientWidth;
  const columns = Math.max(1, Math.round(room / 430));
  const column = Math.floor((room - (columns - 1) * GAP) / columns);
  const tallest = covers ? clamp(236, column * 0.74, 330) : clamp(236, innerWidth * 0.25, 330);
  const cover = Math.floor(Math.min(tallest * 1.36, room - 3 * 48 - GAP));

  const booksWidth = ({ books }) =>
    books.reduce((sum, book, i) => sum + (covers ? column + (i ? GAP : 0) : book.thick + 2), 0);
  const groupWidth = (group) => Math.max(group.label, booksWidth(group));
  const shelfWidth = (groups) =>
    (covers ? 0 : cover) + groups.reduce((sum, g, i) => sum + (i ? GAP : 0) + groupWidth(g), 0);

  const shelves = [[]];
  for (const name of categoryNames()) {
    for (const site of shown.filter((s) => categoryOf(s) === name)) {
      const tall = heightOf(site, tallest);
      const book = { site, tall, thick: thickness(site.title, tall) };
      const add = (groups) => {
        if (groups.at(-1)?.name !== name) groups.push({ name, label: labelWidth(name), books: [] });
        groups.at(-1).books.push(book);
      };

      const groups = shelves.at(-1);
      add(groups);
      const alone = groups.length === 1 && groups[0].books.length === 1;
      if (shelfWidth(groups) > room && !alone) {
        groups.at(-1).books.pop();
        if (!groups.at(-1).books.length) groups.pop();
        shelves.push([]);
        add(shelves.at(-1));
      }
    }
  }

  $("shelves").replaceChildren(
    ...shelves
      .filter((groups) => groups.length)
      .map((groups) => {
        const shelf = el("section", { className: covers ? "shelf board covers" : "shelf board" });
        const spare = clamp(0, room - shelfWidth(groups), 90);
        shelf.style.setProperty("--cover", `${cover + Math.floor(spare)}px`);
        shelf.style.setProperty("--column", `${column}px`);

        const here = groups.flatMap((group) => group.books.map((book) => book.site));
        const open =
          here.find((site) => opened.has(site.id)) ??
          here.reduce((a, b) => (b.savedAt > a.savedAt ? b : a));

        for (const group of groups) {
          const node = el(
            "div",
            { className: "group" },
            el("h2", { textContent: group.name }),
            el("ul", {}, ...group.books.map((b) => bookNode(b, covers || b.site === open))),
          );
          node.style.paddingRight = `${Math.max(0, groupWidth(group) - booksWidth(group))}px`;
          shelf.append(node);
        }
        if (!covers) openOnPointer(shelf);
        return shelf;
      }),
  );
}

function bookNode({ site, tall }, open) {
  const picture = el("span", { className: "pic" });
  if (site.shot) {
    picture.append(el("img", { src: shotUrl(site), alt: "", loading: "lazy" }));
  } else {
    picture.append(el("span", { className: "no-shot", textContent: "No screenshot" }));
  }

  const link = el(
    "a",
    { href: site.url, target: "_blank", rel: "noopener noreferrer", title: site.title },
    spine(site.title, toneOf(site), tall),
    el("span", { className: "cover" }, picture),
  );
  link.ariaLabel = site.title;

  const edit = el("button", { type: "button", textContent: "Edit" });
  edit.ariaLabel = `Edit ${site.title}`;
  edit.addEventListener("click", () => openEditor(site));

  const saved = new Date(site.savedAt);
  const date = saved.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: saved.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  });
  const strip = el(
    "div",
    { className: "strip" },
    el(
      "div",
      {},
      el("span", { textContent: domainOf(site.url) }),
      el("time", { textContent: date, title: `Saved ${saved.toLocaleString()}` }),
      edit,
    ),
  );

  const book = el("li", { className: open ? "book open" : "book" }, link, strip);
  book.dataset.id = site.id;
  paint(book, site.title, toneOf(site), tall);
  return book;
}

function openOnPointer(shelf) {
  let timer;
  const open = (book) => {
    clearTimeout(timer);
    if (book.classList.contains("open")) return;
    for (const other of shelf.querySelectorAll(".open")) {
      other.classList.remove("open");
      opened.delete(other.dataset.id);
    }
    book.classList.add("open");
    opened.add(book.dataset.id);
  };

  for (const book of shelf.querySelectorAll(".book")) {
    const link = book.querySelector("a");
    let firstTap = false;
    book.addEventListener("pointerenter", (event) => {
      if (event.pointerType !== "mouse") return;
      clearTimeout(timer);
      timer = setTimeout(open, 60, book);
    });
    link.addEventListener("focus", () => open(book));
    // On a touch screen the first tap opens the book and the second visits the site.
    link.addEventListener("pointerdown", (event) => {
      firstTap = event.pointerType !== "mouse" && !book.classList.contains("open");
    });
    link.addEventListener("click", (event) => {
      if (!firstTap) return;
      event.preventDefault();
      firstTap = false;
      open(book);
    });
  }
  shelf.addEventListener("pointerleave", () => clearTimeout(timer));
}

// Left and right arrows walk along the shelves.
$("shelves").addEventListener("keydown", (event) => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
  if (!step || !event.target.matches("a")) return;
  event.preventDefault();
  const links = [...$("shelves").querySelectorAll(".book a")];
  links[links.indexOf(event.target) + step]?.focus();
});

for (const name of ["spines", "covers"]) {
  $(`view-${name}`).addEventListener("click", () => {
    view = name;
    try {
      localStorage.setItem("view", name);
    } catch {}
    draw();
  });
}

let lastWidth = 0;
new ResizeObserver(() => {
  const width = $("shelves").clientWidth;
  if (width === lastWidth) return;
  lastWidth = width;
  // Drawing resizes what is being watched, so wait for the next frame.
  requestAnimationFrame(draw);
}).observe($("shelves"));

/* ---------- Search ---------- */

$("search").addEventListener("input", () => {
  filter.text = $("search").value;
  draw();
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "/" || event.target.matches("input") || $("editor").open) return;
  event.preventDefault();
  $("search").focus();
});

$("clear").addEventListener("click", () => {
  Object.assign(filter, { text: "", category: null, color: null });
  $("search").value = "";
  draw();
});

/* ---------- Edit and remove ---------- */

let editing;

// The spine beside the form follows the name as it is typed.
function drawEditSpine() {
  const title = $("edit-name").value.trim() || domainOf(editing.site.url);
  $("edit-spine").replaceChildren(spine(title, toneOf(editing.site), 290));
}

$("edit-name").addEventListener("input", drawEditSpine);

async function openEditor(site) {
  $("edit-name").value = site.title;
  const category = await categoryPicker($("edit-category"), site.category);
  editing = { site, category };
  drawEditSpine();
  $("editor").showModal();
}

$("edit-form").addEventListener("submit", async () => {
  const { site, category } = editing;
  const title = $("edit-name").value.trim() || domainOf(site.url);
  await putSite({ ...site, title, category: category() });
  refresh();
});

$("cancel").addEventListener("click", () => $("editor").close());

$("editor").addEventListener("click", (event) => {
  if (event.target === $("editor")) $("editor").close();
});

$("remove").addEventListener("click", async () => {
  const { site } = editing;
  $("editor").close();
  await deleteSite(site.id);
  await refresh();
  toast(`Removed ${site.title}.`, async () => {
    await putSite(site);
    refresh();
  });
});

let toastTimer;
function toast(text, undo) {
  clearTimeout(toastTimer);
  $("toast-text").textContent = text;
  $("undo").hidden = !undo;
  $("undo").onclick = () => {
    $("toast").hidden = true;
    undo();
  };
  $("toast").hidden = false;
  toastTimer = setTimeout(() => ($("toast").hidden = true), 7000);
}

/* ---------- Backup ---------- */

const toDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

$("export").addEventListener("click", async () => {
  const backup = await Promise.all(
    sites.map(async ({ id, shot, ...rest }) => ({ ...rest, shot: shot && (await toDataUrl(shot)) })),
  );
  const file = new Blob([JSON.stringify({ shelf: 1, sites: backup })], {
    type: "application/json",
  });
  const url = URL.createObjectURL(file);
  const day = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD
  el("a", { href: url, download: `shelf-backup-${day}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
});

$("import").addEventListener("click", () => $("file").click());

$("file").addEventListener("change", async () => {
  const [file] = $("file").files;
  $("file").value = "";
  if (!file) return;

  let backup;
  try {
    backup = JSON.parse(await file.text());
  } catch {
    backup = null;
  }
  if (!Array.isArray(backup?.sites)) {
    toast("That file isn’t a Shelf backup.");
    return;
  }

  const known = new Set(sites.map((site) => site.url));
  let added = 0;
  for (const item of backup.sites) {
    const url = cleanUrl(item?.url);
    if (!url || known.has(url)) continue;
    known.add(url);
    await putSite({
      id: crypto.randomUUID(),
      url,
      title: String(item.title || domainOf(url)),
      category: String(item.category || ""),
      colors: Array.isArray(item.colors) ? item.colors.filter((c) => Object.hasOwn(COLORS, c)) : [],
      tone: readTone(item.tone),
      shot: await readShot(item.shot),
      savedAt: Number(item.savedAt) || Date.now(),
    });
    added++;
  }
  await refresh();
  toast(added ? `Restored ${added} ${added === 1 ? "site" : "sites"}.` : "Everything in that backup is already here.");
});

function readTone(value) {
  const valid =
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c));
  return valid ? value : null;
}

async function readShot(value) {
  if (typeof value !== "string" || !/^data:image\/(webp|png|jpeg);base64,/.test(value)) return null;
  try {
    return await (await fetch(value)).blob();
  } catch {
    return null;
  }
}

onChange(refresh);
refresh();
// Labels are measured with the real typeface once it has loaded.
document.fonts.load("600 15px Archivo").then(draw);
