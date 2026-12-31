// Keeps an unpacked copy of Shelf the same as the main branch on GitHub.
//
// Chrome only updates extensions that come from its store, so Shelf does it
// itself: it compares its files with GitHub's, downloads the ones that differ
// and writes them into the folder it was loaded from. The user picks that folder
// once. Saved sites live in Chrome's own storage and are never touched here.

const REPO = "premkajiwala-hub/shelf";
const BRANCH = "main";

/* ---------- What Shelf remembers about updates ---------- */

// Kept apart from the saved sites, in a database of its own.
let opening;
function open() {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("shelf-updates", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("state");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return opening;
}

async function state(mode, action) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("state", mode);
    const req = action(tx.objectStore("state"));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
const recall = (key) => state("readonly", (s) => s.get(key));
const remember = (key, value) => state("readwrite", (s) => s.put(value, key));
const forget = (key) => state("readwrite", (s) => s.delete(key));

export const savedFolder = () => recall("folder");
export const forgetFolder = () => forget("folder");

// The tab that is waiting for the gallery to come back after a restart.
export async function takeWaitingTab() {
  const id = await recall("return");
  if (id !== undefined) await forget("return");
  return id;
}

/* ---------- Comparing with GitHub ---------- */

async function github(path, accept = "application/vnd.github+json") {
  const response = await fetch(`https://api.github.com/repos/${REPO}/${path}`, {
    headers: { Accept: accept },
    cache: "no-cache",
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  return response;
}

// The fingerprint git gives a file, so ours can be compared with GitHub's list.
async function fingerprint(bytes) {
  const head = new TextEncoder().encode(`blob ${bytes.byteLength}\0`);
  const all = new Uint8Array(head.length + bytes.byteLength);
  all.set(head);
  all.set(new Uint8Array(bytes), head.length);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-1", all));
  return [...hash].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Reads one of Shelf's own files as it is on disk now.
async function installed(path) {
  try {
    const response = await fetch(chrome.runtime.getURL(path), { cache: "no-store" });
    return response.ok ? await fingerprint(await response.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

// Hidden files and the README's pictures aren't part of the extension.
const isOurs = ({ type, mode, path }) =>
  type === "blob" && mode !== "120000" && !/(^|\/)\./.test(path) && !path.startsWith("docs/");

// Returns null when Shelf is up to date. Otherwise { commit, files, changed, edited },
// where "edited" says that someone changed these files on this computer.
export async function findUpdate() {
  const running = chrome.runtime.getManifest().version;
  const sha = await github(`commits/${BRANCH}`, "application/vnd.github.sha");
  const commit = (await sha.text()).trim();
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error("GitHub sent an unknown answer");

  const current = await recall("current");
  if (current?.commit === commit && current.version === running) return null;

  const { tree, truncated } = await (await github(`git/trees/${commit}?recursive=1`)).json();
  if (truncated) throw new Error("The file list is incomplete");
  const files = tree.filter(isOurs).map(({ path, sha }) => ({ path, sha }));

  const local = new Map();
  await Promise.all(files.map(async ({ path }) => local.set(path, await installed(path))));
  const changed = files.filter(({ path, sha }) => local.get(path) !== sha);
  if (!changed.length) {
    await remember("current", { commit, version: running, files });
    return null;
  }

  const last = new Map(current?.files.map(({ path, sha }) => [path, sha]));
  const edited = changed.some(({ path }) => {
    const now = local.get(path);
    return last.has(path) && now !== null && now !== last.get(path);
  });
  return { commit, files, changed, edited };
}

/* ---------- The folder Shelf was loaded from ---------- */

const ownKey = chrome.runtime.getManifest().key;

async function exists(folder, name) {
  try {
    await folder.getDirectoryHandle(name);
    return true;
  } catch (error) {
    return error.name === "TypeMismatchError";
  }
}

// Chrome fills a temporary file and swaps it in on close, so nothing changes
// until the returned stream is closed.
async function prepare(folder, path, bytes) {
  const names = path.split("/");
  const name = names.pop();
  for (const part of names) folder = await folder.getDirectoryHandle(part, { create: true });
  const file = await folder.getFileHandle(name, { create: true });
  const stream = await file.createWritable();
  await stream.write(bytes);
  return stream;
}

// Makes sure a picked folder is the one Chrome is running, then remembers it.
// Throws an Error whose message can be shown to the user.
export async function useFolder(folder) {
  let manifest;
  try {
    const file = await (await folder.getFileHandle("manifest.json")).getFile();
    manifest = JSON.parse(await file.text());
  } catch {
    throw new Error("That folder has no Shelf in it. Choose the one that contains manifest.json.");
  }
  if (manifest.key !== ownKey) {
    throw new Error("That folder belongs to a different extension. Choose the Shelf folder.");
  }
  if (await exists(folder, ".git")) {
    throw new Error("That folder is a git clone. Update it with “git pull” instead.");
  }

  // A file written there must show up among this extension's own files.
  const probe = `update-check-${crypto.randomUUID()}.txt`;
  await (await prepare(folder, probe, new TextEncoder().encode("Shelf"))).close();
  const found = await installed(probe);
  await folder.removeEntry(probe);
  if (!found) {
    throw new Error("That’s another copy of Shelf. Choose the folder you loaded into Chrome.");
  }
  await remember("folder", folder);
}

/* ---------- Installing ---------- */

async function download(commit, { path, sha }) {
  const address = path.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(`https://raw.githubusercontent.com/${REPO}/${commit}/${address}`);
  if (!response.ok) throw new Error(`Couldn’t download ${path}`);
  const bytes = await response.arrayBuffer();
  if ((await fingerprint(bytes)) !== sha) throw new Error(`${path} arrived damaged`);
  return { path, bytes };
}

// Chrome ties the saved sites to the manifest's key. An update that changed it
// would open an empty shelf, so refuse one.
function checkManifest(bytes) {
  const manifest = JSON.parse(new TextDecoder().decode(bytes));
  if (manifest.key !== ownKey) throw new Error("The new version would lose your saved sites");
  const chromeVersion = Number(navigator.userAgent.match(/Chrome\/(\d+)/)?.[1]);
  if (Number.parseInt(manifest.minimum_chrome_version, 10) > chromeVersion) {
    throw new Error("The new version needs a newer Chrome");
  }
  return manifest;
}

// Everything is downloaded, checked and written beside the old files before the
// first one is replaced, and the manifest goes last. If any of that fails, the
// version already here stays whole.
export async function install({ commit, files, changed }, folder) {
  const downloads = await Promise.all(changed.map((file) => download(commit, file)));
  const manifest = downloads.find(({ path }) => path === "manifest.json");
  let version = chrome.runtime.getManifest().version;
  if (manifest) version = checkManifest(manifest.bytes).version;

  downloads.sort((a, b) => (a === manifest) - (b === manifest));
  const ready = [];
  try {
    for (const { path, bytes } of downloads) ready.push(await prepare(folder, path, bytes));
  } catch (error) {
    await Promise.allSettled(ready.map((stream) => stream.abort()));
    throw error;
  }
  for (const stream of ready) await stream.close();
  for (const { path, sha } of changed) {
    if ((await installed(path)) !== sha) throw new Error(`Couldn’t replace ${path}`);
  }
  await remember("current", { commit, version, files });
}

// Starts the new version. This closes the gallery, so a blank tab holds its
// place (and keeps the window open) until background.js loads the gallery there.
export async function restart() {
  const gallery = await chrome.tabs.getCurrent();
  const { id } = await chrome.tabs.create({
    url: "about:blank",
    windowId: gallery.windowId,
    index: gallery.index,
    active: gallery.active,
  });
  await remember("return", id);
  chrome.runtime.reload();
}
