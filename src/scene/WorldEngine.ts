import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { sound } from '../game/audio';
import {
  AUCTION_ROTATE_MS,
  BOT_LEVEL_CONFIG,
  CUT_COST,
  FINE_COST,
  FREELANCE_COOLDOWN_MS,
  MAX_RODS,
  MAX_WELD_LENGTH,
  PAD_CENTER,
  PROJECTS,
  SCALE_TO_WORLD,
  WELD_COST,
  ZONES,
  calculateProjectPayout,
  checkGeometry,
  computeFinalStandings,
  computePolygonPoints,
  createDeck,
  generateMarketStock,
  getAuctionWindowSlot,
  getVisibleAuctionCards,
  randomRodBundle,
  solveBestCombo,
} from '../game/rules';
import type {
  ActiveProject,
  AuctionCard,
  BotEntity,
  GameConfig,
  GameHudState,
  GamePhase,
  ModalId,
  PlayerStandingRow,
  ProjectType,
  ZoneId,
} from '../game/types';
import {
  type WorkerRig,
  buildAuctionHall,
  buildConstructionPad,
  buildFinishedStructure,
  buildPickupTruck,
  buildScrapMarket,
  buildTowerCrane,
  buildWeldingWorkshop,
  buildWorker,
} from './models';
import { createNameTagSprite, createSignSprite, createTextureSet } from './textures';

interface ParticleSlot {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  gravity: number;
  r: number;
  g: number;
  b: number;
}

interface FlyingBeam {
  mesh: THREE.Mesh;
  from: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
}

const BOT_HOMES = [
  { x: -13.5, z: 2.2 },
  { x: -20.5, z: 2.2 },
];

const BOT_SPOTS = {
  lelang: { x: -14.5, z: 0.8 },
  bengkel: { x: 14.2, z: -2.2 },
  pasar: { x: 13.0, z: 16.5 },
  pads: [
    { x: -3.6, z: -3.2 },
    { x: 3.6, z: -3.2 },
  ],
};

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class WorldEngine {
  private container: HTMLElement;
  private onHudChange: (state: GameHudState) => void;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private textures: ReturnType<typeof createTextureSet>;
  private pmremEnv: THREE.Texture;

  private craneJib!: THREE.Group;
  private playerRig!: WorkerRig;
  private mandorRig!: WorkerRig;
  private lelangRig!: WorkerRig;
  private lasRig!: WorkerRig;
  private pasarRig!: WorkerRig;
  private botRigs: WorkerRig[] = [];

  // Particle Ring Buffer (Zero GC inside rAF)
  private particleMesh!: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;
  private readonly maxParticles = 180;
  private readonly scratchDummy = new THREE.Object3D();
  private readonly scratchColor = new THREE.Color();
  private readonly scratchVecA = new THREE.Vector3();
  private readonly scratchVecB = new THREE.Vector3();

  // Build animations & temporary props
  private flyingBeams: FlyingBeam[] = [];
  private shockRing: THREE.Mesh;
  private shockRingTime = -1;
  private builtPopGroup: THREE.Group | null = null;
  private builtPopTime = 0;
  private activeBuildCleanup: (() => void) | null = null;
  private activeBuildTimers: number[] = [];

  // Loop & Lifecycle
  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private elapsedClock = 0;
  private lastHudEmit = 0;
  private cameraShake = 0;
  private walkPhase = 0;
  private dustTimer = 0;
  private stepSoundTimer = 0;

  // Input state
  private keysPressed = new Set<string>();
  private joyX = 0;
  private joyZ = 0;
  private resizeObserver: ResizeObserver;

  // Game state
  private phase: GamePhase = 'title';
  private config: GameConfig = { difficulty: 'm', durationMinutes: 15 };
  private seed = 104729;
  private deck: AuctionCard[] = createDeck(104729);
  private simTimeMs = 0; // pauses cleanly during 'paused'
  private money = 100;
  private err = 0;
  private fl = 0;
  private flAtMs = -FREELANCE_COOLDOWN_MS;
  private dn = 0;
  private inv: number[] = randomRodBundle();
  private selectedIndices: number[] = [];
  private activeProject: ActiveProject | null = null;
  private playerClaims: Record<number, number> = {};
  private marketStock: number[] = generateMarketStock();
  private bots: BotEntity[] = [];
  private modal: ModalId = null;
  private nearZone: ZoneId | null = null;
  private nearMandor = false;
  private busy = false;
  private message =
    'Ambil kontrak proyek di Rumah Lelang, lalu olah baja ringan di Bengkel Las.';
  private messageTone: 'info' | 'good' | 'warn' = 'info';
  private payoutFlash: { id: number; amount: number; label: string } | null = null;
  private payoutCounter = 0;
  private finalSummary: GameHudState['finalSummary'] = null;
  private contextLost = false;

  constructor(container: HTMLElement, onHudChange: (state: GameHudState) => void) {
    this.container = container;
    this.onHudChange = onHudChange;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.isSoftwareGl,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth);
    const h = Math.max(1, rect.height || window.innerHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcce2f2);
    this.scene.fog = new THREE.FogExp2(0xd5e6f3, 0.0085);

    this.camera = new THREE.PerspectiveCamera(50, w / h, 0.2, 420);
    this.camera.position.set(22, 13, 18);
    this.camera.lookAt(0, 2, -2);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmremEnv = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.pmremEnv;
    pmrem.dispose();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createTextureSet(maxAniso);

    // 3-Point Warm/Cool Outdoor Jakarta Lighting
    const hemi = new THREE.HemisphereLight(0xc2e2ff, 0x8d7657, 0.72);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.68);
    this.sunLight.position.set(18, 26, 14);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.left = -30;
    this.sunLight.shadow.camera.right = 30;
    this.sunLight.shadow.camera.top = 30;
    this.sunLight.shadow.camera.bottom = -30;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 90;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight, this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0x9bc5ff, 0.55);
    rimLight.position.set(-18, 12, -20);
    this.scene.add(rimLight);

    this.buildSkyAndWorld();
    this.buildActors();
    this.initParticlePool();

    this.shockRing = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 0.95, 40),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.shockRing.rotation.x = -Math.PI / 2;
    this.shockRing.position.set(PAD_CENTER.x, 0.22, PAD_CENTER.z);
    this.shockRing.visible = false;
    this.scene.add(this.shockRing);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.clearInputs);
    document.addEventListener('visibilitychange', this.handleVisibility);

    this.resetBots();
    this.emitHud(true);

    this.lastTimestamp = performance.now();
    this.startLoop();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };

  private handleContextRestored = () => {
    this.contextLost = false;
  };

  private buildSkyAndWorld() {
    // Physical Sky Dome (radius comfortably within camera far plane)
    const sky = new Sky();
    sky.scale.setScalar(260);
    const uniforms = sky.material.uniforms;
    uniforms['turbidity'].value = 5.5;
    uniforms['rayleigh'].value = 1.8;
    uniforms['mieCoefficient'].value = 0.005;
    uniforms['mieDirectionalG'].value = 0.82;
    const sunVec = new THREE.Vector3().setFromSphericalCoords(
      1,
      THREE.MathUtils.degToRad(68),
      THREE.MathUtils.degToRad(42)
    );
    uniforms['sunPosition'].value.copy(sunVec);
    this.scene.add(sky);

    // Extended surrounding earth/grass terrain
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(260, 260),
      new THREE.MeshStandardMaterial({
        map: this.textures.groundColor,
        bumpMap: this.textures.groundBump,
        bumpScale: 0.08,
        color: 0xffffff,
        roughness: 0.96,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Interlocking Conblock Plaza (Y = 0.03)
    const plaza = new THREE.Mesh(
      new THREE.PlaneGeometry(64, 44),
      new THREE.MeshStandardMaterial({
        map: this.textures.plazaColor,
        bumpMap: this.textures.plazaBump,
        bumpScale: 0.04,
        color: 0xffffff,
        roughness: 0.88,
      })
    );
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(0, 0.03, 2.5);
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    // Asphalt Road along south edge (Y = 0.05) + dashed markings
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 8.5),
      new THREE.MeshStandardMaterial({
        map: this.textures.asphaltColor,
        color: 0xffffff,
        roughness: 0.9,
      })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.05, 22.5);
    road.receiveShadow = true;
    this.scene.add(road);

    const stripeGeo = new THREE.BoxGeometry(2.6, 0.02, 0.24);
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.7 });
    for (let x = -45; x <= 45; x += 6) {
      const m = new THREE.Mesh(stripeGeo, stripeMat);
      m.position.set(x, 0.065, 22.5);
      m.receiveShadow = true;
      this.scene.add(m);
    }

    // Zebra crosswalk leading into plaza
    const zebraGeo = new THREE.BoxGeometry(0.65, 0.02, 3.2);
    const zebraMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.75 });
    for (let x = -3.6; x <= 3.6; x += 1.2) {
      const zMesh = new THREE.Mesh(zebraGeo, zebraMat);
      zMesh.position.set(x, 0.07, 22.5);
      this.scene.add(zMesh);
    }

    // Subtle painted plaza walkways guiding player between the 4 zones
    const laneMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const makePathDash = (x1: number, z1: number, x2: number, z2: number) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const dist = Math.hypot(dx, dz);
      const count = Math.floor(dist / 2.2);
      const rotY = Math.atan2(dx, dz);
      for (let i = 1; i < count; i++) {
        const t = i / count;
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 1.1), laneMat);
        dash.position.set(x1 + dx * t, 0.045, z1 + dz * t);
        dash.rotation.y = rotY;
        dash.receiveShadow = true;
        this.scene.add(dash);
      }
    };
    makePathDash(0, 6, -14, -1);
    makePathDash(0, 6, 14, -1);
    makePathDash(0, 6, 13, 13);
    makePathDash(0, 6, 0, -2.5);

    // Main Landmarks
    this.scene.add(buildAuctionHall(this.textures));
    this.scene.add(buildWeldingWorkshop(this.textures));
    this.scene.add(buildScrapMarket(this.textures));
    this.scene.add(buildConstructionPad(this.textures));
    this.scene.add(buildPickupTruck(this.textures));

    const crane = buildTowerCrane();
    this.craneJib = crane.jibGroup;
    this.scene.add(crane.group);

    // Street Lamps along plaza perimeter
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.12, 4.5, 10);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.7 });
    const bulbGeo = new THREE.SphereGeometry(0.24, 12, 10);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    [
      [-9.5, -13.5],
      [9.5, -13.5],
      [-9.5, 16.5],
      [9.5, 16.5],
    ].forEach(([lx, lz]) => {
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(lx, 2.25, lz);
      pole.castShadow = true;
      this.scene.add(pole);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.5), poleMat);
      cap.position.set(lx, 4.52, lz);
      this.scene.add(cap);

      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(lx, 4.35, lz);
      this.scene.add(bulb);
    });

    // Instanced Tropical Trees around plaza perimeter
    const treePositions: [number, number, number][] = [];
    for (let i = 0; i < 34; i++) {
      const angle = (i / 34) * Math.PI * 2;
      const dist = 31 + (i % 3) * 4.5;
      const tx = Math.cos(angle) * dist;
      const tz = Math.sin(angle) * dist;
      if (tz > 18 && Math.abs(tx) < 16) continue; // keep street opening clear
      treePositions.push([tx, tz, 0.82 + (i % 4) * 0.18]);
    }

    const trunkMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.24, 0.36, 2.4, 10),
      new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.9 }),
      treePositions.length
    );
    const crownGeo = new THREE.ConeGeometry(2.1, 3.2, 10);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
    const crownLower = new THREE.InstancedMesh(crownGeo, crownMat, treePositions.length);
    const crownUpper = new THREE.InstancedMesh(
      new THREE.ConeGeometry(1.45, 2.5, 10),
      crownMat,
      treePositions.length
    );

    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    treePositions.forEach(([tx, tz, s], idx) => {
      dummy.position.set(tx, 1.2 * s, tz);
      dummy.scale.set(s, s, s);
      dummy.rotation.y = idx * 0.7;
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tx, 3.2 * s, tz);
      dummy.updateMatrix();
      crownLower.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tx, 4.6 * s, tz);
      dummy.updateMatrix();
      crownUpper.setMatrixAt(idx, dummy.matrix);

      tint.setHSL(0.32 + (idx % 3) * 0.02, 0.44, 0.34 + (idx % 4) * 0.04);
      crownLower.setColorAt(idx, tint);
      tint.offsetHSL(0.01, 0.04, 0.06);
      crownUpper.setColorAt(idx, tint);
    });
    trunkMesh.castShadow = !this.isSoftwareGl;
    crownLower.castShadow = !this.isSoftwareGl;
    crownUpper.castShadow = !this.isSoftwareGl;
    trunkMesh.computeBoundingSphere();
    crownLower.computeBoundingSphere();
    crownUpper.computeBoundingSphere();
    this.scene.add(trunkMesh, crownLower, crownUpper);

    // Distant Jakarta Skyline High-Rise Silhouettes
    for (let i = 0; i < 26; i++) {
      const angle = (i / 26) * Math.PI * 2 + 0.15;
      const dist = 48 + (i % 4) * 11;
      const w = 5.5 + (i % 3) * 2.5;
      const d = 5.5 + ((i + 1) % 3) * 2.5;
      const h = 9 + ((i * 7) % 16);
      const tex = this.textures.buildingWindows[i % this.textures.buildingWindows.length];
      const bldg = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 0.85 })
      );
      bldg.position.set(Math.cos(angle) * dist, h / 2, Math.sin(angle) * dist);
      bldg.receiveShadow = true;
      this.scene.add(bldg);

      const roofCap = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.4, 0.45, d + 0.4),
        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.75 })
      );
      roofCap.position.set(bldg.position.x, h + 0.22, bldg.position.z);
      this.scene.add(roofCap);
    }

    // Mandor blueprint table near Pad
    const tableGroup = new THREE.Group();
    tableGroup.position.set(-8.6, 0, -2.5);
    const tblTop = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.12, 1.1),
      new THREE.MeshStandardMaterial({ map: this.textures.woodColor, color: 0xffffff, roughness: 0.75 })
    );
    tblTop.position.y = 0.92;
    tableGroup.add(tblTop);
    const blueprint = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.03, 0.75),
      new THREE.MeshStandardMaterial({ color: 0xbfdbfe, roughness: 0.5 })
    );
    blueprint.position.y = 0.99;
    blueprint.rotation.y = 0.12;
    tableGroup.add(blueprint);
    [
      [-0.7, -0.4],
      [0.7, -0.4],
      [-0.7, 0.4],
      [0.7, 0.4],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.9, 0.1),
        new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.8 })
      );
      leg.position.set(lx, 0.45, lz);
      tableGroup.add(leg);
    });
    const mandorSign = createSignSprite('MANDOR PROYEK', 'KONSULTASI GEOMETRI');
    mandorSign.scale.set(3.2, 0.8, 1);
    mandorSign.position.set(0, 2.9, 0);
    tableGroup.add(mandorSign);
    this.scene.add(tableGroup);
  }

  private buildActors() {
    this.playerRig = buildWorker(
      {
        skin: 0xb9835a,
        shirt: 0x2563eb,
        vest: 0xf59e0b,
        pants: 0x1e293b,
        hair: 0x18181b,
        hat: 0xfacc15,
      },
      this.textures
    );
    this.playerRig.group.position.set(0, 0, 8.5);
    this.scene.add(this.playerRig.group);

    this.mandorRig = buildWorker(
      {
        skin: 0xa8744e,
        shirt: 0xf8fafc,
        vest: 0xea580c,
        pants: 0x475569,
        hair: 0x27272a,
        hat: 0xffffff,
        mustache: true,
      },
      this.textures
    );
    this.mandorRig.group.position.set(-7.2, 0, -1.6);
    this.scene.add(this.mandorRig.group);

    this.lelangRig = buildWorker(
      {
        skin: 0xd2a07a,
        shirt: 0x78350f,
        pants: 0x1e293b,
        hair: 0x18181b,
        peci: true,
        glasses: true,
      },
      this.textures
    );
    this.lelangRig.group.position.set(-17, 0, -0.4);
    this.scene.add(this.lelangRig.group);

    this.lasRig = buildWorker(
      {
        skin: 0x9a6a48,
        shirt: 0x475569,
        vest: 0x334155,
        pants: 0x1e293b,
        hair: 0x111827,
        hat: 0x334155,
        mustache: true,
      },
      this.textures
    );
    this.lasRig.group.position.set(15.6, 0, -1.2);
    this.scene.add(this.lasRig.group);

    this.pasarRig = buildWorker(
      {
        skin: 0xb8845c,
        shirt: 0x15803d,
        pants: 0x334155,
        hair: 0x1f2937,
        peci: true,
        mustache: true,
      },
      this.textures
    );
    this.pasarRig.group.position.set(16, 0, 18.2);
    this.scene.add(this.pasarRig.group);

    // Rival AI Workers
    const botSpecs = [
      {
        name: 'Pak Joko',
        skin: 0xa8744e,
        shirt: 0x16a34a,
        vest: 0x84cc16,
        pants: 0x334155,
        hair: 0x111827,
        hat: 0xea580c,
      },
      {
        name: 'Mas Asep',
        skin: 0xc09068,
        shirt: 0xdc2626,
        vest: 0xfbbf24,
        pants: 0x1e293b,
        hair: 0x292524,
        hat: 0xf8fafc,
        glasses: true,
      },
    ];

    this.botRigs = botSpecs.map((spec, idx) => {
      const rig = buildWorker(spec, this.textures);
      rig.group.position.set(BOT_HOMES[idx].x, 0, BOT_HOMES[idx].z);
      const tag = createNameTagSprite(spec.name);
      tag.sprite.position.set(0, 2.55, 0);
      rig.group.add(tag.sprite);
      this.scene.add(rig.group);
      return rig;
    });
  }

  private initParticlePool() {
    const geo = new THREE.IcosahedronGeometry(0.11, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(geo, mat, this.maxParticles);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;

    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        active: false,
        life: 0,
        maxLife: 1,
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        scale: 0,
        gravity: 9.8,
        r: 1,
        g: 1,
        b: 1,
      });
      this.scratchDummy.position.set(0, -100, 0);
      this.scratchDummy.scale.setScalar(0.001);
      this.scratchDummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.scratchDummy.matrix);
      this.particleMesh.setColorAt(i, this.scratchColor.setHex(0xffffff));
    }
    this.scene.add(this.particleMesh);
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    hexColor: number,
    scale: number,
    maxLife: number,
    gravity = 9.5
  ) {
    const slot = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.maxParticles;
    slot.active = true;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.scale = scale;
    slot.gravity = gravity;
    this.scratchColor.setHex(hexColor);
    slot.r = this.scratchColor.r;
    slot.g = this.scratchColor.g;
    slot.b = this.scratchColor.b;
  }

  private resetBots() {
    this.bots = [
      {
        id: 'b0',
        name: 'Pak Joko',
        speedFactor: 1.0,
        money: 100,
        fl: 0,
        dn: 0,
        inv: randomRodBundle(),
        cl: {},
        state: 'idle',
        nextThinkAt: 2200,
        flAt: -FREELANCE_COOLDOWN_MS,
        workEndAt: 0,
        plan: null,
        targetX: null,
        targetZ: null,
        walkPhase: 0,
        x: BOT_HOMES[0].x,
        z: BOT_HOMES[0].z,
        rotY: 0,
      },
      {
        id: 'b1',
        name: 'Mas Asep',
        speedFactor: 1.12,
        money: 100,
        fl: 0,
        dn: 0,
        inv: randomRodBundle(),
        cl: {},
        state: 'idle',
        nextThinkAt: 3400,
        flAt: -FREELANCE_COOLDOWN_MS,
        workEndAt: 0,
        plan: null,
        targetX: null,
        targetZ: null,
        walkPhase: 0,
        x: BOT_HOMES[1].x,
        z: BOT_HOMES[1].z,
        rotY: 0,
      },
    ];
    this.bots.forEach((b, i) => {
      this.botRigs[i].group.position.set(b.x, 0, b.z);
      this.botRigs[i].group.rotation.y = 0;
      this.botRigs[i].setCarriedRods(b.inv);
      this.botRigs[i].animateWalk(0, 0);
    });
  }

  // ===== Public Game Actions (Called by React UI) =====
  public setConfig(next: Partial<GameConfig>) {
    this.config = { ...this.config, ...next };
    this.emitHud(true);
  }

  public startGame(customConfig?: Partial<GameConfig>) {
    if (customConfig) {
      this.config = { ...this.config, ...customConfig };
    }
    this.clearBuildSequence();
    this.seed = (Math.random() * 1e9) | 0;
    this.deck = createDeck(this.seed);
    this.simTimeMs = 0;
    this.money = 100;
    this.err = 0;
    this.fl = 0;
    this.flAtMs = -FREELANCE_COOLDOWN_MS;
    this.dn = 0;
    this.inv = randomRodBundle();
    this.selectedIndices = [];
    this.activeProject = null;
    this.playerClaims = {};
    this.marketStock = generateMarketStock();
    this.modal = null;
    this.busy = false;
    this.payoutFlash = null;
    this.finalSummary = null;
    this.nearMandor = false;

    this.playerRig.group.position.set(0, 0, 8.5);
    this.playerRig.group.rotation.y = Math.PI;
    this.playerRig.setCarriedRods(this.inv);
    this.resetBots();
    this.clearInputs();

    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.setMessage(
      'Jalan ke Rumah Lelang (kiri) untuk merebut proyek! Olah besi di Bengkel Las (kanan) atau Pasar Besi (kanan depan).',
      'info'
    );
    sound.click();
    this.emitHud(true);
  }

  public pauseGame() {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.modal = null;
    this.clearInputs();
    document.body.dataset.state = 'paused';
    this.emitHud(true);
  }

  public resumeGame() {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    this.clearInputs();
    document.body.dataset.state = 'playing';
    this.emitHud(true);
  }

  public returnToTitle() {
    this.clearBuildSequence();
    this.phase = 'title';
    this.modal = null;
    this.clearInputs();
    document.body.dataset.state = 'title';
    this.emitHud(true);
  }

  public toggleMute() {
    sound.muted = !sound.muted;
    this.emitHud(true);
  }

  public openModal(modal: ModalId) {
    if (this.phase !== 'playing') return;
    this.modal = modal;
    if (modal === 'pasar') {
      this.marketStock = generateMarketStock();
    }
    this.clearInputs();
    sound.click();
    this.emitHud(true);
  }

  public closeModal() {
    this.modal = null;
    this.emitHud(true);
  }

  public triggerNearZoneAction() {
    if (this.phase !== 'playing' || this.modal || this.busy || !this.nearZone) return;
    if (this.nearZone === 'pad') {
      this.attemptBuild();
    } else {
      this.openModal(this.nearZone);
    }
  }

  public toggleRodSelection(index: number) {
    if (index < 0 || index >= this.inv.length) return;
    const pos = this.selectedIndices.indexOf(index);
    if (pos >= 0) {
      this.selectedIndices.splice(pos, 1);
    } else {
      this.selectedIndices.push(index);
    }
    sound.click();
    this.emitHud(true);
  }

  public clearRodSelection() {
    this.selectedIndices = [];
    this.emitHud(true);
  }

  public claimAuctionCard(cardId: number) {
    if (this.phase !== 'playing') return;
    const slot = getAuctionWindowSlot(this.simTimeMs);
    if (cardId < slot || this.getCardOwner(cardId) !== null) {
      sound.error();
      this.setMessage('Kartu itu baru saja direbut pemain lain!', 'warn');
      this.emitHud(true);
      return;
    }

    const card = this.deck[cardId];
    if (!card) return;

    if (card.f) {
      if (this.simTimeMs < this.flAtMs + FREELANCE_COOLDOWN_MS) {
        sound.error();
        this.emitHud(true);
        return;
      }
      this.playerClaims[cardId] = Math.floor(this.simTimeMs / 100);
      this.fl += 1;
      this.flAtMs = this.simTimeMs;
      sound.click();
      this.setMessage(`Kartu Freelance masuk koleksi (${this.fl} kartu).`, 'good');
      this.emitHud(true);
      return;
    }

    if (this.activeProject || !card.t) return;
    this.playerClaims[cardId] = Math.floor(this.simTimeMs / 100);
    this.activeProject = { id: cardId, t: card.t };
    this.modal = null;
    sound.click();
    const spec = PROJECTS[card.t];
    this.setMessage(`Proyek diambil: ${spec.objectName}! ${spec.hint}`, 'good');
    this.emitHud(true);
  }

  public cutRod(splitLength: number) {
    if (this.selectedIndices.length !== 1) return;
    const idx = this.selectedIndices[0];
    const total = this.inv[idx];
    if (total == null || total <= 1 || splitLength < 1 || splitLength >= total) return;
    if (this.money < CUT_COST) {
      sound.error();
      this.setMessage(`Uang kurang—potong butuh ${CUT_COST} Ep.`, 'warn');
      this.emitHud(true);
      return;
    }
    if (this.inv.length >= MAX_RODS) {
      sound.error();
      this.setMessage('Karung penuh (maksimal 8 batang)!', 'warn');
      this.emitHud(true);
      return;
    }
    this.money -= CUT_COST;
    this.inv.splice(idx, 1, splitLength, total - splitLength);
    this.selectedIndices = [];
    this.playerRig.setCarriedRods(this.inv);
    sound.cut();
    this.setMessage(`Besi ${total} m dipotong menjadi ${splitLength} m + ${total - splitLength} m.`, 'good');
    this.emitHud(true);
  }

  public weldRods() {
    if (this.selectedIndices.length !== 2) return;
    const [a, b] = this.selectedIndices;
    const va = this.inv[a];
    const vb = this.inv[b];
    if (va == null || vb == null) return;
    const sumLen = va + vb;
    if (this.money < WELD_COST) {
      sound.error();
      this.setMessage(`Uang kurang—las sambungan butuh ${WELD_COST} Ep.`, 'warn');
      this.emitHud(true);
      return;
    }
    if (sumLen > MAX_WELD_LENGTH) {
      sound.error();
      this.setMessage(`Hasil las terlalu panjang (maks ${MAX_WELD_LENGTH} m).`, 'warn');
      this.emitHud(true);
      return;
    }
    this.money -= WELD_COST;
    this.inv = this.inv.filter((_, i) => i !== a && i !== b);
    this.inv.push(sumLen);
    this.selectedIndices = [];
    this.playerRig.setCarriedRods(this.inv);
    sound.weld();
    this.setMessage(`Dua batang dilas menjadi ${sumLen} m.`, 'good');
    this.emitHud(true);
  }

  public buyMarketRod(slotIndex: number) {
    const len = this.marketStock[slotIndex];
    if (!len) return;
    const cost = len * 3;
    if (this.money < cost) {
      sound.error();
      this.setMessage(`Uang kurang—butuh ${cost} Ep.`, 'warn');
      this.emitHud(true);
      return;
    }
    if (this.inv.length >= MAX_RODS) {
      sound.error();
      this.setMessage('Karung penuh (maksimal 8 batang)!', 'warn');
      this.emitHud(true);
      return;
    }
    this.money -= cost;
    this.inv.push(len);
    this.marketStock[slotIndex] = 0;
    this.playerRig.setCarriedRods(this.inv);
    sound.click();
    this.setMessage(`Membeli besi ${len} m seharga ${cost} Ep.`, 'good');
    this.emitHud(true);
  }

  public sellSelectedRod() {
    if (this.selectedIndices.length !== 1) return;
    const idx = this.selectedIndices[0];
    const len = this.inv[idx];
    if (len == null) return;
    this.inv.splice(idx, 1);
    this.money += len * 2;
    this.selectedIndices = [];
    this.playerRig.setCarriedRods(this.inv);
    sound.click();
    this.setMessage(`Menjual besi ${len} m (+${len * 2} Ep).`, 'good');
    this.emitHud(true);
  }

  public attemptBuild() {
    if (this.busy || this.phase !== 'playing') return;
    if (!this.activeProject) {
      sound.error();
      this.setMessage('Ambil proyek terlebih dahulu di Rumah Lelang.', 'warn');
      this.emitHud(true);
      return;
    }

    const chosenLengths = this.selectedIndices.map((i) => this.inv[i]);
    const checkResult = checkGeometry(this.activeProject.t, chosenLengths);
    if (!checkResult.ok) {
      this.err += 1;
      this.money = Math.max(0, this.money - FINE_COST);
      this.cameraShake = 0.55;
      sound.error();
      this.setMessage(`Mandor: “Wah, miring ini! ${checkResult.why}” (Denda ${FINE_COST} Ep)`, 'warn');
      this.emitHud(true);
      return;
    }

    // Valid construction!
    this.busy = true;
    const projType: ProjectType = this.activeProject.t;
    const poly = computePolygonPoints(projType, chosenLengths);
    const upsideDown = projType === 'sk' || projType === 'trap';
    const maxY = Math.max(...poly.map((p) => p[1]));
    const centerX = poly.reduce((acc, p) => acc + p[0], 0) / poly.length;

    const worldPts = poly.map((p) => ({
      x: PAD_CENTER.x + (p[0] - centerX) * SCALE_TO_WORLD,
      y: 0.35 + (upsideDown ? maxY - p[1] : p[1]) * SCALE_TO_WORLD,
    }));

    const tempMeshes: THREE.Object3D[] = [];
    const beamMat = new THREE.MeshStandardMaterial({
      map: this.textures.steelColor,
      color: 0xffffff,
      roughness: 0.25,
      metalness: 0.85,
    });

    poly.forEach((_, i) => {
      const a = worldPts[i];
      const b = worldPts[(i + 1) % worldPts.length];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(Math.hypot(dx, dy), 0.22, 0.22),
        beamMat
      );
      beam.position.copy(this.playerRig.group.position).setY(2.1);
      beam.rotation.z = Math.atan2(dy, dx);
      beam.castShadow = true;
      this.scene.add(beam);
      tempMeshes.push(beam);

      this.flyingBeams.push({
        mesh: beam,
        from: beam.position.clone(),
        to: new THREE.Vector3((a.x + b.x) / 2, (a.y + b.y) / 2, PAD_CENTER.z),
        t: -i * 0.28,
      });
    });

    const payout = calculateProjectPayout(projType, chosenLengths);
    this.money += payout;
    this.dn += 1;

    this.inv = this.inv.filter((_, i) => !this.selectedIndices.includes(i));
    const refillCount = Math.min(MAX_RODS - this.inv.length, Math.max(chosenLengths.length, 6 - this.inv.length));
    for (let k = 0; k < refillCount; k++) {
      this.inv.push(2 + ((Math.random() * 12) | 0));
    }
    this.selectedIndices = [];
    this.activeProject = null;
    this.playerRig.setCarriedRods(this.inv);

    sound.buildSuccess();
    this.setMessage(
      `Mandor: “Rapi jali! Bayaran ${payout} Ep masuk kantong. Stok bertambah ${refillCount} batang.”`,
      'good'
    );
    this.emitHud(true);

    const t1 = window.setTimeout(() => {
      if (this.disposed) return;
      for (let i = 0; i < 28; i++) {
        this.spawnParticle(
          PAD_CENTER.x + (Math.random() - 0.5) * 1.5,
          1.1,
          PAD_CENTER.z + (Math.random() - 0.5) * 1.5,
          (Math.random() - 0.5) * 6,
          Math.random() * 5 + 2.5,
          (Math.random() - 0.5) * 6,
          0xfbbf24,
          1.1,
          0.95
        );
      }
    }, 1100);

    const t2 = window.setTimeout(() => {
      if (this.disposed) return;
      const finished = buildFinishedStructure(projType, worldPts, this.textures);
      this.scene.add(finished);
      tempMeshes.push(finished);
      this.builtPopGroup = finished;
      this.builtPopTime = 0;

      const labelSprite = createSignSprite(PROJECTS[projType].objectName);
      labelSprite.scale.set(4.5, 1.15, 1);
      labelSprite.position.set(
        PAD_CENTER.x,
        Math.max(...worldPts.map((q) => q.y)) + 1.6,
        PAD_CENTER.z
      );
      this.scene.add(labelSprite);
      tempMeshes.push(labelSprite);

      // Shockwave ring + coin shower
      this.shockRing.visible = true;
      this.shockRingTime = 0;
      this.cameraShake = 0.35;

      for (let i = 0; i < 22; i++) {
        this.spawnParticle(
          PAD_CENTER.x + (Math.random() - 0.5) * 2.2,
          1.5,
          PAD_CENTER.z + 0.4,
          (Math.random() - 0.5) * 5.2,
          Math.random() * 6 + 4,
          (Math.random() - 0.5) * 4,
          0xfacc15,
          1.55,
          1.35,
          8.5
        );
      }

      this.payoutCounter += 1;
      this.payoutFlash = {
        id: this.payoutCounter,
        amount: payout,
        label: PROJECTS[projType].objectName,
      };
      sound.payoutCascade();
      this.emitHud(true);
    }, 2400);

    const cleanupFn = () => {
      tempMeshes.forEach((m) => this.scene.remove(m));
      this.flyingBeams = [];
      this.builtPopGroup = null;
      this.busy = false;
      this.payoutFlash = null;
      this.emitHud(true);
    };

    this.activeBuildCleanup = cleanupFn;
    const t3 = window.setTimeout(() => {
      if (this.disposed) return;
      cleanupFn();
      this.activeBuildCleanup = null;
    }, 6400);

    this.activeBuildTimers.push(t1, t2, t3);
  }

  public setJoystick(x: number, z: number) {
    this.joyX = x;
    this.joyZ = z;
  }

  private clearBuildSequence() {
    this.activeBuildTimers.forEach((id) => window.clearTimeout(id));
    this.activeBuildTimers = [];
    if (this.activeBuildCleanup) {
      this.activeBuildCleanup();
      this.activeBuildCleanup = null;
    }
  }

  // ===== Internal Simulation & Loop =====
  private getCardOwner(cardId: number): string | null {
    let bestKey: string | null = null;
    let bestDs = Infinity;

    const consider = (key: string, ds: number | undefined) => {
      if (ds == null) return;
      if (ds < bestDs || (ds === bestDs && (!bestKey || key < bestKey))) {
        bestDs = ds;
        bestKey = key;
      }
    };

    consider('me', this.playerClaims[cardId]);
    this.bots.forEach((b) => consider(b.id, b.cl[cardId]));
    return bestKey;
  }

  private getZoneAtPlayer(): ZoneId | null {
    const px = this.playerRig.group.position.x;
    const pz = this.playerRig.group.position.z;
    for (const key of Object.keys(ZONES) as ZoneId[]) {
      const z = ZONES[key];
      if (Math.hypot(px - z.x, pz - z.z) < z.r) {
        return key;
      }
    }
    return null;
  }

  private setMessage(msg: string, tone: 'info' | 'good' | 'warn') {
    this.message = msg;
    this.messageTone = tone;
  }

  private faceTarget(rig: WorkerRig, targetPos: THREE.Vector3, dt: number) {
    const dx = targetPos.x - rig.group.position.x;
    const dz = targetPos.z - rig.group.position.z;
    const targetRot = Math.atan2(dx, dz);
    const diff = Math.atan2(
      Math.sin(targetRot - rig.group.rotation.y),
      Math.cos(targetRot - rig.group.rotation.y)
    );
    rig.group.rotation.y += diff * Math.min(1, dt * 6);
  }

  private updateBots(dt: number) {
    const level = BOT_LEVEL_CONFIG[this.config.difficulty];
    const now = this.simTimeMs;

    this.bots.forEach((bot, idx) => {
      const rig = this.botRigs[idx];
      if (bot.targetX != null && bot.targetZ != null) {
        const dx = bot.targetX - bot.x;
        const dz = bot.targetZ - bot.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.35) {
          const step = Math.min(dist, 5.2 * level.speed * bot.speedFactor * dt);
          bot.x += (dx / dist) * step;
          bot.z += (dz / dist) * step;
          bot.rotY = Math.atan2(dx, dz);
          bot.walkPhase += dt * 11.5 * level.speed * bot.speedFactor;
          rig.group.position.set(bot.x, 0, bot.z);
          rig.group.rotation.y = bot.rotY;
          rig.animateWalk(bot.walkPhase, 0.72);
          return;
        }
        bot.targetX = null;
        bot.targetZ = null;
      }

      if (bot.state !== 'work') {
        rig.animateWalk(0, 0);
      }

      const goIdle = () => {
        bot.state = 'idle';
        const [minS, maxS] = level.thinkRangeSec;
        bot.nextThinkAt = now + (minS + Math.random() * (maxS - minS)) * 1000;
        bot.plan = null;
        bot.targetX = BOT_HOMES[idx].x;
        bot.targetZ = BOT_HOMES[idx].z;
      };

      const slot = getAuctionWindowSlot(now);
      const board = getVisibleAuctionCards(this.deck, slot, (id) => this.getCardOwner(id) !== null);

      if (bot.state === 'idle') {
        if (now < bot.nextThinkAt) return;
        let invCopy = bot.inv.slice();
        let best = solveBestCombo(invCopy, board, level.pickRandom);
        let needsWeld = 0;

        if (!best && level.canWeld && bot.money >= WELD_COST) {
          for (let a = 0; a < invCopy.length && !best; a++) {
            for (let b = a + 1; b < invCopy.length && !best; b++) {
              if (invCopy[a] + invCopy[b] > MAX_WELD_LENGTH) continue;
              const weldedInv = invCopy
                .filter((_, k) => k !== a && k !== b)
                .concat(invCopy[a] + invCopy[b]);
              const candidate = solveBestCombo(weldedInv, board, level.pickRandom);
              if (candidate) {
                best = candidate;
                invCopy = weldedInv;
                needsWeld = 1;
              }
            }
          }
        }

        const flIndex = board.findIndex((c) => c.f === 1);
        if (best && board[best.cardIndex]?.t) {
          const card = board[best.cardIndex];
          bot.plan = {
            id: card.id,
            t: card.t,
            ix: best.indices,
            r: best.reward,
            w: needsWeld,
            inv2: invCopy,
          };
          bot.state = 'toL';
          bot.targetX = BOT_SPOTS.lelang.x;
          bot.targetZ = BOT_SPOTS.lelang.z;
        } else if (flIndex >= 0 && now >= bot.flAt + FREELANCE_COOLDOWN_MS) {
          bot.plan = { id: board[flIndex].id, fl: 1 };
          bot.state = 'toL';
          bot.targetX = BOT_SPOTS.lelang.x;
          bot.targetZ = BOT_SPOTS.lelang.z;
        } else if (bot.inv.length >= MAX_RODS || bot.money >= WELD_COST) {
          bot.state = 'toM';
          bot.targetX = BOT_SPOTS.pasar.x;
          bot.targetZ = BOT_SPOTS.pasar.z;
        } else {
          bot.nextThinkAt = now + 2200;
        }
        return;
      }

      if (bot.state === 'toL') {
        const p = bot.plan;
        if (!p || p.id < slot || this.getCardOwner(p.id) !== null) {
          goIdle();
          return;
        }
        bot.cl[p.id] = Math.floor(now / 100);
        if (p.fl) {
          bot.fl += 1;
          bot.flAt = now;
          goIdle();
          this.emitHud(true);
          return;
        }
        if (p.t) {
          this.setMessage(`⚡ ${bot.name} merebut kontrak ${PROJECTS[p.t].objectName}!`, 'info');
        }
        if (p.w) {
          bot.state = 'toB';
          bot.targetX = BOT_SPOTS.bengkel.x;
          bot.targetZ = BOT_SPOTS.bengkel.z;
        } else {
          bot.state = 'toP';
          bot.targetX = BOT_SPOTS.pads[idx].x;
          bot.targetZ = BOT_SPOTS.pads[idx].z;
        }
        this.emitHud(true);
        return;
      }

      if (bot.state === 'toB') {
        if (bot.plan?.inv2) {
          bot.money = Math.max(0, bot.money - WELD_COST);
          bot.inv = bot.plan.inv2;
          rig.setCarriedRods(bot.inv);
        }
        bot.state = 'toP';
        bot.targetX = BOT_SPOTS.pads[idx].x;
        bot.targetZ = BOT_SPOTS.pads[idx].z;
        this.emitHud(true);
        return;
      }

      if (bot.state === 'toP') {
        bot.state = 'work';
        bot.workEndAt = now + (level.workSec * 1000) / bot.speedFactor;
        rig.group.rotation.y = Math.PI;
        return;
      }

      if (bot.state === 'work') {
        rig.leftArm.rotation.x = Math.sin(now / 85) * 0.9;
        rig.rightArm.rotation.x = -Math.sin(now / 85) * 0.9;
        if (Math.random() < dt * 10) {
          this.spawnParticle(
            bot.x,
            0.95,
            bot.z - 0.65,
            (Math.random() - 0.5) * 3,
            Math.random() * 3 + 1,
            (Math.random() - 0.5) * 3,
            0xfbbf24,
            0.8,
            0.45
          );
        }
        if (now >= bot.workEndAt && bot.plan?.ix) {
          const ix = bot.plan.ix;
          bot.inv = bot.inv.filter((_, k) => !ix.includes(k));
          const nb = Math.min(MAX_RODS - bot.inv.length, Math.max(ix.length, 6 - bot.inv.length));
          for (let k = 0; k < nb; k++) {
            bot.inv.push(2 + ((Math.random() * 12) | 0));
          }
          bot.money += bot.plan.r || 0;
          bot.dn += 1;
          rig.setCarriedRods(bot.inv);
          goIdle();
          this.emitHud(true);
        }
        return;
      }

      if (bot.state === 'toM') {
        if (bot.inv.length >= MAX_RODS || bot.money < WELD_COST) {
          for (let k = 0; k < 2 && bot.inv.length > 2; k++) {
            const j = (Math.random() * bot.inv.length) | 0;
            bot.money += bot.inv[j] * 2;
            bot.inv.splice(j, 1);
          }
        } else {
          const buyLen = 3 + ((Math.random() * 8) | 0);
          if (bot.money >= buyLen * 3) {
            bot.money -= buyLen * 3;
            bot.inv.push(buyLen);
          }
        }
        rig.setCarriedRods(bot.inv);
        goIdle();
        this.emitHud(true);
      }
    });
  }

  private finishGame() {
    if (this.phase === 'gameover') return;
    this.phase = 'gameover';
    this.modal = null;
    this.clearInputs();
    document.body.dataset.state = 'gameover';

    const rows: PlayerStandingRow[] = [
      {
        id: 'me',
        name: 'Kamu',
        money: this.money,
        fl: this.fl,
        dn: this.dn,
        inv: [...this.inv],
        isMe: true,
      },
      ...this.bots.map((b) => ({
        id: b.id,
        name: b.name,
        money: b.money,
        fl: b.fl,
        dn: b.dn,
        inv: [...b.inv],
        isMe: false,
      })),
    ];

    const res = computeFinalStandings(rows);
    this.finalSummary = {
      standings: res.standings,
      rank: res.rank,
      verdict: res.verdict,
      totalBuilt: this.dn,
      errors: this.err,
    };
    sound.fanfare();
    this.emitHud(true);
  }

  private tick = (nowMs: number) => {
    if (this.disposed) return;

    const rawDt = (nowMs - this.lastTimestamp) / 1000;
    this.lastTimestamp = nowMs;
    const maxStep = this.isSoftwareGl ? 0.25 : 0.05;
    const dt = Math.min(Math.max(rawDt, 0.001), maxStep);
    this.elapsedClock += dt;

    // Gentle crane jib swing
    if (this.craneJib) {
      this.craneJib.rotation.y = Math.sin(this.elapsedClock * 0.14) * 0.28 + 0.35;
    }

    // Welding workshop ambient sparks
    if (Math.random() < dt * 11) {
      this.spawnParticle(
        13.6,
        1.1,
        -1.2,
        (Math.random() - 0.5) * 3.2,
        Math.random() * 3.2 + 1.2,
        (Math.random() - 0.5) * 3.2,
        0xfde047,
        0.75,
        0.48
      );
    }

    let moving = false;

    if (this.phase === 'playing') {
      this.simTimeMs += dt * 1000;
      const totalMs = this.config.durationMinutes * 60000;
      if (this.simTimeMs >= totalMs) {
        this.finishGame();
      }

      if (!this.modal && this.phase === 'playing') {
        const ix =
          (this.keysPressed.has('d') || this.keysPressed.has('arrowright') ? 1 : 0) -
          (this.keysPressed.has('a') || this.keysPressed.has('arrowleft') ? 1 : 0) +
          this.joyX;
        const iz =
          (this.keysPressed.has('s') || this.keysPressed.has('arrowdown') ? 1 : 0) -
          (this.keysPressed.has('w') || this.keysPressed.has('arrowup') ? 1 : 0) +
          this.joyZ;

        const len = Math.hypot(ix, iz);
        if (len > 0.1) {
          moving = true;
          const nx = len > 1 ? ix / len : ix;
          const nz = len > 1 ? iz / len : iz;
          const speed = 6.6;
          this.playerRig.group.position.x = THREE.MathUtils.clamp(
            this.playerRig.group.position.x + nx * speed * dt,
            -25,
            25
          );
          this.playerRig.group.position.z = THREE.MathUtils.clamp(
            this.playerRig.group.position.z + nz * speed * dt,
            -15,
            21
          );
          const targetRot = Math.atan2(nx, nz);
          const diff = Math.atan2(
            Math.sin(targetRot - this.playerRig.group.rotation.y),
            Math.cos(targetRot - this.playerRig.group.rotation.y)
          );
          this.playerRig.group.rotation.y += diff * Math.min(1, dt * 14);
          this.walkPhase += dt * 12;
        }
      }

      if (moving) {
        this.playerRig.animateWalk(this.walkPhase, 0.72);
        this.dustTimer += dt;
        this.stepSoundTimer += dt;
        if (this.dustTimer > 0.14) {
          this.dustTimer = 0;
          this.spawnParticle(
            this.playerRig.group.position.x + (Math.random() - 0.5) * 0.3,
            0.12,
            this.playerRig.group.position.z + (Math.random() - 0.5) * 0.3,
            (Math.random() - 0.5) * 0.4,
            0.7,
            (Math.random() - 0.5) * 0.4,
            0xd6c7ab,
            0.9,
            0.55,
            0.2
          );
        }
        if (this.stepSoundTimer > 0.28) {
          this.stepSoundTimer = 0;
          sound.step();
        }
      } else {
        this.playerRig.animateWalk(0, 0);
      }

      const nextZone = this.getZoneAtPlayer();
      if (nextZone !== this.nearZone) {
        this.nearZone = nextZone;
        this.emitHud(true);
      }

      const nearMandorNow =
        this.playerRig.group.position.distanceTo(this.mandorRig.group.position) < 4.5;
      if (nearMandorNow && !this.nearMandor) {
        const advice = this.activeProject
          ? PROJECTS[this.activeProject.t].hint
          : 'Rebut proyek di Rumah Lelang dulu, Mas. Besinya bisa dipotong atau dilas!';
        this.setMessage(`Mandor: “${advice}”`, 'info');
        this.emitHud(true);
      }
      this.nearMandor = nearMandorNow;

      this.updateBots(dt);
    } else if (this.phase === 'title') {
      this.playerRig.animateWalk(0, 0);
    }

    // NPC idle & facing player
    const playerPos = this.playerRig.group.position;
    [this.mandorRig, this.lelangRig, this.lasRig, this.pasarRig].forEach((npc) => {
      this.faceTarget(npc, playerPos, dt);
    });
    this.mandorRig.bodyGroup.position.y = Math.sin(this.elapsedClock * 2.1) * 0.02;
    this.lasRig.rightArm.rotation.x = Math.sin(this.elapsedClock * 4.5) * 0.22;

    // Flying steel beams animation
    this.flyingBeams.forEach((fb) => {
      fb.t += dt;
      const k = THREE.MathUtils.clamp(fb.t / 0.78, 0, 1);
      const ease = 1 - Math.pow(1 - k, 3);
      fb.mesh.position.lerpVectors(fb.from, fb.to, ease);
      fb.mesh.position.y += Math.sin(k * Math.PI) * 2.2;
    });

    // Finished structure pop-in
    if (this.builtPopGroup) {
      this.builtPopTime += dt;
      const k = Math.min(1, this.builtPopTime / 0.65) - 1;
      const s = Math.max(0.01, 1 + 2.70158 * k * k * k + 1.70158 * k * k);
      this.builtPopGroup.scale.setScalar(s);
    }

    // Shockwave ring
    if (this.shockRingTime >= 0) {
      this.shockRingTime += dt;
      const k = this.shockRingTime / 1.1;
      this.shockRing.scale.setScalar(1 + k * 9.5);
      (this.shockRing.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.85 * (1 - k));
      if (k >= 1) {
        this.shockRing.visible = false;
        this.shockRingTime = -1;
      }
    }

    // Update Pooled Particles (Zero GC)
    let dirtyParticles = false;
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirtyParticles = true;
      p.life -= dt;
      if (p.life <= 0 || p.y < 0) {
        p.active = false;
        this.scratchDummy.position.set(0, -100, 0);
        this.scratchDummy.scale.setScalar(0.001);
        this.scratchDummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, this.scratchDummy.matrix);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const fade = THREE.MathUtils.clamp(p.life / p.maxLife, 0, 1);
      this.scratchDummy.position.set(p.x, p.y, p.z);
      this.scratchDummy.rotation.set(p.life * 6, p.life * 8, 0);
      this.scratchDummy.scale.setScalar(p.scale * fade);
      this.scratchDummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.scratchDummy.matrix);
      this.scratchColor.setRGB(p.r, p.g, p.b);
      this.particleMesh.setColorAt(i, this.scratchColor);
    }
    if (dirtyParticles) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }

    // Camera choreography (Title orbit tour vs Smooth Gameplay follow)
    if (this.phase === 'title') {
      const angle = this.elapsedClock * 0.14;
      const radius = 25;
      this.scratchVecA.set(Math.cos(angle) * radius, 13.5, Math.sin(angle) * radius + 2);
      this.camera.position.lerp(this.scratchVecA, 1 - Math.exp(-3.5 * dt));
      this.scratchVecB.set(0, 2.2, -2.5);
      this.camera.lookAt(this.scratchVecB);
    } else {
      const damp = 1 - Math.exp(-6.5 * dt);
      this.scratchVecA.set(playerPos.x + 5.2, 8.8, playerPos.z + 9.4);
      this.camera.position.lerp(this.scratchVecA, damp);

      if (this.cameraShake > 0.001) {
        const trauma = this.cameraShake * this.cameraShake;
        this.camera.position.x += (Math.random() - 0.5) * trauma * 0.9;
        this.camera.position.y += (Math.random() - 0.5) * trauma * 0.7;
        this.cameraShake = Math.max(0, this.cameraShake - dt * 1.4);
      }

      this.scratchVecB.set(playerPos.x, 1.35, playerPos.z - 0.8);
      this.camera.lookAt(this.scratchVecB);

      const targetFov = moving ? 55 : 52;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
        this.camera.updateProjectionMatrix();
      }
    }

    // Move directional shadow anchor with player
    this.sunLight.target.position.set(playerPos.x, 0, playerPos.z);
    this.sunLight.position.set(playerPos.x + 18, 26, playerPos.z + 14);

    if (!this.contextLost) {
      this.renderer.render(this.scene, this.camera);
    }

    // Throttle periodic HUD updates to ~4Hz (timer / auction countdown)
    if (nowMs - this.lastHudEmit > 250 && this.phase === 'playing') {
      this.emitHud(false);
    }

    this.scheduleNextFrame();
  };

  private startLoop() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.tick(performance.now());
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private scheduleNextFrame() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync && gl.deleteSync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(() => this.tick(performance.now()), 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private emitHud(force: boolean) {
    const now = performance.now();
    if (!force && now - this.lastHudEmit < 240) return;
    this.lastHudEmit = now;

    const totalMs = this.config.durationMinutes * 60000;
    const remainingSec = Math.max(0, Math.ceil((totalMs - this.simTimeMs) / 1000));
    const slot = getAuctionWindowSlot(this.simTimeMs);
    const nextRotateMs = (slot + 1) * AUCTION_ROTATE_MS;
    const auctionRefreshSec = Math.max(1, Math.ceil((nextRotateMs - this.simTimeMs) / 1000));
    const auctionCards = getVisibleAuctionCards(
      this.deck,
      slot,
      (id) => this.getCardOwner(id) !== null
    );
    const flCooldownSec = Math.max(
      0,
      Math.ceil((this.flAtMs + FREELANCE_COOLDOWN_MS - this.simTimeMs) / 1000)
    );

    const standings: PlayerStandingRow[] = [
      {
        id: 'me',
        name: 'Kamu',
        money: this.money,
        fl: this.fl,
        dn: this.dn,
        inv: [...this.inv],
        isMe: true,
      },
      ...this.bots.map((b) => ({
        id: b.id,
        name: b.name,
        money: b.money,
        fl: b.fl,
        dn: b.dn,
        inv: [...b.inv],
        isMe: false,
      })),
    ].sort((a, b) => b.money - a.money);

    this.onHudChange({
      phase: this.phase,
      config: { ...this.config },
      money: this.money,
      err: this.err,
      fl: this.fl,
      flCooldownSec,
      dn: this.dn,
      inv: [...this.inv],
      selectedIndices: [...this.selectedIndices],
      activeProject: this.activeProject ? { ...this.activeProject } : null,
      nearZone: this.nearZone,
      busy: this.busy,
      message: this.message,
      messageTone: this.messageTone,
      remainingSec,
      auctionCards,
      auctionRefreshSec,
      marketStock: [...this.marketStock],
      standings,
      modal: this.modal,
      muted: sound.muted,
      payoutFlash: this.payoutFlash,
      finalSummary: this.finalSummary,
    });
  }

  private handleResize = () => {
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth);
    const h = Math.max(1, rect.height || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (!this.contextLost) {
      this.renderer.render(this.scene, this.camera);
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

    const k = e.key.toLowerCase();

    if (this.phase === 'title' && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      this.startGame();
      return;
    }

    if (k === 'm') {
      e.preventDefault();
      this.toggleMute();
      return;
    }

    if (e.key === 'Escape' || k === 'p') {
      if (this.modal) {
        e.preventDefault();
        this.closeModal();
        return;
      }
      if (this.phase === 'playing') {
        e.preventDefault();
        this.pauseGame();
        return;
      }
      if (this.phase === 'paused') {
        e.preventDefault();
        this.resumeGame();
        return;
      }
    }

    if (this.phase === 'playing' && !this.modal) {
      if (e.key === ' ' || e.key === 'Enter' || k === 'e') {
        if (this.nearZone && !this.busy) {
          e.preventDefault();
          this.triggerNearZoneAction();
          return;
        }
      }
      if (k >= '1' && k <= '8') {
        const idx = Number(k) - 1;
        if (idx < this.inv.length) {
          this.toggleRodSelection(idx);
          return;
        }
      }
    }

    this.keysPressed.add(k);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keysPressed.delete(e.key.toLowerCase());
  };

  private clearInputs = () => {
    this.keysPressed.clear();
    this.joyX = 0;
    this.joyZ = 0;
  };

  private handleVisibility = () => {
    if (document.hidden) {
      this.clearInputs();
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.clearBuildSequence();
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.clearInputs);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => m.dispose());
      }
    });
    this.textures.dispose();
    this.pmremEnv.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
