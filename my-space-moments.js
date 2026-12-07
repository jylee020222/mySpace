(() => {
  const space = document.querySelector("#my-space-content");
  const viewer = document.querySelector("#my-space-viewer");
  const loading = document.querySelector("#my-space-loading");
  const dialog = document.querySelector("#my-space-moment");
  const root = document.querySelector("#my-space-moment-frame").attachShadow({ mode: "open" });
  const styles = document.createElement("link");
  styles.rel = "stylesheet";
  styles.href = "my-space-moments.css";
  const stage = document.createElement("div");
  Object.assign(stage.style, {
    position: "absolute", width: "1920px", height: "1080px",
    left: "50%", top: "50%", transformOrigin: "center",
    color: "#202b5c", fontFamily: '"Apple SD Gothic Neo", "Malgun Gothic", sans-serif'
  });
  styles.addEventListener("load", () => restoreGradientStrokes(stage));
  root.append(styles, stage);

  const navRoot = document.querySelector("#my-space-navigation").attachShadow({ mode: "open" });
  const navStyles = styles.cloneNode();
  const navStage = stage.cloneNode();
  navStage.style.top = "0";
  navStage.style.transformOrigin = "top center";
  const source = document.createElement("template");
  source.innerHTML = mySpaceMomentFrames["1579:1616"];
  navStage.append(source.content.querySelector('[data-node-id="2122:3616"]'));
  navStyles.addEventListener("load", () => restoreGradientStrokes(navStage));
  navRoot.append(navStyles, navStage);

  function styleNavigation(container) {
    const strokeSources = [
      [".updated-layer-73", "1600:2087"],
      [".updated-layer-75", "2121:3418"],
      [".updated-layer-76", "2121:3418"],
      [".updated-layer-77", "1600:2021"]
    ];
    for (const [selector, sourceId] of strokeSources) {
      const item = container.querySelector(selector);
      if (item) item.dataset.strokeSource = sourceId;
    }
  }
  styleNavigation(navStage);

  function fitNav() {
    const scale = Math.min(document.documentElement.clientWidth / 1920, window.innerHeight / 1080);
    navStage.style.transform = `translateX(-50%) scale(${scale})`;
  }

  function wireNavigation(container) {
    const routes = [
      ["홈", "1600:2080", 301, 46],
      ["오늘의 순간", "1600:2015", 768, 149],
      ["나의 공간", "my-space", 921, 149],
      ["기록 캘린더", "1579:3109", 1074, 149]
    ];
    for (const [label, id, left, width] of routes) {
      const link = document.createElement("a");
      link.className = "my-space-nav-control";
      link.href = `#${id}`;
      link.setAttribute("aria-label", label);
      if (id === "my-space") link.setAttribute("aria-current", "page");
      Object.assign(link.style, { left: `${left}px`, width: `${width}px` });
      link.addEventListener("click", (event) => {
        event.preventDefault();
        if (id !== "my-space") {
          history.pushState(null, "", `index.html#${id}`);
          syncLocation();
        }
      });
      container.append(link);
    }
  }
  wireNavigation(navStage);
  fitNav();

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let popupMotion;
  let closing = false;
  let closeTimer;
  const momentByFile = new Map([
    ["1. Ukulele.glb", ["1579:1616", "1579:1718", "1579:1741", "1579:1721"]],
    ["2. Sleep_Mask_Pillow.glb", ["1579:1972", "1579:2074", "1579:2097", "2003:1507"]],
    ["3. Party_Hat_Card.glb", ["1579:2714", "1579:2816", "1579:2838", "1579:2853"]]
  ]);
  function fitMoment() {
    const scale = Math.min(dialog.clientWidth / 1920, dialog.clientHeight / 1080);
    stage.style.transform = `translate(-50%, -50%) scale(${scale})`;
  }

  window.addEventListener("message", (event) => {
    if (event.source !== viewer.contentWindow || event.origin !== window.location.origin) return;
    if (event.data?.type === "my-space:featured-ready") {
      clearTimeout(slowLoadNotice);
      loading.hidden = event.data.loaded === event.data.total;
      if (!loading.hidden) loading.textContent = "일부 캐릭터를 불러오지 못했어요.";
      return;
    }
    if (event.data?.type !== "my-space:moment" || space.inert) return;

    const moment = momentByFile.get(event.data.fileName);
    if (!moment || dialog.open) return;

    const [id, backgroundId, closeId, portraitId] = moment;
    const template = document.createElement("template");
    template.innerHTML = mySpaceMomentFrames[id];
    const content = template.content.firstElementChild;
    for (const selector of [
      ":scope > [aria-hidden='true']",
      `[data-node-id="${backgroundId}"]`,
      `[data-node-id="${portraitId}"]`,
      ":scope > .updated-layer-72"
    ]) {
      content.querySelector(selector)?.remove();
    }
    const closeArtwork = content.querySelector(`[data-node-id="${closeId}"]`);
    const close = document.createElement("button");
    close.type = "button";
    close.id = "my-space-moment-close";
    close.className = closeArtwork.className;
    close.dataset.nodeId = closeId;
    close.setAttribute("aria-label", "순간 닫기");
    close.append(...closeArtwork.childNodes);
    closeArtwork.replaceWith(close);
    close.addEventListener("click", () => closeMoment());
    viewer.contentWindow.postMessage({ type: "my-space:modal-visibility", open: true }, "*");
    stage.replaceChildren(content);
    dialog.dataset.motion = "open";
    dialog.showModal();
    fitMoment();
    wireTagEditMotion(stage);
    restoreGradientStrokes(stage);
    close.focus({ preventScroll: true });
    if (!reduceMotion.matches) {
      popupMotion = stage.firstElementChild.animate([
        { scale: ".91", offset: 0, easing: "cubic-bezier(.18,.7,.3,1)" },
        { scale: "1.012", offset: .65, easing: "ease-out" },
        { scale: "1", offset: 1 }
      ], { id: "my-space-popup-open", duration: 380, fill: "backwards" });
    }
  });

  function finishClose() {
    if (!dialog.open) return;
    clearTimeout(closeTimer);
    popupMotion?.cancel();
    popupMotion = undefined;
    viewer.contentWindow.postMessage({ type: "my-space:modal-visibility", open: false }, "*");
    dialog.close();
    delete dialog.dataset.motion;
    stage.replaceChildren();
    closing = false;
    if (!space.inert) viewer.focus();
  }

  function closeMoment(immediate = false) {
    if (!dialog.open) return;
    if (closing) {
      if (immediate) finishClose();
      return;
    }
    closing = true;
    viewer.contentWindow.postMessage({ type: "my-space:clear-selection" }, "*");
    if (immediate || reduceMotion.matches) {
      finishClose();
      return;
    }

    const content = stage.firstElementChild;
    const { opacity, scale } = getComputedStyle(content);
    popupMotion?.cancel();
    dialog.dataset.motion = "close";
    popupMotion = content.animate([
      { opacity, scale },
      { opacity: 0, scale: ".94" }
    ], { id: "my-space-popup-close", duration: 210, easing: "ease-in", fill: "forwards" });
    popupMotion.finished.then(finishClose, () => {});
    closeTimer = setTimeout(finishClose, 260);
  }

  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeMoment();
  });
  window.addEventListener("resize", () => { fitNav(); if (dialog.open) fitMoment(); });
  window.addEventListener("popstate", () => {
    if (location.hash !== "#my-space") closeMoment(true);
  });

  function syncViewerVisibility() {
    viewer.contentWindow.postMessage({ type: "my-space:visibility", visible: !space.inert }, "*");
  }
  viewer.addEventListener("load", syncViewerVisibility);
  new MutationObserver(syncViewerVisibility).observe(space, { attributes: true, attributeFilter: ["inert"] });
  const slowLoadNotice = setTimeout(() => {
    loading.textContent = "캐릭터를 불러오는 데 시간이 조금 걸리고 있어요…";
  }, 12000);
  syncViewerVisibility();
})();
