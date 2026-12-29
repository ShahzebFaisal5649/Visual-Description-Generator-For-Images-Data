// A light table of the library: prints sit in a lane for their review status.
import { createStage } from "./scene.js";
import { STATUS, checkItem } from "./library.js";

export function lightTable(el, items, onOpen) {
  el.classList.add("table-stage");
  const shown = STATUS.flatMap(([id]) => items.filter((x) => x.status === id).slice(0, 9));
  return createStage(el, (THREE, scene, camera, host) => {
    const box = (w, h, d, material, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      m.position.set(x, y, z);
      m.receiveShadow = m.castShadow = true;
      scene.add(m);
      return m;
    };
    const mat = (color, roughness = 0.6, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
    const frame = mat(0x161616, 0.4, { metalness: 0.4 });
    box(13.2, 0.4, 6.6, frame, 0, -0.25, 0);
    box(12.6, 0.1, 6.0, mat(0xf2f2ec, 0.35, { emissive: 0x6d6d68 }), 0, 0, 0);
    for (const x of [-6, 6]) for (const z of [-2.8, 2.8]) box(0.3, 2.4, 0.3, frame, x, -1.6, z);
    const floor = box(40, 0.1, 30, mat(0xbdbdb8, 0.95), 0, -2.85, 0);
    floor.castShadow = false;
    for (const x of [-2.1, 2.1]) box(0.07, 0.02, 5.8, frame, x, 0.06, 0);
    STATUS.forEach(([id, label], i) => {
      const c = Object.assign(document.createElement("canvas"), { width: 512, height: 72 });
      const g = c.getContext("2d");
      g.fillStyle = "#101010";
      g.fillRect(0, 0, 512, 72);
      g.fillStyle = "#B9DA2E";
      g.font = "600 36px ui-monospace, Consolas, monospace";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(`${label.toUpperCase()}  ${items.filter((x) => x.status === id).length}`, 256, 38);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.54), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
      sign.rotation.x = -Math.PI / 2;
      sign.position.set((i - 1) * 4.2, 0.075, -2.6);
      scene.add(sign);
    });
    const paper = mat(0xffffff, 0.8), red = mat(0xb3261e, 0.5), lane = [0, 0, 0];
    const prints = shown.map((item, n) => {
      const col = STATUS.findIndex((s) => s[0] === item.status), k = lane[col]++;
      const g = new THREE.Group();
      const card = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.04, 1.44), paper);
      card.castShadow = card.receiveShadow = true;
      g.add(card);
      const t = new THREE.TextureLoader().load(item.thumb, (tex) => {
        const a = tex.image.width / tex.image.height;
        tex.repeat.set(Math.min(1, 1 / a), Math.min(1, a));
        tex.offset.set((1 - tex.repeat.x) / 2, (1 - tex.repeat.y) / 2);
        host.invalidate();
      });
      t.colorSpace = THREE.SRGBColorSpace;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 1.14), new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }));
      face.rotation.x = -Math.PI / 2;
      face.position.set(0, 0.022, -0.08);
      face.receiveShadow = true;
      g.add(face);
      if (item.gen !== "queued" && checkItem(item).errors) {
        const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 24), red);
        dot.position.set(0.55, 0.05, -0.64);
        g.add(dot);
      }
      const x = (col - 1) * 4.2 + ((k % 3) - 1) * 1.32, z = -1.45 + Math.floor(k / 3) * 1.55;
      g.userData = { item, home: [x, 0.09, z], delay: n * 0.05 };
      g.position.set(x, 0.09, z);
      g.rotation.y = (((n * 53) % 13) - 6) * 0.012;
      scene.add(g);
      return g;
    });
    let hovered = null;
    const find = (o) => {
      while (o && !o.userData.item) o = o.parent;
      return o;
    };
    return {
      pickables: () => prints,
      describe: (hit) => {
        const x = find(hit.object)?.userData.item;
        return x && `${x.name}\n${x.purpose === "decorative" ? "Decorative" : x.text || "No alt text yet"}`;
      },
      click: (hit) => onOpen(find(hit.object).userData.item.id),
      hover: (hit) => (hovered = hit ? find(hit.object) : null),
      tick: (dt, elapsed, still) => {
        let moving = false;
        for (const g of prints) {
          const fall = still ? 0 : Math.max(0, 1 - Math.max(0, elapsed - g.userData.delay) * 1.8);
          const y = g.userData.home[1] + fall * fall * 2.5 + (g === hovered ? 0.35 : 0);
          if (Math.abs(g.position.y - y) > 0.001) moving = true;
          g.position.y += (y - g.position.y) * (still ? 1 : 0.3);
        }
        return moving;
      },
    };
  }, { dist: 11.6, pitch: 1.04, yaw: 0, fit: el.clientWidth < 600 ? 1.55 : 1.9, target: [0, -0.3, 0.1], shadows: true, sun: 1.6, sunAt: [-5, 10, 4], ambient: 0.9, env: 0.35, exposure: 0.95, label: `Light table with ${shown.length} prints in review lanes. The same photos are listed in the library`, fallback: "This device cannot show 3D. Your photos are listed in the library." });
}
