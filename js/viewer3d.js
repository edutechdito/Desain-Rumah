// Engine 3D Prosedural (Three.js) — Sinkron real-time dengan model data 2D
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  getFloor,
  getWallEndpoints,
  getFloorElevation,
  getFloorStepHeight,
  getFloorBounds,
  getStairCorners,
  hasFloor2Content,
  DEFAULT_WALL_HEIGHT,
  DEFAULT_WALL_THICKNESS,
  SLAB_THICKNESS,
  pointInPolygon,
} from './model.js?v=20261226c';

export class Viewer3D {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.project = null;
    this.visibleFloorMode = 'all'; // 'all' | '1' | '2'
    this.showRoof = true;
    this.walkthroughActive = false;
    this.externalUpdate = null;

    this.textures = {};
    this.doorAnimList = []; // { opening, floorNum, pivot, pivot2, type, worldX, worldZ, width, angle, targetAngle }
    this.fanRotors = [];
    this.studioMode = false;
    this.raycaster = new THREE.Raycaster();
    this.pointerDownPos = null;

    this.initScene();
    this.bindEvents();
    this.resize();
    this.animate();
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#bae6fd');
    this.scene.fog = new THREE.Fog('#bae6fd', 42, 120);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(52, w / h, 0.08, 220);
    this.camera.position.set(16, 13, 21);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minDistance = 2.5;
    this.controls.maxDistance = 65;
    this.controls.target.set(4.5, 2.2, 5.5);

    // Pencahayaan arsitektural natural (Matahari hangat + langit sejuk)
    this.hemiLight = new THREE.HemisphereLight('#e0f2fe', '#7c6f64', 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff6e5', 1.75);
    this.sunLight.position.set(18, 28, 20);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 85;
    const d = 20;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0003;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.fillLight = new THREE.DirectionalLight('#bae6fd', 0.48);
    this.fillLight.position.set(-16, 14, -18);
    this.scene.add(this.fillLight);

    this.ambientLight = new THREE.AmbientLight('#f8fafc', 0.22);
    this.scene.add(this.ambientLight);

    // Kubah langit gradien (Sky Dome)
    this.createSkyDome();

    // Tanah / halaman rumput
    this.createGroundAndEnvironment();

    // Grup dinamis jalan & pohon agar mengikuti ukuran rumah
    this.envGroup = new THREE.Group();
    this.scene.add(this.envGroup);

    // Grup konten bangunan
    this.houseGroup = new THREE.Group();
    this.scene.add(this.houseGroup);

    // Lampu interior lembut untuk mode malam/sore
    this.interiorLights = [];
  }

  createSkyDome() {
    this.skyCanvas = document.createElement('canvas');
    this.skyCanvas.width = 4;
    this.skyCanvas.height = 256;
    this.skyTexture = new THREE.CanvasTexture(this.skyCanvas);
    this.skyTexture.colorSpace = THREE.SRGBColorSpace;
    this.updateSkyDome('day');

    const skyGeo = new THREE.SphereGeometry(130, 24, 16);
    const skyMat = new THREE.MeshBasicMaterial({
      map: this.skyTexture,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);
  }

  updateSkyDome(mode) {
    if (!this.skyCanvas) return;
    const ctx = this.skyCanvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    if (mode === 'evening') {
      grad.addColorStop(0, '#1e3a8a');
      grad.addColorStop(0.38, '#ea580c');
      grad.addColorStop(0.54, '#fdba74');
      grad.addColorStop(1, '#fed7aa');
    } else if (mode === 'night') {
      grad.addColorStop(0, '#020617');
      grad.addColorStop(0.45, '#0f172a');
      grad.addColorStop(0.6, '#1e293b');
      grad.addColorStop(1, '#0f172a');
    } else {
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(0.36, '#7dd3fc');
      grad.addColorStop(0.52, '#e0f2fe');
      grad.addColorStop(1, '#cbd5e1');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 4, 256);
    this.skyTexture.needsUpdate = true;
  }

  createGroundAndEnvironment() {
    const grassTex = this.getTexture('grass');
    grassTex.repeat.set(30, 30);
    const groundGeo = new THREE.PlaneGeometry(160, 160);
    const groundMat = new THREE.MeshStandardMaterial({
      color: '#6e9b56',
      map: grassTex,
      roughness: 0.96,
      metalness: 0.0,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.06;
    ground.receiveShadow = true;
    this.parkGround = ground;
    this.scene.add(ground);

    // Lantai Grid Studio terang bersih seperti Infurnia
    const studioGround = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 160),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.94 })
    );
    studioGround.rotation.x = -Math.PI / 2;
    studioGround.position.y = -0.06;
    studioGround.receiveShadow = true;
    studioGround.visible = false;
    this.studioGround = studioGround;
    this.scene.add(studioGround);

    // Grid halus halaman untuk orientasi skala (diletakkan di atas rumput tanpa Z-fighting)
    const grid = new THREE.GridHelper(60, 60, '#94a3b8', '#cbd5e1');
    grid.position.y = -0.052;
    grid.material.opacity = 0.22;
    grid.material.transparent = true;
    this.groundGrid = grid;
    this.scene.add(grid);
  }

  rebuildEnvironment() {
    if (!this.envGroup || !this.project) return;
    this.clearGroup(this.envGroup);
    const b = getFloorBounds(this.project);

    // Fokuskan bayangan matahari tepat pada bangunan
    this.sunLight.target.position.set(b.cx, 1.5, b.cy);
    this.sunLight.target.updateMatrixWorld();

    // Jalan raya depan rumah mengikuti lebar & posisi depan bangunan
    const roadZ = b.maxY + 4.8;
    const road = new THREE.Mesh(
      new THREE.BoxGeometry(110, 0.04, 5.2),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.94 })
    );
    road.position.set(b.cx, -0.04, roadZ);
    road.receiveShadow = true;
    this.envGroup.add(road);

    // Trotoar / curb tepi jalan
    const curbMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.85 });
    const curb = new THREE.Mesh(new THREE.BoxGeometry(110, 0.09, 0.28), curbMat);
    curb.position.set(b.cx, -0.015, roadZ - 2.74);
    curb.receiveShadow = true;
    this.envGroup.add(curb);

    // Marka jalan putus-putus
    const dashMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.8 });
    for (let x = b.cx - 48; x <= b.cx + 48; x += 5.5) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.045, 0.16), dashMat);
      dash.position.set(x, -0.036, roadZ);
      this.envGroup.add(dash);
    }

    // Semak & pohon rindang mengelilingi rumah secara proporsional
    const treePositions = [
      [b.minX - 4.0, b.maxY - 0.5],
      [b.minX - 4.8, b.cy - 2.0],
      [b.maxX + 4.0, b.maxY - 0.2],
      [b.maxX + 4.6, b.minY + 1.5],
      [b.cx - 2.2, b.minY - 4.2],
      [b.cx + 4.5, b.minY - 4.5],
    ];
    for (const [tx, tz] of treePositions) {
      this.envGroup.add(this.buildTree(tx, tz));
    }

    // Semak hias kecil di sisi kiri & kanan depan rumah
    const hedgeMat = new THREE.MeshStandardMaterial({ color: '#3f7d44', roughness: 0.9 });
    for (const hx of [b.minX - 0.65, b.maxX + 0.65]) {
      const hedge = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), hedgeMat);
      hedge.scale.set(1.1, 0.72, 1.35);
      hedge.position.set(hx, 0.24, b.maxY + 0.45);
      hedge.castShadow = true;
      this.envGroup.add(hedge);
    }
  }

  buildTree(x, z) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.24, 1.7, 8),
      new THREE.MeshStandardMaterial({ color: '#6b4423', roughness: 0.95 })
    );
    trunk.position.y = 0.85;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    g.add(trunk);

    const crownColors = ['#2f6f3b', '#3f7d44', '#4d9252'];
    const clusters = [
      [0, 2.55, 0, 1.05],
      [0.62, 2.2, 0.32, 0.78],
      [-0.55, 2.28, -0.25, 0.75],
      [0.15, 3.15, -0.1, 0.68],
    ];
    clusters.forEach(([ox, oy, oz, r], i) => {
      const c = new THREE.Mesh(
        new THREE.SphereGeometry(r, 12, 10),
        new THREE.MeshStandardMaterial({ color: crownColors[i % crownColors.length], roughness: 0.88 })
      );
      c.scale.set(1.08, 0.9, 1.05);
      c.position.set(ox, oy, oz);
      c.castShadow = true;
      g.add(c);
    });

    g.position.set(x, 0, z);
    return g;
  }

  getTexture(kind) {
    if (!this.textureCanvases) this.textureCanvases = {};
    let canvas = this.textureCanvases[kind];
    if (!canvas) {
      canvas = this.generateTextureCanvas(kind);
      this.textureCanvases[kind] = canvas;
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  generateTextureCanvas(kind) {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    // Semua tekstur dibuat netral terang (putih/abu) agar tidak membuat room.floorColor menjadi gelap kusam!
    if (kind === 'tile') {
      ctx.fillStyle = '#fcfcfb';
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.34)';
      ctx.lineWidth = 3;
      const step = 64;
      for (let i = 0; i <= size; i += step) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
      }
      for (let y = 0; y < size; y += step) {
        for (let x = 0; x < size; x += step) {
          const v = 246 + Math.round((Math.sin(x * 0.13 + y * 0.07) + 1) * 4.5);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
        }
      }
    } else if (kind === 'bathroom') {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.34)';
      ctx.lineWidth = 2;
      const step = 32;
      for (let i = 0; i <= size; i += step) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
      }
    } else if (kind === 'wood') {
      ctx.fillStyle = '#f7f3ed';
      ctx.fillRect(0, 0, size, size);
      const planks = 6;
      const ph = size / planks;
      for (let i = 0; i < planks; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)';
        ctx.fillRect(0, i * ph, size, ph);
        ctx.strokeStyle = 'rgba(60, 40, 20, 0.28)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, i * ph); ctx.lineTo(size, i * ph); ctx.stroke();
        ctx.strokeStyle = 'rgba(60, 40, 20, 0.09)';
        ctx.lineWidth = 1;
        for (let s = 0; s < 5; s++) {
          const sy = i * ph + ((s + 0.5) * ph) / 5;
          ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(size, sy + (s % 2 === 0 ? 2 : -2)); ctx.stroke();
        }
      }
    } else if (kind === 'concrete') {
      ctx.fillStyle = '#eef2f6';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 700; i++) {
        const px = Math.random() * size;
        const py = Math.random() * size;
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(30,41,59,0.07)';
        ctx.fillRect(px, py, 3, 3);
      }
      ctx.strokeStyle = 'rgba(51,65,85,0.18)';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, size, size);
    } else if (kind === 'grass') {
      ctx.fillStyle = '#f2f7ee';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 1200; i++) {
        const px = Math.random() * size;
        const py = Math.random() * size;
        ctx.fillStyle = Math.random() > 0.45 ? 'rgba(30,70,20,0.12)' : 'rgba(255,255,255,0.14)';
        ctx.fillRect(px, py, 3, 6);
      }
    } else if (kind === 'plaster') {
      ctx.fillStyle = '#fcfcfc';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 850; i++) {
        const px = Math.random() * size;
        const py = Math.random() * size;
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(0,0,0,0.032)' : 'rgba(255,255,255,0.08)';
        ctx.fillRect(px, py, 3, 3);
      }
    } else if (kind === 'roof') {
      ctx.fillStyle = '#f5f5f5';
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 24) {
        ctx.fillStyle = 'rgba(0,0,0,0.14)';
        ctx.fillRect(0, y + 18, size, 6);
        for (let x = 0; x < size; x += 32) {
          ctx.fillStyle = 'rgba(255,255,255,0.14)';
          ctx.fillRect(x, y, 16, 18);
          ctx.strokeStyle = 'rgba(0,0,0,0.16)';
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 24); ctx.stroke();
        }
      }
    }

    return canvas;
  }

  setProject(project, resetCam = false) {
    this.project = project;
    this.applyLighting(project.lightingMode || 'day');
    this.rebuild();
    if (resetCam) this.resetCamera();
  }

  setVisibleFloorMode(mode) {
    this.visibleFloorMode = mode;
    this.rebuild();
  }

  setShowRoof(show) {
    this.showRoof = show;
    this.rebuild();
  }

  setWalkthroughActive(active) {
    this.walkthroughActive = active;
    this.controls.enabled = !active;
  }

  setExternalUpdate(fn) {
    this.externalUpdate = fn;
  }

  applyLighting(mode) {
    this.updateSkyDome(mode);
    if (this.studioMode) {
      this.scene.background = new THREE.Color('#eef2f6');
      this.scene.fog = new THREE.Fog('#eef2f6', 48, 130);
    } else if (mode === 'evening') {
      this.scene.background = new THREE.Color('#ea580c');
      this.scene.fog = new THREE.Fog('#fdba74', 36, 108);
      this.hemiLight.color.set('#fed7aa');
      this.hemiLight.groundColor.set('#78350f');
      this.hemiLight.intensity = 0.65;
      this.sunLight.color.set('#fb923c');
      this.sunLight.intensity = 1.65;
      this.sunLight.position.set(-22, 13, 24);
      this.fillLight.intensity = 0.35;
      this.ambientLight.intensity = 0.22;
      this.renderer.toneMappingExposure = 1.02;
    } else if (!this.studioMode && mode === 'night') {
      this.scene.background = new THREE.Color('#0f172a');
      this.scene.fog = new THREE.Fog('#0f172a', 30, 95);
      this.hemiLight.color.set('#334155');
      this.hemiLight.groundColor.set('#020617');
      this.hemiLight.intensity = 0.35;
      this.sunLight.color.set('#93c5fd');
      this.sunLight.intensity = 0.52;
      this.sunLight.position.set(-14, 22, 16);
      this.fillLight.intensity = 0.2;
      this.ambientLight.intensity = 0.16;
      this.renderer.toneMappingExposure = 1.12;
    } else if (!this.studioMode) {
      this.scene.background = new THREE.Color('#bae6fd');
      this.scene.fog = new THREE.Fog('#e0f2fe', 42, 125);
      this.hemiLight.color.set('#e0f2fe');
      this.hemiLight.groundColor.set('#7c6f64');
      this.hemiLight.intensity = 0.85;
      this.sunLight.color.set('#fff6e5');
      this.sunLight.intensity = 1.75;
      this.sunLight.position.set(18, 28, 20);
      this.fillLight.intensity = 0.48;
      this.ambientLight.intensity = 0.22;
      this.renderer.toneMappingExposure = 1.04;
    }
    this.updateInteriorLights(mode);
  }

  updateInteriorLights(mode) {
    const intensity = mode === 'night' ? 14 : mode === 'evening' ? 6 : 0;
    for (const light of this.interiorLights) {
      light.intensity = intensity;
    }
  }

  setStudioMode(enabled) {
    this.studioMode = Boolean(enabled);
    if (this.parkGround) this.parkGround.visible = !this.studioMode;
    if (this.studioGround) this.studioGround.visible = this.studioMode;
    if (this.envGroup) this.envGroup.visible = !this.studioMode;
    if (this.skyDome) this.skyDome.visible = !this.studioMode;
    if (this.groundGrid) this.groundGrid.material.opacity = this.studioMode ? 0.55 : 0.14;
    if (this.studioMode) {
      this.scene.background = new THREE.Color('#eef2f6');
      this.scene.fog = new THREE.Fog('#eef2f6', 48, 130);
    } else {
      this.applyLighting(this.project?.lightingMode || 'day');
    }
  }

  setCameraPreset(preset) {
    if (!this.project) return;
    const b = getFloorBounds(this.project);
    const has2 = hasFloor2Content(this.project);
    const targetY = has2 ? 2.4 : 1.3;
    const dist = Math.max(13, Math.max(b.width, b.depth) * 1.45);
    this.controls.target.set(b.cx, targetY, b.cy);

    if (preset === 'top') {
      this.camera.position.set(b.cx, targetY + dist * 1.45, b.cy + 0.01);
    } else if (preset === 'front') {
      this.camera.position.set(b.cx, targetY + 1.8, b.cy + dist * 1.05);
    } else if (preset === 'back') {
      this.camera.position.set(b.cx, targetY + 1.8, b.cy - dist * 1.05);
    } else if (preset === 'left') {
      this.camera.position.set(b.cx - dist * 1.05, targetY + 2.0, b.cy);
    } else if (preset === 'right') {
      this.camera.position.set(b.cx + dist * 1.05, targetY + 2.0, b.cy);
    } else if (preset === 'iso') {
      this.camera.position.set(b.cx + dist * 0.72, targetY + dist * 0.68, b.cy + dist * 0.72);
    } else {
      this.resetCamera();
      return;
    }
    this.controls.update();
  }

  resetCamera() {
    if (!this.project) return;
    const b = getFloorBounds(this.project);
    const has2 = hasFloor2Content(this.project);
    const targetY = has2 ? 2.6 : 1.5;
    const dist = Math.max(14, Math.max(b.width, b.depth) * 1.45);
    this.controls.target.set(b.cx, targetY, b.cy);
    this.camera.position.set(b.cx + dist * 0.58, targetY + dist * 0.55, b.cy + dist * 0.85);
    this.controls.update();
  }

  clearGroup(group) {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      child.traverse?.((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m.map) m.map.dispose();
            m.dispose();
          }
        }
      });
    }
  }

  rebuild() {
    if (!this.project) return;
    this.clearGroup(this.houseGroup);
    this.doorAnimList = [];
    this.interiorLights = [];
    this.fanRotors = [];

    const has2 = hasFloor2Content(this.project);
    const floorsToBuild =
      this.visibleFloorMode === '1'
        ? [1]
        : this.visibleFloorMode === '2'
          ? [2]
          : has2
            ? [1, 2]
            : [1];

    const f1Stairs = getFloor(this.project, 1).stairs || [];

    for (const fNum of floorsToBuild) {
      const floor = getFloor(this.project, fNum);
      const baseY = getFloorElevation(this.project, fNum);
      const slab = this.project.slabThickness || SLAB_THICKNESS;
      const defaultWallH =
        fNum === 2
          ? this.project.floor2Height || this.project.wallHeight || DEFAULT_WALL_HEIGHT
          : this.project.wallHeight || DEFAULT_WALL_HEIGHT;

      // 1. Lantai / Slab ruangan (dengan lubang tangga otomatis di Lantai 2)
      for (const room of floor.rooms) {
        const mesh = this.buildRoomSlab(room, baseY, fNum === 1 ? 0.08 : slab, fNum === 2 ? f1Stairs : []);
        if (mesh) this.houseGroup.add(mesh);
      }

      // 2. Plafon tipis:
      // Otomatis disembunyikan saat atap dimatikan / 'Tanpa', atau saat memfilter 1 lantai,
      // agar seluruh isi ruangan terlihat jelas dari atas!
      const roofVisible = this.showRoof && this.project.roofStyle !== 'none';
      const showCeilingForFloor =
        this.visibleFloorMode === 'all' &&
        ((has2 && fNum === 1) || (roofVisible && fNum === (has2 ? 2 : 1)));
      if (showCeilingForFloor) {
        for (const room of floor.rooms) {
          if (room.noCeiling || room.isTerrace) continue;
          if (room.floorMaterial === 'grass') continue;
          if (room.floorMaterial === 'concrete' && fNum === 1) continue; // teras/carport tanpa plafon tertutup
          const rName = (room.name || '').toLowerCase();
          if (rName.includes('balkon') || rName.includes('teras') || rName.includes('taman')) continue;
          const ceil = this.buildRoomCeiling(room, baseY + defaultWallH, fNum === 2 ? f1Stairs : []);
          if (ceil) this.houseGroup.add(ceil);
        }
      }

      // 3. Dinding + lubang pintu/jendela
      for (const wall of floor.walls) {
        const wallOpenings = floor.openings.filter((o) => o.wallId === wall.id);
        const wGroup = this.buildWall(floor, wall, wallOpenings, baseY, fNum);
        if (wGroup) this.houseGroup.add(wGroup);
      }

      // 4. Penutup sudut dinding (agar sudut halus & kedap)
      this.buildWallCorners(floor, baseY);

      // 5. Tangga (hanya jika mode 2 lantai aktif)
      if (fNum === 1 && has2) {
        for (const st of floor.stairs) {
          const stMesh = this.buildStair(st, baseY, getFloorStepHeight(this.project));
          this.houseGroup.add(stMesh);
        }
      }

      // 6. Furnitur prosedural
      for (const item of floor.furniture) {
        const fMesh = this.buildFurniture(item, baseY);
        this.houseGroup.add(fMesh);
      }

      // 7. Lampu interior (hangat di tengah ruangan)
      if (floor.rooms.length > 0) {
        const bounds = this.computeRoomsBounds(floor.rooms);
        const light = new THREE.PointLight('#fde68a', 0, 18, 1.5);
        light.position.set(bounds.cx, baseY + defaultWallH - 0.35, bounds.cy);
        this.houseGroup.add(light);
        this.interiorLights.push(light);
      }
    }

    // 8. Atap
    if (
      this.showRoof &&
      this.visibleFloorMode === 'all' &&
      this.project.roofStyle !== 'none'
    ) {
      const topFloorNum = has2 ? 2 : 1;
      const topFloor = getFloor(this.project, topFloorNum);
      if (topFloor.walls.length > 0 || topFloor.rooms.length > 0) {
        const topH =
          topFloorNum === 2
            ? this.project.floor2Height || this.project.wallHeight || DEFAULT_WALL_HEIGHT
            : this.project.wallHeight || DEFAULT_WALL_HEIGHT;
        const roofY = getFloorElevation(this.project, topFloorNum) + topH;
        const roof = this.buildRoof(topFloor, roofY);
        if (roof) this.houseGroup.add(roof);
      }
    }

    this.updateInteriorLights(this.project.lightingMode || 'day');
    this.rebuildEnvironment();
  }

  computeRoomsBounds(rooms) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const r of rooms) {
      for (const p of r.points) {
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
      }
    }
    return { minX, maxX, minY, maxY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
  }

  buildRoomSlab(room, baseY, thickness, stairsToCut) {
    if (!room.points || room.points.length < 3) return null;
    const shape = new THREE.Shape();
    room.points.forEach((p, idx) => {
      if (idx === 0) shape.moveTo(p.x, -p.y);
      else shape.lineTo(p.x, -p.y);
    });
    shape.closePath();

    // Potong lubang tangga pada slab lantai 2 secara akurat
    if (stairsToCut && stairsToCut.length > 0) {
      let rMinX = Infinity, rMaxX = -Infinity, rMinY = Infinity, rMaxY = -Infinity;
      for (const p of room.points) {
        rMinX = Math.min(rMinX, p.x); rMaxX = Math.max(rMaxX, p.x);
        rMinY = Math.min(rMinY, p.y); rMaxY = Math.max(rMaxY, p.y);
      }
      for (const st of stairsToCut) {
        const corners = getStairCorners(st);
        let sMinX = Infinity, sMaxX = -Infinity, sMinY = Infinity, sMaxY = -Infinity;
        for (const c of corners) {
          sMinX = Math.min(sMinX, c.x); sMaxX = Math.max(sMaxX, c.x);
          sMinY = Math.min(sMinY, c.y); sMaxY = Math.max(sMaxY, c.y);
        }
        // Cek apakah kotak tangga tumpang tindih dengan ruangan ini
        const ox0 = Math.max(rMinX + 0.04, sMinX);
        const ox1 = Math.min(rMaxX - 0.04, sMaxX);
        const oy0 = Math.max(rMinY + 0.04, sMinY);
        const oy1 = Math.min(rMaxY - 0.04, sMaxY);
        if (ox1 - ox0 > 0.25 && oy1 - oy0 > 0.25) {
          const allIn =
            pointInPolygon(ox0, oy0, room.points) &&
            pointInPolygon(ox1, oy0, room.points) &&
            pointInPolygon(ox1, oy1, room.points) &&
            pointInPolygon(ox0, oy1, room.points);
          if (allIn) {
            const hole = new THREE.Path();
            hole.moveTo(ox0, -oy0);
            hole.lineTo(ox1, -oy0);
            hole.lineTo(ox1, -oy1);
            hole.lineTo(ox0, -oy1);
            hole.closePath();
            shape.holes.push(hole);
          }
        }
      }
    }

    const geom = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
    geom.rotateX(-Math.PI / 2);
    geom.computeVertexNormals();

    const tex = this.getTexture(room.floorMaterial || 'tile');
    const rep = room.floorMaterial === 'bathroom' ? 0.95 : room.floorMaterial === 'wood' ? 0.65 : 0.72;
    tex.repeat.set(rep, rep);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(room.floorColor || '#e7e0d4'),
      map: tex,
      roughness: room.floorMaterial === 'tile' || room.floorMaterial === 'bathroom' ? 0.28 : 0.76,
      metalness: room.floorMaterial === 'tile' ? 0.04 : 0.01,
    });
    const mesh = new THREE.Mesh(geom, mat);
    // FIX PENTING: Permukaan ATAS lantai Lantai 1 tepat di y = 0.00 (sejajar furnitur, karpet, roda mobil & pintu!)
    mesh.position.y = baseY - thickness;
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    return mesh;
  }

  buildRoomCeiling(room, ceilingY, stairsToCut) {
    if (!room.points || room.points.length < 3) return null;
    const shape = new THREE.Shape();
    room.points.forEach((p, idx) => {
      if (idx === 0) shape.moveTo(p.x, -p.y);
      else shape.lineTo(p.x, -p.y);
    });
    shape.closePath();

    if (stairsToCut && stairsToCut.length > 0) {
      for (const st of stairsToCut) {
        const corners = getStairCorners(st);
        let sMinX = Infinity, sMaxX = -Infinity, sMinY = Infinity, sMaxY = -Infinity;
        for (const c of corners) {
          sMinX = Math.min(sMinX, c.x); sMaxX = Math.max(sMaxX, c.x);
          sMinY = Math.min(sMinY, c.y); sMaxY = Math.max(sMaxY, c.y);
        }
        const cx = (sMinX + sMaxX) / 2;
        const cy = (sMinY + sMaxY) / 2;
        if (pointInPolygon(cx, cy, room.points)) {
          const hole = new THREE.Path();
          hole.moveTo(sMinX, -sMinY);
          hole.lineTo(sMaxX, -sMinY);
          hole.lineTo(sMaxX, -sMaxY);
          hole.lineTo(sMinX, -sMaxY);
          hole.closePath();
          shape.holes.push(hole);
        }
      }
    }

    const geom = new THREE.ShapeGeometry(shape);
    geom.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.95,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.y = ceilingY - 0.025;
    return mesh;
  }

  buildWall(floor, wall, openings, baseY, floorNum) {
    const ep = getWallEndpoints(floor, wall);
    if (!ep) return null;
    const dx = ep.b.x - ep.a.x;
    const dz = ep.b.y - ep.a.y;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) return null;

    const H = wall.height || this.project.wallHeight || DEFAULT_WALL_HEIGHT;
    const T = wall.thickness || DEFAULT_WALL_THICKNESS;
    const angle = Math.atan2(dz, dx);

    // Helper: buat daun pintu berpanel + gagang lever modern di kedua sisi
    const buildDoorLeafMesh = (leafW, leafH, leafThick, doorMat, handleMat, handleXSign, opId) => {
      const leafGrp = new THREE.Group();
      const slab = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, leafThick), doorMat);
      slab.castShadow = true;
      slab.receiveShadow = true;
      slab.userData = { openingId: opId, floorNum };
      leafGrp.add(slab);

      // Bingkai panel dalam (tampilan pintu arsitektural, bukan papan polos)
      const panelMat = new THREE.MeshStandardMaterial({ color: '#754825', roughness: 0.65 });
      if (leafW > 0.38 && leafH > 1.2) {
        const pW = leafW * 0.66;
        for (const [py, pH] of [[leafH * 0.26, leafH * 0.34], [leafH * 0.72, leafH * 0.34]]) {
          for (const sz of [-1, 1]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(pW, pH, 0.01), panelMat);
            p.position.set(0, py - leafH / 2, sz * (leafThick / 2 + 0.002));
            p.userData = { openingId: opId, floorNum };
            leafGrp.add(p);
          }
        }
      }
      // Gagang lever + roset kedua sisi
      const hx = handleXSign * (leafW / 2 - 0.085);
      const hy = 0.98 - leafH / 2;
      for (const sz of [-1, 1]) {
        const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.012, 10), handleMat);
        rose.rotation.x = Math.PI / 2;
        rose.position.set(hx, hy, sz * (leafThick / 2 + 0.006));
        leafGrp.add(rose);
        const lever = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.018, 0.018), handleMat);
        lever.position.set(hx - handleXSign * 0.045, hy, sz * (leafThick / 2 + 0.032));
        leafGrp.add(lever);
      }
      return leafGrp;
    };

    // 1. Kumpulkan bukaan milik dinding ini (untuk potong lubang + render kusen/daun pintu)
    const validOpenings = [];
    for (const op of openings) {
      const centerU = op.t * len;
      const u0 = Math.max(0.02, centerU - op.width / 2);
      const u1 = Math.min(len - 0.02, centerU + op.width / 2);
      const v0 = Math.max(0, op.sillHeight || 0);
      const v1 = Math.min(H - 0.02, v0 + op.height);
      if (u1 - u0 > 0.2 && v1 - v0 > 0.2) {
        validOpenings.push({ op, u0, u1, v0, v1 });
      }
    }

    // 2. Kumpulkan juga potongan lubang dari bukaan di dinding LAIN yang tumpang tindih segaris
    //    (mencegah dinding ganda menutup pintu yang terbuka!)
    const cutZones = validOpenings.map(({ u0, u1, v0, v1 }) => ({ u0, u1, v0, v1 }));
    const ux = dx / len;
    const uz = dz / len;
    for (const otherOp of floor.openings) {
      if (otherOp.wallId === wall.id) continue;
      const ow = floor.walls.find((w) => w.id === otherOp.wallId);
      if (!ow) continue;
      const oep = getWallEndpoints(floor, ow);
      if (!oep) continue;
      const odx = oep.b.x - oep.a.x;
      const odz = oep.b.y - oep.a.y;
      const olen = Math.hypot(odx, odz);
      if (olen < 0.05) continue;
      // Cek sejajar (collinear)
      const dot = Math.abs((odx / olen) * ux + (odz / olen) * uz);
      if (dot < 0.985) continue;
      // Posisi pusat bukaan lain di koordinat lokal dinding ini
      const ox = oep.a.x + odx * otherOp.t;
      const oz = oep.a.y + odz * otherOp.t;
      const relX = ox - ep.a.x;
      const relZ = oz - ep.a.y;
      const alongU = relX * ux + relZ * uz;
      const perpDist = Math.abs(-relX * uz + relZ * ux);
      if (perpDist > Math.max(T, ow.thickness || DEFAULT_WALL_THICKNESS) * 0.95) continue;
      const cu0 = Math.max(0, alongU - otherOp.width / 2);
      const cu1 = Math.min(len, alongU + otherOp.width / 2);
      const cv0 = Math.max(0, otherOp.sillHeight || 0);
      const cv1 = Math.min(H, cv0 + otherOp.height);
      if (cu1 - cu0 > 0.15 && cv1 - cv0 > 0.15) {
        cutZones.push({ u0: cu0, u1: cu1, v0: cv0, v1: cv1 });
      }
    }

    const group = new THREE.Group();
    group.position.set(ep.a.x, baseY, ep.a.y);
    group.rotation.y = -angle;

    const plasterTex = this.getTexture('plaster');
    plasterTex.repeat.set(0.6, 0.6);
    const wallMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(wall.color || '#f5f2eb'),
      map: plasterTex,
      roughness: 0.9,
      metalness: 0.0,
    });

    // 3. Bangun dinding per segmen BoxGeometry (100% bebas bug ExtrudeGeometry / earcut pada pintu!)
    const xBreaks = [0, len];
    for (const z of cutZones) {
      xBreaks.push(z.u0, z.u1);
    }
    xBreaks.sort((a, b) => a - b);
    const xs = [];
    for (const x of xBreaks) {
      if (xs.length === 0 || x - xs[xs.length - 1] > 0.005) xs.push(x);
    }

    for (let i = 0; i < xs.length - 1; i++) {
      const x0 = xs[i];
      const x1 = xs[i + 1];
      const sw = x1 - x0;
      if (sw < 0.005) continue;
      const mx = (x0 + x1) / 2;

      const holesV = [];
      for (const z of cutZones) {
        if (mx > z.u0 + 0.002 && mx < z.u1 - 0.002) {
          holesV.push([z.v0, z.v1]);
        }
      }
      holesV.sort((a, b) => a[0] - b[0]);

      let curY = 0;
      for (const [hv0, hv1] of holesV) {
        if (hv0 - curY > 0.008) {
          const sh = hv0 - curY;
          const seg = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, T), wallMat);
          seg.position.set(mx, curY + sh / 2, 0);
          seg.castShadow = true;
          seg.receiveShadow = true;
          group.add(seg);
        }
        curY = Math.max(curY, hv1);
      }
      if (H - curY > 0.008) {
        const sh = H - curY;
        const seg = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, T), wallMat);
        seg.position.set(mx, curY + sh / 2, 0);
        seg.castShadow = true;
        seg.receiveShadow = true;
        group.add(seg);
      }
    }

    // Lis bawah (plint) tipis untuk tampilan realistis
    if (H > 1.5) {
      const plinthMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.7 });
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, T + 0.015), plinthMat);
      plinth.position.set(len / 2, 0.04, 0);
      // Skip plint di area pintu (termasuk pintu dari dinding segaris tumpang tindih)
      if (cutZones.every((z) => z.v0 > 0.1)) {
        group.add(plinth);
      }
    }

    // Tambahkan kusen, kaca jendela & daun pintu interaktif
    const frameMat = new THREE.MeshStandardMaterial({ color: '#3b2f2f', roughness: 0.55 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.36,
      roughness: 0.08,
      metalness: 0.1,
    });

    for (const vo of validOpenings) {
      const { op, u0, u1, v0, v1 } = vo;
      const ow = u1 - u0;
      const oh = v1 - v0;
      const cx = (u0 + u1) / 2;
      const cy = (v0 + v1) / 2;
      const frameThick = 0.055;
      const frameDepth = T + 0.03;

      // Kusen atas, kiri, kanan (+ bawah jika jendela)
      const top = new THREE.Mesh(new THREE.BoxGeometry(ow, frameThick, frameDepth), frameMat);
      top.position.set(cx, v1 - frameThick / 2, 0);
      group.add(top);

      const left = new THREE.Mesh(new THREE.BoxGeometry(frameThick, oh, frameDepth), frameMat);
      left.position.set(u0 + frameThick / 2, cy, 0);
      group.add(left);

      const right = new THREE.Mesh(new THREE.BoxGeometry(frameThick, oh, frameDepth), frameMat);
      right.position.set(u1 - frameThick / 2, cy, 0);
      group.add(right);

      if (op.type === 'window') {
        const bot = new THREE.Mesh(new THREE.BoxGeometry(ow + 0.08, frameThick * 1.25, frameDepth + 0.1), frameMat);
        bot.position.set(cx, v0 + frameThick / 2, 0);
        bot.castShadow = true;
        group.add(bot);

        // Topi jendela (kanopi/hood arsitektural agar fasad tidak datar/kotak)
        const hoodMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55 });
        const hood = new THREE.Mesh(new THREE.BoxGeometry(ow + 0.22, 0.07, T + 0.34), hoodMat);
        hood.position.set(cx, v1 + 0.055, 0);
        hood.castShadow = true;
        hood.receiveShadow = true;
        group.add(hood);

        const glass = new THREE.Mesh(new THREE.BoxGeometry(ow - frameThick * 2, oh - frameThick * 2, 0.02), glassMat);
        glass.position.set(cx, cy, 0);
        group.add(glass);

        // Tulangan tengah jendela (silang halus)
        const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.035, oh - frameThick * 2, 0.038), frameMat);
        mullionV.position.set(cx, cy, 0);
        group.add(mullionV);
        if (oh > 1.0) {
          const mullionH = new THREE.Mesh(new THREE.BoxGeometry(ow - frameThick * 2, 0.032, 0.036), frameMat);
          mullionH.position.set(cx, cy + oh * 0.18, 0);
          group.add(mullionH);
        }
      } else {
        const doorMat = new THREE.MeshStandardMaterial({ color: '#8c5a32', roughness: 0.58 });
        const handleMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.85, roughness: 0.2 });
        const innerW = ow - frameThick * 2;
        const innerH = oh - frameThick;

        const worldCenterX = ep.a.x + (dx * cx) / len;
        const worldCenterZ = ep.a.y + (dz * cx) / len;

        if (op.type === 'double-door') {
          const leafW = innerW / 2 - 0.006;
          const leafT = 0.044;
          const swing = op.swing || 1;
          // Engsel dipasang tepat di PERMUKAAN dinding (z = swing * (T/2 + 0.004)) agar bebas clipping!
          const hingeZ = swing * (T / 2 + 0.004);
          const insetZ = -swing * (leafT / 2 + 0.004);

          const pLeft = new THREE.Group();
          pLeft.position.set(u0 + frameThick, v0, hingeZ);
          const leaf1 = buildDoorLeafMesh(leafW, innerH, leafT, doorMat, handleMat, 1, op.id);
          leaf1.position.set(leafW / 2, innerH / 2, insetZ);
          pLeft.add(leaf1);
          group.add(pLeft);

          const pRight = new THREE.Group();
          pRight.position.set(u1 - frameThick, v0, hingeZ);
          const leaf2 = buildDoorLeafMesh(leafW, innerH, leafT, doorMat, handleMat, -1, op.id);
          leaf2.position.set(-leafW / 2, innerH / 2, insetZ);
          pRight.add(leaf2);
          group.add(pRight);

          this.doorAnimList.push({
            opening: op,
            floorNum,
            type: 'double-door',
            pivot: pLeft,
            pivot2: pRight,
            worldX: worldCenterX,
            worldZ: worldCenterZ,
            swing,
            flip: op.flip || 1,
            progress: op.open ? 1 : 0,
          });
        } else if (op.type === 'sliding-door') {
          const leafW = innerW * 0.52;
          const flip = op.flip || 1; // 1 = geser kiri, -1 = geser kanan
          const trackZ = (op.swing || 1) * 0.022;
          const fixedX = flip === 1 ? u0 + frameThick + leafW / 2 : u1 - frameThick - leafW / 2;
          const slideStartX = flip === 1 ? u1 - frameThick - leafW / 2 : u0 + frameThick + leafW / 2;

          const fixedPane = new THREE.Mesh(new THREE.BoxGeometry(leafW, innerH, 0.03), glassMat);
          fixedPane.position.set(fixedX, v0 + innerH / 2, -trackZ);
          group.add(fixedPane);

          const slider = new THREE.Group();
          slider.position.set(slideStartX, v0 + innerH / 2, trackZ);
          const slideFrame = new THREE.Mesh(new THREE.BoxGeometry(leafW, innerH, 0.035), glassMat);
          slideFrame.userData = { openingId: op.id, floorNum };
          slider.add(slideFrame);
          const border = new THREE.Mesh(new THREE.BoxGeometry(0.05, innerH, 0.05), frameMat);
          border.position.set(flip === 1 ? -leafW / 2 + 0.025 : leafW / 2 - 0.025, 0, 0);
          slider.add(border);
          group.add(slider);

          this.doorAnimList.push({
            opening: op,
            floorNum,
            type: 'sliding-door',
            pivot: slider,
            baseX: slider.position.x,
            slideDist: leafW * 0.85,
            flip,
            swing: op.swing || 1,
            worldX: worldCenterX,
            worldZ: worldCenterZ,
            progress: op.open ? 1 : 0,
          });
        } else if (op.openMode === 'up') {
          // Pintu terbuka ke atas (overhead / jungkit) dengan pivot di tepi atas luar
          const swing = op.swing || 1;
          const leafT = 0.044;
          const pivot = new THREE.Group();
          pivot.position.set(cx, v1 - frameThick, swing * (T / 2 + 0.004));
          const panel = buildDoorLeafMesh(innerW, innerH, leafT, doorMat, handleMat, 1, op.id);
          panel.position.set(0, -innerH / 2, -swing * (leafT / 2 + 0.004));
          pivot.add(panel);
          group.add(pivot);

          this.doorAnimList.push({
            opening: op,
            floorNum,
            type: 'overhead-door',
            pivot,
            worldX: worldCenterX,
            worldZ: worldCenterZ,
            swing,
            progress: op.open ? 1 : 0,
          });
        } else {
          const flip = op.flip || 1; // 1 = engsel kiri, -1 = engsel kanan
          const swing = op.swing || 1;
          const leafT = 0.044;
          const hingeU = flip === 1 ? u0 + frameThick : u1 - frameThick;
          // Engsel dipasang tepat di PERMUKAAN dinding agar pintu membuka rapat rapi tanpa menembus dinding!
          const hingeZ = swing * (T / 2 + 0.004);
          const insetZ = -swing * (leafT / 2 + 0.004);

          const pivot = new THREE.Group();
          pivot.position.set(hingeU, v0, hingeZ);
          const leaf = buildDoorLeafMesh(innerW, innerH, leafT, doorMat, handleMat, flip, op.id);
          leaf.position.set(flip * (innerW / 2), innerH / 2, insetZ);
          pivot.add(leaf);
          group.add(pivot);

          this.doorAnimList.push({
            opening: op,
            floorNum,
            type: 'door',
            pivot,
            worldX: worldCenterX,
            worldZ: worldCenterZ,
            swing,
            flip,
            progress: op.open ? 1 : 0,
          });
        }
      }
    }

    return group;
  }

  buildWallCorners(floor, baseY) {
    const counts = new Map();
    const maxH = new Map();
    const maxT = new Map();
    const colorMap = new Map();
    for (const w of floor.walls) {
      for (const id of [w.a, w.b]) {
        counts.set(id, (counts.get(id) || 0) + 1);
        maxH.set(id, Math.max(maxH.get(id) || 0, w.height || this.project.wallHeight || DEFAULT_WALL_HEIGHT));
        maxT.set(id, Math.max(maxT.get(id) || 0, w.thickness || DEFAULT_WALL_THICKNESS));
        colorMap.set(id, w.color || '#f5f2eb');
      }
    }
    for (const node of floor.nodes) {
      if ((counts.get(node.id) || 0) < 2) continue;
      const h = maxH.get(node.id);
      const t = maxT.get(node.id);
      const pillar = new THREE.Mesh(
        new THREE.BoxGeometry(t + 0.005, h, t + 0.005),
        new THREE.MeshStandardMaterial({ color: colorMap.get(node.id), roughness: 0.88 })
      );
      pillar.position.set(node.x, baseY + h / 2, node.y);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      this.houseGroup.add(pillar);
    }
  }

  buildStair(st, baseY, totalRise) {
    const g = new THREE.Group();
    const steps = st.steps || 16;
    const stepLen = st.length / steps;
    const stepH = totalRise / steps;
    const stepMat = new THREE.MeshStandardMaterial({ color: '#9a6b3e', roughness: 0.65 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.5, roughness: 0.4 });

    for (let i = 0; i < steps; i++) {
      const h = (i + 1) * stepH;
      const lx = -st.length / 2 + (i + 0.5) * stepLen;
      const tread = new THREE.Mesh(new THREE.BoxGeometry(stepLen + 0.02, h, st.width), stepMat);
      tread.position.set(lx, h / 2, 0);
      tread.castShadow = true;
      tread.receiveShadow = true;
      g.add(tread);
    }

    // Pegangan tangan (handrail) samping kiri & kanan
    const railLen = Math.hypot(st.length, totalRise);
    const railAngle = Math.atan2(totalRise, st.length);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(railLen, 0.055, 0.055), railMat);
      rail.position.set(0, totalRise / 2 + 0.9, side * (st.width / 2 - 0.03));
      rail.rotation.z = railAngle;
      g.add(rail);

      const postBot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.92, 0.05), railMat);
      postBot.position.set(-st.length / 2 + 0.05, 0.46, side * (st.width / 2 - 0.03));
      g.add(postBot);

      const postTop = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.92, 0.05), railMat);
      postTop.position.set(st.length / 2 - 0.05, totalRise + 0.46, side * (st.width / 2 - 0.03));
      g.add(postTop);
    }

    g.position.set(st.x, baseY, st.y);
    g.rotation.y = -st.rotation;
    return g;
  }

  buildRosterGrid(width, height, depth, color = '#6b8e6b') {
    const group = new THREE.Group();
    const cols = Math.max(3, Math.round(width / 0.24));
    const rows = Math.max(3, Math.round(height / 0.24));
    const cw = width / cols;
    const ch = height / rows;
    const frameT = Math.min(cw, ch) * 0.22;
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.86, metalness: 0.02 });

    // Bingkai luar panel roster
    for (const sy of [-1, 1]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(width, frameT * 0.9, depth), mat);
      bar.position.y = sy * (height / 2 - frameT * 0.45);
      bar.castShadow = true;
      group.add(bar);
    }
    for (const sx of [-1, 1]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(frameT * 0.9, height, depth), mat);
      bar.position.x = sx * (width / 2 - frameT * 0.45);
      bar.castShadow = true;
      group.add(bar);
    }

    // Kisi vertikal & horizontal grid roster (tembus pandang!)
    for (let c = 1; c < cols; c++) {
      const x = -width / 2 + c * cw;
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(frameT * 0.65, height, depth * 0.95), mat);
      vBar.position.x = x;
      vBar.castShadow = true;
      group.add(vBar);
    }
    for (let r = 1; r < rows; r++) {
      const y = -height / 2 + r * ch;
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(width, frameT * 0.65, depth * 0.95), mat);
      hBar.position.y = y;
      hBar.castShadow = true;
      group.add(hBar);
    }

    // Aksen lubang diagonal khas roster hijau geometris seperti foto referensi
    const diagLen = Math.hypot(cw, ch) * 0.68;
    const diagAng = Math.atan2(ch, cw);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = -width / 2 + (c + 0.5) * cw;
        const cy = -height / 2 + (r + 0.5) * ch;
        const diag = new THREE.Mesh(new THREE.BoxGeometry(diagLen, frameT * 0.55, depth * 0.9), mat);
        diag.position.set(cx, cy, 0);
        diag.rotation.z = (r + c) % 2 === 0 ? diagAng : -diagAng;
        diag.castShadow = true;
        group.add(diag);
      }
    }
    return group;
  }

  buildCeilingFan(color = '#18181b') {
    const fan = new THREE.Group();
    const metalMat = new THREE.MeshStandardMaterial({ color, metalness: 0.6, roughness: 0.35 });
    const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.08, 14), metalMat);
    mount.position.y = -0.04;
    fan.add(mount);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.24, 10), metalMat);
    rod.position.y = -0.18;
    fan.add(rod);
    const rotor = new THREE.Group();
    rotor.position.y = -0.3;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.09, 16), metalMat);
    rotor.add(hub);
    for (let i = 0; i < 3; i++) {
      const ang = (i * Math.PI * 2) / 3;
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.y = ang;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.018, 0.14), metalMat);
      blade.position.set(0.36, 0, 0);
      blade.rotation.x = 0.14;
      blade.castShadow = true;
      bladeWrap.add(blade);
      rotor.add(bladeWrap);
    }
    fan.add(rotor);
    this.fanRotors.push(rotor);
    return fan;
  }

  buildFurniture(item, baseY) {
    const g = new THREE.Group();
    const w = item.width || 1;
    const d = item.depth || 1;
    const h = item.height || 0.8;
    const mainMat = new THREE.MeshStandardMaterial({ color: item.color || '#64748b', roughness: 0.72 });
    const woodDarkMat = new THREE.MeshStandardMaterial({ color: '#5c3a21', roughness: 0.68 });
    const ceramicMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.2, metalness: 0.05 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.88, roughness: 0.18 });

    if (item.kind === 'sofa') {
      // Kaki kayu miring
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.02, 0.14, 8), woodDarkMat);
          leg.position.set(sx * (w / 2 - 0.14), 0.07, sz * (d / 2 - 0.12));
          g.add(leg);
        }
      }
      // Alas sofa
      const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d - 0.04), mainMat);
      base.position.y = 0.2;
      base.castShadow = true;
      g.add(base);
      // 3 bantal dudukan terpisah
      const cushions = 3;
      const cw = (w - 0.34) / cushions;
      for (let i = 0; i < cushions; i++) {
        const cx = -((w - 0.34) / 2) + cw * (i + 0.5);
        const cush = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.025, 0.13, d - 0.22), mainMat);
        cush.position.set(cx, 0.34, 0.06);
        cush.castShadow = true;
        g.add(cush);
      }
      // Sandaran & bantal hias
      const back = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.44, 0.18), mainMat);
      back.position.set(0, 0.54, -d / 2 + 0.1);
      back.castShadow = true;
      g.add(back);
      const pillMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.85 });
      for (const s of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, d - 0.04, 12), mainMat);
        arm.rotation.x = Math.PI / 2;
        arm.position.set(s * (w / 2 - 0.09), 0.44, 0);
        arm.castShadow = true;
        g.add(arm);
        const armFill = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, d - 0.04), mainMat);
        armFill.position.set(s * (w / 2 - 0.09), 0.33, 0);
        g.add(armFill);
        const throwP = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.09), pillMat);
        throwP.position.set(s * (w / 2 - 0.32), 0.5, -d / 2 + 0.26);
        throwP.rotation.set(-0.22, 0, s * 0.18);
        g.add(throwP);
      }
    } else if (item.kind === 'bed') {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, d), woodDarkMat);
      frame.position.y = 0.12;
      frame.castShadow = true;
      g.add(frame);
      const mattress = new THREE.Mesh(
        new THREE.BoxGeometry(w - 0.08, 0.24, d - 0.08),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.9 })
      );
      mattress.position.y = 0.36;
      mattress.castShadow = true;
      g.add(mattress);
      // Selimut lipat berwarna
      const blanket = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.14, d * 0.62), mainMat);
      blanket.position.set(0, 0.43, d * 0.16);
      blanket.castShadow = true;
      g.add(blanket);
      const fold = new THREE.Mesh(new THREE.BoxGeometry(w - 0.03, 0.08, 0.22), mainMat);
      fold.position.set(0, 0.49, -d * 0.1);
      g.add(fold);
      // Headboard berlapis
      const head = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 1.0, 0.12), woodDarkMat);
      head.position.set(0, 0.5, -d / 2 + 0.06);
      head.castShadow = true;
      g.add(head);
      const pMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 });
      for (const s of [-1, 1]) {
        const pil = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8), pMat);
        pil.scale.set(1.25, 0.38, 0.85);
        pil.position.set(s * (w * 0.23), 0.53, -d / 2 + 0.38);
        g.add(pil);
      }
    } else if (item.kind === 'table') {
      const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), mainMat);
      top.position.y = h - 0.03;
      top.castShadow = true;
      top.receiveShadow = true;
      g.add(top);
      const apron = new THREE.Mesh(new THREE.BoxGeometry(w - 0.16, 0.07, d - 0.16), woodDarkMat);
      apron.position.y = h - 0.095;
      g.add(apron);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.026, h - 0.06, 8), woodDarkMat);
          leg.position.set(sx * (w / 2 - 0.1), (h - 0.06) / 2, sz * (d / 2 - 0.1));
          leg.castShadow = true;
          g.add(leg);
        }
      }
    } else if (item.kind === 'chair') {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(w, 0.055, d), mainMat);
      seat.position.y = 0.45;
      seat.castShadow = true;
      g.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.4, 0.055), mainMat);
      back.position.set(0, 0.67, -d / 2 + 0.03);
      back.castShadow = true;
      g.add(back);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.016, 0.45, 6), woodDarkMat);
          leg.position.set(sx * (w / 2 - 0.05), 0.225, sz * (d / 2 - 0.05));
          g.add(leg);
        }
      }
    } else if (item.kind === 'kitchen') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.06, d), mainMat);
      base.position.y = (h - 0.06) / 2;
      base.castShadow = true;
      g.add(base);
      const counter = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.04, 0.06, d + 0.04),
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.22 })
      );
      counter.position.y = h - 0.03;
      g.add(counter);
      // Kompor 2 tungku & backsplash
      const stove = new THREE.Mesh(
        new THREE.BoxGeometry(0.66, 0.025, 0.42),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.2, metalness: 0.6 })
      );
      stove.position.set(-w * 0.22, h + 0.012, 0);
      g.add(stove);
      for (const s of [-0.15, 0.15]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.012, 6, 16), chromeMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(-w * 0.22 + s, h + 0.028, 0);
        g.add(ring);
      }
      // Garis pintu kabinet
      const doorCount = Math.max(2, Math.round(w / 0.6));
      for (let i = 1; i < doorCount; i++) {
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.012, h - 0.18, 0.01), chromeMat);
        seam.position.set(-w / 2 + (w * i) / doorCount, h * 0.46, d / 2 + 0.004);
        g.add(seam);
      }
    } else if (item.kind === 'wardrobe') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.08, d), mainMat);
      body.position.y = (h - 0.08) / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);
      const crown = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.08, d + 0.06), woodDarkMat);
      crown.position.y = h - 0.04;
      g.add(crown);
      // 2 pintu + gagang vertikal
      const seam = new THREE.Mesh(
        new THREE.BoxGeometry(0.018, h - 0.24, 0.015),
        new THREE.MeshStandardMaterial({ color: '#1e293b' })
      );
      seam.position.set(0, h * 0.46, d / 2 + 0.004);
      g.add(seam);
      for (const s of [-0.07, 0.07]) {
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.28, 8), chromeMat);
        handle.position.set(s, 1.05, d / 2 + 0.03);
        g.add(handle);
      }
    } else if (item.kind === 'toilet') {
      // Kaki & mangkuk kloset bulat
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.38, 14), ceramicMat);
      ped.position.set(0, 0.19, 0.08);
      ped.castShadow = true;
      g.add(ped);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.14, 16), ceramicMat);
      bowl.scale.set(1, 1, 1.25);
      bowl.position.set(0, 0.39, 0.1);
      g.add(bowl);
      const tank = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.18), ceramicMat);
      tank.position.set(0, 0.56, -0.2);
      tank.castShadow = true;
      g.add(tank);
      const flush = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 10), chromeMat);
      flush.position.set(0, 0.76, -0.2);
      g.add(flush);
    } else if (item.kind === 'sink') {
      const cab = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.72, d),
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.55 })
      );
      cab.position.y = 0.36;
      cab.castShadow = true;
      g.add(cab);
      const basin = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.34, w * 0.26, 0.12, 16), ceramicMat);
      basin.position.set(0, 0.78, 0.02);
      g.add(basin);
      const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.18, 8), chromeMat);
      faucet.position.set(0, 0.87, -d * 0.32);
      g.add(faucet);
      const mirror = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.86, 0.65, 0.03),
        new THREE.MeshStandardMaterial({ color: '#e0f2fe', metalness: 0.85, roughness: 0.08 })
      );
      mirror.position.set(0, 1.38, -d / 2 + 0.03);
      g.add(mirror);
    } else if (item.kind === 'tv') {
      const cabinet = new THREE.Mesh(new THREE.BoxGeometry(w, 0.44, d), woodDarkMat);
      cabinet.position.y = 0.22;
      cabinet.castShadow = true;
      g.add(cabinet);
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.86, 0.78, 0.055),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.12, metalness: 0.45 })
      );
      screen.position.set(0, 0.92, -0.05);
      screen.castShadow = true;
      g.add(screen);
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.18), chromeMat);
      stand.position.set(0, 0.48, -0.05);
      g.add(stand);
    } else if (item.kind === 'plant') {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.15, 0.38, 16),
        new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.78 })
      );
      pot.position.y = 0.19;
      pot.castShadow = true;
      g.add(pot);
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.22, 0.025, 8, 16),
        new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.75 })
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.38;
      g.add(rim);
      const leafColors = ['#16a34a', '#22c55e', '#15803d'];
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI * 2) / 4;
        const leaf = new THREE.Mesh(
          new THREE.SphereGeometry(0.2, 10, 8),
          new THREE.MeshStandardMaterial({ color: leafColors[i % 3], roughness: 0.82 })
        );
        leaf.scale.set(0.9, 1.35, 0.9);
        leaf.position.set(Math.cos(ang) * 0.1, 0.65 + (i % 2) * 0.12, Math.sin(ang) * 0.1);
        leaf.castShadow = true;
        g.add(leaf);
      }
    } else if (item.kind === 'car') {
      // Siluet samping mobil aerodinamis (bukan kotak tumpuk)
      const prof = new THREE.Shape();
      const hl = d / 2;
      prof.moveTo(-hl, 0.28);
      prof.lineTo(hl, 0.28);
      prof.lineTo(hl, 0.66);
      prof.lineTo(hl * 0.62, 0.78);
      prof.lineTo(hl * 0.28, 1.28);
      prof.lineTo(-hl * 0.45, 1.3);
      prof.lineTo(-hl * 0.82, 0.82);
      prof.lineTo(-hl, 0.76);
      prof.closePath();
      const bodyGeo = new THREE.ExtrudeGeometry(prof, { depth: w - 0.14, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 });
      bodyGeo.rotateY(Math.PI / 2);
      bodyGeo.translate(-(w - 0.14) / 2, 0, 0);
      const carMat = new THREE.MeshStandardMaterial({
        color: item.color || '#2563eb',
        metalness: 0.55,
        roughness: 0.24,
      });
      const body = new THREE.Mesh(bodyGeo, carMat);
      body.castShadow = true;
      g.add(body);
      // Kaca kabin gelap
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(w - 0.06, 0.38, d * 0.48),
        new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.8, roughness: 0.12 })
      );
      win.position.set(0, 1.04, -0.08);
      g.add(win);
      // Lampu depan
      const lampMat = new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#fde047', emissiveIntensity: 0.6 });
      for (const sx of [-1, 1]) {
        const hlLamp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.08), lampMat);
        hlLamp.position.set(sx * (w * 0.32), 0.56, hl + 0.02);
        g.add(hlLamp);
      }
      // Roda dengan velg silver
      const wheelMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.9 });
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 18), wheelMat);
          wh.rotation.z = Math.PI / 2;
          wh.position.set(sx * (w / 2 - 0.06), 0.32, sz * (d * 0.31));
          wh.castShadow = true;
          g.add(wh);
          const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.235, 14), chromeMat);
          rim.rotation.z = Math.PI / 2;
          rim.position.set(sx * (w / 2 - 0.06), 0.32, sz * (d * 0.31));
          g.add(rim);
        }
      }
    } else if (item.kind === 'armchair') {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.018, 0.18, 8), woodDarkMat);
          leg.position.set(sx * (w / 2 - 0.12), 0.09, sz * (d / 2 - 0.12));
          g.add(leg);
        }
      }
      const seat = new THREE.Mesh(new THREE.BoxGeometry(w - 0.16, 0.22, d - 0.12), mainMat);
      seat.position.set(0, 0.28, 0.04);
      seat.castShadow = true;
      g.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 0.44, 0.18), mainMat);
      back.position.set(0, 0.56, -d / 2 + 0.12);
      back.rotation.x = -0.12;
      back.castShadow = true;
      g.add(back);
      for (const s of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, d - 0.08, 10), mainMat);
        arm.rotation.x = Math.PI / 2;
        arm.position.set(s * (w / 2 - 0.09), 0.44, 0);
        g.add(arm);
        const armB = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, d - 0.08), mainMat);
        armB.position.set(s * (w / 2 - 0.09), 0.32, 0);
        g.add(armB);
      }
    } else if (item.kind === 'coffee-table') {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.055, 24), mainMat);
      top.scale.set(w / 2, 1, d / 2);
      top.position.y = h - 0.028;
      top.castShadow = true;
      top.receiveShadow = true;
      g.add(top);
      const shelf = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.03, 20), woodDarkMat);
      shelf.scale.set(w / 2, 1, d / 2);
      shelf.position.y = h * 0.42;
      g.add(shelf);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.018, h - 0.04, 8), woodDarkMat);
          leg.position.set(sx * (w * 0.28), (h - 0.04) / 2, sz * (d * 0.26));
          g.add(leg);
        }
      }
    } else if (item.kind === 'rug') {
      const rug = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.022, d),
        new THREE.MeshStandardMaterial({ color: item.color || '#94a3b8', roughness: 0.96 })
      );
      rug.position.y = 0.011;
      rug.receiveShadow = true;
      g.add(rug);
      const border = new THREE.Mesh(
        new THREE.BoxGeometry(w - 0.22, 0.026, d - 0.22),
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.98 })
      );
      border.position.y = 0.013;
      border.receiveShadow = true;
      g.add(border);
    } else if (item.kind === 'bookshelf') {
      const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.04), woodDarkMat);
      back.position.set(0, h / 2, -d / 2 + 0.02);
      back.castShadow = true;
      g.add(back);
      for (const s of [-1, 1]) {
        const side = new THREE.Mesh(new THREE.BoxGeometry(0.04, h, d), mainMat);
        side.position.set(s * (w / 2 - 0.02), h / 2, 0);
        side.castShadow = true;
        g.add(side);
      }
      const bookColors = ['#ef4444', '#3b82f6', '#f59e0b', '#10b981', '#8b5cf6', '#f1f5f9'];
      const levels = 4;
      for (let i = 0; i <= levels; i++) {
        const sy = 0.04 + ((h - 0.08) * i) / levels;
        const plank = new THREE.Mesh(new THREE.BoxGeometry(w, 0.035, d), mainMat);
        plank.position.set(0, sy, 0);
        g.add(plank);
        if (i < levels) {
          for (let b = 0; b < 5; b++) {
            const bh = 0.24 + ((i + b) % 3) * 0.04;
            const bx = -w * 0.36 + b * (w * 0.16);
            const book = new THREE.Mesh(
              new THREE.BoxGeometry(0.06, bh, d * 0.62),
              new THREE.MeshStandardMaterial({ color: bookColors[(i * 3 + b) % bookColors.length], roughness: 0.8 })
            );
            book.position.set(bx, sy + bh / 2 + 0.018, 0.02);
            g.add(book);
          }
        }
      }
    } else if (item.kind === 'floor-lamp') {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.04, 16), chromeMat);
      base.position.y = 0.02;
      g.add(base);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, h - 0.26, 10), chromeMat);
      pole.position.y = (h - 0.26) / 2 + 0.04;
      pole.castShadow = true;
      g.add(pole);
      const shade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.22, 0.32, 18, 1, true),
        new THREE.MeshStandardMaterial({
          color: item.color || '#fef3c7',
          emissive: '#fbbf24',
          emissiveIntensity: 0.38,
          side: THREE.DoubleSide,
          roughness: 0.8,
        })
      );
      shade.position.y = h - 0.16;
      g.add(shade);
    } else if (item.kind === 'ac') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ceramicMat);
      body.position.y = 2.35;
      body.castShadow = true;
      g.add(body);
      const vent = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.9, 0.06, 0.03),
        new THREE.MeshStandardMaterial({ color: '#1e293b' })
      );
      vent.position.set(0, 2.24, d / 2 - 0.01);
      g.add(vent);
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.016, 8, 8),
        new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 0.9 })
      );
      led.position.set(w * 0.36, 2.36, d / 2 + 0.005);
      g.add(led);
    } else if (item.kind === 'single-bed') {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, d), woodDarkMat);
      frame.position.y = 0.12;
      frame.castShadow = true;
      g.add(frame);
      const mattress = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.22, d - 0.06), ceramicMat);
      mattress.position.y = 0.34;
      mattress.castShadow = true;
      g.add(mattress);
      const blanket = new THREE.Mesh(new THREE.BoxGeometry(w - 0.03, 0.12, d * 0.62), mainMat);
      blanket.position.set(0, 0.41, d * 0.16);
      g.add(blanket);
      const head = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.92, 0.1), woodDarkMat);
      head.position.set(0, 0.46, -d / 2 + 0.05);
      g.add(head);
      const pil = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8), ceramicMat);
      pil.scale.set(1.28, 0.36, 0.8);
      pil.position.set(0, 0.5, -d / 2 + 0.34);
      g.add(pil);
    } else if (item.kind === 'nightstand') {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.12, d), mainMat);
      cab.position.y = 0.12 + (h - 0.12) / 2;
      cab.castShadow = true;
      g.add(cab);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), chromeMat);
      knob.position.set(0, h * 0.65, d / 2 + 0.02);
      g.add(knob);
      // Lampu tidur kecil di atas nakas
      const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.12, 12), chromeMat);
      lampBase.position.set(0, h + 0.06, 0);
      g.add(lampBase);
      const shade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.13, 0.18, 12),
        new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#fbbf24', emissiveIntensity: 0.35 })
      );
      shade.position.set(0, h + 0.21, 0);
      g.add(shade);
    } else if (item.kind === 'desk') {
      const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.055, d), mainMat);
      top.position.y = h - 0.028;
      top.castShadow = true;
      g.add(top);
      for (const sx of [-1, 1]) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.05, h - 0.05, d - 0.06), woodDarkMat);
        panel.position.set(sx * (w / 2 - 0.06), (h - 0.05) / 2, 0);
        panel.castShadow = true;
        g.add(panel);
      }
      // Monitor & keyboard laptop/PC
      const monStand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.14), chromeMat);
      monStand.position.set(0, h + 0.06, -d * 0.22);
      g.add(monStand);
      const mon = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.34, 0.03),
        new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.45, roughness: 0.2 })
      );
      mon.position.set(0, h + 0.27, -d * 0.24);
      g.add(mon);
      const kb = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.02, 0.14),
        new THREE.MeshStandardMaterial({ color: '#334155' })
      );
      kb.position.set(0, h + 0.01, d * 0.12);
      g.add(kb);
    } else if (item.kind === 'dressing-table') {
      const desk = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, d), mainMat);
      desk.position.y = 0.68;
      desk.castShadow = true;
      g.add(desk);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.018, 0.62, 8), woodDarkMat);
          leg.position.set(sx * (w / 2 - 0.07), 0.31, sz * (d / 2 - 0.06));
          g.add(leg);
        }
      }
      // Cermin oval di atas meja rias
      const mirrorFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 20), woodDarkMat);
      mirrorFrame.rotation.x = Math.PI / 2;
      mirrorFrame.scale.set(1, 1, 1.3);
      mirrorFrame.position.set(0, 1.14, -d / 2 + 0.04);
      g.add(mirrorFrame);
      const mirrorGlass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.045, 20),
        new THREE.MeshStandardMaterial({ color: '#e0f2fe', metalness: 0.9, roughness: 0.06 })
      );
      mirrorGlass.rotation.x = Math.PI / 2;
      mirrorGlass.scale.set(1, 1, 1.28);
      mirrorGlass.position.set(0, 1.14, -d / 2 + 0.045);
      g.add(mirrorGlass);
    } else if (item.kind === 'island') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, h - 0.07, d - 0.16), mainMat);
      base.position.y = (h - 0.07) / 2;
      base.castShadow = true;
      g.add(base);
      const top = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.07, d),
        new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.2 })
      );
      top.position.y = h - 0.035;
      top.castShadow = true;
      top.receiveShadow = true;
      g.add(top);
    } else if (item.kind === 'fridge') {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color: item.color || '#cbd5e1', metalness: 0.52, roughness: 0.28 })
      );
      body.position.y = h / 2;
      body.castShadow = true;
      g.add(body);
      const seamV = new THREE.Mesh(
        new THREE.BoxGeometry(0.015, h - 0.08, 0.015),
        new THREE.MeshStandardMaterial({ color: '#334155' })
      );
      seamV.position.set(0, h / 2, d / 2 + 0.005);
      g.add(seamV);
      for (const s of [-0.07, 0.07]) {
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.48, 8), chromeMat);
        handle.position.set(s, h * 0.62, d / 2 + 0.035);
        g.add(handle);
      }
    } else if (item.kind === 'stove') {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(w, h - 0.04, d),
        new THREE.MeshStandardMaterial({ color: item.color || '#1e293b', metalness: 0.45, roughness: 0.32 })
      );
      body.position.y = (h - 0.04) / 2;
      body.castShadow = true;
      g.add(body);
      const ovenWin = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.72, 0.36, 0.02),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.12, metalness: 0.7 })
      );
      ovenWin.position.set(0, 0.42, d / 2 + 0.006);
      g.add(ovenWin);
      const ovenBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, w * 0.76, 8), chromeMat);
      ovenBar.rotation.z = Math.PI / 2;
      ovenBar.position.set(0, 0.66, d / 2 + 0.04);
      g.add(ovenBar);
      for (const sx of [-0.16, 0.16]) {
        for (const sz of [-0.15, 0.15]) {
          const burner = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.014, 6, 16), chromeMat);
          burner.rotation.x = Math.PI / 2;
          burner.position.set(sx, h - 0.01, sz);
          g.add(burner);
        }
      }
    } else if (item.kind === 'washing-machine') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ceramicMat);
      body.position.y = h / 2;
      body.castShadow = true;
      g.add(body);
      const doorRing = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.028, 10, 22), chromeMat);
      doorRing.position.set(0, h * 0.44, d / 2 + 0.012);
      g.add(doorRing);
      const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.03, 20),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.18, metalness: 0.6 })
      );
      drum.rotation.x = Math.PI / 2;
      drum.position.set(0, h * 0.44, d / 2 + 0.005);
      g.add(drum);
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 12), chromeMat);
      dial.rotation.x = Math.PI / 2;
      dial.position.set(0, h - 0.09, d / 2 + 0.015);
      g.add(dial);
    } else if (item.kind === 'shower') {
      const tray = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), ceramicMat);
      tray.position.y = 0.04;
      tray.receiveShadow = true;
      g.add(tray);
      const pGlass = new THREE.MeshPhysicalMaterial({
        color: '#bae6fd',
        transparent: true,
        opacity: 0.32,
        roughness: 0.08,
      });
      const glassWall = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.025), pGlass);
      glassWall.position.set(0, h / 2, d / 2 - 0.02);
      g.add(glassWall);
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, h - 0.18, 8), chromeMat);
      pipe.position.set(0, (h - 0.18) / 2 + 0.08, -d / 2 + 0.08);
      g.add(pipe);
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.025, 16), chromeMat);
      head.position.set(0, h - 0.14, -d / 2 + 0.24);
      g.add(head);
    } else if (item.kind === 'bathtub') {
      const outer = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ceramicMat);
      outer.position.y = h / 2;
      outer.castShadow = true;
      g.add(outer);
      const water = new THREE.Mesh(
        new THREE.CylinderGeometry(1, 1, 0.04, 20),
        new THREE.MeshStandardMaterial({ color: '#7dd3fc', roughness: 0.15, metalness: 0.15 })
      );
      water.scale.set(w * 0.38, 1, d * 0.42);
      water.position.y = h + 0.002;
      g.add(water);
      const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.26, 8), chromeMat);
      faucet.position.set(0, h + 0.13, -d / 2 + 0.12);
      g.add(faucet);
    } else if (item.kind === 'bench') {
      for (const s of [-1, 1]) {
        const legF = new THREE.Mesh(
          new THREE.BoxGeometry(0.06, 0.44, d * 0.9),
          new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.6 })
        );
        legF.position.set(s * (w / 2 - 0.14), 0.22, 0);
        legF.castShadow = true;
        g.add(legF);
        const legB = new THREE.Mesh(
          new THREE.BoxGeometry(0.055, 0.82, 0.055),
          new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.6 })
        );
        legB.position.set(s * (w / 2 - 0.14), 0.41, -d / 2 + 0.05);
        g.add(legB);
      }
      for (let i = 0; i < 3; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(w, 0.045, 0.12), mainMat);
        slat.position.set(0, 0.44, -d * 0.28 + i * 0.15);
        slat.castShadow = true;
        g.add(slat);
      }
      const backSlat = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, 0.045), mainMat);
      backSlat.position.set(0, 0.72, -d / 2 + 0.06);
      g.add(backSlat);
    } else if (item.kind === 'motorcycle') {
      const wheelMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.9 });
      for (const sz of [-d * 0.34, d * 0.34]) {
        const wh = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.075, 10, 18), wheelMat);
        wh.rotation.y = Math.PI / 2;
        wh.position.set(0, 0.33, sz);
        wh.castShadow = true;
        g.add(wh);
      }
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, d * 0.66), mainMat);
      chassis.position.set(0, 0.56, 0);
      chassis.castShadow = true;
      g.add(chassis);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, d * 0.4), wheelMat);
      seat.position.set(0, 0.78, -d * 0.08);
      g.add(seat);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.66, 8), chromeMat);
      handle.rotation.z = Math.PI / 2;
      handle.position.set(0, 0.98, d * 0.24);
      g.add(handle);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.5, 8), mainMat);
      stem.position.set(0, 0.76, d * 0.26);
      stem.rotation.x = -0.25;
      g.add(stem);
    } else if (item.kind === 'water-tank') {
      const tankMat = new THREE.MeshStandardMaterial({ color: item.color || '#0284c7', roughness: 0.35, metalness: 0.08 });
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.46, w * 0.46, h * 0.8, 22), tankMat);
      cyl.position.y = h * 0.42;
      cyl.castShadow = true;
      g.add(cyl);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(w * 0.46, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), tankMat);
      dome.scale.y = 0.42;
      dome.position.y = h * 0.82;
      g.add(dome);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.08, 12), new THREE.MeshStandardMaterial({ color: '#0f172a' }));
      cap.position.y = h * 0.99;
      g.add(cap);
    } else if (item.kind === 'fence') {
      // Pagar besi minimalis (tiang ujung, rel atas/bawah, kisi vertikal rapat, plint bawah)
      const metalMat = new THREE.MeshStandardMaterial({ color: item.color || '#1e293b', metalness: 0.58, roughness: 0.36 });
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.16, Math.max(0.16, d + 0.04)),
        new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.88 })
      );
      plinth.position.y = 0.08;
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      g.add(plinth);
      for (const s of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, h, Math.max(0.1, d)), metalMat);
        post.position.set(s * (w / 2 - 0.05), h / 2, 0);
        post.castShadow = true;
        g.add(post);
      }
      for (const ry of [0.24, h - 0.08]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.05, 0.05), metalMat);
        rail.position.set(0, ry, 0);
        g.add(rail);
      }
      const barCount = Math.max(4, Math.floor((w - 0.2) / 0.14));
      for (let i = 0; i <= barCount; i++) {
        const bx = -(w / 2 - 0.16) + ((w - 0.32) * i) / Math.max(1, barCount);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.032, h - 0.24, 0.032), metalMat);
        bar.position.set(bx, 0.16 + (h - 0.24) / 2, 0);
        bar.castShadow = true;
        g.add(bar);
      }
    } else if (item.kind === 'gate') {
      // Pintu pagar geser kombinasi pilar batu + bilah kayu horizontal + rangka besi
      const pillarMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.86 });
      const steelMat = new THREE.MeshStandardMaterial({ color: item.color || '#334155', metalness: 0.62, roughness: 0.34 });
      const slatMat = new THREE.MeshStandardMaterial({ color: '#8c5a32', roughness: 0.62 });
      const pH = h + 0.18;
      for (const s of [-1, 1]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.32, pH, 0.32), pillarMat);
        pil.position.set(s * (w / 2 - 0.16), pH / 2, 0);
        pil.castShadow = true;
        pil.receiveShadow = true;
        g.add(pil);
        const cap = new THREE.Mesh(
          new THREE.BoxGeometry(0.38, 0.08, 0.38),
          new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.7 })
        );
        cap.position.set(s * (w / 2 - 0.16), pH + 0.04, 0);
        g.add(cap);
      }
      const gateW = Math.max(0.8, w - 0.64);
      const track = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, 0.08), steelMat);
      track.position.y = 0.02;
      g.add(track);
      const frameT = new THREE.Mesh(new THREE.BoxGeometry(gateW, 0.06, 0.06), steelMat);
      frameT.position.y = h - 0.03;
      g.add(frameT);
      const frameB = frameT.clone();
      frameB.position.y = 0.1;
      g.add(frameB);
      for (const s of [-1, 1]) {
        const frameS = new THREE.Mesh(new THREE.BoxGeometry(0.06, h - 0.06, 0.06), steelMat);
        frameS.position.set(s * (gateW / 2 - 0.03), h / 2 + 0.04, 0);
        g.add(frameS);
      }
      const slats = Math.max(4, Math.floor((h - 0.22) / 0.17));
      for (let i = 0; i < slats; i++) {
        const sy = 0.2 + ((h - 0.34) * i) / Math.max(1, slats - 1);
        const slat = new THREE.Mesh(new THREE.BoxGeometry(gateW - 0.1, 0.11, 0.035), slatMat);
        slat.position.set(0, sy, 0);
        slat.castShadow = true;
        g.add(slat);
      }
    } else if (item.kind === 'fence-wall') {
      // Dinding pagar tembok lengkap plint batu, pilar kolom & topi tembok
      const wallMat = new THREE.MeshStandardMaterial({ color: item.color || '#e2e8f0', roughness: 0.9 });
      const stoneMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.84 });
      const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, d + 0.04), stoneMat);
      base.position.y = 0.14;
      base.castShadow = true;
      base.receiveShadow = true;
      g.add(base);
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, Math.max(0.4, h - 0.36), d), wallMat);
      body.position.y = 0.28 + Math.max(0.4, h - 0.36) / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);
      const coping = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.09, d + 0.1), stoneMat);
      coping.position.y = h - 0.045;
      coping.castShadow = true;
      g.add(coping);
      // Pilar dekoratif di kedua ujung & tengah
      const pilCount = w >= 4.2 ? 3 : 2;
      for (let i = 0; i < pilCount; i++) {
        const px = pilCount === 2 ? (i === 0 ? -w / 2 + 0.14 : w / 2 - 0.14) : -w / 2 + 0.14 + ((w - 0.28) * i) / 2;
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.28, h + 0.08, d + 0.1), wallMat);
        pil.position.set(px, (h + 0.08) / 2, 0);
        pil.castShadow = true;
        g.add(pil);
        const pCap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, d + 0.16), stoneMat);
        pCap.position.set(px, h + 0.1, 0);
        g.add(pCap);
      }
    } else if (item.kind === 'canopy') {
      // Kanopi luar modern (tiang baja hollow, balok keliling, kaso, & atap kaca/polikarbonat)
      const steelMat = new THREE.MeshStandardMaterial({ color: item.color || '#334155', metalness: 0.62, roughness: 0.34 });
      const sheetMat = new THREE.MeshPhysicalMaterial({
        color: '#bae6fd',
        transparent: true,
        opacity: 0.42,
        roughness: 0.12,
        metalness: 0.1,
        side: THREE.DoubleSide,
      });
      const colH = h - 0.1;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const px = sx * (w / 2 - 0.1);
          const pz = sz * (d / 2 - 0.1);
          const ch = sz > 0 ? colH - 0.22 : colH; // sedikit miring ke depan untuk aliran air hujan
          const col = new THREE.Mesh(new THREE.BoxGeometry(0.1, ch, 0.1), steelMat);
          col.position.set(px, ch / 2, pz);
          col.castShadow = true;
          g.add(col);
          const plate = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.2), steelMat);
          plate.position.set(px, 0.02, pz);
          g.add(plate);
        }
      }
      const roofGroup = new THREE.Group();
      roofGroup.position.set(0, colH - 0.11, 0);
      roofGroup.rotation.x = Math.atan2(0.22, Math.max(1, d - 0.2));
      const beamF = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, 0.09), steelMat);
      beamF.position.set(0, 0, d / 2 - 0.05);
      roofGroup.add(beamF);
      const beamB = beamF.clone();
      beamB.position.z = -(d / 2 - 0.05);
      roofGroup.add(beamB);
      for (const s of [-1, 1]) {
        const beamS = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, d), steelMat);
        beamS.position.set(s * (w / 2 - 0.05), 0, 0);
        roofGroup.add(beamS);
      }
      const rafterCount = Math.max(3, Math.floor(w / 0.72));
      for (let i = 1; i < rafterCount; i++) {
        const rx = -w / 2 + (w * i) / rafterCount;
        const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, d - 0.08), steelMat);
        rafter.position.set(rx, 0, 0);
        roofGroup.add(rafter);
      }
      const sheet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, 0.035, d + 0.22), sheetMat);
      sheet.position.y = 0.065;
      sheet.castShadow = true;
      roofGroup.add(sheet);
      g.add(roofGroup);
    } else if (item.kind === 'tiered-canopy') {
      // Kanopi Balkon Bertingkat (2 Lantai) sesuai referensi:
      // - Tingkat 1: tiang baja hitam, rangka balok + kaso-kaso, atap kaca buram/polikarbonat
      // - Balkon tengah: railing kaca tempered + handrail hitam di 3 sisi (terbuka ke belakang)
      // - Tingkat 2: kanopi overhang dengan lisplang bertingkat, plafon kayu hangat & 4 lampu downlight LED
      const steelMat = new THREE.MeshStandardMaterial({ color: item.color || '#27272a', metalness: 0.62, roughness: 0.34 });
      const frostedMat = new THREE.MeshPhysicalMaterial({
        color: '#e2e8f0',
        transparent: true,
        opacity: 0.56,
        roughness: 0.22,
        metalness: 0.08,
        side: THREE.DoubleSide,
      });
      const railGlassMat = new THREE.MeshPhysicalMaterial({
        color: '#bae6fd',
        transparent: true,
        opacity: 0.34,
        roughness: 0.06,
        metalness: 0.14,
        side: THREE.DoubleSide,
      });
      const soffitTex = this.getTexture('wood');
      soffitTex.repeat.set(Math.max(1.5, w / 1.4), Math.max(1.5, d / 1.4));
      const woodSoffitMat = new THREE.MeshStandardMaterial({
        color: '#a85d32',
        map: soffitTex,
        roughness: 0.62,
        metalness: 0.04,
      });

      const deckH = h >= 4.5 ? h * 0.51 : Math.max(2.6, h * 0.52); // ~3.2m (sejajar dak Lt 2)
      const topH = Math.max(deckH + 2.4, h); // ~6.3m

      // === TINGKAT 1: Tiang baja kokoh + rangka balok + kaso ===
      const colSize = 0.15;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const px = sx * (w / 2 - colSize / 2);
          const pz = sz * (d / 2 - colSize / 2);
          const col = new THREE.Mesh(new THREE.BoxGeometry(colSize, deckH, colSize), steelMat);
          col.position.set(px, deckH / 2, pz);
          col.castShadow = true;
          col.receiveShadow = true;
          g.add(col);
          // Sepatu / baseplate tiang
          const base = new THREE.Mesh(new THREE.BoxGeometry(colSize + 0.08, 0.05, colSize + 0.08), steelMat);
          base.position.set(px, 0.025, pz);
          g.add(base);
        }
      }

      // Balok tepi keliling Tingkat 1
      const beamH = 0.2;
      for (const sz of [-1, 1]) {
        const bFB = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, beamH, 0.13), steelMat);
        bFB.position.set(0, deckH - beamH / 2, sz * (d / 2 - 0.065));
        bFB.castShadow = true;
        g.add(bFB);
      }
      for (const sx of [-1, 1]) {
        const bSide = new THREE.Mesh(new THREE.BoxGeometry(0.13, beamH, d), steelMat);
        bSide.position.set(sx * (w / 2 - 0.065), deckH - beamH / 2, 0);
        bSide.castShadow = true;
        g.add(bSide);
      }

      // Kaso-kaso baja rapat terlihat dari bawah kanopi
      const rafterCount = Math.max(4, Math.floor(w / 0.62));
      for (let i = 1; i < rafterCount; i++) {
        const rx = -w / 2 + (w * i) / rafterCount;
        const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, d - 0.14), steelMat);
        rafter.position.set(rx, deckH - 0.1, 0);
        rafter.castShadow = true;
        g.add(rafter);
      }
      // Tulangan silang tengah
      const purlin = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, 0.06, 0.06), steelMat);
      purlin.position.set(0, deckH - 0.06, 0);
      g.add(purlin);

      // Lapisan kaca buram / polikarbonat atas kanopi 1
      const sheet1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.045, d + 0.12), frostedMat);
      sheet1.position.set(0, deckH + 0.022, 0);
      sheet1.castShadow = true;
      sheet1.receiveShadow = true;
      g.add(sheet1);

      // Lis tipis overhang keliling dek balkon
      const lipMat = new THREE.MeshStandardMaterial({ color: '#18181b', metalness: 0.65, roughness: 0.3 });
      const lip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.065, d + 0.24), lipMat);
      lip.position.set(0, deckH + 0.02, 0);
      g.add(lip);

      // === BALKON TENGAH: Railing Kaca Tempered 3 Sisi + Handrail Hitam ===
      const railH = 1.05;
      const railY = deckH + 0.05;
      const glassH = railH - 0.06;
      const edgeX = w / 2 - 0.05;
      const edgeZ = d / 2 - 0.05;

      // Panel kaca depan
      const gFront = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, glassH, 0.026), railGlassMat);
      gFront.position.set(0, railY + glassH / 2, edgeZ);
      g.add(gFront);
      // Handrail hitam depan
      const hFront = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.055, 0.065), steelMat);
      hFront.position.set(0, railY + railH - 0.02, edgeZ);
      g.add(hFront);

      // Penjepit / tiang tipis antar panel kaca depan
      const clampCount = Math.max(2, Math.floor(w / 1.4));
      for (let i = 1; i < clampCount; i++) {
        const cx = -w / 2 + (w * i) / clampCount;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.032, railH, 0.045), steelMat);
        post.position.set(cx, railY + railH / 2, edgeZ);
        g.add(post);
      }

      // Panel kaca & handrail samping kiri dan kanan
      for (const sx of [-1, 1]) {
        const gSide = new THREE.Mesh(new THREE.BoxGeometry(0.026, glassH, d - 0.1), railGlassMat);
        gSide.position.set(sx * edgeX, railY + glassH / 2, 0);
        g.add(gSide);
        const hSide = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.055, d + 0.04), steelMat);
        hSide.position.set(sx * edgeX, railY + railH - 0.02, 0);
        g.add(hSide);
        // Tiang sudut kecil railing
        const cornerPost = new THREE.Mesh(new THREE.BoxGeometry(0.05, railH, 0.05), steelMat);
        cornerPost.position.set(sx * edgeX, railY + railH / 2, edgeZ);
        g.add(cornerPost);
      }

      // === TINGKAT 2: Tiang ramping + Overhang Plafon Kayu + Lisplang Bertingkat + Downlight ===
      const upperSpanH = topH - deckH;
      const uColSize = 0.085;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          // Tiang belakang & depan ramping menopang atap atas
          const ux = sx * (w / 2 - 0.16);
          const uz = sz * (d / 2 - 0.18);
          const uCol = new THREE.Mesh(new THREE.BoxGeometry(uColSize, upperSpanH, uColSize), steelMat);
          uCol.position.set(ux, deckH + upperSpanH / 2, uz);
          uCol.castShadow = true;
          g.add(uCol);
        }
      }

      // Atap atas dengan sedikit overhang ke depan & samping agar gagah seperti di foto
      const tW = w + 0.55;
      const tD = d + 0.65;
      const tZ = 0.16;

      // Plafon kayu hangat di bagian bawah atap atas
      const soffit = new THREE.Mesh(new THREE.BoxGeometry(tW - 0.18, 0.06, tD - 0.18), woodSoffitMat);
      soffit.position.set(0, topH - 0.03, tZ);
      soffit.receiveShadow = true;
      g.add(soffit);

      // Lisplang bertingkat (stepped fascia hitam modern)
      const fasciaLower = new THREE.Mesh(new THREE.BoxGeometry(tW + 0.02, 0.11, tD + 0.02), steelMat);
      fasciaLower.position.set(0, topH + 0.04, tZ);
      fasciaLower.castShadow = true;
      g.add(fasciaLower);
      const fasciaUpper = new THREE.Mesh(new THREE.BoxGeometry(tW + 0.24, 0.12, tD + 0.24), lipMat);
      fasciaUpper.position.set(0, topH + 0.15, tZ);
      fasciaUpper.castShadow = true;
      fasciaUpper.receiveShadow = true;
      g.add(fasciaUpper);
      // Penutup atap tipis bagian atas
      const topRoofCap = new THREE.Mesh(
        new THREE.BoxGeometry(tW + 0.28, 0.05, tD + 0.28),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5, metalness: 0.4 })
      );
      topRoofCap.position.set(0, topH + 0.22, tZ);
      g.add(topRoofCap);

      // 4 Lampu Downlight LED hangat tertanam di plafon kayu!
      const ledMat = new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        emissive: '#fbbf24',
        emissiveIntensity: 1.8,
        roughness: 0.2,
      });
      const ringMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.4 });
      const lxOff = Math.min(1.15, tW * 0.24);
      const lzOff = Math.min(0.95, tD * 0.23);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const lx = sx * lxOff;
          const lz = tZ + sz * lzOff;
          const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.015, 14), ringMat);
          ring.position.set(lx, topH - 0.062, lz);
          g.add(ring);
          const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.018, 14), ledMat);
          bulb.position.set(lx, topH - 0.064, lz);
          g.add(bulb);
        }
      }
      // Cahaya lembut ke arah balkon di bawahnya (terutama cantik saat Sore / Malam)
      const spotGlow = new THREE.PointLight('#fde68a', 0, 9, 1.8);
      spotGlow.position.set(0, topH - 0.35, tZ);
      g.add(spotGlow);
      this.interiorLights.push(spotGlow);
    } else if (item.kind === 'wood-loft') {
      // Loft / Kanopi Bertingkat Kayu Dalam Ruangan (sesuai referensi tiny-house):
      // - Dek papan kayu hangat melayang (tanpa tiang sudut yang menghalangi bawah)
      // - Balok fascia depan cokelat tua tebal + lis samping/belakang rapi
      // - Rel pipa besi hitam di depan balok untuk tangga geser
      // - Tangga kayu gelap ramping dengan roller hook besi di sisi kiri depan
      const woodColor = item.color || '#a87442';
      const topWoodTex = this.getTexture('wood');
      topWoodTex.repeat.set(Math.max(1.5, w / 1.15), Math.max(1.2, d / 1.15));
      const topWoodMat = new THREE.MeshStandardMaterial({
        color: woodColor,
        map: topWoodTex,
        roughness: 0.58,
        metalness: 0.02,
      });
      const soffitTex = this.getTexture('wood');
      soffitTex.repeat.set(Math.max(1.5, w / 1.2), Math.max(1.2, d / 1.2));
      const soffitMat = new THREE.MeshStandardMaterial({
        color: '#6b472a',
        map: soffitTex,
        roughness: 0.72,
      });
      const beamMat = new THREE.MeshStandardMaterial({
        color: '#3f2a18',
        roughness: 0.62,
        metalness: 0.04,
      });
      const ironMat = new THREE.MeshStandardMaterial({
        color: '#18181b',
        metalness: 0.74,
        roughness: 0.3,
      });
      const ladderMat = new THREE.MeshStandardMaterial({
        color: '#33302d',
        roughness: 0.76,
        metalness: 0.06,
      });
      const rungMat = new THREE.MeshStandardMaterial({
        color: '#423c37',
        roughness: 0.68,
        metalness: 0.04,
      });

      const deckThick = 0.15;
      const beamH = 0.19;
      const beamD = 0.075;
      const deckTopY = Math.max(1.75, h);
      const deckBotY = deckTopY - deckThick;

      // Lapisan lantai kayu atas (flush di deckTopY)
      const topSlab = new THREE.Mesh(
        new THREE.BoxGeometry(w, deckThick - 0.035, d - beamD),
        topWoodMat
      );
      topSlab.position.set(0, deckTopY - (deckThick - 0.035) / 2, -beamD / 2);
      topSlab.castShadow = true;
      topSlab.receiveShadow = true;
      g.add(topSlab);

      // Plafon kayu bawah (soffit) agar tampak rapi dari bawah
      const soffit = new THREE.Mesh(
        new THREE.BoxGeometry(w - 0.01, 0.035, d - beamD),
        soffitMat
      );
      soffit.position.set(0, deckBotY + 0.0175, -beamD / 2);
      soffit.castShadow = true;
      soffit.receiveShadow = true;
      g.add(soffit);

      // Balok fascia depan cokelat tua tebal (ciri khas loft kayu referensi)
      const frontBeam = new THREE.Mesh(new THREE.BoxGeometry(w, beamH, beamD), beamMat);
      frontBeam.position.set(0, deckTopY - beamH / 2, d / 2 - beamD / 2);
      frontBeam.castShadow = true;
      frontBeam.receiveShadow = true;
      g.add(frontBeam);

      // Lis samping & belakang tipis serta cleat penyangga dinding tersembunyi
      for (const sx of [-1, 1]) {
        const sideTrim = new THREE.Mesh(new THREE.BoxGeometry(0.028, deckThick, d - beamD), beamMat);
        sideTrim.position.set(sx * (w / 2 - 0.014), deckTopY - deckThick / 2, -beamD / 2);
        g.add(sideTrim);

        const sideCleat = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.065, d - beamD - 0.06), beamMat);
        sideCleat.position.set(sx * (w / 2 - 0.02), deckBotY - 0.032, -beamD / 2);
        g.add(sideCleat);
      }
      const backCleat = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.065, 0.04), beamMat);
      backCleat.position.set(0, deckBotY - 0.032, -d / 2 + 0.02);
      g.add(backCleat);

      // Lampu downlight kecil hangat tertanam di bawah dek loft (nyala saat mode malam/sore)
      const loftLedMat = new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        emissive: '#fbbf24',
        emissiveIntensity: 1.5,
        roughness: 0.2,
      });
      const lampCount = w >= 2.8 ? 3 : 2;
      for (let i = 0; i < lampCount; i++) {
        const lx = lampCount === 1 ? 0 : -w * 0.28 + (w * 0.56 * i) / (lampCount - 1);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.012, 12), loftLedMat);
        lamp.position.set(lx, deckBotY - 0.006, -0.08);
        g.add(lamp);
      }
      const loftGlow = new THREE.PointLight('#fde68a', 0, 8, 1.7);
      loftGlow.position.set(0, deckBotY - 0.25, -0.08);
      g.add(loftGlow);
      this.interiorLights.push(loftGlow);

      // Rel pipa besi hitam horizontal untuk tangga geser di depan balok fascia
      const railY = deckTopY - beamH * 0.56;
      const railZ = d / 2 + 0.06;
      const railLen = Math.max(0.8, w - 0.14);
      const railPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, railLen, 14), ironMat);
      railPipe.rotation.z = Math.PI / 2;
      railPipe.position.set(0, railY, railZ);
      railPipe.castShadow = true;
      g.add(railPipe);

      // End-stop caps di kedua ujung rel
      for (const sx of [-1, 1]) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.022, 12), ironMat);
        cap.rotation.z = Math.PI / 2;
        cap.position.set(sx * (railLen / 2 + 0.004), railY, railZ);
        g.add(cap);
      }

      // Bracket penyangga pipa rel ke balok fascia depan
      const bracketCount = Math.max(3, Math.round(railLen / 0.72) + 1);
      for (let i = 0; i < bracketCount; i++) {
        const bx = -railLen * 0.46 + (railLen * 0.92 * i) / (bracketCount - 1);
        const brk = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.062, 10), ironMat);
        brk.rotation.x = Math.PI / 2;
        brk.position.set(bx, railY, d / 2 + 0.03);
        g.add(brk);
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 10), ironMat);
        plate.rotation.x = Math.PI / 2;
        plate.position.set(bx, railY, d / 2 + 0.006);
        g.add(plate);
      }

      // Tangga kayu gelap ramping (library ladder) miring di sisi kiri depan
      const ladderW = Math.min(0.56, Math.max(0.42, w * 0.18));
      const ladderCX = -w / 2 + ladderW / 2 + Math.min(0.26, Math.max(0.1, w * 0.08));
      const stileW = 0.042;
      const stileD = 0.082;
      const topZ = railZ + 0.022;
      const topY = railY;
      const run = Math.min(0.74, Math.max(0.44, deckTopY * 0.28));
      const botZ = topZ + run;
      const stileLen = Math.hypot(topY, run);
      const tiltAng = Math.atan2(run, topY);

      for (const side of [-1, 1]) {
        const sx = ladderCX + side * (ladderW / 2 - stileW / 2);
        const stile = new THREE.Mesh(new THREE.BoxGeometry(stileW, stileLen, stileD), ladderMat);
        stile.position.set(sx, topY / 2, (topZ + botZ) / 2);
        stile.rotation.x = -tiltAng;
        stile.castShadow = true;
        stile.receiveShadow = true;
        g.add(stile);

        // Kait roller besi hitam yang menggantung tangga ke rel pipa
        const hookStrap = new THREE.Mesh(new THREE.BoxGeometry(stileW + 0.008, 0.13, 0.022), ironMat);
        hookStrap.position.set(sx, railY - 0.02, topZ - 0.004);
        g.add(hookStrap);
        const hookArm = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.024, 0.06), ironMat);
        hookArm.position.set(sx, railY + 0.04, (railZ + topZ) / 2);
        g.add(hookArm);
        const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.018, 12), ironMat);
        roller.rotation.z = Math.PI / 2;
        roller.position.set(sx, railY + 0.042, railZ);
        g.add(roller);

        // Alas karet kecil di kaki tangga agar rata di lantai
        const foot = new THREE.Mesh(new THREE.BoxGeometry(stileW + 0.006, 0.016, stileD + 0.012), ironMat);
        foot.position.set(sx, 0.008, botZ);
        g.add(foot);
      }

      // Anak tangga kayu pipih mendatar (horizontal treads)
      const stepCount = Math.max(7, Math.round(topY / 0.24));
      for (let i = 1; i <= stepCount; i++) {
        const frac = i / (stepCount + 0.45);
        const sy = frac * topY;
        const sz = botZ - frac * run;
        const rung = new THREE.Mesh(new THREE.BoxGeometry(ladderW - stileW, 0.032, 0.082), rungMat);
        rung.position.set(ladderCX, sy, sz);
        rung.castShadow = true;
        rung.receiveShadow = true;
        g.add(rung);
      }
    } else if (item.kind === 'mezzanine') {
      // Mezzanine / Kanopi Bertingkat Dalam Rumah (sesuai referensi):
      // - 4 tiang baja hitam matte
      // - Dak lantai / plafon putih bersih dengan 6 lampu downlight LED hangat
      // - Railing besi hitam minimalis (2 palang horizontal) di depan + kiri + kanan (bukaan tangga kiri)
      // - Tangga besi rangka hitam + anak tangga abu-abu/kayu naik di sisi kiri depan
      const steelMat = new THREE.MeshStandardMaterial({ color: item.color || '#18181b', metalness: 0.58, roughness: 0.36 });
      const deckMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.68, metalness: 0.04 });
      const treadMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.6 });
      const railH = 1.05;
      const deckH = Math.max(1.85, h - railH);
      const deckThick = 0.14;

      // 4 tiang sudut baja hitam
      const colS = 0.11;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const px = sx * (w / 2 - colS / 2);
          const pz = sz * (d / 2 - colS / 2);
          const col = new THREE.Mesh(new THREE.BoxGeometry(colS, deckH, colS), steelMat);
          col.position.set(px, deckH / 2, pz);
          col.castShadow = true;
          col.receiveShadow = true;
          g.add(col);
        }
      }

      // Dak lantai putih bersih dengan lis tepi tipis hitam di bagian bawah
      const deck = new THREE.Mesh(new THREE.BoxGeometry(w, deckThick, d), deckMat);
      deck.position.set(0, deckH + deckThick / 2, 0);
      deck.castShadow = true;
      deck.receiveShadow = true;
      g.add(deck);
      const underBeam = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, 0.06), steelMat);
      underBeam.position.set(0, deckH - 0.02, d / 2 - 0.04);
      g.add(underBeam);

      // 6 lampu downlight LED hangat tertanam di plafon bawah mezzanine (2 baris × 3)
      const ledMat = new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        emissive: '#fbbf24',
        emissiveIntensity: 1.7,
        roughness: 0.2,
      });
      for (let r = 0; r < 2; r++) {
        const lz = -d * 0.24 + r * (d * 0.48);
        for (let c = 0; c < 3; c++) {
          const lx = -w * 0.3 + c * (w * 0.3);
          const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.015, 12), ledMat);
          lamp.position.set(lx, deckH - 0.008, lz);
          g.add(lamp);
        }
      }
      const mezzGlow = new THREE.PointLight('#fde68a', 0, 10, 1.6);
      mezzGlow.position.set(0, deckH - 0.3, 0);
      g.add(mezzGlow);
      this.interiorLights.push(mezzGlow);

      // Railing besi hitam minimalis (depan, terbuka di sisi kiri untuk masuk tangga)
      const stairW = Math.min(0.88, Math.max(0.68, w * 0.2));
      const railStartX = -w / 2 + stairW;
      const railEndX = w / 2 - 0.03;
      const railTopY = deckH + deckThick + railH;
      const railMidY = deckH + deckThick + railH * 0.5;
      const frontLen = Math.max(0.5, railEndX - railStartX);
      const frontCX = (railStartX + railEndX) / 2;
      const frontZ = d / 2 - 0.04;

      for (const ry of [railTopY, railMidY]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(frontLen, 0.045, 0.045), steelMat);
        bar.position.set(frontCX, ry, frontZ);
        bar.castShadow = true;
        g.add(bar);
      }
      const posts = Math.max(3, Math.round(frontLen / 1.15) + 1);
      for (let i = 0; i < posts; i++) {
        const px = railStartX + (frontLen * i) / (posts - 1);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.045, railH, 0.045), steelMat);
        post.position.set(px, deckH + deckThick + railH / 2, frontZ);
        post.castShadow = true;
        g.add(post);
      }

      // Railing samping kiri & kanan (ditutup penuh)
      for (const sx of [-1, 1]) {
        const sideX = sx * (w / 2 - 0.04);
        for (const ry of [railTopY, railMidY]) {
          const sBar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, d - 0.08), steelMat);
          sBar.position.set(sideX, ry, 0);
          g.add(sBar);
        }
        const backPost = new THREE.Mesh(new THREE.BoxGeometry(0.045, railH, 0.045), steelMat);
        backPost.position.set(sideX, deckH + deckThick + railH / 2, -d / 2 + 0.04);
        g.add(backPost);
      }

      // Tangga besi ramping di sisi kiri depan naik menuju lantai mezzanine
      const stairRun = Math.max(1.6, Math.min(2.6, deckH * 0.85));
      const stairCX = -w / 2 + stairW / 2 + 0.02;
      const topZ = d / 2 - 0.05;
      const botZ = topZ + stairRun;
      const stepCount = Math.max(8, Math.round(deckH / 0.24));
      const totalRise = deckH + deckThick;
      const strLen = Math.hypot(stairRun, totalRise);
      const strAng = Math.atan2(totalRise, stairRun);

      for (const side of [-1, 1]) {
        const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.12, strLen), steelMat);
        stringer.position.set(stairCX + side * (stairW / 2 - 0.04), totalRise / 2, (topZ + botZ) / 2);
        stringer.rotation.x = strAng;
        stringer.castShadow = true;
        g.add(stringer);
      }
      for (let i = 1; i <= stepCount; i++) {
        const frac = i / stepCount;
        const sy = frac * totalRise - 0.04;
        const sz = botZ - frac * stairRun;
        const tread = new THREE.Mesh(new THREE.BoxGeometry(stairW - 0.06, 0.045, 0.24), treadMat);
        tread.position.set(stairCX, sy, sz);
        tread.castShadow = true;
        tread.receiveShadow = true;
        g.add(tread);
      }
    } else if (item.kind === 'roster-wall') {
      const panel = this.buildRosterGrid(w, h, d, item.color || '#6b8e6b');
      panel.position.y = h / 2;
      g.add(panel);
    } else if (item.kind === 'wood-slat-panel') {
      const slatMat = new THREE.MeshStandardMaterial({ color: item.color || '#9c6639', roughness: 0.65 });
      const backMat = new THREE.MeshStandardMaterial({ color: '#3b2818', roughness: 0.85 });
      const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, Math.max(0.02, d * 0.3)), backMat);
      back.position.set(0, h / 2, -d * 0.25);
      g.add(back);
      const count = Math.max(4, Math.floor(w / 0.075));
      const sw = (w / count) * 0.68;
      for (let i = 0; i < count; i++) {
        const sx = -w / 2 + ((i + 0.5) * w) / count;
        const slat = new THREE.Mesh(new THREE.BoxGeometry(sw, h, d * 0.72), slatMat);
        slat.position.set(sx, h / 2, d * 0.14);
        slat.castShadow = true;
        slat.receiveShadow = true;
        g.add(slat);
      }
    } else if (item.kind === 'ceiling-fan') {
      const fan = this.buildCeilingFan(item.color || '#18181b');
      fan.position.y = (this.project?.wallHeight || DEFAULT_WALL_HEIGHT) - 0.02;
      g.add(fan);
    } else if (item.kind === 'outdoor-lounge') {
      // === TERAS SANTAI ROSTER (Sesuai Foto Referensi) ===
      const whiteWallMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.88 });
      const rosterColor = item.color || '#6b8e6b';
      const woodTex = this.getTexture('wood');
      woodTex.repeat.set(Math.max(1.5, w / 1.4), Math.max(1.5, d / 1.4));
      const deckWoodMat = new THREE.MeshStandardMaterial({ color: '#b8844c', map: woodTex, roughness: 0.64 });
      const slatWoodMat = new THREE.MeshStandardMaterial({ color: '#9c6639', roughness: 0.62 });
      const ceilWoodTex = this.getTexture('wood');
      ceilWoodTex.repeat.set(Math.max(1.5, w / 1.3), Math.max(1.5, d / 1.3));
      const ceilWoodMat = new THREE.MeshStandardMaterial({ color: '#7a4425', map: ceilWoodTex, roughness: 0.6 });
      const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#18181b', metalness: 0.58, roughness: 0.36 });
      const ledMat = new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        emissive: '#fbbf24',
        emissiveIntensity: 1.7,
        roughness: 0.2,
      });

      const deckH = 0.2;
      const benchH = 0.44;
      const benchD = 0.56;
      const wallT = 0.16;
      const wallH = Math.max(2.5, h);

      // 1. Panggung lantai decking kayu hangat dengan bingkai trap putih
      const stepBase = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, deckH - 0.04, d + 0.06), whiteWallMat);
      stepBase.position.y = (deckH - 0.04) / 2;
      stepBase.castShadow = true;
      stepBase.receiveShadow = true;
      g.add(stepBase);
      const deckTop = new THREE.Mesh(new THREE.BoxGeometry(w, 0.055, d), deckWoodMat);
      deckTop.position.y = deckH - 0.015;
      deckTop.receiveShadow = true;
      deckTop.castShadow = true;
      g.add(deckTop);

      // 2. Dinding belakang (-Z) dengan panel roster hijau & kisi kayu WPC kiri-kanan + lampu dinding
      const backZ = -d / 2 + wallT / 2;
      const rW = Math.min(1.65, w * 0.4);
      const rH = Math.min(1.65, wallH * 0.56);
      const rCenterY = deckH + benchH + 0.28 + rH / 2;

      // Dinding putih belakang (bagian bawah & atas bukaan roster)
      const backBot = new THREE.Mesh(new THREE.BoxGeometry(w, rCenterY - rH / 2, wallT), whiteWallMat);
      backBot.position.set(0, (rCenterY - rH / 2) / 2, backZ);
      backBot.receiveShadow = true;
      backBot.castShadow = true;
      g.add(backBot);
      const topFillH = Math.max(0.2, wallH - (rCenterY + rH / 2));
      const backTop = new THREE.Mesh(new THREE.BoxGeometry(w, topFillH, wallT), whiteWallMat);
      backTop.position.set(0, rCenterY + rH / 2 + topFillH / 2, backZ);
      backTop.castShadow = true;
      g.add(backTop);

      // Panel kiri & kanan roster belakang (putih + kisi kayu WPC vertikal + lampu dinding hangat)
      const wingW = Math.max(0.5, (w - rW) / 2);
      for (const sx of [-1, 1]) {
        const wx = sx * (rW / 2 + wingW / 2);
        const wingWall = new THREE.Mesh(new THREE.BoxGeometry(wingW, rH, wallT), whiteWallMat);
        wingWall.position.set(wx, rCenterY, backZ);
        wingWall.castShadow = true;
        g.add(wingWall);

        // Kisi kayu WPC vertikal menempel di sisi dalam dinding belakang
        const panelW = Math.max(0.38, wingW * 0.72);
        const panelH = wallH - deckH - benchH - 0.14;
        const slatCount = Math.max(5, Math.floor(panelW / 0.068));
        const sw = (panelW / slatCount) * 0.65;
        for (let i = 0; i < slatCount; i++) {
          const lx = wx - panelW / 2 + ((i + 0.5) * panelW) / slatCount;
          const slat = new THREE.Mesh(new THREE.BoxGeometry(sw, panelH, 0.045), slatWoodMat);
          slat.position.set(lx, deckH + benchH + panelH / 2, backZ + wallT / 2 + 0.022);
          slat.castShadow = true;
          g.add(slat);
        }

        // Lampu dinding hitam (up-down warm sconce) di atas kisi kayu
        const sconce = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.08), darkMetalMat);
        sconce.position.set(wx, deckH + benchH + 1.15, backZ + wallT / 2 + 0.065);
        g.add(sconce);
        for (const dy of [-0.115, 0.115]) {
          const glow = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.02, 0.065), ledMat);
          glow.position.set(wx, deckH + benchH + 1.15 + dy, backZ + wallT / 2 + 0.065);
          g.add(glow);
        }
      }
      // Roster hijau tembus pandang di tengah dinding belakang
      const backRoster = this.buildRosterGrid(rW, rH, wallT * 0.9, rosterColor);
      backRoster.position.set(0, rCenterY, backZ);
      g.add(backRoster);

      // 3. Dinding samping kanan (+X) dengan roster hijau kedua
      const rightX = w / 2 - wallT / 2;
      const sideRW = Math.min(1.35, d * 0.44);
      const sideRH = Math.min(1.55, wallH * 0.54);
      const sideRCY = rCenterY;

      const sBot = new THREE.Mesh(new THREE.BoxGeometry(wallT, sideRCY - sideRH / 2, d), whiteWallMat);
      sBot.position.set(rightX, (sideRCY - sideRH / 2) / 2, 0);
      sBot.receiveShadow = true;
      sBot.castShadow = true;
      g.add(sBot);
      const sTopH = Math.max(0.2, wallH - (sideRCY + sideRH / 2));
      const sTop = new THREE.Mesh(new THREE.BoxGeometry(wallT, sTopH, d), whiteWallMat);
      sTop.position.set(rightX, sideRCY + sideRH / 2 + sTopH / 2, 0);
      g.add(sTop);
      const sideWingD = Math.max(0.35, (d - sideRW) / 2);
      for (const sz of [-1, 1]) {
        const swMesh = new THREE.Mesh(new THREE.BoxGeometry(wallT, sideRH, sideWingD), whiteWallMat);
        swMesh.position.set(rightX, sideRCY, sz * (sideRW / 2 + sideWingD / 2));
        swMesh.castShadow = true;
        g.add(swMesh);
      }
      const sideRoster = this.buildRosterGrid(sideRW, sideRH, wallT * 0.9, rosterColor);
      sideRoster.rotation.y = Math.PI / 2;
      sideRoster.position.set(rightX, sideRCY, 0);
      g.add(sideRoster);

      // 4. Bangku beton huruf L (alas putih + dudukan papan kayu tebal hangat)
      // Sisi belakang
      const bBackBase = new THREE.Mesh(new THREE.BoxGeometry(w - wallT, benchH - 0.06, benchD), whiteWallMat);
      bBackBase.position.set(-wallT / 2, deckH + (benchH - 0.06) / 2, backZ + wallT / 2 + benchD / 2);
      bBackBase.castShadow = true;
      bBackBase.receiveShadow = true;
      g.add(bBackBase);
      const bBackSeat = new THREE.Mesh(new THREE.BoxGeometry(w - wallT, 0.075, benchD + 0.05), deckWoodMat);
      bBackSeat.position.set(-wallT / 2, deckH + benchH - 0.02, backZ + wallT / 2 + benchD / 2 + 0.02);
      bBackSeat.castShadow = true;
      bBackSeat.receiveShadow = true;
      g.add(bBackSeat);
      // Sisi kanan
      const rightBenchLen = Math.max(0.8, d - wallT - benchD - 0.55);
      const rightBenchZ = backZ + wallT / 2 + benchD + rightBenchLen / 2;
      const bRightBase = new THREE.Mesh(new THREE.BoxGeometry(benchD, benchH - 0.06, rightBenchLen), whiteWallMat);
      bRightBase.position.set(rightX - wallT / 2 - benchD / 2, deckH + (benchH - 0.06) / 2, rightBenchZ);
      bRightBase.castShadow = true;
      bRightBase.receiveShadow = true;
      g.add(bRightBase);
      const bRightSeat = new THREE.Mesh(new THREE.BoxGeometry(benchD + 0.05, 0.075, rightBenchLen + 0.02), deckWoodMat);
      bRightSeat.position.set(rightX - wallT / 2 - benchD / 2 - 0.02, deckH + benchH - 0.02, rightBenchZ);
      bRightSeat.castShadow = true;
      bRightSeat.receiveShadow = true;
      g.add(bRightSeat);

      // 5. Drop Ceiling Plafon Kayu + Lis Putih + 4 Lampu Downlight + Kipas Plafon Berputar!
      const roofOuter = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.18, d + 0.14), whiteWallMat);
      roofOuter.position.set(0, wallH + 0.09, 0);
      roofOuter.castShadow = true;
      roofOuter.receiveShadow = true;
      g.add(roofOuter);
      const woodCeil = new THREE.Mesh(new THREE.BoxGeometry(w - 0.45, 0.05, d - 0.45), ceilWoodMat);
      woodCeil.position.set(0, wallH - 0.01, 0);
      g.add(woodCeil);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const dl = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.016, 12), ledMat);
          dl.position.set(sx * (w * 0.24), wallH - 0.038, sz * (d * 0.22));
          g.add(dl);
        }
      }
      const loungeGlow = new THREE.PointLight('#fde68a', 0, 9, 1.7);
      loungeGlow.position.set(0, wallH - 0.4, 0);
      g.add(loungeGlow);
      this.interiorLights.push(loungeGlow);

      const fan = this.buildCeilingFan('#18181b');
      fan.position.set(-0.2, wallH - 0.03, -0.15);
      g.add(fan);

      // 6. Planter box putih sudut kanan depan + pohon hias 3 tingkat
      const planterX = rightX - wallT / 2 - 0.34;
      const planterZ = d / 2 - 0.34;
      const planter = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.62, 0.66), whiteWallMat);
      planter.position.set(planterX, deckH + 0.31, planterZ);
      planter.castShadow = true;
      planter.receiveShadow = true;
      g.add(planter);
      const soil = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.04, 0.56),
        new THREE.MeshStandardMaterial({ color: '#3b2818', roughness: 0.96 })
      );
      soil.position.set(planterX, deckH + 0.61, planterZ);
      g.add(soil);
      // Batang + 3 tajuk daun hijau kekuningan cerah seperti di foto
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.035, 1.48, 8),
        new THREE.MeshStandardMaterial({ color: '#6b4423', roughness: 0.9 })
      );
      trunk.position.set(planterX, deckH + 0.62 + 0.74, planterZ);
      g.add(trunk);
      const brightLeafMat = new THREE.MeshStandardMaterial({ color: '#a3c95c', roughness: 0.8 });
      const tiers = [
        [0, 1.05, 0, 0.24],
        [0, 1.48, 0, 0.22],
        [0, 1.98, 0, 0.32],
      ];
      for (const [ox, oy, oz, rad] of tiers) {
        const crown = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 10), brightLeafMat);
        crown.scale.set(1.25, 0.58, 1.25);
        crown.position.set(planterX + ox, deckH + oy, planterZ + oz);
        crown.castShadow = true;
        g.add(crown);
      }

      // 7. Aksen depan kiri: trap rumput sintetis + pot kaktus putih kecil
      const grassStepMat = new THREE.MeshStandardMaterial({ color: '#4d9242', roughness: 0.95 });
      const grassStep = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.035, 0.5), grassStepMat);
      grassStep.position.set(-w / 2 + 0.42, deckH + 0.02, d / 2 - 0.32);
      g.add(grassStep);
      const cPot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.26, 12), whiteWallMat);
      cPot.position.set(-w / 2 + 0.42, deckH + 0.15, d / 2 - 0.32);
      cPot.castShadow = true;
      g.add(cPot);
      const cactusMat = new THREE.MeshStandardMaterial({ color: '#2f6f3b', roughness: 0.82 });
      const cactus = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.62, 10), cactusMat);
      cactus.position.set(-w / 2 + 0.42, deckH + 0.54, d / 2 - 0.32);
      cactus.castShadow = true;
      g.add(cactus);
    } else {
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mainMat);
      box.position.y = h / 2;
      box.castShadow = true;
      box.receiveShadow = true;
      g.add(box);
    }

    g.position.set(item.x, baseY, item.y);
    g.rotation.y = -(item.rotation || 0);
    return g;
  }

  buildRoof(topFloor, roofY) {
    // Hitung batas bangunan dari dinding tinggi (> 1.5m) atau fallback ke node ruangan
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const w of topFloor.walls) {
      if ((w.height || this.project.wallHeight) < 1.5) continue;
      const ep = getWallEndpoints(topFloor, w);
      if (!ep) continue;
      minX = Math.min(minX, ep.a.x, ep.b.x);
      maxX = Math.max(maxX, ep.a.x, ep.b.x);
      minZ = Math.min(minZ, ep.a.y, ep.b.y);
      maxZ = Math.max(maxZ, ep.a.y, ep.b.y);
    }
    if (!isFinite(minX)) {
      const b = this.computeRoomsBounds(topFloor.rooms);
      minX = b.minX; maxX = b.maxX; minZ = b.minY; maxZ = b.maxY;
    }
    if (!isFinite(minX)) return null;

    const overhang = 0.65;
    minX -= overhang; maxX += overhang;
    minZ -= overhang; maxZ += overhang;
    const width = maxX - minX;
    const depth = maxZ - minZ;
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;

    const tex = this.getTexture('roof');
    tex.repeat.set(Math.max(2, width / 2.2), Math.max(2, depth / 2.2));
    const roofMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.project.roofColor || '#543c32'),
      map: tex,
      roughness: 0.78,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });

    const g = new THREE.Group();

    if (this.project.roofStyle === 'flat') {
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(width, 0.24, depth),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.82 })
      );
      deck.position.set(cx, roofY + 0.12, cz);
      deck.castShadow = true;
      deck.receiveShadow = true;
      g.add(deck);
      // Parapet / lis keliling dak modern
      const parMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.72 });
      const pTop = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.42, 0.18), parMat);
      pTop.position.set(cx, roofY + 0.38, minZ);
      g.add(pTop);
      const pBot = pTop.clone();
      pBot.position.z = maxZ;
      g.add(pBot);
      const pLeft = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, depth + 0.08), parMat);
      pLeft.position.set(minX, roofY + 0.38, cz);
      g.add(pLeft);
      const pRight = pLeft.clone();
      pRight.position.x = maxX;
      g.add(pRight);
      return g;
    }

    const peakH = Math.min(3.4, Math.max(1.85, Math.min(width, depth) * 0.36));
    const fasciaMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.72 });
    const soffitMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.92 });
    const ridgeMat = new THREE.MeshStandardMaterial({ color: '#2b1f1a', roughness: 0.6 });
    const roofBaseY = roofY + 0.1;

    // Lisplang gelap di sekeliling luar + plafon teritisan putih bersih di bawahnya (tidak menggelapkan ruangan dalam!)
    const addRoofTrim = () => {
      const soffit = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, 0.06, depth + 0.02), soffitMat);
      soffit.position.set(cx, roofY + 0.01, cz);
      soffit.receiveShadow = true;
      g.add(soffit);
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.14, depth + 0.08), fasciaMat);
      fascia.position.set(cx, roofY + 0.08, cz);
      fascia.castShadow = true;
      g.add(fascia);
    };

    if (this.project.roofStyle === 'gable') {
      const alongX = width >= depth;
      const shape = new THREE.Shape();
      const span = alongX ? depth : width;
      const run = alongX ? width : depth;
      shape.moveTo(-span / 2, 0);
      shape.lineTo(span / 2, 0);
      shape.lineTo(0, peakH);
      shape.closePath();
      const geom = new THREE.ExtrudeGeometry(shape, { depth: run, bevelEnabled: false });
      if (alongX) {
        geom.rotateY(Math.PI / 2);
        geom.translate(minX, roofBaseY, cz);
      } else {
        geom.translate(cx, roofBaseY, minZ);
      }
      geom.computeVertexNormals();
      const mesh = new THREE.Mesh(geom, roofMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
      // Bubungan atas atap pelana
      const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, run + 0.1, 10), ridgeMat);
      if (alongX) ridge.rotation.z = Math.PI / 2;
      else ridge.rotation.x = Math.PI / 2;
      ridge.position.set(cx, roofBaseY + peakH, cz);
      g.add(ridge);
      addRoofTrim();
      return g;
    }

    // Limas (Hip Roof) — mendukung bentuk bangunan melebar MAUPUN memanjang!
    const alongX = width >= depth;
    const ridgeHalf = alongX ? Math.max(0.2, (width - depth) / 2) : Math.max(0.2, (depth - width) / 2);
    const positions = alongX
      ? new Float32Array([
          minX, roofBaseY, maxZ,  maxX, roofBaseY, maxZ,  cx + ridgeHalf, roofBaseY + peakH, cz,
          minX, roofBaseY, maxZ,  cx + ridgeHalf, roofBaseY + peakH, cz,  cx - ridgeHalf, roofBaseY + peakH, cz,
          maxX, roofBaseY, minZ,  minX, roofBaseY, minZ,  cx - ridgeHalf, roofBaseY + peakH, cz,
          maxX, roofBaseY, minZ,  cx - ridgeHalf, roofBaseY + peakH, cz,  cx + ridgeHalf, roofBaseY + peakH, cz,
          minX, roofBaseY, minZ,  minX, roofBaseY, maxZ,  cx - ridgeHalf, roofBaseY + peakH, cz,
          maxX, roofBaseY, maxZ,  maxX, roofBaseY, minZ,  cx + ridgeHalf, roofBaseY + peakH, cz,
        ])
      : new Float32Array([
          minX, roofBaseY, minZ,  minX, roofBaseY, maxZ,  cx, roofBaseY + peakH, cz + ridgeHalf,
          minX, roofBaseY, minZ,  cx, roofBaseY + peakH, cz + ridgeHalf,  cx, roofBaseY + peakH, cz - ridgeHalf,
          maxX, roofBaseY, maxZ,  maxX, roofBaseY, minZ,  cx, roofBaseY + peakH, cz - ridgeHalf,
          maxX, roofBaseY, maxZ,  cx, roofBaseY + peakH, cz - ridgeHalf,  cx, roofBaseY + peakH, cz + ridgeHalf,
          minX, roofBaseY, maxZ,  maxX, roofBaseY, maxZ,  cx, roofBaseY + peakH, cz + ridgeHalf,
          maxX, roofBaseY, minZ,  minX, roofBaseY, minZ,  cx, roofBaseY + peakH, cz - ridgeHalf,
        ]);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const uvs = new Float32Array((positions.length / 3) * 2);
    for (let i = 0; i < positions.length / 3; i++) {
      uvs[i * 2] = positions[i * 3] * 0.25;
      uvs[i * 2 + 1] = positions[i * 3 + 2] * 0.25;
    }
    geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geom.computeVertexNormals();

    const mesh = new THREE.Mesh(geom, roofMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);

    // Nok / bubungan atas atap limas
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, ridgeHalf * 2 + 0.16, 10), ridgeMat);
    if (alongX) ridge.rotation.z = Math.PI / 2;
    else ridge.rotation.x = Math.PI / 2;
    ridge.position.set(cx, roofBaseY + peakH, cz);
    g.add(ridge);

    addRoofTrim();
    return g;
  }

  getDoorNear(x, z, floorNum, maxDist = 2.6) {
    let best = null;
    let bestDist = maxDist;
    for (const d of this.doorAnimList) {
      if (d.floorNum !== floorNum) continue;
      const dist = Math.hypot(d.worldX - x, d.worldZ - z);
      if (dist < bestDist) {
        bestDist = dist;
        best = d;
      }
    }
    return best;
  }

  toggleDoor(doorEntry) {
    if (!doorEntry) return;
    doorEntry.opening.open = !doorEntry.opening.open;
    this.callbacks.onDoorToggle?.(doorEntry.opening);
  }

  bindEvents() {
    this.onDown = (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    this.onUp = (e) => {
      if (!this.pointerDownPos) return;
      const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      this.pointerDownPos = null;
      if (moved > 8 || this.walkthroughActive) return;

      // Klik pintu di mode 3D untuk membuka/menutupnya!
      const rect = this.renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.raycaster.setFromCamera(ndc, this.camera);
      const hits = this.raycaster.intersectObjects(this.houseGroup.children, true);
      for (const h of hits) {
        const opId = h.object.userData?.openingId;
        if (opId) {
          const entry = this.doorAnimList.find((d) => d.opening.id === opId);
          if (entry) this.toggleDoor(entry);
          break;
        }
      }
    };
    this.renderer.domElement.addEventListener('pointerdown', this.onDown);
    this.renderer.domElement.addEventListener('pointerup', this.onUp);
  }

  resize() {
    const w = Math.max(100, this.container.clientWidth || window.innerWidth);
    const h = Math.max(100, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  capturePNG() {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  animate() {
    this.rafId = requestAnimationFrame(() => this.animate());
    const now = performance.now();
    const dt = Math.min(0.05, ((this._lastTime ? now - this._lastTime : 16) / 1000));
    this._lastTime = now;

    // Animasi halus buka/tutup pintu (sudut tetap 90° rapi & bebas clipping)
    for (const d of this.doorAnimList) {
      const target = d.opening.open ? 1 : 0;
      d.progress += (target - d.progress) * Math.min(1, dt * 8);
      if (d.type === 'door') {
        d.pivot.rotation.y = -(d.swing || 1) * (d.flip || 1) * d.progress * (Math.PI * 0.5);
      } else if (d.type === 'double-door') {
        d.pivot.rotation.y = -(d.swing || 1) * d.progress * (Math.PI * 0.5);
        d.pivot2.rotation.y = (d.swing || 1) * d.progress * (Math.PI * 0.5);
      } else if (d.type === 'overhead-door') {
        d.pivot.rotation.x = -(d.swing || 1) * d.progress * (Math.PI * 0.5);
      } else if (d.type === 'sliding-door') {
        d.pivot.position.x = d.baseX - (d.flip || 1) * d.progress * d.slideDist;
      }
    }

    // Putar perlahan baling-baling kipas plafon
    for (const rotor of this.fanRotors) {
      rotor.rotation.y += dt * 3.8;
    }

    if (this.walkthroughActive && this.externalUpdate) {
      this.externalUpdate(dt);
    } else {
      this.controls.update();
    }

    this.renderer.render(this.scene, this.camera);
  }

  destroy() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.renderer.domElement.removeEventListener('pointerdown', this.onDown);
    this.renderer.domElement.removeEventListener('pointerup', this.onUp);
    this.controls.dispose();
    this.renderer.dispose();
  }
}
