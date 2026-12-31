// Restarting the extension closes its pages. When the gallery restarts Shelf to
// finish an update, this opens the gallery again in the tab that was kept for it.

import { takeWaitingTab } from "./lib/update.js";

chrome.runtime.onInstalled.addListener(async () => {
  const tab = await takeWaitingTab();
  if (tab === undefined) return;
  const url = chrome.runtime.getURL("gallery.html");
  try {
    await chrome.tabs.update(tab, { url });
  } catch {
    await chrome.tabs.create({ url }); // that tab was closed meanwhile
  }
});
