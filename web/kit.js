// Small application kit: DOM helper, router with transitions, command palette, notifications,
// settings, tables, charts and motion. No dependencies.
import { reducedMotion } from "./scene.js";
import { toCsv } from "./exports.js";
export { reducedMotion };

const SVG = "http://www.w3.org/2000/svg";
export function h(tag, attrs, ...kids) {
  const svg = /^(svg|g|path|rect|circle|line|text|title|polyline)$/.test(tag);
  const n = svg ? document.createElementNS(SVG, tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (k === "class") n.setAttribute("class", v);
    else if (k === "value" || k === "checked") n[k] = v;
    else n.setAttribute(k, v === true ? "" : v);
  }
  n.append(...kids.flat(9).filter((c) => c !== null && c !== undefined && c !== false));
  return n;
}

const ICONS = {
  home: "M3 11l9-7 9 7v9h-6v-6H9v6H3z",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  list: "M4 6h16M4 12h16M4 18h16",
  chart: "M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3",
  cube: "M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9",
  search: "M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4",
  bell: "M6 16V10a6 6 0 1112 0v6l2 2H4zM10 21h4",
  gear: "M12 9a3 3 0 100 6 3 3 0 000-6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2",
  star: "M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.2L12 17l-5.6 3.2 1.2-6.2L3 9.6l6.3-.8z",
  menu: "M4 7h16M4 12h16M4 17h16",
  pin: "M12 21s7-6.2 7-11.5A7 7 0 005 9.5C5 14.8 12 21 12 21zM12 7.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5z",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 8h.01",
  edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
  info: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v6M12 7h.01",
  layers: "M12 3l9 5-9 5-9-5zM3 13l9 5 9-5",
  plus: "M12 5v14M5 12h14",
  check: "M4 12l5 5L20 6",
  code: "M8 7l-5 5 5 5M16 7l5 5-5 5",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  user: "M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c1-4.5 5-6 8-6s7 1.5 8 6",
  down: "M12 4v12M6 11l6 6 6-6M5 20h14",
};
export const icon = (name) =>
  h("svg", { viewBox: "0 0 24 24", class: "ic", "aria-hidden": "true" }, h("path", { d: ICONS[name] || ICONS.info }));

export const store = {
  get(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      toast("This browser is not allowing storage, so nothing was saved.");
      return false;
    }
  },
};

export function toast(message) {
  let host = document.querySelector(".toasts");
  if (!host) document.body.append((host = h("div", { class: "toasts", role: "status", "aria-live": "polite" })));
  const t = h("div", { class: "toast" }, message);
  host.append(t);
  setTimeout(() => t.classList.add("out"), 3200);
  setTimeout(() => t.remove(), 3600);
}

export function download(name, content, type = "text/csv") {
  const a = h("a", { href: content instanceof Blob ? URL.createObjectURL(content) : URL.createObjectURL(new Blob([content], { type })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 500);
}
export { toCsv };

// ---------- motion
export function countUp(node, value, format = (v) => Math.round(v).toLocaleString("en-US")) {
  if (reducedMotion()) return void (node.textContent = format(value));
  const start = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - start) / 1100);
    node.textContent = format(value * (1 - Math.pow(1 - k, 4)));
    if (k < 1 && node.isConnected) requestAnimationFrame(step);
    else node.textContent = format(value);
  };
  node.textContent = format(0);
  requestAnimationFrame(step);
}

let observer;
export function reveal(root = document) {
  observer ||= new IntersectionObserver(
    (entries) =>
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add("in");
        observer.unobserve(e.target);
        if (e.target.dataset.count !== undefined) countUp(e.target, +e.target.dataset.count, formats[e.target.dataset.format || "int"]);
      }),
    { threshold: 0.12 }
  );
  root.querySelectorAll("[data-reveal]:not(.in), [data-count]:not(.in)").forEach((n, i) => {
    n.style.setProperty("--delay", (i % 6) * 60 + "ms");
    observer.observe(n);
  });
}
export const formats = {
  int: (v) => Math.round(v).toLocaleString("en-US"),
  pct: (v) => Math.round(v) + "%",
  pct1: (v) => v.toFixed(1) + "%",
  dec2: (v) => v.toFixed(2),
  dec3: (v) => v.toFixed(3),
  signed: (v) => (v > 0 ? "+" : "") + v.toFixed(2),
  money: (v) => "$" + Math.round(v).toLocaleString("en-US"),
};
export const stat = (label, value, format = "int", note) =>
  h("div", { class: "stat", "data-reveal": "" }, h("span", { class: "stat-label" }, label),
    h("strong", { "data-count": value, "data-format": format }, formats[format](value)), note && h("span", { class: "stat-note" }, note));

export const card = (title, ...kids) =>
  h("section", { class: "card", "data-reveal": "" }, title && h("h2", null, title), ...kids);
export const pageHead = (title, sub, ...actions) =>
  h("div", { class: "page-head" }, h("div", null, h("h1", null, title), sub && h("p", null, sub)), h("div", { class: "page-actions" }, actions));
export const empty = (title, text, action) =>
  h("div", { class: "empty" }, h("h3", null, title), h("p", null, text), action);
export function segmented(options, value, onChange, label) {
  const group = h("div", { class: "segmented", role: "group", "aria-label": label });
  for (const [val, text] of options) {
    const b = h("button", { type: "button", "aria-pressed": String(val === value) }, text);
    b.onclick = () => {
      group.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      onChange(val);
    };
    group.append(b);
  }
  return group;
}
export const field = (label, control) => {
  control.id ||= "f" + Math.random().toString(36).slice(2, 8);
  return h("div", { class: "field" }, h("label", { for: control.id }, label), control);
};

// ---------- charts
export function lineChart({ series, labels, height = 280, format = (v) => v.toFixed(2), band, zero }) {
  const W = 760, H = height, L = 52, B = 30, T = 12, R = 24;
  const values = series.flatMap((s) => s.values).concat(band ? [...band.low, ...band.high] : []).filter((v) => v != null);
  let lo = Math.min(...values), hi = Math.max(...values);
  if (zero) (lo = Math.min(lo, 0)), (hi = Math.max(hi, 0));
  const pad = (hi - lo || 1) * 0.08;
  lo -= pad;
  hi += pad;
  const x = (i) => L + (i * (W - L - R)) / Math.max(1, labels.length - 1);
  const y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const svg = h("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart", role: "img", "aria-label": series.map((s) => s.name).join(" and ") });
  for (let i = 0; i <= 4; i++) {
    const v = lo + ((hi - lo) * i) / 4;
    svg.append(h("line", { class: "gridline", x1: L, x2: W - R, y1: y(v), y2: y(v) }), h("text", { x: L - 8, y: y(v) + 4, "text-anchor": "end" }, format(v)));
  }
  const every = Math.ceil(labels.length / 8);
  labels.forEach((l, i) => i % every === 0 && svg.append(h("text", { x: x(i), y: H - 8, "text-anchor": "middle" }, String(l))));
  if (band) {
    const d = band.high.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join("") + band.low.map((v, i) => `L${x(i)},${y(v)}`).reverse().join("") + "Z";
    svg.append(h("path", { d, class: "band", fill: series[0].color }));
  }
  for (const s of series) {
    let pen = false;
    const d = s.values.map((v, i) => (v == null ? ((pen = false), "") : `${pen ? "L" : ((pen = true), "M")}${x(i)},${y(v)}`)).join("");
    svg.append(h("path", { d, class: "draw" + (s.dash ? " dash" : ""), stroke: s.color, pathLength: s.dash ? null : 1 }));
    s.values.forEach((v, i) => v != null && svg.append(h("circle", { cx: x(i), cy: y(v), r: 3.5, fill: s.color, class: "dot" }, h("title", null, `${s.name}, ${labels[i]}: ${format(v)}`))));
  }
  return h("div", { class: "scroll" }, svg);
}

// ---------- application shell: a camera-dial bar across the top
export const mark = () => h("svg", { viewBox: "0 0 32 32", "aria-hidden": "true" },
  h("rect", { width: 32, height: 32, fill: "#B9DA2E" }),
  h("path", { d: "M6 12V6h6M20 6h6v6M26 20v6h-6M12 26H6v-6", stroke: "#101010", "stroke-width": 3, fill: "none" }),
  h("circle", { cx: 16, cy: 16, r: 5, fill: "#101010" }));

export function createApp({ name, home = "index.html", nav, routes, search, notes = [], prefix, onClear, onExport }) {
  const prefs = store.get(prefix + ".prefs", {});
  const applyPrefs = () => {
    document.documentElement.dataset.theme = prefs.theme || "default";
    document.documentElement.dataset.motion = prefs.motion || "on";
    document.documentElement.dataset.density = prefs.density || "comfortable";
  };
  applyPrefs();
  const main = h("main", { id: "main", tabindex: -1 });
  new MutationObserver(() => reveal(main)).observe(main, { childList: true, subtree: true });

  const links = [], link = (n, cls) => {
    const a = h("a", { href: "#/" + n.path, class: cls }, n.icon && icon(n.icon), h("span", null, n.label));
    links.push([a, n]);
    return a;
  };
  const sub = h("nav", { class: "subnav", "aria-label": "Model pages" });
  const tabs = h("nav", { class: "tabs", id: "tabs", "aria-label": "Workspace" }, nav.map((n) => link(n.children ? { ...n, path: n.children[0].path } : n)));
  const toggle = (open) => {
    document.body.classList.toggle("nav-open", open);
    burger.setAttribute("aria-expanded", String(open));
  };
  const burger = h("button", { class: "burger iconbtn", type: "button", "aria-label": "Menu", "aria-expanded": "false", "aria-controls": "tabs", onclick: () => toggle(!document.body.classList.contains("nav-open")) }, icon("menu"));

  const input = h("input", { type: "text", placeholder: "Search pages and photos", "aria-label": "Search", autocomplete: "off" });
  const list = h("div", { class: "results", role: "listbox" });
  const palette = h("dialog", { class: "palette", "aria-label": "Search" }, input, list);
  let active = 0, items = [], extra = [];
  const pages = nav.flatMap((n) => n.children || [n]);
  const commands = () => [...pages.map((n) => ({ label: n.label, hint: "Page", run: () => (location.hash = "#/" + n.path) })), ...extra];
  const paint = () => {
    const q = input.value.trim().toLowerCase();
    items = commands().filter((c) => !q || c.label.toLowerCase().includes(q)).slice(0, 12);
    active = Math.min(active, Math.max(0, items.length - 1));
    list.replaceChildren(...(items.length ? items.map((c, i) =>
      h("button", { type: "button", role: "option", "aria-selected": String(i === active), onclick: () => run(c) }, h("span", null, c.label), h("small", null, c.hint))) :
      [h("p", { class: "muted" }, "No matches.")]));
  };
  const run = (c) => (palette.close(), c.run());
  const openPalette = async () => {
    input.value = "";
    active = 0;
    extra = (await search?.()) || [];
    paint();
    if (!palette.open) palette.showModal();
  };
  input.oninput = () => ((active = 0), paint());
  input.onkeydown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      active = (active + (e.key === "ArrowDown" ? 1 : -1) + items.length) % (items.length || 1);
      paint();
    } else if (e.key === "Enter" && items[active]) run(items[active]);
  };
  palette.onclick = (e) => e.target === palette && palette.close();
  addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      palette.open ? palette.close() : openPalette();
    }
  });

  const seen = () => store.get(prefix + ".seen", 0);
  const badge = h("span", { class: "badge" });
  const drawer = h("dialog", { class: "drawer", "aria-label": "Notes" },
    h("div", { class: "drawer-head" }, h("h2", null, "Notes"), h("button", { type: "button", onclick: () => drawer.close() }, "Close")),
    notes.map((n) => h("article", null, h("h3", null, n.title), h("p", null, n.text), n.path && h("a", { href: "#/" + n.path, onclick: () => drawer.close() }, "Open"))));
  drawer.onclick = (e) => e.target === drawer && drawer.close();
  const paintBadge = () => {
    const unread = Math.max(0, notes.length - seen());
    badge.textContent = unread;
    badge.hidden = !unread;
  };
  paintBadge();

  const status = h("a", { class: "queue-chip", href: "#/write", hidden: true, role: "status" });
  const top = h("header", { class: "top" },
    h("div", { class: "bar1" }, burger, h("a", { class: "brand", href: home }, mark(), h("span", null, name)), tabs,
      h("div", { class: "tools" }, status,
        h("button", { type: "button", class: "iconbtn", "aria-label": "Search (Ctrl K)", title: "Search (Ctrl K)", onclick: openPalette }, icon("search")),
        h("button", { type: "button", class: "iconbtn", "aria-label": "Notes", onclick: () => (drawer.showModal(), store.set(prefix + ".seen", notes.length), paintBadge()) }, icon("bell"), badge),
        h("a", { class: "iconbtn", href: "#/settings", "aria-label": "Settings" }, icon("gear")))),
    sub);
  document.body.append(h("a", { class: "skip", href: "#main", onclick: (e) => (e.preventDefault(), main.focus()) }, "Skip to content"), top, main, palette, drawer);

  function settingsView(root) {
    const set = (k, v) => ((prefs[k] = v), store.set(prefix + ".prefs", prefs), applyPrefs());
    root.append(pageHead("Settings", "Preferences are saved on this device."),
      card("Appearance",
        h("div", { class: "setting" }, h("div", null, h("h3", null, "Theme"), h("p", null, "Grey studio or darkroom.")), segmented([["default", "Studio"], ["alt", "Darkroom"]], prefs.theme || "default", (v) => set("theme", v), "Theme")),
        h("div", { class: "setting" }, h("div", null, h("h3", null, "Motion"), h("p", null, "Transitions, counters and camera movement.")), segmented([["on", "On"], ["off", "Reduced"]], prefs.motion || "on", (v) => set("motion", v), "Motion")),
        h("div", { class: "setting" }, h("div", null, h("h3", null, "Density"), h("p", null, "Spacing of tables and lists.")), segmented([["comfortable", "Comfortable"], ["compact", "Compact"]], prefs.density || "comfortable", (v) => set("density", v), "Density"))),
      card("Your data",
        h("div", { class: "setting" }, h("div", null, h("h3", null, "Back up or move"), h("p", null, "Download the whole workspace, with photos, from the Export page.")),
          h("a", { class: "btn", href: "#/export" }, "Open export")),
        h("div", { class: "setting" }, h("div", null, h("h3", null, "Clear"), h("p", null, "Removes every photo, caption, rule and preference saved in this browser.")),
          h("button", { type: "button", class: "danger", onclick: async () => {
            if (!confirm("Remove everything saved on this device for this site?")) return;
            await onClear?.();
            Object.keys(localStorage).filter((k) => k.startsWith(prefix + ".")).forEach((k) => localStorage.removeItem(k));
            location.reload();
          } }, "Clear saved data"))));
  }

  let cleanup = null, first = true, turn = 0;
  async function render() {
    const [path = "", ...params] = location.hash.replace(/^#\/?/, "").split("/").map((p) => { try { return decodeURIComponent(p); } catch { return p; } });
    const current = path || pages[0].path;
    const view = current === "settings" ? settingsView : routes[current];
    toggle(false);
    const group = nav.find((n) => n.children?.some((c) => c.path === current || (current === "example" && c.path === "gallery")));
    sub.hidden = !group;
    sub.replaceChildren(...(group ? group.children.map((c) => h("a", { href: "#/" + c.path, "aria-current": c.path === current || (current === "example" && c.path === "gallery") ? "page" : null }, c.label)) : []));
    const parent = current === "photo" ? "library" : current;
    links.forEach(([a, n]) => (n === undefined ? 0 : a.toggleAttribute("aria-current", n.path === parent || (!!group && n.label === group.label))));
    const draw = async () => {
      const mine = ++turn;
      cleanup?.();
      cleanup = null;
      const root = h("div", { class: "page" });
      main.replaceChildren(root);
      try {
        if (!view) root.append(empty("Page not found", "That address does not match any page.", h("a", { class: "btn primary", href: "#/" }, "Go to overview")));
        else {
          const done = await view(root, params);
          if (mine !== turn) return done?.();
          cleanup = done;
        }
      } catch (e) {
        console.error(e);
        root.replaceChildren(empty("This page could not be shown", "Reload the page. If it keeps happening, this browser may be blocking storage.", h("button", { onclick: () => location.reload() }, "Reload")));
      }
      reveal(root);
      scrollTo({ top: 0, behavior: "instant" });
      document.title = `${root.querySelector("h1")?.textContent || "Workspace"} · ${name}`;
    };
    if (document.startViewTransition && !first && !reducedMotion()) document.startViewTransition(draw).ready.catch(() => {});
    else await draw();
    if (!first) main.focus({ preventScroll: true });
    first = false;
  }
  addEventListener("hashchange", render);
  render();
  return { rerender: render, status };
}
