import { h } from "./kit.js";
import { landing } from "./landing.js";
import { EXAMPLES } from "./data.js";
import { networkStage } from "./scenes.js";

document.getElementById("shots").append(...EXAMPLES.map((e) => h("a", { class: "shot", href: "app.html#/example/" + e.id, "data-reveal": "" }, h("img", { src: `img/${e.id}.jpg`, alt: e.title, loading: "lazy" }), h("p", null, e.predicted))));
networkStage(document.getElementById("hero"), { shift: 0.3, dist: 36, spin: 0.012, yaw: -0.4 });
const tour = networkStage(document.getElementById("tour"));
const views = [
  { target: [-9, 0, 0], dist: 10, yaw: -1.2, pitch: 0.15 },
  { target: [-3.5, 0, 0], dist: 17, yaw: -0.6, pitch: 0.35 },
  { target: [4.2, 0, 0], dist: 12, yaw: -0.3, pitch: 0.2 },
  { target: [7.2, 0.5, 0], dist: 19, yaw: -0.15, pitch: 0.15 },
];
landing({ onStep: (i) => tour.flyTo(views[i]) });
