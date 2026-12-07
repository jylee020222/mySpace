// Figma exports the same pencil artwork at several sizes.
const tagPencilAssets = new Set([
  "01429848-58a5-4efa-a2c3-c92f3524b194.svg",
  "4d3b9b42-5bc5-4685-8f09-ef01184a9447.svg",
  "5f1f7b56-af32-4f21-9ada-f8bec1d2f64b.svg",
  "6cd264e8-80c4-425e-a474-d6e15f7941a1.svg",
  "762280fd-4092-47cc-8902-75a454e5ac1a.svg",
  "7a9364d5-9230-4416-9be7-7c390c2a2627.svg",
  "947e0ecc-9c62-4f98-b631-d3e006f7c518.svg",
  "aa1dc379-1510-445f-8270-b6ad301f34ab.svg",
  "b87781f2-4f16-40ea-bf2f-468e926c6827.svg",
  "c283f0b3-9f7d-4829-81b4-6d1f8c79bc50.svg",
  "ce1b7f2f-dfe8-4ede-aada-987d97736bd1.svg",
]);

function wireTagEditMotion(root, createButton) {
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let shake;
  const pencils = [...root.querySelectorAll('img[src$=".svg"]')]
    .filter((image) => tagPencilAssets.has(image.getAttribute("src").split("/").pop()));
  for (const image of pencils) {
    const icon = image.closest("[data-node-id]");
    if (!icon) continue;
    const bounds = icon.getBoundingClientRect();
    if (!bounds.width || !bounds.height) continue;
    const labels = [...icon.parentElement.children].filter((element) => element.matches("p"));
    const label = labels
      .map((element) => ({ element, bounds: element.getBoundingClientRect() }))
      .filter(({bounds: text}) => Math.abs(text.top + text.height / 2 - bounds.top - bounds.height / 2) < bounds.height
        && text.right <= bounds.left + bounds.width * .5)
      .sort((a, b) => b.bounds.right - a.bounds.right)[0]?.element;
    if (!label) continue;

    const title = `${label.textContent.trim()} 수정`;
    const button = createButton ? createButton(bounds, title) : document.createElement("button");
    if (!createButton) {
      button.type = "button";
      button.setAttribute("aria-label", title);
      Object.assign(button.style, {
        position: "absolute", inset: "-3px", padding: "0", border: "0",
        background: "transparent", cursor: "pointer", pointerEvents: "auto", zIndex: "1"
      });
      icon.append(button);
    }
    button.addEventListener("click", () => {
      if (reducedMotion.matches) return;
      shake?.cancel();
      const angles = [0, -1.6, 1.8, -1.8, 1.8, -1.8, 1.7, -1.6, 1.5, -1.2, .7, 0];
      shake = label.animate(angles.map((angle) => ({
        rotate: `${angle}deg`,
        translate: `0 ${Math.abs(angle) * -.22}px`,
        easing: "ease-in-out"
      })), { id: "tag-text-shake", duration: 2000, composite: "add" });
    });
  }
}
