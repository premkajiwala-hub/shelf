import { allSites } from "./db.js";

// Shown until you have categories of your own. Edit this list to suit you.
const STARTERS = ["Portfolio", "Shop", "Food", "Agency", "App"];

// Your own categories first, most used first, then any starters left over.
async function suggestions() {
  const counts = new Map();
  for (const { category } of await allSites()) {
    if (category) counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  const used = [...counts].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  const known = new Set(used.map((name) => name.toLowerCase()));
  return [...used, ...STARTERS.filter((name) => !known.has(name.toLowerCase()))];
}

// Fills a <fieldset> with one button per category and a box for a new one.
// Returns a function that gives the chosen category, or "" for none.
export async function categoryPicker(fieldset, current = "") {
  const names = await suggestions();
  let chosen = current;

  const legend = document.createElement("legend");
  legend.textContent = "Category";

  const input = document.createElement("input");
  input.type = "text";
  input.placeholder = "New category";
  input.ariaLabel = "New category";
  input.maxLength = 30;

  const buttons = names.map((name) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chip";
    button.textContent = name;
    button.addEventListener("click", () => {
      chosen = chosen === name ? "" : name;
      input.value = "";
      paint();
    });
    return button;
  });

  function paint() {
    for (const button of buttons) button.ariaPressed = String(button.textContent === chosen);
  }

  input.addEventListener("input", () => {
    const typed = input.value.trim().replace(/\s+/g, " ");
    // Typing "shop" picks the existing "Shop" instead of making a second one.
    chosen = names.find((name) => name.toLowerCase() === typed.toLowerCase()) ?? typed;
    paint();
  });

  const chips = document.createElement("div");
  chips.className = "chips";
  chips.append(...buttons, input);
  fieldset.replaceChildren(legend, chips);
  paint();
  return () => chosen;
}
