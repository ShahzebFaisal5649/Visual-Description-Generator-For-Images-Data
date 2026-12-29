// The landing scene: a photo studio with a camera on a tripod, two softboxes and the prints whose
// recorded captions are typed onto the slate. Everything is modelled from code.
import { createStage } from "./scene.js";

const GREY = 0xcfcfcb, INK = 0x151515, LIME = 0xb9da2e;

export function studioStage(el, photos, { onPick, ...opts } = {}) {
  let api = null, current = 0;
  const ctl = createStage(el, (THREE, scene, camera, host) => {
    const mat = (color, roughness = 0.5, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const black = mat(INK, 0.42, 0.35), rubber = mat(0x1c1c1c, 0.9), steel = mat(0x8d8f91, 0.3, 0.9), lime = mat(LIME, 0.4, 0.1), paper = mat(0xf4f4f0, 0.8);
    const add = (parent, geometry, material, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    const rounded = (w, h, d, r) => {
      const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
      s.moveTo(x + r, y);
      s.lineTo(x + w - r, y);
      s.quadraticCurveTo(x + w, y, x + w, y + r);
      s.lineTo(x + w, y + h - r);
      s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      s.lineTo(x + r, y + h);
      s.quadraticCurveTo(x, y + h, x, y + h - r);
      s.lineTo(x, y + r);
      s.quadraticCurveTo(x, y, x + r, y);
      const bevel = Math.min(r * 0.5, d * 0.2);
      const g = new THREE.ExtrudeGeometry(s, { depth: d - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 8 });
      g.translate(0, 0, -(d - bevel * 2) / 2);
      return g;
    };
    const rod = (parent, from, to, radius, material) => {
      const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), dir = b.clone().sub(a);
      const m = add(parent, new THREE.CylinderGeometry(radius, radius, dir.length(), 14), material);
      m.position.copy(a).addScaledVector(dir, 0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      return m;
    };
    const canvasTexture = (w, h) => {
      const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return { c, g: c.getContext("2d"), t };
    };

    // seamless paper sweep: floor, a quarter round, then the wall
    const profile = [[14, 0]];
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * (Math.PI / 2);
      profile.push([-4 - Math.sin(a) * 4, 4 - Math.cos(a) * 4]);
    }
    profile.push([-8, 22]);
    const sweep = new THREE.PlaneGeometry(60, 1, 1, profile.length - 1);
    const p = sweep.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const row = Math.floor(i / 2), [z, y] = profile[row];
      p.setXYZ(i, i % 2 ? 30 : -30, y, z);
    }
    sweep.computeVertexNormals();
    add(scene, sweep, new THREE.MeshStandardMaterial({ color: GREY, roughness: 0.96, side: THREE.DoubleSide })).castShadow = false;

    // photos
    const textures = photos.map((ph) => {
      const t = new THREE.TextureLoader().load(ph.src, () => (ph === photos[current] && drawScreen(), host.invalidate()));
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    });
    const print = (size, texture) => {
      const g = new THREE.Group();
      add(g, new THREE.BoxGeometry(size * 1.08, size * 1.2, 0.05), paper);
      add(g, new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.45, envMapIntensity: 0.3 }), 0, size * 0.05, 0.03);
      return g;
    };

    // easel holding the current print
    const easel = new THREE.Group();
    easel.position.set(-1.5, 0, -1.5);
    easel.rotation.y = 0.42;
    scene.add(easel);
    const wood = mat(0x2a2a28, 0.55, 0.1);
    rod(easel, [-1.05, 0, 0.45], [-0.4, 4.3, -0.15], 0.055, wood);
    rod(easel, [1.05, 0, 0.45], [0.4, 4.3, -0.15], 0.055, wood);
    rod(easel, [0, 0, -1.2], [0, 4.0, -0.2], 0.05, wood);
    add(easel, new THREE.BoxGeometry(2.7, 0.12, 0.34), wood, 0, 1.0, 0.33);
    const hero = print(2.5, textures[0]);
    hero.position.set(0, 2.57, 0.2);
    hero.rotation.x = -0.1;
    easel.add(hero);

    // tripod and camera
    const rig = new THREE.Group();
    rig.position.set(1.55, 0, 1.2);
    rig.rotation.y = Math.atan2(1.55 - -1.5, 1.2 - -1.5) * 0.62; // the lens (-z) points at the print
    scene.add(rig);
    for (const [x, z] of [[-0.95, 0.55], [0.95, 0.55], [0, -1.05]]) {
      rod(rig, [x, 0.05, z], [x * 0.45, 1.05, z * 0.45], 0.04, steel);
      rod(rig, [x * 0.45, 1.05, z * 0.45], [0, 1.95, 0], 0.065, black);
      add(rig, new THREE.SphereGeometry(0.075, 16, 10), rubber, x, 0.05, z);
    }
    rod(rig, [0, 1.6, 0], [0, 2.2, 0], 0.05, steel);
    add(rig, new THREE.CylinderGeometry(0.16, 0.19, 0.16, 24), black, 0, 2.2, 0);
    add(rig, new THREE.BoxGeometry(0.7, 0.08, 0.4), black, 0, 2.32, 0);
    const cam = new THREE.Group();
    cam.position.set(0, 2.9, 0);
    rig.add(cam);
    add(cam, rounded(1.75, 1.05, 0.58, 0.13), black);
    add(cam, rounded(0.42, 1.08, 0.82, 0.14), rubber, 0.68, -0.01, -0.06);
    add(cam, rounded(0.62, 0.34, 0.5, 0.08), black, -0.1, 0.65, 0);
    add(cam, new THREE.BoxGeometry(0.34, 0.05, 0.26), steel, -0.1, 0.845, 0);
    add(cam, new THREE.CylinderGeometry(0.17, 0.17, 0.11, 32), steel, -0.66, 0.58, 0);
    add(cam, new THREE.CylinderGeometry(0.15, 0.15, 0.12, 32), black, 0.4, 0.58, -0.04);
    const shutter = add(cam, new THREE.CylinderGeometry(0.085, 0.085, 0.08, 24), lime, 0.7, 0.57, -0.2);
    add(cam, new THREE.BoxGeometry(0.34, 0.16, 0.03), rubber, -0.1, 0.63, 0.265); // eyepiece
    for (let i = 0; i < 4; i++) add(cam, new THREE.CylinderGeometry(0.05, 0.05, 0.04, 16), rubber, 0.66, 0.22 - i * 0.17, 0.33).rotation.x = Math.PI / 2;
    // lens: barrel, knurled rings, lime index ring and coated glass
    const lens = new THREE.Group();
    lens.position.set(-0.16, -0.02, -0.29);
    lens.rotation.x = -Math.PI / 2;
    cam.add(lens);
    const barrel = [[0.46, 0], [0.47, 0.12], [0.42, 0.14], [0.42, 0.5], [0.45, 0.53], [0.45, 0.82], [0.41, 0.85], [0.43, 0.98], [0.36, 1.0], [0.34, 0.9]].map(([x, y]) => new THREE.Vector2(x, y));
    add(lens, new THREE.LatheGeometry(barrel, 56), black);
    for (const [y, r] of [[0.3, 0.425], [0.68, 0.455]])
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        add(lens, new THREE.BoxGeometry(0.022, 0.2, 0.022), rubber, Math.sin(a) * r, y, Math.cos(a) * r).rotation.y = a;
      }
    add(lens, new THREE.TorusGeometry(0.455, 0.016, 10, 56), lime, 0, 0.84, 0).rotation.x = Math.PI / 2;
    const glass = add(lens, new THREE.SphereGeometry(0.5, 40, 14, 0, Math.PI * 2, 0, 0.74), new THREE.MeshPhysicalMaterial({ color: 0x0b1020, roughness: 0.04, metalness: 0.6, clearcoat: 1, envMapIntensity: 2.2 }), 0, 0.53, 0);
    glass.castShadow = false;
    // rear screen shows what the camera sees
    const screen = canvasTexture(640, 440);
    add(cam, new THREE.BoxGeometry(1.02, 0.76, 0.04), rubber, -0.22, -0.04, 0.3);
    add(cam, new THREE.PlaneGeometry(0.96, 0.66), new THREE.MeshBasicMaterial({ map: screen.t, toneMapped: false }), -0.22, -0.04, 0.325).castShadow = false;
    function drawScreen(blank) {
      const { g, c, t } = screen, img = textures[current].image;
      g.fillStyle = "#050505";
      g.fillRect(0, 0, c.width, c.height);
      if (!blank && img) {
        const k = Math.max(c.width / img.width, c.height / img.height);
        g.drawImage(img, (c.width - img.width * k) / 2, (c.height - img.height * k) / 2, img.width * k, img.height * k);
        g.strokeStyle = "#B9DA2E";
        g.lineWidth = 8;
        for (const [x, y, dx, dy] of [[200, 130, 1, 1], [440, 130, -1, 1], [200, 310, 1, -1], [440, 310, -1, -1]]) {
          g.beginPath();
          g.moveTo(x, y + dy * 46);
          g.lineTo(x, y);
          g.lineTo(x + dx * 46, y);
          g.stroke();
        }
        g.fillStyle = "rgba(0,0,0,.65)";
        g.fillRect(0, c.height - 54, c.width, 54);
        g.fillStyle = "#fff";
        g.font = "26px ui-monospace, Consolas, monospace";
        g.fillText(`1/125   f/2.8   ${current + 1} of ${photos.length}`, 22, c.height - 18);
      }
      t.needsUpdate = true;
    }

    // softboxes on stands
    const glow = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.75, roughness: 0.6 });
    const softbox = (x, y, z, aim) => {
      const stand = new THREE.Group();
      scene.add(stand);
      rod(stand, [x, 0.5, z], [x, y - 0.2, z], 0.045, steel);
      for (const a of [0, 2.1, 4.2]) rod(stand, [x + Math.sin(a) * 0.85, 0.03, z + Math.cos(a) * 0.85], [x, 0.75, z], 0.032, black);
      const head = new THREE.Group();
      head.position.set(x, y, z);
      head.lookAt(...aim);
      stand.add(head);
      const hood = add(head, new THREE.CylinderGeometry(1.05, 0.3, 0.75, 4, 1, true), new THREE.MeshStandardMaterial({ color: INK, roughness: 0.75, side: THREE.DoubleSide }), 0, 0, 0.1);
      hood.rotation.set(Math.PI / 2, Math.PI / 4, 0);
      add(head, new THREE.BoxGeometry(1.46, 1.46, 0.03), glow, 0, 0, 0.46).castShadow = false;
      add(head, rounded(0.42, 0.42, 0.45, 0.1), black, 0, 0, -0.45);
    };
    softbox(-5.0, 3.9, -3.2, [-1.5, 2.2, -1.5]);
    softbox(4.1, 3.5, -2.2, [-1.5, 2.2, -1.5]);
    const flash = new THREE.PointLight(0xffffff, 0, 16, 1.6);
    flash.position.set(-1, 4, 1.5);
    scene.add(flash);

    // slate with the caption
    const slate = canvasTexture(1536, 256);
    const board = new THREE.Group();
    board.position.set(0.15, 0.36, 2.35);
    board.rotation.set(-0.45, 0.2, 0);
    scene.add(board);
    add(board, rounded(3.9, 0.74, 0.1, 0.06), black);
    add(board, new THREE.PlaneGeometry(3.74, 0.62), new THREE.MeshBasicMaterial({ map: slate.t, toneMapped: false }), 0, 0, 0.056).castShadow = false;
    let typed = 0, shown = -1;
    const drawSlate = (n) => {
      const { g, c, t } = slate, text = photos[current].caption;
      g.fillStyle = "#101010";
      g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = "#B9DA2E";
      g.font = "600 34px ui-monospace, Consolas, monospace";
      g.fillText("RECORDED CAPTION", 44, 62);
      g.fillStyle = "#f2f2ee";
      g.font = "600 60px ui-monospace, Consolas, monospace";
      const lines = [""];
      for (const word of text.slice(0, n).split(" ")) {
        const next = lines.at(-1) ? lines.at(-1) + " " + word : word;
        if (g.measureText(next).width > c.width - 100) lines.push(word);
        else lines[lines.length - 1] = next;
      }
      lines.slice(0, 2).forEach((l, i) => g.fillText(l + (i === Math.min(lines.length, 2) - 1 && n < text.length ? "_" : ""), 44, 140 + i * 76));
      t.needsUpdate = true;
    };

    // the other prints, fanned on the paper
    const picks = photos.map((ph, i) => {
      const g = print(0.8, textures[i]);
      const col = i % 3, row = Math.floor(i / 3);
      g.position.set(-3.5 + col * 0.98 + row * 0.2, 0.05 + i * 0.004, 0.2 + row * 1.15);
      g.rotation.set(-Math.PI / 2, 0, ((i * 37) % 11 - 5) * 0.035);
      g.userData.index = i;
      scene.add(g);
      return g;
    });

    let since = 0, pulse = 0, touched = false, hovered = -1;
    const choose = (i, byUser) => {
      current = (i + photos.length) % photos.length;
      if (byUser) touched = true;
      typed = 0;
      shown = -1;
      since = 0;
      pulse = 1;
      hero.children[1].material.map = textures[current];
      drawScreen(true);
      onPick?.(current);
      host.invalidate();
    };
    api = { choose };
    drawScreen();
    drawSlate(0);
    const indexOf = (o) => {
      while (o && o.userData.index === undefined) o = o.parent;
      return o ? o.userData.index : -1;
    };
    return {
      pickables: () => picks,
      describe: (hit) => photos[indexOf(hit.object)]?.title,
      click: (hit) => choose(indexOf(hit.object), true),
      hover: (hit) => (hovered = hit ? indexOf(hit.object) : -1),
      tick: (dt, elapsed, still) => {
        const text = photos[current].caption;
        picks.forEach((g, i) => (g.position.y += ((i === hovered ? 0.3 : 0.05 + i * 0.004) - g.position.y) * (still ? 1 : 0.18)));
        if (still) {
          if (shown !== text.length) drawSlate((shown = text.length)), drawScreen();
          flash.intensity = 0;
          return true;
        }
        since += dt;
        typed = Math.min(text.length, typed + dt * 26);
        const n = Math.floor(typed);
        if (n !== shown) drawSlate((shown = n));
        if (pulse > 0) {
          pulse = Math.max(0, pulse - dt * 2.6);
          flash.intensity = pulse * pulse * 70;
          shutter.position.y = 0.57 - (pulse > 0.6 ? 0.04 : 0);
          if (pulse < 0.55) drawScreen();
        }
        if (!touched && since > 6) choose(current + 1);
        return true;
      },
    };
  }, { dist: 13.4, pitch: 0.25, yaw: 0.2, fit: el.clientWidth < 600 ? 1.15 : 1.5, target: [-0.7, 1.9, 0], shadows: true, sun: 1.7, sunAt: [-6, 10, 7], ambient: 1.0, ground: 0x8a8a84, rim: 0xffffff, env: 0.5, exposure: 0.98, minPitch: 0.08, label: "A photo studio. A camera points at a print and a slate shows the caption recorded for it", ...opts });
  ctl.choose = (i) => api?.choose(i, true);
  return ctl;
}
