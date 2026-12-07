function wireTagEditMotion(root, createButton) {
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let shake;
  for (const icon of root.querySelectorAll('[data-name="Vector"]')) {
    const labels = [...icon.parentElement.children].filter((element) => element.matches("p"));
    if (!labels.length || !icon.querySelector('img[src$=".svg"]')) continue;
    if (icon.offsetWidth < 7 || icon.offsetWidth > 18 || icon.offsetHeight < 7 || icon.offsetHeight > 18) continue;
    const bounds = icon.getBoundingClientRect();
    const label = labels
      .map((element) => ({ element, bounds: element.getBoundingClientRect() }))
      .filter(({bounds: text}) => Math.abs(text.top + text.height / 2 - bounds.top - bounds.height / 2) < bounds.height * .6
        && text.right <= bounds.left + bounds.width * .25 && bounds.left - text.right < bounds.width * 1.7)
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
