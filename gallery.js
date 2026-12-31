import { allSites, cleanUrl, deleteSite, domainOf, onChange, putSite } from "./lib/db.js";
import { COLORS } from "./lib/image.js";
import { categoryPicker } from "./lib/category.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const UNSORTED = "Unsorted";
const filter = { text: "", category: null, color: null };
let sites = [];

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
  draw();
}

function draw() {
  // A filter can point at something that was just removed or renamed.
  if (filter.category && !sites.some((s) => (s.category || UNSORTED) === filter.category)) {
    filter.category = null;
  }
  if (filter.color && !sites.some((s) => s.colors.includes(filter.color))) filter.color = null;

  drawFilters();

  const words = filter.text.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = sites.filter((site) => {
    if (filter.category && (site.category || UNSORTED) !== filter.category) return false;
    if (filter.color && !site.colors.includes(filter.color)) return false;
    const text = `${site.title} ${site.url} ${site.category}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });

  $("sites").replaceChildren(...shown.map(card));
  $("filters").hidden = sites.length === 0;
  $("export").hidden = sites.length === 0;
  $("search").hidden = sites.length === 0;
  $("count").textContent = sites.length
    ? shown.length === sites.length
      ? `${sites.length} saved`
      : `${shown.length} of ${sites.length}`
    : "";

  $("empty").hidden = shown.length > 0;
  $("clear").hidden = sites.length === 0;
  $("empty-text").textContent = sites.length
    ? "Nothing matches."
    : "Nothing here yet. Open a website you like and click the Shelf icon in your toolbar, or press Alt+S.";
}

function drawFilters() {
  const counts = new Map();
  for (const site of sites) {
    const name = site.category || UNSORTED;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const names = [...counts.keys()].sort(
    (a, b) => (a === UNSORTED) - (b === UNSORTED) || a.localeCompare(b),
  );

  const redraw = (key, value) => () => {
    filter[key] = value;
    draw();
    // Drawing replaces the buttons, so put keyboard focus back where it was.
    document.querySelector(`[data-key="${key}"][aria-pressed="true"]`)?.focus();
  };

  const tab = (label, value) => {
    const button = el("button", { type: "button", className: "tab", textContent: label });
    button.ariaPressed = String(filter.category === value);
    button.dataset.key = "category";
    button.addEventListener("click", redraw("category", value));
    return button;
  };
  $("categories").replaceChildren(tab("All", null), ...names.map((name) => tab(name, name)));

  const present = Object.keys(COLORS).filter((name) => sites.some((s) => s.colors.includes(name)));
  $("colors").replaceChildren(
    ...present.map((name) => {
      const on = filter.color === name;
      const label = name[0].toUpperCase() + name.slice(1);
      const button = el("button", { type: "button", className: "dot", title: label });
      button.ariaLabel = label;
      button.ariaPressed = String(on);
      button.dataset.key = "color";
      button.style.setProperty("--dot", COLORS[name]);
      button.addEventListener("click", redraw("color", on ? null : name));
      return button;
    }),
  );
}

function card(site) {
  const picture = el("span", { className: "shot" });
  if (site.shot) {
    picture.append(el("img", { src: shotUrl(site), alt: "", loading: "lazy" }));
  } else {
    picture.append(el("span", { className: "no-shot", textContent: domainOf(site.url) }));
  }

  const link = el(
    "a",
    { href: site.url, target: "_blank", rel: "noopener noreferrer", title: site.title },
    picture,
    el("span", { className: "title", textContent: site.title }),
    el("span", { className: "domain", textContent: domainOf(site.url) }),
  );
  const edit = el("button", { type: "button", className: "link edit", textContent: "Edit" });
  edit.ariaLabel = `Edit ${site.title}`;
  edit.addEventListener("click", () => openEditor(site));
  return el("li", {}, link, edit);
}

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

async function openEditor(site) {
  $("edit-name").value = site.title;
  const category = await categoryPicker($("edit-category"), site.category);
  editing = { site, category };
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
      shot: await readShot(item.shot),
      savedAt: Number(item.savedAt) || Date.now(),
    });
    added++;
  }
  await refresh();
  toast(added ? `Restored ${added} ${added === 1 ? "site" : "sites"}.` : "Everything in that backup is already here.");
});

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
