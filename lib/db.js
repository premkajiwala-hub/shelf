// Everything is stored in this browser with IndexedDB. Nothing is sent anywhere.
//
// A site looks like this:
// { id, url, title, category, colors: ["white", "blue"], tone: ["#ffffff", "#2467e3"],
//   palette, shot: Blob | null, savedAt }

const STORE = "sites";
const channel = new BroadcastChannel("shelf");

let opening;
function open() {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("shelf", 1);
    req.onupgradeneeded = () => {
      const store = req.result.createObjectStore(STORE, { keyPath: "id" });
      store.createIndex("url", "url", { unique: true });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return opening;
}

async function run(mode, action) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = action(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const allSites = async () =>
  (await run("readonly", (s) => s.getAll())).sort((a, b) => b.savedAt - a.savedAt);

export const findByUrl = (url) => run("readonly", (s) => s.index("url").get(url));

export async function putSite(site) {
  await run("readwrite", (s) => s.put(site));
  channel.postMessage("changed");
}

export async function deleteSite(id) {
  await run("readwrite", (s) => s.delete(id));
  channel.postMessage("changed");
}

// Brings a site saved by an older version up to date. Reads and writes in one
// step, and leaves alone a site that was saved again in the meantime.
export const setLook = (id, { colors, tone, palette }) =>
  run("readwrite", (store) => {
    const req = store.get(id);
    req.onsuccess = () => {
      const site = req.result;
      if (site && site.palette !== palette) {
        store.put({ ...site, colors, tone: site.tone ?? tone, palette });
      }
    };
    return req;
  });

// Fires when another Shelf window (such as the save popup) changes something.
export const onChange = (fn) => channel.addEventListener("message", fn);

// Same page, same address: drop tracking tags and in-page anchors so a site
// isn't saved twice. "#/..." is kept because some apps use it for real pages.
export function cleanUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (!/^#!?\//.test(url.hash)) url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_\w+|fbclid|gclid|igsh|igshid|mc_eid)$/i.test(key)) url.searchParams.delete(key);
  }
  return url.href;
}

export const domainOf = (url) => new URL(url).hostname.replace(/^www\./, "");
