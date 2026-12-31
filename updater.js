// The update controls in the gallery. This is a script of its own, so that a
// mistake in gallery.js can still be fixed by an update.

import { $ } from "./lib/dom.js";
import {
  findUpdate,
  forgetFolder,
  install,
  restart,
  savedFolder,
  useFolder,
} from "./lib/update.js";

const ACCESS = { mode: "readwrite" };
const CHECK_EVERY = 5 * 60_000;

let found = null; // the update waiting to be installed
let lastCheck = 0;

/* ---------- Notice ---------- */

let hideTimer;
function notice(text, action, onAction) {
  clearTimeout(hideTimer);
  $("notice-text").textContent = text;
  $("notice-action").hidden = !action;
  $("notice-action").textContent = action ?? "";
  $("notice-action").onclick = onAction;
  $("notice").hidden = false;
}

// For news that needs no answer.
function announce(text) {
  notice(text);
  hideTimer = setTimeout(() => ($("notice").hidden = true), 7000);
}

$("notice-close").addEventListener("click", () => {
  $("notice").hidden = true;
  localStorage.setItem("update-offer", "seen");
});

/* ---------- Checking and installing ---------- */

// Don't restart Shelf while something would be lost: an open window, an Undo
// that is still on offer, a search being typed, or a site being saved.
async function busy() {
  if (document.querySelector("dialog[open]") || !$("toast").hidden) return true;
  if (document.activeElement === $("search")) return true;
  const popups = await chrome.runtime.getContexts({ contextTypes: ["POPUP"] });
  return popups.length > 0;
}

async function installNow(folder) {
  notice("Updating Shelf…");
  try {
    await install(found, folder);
    localStorage.setItem("updated", "yes");
    await restart();
  } catch (error) {
    console.warn("Update failed:", error);
    const reason = error.name === "Error" ? error.message : "Chrome couldn’t change the Shelf folder";
    notice(`Couldn’t update. ${reason}.`, "Try again", () => installNow(folder));
  }
}

async function askAndInstall(folder) {
  if ((await folder.requestPermission(ACCESS)) === "granted") await installNow(folder);
}

async function check() {
  lastCheck = Date.now();
  try {
    found = await findUpdate();
  } catch (error) {
    console.info("Couldn’t check for updates:", error.message); // offline, or GitHub is busy
    return;
  }

  const folder = await savedFolder();
  if (!found) {
    // After Chrome restarts it forgets the folder, unless it was told to allow
    // every visit. Ask before an update is waiting, so that one can be silent.
    if (folder && (await folder.queryPermission(ACCESS)) !== "granted") {
      notice("To keep updates automatic, choose “Allow on every visit”.", "Continue", async () => {
        if ((await folder.requestPermission(ACCESS)) === "granted") $("notice").hidden = true;
      });
    }
    return;
  }
  if (found.edited) {
    // Someone is working on these files. Only replace them when told to.
    if (folder) {
      notice("Updates are paused because your Shelf files were edited.", "Replace my edits", () =>
        askAndInstall(folder),
      );
    }
  } else if (!folder) {
    notice("A new version of Shelf is ready.", "Update", openSetup);
  } else if ((await folder.queryPermission(ACCESS)) !== "granted") {
    notice("A new version of Shelf is ready.", "Update", () => askAndInstall(folder));
  } else if (await busy()) {
    lastCheck = 0;
    setTimeout(checkOnce, 15_000);
  } else {
    await installNow(folder);
  }
}

// Only one gallery tab checks at a time.
const checkOnce = () =>
  navigator.locks.request("shelf-update", { ifAvailable: true }, (lock) => lock && check());

/* ---------- Turning automatic updates on and off ---------- */

function openSetup() {
  $("notice").hidden = true;
  $("setup-error").hidden = true;
  $("setup").showModal();
}

async function drawSwitch() {
  const on = Boolean(await savedFolder());
  $("auto-update").textContent = on ? "Turn off automatic updates" : "Turn on automatic updates";
  $("auto-update").onclick = async () => {
    if (!on) return openSetup();
    await forgetFolder();
    announce("Automatic updates are off.");
    drawSwitch();
  };
  return on;
}

$("setup-choose").addEventListener("click", async () => {
  try {
    await useFolder(await showDirectoryPicker({ id: "shelf", ...ACCESS }));
  } catch (error) {
    if (error.name === "AbortError") return; // closed the folder window
    console.warn(error);
    $("setup-error").textContent =
      error.name === "Error" ? error.message : "Chrome didn’t allow changes to that folder. Try again.";
    $("setup-error").hidden = false;
    return;
  }
  $("setup").close();
  announce("Automatic updates are on.");
  drawSwitch();
  checkOnce();
});

$("setup-cancel").addEventListener("click", () => $("setup").close());

/* ---------- Start ---------- */

async function start() {
  // Chrome does the updating for a copy that came from its store.
  if (chrome.runtime.getManifest().update_url) return;
  $("auto-update").hidden = false;
  const on = await drawSwitch();

  if (localStorage.getItem("updated")) {
    localStorage.removeItem("updated");
    announce(`Shelf was updated to ${chrome.runtime.getManifest().version}.`);
  } else if (!on && !localStorage.getItem("update-offer")) {
    notice("Get new versions of Shelf automatically?", "Set up", openSetup);
  }

  checkOnce();
  const checkIfDue = () => {
    if (!document.hidden && Date.now() - lastCheck > 60_000) checkOnce();
  };
  document.addEventListener("visibilitychange", checkIfDue);
  setInterval(checkIfDue, CHECK_EVERY);
}

start();
