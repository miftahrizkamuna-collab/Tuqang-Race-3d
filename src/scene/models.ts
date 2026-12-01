import * as THREE from 'three';
import type { ProjectType } from '../game/types';
import { PAD_CENTER } from '../game/rules';
import type { MaterialTextureSet } from './textures';
import { createSignSprite } from './textures';

export interface WorkerOptions {
  skin: number;
  shirt: number;
  vest?: number;
  pants: number;
  hair: number;
  hat?: number;
  peci?: boolean;
  mustache?: boolean;
  glasses?: boolean;
}

export interface WorkerRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  head: THREE.Group;
  carryGroup: THREE.Group;
  setCarriedRods: (inv: number[]) => void;
  animateWalk: (phase: number, amplitude: number) => void;
}

const stdMat = (color: number, roughness = 0.78, metalness = 0.05) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

function enableShadows(obj: THREE.Object3D, cast = true, receive = true) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

export function buildWorker(
  opts: WorkerOptions,
  tex: MaterialTextureSet
): WorkerRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  // Soft radial contact shadow flush on ground
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.62, 24),
    new THREE.MeshBasicMaterial({
      map: tex.contactShadow,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.025;
  group.add(shadowDisc);

  const skinMat = stdMat(opts.skin, 0.56, 0.02);
  const shirtMat = stdMat(opts.shirt, 0.84, 0.02);
  const pantsMat = stdMat(opts.pants, 0.86, 0.04);
  const bootMat = stdMat(0x1f242b, 0.42, 0.15);
  const hairMat = stdMat(opts.hair, 0.78, 0.04);

  const makeLeg = (x: number) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.88, 0);
    bodyGroup.add(leg);

    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.115, 0.76, 14),
      pantsMat
    );
    thigh.position.y = -0.38;
    leg.add(thigh);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.36), bootMat);
    boot.position.set(0, -0.81, 0.06);
    leg.add(boot);

    const toeCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 8),
      stdMat(0x334155, 0.3, 0.35)
    );
    toeCap.scale.set(1, 0.65, 1.15);
    toeCap.position.set(0, -0.82, 0.2);
    leg.add(toeCap);

    return leg;
  };

  const makeArm = (x: number) => {
    const arm = new THREE.Group();
    arm.position.set(x, 1.48, 0);
    bodyGroup.add(arm);

    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), shirtMat);
    arm.add(shoulder);

    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.072, 0.56, 14),
      shirtMat
    );
    sleeve.position.y = -0.28;
    arm.add(sleeve);

    const glove = new THREE.Mesh(
      new THREE.SphereGeometry(0.082, 12, 10),
      stdMat(0xd97706, 0.72, 0.05)
    );
    glove.position.y = -0.59;
    arm.add(glove);

    return arm;
  };

  const leftLeg = makeLeg(-0.15);
  const rightLeg = makeLeg(0.15);
  const leftArm = makeArm(-0.37);
  const rightArm = makeArm(0.37);

  // Torso + safety vest + belt
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.29, 0.26, 0.72, 18),
    shirtMat
  );
  torso.position.y = 1.22;
  bodyGroup.add(torso);

  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.275, 0.275, 0.08, 16),
    stdMat(0x27272a, 0.5, 0.2)
  );
  belt.position.y = 0.91;
  bodyGroup.add(belt);

  if (opts.vest) {
    const vestMat = stdMat(opts.vest, 0.72, 0.06);
    const vest = new THREE.Mesh(
      new THREE.CylinderGeometry(0.305, 0.28, 0.52, 16),
      vestMat
    );
    vest.position.y = 1.27;
    bodyGroup.add(vest);

    // High-vis reflective strips
    const stripMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0x854d0e,
      emissiveIntensity: 0.25,
      roughness: 0.22,
      metalness: 0.45,
    });
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.312, 0.305, 0.075, 16),
      stripMat
    );
    band.position.y = 1.15;
    bodyGroup.add(band);
  }

  // Head assembly
  const head = new THREE.Group();
  head.position.set(0, 1.66, 0);
  bodyGroup.add(head);

  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.1, 0.16, 10),
    skinMat
  );
  neck.position.y = -0.04;
  head.add(neck);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.235, 24, 18), skinMat);
  cranium.position.y = 0.14;
  cranium.scale.set(1, 1.12, 1.02);
  head.add(cranium);

  // Face details
  const eyeWhiteMat = stdMat(0xffffff, 0.25, 0.05);
  const pupilMat = stdMat(0x0f172a, 0.18, 0.1);
  [-1, 1].forEach((side) => {
    const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), eyeWhiteMat);
    eyeW.position.set(side * 0.088, 0.16, 0.2);
    head.add(eyeW);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), pupilMat);
    pupil.position.set(side * 0.088, 0.16, 0.236);
    head.add(pupil);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.022, 0.02), hairMat);
    brow.position.set(side * 0.09, 0.22, 0.22);
    brow.rotation.z = -side * 0.1;
    head.add(brow);

    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), skinMat);
    ear.position.set(side * 0.235, 0.14, 0);
    head.add(ear);
  });

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.085, 8), skinMat);
  nose.position.set(0, 0.12, 0.25);
  nose.rotation.x = Math.PI / 2;
  head.add(nose);

  const mouth = new THREE.Mesh(
    new THREE.BoxGeometry(0.095, 0.02, 0.02),
    stdMat(0x7f1d1d, 0.6, 0)
  );
  mouth.position.set(0, 0.055, 0.22);
  head.add(mouth);

  if (opts.mustache) {
    const stache = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.03), hairMat);
    stache.position.set(0, 0.085, 0.232);
    head.add(stache);
  }

  if (opts.glasses) {
    const rimMat = stdMat(0x18181b, 0.22, 0.8);
    [-1, 1].forEach((side) => {
      const frame = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.008, 8, 16), rimMat);
      frame.position.set(side * 0.088, 0.16, 0.225);
      head.add(frame);
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.009, 0.01), rimMat);
    bridge.position.set(0, 0.165, 0.225);
    head.add(bridge);
  }

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.242, 16, 10, 0, Math.PI * 2, 0, 1.25),
    hairMat
  );
  hairCap.position.set(0, 0.15, -0.015);
  head.add(hairCap);

  if (opts.peci) {
    const peciMat = stdMat(0x141418, 0.92, 0.02);
    const peci = new THREE.Mesh(
      new THREE.CylinderGeometry(0.215, 0.235, 0.16, 18),
      peciMat
    );
    peci.position.set(0, 0.37, -0.01);
    head.add(peci);
  } else {
    const helmetMat = new THREE.MeshStandardMaterial({
      color: opts.hat ?? 0xf59e0b,
      roughness: 0.24,
      metalness: 0.12,
    });
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.285, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
      helmetMat
    );
    dome.position.set(0, 0.24, 0);
    head.add(dome);

    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 0.42), helmetMat);
    ridge.position.set(0, 0.51, 0);
    head.add(ridge);

    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.025, 20),
      helmetMat
    );
    brim.position.set(0, 0.25, 0.045);
    head.add(brim);
  }

  // Backpack / Canvas Sack on back holding steel rods
  const sack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.21, 0.44, 12),
    stdMat(0x7c5c3e, 0.9, 0.02)
  );
  sack.position.set(0, 1.12, -0.34);
  sack.rotation.x = 0.14;
  bodyGroup.add(sack);

  const carryGroup = new THREE.Group();
  carryGroup.position.set(0, 1.24, -0.38);
  carryGroup.rotation.z = 0.22;
  bodyGroup.add(carryGroup);

  const rodGeo = new THREE.BoxGeometry(0.055, 1, 0.055);
  const rodMat = new THREE.MeshStandardMaterial({
    map: tex.steelColor,
    color: 0xffffff,
    roughness: 0.28,
    metalness: 0.78,
  });

  let lastSig = '';
  const setCarriedRods = (inv: number[]) => {
    const sig = inv.slice(0, 8).join(',');
    if (sig === lastSig) return;
    lastSig = sig;
    while (carryGroup.children.length) {
      carryGroup.remove(carryGroup.children[0]);
    }
    inv.slice(0, 8).forEach((v, i) => {
      const m = new THREE.Mesh(rodGeo, rodMat);
      const lenScale = Math.min(v * 0.11, 1.85);
      m.scale.y = lenScale;
      m.position.set(-0.22 + i * 0.065, lenScale * 0.25, 0);
      m.rotation.z = 0.07 * (i - 3.5) / 3.5;
      m.castShadow = true;
      carryGroup.add(m);
    });
  };

  const animateWalk = (phase: number, amplitude: number) => {
    leftLeg.rotation.x = Math.sin(phase) * amplitude;
    rightLeg.rotation.x = -Math.sin(phase) * amplitude;
    leftArm.rotation.x = -Math.sin(phase) * amplitude * 0.85;
    rightArm.rotation.x = Math.sin(phase) * amplitude * 0.85;
    bodyGroup.position.y = Math.abs(Math.sin(phase)) * 0.075 * amplitude;
    head.rotation.y = Math.sin(phase * 0.5) * 0.04 * amplitude;
  };

  enableShadows(bodyGroup, true, true);
  return {
    group,
    bodyGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    head,
    carryGroup,
    setCarriedRods,
    animateWalk,
  };
}

export function buildAuctionHall(tex: MaterialTextureSet): THREE.Group {
  const g = new THREE.Group();
  g.position.set(-17, 0, -5);

  const brickMat = new THREE.MeshStandardMaterial({
    map: tex.brickColor,
    bumpMap: tex.brickBump,
    bumpScale: 0.06,
    color: 0xffffff,
    roughness: 0.85,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: tex.woodColor,
    bumpMap: tex.woodBump,
    bumpScale: 0.04,
    color: 0xffffff,
    roughness: 0.72,
  });
  const tileMat = new THREE.MeshStandardMaterial({
    map: tex.roofTileColor,
    bumpMap: tex.roofTileBump,
    bumpScale: 0.08,
    color: 0xffffff,
    roughness: 0.65,
  });
  const creamTrim = stdMat(0xf1e8d9, 0.7, 0.05);
  const darkWood = stdMat(0x4a2f1d, 0.75, 0.05);

  // Raised concrete foundation plinth
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(9.4, 0.35, 7.6),
    stdMat(0x78828d, 0.9, 0.04)
  );
  plinth.position.y = 0.175;
  g.add(plinth);

  // Main brick body
  const wall = new THREE.Mesh(new THREE.BoxGeometry(8.4, 4.4, 6.2), brickMat);
  wall.position.y = 2.55;
  g.add(wall);

  // Corner pilasters
  [
    [-4.15, -3.05],
    [4.15, -3.05],
    [-4.15, 3.05],
    [4.15, 3.05],
  ].forEach(([px, pz]) => {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.5, 0.45), creamTrim);
    pil.position.set(px, 2.55, pz);
    g.add(pil);
  });

  // Pitched terracotta roof (2 sloped planes + ridge cap)
  const roofL = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.28, 4.4), tileMat);
  roofL.position.set(0, 5.4, -1.7);
  roofL.rotation.x = -0.34;
  g.add(roofL);

  const roofR = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.28, 4.4), tileMat);
  roofR.position.set(0, 5.4, 1.7);
  roofR.rotation.x = 0.34;
  g.add(roofR);

  const ridge = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.3, 0.48), stdMat(0x7c2d12, 0.6, 0.1));
  ridge.position.set(0, 6.18, 0);
  g.add(ridge);

  // Betawi carved fascia trim (lisplang) along front eaves
  for (let i = -9; i <= 9; i++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.08), creamTrim);
    tooth.position.set(i * 0.48, 4.56, 3.85);
    g.add(tooth);
  }

  // Porch canopy + turned timber columns
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.18, 2.4), tileMat);
  canopy.position.set(0, 3.45, 4.15);
  canopy.rotation.x = 0.14;
  g.add(canopy);

  [-2.4, 2.4].forEach((cx) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.1, 12), woodMat);
    col.position.set(cx, 1.9, 5.05);
    g.add(col);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.25, 0.42), creamTrim);
    base.position.set(cx, 0.46, 5.05);
    g.add(base);
  });

  // Double timber doors + illuminated windows
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.5, 0.16), darkWood);
  door.position.set(0, 1.6, 3.12);
  g.add(door);

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.45,
    roughness: 0.15,
    metalness: 0.1,
  });

  [-2.65, 2.65].forEach((wx) => {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.45, 0.18), creamTrim);
    frame.position.set(wx, 2.55, 3.12);
    g.add(frame);

    const pane = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.18, 0.2), glassMat);
    pane.position.set(wx, 2.55, 3.13);
    g.add(pane);
  });

  // Auction counter / crates outside
  const podium = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.05, 0.8), woodMat);
  podium.position.set(-2.2, 0.525, 4.1);
  g.add(podium);

  for (let i = 0; i < 4; i++) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), woodMat);
    crate.position.set(-5.2 + (i % 2) * 1.05, 0.475 + Math.floor(i / 2) * 0.95, -2.5 + i * 0.25);
    crate.rotation.y = (i - 1.5) * 0.12;
    g.add(crate);
  }

  const sign = createSignSprite('RUMAH LELANG', 'KONTRAK PROYEK & FREELANCE');
  sign.scale.set(5.2, 1.3, 1);
  sign.position.set(0, 6.25, 3.3);
  g.add(sign);

  enableShadows(g, true, true);
  return g;
}

export function buildWeldingWorkshop(tex: MaterialTextureSet): THREE.Group {
  const g = new THREE.Group();
  g.position.set(17, 0, -5);

  const zincMat = new THREE.MeshStandardMaterial({
    map: tex.zincColor,
    bumpMap: tex.zincBump,
    bumpScale: 0.06,
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.72,
  });
  const wallMat = stdMat(0x52606d, 0.85, 0.18);
  const steelMat = new THREE.MeshStandardMaterial({
    map: tex.steelColor,
    color: 0xffffff,
    roughness: 0.3,
    metalness: 0.82,
  });
  const amberTrim = stdMat(0xd97706, 0.5, 0.2);

  // Concrete pad
  const pad = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.28, 7.8), stdMat(0x64748b, 0.92, 0.05));
  pad.position.y = 0.14;
  g.add(pad);

  // Industrial workshop hall
  const body = new THREE.Mesh(new THREE.BoxGeometry(8.2, 4.2, 5.8), wallMat);
  body.position.y = 2.38;
  g.add(body);

  // Sloped corrugated zinc roof
  const roof = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.2, 7.2), zincMat);
  roof.position.set(0, 4.85, 0.2);
  roof.rotation.x = 0.14;
  g.add(roof);

  // Orange awning overhang
  const awning = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.14, 2.5), amberTrim);
  awning.position.set(0, 3.3, 4.1);
  awning.rotation.x = 0.2;
  g.add(awning);

  // Steel I-beam columns
  [-2.8, 2.8].forEach((cx) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.1, 0.24), steelMat);
    beam.position.set(cx, 1.75, 4.95);
    g.add(beam);
  });

  // Welding workbench + glowing welding arc block + gas tanks
  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.88, 1.0), stdMat(0x334155, 0.65, 0.45));
  bench.position.set(-3.4, 0.56, 3.8);
  g.add(bench);

  const arcGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  arcGlow.position.set(-3.4, 1.06, 3.8);
  g.add(arcGlow);

  // Oxygen & Acetylene cylinders
  [
    { x: -4.6, color: 0x0284c7, h: 1.55 },
    { x: -5.1, color: 0xb91c1c, h: 1.35 },
  ].forEach((tank) => {
    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, tank.h, 14),
      stdMat(tank.color, 0.4, 0.35)
    );
    cyl.position.set(tank.x, 0.28 + tank.h / 2, 3.5);
    g.add(cyl);
    const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.16, 8), stdMat(0xfbbf24, 0.25, 0.85));
    valve.position.set(tank.x, 0.28 + tank.h + 0.08, 3.5);
    g.add(valve);
  });

  // Oil drums cluster
  [0x1d4ed8, 0xb91c1c, 0x047857].forEach((c, idx) => {
    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.96, 16),
      stdMat(c, 0.52, 0.32)
    );
    drum.position.set(4.9 + (idx % 2) * 0.95, 0.48, -2.5 + idx * 0.9);
    g.add(drum);
  });

  // Glowing workshop windows
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.4,
    roughness: 0.2,
  });
  [-2.3, 2.3].forEach((wx) => {
    const w = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 0.16), winMat);
    w.position.set(wx, 2.45, 2.92);
    g.add(w);
  });

  const sign = createSignSprite('BENGKEL LAS', 'POTONG 5 EP · LAS 30 EP');
  sign.scale.set(5.2, 1.3, 1);
  sign.position.set(0, 5.75, 2.9);
  g.add(sign);

  enableShadows(g, true, true);
  return g;
}

export function buildScrapMarket(tex: MaterialTextureSet): THREE.Group {
  const g = new THREE.Group();
  g.position.set(16, 0, 14);

  const zincMat = new THREE.MeshStandardMaterial({
    map: tex.zincColor,
    bumpMap: tex.zincBump,
    bumpScale: 0.06,
    color: 0xffffff,
    roughness: 0.45,
    metalness: 0.65,
  });
  const greenPaint = stdMat(0x365314, 0.82, 0.05);
  const oliveWall = stdMat(0x657c4b, 0.85, 0.04);
  const woodMat = new THREE.MeshStandardMaterial({
    map: tex.woodColor,
    bumpMap: tex.woodBump,
    bumpScale: 0.04,
    color: 0xffffff,
    roughness: 0.78,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    map: tex.steelColor,
    color: 0xffffff,
    roughness: 0.3,
    metalness: 0.8,
  });

  const pad = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.24, 7.6), stdMat(0x78716c, 0.9, 0.04));
  pad.position.y = 0.12;
  g.add(pad);

  const kiosk = new THREE.Mesh(new THREE.BoxGeometry(7.8, 3.9, 5.4), oliveWall);
  kiosk.position.y = 2.15;
  g.add(kiosk);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.2, 7.2), zincMat);
  roof.position.set(0, 4.45, 0.3);
  roof.rotation.x = 0.15;
  g.add(roof);

  // Market front counter + scale
  const counter = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.95, 1.0), woodMat);
  counter.position.set(0, 0.68, 3.6);
  g.add(counter);

  // Stacked scrap steel rack beside the kiosk
  [-4.6, -2.8].forEach((rx) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.2, 0.16), greenPaint);
    post.position.set(rx, 1.1, 3.9);
    g.add(post);
  });
  for (let i = 0; i < 7; i++) {
    const len = 2.1 + (i % 3) * 0.8;
    const rod = new THREE.Mesh(new THREE.BoxGeometry(len, 0.13, 0.13), steelMat);
    rod.position.set(-3.7, 0.3 + i * 0.18, 3.9 + ((i % 2) - 0.5) * 0.22);
    g.add(rod);
  }

  // Indonesian gerobak (handcart) prop
  const cartBed = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.45, 1.05), woodMat);
  cartBed.position.set(4.8, 0.65, 3.3);
  g.add(cartBed);
  [-0.55, 0.55].forEach((wz) => {
    const wheel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, 0.1, 16),
      stdMat(0x1f2937, 0.85, 0.1)
    );
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(4.8, 0.38, 3.3 + wz);
    g.add(wheel);
  });

  const sign = createSignSprite('PASAR BESI BEKAS', 'BELI 3 EP/M · JUAL 2 EP/M');
  sign.scale.set(5.2, 1.3, 1);
  sign.position.set(0, 5.45, 2.9);
  g.add(sign);

  enableShadows(g, true, true);
  return g;
}

export function buildConstructionPad(tex: MaterialTextureSet): THREE.Group {
  const g = new THREE.Group();
  g.position.set(PAD_CENTER.x, 0, PAD_CENTER.z);

  // Hazard striped outer kerb
  const kerbMat = new THREE.MeshStandardMaterial({
    map: tex.hazardColor,
    color: 0xffffff,
    roughness: 0.65,
    metalness: 0.1,
  });
  const kerb = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.16, 10.6), kerbMat);
  kerb.position.y = 0.08;
  g.add(kerb);

  // Blueprint deck raised >= 0.03 above kerb to prevent Z-fighting
  const deckMat = new THREE.MeshStandardMaterial({
    map: tex.padColor,
    color: 0xffffff,
    roughness: 0.55,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.1, 9.8), deckMat);
  deck.position.y = 0.15;
  g.add(deck);

  // 8 corner/edge safety cones
  const coneMat = stdMat(0xea580c, 0.5, 0.05);
  const coneBaseMat = stdMat(0x1e293b, 0.8, 0.1);
  const collarMat = stdMat(0xfef08a, 0.3, 0.2);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const cx = Math.cos(a) * 7.6;
    const cz = Math.sin(a) * 6.0;

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.55), coneBaseMat);
    base.position.set(cx, 0.04, cz);
    g.add(base);

    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.72, 12), coneMat);
    cone.position.set(cx, 0.4, cz);
    g.add(cone);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.14, 12), collarMat);
    collar.position.set(cx, 0.46, cz);
    g.add(collar);
  }

  // Floodlight towers on back corners
  [-8.6, 8.6].forEach((lx) => {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.11, 4.4, 10),
      stdMat(0x334155, 0.45, 0.65)
    );
    pole.position.set(lx, 2.2, -5.6);
    g.add(pole);

    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.34, 0.28),
      stdMat(0x1e293b, 0.4, 0.6)
    );
    head.position.set(lx, 4.42, -5.5);
    head.rotation.x = 0.45;
    g.add(head);

    const lens = new THREE.Mesh(
      new THREE.PlaneGeometry(0.54, 0.24),
      new THREE.MeshBasicMaterial({ color: 0xfef9c3 })
    );
    lens.position.set(lx, 4.35, -5.34);
    lens.rotation.x = 0.45;
    g.add(lens);
  });

  const sign = createSignSprite('AREA KONSTRUKSI', 'BAWA RANGKA BAJA KE SINI');
  sign.scale.set(4.8, 1.2, 1);
  sign.position.set(0, 4.1, -5.6);
  g.add(sign);

  enableShadows(g, true, true);
  return g;
}

export function buildTowerCrane(): { group: THREE.Group; jibGroup: THREE.Group } {
  const g = new THREE.Group();
  g.position.set(-25, 0, -20);

  const yellowMat = stdMat(0xf59e0b, 0.42, 0.38);
  const darkMat = stdMat(0x334155, 0.5, 0.6);
  const concreteMat = stdMat(0x94a3b8, 0.85, 0.05);

  const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.0, 3.4), concreteMat);
  base.position.y = 0.5;
  g.add(base);

  // Lattice mast
  const corners: [number, number][] = [
    [-0.75, -0.75],
    [0.75, -0.75],
    [-0.75, 0.75],
    [0.75, 0.75],
  ];
  corners.forEach(([x, z]) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.24, 24, 0.24), yellowMat);
    col.position.set(x, 12.5, z);
    g.add(col);
  });
  for (let y = 2.5; y <= 23; y += 2.5) {
    const ring = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.16, 1.7), yellowMat);
    ring.position.y = y;
    g.add(ring);
  }

  // Rotating jib assembly
  const jibGroup = new THREE.Group();
  jibGroup.position.set(0, 24.5, 0);
  g.add(jibGroup);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.0, 1.9), stdMat(0xe2e8f0, 0.3, 0.2));
  cab.position.set(1.2, 0.4, 0);
  jibGroup.add(cab);

  const boom = new THREE.Mesh(new THREE.BoxGeometry(22, 0.9, 1.1), yellowMat);
  boom.position.set(7.5, 1.4, 0);
  jibGroup.add(boom);

  const counterWeight = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.7, 1.8), concreteMat);
  counterWeight.position.set(-4.2, 1.1, 0);
  jibGroup.add(counterWeight);

  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 7, 8), darkMat);
  cable.position.set(14, -2.5, 0);
  jibGroup.add(cable);

  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 8, 14, Math.PI * 1.4), darkMat);
  hook.position.set(14, -6.1, 0);
  jibGroup.add(hook);

  enableShadows(g, true, true);
  return { group: g, jibGroup };
}

export function buildPickupTruck(tex: MaterialTextureSet): THREE.Group {
  const g = new THREE.Group();
  g.position.set(-12, 0, 18.2);
  g.rotation.y = Math.PI * 0.05;

  const paintMat = stdMat(0x1d4ed8, 0.3, 0.35);
  const bedMat = stdMat(0x1e293b, 0.72, 0.2);
  const glassMat = stdMat(0x93c5fd, 0.12, 0.25);
  const tireMat = stdMat(0x18181b, 0.88, 0.05);
  const rimMat = stdMat(0xe2e8f0, 0.25, 0.85);
  const steelMat = new THREE.MeshStandardMaterial({
    map: tex.steelColor,
    color: 0xffffff,
    roughness: 0.3,
    metalness: 0.8,
  });

  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.35, 2.0), paintMat);
  cab.position.set(1.2, 1.15, 0);
  g.add(cab);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.65, 1.72), glassMat);
  windshield.position.set(2.24, 1.4, 0);
  g.add(windshield);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.78, 1.98), paintMat);
  hood.position.set(2.75, 0.86, 0);
  g.add(hood);

  const bed = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.58, 2.04), bedMat);
  bed.position.set(-1.15, 0.82, 0);
  g.add(bed);

  // Steel rods loaded in pickup bed
  for (let i = 0; i < 4; i++) {
    const rod = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 0.1), steelMat);
    rod.position.set(-1.15, 1.16, -0.45 + i * 0.3);
    g.add(rod);
  }

  // 4 wheels
  [
    [-1.4, -1.02],
    [-1.4, 1.02],
    [2.1, -1.02],
    [2.1, 1.02],
  ].forEach(([wx, wz]) => {
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 16), tireMat);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(wx, 0.42, wz);
    g.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 12), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(wx, 0.42, wz);
    g.add(rim);
  });

  enableShadows(g, true, true);
  return g;
}

export function buildFinishedStructure(
  type: ProjectType,
  worldPts: { x: number; y: number }[],
  tex: MaterialTextureSet
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(PAD_CENTER.x, 0, PAD_CENTER.z);

  const w = worldPts.map((p) => [p.x - PAD_CENTER.x, p.y] as [number, number]);
  const xs = w.map((p) => p[0]);
  const ys = w.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const yb = Math.min(...ys);
  const yt = Math.max(...ys);

  const woodMat = new THREE.MeshStandardMaterial({
    map: tex.woodColor,
    bumpMap: tex.woodBump,
    bumpScale: 0.04,
    color: 0xffffff,
    roughness: 0.72,
  });
  const tileMat = new THREE.MeshStandardMaterial({
    map: tex.roofTileColor,
    bumpMap: tex.roofTileBump,
    bumpScale: 0.07,
    color: 0xffffff,
    roughness: 0.65,
  });
  const brickMat = new THREE.MeshStandardMaterial({
    map: tex.brickColor,
    bumpMap: tex.brickBump,
    bumpScale: 0.05,
    color: 0xffffff,
    roughness: 0.85,
  });
  const timberPost = stdMat(0x854d0e, 0.75, 0.05);

  const ang = (a: [number, number], b: [number, number]) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  const len = (a: [number, number], b: [number, number]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const mid = (a: [number, number], b: [number, number]): [number, number] => [
    (a[0] + b[0]) / 2,
    (a[1] + b[1]) / 2,
  ];

  const addBar = (a: [number, number], b: [number, number], z: number, th: number, mat: THREE.Material) => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const m = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(dx, dy), th, th), mat);
    m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z);
    m.rotation.z = Math.atan2(dy, dx);
    g.add(m);
  };

  const addSlab = (
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    mat: THREE.Material,
    rz = 0
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat);
    m.position.set(x, y, z);
    m.rotation.z = rz;
    g.add(m);
  };

  if (type === 'sk') {
    // Pitched Kuda-Kuda Roof Truss with terracotta roof panels
    const [A, B, C] = w;
    const Q = mid(A, B);
    [0, -1.35, -2.7].forEach((z) => {
      addBar(A, B, z, 0.2, woodMat);
      addBar(A, C, z, 0.2, woodMat);
      addBar(B, C, z, 0.2, woodMat);
      addBar(Q, C, z, 0.14, woodMat);
      addBar(Q, mid(A, C), z, 0.12, woodMat);
      addBar(Q, mid(B, C), z, 0.12, woodMat);
    });
    addSlab(C[0], C[1] + 0.14, -1.35, 0.24, 0.24, 3.6, timberPost);
    [
      [A, C],
      [B, C],
    ].forEach(([p, q]) => {
      const m = mid(p, q);
      addSlab(m[0], m[1] + 0.18, -1.35, len(p, q) + 0.65, 0.12, 3.8, tileMat, ang(p, q));
    });
  } else if (type === 'siku') {
    // Leaning Ladder against red-brick wall
    const [A, B, C] = w;
    addSlab(A[0] - 0.28, (A[1] + C[1]) / 2, 0, 0.45, C[1] - A[1] + 0.4, 3.2, brickMat);
    addSlab((A[0] + B[0]) / 2, A[1] - 0.12, 0, B[0] - A[0] + 1.4, 0.22, 3.2, stdMat(0x78716c, 0.9));
    [0.48, -0.48].forEach((z) => addBar(B, C, z, 0.13, woodMat));
    const rungs = Math.max(3, Math.floor(len(B, C) / 0.55));
    for (let i = 1; i < rungs; i++) {
      const f = i / rungs;
      addSlab(
        B[0] + (C[0] - B[0]) * f,
        B[1] + (C[1] - B[1]) * f,
        0,
        0.1,
        0.09,
        1.05,
        timberPost
      );
    }
  } else if (type === 'pp') {
    // Timber Garden Fence with vertical slats and post caps
    const count = Math.max(4, Math.round((x1 - x0) / 0.45));
    addBar([x0, yb + 0.3], [x1, yb + 0.3], 0, 0.14, woodMat);
    addBar([x0, yt - 0.3], [x1, yt - 0.3], 0, 0.14, woodMat);
    for (let i = 0; i <= count; i++) {
      addSlab(x0 + ((x1 - x0) * i) / count, (yb + yt) / 2, 0, 0.15, yt - yb, 0.1, woodMat);
    }
    [x0, x1].forEach((px) => {
      addSlab(px, (yb + yt) / 2, 0, 0.32, yt - yb + 0.24, 0.32, timberPost);
      addSlab(px, yt + 0.18, 0, 0.4, 0.12, 0.4, stdMat(0xf59e0b, 0.4, 0.2));
    });
  } else if (type === 'persegi') {
    // Checkered Terrace Floor + Corner Pillars
    const n = Math.max(2, Math.round((x1 - x0) / 0.85));
    const step = (x1 - x0) / n;
    const creamTile = stdMat(0xf3ebd8, 0.35, 0.05);
    const clayTile = stdMat(0xb45309, 0.45, 0.05);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        addSlab(
          x0 + step * (i + 0.5),
          yb - 0.1,
          step * (j + 0.5) + 0.2,
          step - 0.04,
          0.14,
          step - 0.04,
          (i + j) % 2 ? creamTile : clayTile
        );
      }
    }
    [x0, x1].forEach((px) => {
      addSlab(px, (yb + yt) / 2, 0, 0.3, yt - yb, 0.3, timberPost);
    });
  } else {
    // Meja Gambar (Architect's Angled Drafting Table + Blueprint Sheet)
    const [, B, C] = w;
    const angle = ang(B, C);
    const m = mid(B, C);
    addSlab(m[0], m[1], 0, len(B, C) + 0.45, 0.12, 2.5, woodMat, angle);
    addSlab(
      m[0] - Math.sin(angle) * 0.09,
      m[1] + Math.cos(angle) * 0.09,
      0,
      len(B, C) * 0.72,
      0.04,
      1.65,
      stdMat(0xe0f2fe, 0.5),
      angle
    );
    [B, [B[0] + (C[0] - B[0]) * 0.62, B[1] + (C[1] - B[1]) * 0.62] as [number, number]].forEach((P) => {
      [0.95, -0.95].forEach((z) => addBar([P[0], P[1] - 0.06], [P[0], yb], z, 0.15, timberPost));
    });
  }

  enableShadows(g, true, true);
  return g;
}
