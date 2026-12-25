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
} from './model.js';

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

    // Pencahayaan
    this.hemiLight = new THREE.HemisphereLight('#f0f9ff', '#6b7280', 0.9);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff7ed', 1.6);
    this.sunLight.position.set(22, 32, 18);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 90;
    const d = 22;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight('#93c5fd', 0.42);
    this.fillLight.position.set(-18, 12, -16);
    this.scene.add(this.fillLight);

    this.ambientLight = new THREE.AmbientLight('#ffffff', 0.25);
    this.scene.add(this.ambientLight);

    // Tanah / halaman rumput
    this.createGroundAndEnvironment();

    // Grup konten bangunan
    this.houseGroup = new THREE.Group();
    this.scene.add(this.houseGroup);

    // Lampu interior lembut untuk mode malam/sore
    this.interiorLights = [];
  }

  createGroundAndEnvironment() {
    const grassTex = this.getTexture('grass');
    grassTex.repeat.set(28, 28);
    const groundGeo = new THREE.PlaneGeometry(140, 140);
    const groundMat = new THREE.MeshStandardMaterial({
      map: grassTex,
      roughness: 0.95,
      metalness: 0.0,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.04;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Grid halus halaman untuk orientasi skala
    const grid = new THREE.GridHelper(60, 60, '#94a3b8', '#94a3b8');
    grid.position.y = -0.03;
    grid.material.opacity = 0.14;
    grid.material.transparent = true;
    this.scene.add(grid);

    // Jalan depan rumah dekoratif
    const road = new THREE.Mesh(
      new THREE.BoxGeometry(100, 0.05, 5.5),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.92 })
    );
    road.position.set(4.5, -0.045, 18.2);
    road.receiveShadow = true;
    this.scene.add(road);

    // Garis marka jalan
    for (let x = -30; x <= 40; x += 6) {
      const dash = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.055, 0.18),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.8 })
      );
      dash.position.set(x, -0.042, 18.2);
      this.scene.add(dash);
    }

    // Pohon dekoratif di sekitar kavling
    const treePositions = [
      [-4.2, 12.2],
      [-5.5, 4.0],
      [13.5, 11.8],
      [14.2, 2.5],
      [2.0, -4.5],
    ];
    for (const [tx, tz] of treePositions) {
      this.scene.add(this.buildTree(tx, tz));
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

    const crownMat = new THREE.MeshStandardMaterial({ color: '#3f7d44', roughness: 0.88 });
    const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 1), crownMat);
    c1.position.set(0, 2.5, 0);
    c1.castShadow = true;
    g.add(c1);

    const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 1), crownMat);
    c2.position.set(0.65, 2.15, 0.35);
    c2.castShadow = true;
    g.add(c2);

    g.position.set(x, 0, z);
    return g;
  }

  getTexture(kind) {
    if (this.textures[kind]) return this.textures[kind].clone();
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    if (kind === 'tile') {
      ctx.fillStyle = '#ece6dc';
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = 'rgba(120, 113, 108, 0.35)';
      ctx.lineWidth = 3;
      const step = 64;
      for (let i = 0; i <= size; i += step) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
      }
      for (let y = 0; y < size; y += step) {
        for (let x = 0; x < size; x += step) {
          ctx.fillStyle = `rgba(255,255,255,${(Math.sin(x * 0.1 + y * 0.05) + 1) * 0.04})`;
          ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
        }
      }
    } else if (kind === 'bathroom') {
      ctx.fillStyle = '#d4dde6';
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.35)';
      ctx.lineWidth = 2;
      const step = 32;
      for (let i = 0; i <= size; i += step) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
      }
    } else if (kind === 'wood') {
      ctx.fillStyle = '#c49a6c';
      ctx.fillRect(0, 0, size, size);
      const planks = 6;
      const ph = size / planks;
      for (let i = 0; i < planks; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(92,58,33,0.12)' : 'rgba(255,235,205,0.12)';
        ctx.fillRect(0, i * ph, size, ph);
        ctx.strokeStyle = 'rgba(78, 52, 26, 0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, i * ph); ctx.lineTo(size, i * ph); ctx.stroke();
        // serat kayu halus
        ctx.strokeStyle = 'rgba(78, 52, 26, 0.1)';
        ctx.lineWidth = 1;
        for (let s = 0; s < 4; s++) {
          const sy = i * ph + ((s + 0.5) * ph) / 4;
          ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(size, sy + (s % 2 === 0 ? 2 : -2)); ctx.stroke();
        }
      }
    } else if (kind === 'concrete') {
      ctx.fillStyle = '#adb5bd';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 650; i++) {
        const px = Math.random() * size;
        const py = Math.random() * size;
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(30,41,59,0.08)';
        ctx.fillRect(px, py, 3, 3);
      }
      ctx.strokeStyle = 'rgba(51,65,85,0.2)';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, size, size);
    } else if (kind === 'grass') {
      ctx.fillStyle = '#608c4e';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 1200; i++) {
        const px = Math.random() * size;
        const py = Math.random() * size;
        ctx.fillStyle = Math.random() > 0.45 ? '#557d44' : '#719e5c';
        ctx.fillRect(px, py, 3, 6);
      }
    } else if (kind === 'roof') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 24) {
        ctx.fillStyle = 'rgba(0,0,0,0.08)';
        ctx.fillRect(0, y + 18, size, 6);
        for (let x = 0; x < size; x += 32) {
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fillRect(x, y, 16, 18);
          ctx.strokeStyle = 'rgba(0,0,0,0.12)';
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 24); ctx.stroke();
        }
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.textures[kind] = tex;
    return tex.clone();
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
    if (mode === 'evening') {
      this.scene.background = new THREE.Color('#f59e0b');
      this.scene.fog = new THREE.Fog('#fed7aa', 38, 110);
      this.hemiLight.intensity = 0.6;
      this.sunLight.color.set('#fb923c');
      this.sunLight.intensity = 1.45;
      this.sunLight.position.set(-20, 14, 24);
      this.fillLight.intensity = 0.35;
      this.ambientLight.intensity = 0.25;
      this.renderer.toneMappingExposure = 1.0;
    } else if (mode === 'night') {
      this.scene.background = new THREE.Color('#0f172a');
      this.scene.fog = new THREE.Fog('#0f172a', 32, 95);
      this.hemiLight.intensity = 0.3;
      this.sunLight.color.set('#93c5fd');
      this.sunLight.intensity = 0.45;
      this.sunLight.position.set(-14, 22, 16);
      this.fillLight.intensity = 0.2;
      this.ambientLight.intensity = 0.18;
      this.renderer.toneMappingExposure = 1.1;
    } else {
      this.scene.background = new THREE.Color('#bae6fd');
      this.scene.fog = new THREE.Fog('#bae6fd', 42, 120);
      this.hemiLight.intensity = 0.92;
      this.sunLight.color.set('#fff7ed');
      this.sunLight.intensity = 1.6;
      this.sunLight.position.set(22, 32, 18);
      this.fillLight.intensity = 0.42;
      this.ambientLight.intensity = 0.25;
      this.renderer.toneMappingExposure = 1.05;
    }
    this.updateInteriorLights(mode);
  }

  updateInteriorLights(mode) {
    const intensity = mode === 'night' ? 14 : mode === 'evening' ? 6 : 0;
    for (const light of this.interiorLights) {
      light.intensity = intensity;
    }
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
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    }
  }

  rebuild() {
    if (!this.project) return;
    this.clearGroup(this.houseGroup);
    this.doorAnimList = [];
    this.interiorLights = [];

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
      const defaultWallH = this.project.wallHeight || DEFAULT_WALL_HEIGHT;

      // 1. Lantai / Slab ruangan (dengan lubang tangga otomatis di Lantai 2)
      for (const room of floor.rooms) {
        const mesh = this.buildRoomSlab(room, baseY, fNum === 1 ? 0.08 : slab, fNum === 2 ? f1Stairs : []);
        if (mesh) this.houseGroup.add(mesh);
      }

      // 2. Plafon tipis (hanya jika tidak melihat lantai dari atas terbuka)
      if (this.visibleFloorMode === 'all' && (fNum === 1 || (fNum === 2 && this.showRoof))) {
        for (const room of floor.rooms) {
          if (room.floorMaterial === 'concrete' && fNum === 1) continue; // teras/carport tanpa plafon tertutup jika luar
          // skip plafon untuk balkon
          if (room.name.toLowerCase().includes('balkon')) continue;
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

      // 5. Tangga (hanya Lantai 1 yang naik ke Lantai 2)
      if (fNum === 1) {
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
        const roofY = getFloorElevation(this.project, topFloorNum) + (this.project.wallHeight || DEFAULT_WALL_HEIGHT);
        const roof = this.buildRoof(topFloor, roofY);
        if (roof) this.houseGroup.add(roof);
      }
    }

    this.updateInteriorLights(this.project.lightingMode || 'day');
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

    const tex = this.getTexture(room.floorMaterial || 'tile');
    tex.repeat.set(0.75, 0.75);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(room.floorColor || '#e7e0d4'),
      map: tex,
      roughness: room.floorMaterial === 'tile' || room.floorMaterial === 'bathroom' ? 0.35 : 0.78,
      metalness: 0.02,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.y = baseY - thickness + (thickness === 0.08 ? 0.04 : 0);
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
    mesh.position.y = ceilingY - 0.01;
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

    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(len, 0);
    shape.lineTo(len, H);
    shape.lineTo(0, H);
    shape.closePath();

    // Siapkan lubang bukaan pintu & jendela
    const validOpenings = [];
    for (const op of openings) {
      const centerU = op.t * len;
      const u0 = Math.max(0.05, centerU - op.width / 2);
      const u1 = Math.min(len - 0.05, centerU + op.width / 2);
      const v0 = Math.max(0, op.sillHeight || 0);
      const v1 = Math.min(H - 0.05, v0 + op.height);
      if (u1 - u0 > 0.25 && v1 - v0 > 0.25) {
        validOpenings.push({ op, u0, u1, v0, v1 });
        const hole = new THREE.Path();
        hole.moveTo(u0, v0);
        hole.lineTo(u1, v0);
        hole.lineTo(u1, v1);
        hole.lineTo(u0, v1);
        hole.closePath();
        shape.holes.push(hole);
      }
    }

    const group = new THREE.Group();
    group.position.set(ep.a.x, baseY, ep.a.y);
    group.rotation.y = -angle;

    const wallGeom = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false });
    wallGeom.translate(0, 0, -T / 2);
    const wallMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(wall.color || '#f5f2eb'),
      roughness: 0.88,
      metalness: 0.01,
    });
    const wallMesh = new THREE.Mesh(wallGeom, wallMat);
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    group.add(wallMesh);

    // Lis bawah (plint) tipis untuk tampilan realistis
    if (H > 1.5) {
      const plinthMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.7 });
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, T + 0.015), plinthMat);
      plinth.position.set(len / 2, 0.04, 0);
      // Skip plint di area pintu agar tidak melintang di pintu
      if (validOpenings.every((vo) => vo.v0 > 0.1)) {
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
        const bot = new THREE.Mesh(new THREE.BoxGeometry(ow + 0.04, frameThick * 1.2, frameDepth + 0.05), frameMat);
        bot.position.set(cx, v0 + frameThick / 2, 0);
        group.add(bot);

        const glass = new THREE.Mesh(new THREE.BoxGeometry(ow - frameThick * 2, oh - frameThick * 2, 0.02), glassMat);
        glass.position.set(cx, cy, 0);
        group.add(glass);

        // Tulangan tengah jendela
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.035, oh - frameThick * 2, 0.038), frameMat);
        mullion.position.set(cx, cy, 0);
        group.add(mullion);
      } else {
        const doorMat = new THREE.MeshStandardMaterial({ color: '#8c5a32', roughness: 0.58 });
        const handleMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.85, roughness: 0.2 });
        const innerW = ow - frameThick * 2;
        const innerH = oh - frameThick;

        const worldCenterX = ep.a.x + (dx * cx) / len;
        const worldCenterZ = ep.a.y + (dz * cx) / len;

        if (op.type === 'double-door') {
          const leafW = innerW / 2 - 0.008;
          const pLeft = new THREE.Group();
          pLeft.position.set(u0 + frameThick, v0, 0);
          const leaf1 = new THREE.Mesh(new THREE.BoxGeometry(leafW, innerH, 0.045), doorMat);
          leaf1.position.set(leafW / 2, innerH / 2, 0);
          leaf1.castShadow = true;
          leaf1.userData = { openingId: op.id, floorNum };
          pLeft.add(leaf1);
          const h1 = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), handleMat);
          h1.position.set(leafW - 0.08, 1.0, 0.045);
          pLeft.add(h1);
          group.add(pLeft);

          const pRight = new THREE.Group();
          pRight.position.set(u1 - frameThick, v0, 0);
          const leaf2 = new THREE.Mesh(new THREE.BoxGeometry(leafW, innerH, 0.045), doorMat);
          leaf2.position.set(-leafW / 2, innerH / 2, 0);
          leaf2.castShadow = true;
          leaf2.userData = { openingId: op.id, floorNum };
          pRight.add(leaf2);
          const h2 = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), handleMat);
          h2.position.set(-(leafW - 0.08), 1.0, 0.045);
          pRight.add(h2);
          group.add(pRight);

          this.doorAnimList.push({
            opening: op,
            floorNum,
            type: 'double-door',
            pivot: pLeft,
            pivot2: pRight,
            worldX: worldCenterX,
            worldZ: worldCenterZ,
            swing: op.swing || 1,
            progress: op.open ? 1 : 0,
          });
        } else if (op.type === 'sliding-door') {
          const leafW = innerW * 0.52;
          const fixedPane = new THREE.Mesh(new THREE.BoxGeometry(leafW, innerH, 0.03), glassMat);
          fixedPane.position.set(u0 + frameThick + leafW / 2, v0 + innerH / 2, -0.02);
          group.add(fixedPane);

          const slider = new THREE.Group();
          slider.position.set(u1 - frameThick - leafW / 2, v0 + innerH / 2, 0.02);
          const slideFrame = new THREE.Mesh(new THREE.BoxGeometry(leafW, innerH, 0.035), glassMat);
          slideFrame.userData = { openingId: op.id, floorNum };
          slider.add(slideFrame);
          const border = new THREE.Mesh(new THREE.BoxGeometry(0.05, innerH, 0.05), frameMat);
          border.position.set(-leafW / 2 + 0.025, 0, 0);
          slider.add(border);
          group.add(slider);

          this.doorAnimList.push({
            opening: op,
            floorNum,
            type: 'sliding-door',
            pivot: slider,
            baseX: slider.position.x,
            slideDist: leafW * 0.85,
            worldX: worldCenterX,
            worldZ: worldCenterZ,
            progress: op.open ? 1 : 0,
          });
        } else {
          const pivot = new THREE.Group();
          pivot.position.set(u0 + frameThick, v0, 0);
          const panel = new THREE.Mesh(new THREE.BoxGeometry(innerW, innerH, 0.045), doorMat);
          panel.position.set(innerW / 2, innerH / 2, 0);
          panel.castShadow = true;
          panel.userData = { openingId: op.id, floorNum };
          pivot.add(panel);
          const handle = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), handleMat);
          handle.position.set(innerW - 0.1, 1.0, 0.045);
          pivot.add(handle);
          const handleBack = handle.clone();
          handleBack.position.z = -0.045;
          pivot.add(handleBack);
          group.add(pivot);

          this.doorAnimList.push({
            opening: op,
            floorNum,
            type: 'door',
            pivot,
            worldX: worldCenterX,
            worldZ: worldCenterZ,
            swing: op.swing || 1,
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

  buildFurniture(item, baseY) {
    const g = new THREE.Group();
    const w = item.width || 1;
    const d = item.depth || 1;
    const h = item.height || 0.8;
    const mainMat = new THREE.MeshStandardMaterial({ color: item.color || '#64748b', roughness: 0.72 });

    if (item.kind === 'sofa') {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(w, 0.36, d), mainMat);
      seat.position.y = 0.22;
      seat.castShadow = true;
      g.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(w, 0.48, 0.2), mainMat);
      back.position.set(0, 0.6, -d / 2 + 0.1);
      back.castShadow = true;
      g.add(back);
      for (const s of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, d), mainMat);
        arm.position.set(s * (w / 2 - 0.09), 0.5, 0);
        g.add(arm);
      }
    } else if (item.kind === 'bed') {
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.26, d),
        new THREE.MeshStandardMaterial({ color: '#6b4423', roughness: 0.7 })
      );
      frame.position.y = 0.13;
      frame.castShadow = true;
      g.add(frame);
      const mattress = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.26, d - 0.08), mainMat);
      mattress.position.y = 0.38;
      mattress.castShadow = true;
      g.add(mattress);
      const head = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.95, 0.12),
        new THREE.MeshStandardMaterial({ color: '#5c3a21', roughness: 0.7 })
      );
      head.position.set(0, 0.48, -d / 2 + 0.06);
      g.add(head);
      const pMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 });
      for (const s of [-1, 1]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(w * 0.36, 0.14, 0.42), pMat);
        pil.position.set(s * (w * 0.22), 0.56, -d / 2 + 0.36);
        g.add(pil);
      }
    } else if (item.kind === 'table') {
      const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, d), mainMat);
      top.position.y = h - 0.035;
      top.castShadow = true;
      top.receiveShadow = true;
      g.add(top);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, h - 0.07, 0.07), mainMat);
          leg.position.set(sx * (w / 2 - 0.08), (h - 0.07) / 2, sz * (d / 2 - 0.08));
          g.add(leg);
        }
      }
    } else if (item.kind === 'chair') {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), mainMat);
      seat.position.y = 0.45;
      g.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, 0.06), mainMat);
      back.position.set(0, 0.67, -d / 2 + 0.03);
      g.add(back);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.45, 0.045), mainMat);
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
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.25 })
      );
      counter.position.y = h - 0.03;
      g.add(counter);
    } else if (item.kind === 'tv') {
      const cabinet = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.48, d),
        new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.6 })
      );
      cabinet.position.y = 0.24;
      cabinet.castShadow = true;
      g.add(cabinet);
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.85, 0.78, 0.06),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.15, metalness: 0.4 })
      );
      screen.position.set(0, 0.92, -0.05);
      g.add(screen);
    } else if (item.kind === 'plant') {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.16, 0.36, 10),
        new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.85 })
      );
      pot.position.y = 0.18;
      pot.castShadow = true;
      g.add(pot);
      const bush = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.32, 1),
        new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.8 })
      );
      bush.position.y = 0.72;
      bush.castShadow = true;
      g.add(bush);
    } else if (item.kind === 'car') {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.68, d),
        new THREE.MeshStandardMaterial({ color: item.color || '#2563eb', metalness: 0.45, roughness: 0.28 })
      );
      body.position.y = 0.52;
      body.castShadow = true;
      g.add(body);
      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.86, 0.55, d * 0.52),
        new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.5, roughness: 0.18 })
      );
      cabin.position.set(0, 1.1, -0.15);
      cabin.castShadow = true;
      g.add(cabin);
      const wheelMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.9 });
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12), wheelMat);
          wh.rotation.z = Math.PI / 2;
          wh.position.set(sx * (w / 2 - 0.05), 0.32, sz * (d * 0.32));
          g.add(wh);
        }
      }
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
        new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.85 })
      );
      deck.position.set(cx, roofY + 0.12, cz);
      deck.castShadow = true;
      deck.receiveShadow = true;
      g.add(deck);
      return g;
    }

    const peakH = Math.min(3.4, Math.max(1.8, Math.min(width, depth) * 0.34));

    if (this.project.roofStyle === 'gable') {
      const shape = new THREE.Shape();
      shape.moveTo(-depth / 2, 0);
      shape.lineTo(depth / 2, 0);
      shape.lineTo(0, peakH);
      shape.closePath();
      const geom = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
      geom.rotateY(Math.PI / 2);
      geom.translate(minX, roofY, cz);
      const mesh = new THREE.Mesh(geom, roofMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
      return g;
    }

    // Limas (Hip Roof)
    const ridgeHalf = Math.max(0.2, (width - depth) / 2);
    const positions = new Float32Array([
      // Sisi depan
      minX, roofY, maxZ,   maxX, roofY, maxZ,   cx + ridgeHalf, roofY + peakH, cz,
      minX, roofY, maxZ,   cx + ridgeHalf, roofY + peakH, cz,   cx - ridgeHalf, roofY + peakH, cz,
      // Sisi belakang
      maxX, roofY, minZ,   minX, roofY, minZ,   cx - ridgeHalf, roofY + peakH, cz,
      maxX, roofY, minZ,   cx - ridgeHalf, roofY + peakH, cz,   cx + ridgeHalf, roofY + peakH, cz,
      // Sisi kiri
      minX, roofY, minZ,   minX, roofY, maxZ,   cx - ridgeHalf, roofY + peakH, cz,
      // Sisi kanan
      maxX, roofY, maxZ,   maxX, roofY, minZ,   cx + ridgeHalf, roofY + peakH, cz,
    ]);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    // UV sederhana agar tekstur genteng rapi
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

    // Lisplang bawah atap
    const fascia = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.18, depth),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.75 })
    );
    fascia.position.set(cx, roofY - 0.04, cz);
    fascia.castShadow = true;
    g.add(fascia);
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

    // Animasi halus buka/tutup pintu
    for (const d of this.doorAnimList) {
      const target = d.opening.open ? 1 : 0;
      d.progress += (target - d.progress) * Math.min(1, dt * 8);
      if (d.type === 'door') {
        d.pivot.rotation.y = (d.swing || 1) * d.progress * (Math.PI * 0.46);
      } else if (d.type === 'double-door') {
        d.pivot.rotation.y = (d.swing || 1) * d.progress * (Math.PI * 0.46);
        d.pivot2.rotation.y = -(d.swing || 1) * d.progress * (Math.PI * 0.46);
      } else if (d.type === 'sliding-door') {
        d.pivot.position.x = d.baseX - d.progress * d.slideDist;
      }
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
