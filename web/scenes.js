import { createStage } from "./scene.js";
import { LAYERS, shapeOf } from "./data.js";

const HUES = { input: 0xf2f2ee, conv: 0xb9da2e, pool: 0x63751c, dense: 0xd9d9d4, dropped: 0x5a5a56 };

// VGG16 drawn to scale of its real output shapes, with the caption written word by word behind it.
export function networkStage(el, { photo = "img/dogs.jpg", caption = "black and white dog is playing in the grass", onPick, ...opts } = {}) {
  let api = {}, want = { photo, caption, focus: -1 };
  const ctl = createStage(el, (THREE, scene, camera, host) => {
    const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 80), new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.6, metalness: 0.2 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.6;
    floor.receiveShadow = true;
    scene.add(floor);
    const slabs = [], group = new THREE.Group();
    scene.add(group);
    let x = -8.6;
    LAYERS.forEach((l, i) => {
      const side = l.kind === "dense" || l.kind === "dropped" ? 0.3 : 0.55 + Math.sqrt(l.size) * 0.24;
      const tall = l.kind === "dense" ? 3.6 : l.kind === "dropped" ? 1.6 : side;
      const thick = l.kind === "input" ? 0.04 : l.kind === "pool" ? 0.08 : 0.08 + Math.log2(l.ch) * 0.028;
      x += thick / 2 + (l.kind === "dense" || l.kind === "dropped" ? 0.35 : 0.1);
      const mat = new THREE.MeshPhysicalMaterial({ color: HUES[l.kind], roughness: 0.3, clearcoat: 0.7, transparent: true, opacity: l.kind === "dropped" ? 0.25 : 0.94 });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(thick, tall, side), mat);
      mesh.position.set(x, 0, 0);
      mesh.castShadow = l.kind !== "dropped";
      mesh.userData.index = i;
      group.add(mesh);
      slabs.push(mesh);
      x += thick / 2 + (l.kind === "pool" ? 0.28 : 0);
    });
    const picture = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 4.1), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    picture.position.set(-10.2, 0, 0);
    picture.rotation.y = Math.PI / 2 - 0.55;
    group.add(picture);
    const loader = new THREE.TextureLoader();
    const show = (src) => loader.load(src, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      picture.material.map?.dispose();
      picture.material.map = t;
      picture.material.needsUpdate = true;
      host.invalidate();
    });
    const words = new THREE.Group();
    group.add(words);
    const tile = (text, i) => {
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 80;
      const g = c.getContext("2d");
      g.fillStyle = "#B9DA2E";
      g.fillRect(0, 0, 256, 80);
      g.fillStyle = "#101010";
      g.font = "600 36px ui-monospace, Consolas, monospace";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(text, 128, 42);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t }));
      s.position.set(x + 1.2 + (i % 2) * 2.2, 2.8 - i * 0.62, 0);
      s.userData.size = 2.1;
      s.scale.set(0.001, 0.001, 1);
      return s;
    };
    let clock = 0;
    const write = (text) => {
      words.children.forEach((s) => (s.material.map.dispose(), s.material.dispose()));
      words.clear();
      text.split(/\s+/).filter(Boolean).slice(0, 11).forEach((w, i) => words.add(tile(w, i)));
      clock = 0;
    };
    const spark = new THREE.Mesh(new THREE.TorusGeometry(1, 0.025, 8, 4), new THREE.MeshBasicMaterial({ color: 0xb9da2e }));
    spark.rotation.set(Math.PI / 4, Math.PI / 2, 0, "YXZ");
    group.add(spark);
    let focus = want.focus;
    const paint = () => slabs.forEach((m, i) => (m.material.emissive.setHex(i === focus ? 0x46560a : 0x000000), m.scale.setScalar(i === focus ? 1.12 : 1)));
    api = {
      photo: (src) => show(src),
      write,
      focus: (i) => ((focus = i), paint(), host.invalidate()),
      at: (i) => slabs[i].position.x,
    };
    show(want.photo);
    write(want.caption);
    paint();
    return {
      pickables: () => slabs,
      describe: (hit) => {
        const l = LAYERS[hit.object.userData.index];
        return `${l.name}\n${shapeOf(l)}\n${l.params ? l.params.toLocaleString("en-US") + " parameters" : "no parameters"}${l.kind === "dropped" ? "\nnot used for features" : ""}`;
      },
      click: (hit) => (api.focus(hit.object.userData.index), onPick?.(hit.object.userData.index)),
      tick: (dt, elapsed, still) => {
        if (still) {
          words.children.forEach((s) => s.scale.set(s.userData.size, s.userData.size * 0.31, 1));
          spark.visible = false;
          return false;
        }
        clock += dt;
        const t = (clock % 7) / 7;
        const px = -10 + Math.min(1, t * 1.8) * (x + 10);
        spark.visible = t * 1.8 < 1;
        spark.position.x = px;
        let near = slabs[0];
        for (const m of slabs) if (Math.abs(m.position.x - px) < Math.abs(near.position.x - px)) near = m;
        const r = (near.geometry.parameters.depth / Math.SQRT2) * 1.25;
        spark.scale.setScalar(Math.max(0.3, r));
        words.children.forEach((s, i) => {
          const k = Math.max(0, Math.min(1, (clock - 3.6 - i * 0.28) * 4));
          s.scale.set(Math.max(0.001, s.userData.size * k), Math.max(0.001, s.userData.size * 0.31 * k), 1);
        });
        return true;
      },
    };
  }, { dist: 23, pitch: 0.3, yaw: -0.55, fit: el.clientWidth < 600 ? 1.15 : 1.7, target: [0, 0, 0], shadows: true, rim: 0xffffff, env: 0.35, label: "VGG16 layers feeding a word generator", ...opts });
  ctl.photo = (src) => ((want.photo = src), api.photo?.(src));
  ctl.write = (text) => ((want.caption = text), api.write?.(text));
  ctl.focus = (i) => ((want.focus = i), api.focus?.(i), i >= 0 && api.at && ctl.flyTo({ target: [api.at(i), 0, 0], dist: 12 }));
  ctl.whole = () => ((want.focus = -1), api.focus?.(-1), ctl.flyTo({ target: [0, 0, 0], dist: 23, yaw: -0.55, pitch: 0.3 }));
  return ctl;
}
