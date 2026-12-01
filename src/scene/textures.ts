import * as THREE from 'three';

export interface MaterialTextureSet {
  groundColor: THREE.CanvasTexture;
  groundBump: THREE.CanvasTexture;
  plazaColor: THREE.CanvasTexture;
  plazaBump: THREE.CanvasTexture;
  asphaltColor: THREE.CanvasTexture;
  brickColor: THREE.CanvasTexture;
  brickBump: THREE.CanvasTexture;
  roofTileColor: THREE.CanvasTexture;
  roofTileBump: THREE.CanvasTexture;
  zincColor: THREE.CanvasTexture;
  zincBump: THREE.CanvasTexture;
  woodColor: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  steelColor: THREE.CanvasTexture;
  padColor: THREE.CanvasTexture;
  hazardColor: THREE.CanvasTexture;
  buildingWindows: THREE.CanvasTexture[];
  glowSoft: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  return tex;
}

export function createTextureSet(anisotropy: number): MaterialTextureSet {
  const all: THREE.Texture[] = [];
  const reg = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };

  // 1. Warm earth/grass ground + bump
  const [gc, gx] = makeCanvas(512, 512);
  const [gbc, gbx] = makeCanvas(512, 512);
  gx.fillStyle = '#9e8d68';
  gx.fillRect(0, 0, 512, 512);
  gbx.fillStyle = '#808080';
  gbx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const s = 1 + Math.random() * 4;
    const warm = Math.random() > 0.35;
    gx.fillStyle = warm ? 'rgba(130, 146, 86, 0.22)' : 'rgba(122, 95, 62, 0.22)';
    gx.fillRect(x, y, s, s);
    const v = 100 + ((Math.random() * 65) | 0);
    gbx.fillStyle = `rgb(${v},${v},${v})`;
    gbx.fillRect(x, y, s, s);
  }
  const groundColor = reg(finalizeTexture(gc, true, anisotropy, 36, 36));
  const groundBump = reg(finalizeTexture(gbc, false, anisotropy, 36, 36));

  // 2. Jakarta Conblock Interlocking Plaza Paving + bump
  const [pc, px] = makeCanvas(512, 512);
  const [pbc, pbx] = makeCanvas(512, 512);
  px.fillStyle = '#6f7882';
  px.fillRect(0, 0, 512, 512);
  pbx.fillStyle = '#383838';
  pbx.fillRect(0, 0, 512, 512);
  const cols = 8;
  const rows = 16;
  const bw = 512 / cols;
  const bh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * bw + off;
      const y = r * bh;
      const tone = 114 + ((Math.random() * 20 - 10) | 0);
      const warmShift = Math.random() > 0.65 ? 7 : 0;
      px.fillStyle = `rgb(${tone + warmShift},${tone + 2},${tone - 3})`;
      px.fillRect(x + 2, y + 2, bw - 4, bh - 4);
      px.fillStyle = 'rgba(255,255,255,0.06)';
      px.fillRect(x + 2, y + 2, bw - 4, 3);
      const bVal = 175 + ((Math.random() * 35) | 0);
      pbx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      pbx.fillRect(x + 3, y + 3, bw - 6, bh - 6);
    }
  }
  for (let i = 0; i < 4500; i++) {
    const v = Math.random() > 0.5 ? 255 : 0;
    px.fillStyle = `rgba(${v},${v},${v},0.05)`;
    px.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  const plazaColor = reg(finalizeTexture(pc, true, anisotropy, 11, 8));
  const plazaBump = reg(finalizeTexture(pbc, false, anisotropy, 11, 8));

  // 3. Asphalt road
  const [ac, ax] = makeCanvas(256, 256);
  ax.fillStyle = '#383f47';
  ax.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const shade = 42 + ((Math.random() * 36) | 0);
    ax.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    ax.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const asphaltColor = reg(finalizeTexture(ac, true, anisotropy, 16, 2));

  // 4. Red Brick Masonry (Bata Merah) + bump
  const [brc, brx] = makeCanvas(256, 256);
  const [brbc, brbx] = makeCanvas(256, 256);
  brx.fillStyle = '#bfb4a4';
  brx.fillRect(0, 0, 256, 256);
  brbx.fillStyle = '#555555';
  brbx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 8; r++) {
    const y = r * 32;
    const off = (r % 2) * 32;
    for (let c = -1; c <= 4; c++) {
      const x = c * 64 + off;
      const red = 152 + ((Math.random() * 28 - 14) | 0);
      const grn = 72 + ((Math.random() * 16 - 8) | 0);
      const blu = 52 + ((Math.random() * 14 - 7) | 0);
      brx.fillStyle = `rgb(${red},${grn},${blu})`;
      brx.fillRect(x + 2, y + 2, 60, 28);
      brbx.fillStyle = '#d4d4d4';
      brbx.fillRect(x + 3, y + 3, 58, 26);
    }
  }
  const brickColor = reg(finalizeTexture(brc, true, anisotropy, 2, 1.5));
  const brickBump = reg(finalizeTexture(brbc, false, anisotropy, 2, 1.5));

  // 5. Terracotta Roof Tiles (Genteng) + bump
  const [rtc, rtx] = makeCanvas(256, 256);
  const [rtbc, rtbx] = makeCanvas(256, 256);
  rtx.fillStyle = '#a8472a';
  rtx.fillRect(0, 0, 256, 256);
  rtbx.fillStyle = '#808080';
  rtbx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 8; r++) {
    const y = r * 32;
    for (let c = 0; c < 8; c++) {
      const x = c * 32;
      const g = rtx.createLinearGradient(x, y, x + 32, y);
      g.addColorStop(0, '#7c2f1a');
      g.addColorStop(0.5, '#c25736');
      g.addColorStop(1, '#85351f');
      rtx.fillStyle = g;
      rtx.fillRect(x + 1, y + 1, 30, 30);
      rtx.fillStyle = 'rgba(0,0,0,0.22)';
      rtx.fillRect(x, y + 29, 32, 3);

      const bg = rtbx.createLinearGradient(x, y, x + 32, y);
      bg.addColorStop(0, '#505050');
      bg.addColorStop(0.5, '#efefef');
      bg.addColorStop(1, '#505050');
      rtbx.fillStyle = bg;
      rtbx.fillRect(x + 1, y + 1, 30, 29);
    }
  }
  const roofTileColor = reg(finalizeTexture(rtc, true, anisotropy, 3, 2));
  const roofTileBump = reg(finalizeTexture(rtbc, false, anisotropy, 3, 2));

  // 6. Corrugated Galvanized Zinc (Atap Seng) + bump
  const [zc, zx] = makeCanvas(256, 256);
  const [zbc, zbx] = makeCanvas(256, 256);
  for (let x = 0; x < 256; x++) {
    const wave = Math.sin((x / 256) * Math.PI * 16) * 0.5 + 0.5;
    const base = 138 + ((wave * 58) | 0);
    zx.fillStyle = `rgb(${base},${base + 4},${base + 10})`;
    zx.fillRect(x, 0, 1, 256);
    const bv = (wave * 220 + 20) | 0;
    zbx.fillStyle = `rgb(${bv},${bv},${bv})`;
    zbx.fillRect(x, 0, 1, 256);
  }
  // Subtle seam & weathering
  zx.fillStyle = 'rgba(130, 75, 45, 0.18)';
  zx.fillRect(0, 124, 256, 8);
  const zincColor = reg(finalizeTexture(zc, true, anisotropy, 2.5, 2));
  const zincBump = reg(finalizeTexture(zbc, false, anisotropy, 2.5, 2));

  // 7. Timber Wood Plank + bump
  const [wc, wx] = makeCanvas(256, 256);
  const [wbc, wbx] = makeCanvas(256, 256);
  wx.fillStyle = '#9a6538';
  wx.fillRect(0, 0, 256, 256);
  wbx.fillStyle = '#999999';
  wbx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++) {
    const y = i * 64;
    wx.fillStyle = i % 2 === 0 ? '#a87040' : '#945f33';
    wx.fillRect(0, y + 2, 256, 60);
    wx.fillStyle = 'rgba(40,22,10,0.35)';
    wx.fillRect(0, y, 256, 2);
    wbx.fillStyle = '#333333';
    wbx.fillRect(0, y, 256, 2);
    for (let g = 0; g < 30; g++) {
      wx.fillStyle = 'rgba(55, 30, 12, 0.14)';
      wx.fillRect(0, y + Math.random() * 60, 256, 1.5);
    }
  }
  const woodColor = reg(finalizeTexture(wc, true, anisotropy, 2, 2));
  const woodBump = reg(finalizeTexture(wbc, false, anisotropy, 2, 2));

  // 8. Brushed Galvanized Steel
  const [sc, sx] = makeCanvas(256, 256);
  sx.fillStyle = '#cfd8e3';
  sx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const v = 190 + ((Math.random() * 45) | 0);
    sx.fillStyle = `rgb(${v},${v + 5},${v + 12})`;
    sx.fillRect(0, y, 256, 2);
  }
  const steelColor = reg(finalizeTexture(sc, true, anisotropy, 1, 1));

  // 9. Blueprint Construction Pad
  const [pdc, pdx] = makeCanvas(512, 512);
  pdx.fillStyle = '#174272';
  pdx.fillRect(0, 0, 512, 512);
  pdx.strokeStyle = 'rgba(147, 197, 253, 0.25)';
  pdx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 32) {
    pdx.beginPath();
    pdx.moveTo(i, 0);
    pdx.lineTo(i, 512);
    pdx.moveTo(0, i);
    pdx.lineTo(512, i);
    pdx.stroke();
  }
  pdx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
  pdx.lineWidth = 6;
  pdx.strokeRect(10, 10, 492, 492);
  const padColor = reg(finalizeTexture(pdc, true, anisotropy, 3, 2.2));

  // 10. Yellow/Black Hazard Kerb Stripe
  const [hc, hx] = makeCanvas(256, 64);
  hx.fillStyle = '#f59e0b';
  hx.fillRect(0, 0, 256, 64);
  hx.fillStyle = '#1e293b';
  for (let x = -64; x < 320; x += 48) {
    hx.beginPath();
    hx.moveTo(x, 64);
    hx.lineTo(x + 24, 64);
    hx.lineTo(x + 56, 0);
    hx.lineTo(x + 32, 0);
    hx.closePath();
    hx.fill();
  }
  const hazardColor = reg(finalizeTexture(hc, true, anisotropy, 6, 1));

  // 11. Distant Jakarta High-rise Building Windows
  const buildingPalettes = ['#cbd5e1', '#b6c4d4', '#d8c5ad', '#a3b5c7'];
  const buildingWindows = buildingPalettes.map((bg) => {
    const [c, ctx] = makeCanvas(128, 256);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 10; j++) {
        const lit = Math.random() < 0.28;
        ctx.fillStyle = lit ? '#fde68a' : '#334e68';
        ctx.fillRect(10 + i * 28, 12 + j * 24, 18, 15);
      }
    }
    return reg(finalizeTexture(c, true, anisotropy, 1, 1));
  });

  // 12. Soft particle glow sprite
  const [glc, glx] = makeCanvas(128, 128);
  const grd = glx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.4, 'rgba(255,255,255,0.65)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  glx.fillStyle = grd;
  glx.fillRect(0, 0, 128, 128);
  const glowSoft = reg(finalizeTexture(glc, true, anisotropy, 1, 1));
  glowSoft.wrapS = THREE.ClampToEdgeWrapping;
  glowSoft.wrapT = THREE.ClampToEdgeWrapping;

  // 13. Soft radial contact shadow
  const [csc, csx] = makeCanvas(128, 128);
  const csg = csx.createRadialGradient(64, 64, 6, 64, 64, 62);
  csg.addColorStop(0, 'rgba(8, 16, 28, 0.72)');
  csg.addColorStop(0.55, 'rgba(8, 16, 28, 0.34)');
  csg.addColorStop(1, 'rgba(8, 16, 28, 0)');
  csx.fillStyle = csg;
  csx.fillRect(0, 0, 128, 128);
  const contactShadow = reg(finalizeTexture(csc, true, anisotropy, 1, 1));
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  return {
    groundColor,
    groundBump,
    plazaColor,
    plazaBump,
    asphaltColor,
    brickColor,
    brickBump,
    roofTileColor,
    roofTileBump,
    zincColor,
    zincBump,
    woodColor,
    woodBump,
    steelColor,
    padColor,
    hazardColor,
    buildingWindows,
    glowSoft,
    contactShadow,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}

export function createSignSprite(title: string, subtitle?: string): THREE.Sprite {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#0f2744';
  ctx.beginPath();
  ctx.roundRect(8, 8, 496, 112, 18);
  ctx.fill();

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.roundRect(12, 12, 488, 104, 15);
  ctx.stroke();

  ctx.fillStyle = '#fbbf24';
  ctx.font = '700 44px "Barlow Condensed", "Arial Narrow", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, subtitle ? 48 : 64);

  if (subtitle) {
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(subtitle, 256, 88);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  sprite.scale.set(6.4, 1.6, 1);
  return sprite;
}

export function createNameTagSprite(name: string): {
  sprite: THREE.Sprite;
  setName: (next: string) => void;
} {
  const [c, ctx] = makeCanvas(256, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  sprite.scale.set(2.3, 0.58, 1);

  let current = '';
  const setName = (next: string) => {
    if (next === current) return;
    current = next;
    ctx.clearRect(0, 0, 256, 64);
    ctx.fillStyle = 'rgba(11, 25, 42, 0.88)';
    ctx.beginPath();
    ctx.roundRect(10, 10, 236, 44, 10);
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.font = '700 26px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(next, 128, 33);
    tex.needsUpdate = true;
  };

  setName(name);
  return { sprite, setName };
}
