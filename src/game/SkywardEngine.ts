import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soundEngine } from './audio';
import {
  BirdRig,
  StormCloudRig,
  TreeRig,
  UpdraftRig,
  createAncientOakTree,
  createCardinalBird,
  createFluffyCloud,
  createGoldenBerry,
  createMeadowAndSkyProps,
  createMilestoneArch,
  createShieldFeather,
  createStormCloud,
  createUpdraftColumn,
} from './models';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import { CameraMode, FloatingPopup, GameState, HudSnapshot, PALETTE } from './types';

const METERS_PER_UNIT = 4.0;
const HORIZ_BOUND = 9.8;
const WRAP_BOUND = 10.6;
const BEST_STORAGE_KEY = 'skyward_perch_best_alt';

// Module-scope reusable math objects (zero GC in render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();
const _colorC = new THREE.Color();
const _dummy = new THREE.Object3D();

interface CloudEntity {
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  speed: number;
  scale: number;
  isBounce: boolean;
  bounceCooldown: number;
}

interface BerryEntity {
  mesh: THREE.Group;
  x: number;
  y: number;
  bobOffset: number;
  collected: boolean;
}

interface ShieldPickupEntity {
  mesh: THREE.Group;
  x: number;
  y: number;
  bobOffset: number;
  collected: boolean;
}

interface UpdraftEntity {
  rig: UpdraftRig;
  x: number;
  y: number;
  soundCooldown: number;
}

interface StormEntity {
  rig: StormCloudRig;
  x: number;
  y: number;
  vx: number;
  flashTimer: number;
}

interface MilestoneEntity {
  meters: number;
  label: string;
  mesh: THREE.Group;
  y: number;
  reached: boolean;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

interface WorldPopup {
  id: number;
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface SkywardEngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onPopupsUpdate: (popups: FloatingPopup[]) => void;
  onWebglError: (message: string) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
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

export class SkywardEngine {
  private container: HTMLElement;
  private callbacks: SkywardEngineCallbacks;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private textures!: ProceduralTextureSet;

  private isSoftwareGl = false;
  private prefersReducedMotion = false;
  private contextLost = false;

  private frameId = 0;
  private timeoutId = 0;
  private destroyed = false;
  private lastTs = 0;
  private worldTime = 0;

  // Scene Actors & Props
  private treeRig!: TreeRig;
  private birdRig!: BirdRig;
  private sunGroup!: THREE.Group;
  private sunBeams!: THREE.Group;
  private motes!: THREE.Points;
  private stars!: THREE.Points;
  private groundGroup!: THREE.Group;
  private worldEntitiesGroup = new THREE.Group();

  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;

  // Particle InstancedMesh Pool
  private readonly maxParticles = 120;
  private particleMesh!: THREE.InstancedMesh;
  private particles: Particle[] = [];

  // Dynamic Entities
  private clouds: CloudEntity[] = [];
  private berries: BerryEntity[] = [];
  private shieldPickups: ShieldPickupEntity[] = [];
  private updrafts: UpdraftEntity[] = [];
  private storms: StormEntity[] = [];
  private milestones: MilestoneEntity[] = [];
  private popups: WorldPopup[] = [];
  private popupSeq = 1;

  // Game State
  private state: GameState = 'perched';
  private cameraMode: CameraMode = 'diorama';
  private perchWorld = new THREE.Vector3();
  private birdPos = new THREE.Vector3();
  private birdVel = new THREE.Vector3();
  private birdFacingRight = true;
  private birdYaw = 0;
  private birdPitch = 0;
  private birdBank = 0;
  private wingPhase = 0;
  private flapTimer = 0;
  private diveActive = false;
  private invulnTimer = 0;

  private maxAltUnits = 0;
  private currentAltMeters = 0;
  private currentMultiplier = 1;
  private totalScore = 0;
  private bestAltitude = 0;
  private berriesCollected = 0;
  private berryStreak = 0;
  private streakTimer = 0;
  private hasShield = false;
  private gameoverReason = '';
  private isNewBest = false;
  private milestoneBanner: string | null = null;
  private milestoneBannerTimer = 0;

  private highestSpawnY = 0;
  private camHighestY = 5.2;
  private fovPulse = 0;
  private shakeIntensity = 0;

  // Input State
  private keys = {
    left: false,
    right: false,
    down: false,
  };
  private steerPointerX = 0; // -1..1 for touch drag steering

  private lastHudPush = 0;

  constructor(container: HTMLElement, callbacks: SkywardEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    try {
      const saved = localStorage.getItem(BEST_STORAGE_KEY);
      if (saved) this.bestAltitude = parseInt(saved, 10) || 0;
    } catch {
      this.bestAltitude = 0;
    }

    this.prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    this.initScene();
    this.bindEvents();
    this.resetGame();
    this.pushHud(true);

    this.lastTs = performance.now();
    this.tick();
  }

  private initScene(): void {
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });

    const width = Math.max(320, this.container.clientWidth || window.innerWidth);
    const height = Math.max(480, this.container.clientHeight || window.innerHeight);

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PALETTE.skyMid);
    this.scene.fog = new THREE.FogExp2(PALETTE.skyMid, 0.011);

    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 220);
    this.camera.position.set(1.6, 5.2, 13.5);
    this.camera.lookAt(0.4, 4.6, 0);

    // Studio & Outdoor Environment Reflection
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // 3-Point Warm/Cool Outdoor Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0xd9eef5, 0x5c7c4e, 0.95);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1d6, 1.55);
    this.keyLight.position.set(14, 22, 12);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 65;
    this.keyLight.shadow.camera.left = -16;
    this.keyLight.shadow.camera.right = 16;
    this.keyLight.shadow.camera.top = 16;
    this.keyLight.shadow.camera.bottom = -16;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0xaad6e8, 0.55);
    this.rimLight.position.set(-12, 10, -10);
    this.scene.add(this.rimLight);

    // Procedural Textures & World Models
    const maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAnisotropy);

    const envProps = createMeadowAndSkyProps(this.textures);
    this.sunGroup = envProps.sunGroup;
    this.sunBeams = envProps.sunBeams;
    this.motes = envProps.motes;
    this.stars = envProps.stars;
    this.groundGroup = envProps.groundGroup;
    this.scene.add(
      this.groundGroup,
      this.sunGroup,
      this.motes,
      this.stars,
      this.worldEntitiesGroup,
    );

    // Hero Oak Tree placed on the left so Start Overlay on the right leaves it 100% clear
    this.treeRig = createAncientOakTree(this.textures);
    this.treeRig.group.position.set(-4.2, 0, 0);
    this.scene.add(this.treeRig.group);
    this.perchWorld.copy(this.treeRig.perchLocal).add(this.treeRig.group.position);

    // Hero 3D Cardinal Bird
    this.birdRig = createCardinalBird(this.textures);
    this.scene.add(this.birdRig.group);

    // Pre-allocated Particle Pool (InstancedMesh)
    const shardGeo = new THREE.OctahedronGeometry(0.11, 0);
    shardGeo.scale(1.6, 0.55, 0.7);
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.45,
      metalness: 0.1,
    });
    this.particleMesh = new THREE.InstancedMesh(
      shardGeo,
      shardMat,
      this.maxParticles,
    );
    this.particleMesh.frustumCulled = false;
    this.scene.add(this.particleMesh);

    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        life: 0,
        maxLife: 1,
        scale: 0,
        color: new THREE.Color(0xffffff),
      });
      _dummy.position.set(0, -999, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, _colorA.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.callbacks.onWebglError('3D graphics context paused. Restoring...');
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.callbacks.onWebglError('');
  };

  private handleResize = (): void => {
    if (this.destroyed) return;
    const width = Math.max(320, this.container.clientWidth || window.innerWidth);
    const height = Math.max(480, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      if (this.state === 'gameover') {
        this.resetGame();
        this.flap();
      } else {
        this.flap();
      }
    }
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = true;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      if (!this.diveActive && this.state === 'flying') {
        soundEngine.playDive();
      }
      this.keys.down = true;
      this.diveActive = true;
    }
    if (e.code === 'KeyC') {
      this.toggleCameraMode();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = false;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      this.keys.down = false;
      this.diveActive = false;
    }
  };

  private pointerDownActive = false;
  private pointerStartX = 0;

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownActive = true;
    this.pointerStartX = e.clientX;
    this.steerPointerX = 0;
    this.flap();
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.pointerDownActive || this.state !== 'flying') return;
    const dx = e.clientX - this.pointerStartX;
    this.steerPointerX = THREE.MathUtils.clamp(dx / 90, -1, 1);
  };

  private handlePointerUp = (): void => {
    this.pointerDownActive = false;
    this.steerPointerX = 0;
  };

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.pushHud(true);
  }

  public toggleCameraMode(): void {
    this.cameraMode = this.cameraMode === 'diorama' ? 'chase' : 'diorama';
    this.pushHud(true);
  }

  public getMultiplier(meters: number): number {
    if (meters >= 700) return 8;
    if (meters >= 450) return 5;
    if (meters >= 250) return 3;
    if (meters >= 100) return 2;
    return 1;
  }

  public getLayerInfo(meters: number): { name: string; color: string } {
    if (meters >= 700) return { name: 'Aurora Zenith', color: '#E09F3E' };
    if (meters >= 450) return { name: 'Stratosphere', color: '#004548' };
    if (meters >= 250) return { name: 'High Cirrus', color: '#3A7CA5' };
    if (meters >= 100) return { name: 'Cumulus Drift', color: '#5A8F5E' };
    if (meters > 5) return { name: 'Open Sky', color: '#8DD5D9' };
    return { name: 'Canopy Perch', color: '#36693C' };
  }

  private clearWorldEntities(): void {
    while (this.worldEntitiesGroup.children.length > 0) {
      const child = this.worldEntitiesGroup.children[0];
      this.worldEntitiesGroup.remove(child);
    }
    this.clouds = [];
    this.berries = [];
    this.shieldPickups = [];
    this.updrafts = [];
    this.storms = [];
    this.milestones = [];
    this.popups = [];
    this.callbacks.onPopupsUpdate([]);
  }

  public resetGame(): void {
    this.clearWorldEntities();

    this.state = 'perched';
    this.birdPos.copy(this.perchWorld);
    this.birdVel.set(0, 0, 0);
    this.birdFacingRight = true;
    this.birdYaw = 0;
    this.birdPitch = 0;
    this.birdBank = 0;
    this.wingPhase = 0;
    this.flapTimer = 0;
    this.diveActive = false;
    this.invulnTimer = 0;

    this.maxAltUnits = 0;
    this.currentAltMeters = 0;
    this.currentMultiplier = 1;
    this.totalScore = 0;
    this.berriesCollected = 0;
    this.berryStreak = 0;
    this.streakTimer = 0;
    this.hasShield = false;
    this.gameoverReason = '';
    this.isNewBest = false;
    this.milestoneBanner = null;
    this.milestoneBannerTimer = 0;
    this.fovPulse = 0;
    this.shakeIntensity = 0;

    this.camHighestY = 5.2;
    this.birdRig.shieldAura.visible = false;
    this.birdRig.legsGroup.visible = true;

    // Initial scenic foreground/background clouds matching Stitch sketch
    this.spawnCloud(-2.4, 9.6, -5.5, 0.92, 0.45, false);
    this.spawnCloud(4.2, 8.8, -6.5, 0.85, -0.35, false);
    this.spawnCloud(1.5, 13.5, -3.5, 1.05, 0.55, false);
    this.spawnCloud(6.2, 16.2, -7.2, 0.9, -0.4, false);

    // Spawn 3D Milestone Arches
    const milestoneDefs = [
      { m: 100, label: '100 m • 2x Multiplier' },
      { m: 250, label: '250 m • 3x Multiplier' },
      { m: 450, label: '450 m • 5x Multiplier' },
      { m: 700, label: '700 m • 8x Multiplier' },
    ];
    for (const def of milestoneDefs) {
      const y = this.perchWorld.y + def.m / METERS_PER_UNIT;
      const mesh = createMilestoneArch(def.label);
      mesh.position.set(0, y, 0);
      this.worldEntitiesGroup.add(mesh);
      this.milestones.push({
        meters: def.m,
        label: def.label,
        mesh,
        y,
        reached: false,
      });
    }

    this.highestSpawnY = 10.5;
    this.spawnSkyBand(this.highestSpawnY, this.highestSpawnY + 46);

    this.syncBirdTransform(0);
    this.updateAtmosphere(0);
    this.pushHud(true);
  }

  private spawnCloud(
    x: number,
    y: number,
    z: number,
    scale: number,
    speed: number,
    isBounce: boolean,
  ): void {
    const mesh = createFluffyCloud(isBounce);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(scale);
    this.worldEntitiesGroup.add(mesh);
    this.clouds.push({
      mesh,
      x,
      y,
      z,
      speed,
      scale,
      isBounce,
      bounceCooldown: 0,
    });
  }

  private spawnSkyBand(fromY: number, toY: number): void {
    for (let y = fromY; y < toY; y += 3.6) {
      const altMeters = (y - this.perchWorld.y) * METERS_PER_UNIT;

      // Decorative depth parallax clouds
      const bgZ = -3.5 - Math.random() * 10;
      this.spawnCloud(
        (Math.random() - 0.5) * 24,
        y + Math.random() * 1.6,
        bgZ,
        0.75 + Math.random() * 0.75,
        (Math.random() > 0.5 ? 1 : -1) * (0.35 + Math.random() * 0.65),
        false,
      );

      // Occasional Golden-rimmed Bouncy Cumulus Cushion on Z=0 gameplay lane
      if (altMeters > 35 && Math.random() < 0.24) {
        this.spawnCloud(
          (Math.random() - 0.5) * 14,
          y + 0.6,
          0,
          0.95,
          (Math.random() > 0.5 ? 1 : -1) * (0.4 + Math.random() * 0.45),
          true,
        );
      }

      // Golden Berry Collectible
      if (Math.random() < 0.76) {
        const bx = (Math.random() - 0.5) * 15.5;
        const by = y + 1.2;
        const mesh = createGoldenBerry();
        mesh.position.set(bx, by, 0);
        this.worldEntitiesGroup.add(mesh);
        this.berries.push({
          mesh,
          x: bx,
          y: by,
          bobOffset: Math.random() * Math.PI * 2,
          collected: false,
        });
      }

      // Sage Wind Updraft Column
      if (Math.random() < 0.44) {
        const ux = (Math.random() - 0.5) * 14.5;
        const uy = y + 0.9;
        const rig = createUpdraftColumn();
        rig.group.position.set(ux, uy, 0);
        this.worldEntitiesGroup.add(rig.group);
        this.updrafts.push({
          rig,
          x: ux,
          y: uy,
          soundCooldown: 0,
        });
      }

      // Rare Shield Feather Relic (above 75m)
      if (altMeters > 75 && Math.random() < 0.11) {
        const sx = (Math.random() - 0.5) * 13;
        const sy = y + 2.1;
        const mesh = createShieldFeather();
        mesh.position.set(sx, sy, 0);
        this.worldEntitiesGroup.add(mesh);
        this.shieldPickups.push({
          mesh,
          x: sx,
          y: sy,
          bobOffset: Math.random() * Math.PI * 2,
          collected: false,
        });
      }

      // Storm Cloud Hazard (starts above initial launch zone, scales gently with altitude)
      const stormChance = Math.min(0.68, 0.38 + altMeters / 1200);
      if (altMeters > 28 && Math.random() < stormChance) {
        const stX = (Math.random() - 0.5) * 14;
        const stY = y + 2.3;
        const rig = createStormCloud();
        rig.group.position.set(stX, stY, 0);
        this.worldEntitiesGroup.add(rig.group);
        const speedScale = 1 + Math.min(0.9, altMeters / 600);
        this.storms.push({
          rig,
          x: stX,
          y: stY,
          vx: (Math.random() > 0.5 ? 1 : -1) * (1.2 + Math.random() * 1.4) * speedScale,
          flashTimer: Math.random() * 3,
        });
      }
    }
    this.highestSpawnY = toY;
  }

  public flap(): void {
    if (this.state === 'gameover') return;

    if (this.state === 'perched') {
      this.state = 'flying';
      this.birdRig.legsGroup.visible = false;
      this.birdVel.set(3.2, 12.2, 0);
      this.flapTimer = 0.28;
      this.emitBurst(this.birdPos.x, this.birdPos.y - 0.2, 0, 12, 0x9b2c2c);
      soundEngine.playFlap();
      this.pushHud(true);
      return;
    }

    this.birdVel.y = 11.4;
    this.flapTimer = 0.24;
    this.diveActive = false;
    this.emitBurst(this.birdPos.x - 0.2, this.birdPos.y - 0.2, 0, 6, 0xffdad7);
    soundEngine.playFlap();
  }

  private emitBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    hexColor: number,
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.maxParticles && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.z = z;
        const angle = Math.random() * Math.PI * 2;
        const spd = 1.6 + Math.random() * 3.8;
        p.vx = Math.cos(angle) * spd;
        p.vy = Math.sin(angle) * spd + 1.2;
        p.vz = (Math.random() - 0.5) * 2.4;
        p.rx = Math.random() * Math.PI;
        p.ry = Math.random() * Math.PI;
        p.maxLife = 0.45 + Math.random() * 0.35;
        p.life = p.maxLife;
        p.scale = 0.8 + Math.random() * 0.9;
        p.color.setHex(hexColor);
        spawned++;
      }
    }
  }

  private addWorldPopup(
    x: number,
    y: number,
    text: string,
    color: string,
  ): void {
    this.popups.push({
      id: this.popupSeq++,
      x,
      y,
      z: 0.4,
      text,
      color,
      life: 0.95,
      maxLife: 0.95,
    });
  }

  private saveBest(alt: number): boolean {
    if (alt > this.bestAltitude) {
      this.bestAltitude = alt;
      try {
        localStorage.setItem(BEST_STORAGE_KEY, String(this.bestAltitude));
      } catch {
        // Ignore storage write failure
      }
      return true;
    }
    return false;
  }

  private triggerGameOver(reason: string): void {
    if (this.state === 'gameover') return;
    this.state = 'gameover';
    this.gameoverReason = reason;
    this.isNewBest = this.saveBest(this.currentAltMeters);
    this.shakeIntensity = this.prefersReducedMotion ? 0 : 0.35;
    soundEngine.playHit();
    this.pushHud(true);
  }

  private tick = (): void => {
    if (this.destroyed) return;

    const now = performance.now();
    const dt = Math.min(0.033, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;
    this.worldTime += dt;

    if (!this.contextLost) {
      this.updateSimulation(dt);
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.timeoutId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.destroyed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.timeoutId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.timeoutId = window.setTimeout(cb, 80);
      }
    };
    this.timeoutId = window.setTimeout(poll, 5);
  }

  private updateSimulation(dt: number): void {
    // 1. Animate decorative & bounce clouds
    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x > 14) c.x = -14;
      if (c.x < -14) c.x = 14;
      c.mesh.position.x = c.x;
      if (c.bounceCooldown > 0) c.bounceCooldown -= dt;
    }

    // 2. Animate berries & shield feathers
    for (const b of this.berries) {
      if (!b.collected) {
        b.mesh.position.y =
          b.y + Math.sin(this.worldTime * 3.6 + b.bobOffset) * 0.18;
        b.mesh.rotation.y += dt * 1.9;
      }
    }
    for (const sp of this.shieldPickups) {
      if (!sp.collected) {
        sp.mesh.position.y =
          sp.y + Math.sin(this.worldTime * 3.2 + sp.bobOffset) * 0.2;
        sp.mesh.rotation.y += dt * 2.4;
      }
    }

    // 3. Animate updraft helices
    for (const u of this.updrafts) {
      u.rig.helixA.rotation.y += dt * 3.4;
      u.rig.helixB.rotation.y += dt * 3.4;
      const pulse = 1 + Math.sin(this.worldTime * 4.5 + u.x) * 0.08;
      u.rig.ring.scale.setScalar(pulse);
      if (u.soundCooldown > 0) u.soundCooldown -= dt;
    }

    // 4. Animate storms
    for (const s of this.storms) {
      s.x += s.vx * dt;
      if (s.x < -8.6 || s.x > 8.6) s.vx *= -1;
      s.rig.group.position.x = s.x;

      // Subtle rain loop + occasional lightning flicker
      s.rig.rain.position.y = -((this.worldTime * 2.8) % 0.45);
      s.flashTimer -= dt;
      if (s.flashTimer <= 0) {
        s.flashTimer = 1.6 + Math.random() * 2.8;
      }
      const flashActive = s.flashTimer < 0.14;
      const boltMat = s.rig.lightning.material as THREE.MeshStandardMaterial;
      boltMat.emissiveIntensity = flashActive ? 2.2 : 0.85;
    }

    // 5. Flight Physics
    if (this.state === 'flying') {
      if (this.invulnTimer > 0) this.invulnTimer -= dt;
      if (this.streakTimer > 0) {
        this.streakTimer -= dt;
        if (this.streakTimer <= 0) this.berryStreak = 0;
      }
      if (this.milestoneBannerTimer > 0) {
        this.milestoneBannerTimer -= dt;
        if (this.milestoneBannerTimer <= 0) this.milestoneBanner = null;
      }

      // Horizontal steering (Keyboard + Touch Drag)
      const maxSteer = 9.2;
      const steerInput =
        (this.keys.right ? 1 : 0) -
        (this.keys.left ? 1 : 0) +
        this.steerPointerX;

      if (Math.abs(steerInput) > 0.05) {
        const clamped = THREE.MathUtils.clamp(steerInput, -1, 1);
        this.birdVel.x = THREE.MathUtils.damp(
          this.birdVel.x,
          clamped * maxSteer,
          7.5,
          dt,
        );
        this.birdFacingRight = clamped >= 0;
      } else {
        this.birdVel.x = THREE.MathUtils.damp(this.birdVel.x, 0, 3.8, dt);
      }

      // High-altitude gentle crosswind above 220m
      if (this.currentAltMeters >= 220) {
        const breeze = Math.sin(this.worldTime * 0.7) * 1.1;
        this.birdVel.x += breeze * dt;
      }

      // Gravity & Dive Tuck
      const gravity = this.diveActive ? -36.0 : -23.5;
      this.birdVel.y = Math.max(-16.0, this.birdVel.y + gravity * dt);

      this.birdPos.x += this.birdVel.x * dt;
      this.birdPos.y += this.birdVel.y * dt;

      // Seamless Horizontal Wrap
      if (this.birdPos.x < -WRAP_BOUND) this.birdPos.x = WRAP_BOUND;
      if (this.birdPos.x > WRAP_BOUND) this.birdPos.x = -WRAP_BOUND;

      // Keep bird inside lateral gameplay bounds visually
      if (Math.abs(this.birdPos.x) > HORIZ_BOUND && Math.abs(this.birdVel.x) < 0.5) {
        this.birdPos.x = THREE.MathUtils.clamp(
          this.birdPos.x,
          -HORIZ_BOUND,
          HORIZ_BOUND,
        );
      }

      // Wing speed
      if (this.flapTimer > 0) {
        this.flapTimer -= dt;
        this.wingPhase += 28 * dt;
      } else if (this.diveActive) {
        this.wingPhase = 0.2;
      } else {
        this.wingPhase += 10 * dt;
      }

      // Altitude & Score Progression
      const altUnits = Math.max(0, this.birdPos.y - this.perchWorld.y);
      if (altUnits > this.maxAltUnits) {
        const deltaMeters = (altUnits - this.maxAltUnits) * METERS_PER_UNIT;
        this.maxAltUnits = altUnits;
        this.currentAltMeters = Math.floor(this.maxAltUnits * METERS_PER_UNIT);
        this.currentMultiplier = this.getMultiplier(this.currentAltMeters);
        this.totalScore = Math.floor(
          this.totalScore + deltaMeters * 10 * this.currentMultiplier,
        );
      }

      // Spawn new sky bands ahead
      if (this.birdPos.y + 34 > this.highestSpawnY) {
        this.spawnSkyBand(this.highestSpawnY, this.highestSpawnY + 42);
      }

      // Check Milestone Arches
      for (const ms of this.milestones) {
        if (!ms.reached && this.birdPos.y >= ms.y) {
          ms.reached = true;
          this.milestoneBanner = ms.label;
          this.milestoneBannerTimer = 2.4;
          const bonus = 150 * this.currentMultiplier;
          this.totalScore += bonus;
          this.emitBurst(this.birdPos.x, this.birdPos.y, 0, 18, 0x8dd5d9);
          this.addWorldPopup(
            this.birdPos.x,
            this.birdPos.y + 1.0,
            `${ms.meters}m! +${bonus}`,
            '#004548',
          );
          soundEngine.playMilestone();
        }
      }

      // Check Sage Updrafts
      for (const u of this.updrafts) {
        if (
          Math.abs(this.birdPos.x - u.x) < 1.15 &&
          Math.abs(this.birdPos.y - u.y) < 1.8
        ) {
          this.birdVel.y = Math.max(this.birdVel.y, 15.8);
          this.fovPulse = this.prefersReducedMotion ? 0 : 6.5;
          if (u.soundCooldown <= 0) {
            u.soundCooldown = 0.6;
            this.addWorldPopup(this.birdPos.x, this.birdPos.y + 0.9, 'Updraft!', '#36693C');
            this.emitBurst(this.birdPos.x, this.birdPos.y - 0.3, 0, 10, 0x8ec690);
            soundEngine.playUpdraft();
          }
        }
      }

      // Check Golden-Rimmed Bounce Clouds
      for (const c of this.clouds) {
        if (
          c.isBounce &&
          c.bounceCooldown <= 0 &&
          this.birdVel.y < 2.0 &&
          Math.abs(this.birdPos.x - c.x) < 1.65 &&
          Math.abs(this.birdPos.y - (c.y + 0.45)) < 0.72
        ) {
          c.bounceCooldown = 0.45;
          this.birdVel.y = 13.0;
          this.flapTimer = 0.25;
          this.emitBurst(c.x, c.y + 0.4, 0, 10, 0xfff8e6);
          this.addWorldPopup(c.x, c.y + 1.0, 'Cloud Bounce!', '#004548');
          soundEngine.playCloudBounce();
        }
      }

      // Check Golden Berries
      for (const b of this.berries) {
        if (!b.collected) {
          const distSq =
            (this.birdPos.x - b.x) * (this.birdPos.x - b.x) +
            (this.birdPos.y - b.y) * (this.birdPos.y - b.y);
          if (distSq < 1.05 * 1.05) {
            b.collected = true;
            b.mesh.visible = false;
            this.berriesCollected++;
            this.berryStreak++;
            this.streakTimer = 4.6;
            const streakBonus = this.berryStreak > 1 ? (this.berryStreak - 1) * 25 : 0;
            const pts = 50 * this.currentMultiplier + streakBonus;
            this.totalScore += pts;
            this.emitBurst(b.x, b.y, 0, 12, 0xe09f3e);
            const label =
              this.berryStreak > 1
                ? `+${pts} (${this.berryStreak}x)`
                : `+${pts} pts`;
            this.addWorldPopup(b.x, b.y + 0.7, label, '#B8761A');
            soundEngine.playBerry(this.berryStreak);
          }
        }
      }

      // Check Shield Feather Pickups
      for (const sp of this.shieldPickups) {
        if (!sp.collected) {
          const distSq =
            (this.birdPos.x - sp.x) * (this.birdPos.x - sp.x) +
            (this.birdPos.y - sp.y) * (this.birdPos.y - sp.y);
          if (distSq < 1.15 * 1.15) {
            sp.collected = true;
            sp.mesh.visible = false;
            this.hasShield = true;
            this.birdRig.shieldAura.visible = true;
            this.emitBurst(sp.x, sp.y, 0, 16, 0x62b56e);
            this.addWorldPopup(sp.x, sp.y + 0.8, 'Storm Shield!', '#36693C');
            soundEngine.playShieldGain();
          }
        }
      }

      // Check Storm Cloud Hazards
      if (this.invulnTimer <= 0) {
        for (const s of this.storms) {
          if (
            Math.abs(this.birdPos.x - s.x) < 1.48 &&
            Math.abs(this.birdPos.y - s.y) < 0.92
          ) {
            if (this.hasShield) {
              this.hasShield = false;
              this.birdRig.shieldAura.visible = false;
              this.invulnTimer = 1.4;
              this.birdVel.y = 11.8;
              this.shakeIntensity = this.prefersReducedMotion ? 0 : 0.22;
              this.emitBurst(this.birdPos.x, this.birdPos.y, 0, 22, 0xb4eeb5);
              this.addWorldPopup(
                this.birdPos.x,
                this.birdPos.y + 0.9,
                'Shield Saved!',
                '#36693C',
              );
              soundEngine.playShieldBreak();
              break;
            } else {
              this.emitBurst(this.birdPos.x, this.birdPos.y, 0, 20, 0x484741);
              this.triggerGameOver(
                `Caught in a drifting storm cloud at ${this.currentAltMeters} m.`,
              );
              break;
            }
          }
        }
      }

      // Check Fall Below Camera Floor
      const floorLimitY = Math.max(-1.0, this.camHighestY - 9.2);
      if (this.birdPos.y < floorLimitY) {
        this.triggerGameOver(
          `You glided back down from ${this.currentAltMeters} m.`,
        );
      }

      // Camera Highest Tracking
      const desiredCamY = this.birdPos.y + 1.2;
      if (desiredCamY > this.camHighestY) {
        this.camHighestY = THREE.MathUtils.damp(
          this.camHighestY,
          desiredCamY,
          6.5,
          dt,
        );
      }
    }

    // 6. Sync Bird Rig & Shield Aura
    this.syncBirdTransform(dt);

    // 7. Update Camera & Sky Atmosphere
    this.updateCamera(dt);
    this.updateAtmosphere(dt);

    // 8. Update Instanced Particles
    let particlesDirty = false;
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      particlesDirty = true;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 4.2 * dt;
      p.rx += 5.5 * dt;
      p.ry += 4.2 * dt;
      p.life -= dt;

      if (p.life <= 0) {
        p.active = false;
        _dummy.position.set(0, -999, 0);
        _dummy.scale.setScalar(0);
      } else {
        const s = p.scale * (p.life / p.maxLife);
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.rotation.set(p.rx, p.ry, 0);
        _dummy.scale.setScalar(s);
      }
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (particlesDirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }

    // 9. Update Floating 3D-to-Screen Popups
    if (this.popups.length > 0) {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      const projected: FloatingPopup[] = [];
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.y += 1.6 * dt;
        pop.life -= dt;
        if (pop.life <= 0) {
          this.popups.splice(i, 1);
          continue;
        }
        _vec3A.set(pop.x, pop.y, pop.z).project(this.camera);
        if (_vec3A.z < 1) {
          projected.push({
            id: pop.id,
            x: ((_vec3A.x + 1) * 0.5) * w,
            y: ((-_vec3A.y + 1) * 0.5) * h,
            text: pop.text,
            color: pop.color,
            opacity: Math.min(1, (pop.life / pop.maxLife) * 1.4),
          });
        }
      }
      this.callbacks.onPopupsUpdate(projected);
    }

    // 10. Periodic HUD push (15Hz during active flight)
    if (this.worldTime - this.lastHudPush > 0.065) {
      this.pushHud(false);
    }
  }

  private syncBirdTransform(dt: number): void {
    if (this.state === 'perched') {
      const bob = Math.sin(this.worldTime * 3.0) * 0.04;
      this.birdRig.group.position.set(
        this.perchWorld.x,
        this.perchWorld.y + bob,
        this.perchWorld.z,
      );
      this.birdRig.group.rotation.set(0, 0.12, 0.05);
      this.birdRig.leftWing.rotation.set(0, 0, 0);
      this.birdRig.rightWing.rotation.set(0, 0, 0);
      this.birdRig.leftWing.rotation.x = 0.2;
      this.birdRig.rightWing.rotation.x = -0.2;
      this.birdRig.tailGroup.rotation.z = Math.sin(this.worldTime * 2.2) * 0.06;
      return;
    }

    // Blink briefly during post-shield invulnerability
    if (this.invulnTimer > 0) {
      this.birdRig.group.visible = Math.floor(this.worldTime * 16) % 2 === 0;
    } else {
      this.birdRig.group.visible = true;
    }

    this.birdRig.group.position.copy(this.birdPos);

    // Target orientation
    const targetYaw =
      this.cameraMode === 'chase'
        ? Math.PI / 2 - THREE.MathUtils.clamp(this.birdVel.x * 0.08, -0.75, 0.75)
        : this.birdFacingRight
          ? 0
          : Math.PI;
    this.birdYaw = THREE.MathUtils.damp(this.birdYaw, targetYaw, 10, dt || 0.016);

    const targetPitch = this.diveActive
      ? -0.75
      : THREE.MathUtils.clamp(this.birdVel.y * 0.042, -0.55, 0.55);
    this.birdPitch = THREE.MathUtils.damp(
      this.birdPitch,
      targetPitch,
      10,
      dt || 0.016,
    );

    const targetBank = THREE.MathUtils.clamp(-this.birdVel.x * 0.06, -0.45, 0.45);
    this.birdBank = THREE.MathUtils.damp(this.birdBank, targetBank, 8, dt || 0.016);

    this.birdRig.group.rotation.order = 'YXZ';
    this.birdRig.group.rotation.y = this.birdYaw;
    this.birdRig.group.rotation.z = this.birdPitch;
    this.birdRig.group.rotation.x = this.birdBank;

    // Wing flap articulation
    const flapAmp = this.flapTimer > 0 ? 0.95 : this.diveActive ? 0.12 : 0.48;
    const flapAngle = Math.sin(this.wingPhase) * flapAmp;
    this.birdRig.leftWing.rotation.x = 0.25 + flapAngle;
    this.birdRig.rightWing.rotation.x = -0.25 - flapAngle;
    this.birdRig.tailGroup.rotation.z = -this.birdPitch * 0.45;

    if (this.birdRig.shieldAura.visible) {
      this.birdRig.shieldAura.rotation.y += (dt || 0.016) * 2.2;
      this.birdRig.shieldAura.rotation.x = Math.sin(this.worldTime * 2) * 0.25;
    }
  }

  private updateCamera(dt: number): void {
    let targetCamX = 1.6;
    let targetCamY = 5.2;
    let targetCamZ = 13.5;
    let lookX = 0.4;
    let lookY = 4.6;
    let lookZ = 0;

    if (this.state !== 'perched') {
      if (this.cameraMode === 'chase') {
        targetCamX = this.birdPos.x * 0.65;
        targetCamY = Math.max(2.6, this.camHighestY - 3.0);
        targetCamZ = 9.4;
        lookX = this.birdPos.x * 0.85;
        lookY = this.birdPos.y + 2.4;
        lookZ = -1.2;
      } else {
        targetCamX = this.birdPos.x * 0.28;
        targetCamY = this.camHighestY;
        targetCamZ = 14.8;
        lookX = this.birdPos.x * 0.22;
        lookY = this.camHighestY - 0.5;
        lookZ = 0;
      }
    }

    this.camera.position.x = THREE.MathUtils.damp(
      this.camera.position.x,
      targetCamX,
      5.5,
      dt,
    );
    this.camera.position.y = THREE.MathUtils.damp(
      this.camera.position.y,
      targetCamY,
      6.0,
      dt,
    );
    this.camera.position.z = THREE.MathUtils.damp(
      this.camera.position.z,
      targetCamZ,
      5.5,
      dt,
    );

    if (this.shakeIntensity > 0.005) {
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 8, dt);
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
    }

    _vec3B.set(lookX, lookY, lookZ);
    this.camera.lookAt(_vec3B);

    // Dynamic FOV boost on updrafts
    this.fovPulse = THREE.MathUtils.damp(this.fovPulse, 0, 4.5, dt);
    const targetFov = (this.cameraMode === 'chase' ? 54 : 46) + this.fovPulse;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private updateAtmosphere(dt: number): void {
    const t = THREE.MathUtils.clamp(this.currentAltMeters / 600, 0, 1);

    if (t < 0.35) {
      const k = t / 0.35;
      _colorA.set(PALETTE.skyMid);
      _colorB.set(PALETTE.skyHigh);
      _colorC.copy(_colorA).lerp(_colorB, k);
    } else if (t < 0.72) {
      const k = (t - 0.35) / 0.37;
      _colorA.set(PALETTE.skyHigh);
      _colorB.set(PALETTE.skyUpper);
      _colorC.copy(_colorA).lerp(_colorB, k);
    } else {
      const k = (t - 0.72) / 0.28;
      _colorA.set(PALETTE.skyUpper);
      _colorB.set(PALETTE.skyStratosphere);
      _colorC.copy(_colorA).lerp(_colorB, k);
    }

    (this.scene.background as THREE.Color).copy(_colorC);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(_colorC);
      this.scene.fog.density = 0.011 - t * 0.004;
    }

    // Keep Sun, Motes, Stars, and Key Light aligned smoothly with vertical altitude
    this.sunGroup.position.y = this.camera.position.y + 9.8 - t * 3.5;
    this.sunBeams.rotation.z = Math.sin(this.worldTime * 0.35) * 0.04;
    this.motes.position.y = this.camera.position.y - 10;
    this.motes.rotation.y += dt * 0.04;

    this.stars.position.y = this.camera.position.y + 4;
    const starMat = this.stars.material as THREE.PointsMaterial;
    starMat.opacity = THREE.MathUtils.smoothstep(this.currentAltMeters, 240, 520) * 0.88;

    this.keyLight.position.set(14, this.camera.position.y + 18, 12);
    this.keyLight.target.position.set(0, this.camera.position.y, 0);
  }

  private pushHud(force: boolean): void {
    if (!force && this.worldTime - this.lastHudPush < 0.06) return;
    this.lastHudPush = this.worldTime;
    const layer = this.getLayerInfo(this.currentAltMeters);
    this.callbacks.onHudUpdate({
      state: this.state,
      altitudeMeters: this.currentAltMeters,
      score: this.totalScore,
      multiplier: this.currentMultiplier,
      bestAltitude: this.bestAltitude,
      layerName: layer.name,
      layerColor: layer.color,
      berriesCollected: this.berriesCollected,
      berryStreak: this.berryStreak,
      hasShield: this.hasShield,
      cameraMode: this.cameraMode,
      gameoverReason: this.gameoverReason,
      isNewBest: this.isNewBest,
      milestoneBanner: this.milestoneBanner,
    });
  }

  public dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.timeoutId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          m?.dispose();
        }
      }
    });

    this.textures.dispose();
    this.envRT?.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
