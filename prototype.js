const HOME = "1600:2080";
const MOMENTS = "1600:2015";
const SPACE = "1575:1103";
const SPACE_SHELL = "1912:3197";
const SPACE_DETAILS = new Set(["1579:1616", "1579:1972", "1579:2714"]);
const isSpaceFrame = (id) => id === SPACE || id === SPACE_SHELL || SPACE_DETAILS.has(id);
const MOMENT_TRACKS = {
  cards: ["1641:104", "1641:170", "1641:236", MOMENTS, "1641:302", "1641:368", "1641:434"],
  detail: ["1626:3532", "1626:3326", "1626:3123", "1769:3174", "1626:3223", "1626:3429", "1626:3635"],
  expanded: ["1629:6150", "1629:5912", "1629:5676", "1629:5551", "1629:5793", "1629:6031", "1629:6269"]
};
const MOMENT_INTERMEDIATES = {
  cards: ["1647:167", "1647:568", "1647:648", null, "1647:408", "1647:488", "1647:101"],
  detail: ["1722:349", "1722:457", "1722:565", "1699:349", "1722:670", "1722:778", "1722:886"]
};
const DETAIL_EDGE = { width: .055, top: .22, bottom: .90 };
const DOT_TRANSITION = { type: "SMART_ANIMATE", duration: .45, easing: { type: "EASE_OUT" } };
const PERIODS = { W: "1579:3109", M: "1579:3332", "6M": "1579:3596", Y: "1579:3887" };
const CALENDAR_SEARCH_START = "1882:360";
const PERIOD_LEFTS = [1276.64, 1387.58, 1498.51, 1609.45];
const viewport = document.querySelector("#viewport");
const canvas = document.querySelector("#canvas");
const frame = document.querySelector("#frame");
const hotspots = document.querySelector("#hotspots");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const variables = new Map();
let current;
let pending;
let pointer;
let suppressClickUntil = 0;
let runningTransition;
let revision = 0;
let galleryRotation;
let galleryHoverDirection = 0;
let galleryHoverTimer;
let galleryHoverRevision = 0;
let galleryHoverSpeed = 1;
let galleryHoverPlaybackRate = 1;
let galleryHoverSpeedFrame = 0;
let galleryHoverAnimations = [];

const pagination = document.createElement("div");
pagination.id = "moment-pagination";
pagination.setAttribute("role", "group");
pagination.setAttribute("aria-label", "오늘의 순간 페이지");
pagination.hidden = true;
canvas.append(pagination);

const paginationButtons = MOMENT_TRACKS.cards.map((_, index) => {
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute("aria-label", `${index + 1}번 순간`);
  button.addEventListener("click", () => navigateMoment(index));
  pagination.append(button);
  return button;
});
const activeDot = document.createElement("span");
activeDot.className = "moment-active-dot";
activeDot.setAttribute("aria-hidden", "true");
pagination.append(activeDot);

function momentTrack(id) {
  for (const [name, targets] of Object.entries(MOMENT_TRACKS)) {
    const index = targets.indexOf(id);
    if (index >= 0) return { name, targets, index };
    const intermediateIndex = MOMENT_INTERMEDIATES[name]?.indexOf(id);
    if (intermediateIndex >= 0) return { name, targets, index: intermediateIndex };
  }
}

function navigateMoment(index) {
  const selected = momentTrack(current);
  if (!selected || selected.index === index) return;
  const label = selected.name === "cards"
    ? `${String(index + 1).padStart(2, "0")}번 페이지 점 클릭 영역`
    : `캐러셀 점 ${index + 1}`;
  const event = graph[current]?.events.find(([, name]) => name === label);
  const sourceClick = event?.[3].find(([trigger]) => trigger.type === "ON_CLICK");
  if (sourceClick) perform(sourceClick[1]);
  else show(selected.targets[index], DOT_TRANSITION);
}

pagination.addEventListener("keydown", (event) => {
  const index = paginationButtons.indexOf(event.target);
  if (index < 0) return;
  const last = paginationButtons.length - 1;
  const destinations = { ArrowLeft: (index + last) % (last + 1), ArrowRight: (index + 1) % (last + 1), Home: 0, End: last };
  const destination = destinations[event.key];
  if (destination === undefined) return;
  event.preventDefault();
  paginationButtons[destination].focus();
  navigateMoment(destination);
});

function syncMomentPagination(id) {
  const selected = momentTrack(id);
  pagination.hidden = !selected;
  if (!selected) return;
  const box = canvas.getBoundingClientRect();
  const scale = box.width / 1920;
  for (const image of frame.querySelectorAll("img")) {
    const bounds = image.getBoundingClientRect();
    const x = (bounds.x + bounds.width / 2 - box.x) / scale;
    const y = (bounds.y + bounds.height / 2 - box.y) / scale;
    if (x >= 891 && x <= 1028 && y >= 1008 && y <= 1038 && bounds.width / scale <= 16 && bounds.height / scale <= 16) {
      image.style.visibility = "hidden";
    }
  }
  pagination.style.setProperty("--active-dot", selected.index);
  for (const [index, button] of paginationButtons.entries()) {
    if (index === selected.index) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
  }
}

function fitCanvas() {
  if (!viewport.hidden && viewport.clientWidth > 0) {
    canvas.style.transform = `scale(${viewport.clientWidth / 1920})`;
  }
}

new ResizeObserver(fitCanvas).observe(viewport);

function expression(data) {
  if (data.type === "VARIABLE_ALIAS") return variables.get(data.value.id);
  if (data.type !== "EXPRESSION") return data.value;
  const args = data.value.expressionArguments.map(expression);
  switch (data.value.expressionFunction) {
    case "EQUALS": return args[0] === args[1];
    case "NOT_EQUAL": return args[0] !== args[1];
    case "AND": return args.every(Boolean);
    case "OR": return args.some(Boolean);
    case "NOT": return !args[0];
    default: return false;
  }
}

function perform(actions, historyMode = "push") {
  for (const action of actions) {
    if (action.type === "SET_VARIABLE") {
      variables.set(action.variableId, expression(action.variableValue));
      if (action.variableId === "VariableID:1637:105") {
        return show(PERIODS[variables.get(action.variableId)], action.transition, historyMode);
      }
    }
    if (action.type === "CONDITIONAL") {
      const block = action.conditionalBlocks.find((entry) => !entry.condition || expression(entry.condition));
      if (block) perform(block.actions, historyMode);
    }
    if (action.type === "NODE" && action.destinationId === "1637:1090") return show(PERIODS.M);
    if (action.type === "NODE" && frames[action.destinationId]) {
      return show(action.destinationId, action.transition, historyMode);
    }
    if (action.type === "BACK") history.back();
  }
}

function ease(easing) {
  const custom = easing?.easingFunctionCubicBezier;
  if (custom) return `cubic-bezier(${custom.x1},${custom.y1},${custom.x2},${custom.y2})`;
  return { EASE_IN: "ease-in", EASE_OUT: "ease-out", EASE_IN_AND_OUT: "ease-in-out", LINEAR: "linear" }[easing?.type] ?? "ease";
}

function taggedLayers(root) {
  const result = new Map();
  for (const element of root.querySelectorAll("[data-name]")) {
    if (!element.getClientRects().length) continue;
    const label = element.dataset.name;
    if (!/카드|배경|욕실목업|패널|모달|검색어/i.test(label) || /조작 영역/.test(label)) continue;
    if (result.has(label)) result.set(label, null);
    else result.set(label, element);
  }
  return result;
}

function layout(id, incoming) {
  clearTimeout(pending);
  const periods = Object.values(PERIODS);
  const keepsCalendarCards = periods.includes(current) && periods.includes(id);
  current = id;
  if (keepsCalendarCards) {
    const scene = frame.firstElementChild;
    const nextScene = incoming.firstElementChild;
    const cards = scene.querySelector(":scope > .updated-layer-302");
    const nextCards = nextScene.querySelector(":scope > .updated-layer-302");
    if (cards && nextCards) {
      const nextChildren = [...nextScene.children];
      const cardIndex = nextChildren.indexOf(nextCards);
      for (const child of [...scene.children]) {
        if (child !== cards) child.remove();
      }
      for (const attribute of nextScene.attributes) scene.setAttribute(attribute.name, attribute.value);
      cards.before(...nextChildren.slice(0, cardIndex));
      cards.after(...nextChildren.slice(cardIndex + 1));
    } else {
      frame.replaceChildren(nextScene);
    }
  } else {
    frame.replaceChildren(...incoming.childNodes);
  }
  restoreGradientStrokes(frame);
  if (momentTrack(id)?.name === "cards") keepOneGalleryLayerPerCard();
  restoreCalendarTypography(frame.firstElementChild, id);
  alignCalendarMonthArrows(frame.firstElementChild);
  matchCalendarDetailChart(frame.firstElementChild, id);
  restoreCalendarSearchIcon(frame.firstElementChild, id);
  hotspots.replaceChildren();
  document.title = graph[id]?.name ?? "UI Design";
  const moment = momentTrack(id);
  const hasMomentDots = Boolean(moment);
  const isPeriod = Object.values(PERIODS).includes(id);
  const hasPeriods = isPeriod || id.startsWith("1882:");
  const events = graph[id]?.events ?? [];
  for (const [, name, bounds, reactions] of events) {
    if (!bounds) {
      for (const [trigger, actions] of reactions) {
        if (trigger.type === "AFTER_TIMEOUT") {
          pending = setTimeout(() => perform(actions, "replace"), trigger.timeout * 1000);
        }
      }
      continue;
    }
    const click = reactions.find(([trigger]) => ["ON_CLICK", "ON_PRESS"].includes(trigger.type));
    const enter = reactions.find(([trigger]) => trigger.type === "MOUSE_ENTER");
    const leave = reactions.find(([trigger]) => trigger.type === "MOUSE_LEAVE");
    if (!click && !enter && !leave) continue;
    if ((isPeriod && click?.[1].some((action) => action.destinationId === "1865:347")) || (isPeriod && name === "Group 485") || (hasPeriods && name === "Month") || (hasMomentDots && /페이지 점 클릭 영역|캐러셀 점/.test(name))) continue;
    const button = hotspot(bounds, name, () => click && perform(click[1]));
    if (enter) button.addEventListener("pointerenter", () => perform(enter[1]));
    if (leave) button.addEventListener("pointerleave", () => perform(leave[1]));
  }
  if (moment && moment.name !== "cards") {
    const width = DETAIL_EDGE.width * 1920;
    const top = DETAIL_EDGE.top * 1080;
    const height = (DETAIL_EDGE.bottom - DETAIL_EDGE.top) * 1080;
    const count = moment.targets.length;
    hotspot([0, top, width, height], "이전 순간", () =>
      show(moment.targets[(moment.index + count - 1) % count]));
    hotspot([1920 - width, top, width, height], "다음 순간", () =>
      show(moment.targets[(moment.index + 1) % count]));
  }
  addNavigation(id);
  if (isPeriod) {
    const [, , bounds, reactions] = graph[PERIODS.W].events.find((event) => event[1] === "Group 485");
    const [, actions] = reactions.find(([trigger]) => trigger.type === "ON_CLICK");
    hotspot(bounds, "검색하기", () => {
      calendarReturnPeriod = id;
      perform(actions);
    });
    addCalendarMomentControls();
  }
  if (hasPeriods) addPeriodControls(id);
  const canvasBounds = canvas.getBoundingClientRect();
  const scale = canvasBounds.width / 1920;
  wireTagEditMotion(frame, (bounds, title) => hotspot([
    (bounds.left - canvasBounds.left) / scale - 3,
    (bounds.top - canvasBounds.top) / scale - 3,
    bounds.width / scale + 6, bounds.height / scale + 6
  ], title));
  syncMomentPagination(id);
}

const calendarMoments = [
  ["귀로 직접 음을 맞추며 성장을 느낀 순간", "1579:4300"],
  ["첫 팬케이크가 완성된 순간", "2122:3790"],
  ["마지막 조각이 자리를 찾은 순간", "2122:4009"]
];
let calendarReturnPeriod = PERIODS.W;

function addCalendarMomentControls() {
  const scene = frame.firstElementChild;
  const origin = canvas.getBoundingClientRect();
  const scale = origin.width / 1920;
  const labels = [...scene.querySelectorAll("p")];
  for (const [title, target] of calendarMoments) {
    const label = labels.find((element) => element.textContent.trim() === title);
    let card = label?.parentElement;
    while (card && card !== scene) {
      if (card.offsetWidth >= 260 && card.offsetWidth <= 330
        && card.offsetHeight >= 145 && card.offsetHeight <= 190) break;
      card = card.parentElement;
    }
    if (!card || card === scene) continue;
    const rect = card.getBoundingClientRect();
    const bounds = [(rect.left - origin.left) / scale, (rect.top - origin.top) / scale,
      rect.width / scale, rect.height / scale];
    hotspot(bounds, title, () => show(target));
  }
}

function restoreCalendarSearchIcon(scene, id) {
  const symbol = [...scene.querySelectorAll(".system-symbol")]
    .find((element) => element.textContent.trim() === "⌕");
  const slot = symbol?.parentElement ?? (id.startsWith("1882:") ? scene.querySelector(".layer-207") : null);
  if (!slot) return;
  scene.querySelectorAll(".calendar-icons .figma-search").forEach((icon) => icon.remove());
  const icon = document.createElement("span");
  icon.className = "calendar-search-magnifier";
  icon.setAttribute("aria-hidden", "true");
  slot.classList.add("calendar-search-icon-slot");
  slot.replaceChildren(icon);
}

function addPeriodControls(id) {
  const scene = frame.firstElementChild;
  const visuals = [...scene.querySelectorAll('[data-name="Month"]')];
  const isSearchTyping = id.startsWith("1882:");
  Object.entries(PERIODS).forEach(([period, target], index) => {
    const bounds = [PERIOD_LEFTS[index], 482.09, 89.464, 35.785];
    const visual = visuals.find((element) => element.textContent.trim() === period);
    if (visual) {
      place(visual, bounds);
      visual.dataset.periodVisual = period;
      visual.inert = true;
      if (isSearchTyping && period === "W") visual.classList.add("calendar-search-week");
      scene.append(visual);
    }
    const button = hotspot(bounds, period, () => show(target));
    button.setAttribute("aria-pressed", String(target === id || (isSearchTyping && period === "W")));
    button.classList.add("period-control");
  });
}

function revealCalendarPlot(plot, delay = 155, easing = "cubic-bezier(.35,.08,.25,1)") {
  plot.animate([
    { clipPath: "inset(0 100% 0 0)" },
    { clipPath: "inset(0)" }
  ], { id: "calendar-chart-trace", duration: 690, delay, fill: "backwards", easing });
}

function animateCalendarChart(id) {
  const chart = frame.querySelector('[data-name="Chart_Duration"]');
  if (!chart) return;
  const easing = "cubic-bezier(.35,.08,.25,1)";
  const plotDelay = 155;
  chart.animate([
    { clipPath: "inset(0 5% 76% round 18px)" },
    { clipPath: "inset(0 0 0 round 18px)", opacity: 1 }
  ], { id: "calendar-chart-unfold", duration: 575, fill: "backwards", easing });
  if (id === PERIODS["6M"]) {
    const plot = chart.querySelector('[data-node-id$=";1637:1115"]');
    if (plot) {
      plot.classList.add("calendar-pie-sweep");
      plot.animate([
        { "--calendar-pie-angle": "0deg", opacity: 0 },
        { "--calendar-pie-angle": "90deg", opacity: .22, offset: .25 },
        { "--calendar-pie-angle": "270deg", opacity: .68, offset: .74 },
        { "--calendar-pie-angle": "380deg", opacity: 1 }
      ], { id: "calendar-chart-pie", duration: 900, delay: plotDelay, fill: "backwards", easing });
    }
    return;
  }
  if (id === PERIODS.Y) {
    const columns = chart.querySelector('[data-name="Columns"]');
    if (columns) {
      revealCalendarPlot(columns, plotDelay, easing);
      columns.animate([
        { opacity: .14 },
        { opacity: .46, offset: .47 },
        { opacity: 1 }
      ], { id: "calendar-chart-bars-opacity", duration: 800, delay: plotDelay, fill: "backwards", easing });
    }
    return;
  }

  const plots = chart.querySelectorAll(
    '[data-name^="Area_"][data-node-id], [data-name^="Line_"], [data-node-id$=";1637:1077"], [data-node-id$=";1637:1079"]'
  );
  for (const plot of plots) revealCalendarPlot(plot, plotDelay, easing);
  if (id === PERIODS.W) {
    const purplePlot = frame.querySelector('[data-node-id="2131:893"]');
    if (purplePlot) revealCalendarPlot(purplePlot, plotDelay, easing);
    const box = chart.getBoundingClientRect();
    for (const dot of chart.querySelectorAll('[data-name^="Oval"]')) {
      const { left } = dot.getBoundingClientRect();
      const delay = plotDelay + Math.max(0, (left - box.left) / box.width) * 690;
      dot.animate([{ clipPath: "circle(0%)" }, { clipPath: "circle(75%)" }], {
        id: "calendar-chart-point", delay, duration: 170, fill: "backwards", easing: "ease-out"
      });
    }
  }
}

function groupMomentLayers(scene) {
  const box = canvas.getBoundingClientRect();
  const scale = box.width / 1920;
  const panelLayers = [...scene.children].filter((element) => {
    const boxes = element.getClientRects().length
      ? [...element.getClientRects()]
      : [...element.querySelectorAll("*")].flatMap((child) => [...child.getClientRects()]);
    if (!boxes.length) return false;
    const top = Math.min(...boxes.map((rect) => (rect.top - box.top) / scale));
    return top >= 200 && top < 990;
  });
  if (!panelLayers.length) return;
  const panel = document.createElement("div");
  panel.className = "moment-opening-panel";
  scene.insertBefore(panel, panelLayers[0]);
  panel.append(...panelLayers);
  return panel;
}

function visualModalLayers(scene) {
  const panel = groupMomentLayers(scene);
  if (!panel) return [];
  const layers = [];

  function collect(element) {
    if (element.matches("p, span, h1, h2, h3, h4, button")
      || [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim())) return;
    if (getComputedStyle(element).display === "contents"
      || element.textContent.trim()) {
      for (const child of element.children) collect(child);
      return;
    }
    if (element.getClientRects().length) layers.push(element);
  }

  for (const layer of panel.children) collect(layer);
  panel.replaceWith(...panel.childNodes);
  return layers;
}

function momentPanelParts(scene) {
  const panel = groupMomentLayers(scene);
  if (!panel) return [];
  const stage = canvas.getBoundingClientRect();
  const scale = stage.width / 1920;
  function measure(element) {
    const rect = element.getBoundingClientRect();
    const width = rect.width / scale;
    if (!rect.width || !rect.height || (width > 1500 && /모달/.test(element.dataset.name ?? "") && element.childElementCount > 4)) {
      return [...element.children].flatMap(measure);
    }
    return [{
      element,
      x: (rect.left - stage.left) / scale,
      y: (rect.top - stage.top) / scale,
      width,
      height: rect.height / scale
    }];
  }
  const parts = [...panel.children].flatMap(measure);
  panel.replaceWith(...panel.childNodes);
  return parts;
}

function animateMomentOpening(scene) {
  const parts = momentPanelParts(scene);
  const photo = parts.filter(({ element, x, y, width }) =>
    x < 500 && y < 570 && width > 430 && element.querySelector("img"))
    .sort((a, b) => b.width * b.height - a.width * a.height)[0];
  for (const part of parts) {
    const { element, width, height, x, y } = part;
    const shell = width > 1450 && height > 600;
    const withPhoto = photo && x + width / 2 < photo.x + photo.width
      && y + height / 2 < photo.y + photo.height;
    const opacity = getComputedStyle(element).opacity;
    element.animate([
      { translate: shell ? "var(--tx, 0px) var(--ty, 0px)" : "var(--tx, 0px) calc(var(--ty, 0px) + 12px)", opacity: shell ? .35 : withPhoto ? opacity : 0 },
      { translate: "var(--tx, 0px) var(--ty, 0px)", opacity }
    ], {
      id: "moment-modal-open",
      duration: shell ? 510 : 550,
      delay: shell || withPhoto ? 0 : x < 800 ? 165 : 250,
      fill: "backwards",
      easing: "ease-out"
    });
  }
}

function revealDetailLayer(element, duration, id) {
  const opacity = Number(getComputedStyle(element).opacity);
  element.animate([
    { opacity: 0, offset: 0 },
    { opacity: opacity * .18, offset: .24 },
    { opacity: opacity * .76, offset: .58 },
    { opacity, offset: .88 },
    { opacity, offset: 1 }
  ], { id, duration, fill: "backwards" });
}

const calendarDetailCharts = {
  "2122:3790": ["2132:925", "pancake"],
  "2122:4009": ["2132:924", "puzzle"]
};

function matchCalendarDetailChart(scene, id) {
  const spec = calendarDetailCharts[id];
  if (!spec) return;
  const [originalId, name] = spec;
  const original = scene.querySelector(`[data-node-id="${originalId}"]`);
  const template = document.createElement("template");
  template.innerHTML = frames["1579:4300"];
  const chart = template.content.querySelector('[data-node-id="1579:4430"]');
  chart.querySelector('[data-node-id="1579:4433"] img').src = `assets/calendar-detail-${name}.svg`;
  Object.assign(chart.style, { position: "absolute", left: "173px", top: "807.58px" });
  original.replaceWith(chart);
}

function animateCalendarDetail(scene, opensDetail) {
  const duration = 600;
  const offset = opensDetail ? 18 : -18;
  if (opensDetail) {
    const plot = scene.querySelector('[data-node-id="1579:4433"]');
    if (plot) revealCalendarPlot(plot);
  }
  for (const { element, x, width } of momentPanelParts(scene)) {
    if (x < 625 || width > 1240) continue;
    revealDetailLayer(element, duration, "calendar-detail-reveal");
    element.animate([{ translate: `${offset}px 0` }, { translate: "0 0" }], {
      id: "calendar-detail-slide", duration, fill: "backwards",
      composite: "add", easing: "cubic-bezier(.24,.72,.24,1)"
    });
  }
}

function animateMomentPanelChange(scene, expands) {
  const duration = 600;
  for (const { element, x, width } of momentPanelParts(scene)) {
    const center = x + width / 2;
    const left = center < 885;
    const right = center > 1450;
    if (width > 1000 || (!left && !right)) continue;
    const dx = left === expands ? -22 : 22;
    revealDetailLayer(element, duration, "moment-panel-reveal");
    element.animate([{ translate: `${dx}px 0` }, { translate: "0 0" }], {
      id: "moment-panel-change", duration, fill: "backwards",
      composite: "add", easing: "cubic-bezier(.24,.72,.24,1)"
    });
  }
}

function momentOrbitDirection(from, to) {
  if (!from || !to || from.name !== to.name || from.index === to.index) return null;
  const count = from.targets.length;
  const forward = (to.index - from.index + count) % count;
  return forward <= count / 2 ? "next" : "previous";
}

function galleryCardLayers() {
  const box = canvas.getBoundingClientRect();
  const factor = box.width / 1920;
  return [...frame.querySelectorAll('[data-name^="카드 0"]')].flatMap((card) => {
    const key = card.dataset.name.slice(0, 5);
    return [...card.children].flatMap((element) => {
      const style = getComputedStyle(element);
      const role = element.querySelector("img") ? "photo"
        : parseFloat(style.borderTopWidth) > 0 ? "panel" : null;
      const rect = element.getBoundingClientRect();
      if (!role || style.visibility === "hidden" || !rect.width || !rect.height || element.textContent.trim()) return [];
      return [{
        element, key: key + role, opacity: Number(style.opacity),
        x: (rect.left - box.left) / factor, y: (rect.top - box.top) / factor,
        width: rect.width / factor, height: rect.height / factor
      }];
    });
  });
}

function keepOneGalleryLayerPerCard() {
  const visibleLayers = new Map();
  for (const layer of galleryCardLayers()) {
    const existing = visibleLayers.get(layer.key);
    if (!layer.opacity || existing?.opacity > layer.opacity) {
      layer.element.style.visibility = "hidden";
      continue;
    }
    if (existing) existing.element.style.visibility = "hidden";
    visibleLayers.set(layer.key, layer);
  }

  const panels = [...visibleLayers.values()]
    .filter((layer) => layer.key.endsWith("panel"))
    .sort((a, b) => a.x - b.x);
  for (const panel of [panels[0], panels.at(-1)].filter(Boolean)) {
    panel.element.style.opacity = String(panel.opacity * .42);
    const photo = visibleLayers.get(panel.key.replace(/panel$/, "photo"));
    if (photo) photo.element.style.opacity = String(photo.opacity * .42);
  }
}

function interpolateGallerySlot(from, to, behind, ahead, property, t) {
  const start = from[property];
  const end = to[property];
  const delta = end - start;
  function tangent(other) {
    return other * delta > 0 ? (2 * other * delta) / (other + delta) : 0;
  }
  const entry = tangent(behind ? start - behind[property] : delta);
  const exit = tangent(ahead ? ahead[property] - end : delta);
  return start + t * (entry + t * (3 * delta - 2 * entry - exit
    + t * (entry + exit - 2 * delta)));
}

function animateMomentGallery(before, direction, easing, duration, hovering) {
  const side = direction === "next" ? 1 : -1;
  const previousLayers = new Map(before.map((layer) => [layer.key, layer]));
  const animations = [];
  const destinationLayers = galleryCardLayers();
  for (const after of destinationLayers) {
    const previous = previousLayers.get(after.key);
    if (!previous) continue;
    const dx = previous.x - after.x;
    const dy = previous.y - after.y;
    const centerDelta = dx + (previous.width - after.width) / 2;
    const wrapsBehind = side * centerDelta < -200;

    function pose(x, y, scaleX, scaleY) {
      return {
        translate: `calc(var(--tx, 0px) + ${x}px) calc(var(--ty, 0px) + ${y}px)`,
        transformOrigin: "0 0",
        scale: `${scaleX} ${scaleY}`,
        zIndex: wrapsBehind ? 0 : 1
      };
    }

    const start = { ...pose(dx, dy, previous.width / after.width, previous.height / after.height),
      opacity: previous.opacity };
    const end = { ...pose(0, 0, 1, 1), opacity: after.opacity };
    const keyframes = [start, end];
    if (wrapsBehind) {
      const depth = .80;
      const width = Math.min(previous.width, after.width) * depth;
      const height = Math.min(previous.height, after.height) * depth;
      const x = (dx + (previous.width + after.width) / 2 - width) / 2;
      const y = (dy + (previous.height + after.height) / 2 - height) / 2 - 28;
      const rearOpacity = Math.min(previous.opacity, after.opacity) * .16;
      keyframes.splice(1, 0,
        { opacity: rearOpacity, offset: .30 },
        { ...pose(x, y, width / after.width, height / after.height),
          opacity: rearOpacity, offset: .5 },
        { opacity: rearOpacity, offset: .72, easing: "ease-in-out" }
      );
    }
    if (hovering && !wrapsBehind) {
      const role = after.key.endsWith("photo") ? "photo" : "panel";
      const order = (layers) => layers.filter(({ key }) => key.endsWith(role)).sort((a, b) => a.x - b.x);
      const fromSlots = order(before);
      const toSlots = order(destinationLayers);
      const behind = fromSlots[fromSlots.indexOf(previous) + side];
      const ahead = toSlots[toSlots.indexOf(after) - side];
      for (let sample = 1; sample < 12; sample++) {
        const t = sample / 12;
        const value = (property) => interpolateGallerySlot(previous, after, behind, ahead, property, t);
        keyframes.splice(sample, 0, {
          ...pose(value("x") - after.x, value("y") - after.y,
            value("width") / after.width, value("height") / after.height),
          opacity: value("opacity"), offset: t
        });
      }
    }
    animations.push(after.element.animate(keyframes, {
      id: wrapsBehind ? "moment-gallery-return" : "moment-gallery-card",
      duration, easing
    }));
  }
  if (hovering) {
    galleryHoverAnimations = animations;
    for (const animation of animations) animation.playbackRate = galleryHoverPlaybackRate;
  }
  return Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
    if (galleryHoverAnimations === animations) galleryHoverAnimations = [];
  });
}

async function rotateMomentGallery(source, destination, direction, transitionRevision, hovering) {
  const step = direction === "next" ? 1 : -1;
  const count = source.targets.length;
  for (let index = source.index; index !== destination.index && revision === transitionRevision;) {
    const startsHere = index === source.index;
    index = (index + step + count) % count;
    const endsHere = index === destination.index;
    const easing = hovering ? "linear"
      : startsHere && endsHere ? "cubic-bezier(.25,.65,.26,1)"
      : startsHere ? "cubic-bezier(.33,0,.67,.67)"
      : endsHere ? "cubic-bezier(.33,.33,.67,1)" : "linear";
    const before = galleryCardLayers();
    const id = source.targets[index];
    const incoming = document.createElement("div");
    incoming.innerHTML = frames[id];
    layout(id, incoming);
    await animateMomentGallery(before, direction, easing, hovering ? 980 : startsHere && endsHere ? 920 : 720, hovering);
  }
}

function animateMomentModal(direction, duration, outgoing, hovering) {
  const side = direction === "next" ? 1 : -1;
  const scene = frame.firstElementChild;

  const timing = {
    duration: Math.max(duration, hovering ? 1.18 : .94) * 1000,
    easing: hovering ? "cubic-bezier(.4,.02,.28,1)" : "cubic-bezier(.42,.05,.24,1)"
  };

  outgoing.classList.add("moment-outgoing");
  outgoing.inert = true;
  outgoing.setAttribute("aria-hidden", "true");
  for (const element of [outgoing, ...outgoing.querySelectorAll("[data-node-id]")]) {
    element.removeAttribute("data-node-id");
  }
  const panel = groupMomentLayers(scene);
  if (!panel) return;
  panel.classList.add("moment-incoming");
  panel.before(outgoing);
  const exit = outgoing.animate([
    { transform: "translateX(0)", opacity: 1 },
    { opacity: .16, offset: .22 },
    { opacity: 0, offset: .46 },
    { transform: `translateX(${-side * 1680}px)`, opacity: 0 }
  ], { ...timing, id: "moment-modal-exit" });
  exit.finished.then(() => outgoing.remove(), () => outgoing.remove());

  panel.animate([
    { opacity: 0, offset: 0 },
    { opacity: .20, offset: .22 },
    { opacity: .78, offset: .57 },
    { opacity: 1, offset: .86 },
    { opacity: 1, offset: 1 }
  ], { id: "moment-modal-reveal", duration: timing.duration, fill: "backwards" });
  const entry = panel.animate([
    { translate: `${side * 1460}px 0` },
    { translate: "0 0" }
  ], { ...timing, id: "moment-modal-slide" });
  function releasePanel() {
    if (panel.parentElement) panel.replaceWith(...panel.childNodes);
  }
  return entry.finished.then(releasePanel, releasePanel);
}

function show(id, transition, historyMode = "push", hovering = false) {
  if (isSpaceFrame(id)) {
    setGalleryHover(0);
    history.pushState(null, "", "#my-space");
    syncLocation();
    return;
  }
  const galleryIndex = id ? MOMENT_INTERMEDIATES.cards.indexOf(id) : -1;
  if (galleryIndex >= 0) id = MOMENT_TRACKS.cards[galleryIndex];
  const entryIndex = MOMENT_INTERMEDIATES.detail.indexOf(id);
  const opensPhotoDetail = momentTrack(current)?.name === "cards" && entryIndex >= 0;
  if (opensPhotoDetail) id = MOMENT_TRACKS.detail[entryIndex];
  if (id === "1865:347") id = "1579:4300";
  const opensCalendarDetail = calendarMoments.some(([, target]) => target === id);
  const closesCalendarDetail = id === "1913:823";
  if (opensCalendarDetail && Object.values(PERIODS).includes(current)) calendarReturnPeriod = current;
  if (closesCalendarDetail) id = calendarReturnPeriod;
  if (!id || !frames[id] || current === id) return;
  if (momentTrack(current)?.name !== momentTrack(id)?.name) setGalleryHover(0);
  clearTimeout(pending);
  const nextRevision = ++revision;
  const incoming = document.createElement("div");
  incoming.innerHTML = frames[id];
  if (historyMode !== "none") history[historyMode + "State"](null, "", `#${id}`);
  const destinationTrack = momentTrack(id);
  const sourceTrack = momentTrack(current);
  const direction = momentOrbitDirection(sourceTrack, destinationTrack);
  const changesPanelView = sourceTrack?.index === destinationTrack?.index
    && ((sourceTrack?.name === "detail" && destinationTrack?.name === "expanded")
      || (sourceTrack?.name === "expanded" && destinationTrack?.name === "detail"));
  const duration = transition?.duration ?? (direction ? DOT_TRANSITION.duration : 0);
  const animate = duration > 0 && !reduceMotion.matches && document.startViewTransition;
  runningTransition?.skipTransition();
  if (id === CALENDAR_SEARCH_START && Object.values(PERIODS).includes(current)) {
    layout(id, incoming);
    return;
  }
  if ((Object.values(PERIODS).includes(current) || current?.startsWith("1882:"))
    && Object.values(PERIODS).includes(id)) {
    layout(id, incoming);
    if (!reduceMotion.matches) animateCalendarChart(id);
    return;
  }
  if (opensCalendarDetail || closesCalendarDetail) {
    layout(id, incoming);
    if (!reduceMotion.matches) animateCalendarDetail(frame.firstElementChild, opensCalendarDetail);
    return;
  }
  if (opensPhotoDetail) {
    layout(id, incoming);
    if (!reduceMotion.matches) animateMomentOpening(frame.firstElementChild);
    return;
  }
  if (changesPanelView) {
    layout(id, incoming);
    if (!reduceMotion.matches) animateMomentPanelChange(frame.firstElementChild, destinationTrack.name === "expanded");
    return;
  }
  if (direction && destinationTrack.name === "cards") {
    if (reduceMotion.matches) {
      layout(id, incoming);
      return;
    }
    const rotation = rotateMomentGallery(sourceTrack, destinationTrack, direction, nextRevision, hovering);
    galleryRotation = rotation;
    return rotation.finally(() => {
      if (galleryRotation === rotation) galleryRotation = null;
    });
  }
  if (direction) {
    const outgoing = frame.firstElementChild;
    outgoing.querySelector(".moment-outgoing")?.remove();
    const inMotion = outgoing.querySelector(".moment-incoming");
    if (inMotion) inMotion.replaceWith(...inMotion.childNodes);
    if (!reduceMotion.matches) {
      for (const layer of visualModalLayers(outgoing)) layer.classList.add("moment-outgoing-visual");
    }
    layout(id, incoming);
    if (!reduceMotion.matches) return animateMomentModal(direction, duration, outgoing, hovering);
    return;
  }
  if (!animate) {
    layout(id, incoming);
    return;
  }
  const old = taggedLayers(frame);
  const update = [];
  for (const [label, element] of incoming.querySelectorAll("[data-name]").entries()) {
    const match = old.get(element.dataset.name);
    if (!match || incoming.querySelectorAll(`[data-name="${CSS.escape(element.dataset.name)}"]`).length !== 1) continue;
    update.push([match, element, `layer-${label}`]);
  }
  document.documentElement.style.setProperty("--transition-duration", `${duration}s`);
  document.documentElement.style.setProperty("--transition-easing", ease(transition.easing));
  if (transition.type === "SMART_ANIMATE") {
    for (const [before,,name] of update) before.style.viewTransitionName = name;
  }
  const operation = document.startViewTransition(() => {
    if (nextRevision !== revision) return;
    layout(id, incoming);
    if (transition.type === "SMART_ANIMATE") {
      for (const [,after,name] of update) after.style.viewTransitionName = name;
    }
  });
  runningTransition = operation;
  operation.finished.catch(() => {}).finally(() => {
    if (runningTransition !== operation) return;
    for (const [,after] of update) after.style.viewTransitionName = "";
    runningTransition = null;
  });
}

function place(element, [left, top, width, height]) {
  Object.assign(element.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
}

function hotspot(bounds, label, callback, href) {
  const button = document.createElement(href ? "a" : "button");
  if (href) button.href = href;
  else button.type = "button";
  button.setAttribute("aria-label", label);
  place(button, bounds);
  if (callback && !href) button.addEventListener("click", () => {
    if (performance.now() >= suppressClickUntil) callback();
  });
  hotspots.append(button);
  return button;
}

function addNavigation(id) {
  const destinations = [[MOMENTS,"오늘의 순간"],[SPACE,"나의 공간"],[PERIODS.W,"기록 캘린더"]];
  if (id === HOME) {
    const cards = [["2096","2099","2108"],["2097","2105","2109"],["2098","2102","2110"]];
    destinations.forEach(([target,label], index) => {
      const button = hotspot([280 + index * 466.5,733,427,207],label,() => show(target));
      const elements = cards[index].map((suffix) => frame.querySelector(`[data-node-id="1600:${suffix}"]`)).filter(Boolean);
      for (const element of elements) element.dataset.card = "";
      for (const event of ["pointerenter","pointerleave","focus","blur"]) {
        button.addEventListener(event, () => {
          for (const element of elements) element.classList.toggle("is-raised", button.matches(":hover, :focus-visible"));
        });
      }
    });
    return;
  }

  const y = 123;
  hotspot([301,y,46,46],"홈",() => show(HOME));
  destinations.forEach(([target,label], i) => {
    hotspot([768 + i * 153,y,149,46],label,() => show(target));
  });
}

function setGalleryHover(direction) {
  if (direction === galleryHoverDirection) return;
  galleryHoverDirection = direction;
  const hoverRevision = ++galleryHoverRevision;
  clearTimeout(galleryHoverTimer);
  if (direction) galleryHoverTimer = setTimeout(() => continueGalleryHover(hoverRevision), 280);
}

async function continueGalleryHover(hoverRevision) {
  while (hoverRevision === galleryHoverRevision) {
    const direction = galleryHoverDirection;
    const selected = momentTrack(current);
    if (!direction || !selected || pointer || reduceMotion.matches) return;
    if (galleryRotation) {
      await galleryRotation;
    } else {
      const count = selected.targets.length;
      const next = selected.targets[(selected.index + direction + count) % count];
      await show(next, null, "replace", true);
      if (selected.name !== "cards") await new Promise((resolve) => setTimeout(resolve, 580));
    }
  }
}

function easeGalleryHoverSpeed() {
  const delta = galleryHoverSpeed - galleryHoverPlaybackRate;
  galleryHoverPlaybackRate = Math.abs(delta) < .01
    ? galleryHoverSpeed : galleryHoverPlaybackRate + delta * .10;
  for (const animation of galleryHoverAnimations) animation.updatePlaybackRate(galleryHoverPlaybackRate);
  galleryHoverSpeedFrame = galleryHoverPlaybackRate === galleryHoverSpeed
    ? 0 : requestAnimationFrame(easeGalleryHoverSpeed);
}

canvas.addEventListener("pointermove", (event) => {
  const box = canvas.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width;
  const y = (event.clientY - box.top) / box.height;
  const track = momentTrack(current);
  const gallery = track?.name === "cards";
  const inMoment = event.pointerType === "mouse" && !event.buttons && !pointer
    && track && !reduceMotion.matches;
  const distance = Math.abs(x - .5);
  const inHoverArea = gallery ? y > .37 && y < .86 && distance > .16
    : y > DETAIL_EDGE.top && y < DETAIL_EDGE.bottom && distance > .5 - DETAIL_EDGE.width;
  const direction = inMoment && inHoverArea ? Math.sign(x - .5) : 0;
  if (direction && gallery) {
    const edgeProgress = Math.min(1, (distance - .16) / .34);
    galleryHoverSpeed = .76 + .36 * edgeProgress;
    if (!galleryHoverDirection) galleryHoverPlaybackRate = galleryHoverSpeed;
    if (!galleryHoverSpeedFrame && galleryHoverPlaybackRate !== galleryHoverSpeed) {
      galleryHoverSpeedFrame = requestAnimationFrame(easeGalleryHoverSpeed);
    }
  }
  setGalleryHover(direction);
});
canvas.addEventListener("pointerleave", () => setGalleryHover(0));
window.addEventListener("blur", () => setGalleryHover(0));

canvas.addEventListener("pointerdown", (event) => {
  setGalleryHover(0);
  if (!event.isPrimary || event.button !== 0) return;
  const rect = canvas.getBoundingClientRect();
  const scale = rect.width / 1920;
  const x = (event.clientX - rect.left) / scale;
  const y = (event.clientY - rect.top) / scale;
  const matching = (graph[current]?.events ?? []).filter(([, , b, reactions]) =>
    b && x >= b[0] && y >= b[1] && x < b[0]+b[2] && y < b[1]+b[3]
    && reactions.some(([trigger]) => trigger.type === "ON_DRAG"));
  const gallery = momentTrack(current)?.name === "cards";
  const cardLayers = gallery && matching.length
    ? [...frame.querySelectorAll('[data-name^="카드 0"] > *')].filter((node) =>
        getComputedStyle(node).position === "absolute" && node.dataset.name !== "카드 조작 영역")
    : [];
  pointer = matching.length ? { id: current, start: event.clientX, startY: event.clientY, scale, cardLayers, reactions: matching.at(-1)[3] } : null;
});

function resetCardDrag(drag) {
  for (const card of drag?.cardLayers ?? []) {
    card.classList.add("moment-card-release");
    card.style.setProperty("--moment-drag", "0px");
    setTimeout(() => card.classList.remove("moment-card-drag", "moment-card-release"), 200);
  }
}

window.addEventListener("pointermove", (event) => {
  const drag = pointer;
  if (!drag?.cardLayers.length || reduceMotion.matches) return;
  const delta = event.clientX - drag.start;
  if (Math.abs(delta) < 5 || Math.abs(event.clientY - drag.startY) > Math.abs(delta)) return;
  const offset = Math.max(-128, Math.min(128, delta / drag.scale * .72));
  for (const card of drag.cardLayers) {
    card.classList.remove("moment-card-release");
    card.classList.add("moment-card-drag");
    card.style.setProperty("--moment-drag", `${offset}px`);
  }
});
window.addEventListener("pointercancel", () => { resetCardDrag(pointer); pointer = null; });
window.addEventListener("pointerup", (event) => {
  const drag = pointer;
  pointer = null;
  if (!drag || current !== drag.id) return;
  const delta = event.clientX - drag.start;
  if (Math.abs(delta) < 24 || Math.abs(event.clientY - drag.startY) > Math.abs(delta)) {
    resetCardDrag(drag);
    return;
  }
  const directions = drag.reactions.filter(([trigger]) => trigger.type === "ON_DRAG");
  const reaction = directions[delta < 0 && directions.length > 1 ? 1 : 0];
  suppressClickUntil = performance.now() + 200;
  perform(reaction[1]);
});
hotspots.addEventListener("click", (event) => {
  if (performance.now() < suppressClickUntil) event.preventDefault();
});
canvas.addEventListener("dragstart", (event) => event.preventDefault());
const mySpace = document.querySelector("#my-space-content");

function syncLocation() {
  const showsMySpace = location.hash === "#my-space"
    || new URLSearchParams(location.search).get("view") === "my-space";
  viewport.hidden = showsMySpace;
  mySpace.inert = !showsMySpace;
  mySpace.setAttribute("aria-hidden", String(!showsMySpace));
  if (showsMySpace) {
    document.title = "나의 공간";
    document.querySelector("#my-space-navigation").shadowRoot
      ?.querySelector('[aria-label="홈"]')?.focus({ preventScroll: true });
    return;
  }
  fitCanvas();
  show(location.hash.slice(1) || HOME, null, "none");
  document.title = graph[current]?.name ?? "UI Design";
}

window.addEventListener("popstate", syncLocation);
syncLocation();
