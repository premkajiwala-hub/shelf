import { cleanUrl, domainOf, findByUrl, putSite } from "./lib/db.js";
import { PALETTE, processCapture } from "./lib/image.js";
import { categoryPicker } from "./lib/category.js";
import { $, el } from "./lib/dom.js";
import { spine, toneOf } from "./lib/spine.js";

function say(text) {
  $("message").textContent = text;
  $("message").hidden = false;
}

$("open").addEventListener("click", async () => {
  await chrome.tabs.create({ url: chrome.runtime.getURL("gallery.html") });
  window.close();
});

async function start() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = cleanUrl(tab?.url);
  if (!url) {
    say("This page can’t be saved. Open a website and try again.");
    return;
  }

  // Take the picture first, before anything on the page moves.
  let capture = null;
  try {
    capture = await processCapture(
      await chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" }),
    );
  } catch (error) {
    console.warn("Screenshot failed:", error);
  }

  const existing = await findByUrl(url);
  const shot = capture?.shot ?? existing?.shot ?? null;
  const colors = capture?.colors ?? existing?.colors ?? [];

  const tone = capture?.tone ?? existing?.tone ?? null;

  // The book as it will stand in the gallery, with the name kept up to date.
  const picture = el("span", { className: "pic" });
  if (shot) picture.append(el("img", { src: URL.createObjectURL(shot), alt: "" }));
  else picture.append(el("span", { className: "no-shot", textContent: "No screenshot" }));
  const drawPreview = () => {
    const title = $("name").value.trim() || domainOf(url);
    $("preview").replaceChildren(spine(title, toneOf({ tone, colors, shot }), 176), picture);
  };

  if (existing) {
    say("Already on your shelf. Update it to replace the screenshot.");
    $("save").textContent = "Update";
  } else if (!shot) {
    say("Chrome blocked a screenshot here. The link will still be saved.");
  }

  $("name").value = existing?.title ?? (tab.title?.trim() || domainOf(url));
  drawPreview();
  $("name").addEventListener("input", drawPreview);
  const category = await categoryPicker($("category"), existing?.category);
  $("form").hidden = false;
  $("save").focus();

  $("form").addEventListener("submit", async (event) => {
    event.preventDefault();
    $("save").disabled = true;
    try {
      await putSite({
        id: existing?.id ?? crypto.randomUUID(),
        url,
        title: $("name").value.trim() || domainOf(url),
        category: category(),
        colors,
        tone,
        palette: capture ? PALETTE : existing?.palette,
        shot,
        savedAt: existing?.savedAt ?? Date.now(),
      });
      $("save").textContent = existing ? "Updated" : "Saved";
      setTimeout(() => window.close(), 700);
    } catch (error) {
      console.error(error);
      say("Couldn’t save. Check that your disk isn’t full, then try again.");
      $("save").disabled = false;
    }
  });
}

start();
