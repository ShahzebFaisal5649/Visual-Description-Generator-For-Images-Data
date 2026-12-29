import { h } from "./kit.js";
import { landing } from "./landing.js";
import { EXAMPLES } from "./data.js";
import { networkStage } from "./scenes.js";
import { studioStage } from "./studio.js";

const photos = EXAMPLES.map((e) => ({ src: `img/${e.id}.jpg`, title: e.title, caption: e.predicted }));
document.getElementById("shots").append(...EXAMPLES.map((e) => h("a", { class: "shot", href: "app.html#/example/" + e.id, "data-reveal": "" }, h("img", { src: `img/${e.id}.jpg`, alt: e.title, loading: "lazy" }), h("p", null, e.predicted))));

const roll = document.getElementById("roll"), said = document.getElementById("said");
const mark = (i) => {
  [...roll.children].forEach((b, k) => b.setAttribute("aria-pressed", String(k === i)));
  said.textContent = `${photos[i].title}: ${photos[i].caption}`;
};
const studio = studioStage(document.getElementById("hero"), photos, { shift: 0.2, onPick: mark });
roll.append(...photos.map((p, i) => h("button", { type: "button", "aria-pressed": String(!i), "aria-label": "Show " + p.title, onclick: () => (studio.choose(i), mark(i)) }, h("img", { src: p.src, alt: "" }))));
mark(0);

const tour = networkStage(document.getElementById("tour"));
const views = [
  { target: [-9, 0, 0], dist: 10, yaw: -1.2, pitch: 0.15 },
  { target: [-3.5, 0, 0], dist: 17, yaw: -0.6, pitch: 0.35 },
  { target: [4.2, 0, 0], dist: 12, yaw: -0.3, pitch: 0.2 },
  { target: [7.2, 0.5, 0], dist: 19, yaw: -0.15, pitch: 0.15 },
];
landing({ onStep: (i) => tour.flyTo(views[i]) });
