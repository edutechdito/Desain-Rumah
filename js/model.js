// Model data tunggal (Single Source of Truth) untuk DenahKita 3D
// Satuan: 1 unit = 1 meter.
// Sistem koordinat: 2D (x, y) -> 3D (x, z), tinggi 3D = y_3d (ke atas).

export const MAX_FLOORS = 2;
export const DEFAULT_WALL_HEIGHT = 3.2;
export const SLAB_THICKNESS = 0.15;
export const FLOOR_HEIGHT = DEFAULT_WALL_HEIGHT + SLAB_THICKNESS; // 3.35 m
export const DEFAULT_WALL_THICKNESS = 0.15;

export const FURNITURE_CATALOG = [
  { kind: 'sofa', label: 'Sofa 3 Dudukan', width: 2.2, depth: 0.9, height: 0.85, color: '#475569' },
  { kind: 'bed', label: 'Kasur Queen', width: 1.8, depth: 2.05, height: 0.6, color: '#e2e8f0' },
  { kind: 'table', label: 'Meja Makan', width: 1.6, depth: 0.9, height: 0.76, color: '#8b5a2b' },
  { kind: 'chair', label: 'Kursi', width: 0.5, depth: 0.5, height: 0.88, color: '#6b4423' },
  { kind: 'kitchen', label: 'Meja Dapur', width: 2.4, depth: 0.65, height: 0.9, color: '#334155' },
  { kind: 'wardrobe', label: 'Lemari', width: 1.6, depth: 0.6, height: 2.1, color: '#9a6b3e' },
  { kind: 'tv', label: 'Meja TV', width: 1.8, depth: 0.42, height: 1.35, color: '#1e293b' },
  { kind: 'toilet', label: 'Kloset', width: 0.44, depth: 0.68, height: 0.78, color: '#f8fafc' },
  { kind: 'sink', label: 'Wastafel', width: 0.65, depth: 0.48, height: 0.85, color: '#f1f5f9' },
  { kind: 'plant', label: 'Tanaman Pot', width: 0.55, depth: 0.55, height: 1.25, color: '#2f855a' },
  { kind: 'car', label: 'Mobil (Carport)', width: 1.85, depth: 4.1, height: 1.48, color: '#2563eb' },
];

export const ROOM_MATERIALS = [
  { id: 'tile', label: 'Keramik Krem', color: '#e7e0d4' },
  { id: 'wood', label: 'Parket Kayu', color: '#c49a6c' },
  { id: 'bathroom', label: 'Keramik KM', color: '#cbd5e1' },
  { id: 'concrete', label: 'Beton / Teras', color: '#94a3b8' },
  { id: 'grass', label: 'Rumput', color: '#5d8a4b' },
];

let uidCounter = 1;
export function genId(prefix = 'id') {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter.toString(36)}`;
}

export function createEmptyFloor() {
  return {
    nodes: [],
    walls: [],
    rooms: [],
    openings: [],
    stairs: [],
    furniture: [],
  };
}

export function createEmptyProject(name = 'Rumah Baru') {
  return {
    version: 1,
    name,
    wallHeight: DEFAULT_WALL_HEIGHT,
    slabThickness: SLAB_THICKNESS,
    roofStyle: 'hip', // 'hip' | 'gable' | 'flat' | 'none'
    roofColor: '#5c3a2e',
    lightingMode: 'day', // 'day' | 'evening' | 'night'
    activeFloor: 1,
    floors: {
      1: createEmptyFloor(),
      2: createEmptyFloor(),
    },
  };
}

export function cloneProject(project) {
  return JSON.parse(JSON.stringify(project));
}

export function getFloor(project, floorNum = project.activeFloor) {
  const f = floorNum === 2 ? 2 : 1;
  if (!project.floors[f]) project.floors[f] = createEmptyFloor();
  return project.floors[f];
}

export function getFloorElevation(project, floorNum) {
  const step = (project.wallHeight || DEFAULT_WALL_HEIGHT) + (project.slabThickness || SLAB_THICKNESS);
  return floorNum === 2 ? step : 0;
}

export function getFloorStepHeight(project) {
  return (project.wallHeight || DEFAULT_WALL_HEIGHT) + (project.slabThickness || SLAB_THICKNESS);
}

export function getNodeById(floor, id) {
  return floor.nodes.find((n) => n.id === id) || null;
}

export function getWallById(floor, id) {
  return floor.walls.find((w) => w.id === id) || null;
}

export function getWallEndpoints(floor, wall) {
  const a = getNodeById(floor, wall.a);
  const b = getNodeById(floor, wall.b);
  if (!a || !b) return null;
  return { a, b };
}

export function getWallLength(floor, wall) {
  const ep = getWallEndpoints(floor, wall);
  if (!ep) return 0;
  return Math.hypot(ep.b.x - ep.a.x, ep.b.y - ep.a.y);
}

export function getWallAngle(floor, wall) {
  const ep = getWallEndpoints(floor, wall);
  if (!ep) return 0;
  return Math.atan2(ep.b.y - ep.a.y, ep.b.x - ep.a.x);
}

export function findOrCreateNode(floor, x, y, tolerance = 0.08) {
  const rx = roundCoord(x);
  const ry = roundCoord(y);
  for (const node of floor.nodes) {
    if (Math.hypot(node.x - rx, node.y - ry) <= tolerance) {
      return node;
    }
  }
  const node = { id: genId('n'), x: rx, y: ry };
  floor.nodes.push(node);
  return node;
}

export function roundCoord(v) {
  return Math.round(v * 1000) / 1000;
}

export function addWall(floor, x1, y1, x2, y2, options = {}) {
  if (Math.hypot(x2 - x1, y2 - y1) < 0.2) return null;
  const na = findOrCreateNode(floor, x1, y1);
  const nb = findOrCreateNode(floor, x2, y2);
  if (na.id === nb.id) return null;
  // Cek duplikasi dinding antar dua node yang sama
  const exists = floor.walls.find(
    (w) => (w.a === na.id && w.b === nb.id) || (w.a === nb.id && w.b === na.id)
  );
  if (exists) return exists;
  const wall = {
    id: genId('w'),
    a: na.id,
    b: nb.id,
    thickness: options.thickness ?? DEFAULT_WALL_THICKNESS,
    height: options.height ?? DEFAULT_WALL_HEIGHT,
    color: options.color ?? '#f5f2eb',
  };
  floor.walls.push(wall);
  return wall;
}

export function addRoomBox(floor, x1, y1, x2, y2, options = {}) {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);
  if (maxX - minX < 0.6 || maxY - minY < 0.6) return null;

  addWall(floor, minX, minY, maxX, minY, options);
  addWall(floor, maxX, minY, maxX, maxY, options);
  addWall(floor, maxX, maxY, minX, maxY, options);
  addWall(floor, minX, maxY, minX, minY, options);

  const room = {
    id: genId('r'),
    name: options.name ?? `Ruang ${floor.rooms.length + 1}`,
    points: [
      { x: roundCoord(minX), y: roundCoord(minY) },
      { x: roundCoord(maxX), y: roundCoord(minY) },
      { x: roundCoord(maxX), y: roundCoord(maxY) },
      { x: roundCoord(minX), y: roundCoord(maxY) },
    ],
    floorMaterial: options.floorMaterial ?? 'tile',
    floorColor: options.floorColor ?? '#e7e0d4',
  };
  floor.rooms.push(room);
  return room;
}

export function addOpening(floor, wallId, type, t = 0.5, options = {}) {
  const wall = getWallById(floor, wallId);
  if (!wall) return null;
  const len = getWallLength(floor, wall);
  const defaults = {
    door: { width: 0.9, height: 2.1, sillHeight: 0, swing: 1, flip: 1, open: false },
    'double-door': { width: 1.6, height: 2.15, sillHeight: 0, swing: 1, flip: 1, open: false },
    'sliding-door': { width: 1.8, height: 2.15, sillHeight: 0, swing: 1, flip: 1, open: false },
    window: { width: 1.4, height: 1.25, sillHeight: 0.95, swing: 1, flip: 1, open: false },
  };
  const base = defaults[type] || defaults.door;
  const maxWidth = Math.max(0.4, len - 0.16);
  const width = Math.min(options.width ?? base.width, maxWidth);
  const safeMargin = (width / 2 + 0.08) / Math.max(len, 0.01);
  const clampedT = clamp(t, Math.min(0.5, safeMargin), Math.max(0.5, 1 - safeMargin));

  const opening = {
    id: genId('op'),
    wallId,
    type,
    t: roundCoord(clampedT),
    width: roundCoord(width),
    height: options.height ?? base.height,
    sillHeight: options.sillHeight ?? base.sillHeight,
    swing: options.swing ?? base.swing,
    flip: options.flip ?? base.flip,
    open: options.open ?? false,
  };
  floor.openings.push(opening);
  return opening;
}

export function addFurniture(floor, kind, x, y, options = {}) {
  const spec = FURNITURE_CATALOG.find((c) => c.kind === kind) || FURNITURE_CATALOG[0];
  const item = {
    id: genId('f'),
    kind: spec.kind,
    label: options.label ?? spec.label,
    x: roundCoord(x),
    y: roundCoord(y),
    rotation: options.rotation ?? 0,
    width: options.width ?? spec.width,
    depth: options.depth ?? spec.depth,
    height: options.height ?? spec.height,
    color: options.color ?? spec.color,
  };
  floor.furniture.push(item);
  return item;
}

export function addStair(floor, x, y, options = {}) {
  const stair = {
    id: genId('st'),
    x: roundCoord(x),
    y: roundCoord(y),
    width: options.width ?? 1.2,
    length: options.length ?? 3.8,
    rotation: options.rotation ?? -Math.PI / 2,
    steps: options.steps ?? 16,
  };
  floor.stairs.push(stair);
  return stair;
}

export function pruneOrphanNodes(floor) {
  const used = new Set();
  for (const w of floor.walls) {
    used.add(w.a);
    used.add(w.b);
  }
  floor.nodes = floor.nodes.filter((n) => used.has(n.id));
}

export function removeWall(floor, wallId) {
  floor.walls = floor.walls.filter((w) => w.id !== wallId);
  floor.openings = floor.openings.filter((o) => o.wallId !== wallId);
  pruneOrphanNodes(floor);
}

export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function computePolygonArea(points) {
  if (!points || points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % points.length];
    sum += p1.x * p2.y - p2.x * p1.y;
  }
  return Math.abs(sum) / 2;
}

export function computePolygonCentroid(points) {
  if (!points || points.length === 0) return { x: 0, y: 0 };
  let x = 0;
  let y = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
  }
  return { x: x / points.length, y: y / points.length };
}

export function pointInPolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const xi = points[i].x;
    const yi = points[i].y;
    const xj = points[j].x;
    const yj = points[j].y;
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) return { dist: Math.hypot(px - x1, py - y1), t: 0, cx: x1, cy: y1 };
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return { dist: Math.hypot(px - cx, py - cy), t, cx, cy };
}

export function getStairCorners(stair) {
  const hl = stair.length / 2;
  const hw = stair.width / 2;
  const c = Math.cos(stair.rotation);
  const s = Math.sin(stair.rotation);
  const local = [
    [-hl, -hw],
    [hl, -hw],
    [hl, hw],
    [-hl, hw],
  ];
  return local.map(([lx, lz]) => ({
    x: stair.x + lx * c - lz * s,
    y: stair.y + lx * s + lz * c,
  }));
}

export function getFloorBounds(project) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const fNum of [1, 2]) {
    const fl = getFloor(project, fNum);
    for (const n of fl.nodes) {
      minX = Math.min(minX, n.x);
      maxX = Math.max(maxX, n.x);
      minY = Math.min(minY, n.y);
      maxY = Math.max(maxY, n.y);
    }
    for (const r of fl.rooms) {
      for (const p of r.points) {
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
      }
    }
  }
  if (!isFinite(minX)) {
    return { minX: -5, maxX: 5, minY: -5, maxY: 5, cx: 0, cy: 0, width: 10, depth: 10 };
  }
  return {
    minX,
    maxX,
    minY,
    maxY,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    width: Math.max(4, maxX - minX),
    depth: Math.max(4, maxY - minY),
  };
}

export function getBuildingStats(project) {
  let totalArea = 0;
  let wallCount = 0;
  let doorCount = 0;
  let windowCount = 0;
  let hasFloor2 = false;
  for (const fNum of [1, 2]) {
    const fl = getFloor(project, fNum);
    if (fNum === 2 && (fl.walls.length > 0 || fl.rooms.length > 0)) hasFloor2 = true;
    for (const r of fl.rooms) totalArea += computePolygonArea(r.points);
    wallCount += fl.walls.length;
    for (const op of fl.openings) {
      if (op.type === 'window') windowCount += 1;
      else doorCount += 1;
    }
  }
  return { totalArea, wallCount, doorCount, windowCount, floorCount: hasFloor2 ? 2 : 1 };
}

export function hasFloor2Content(project) {
  const f2 = getFloor(project, 2);
  return f2.walls.length > 0 || f2.rooms.length > 0;
}

// Menghasilkan daftar segmen padat (solid) untuk collision mode berjalan
export function getCollisionSegments(project, floorNum) {
  const floor = getFloor(project, floorNum);
  const segs = [];

  for (const wall of floor.walls) {
    const ep = getWallEndpoints(floor, wall);
    if (!ep) continue;
    // Pagar balkon pendek juga menghalangi agar tidak jatuh dari lantai 2
    const dx = ep.b.x - ep.a.x;
    const dy = ep.b.y - ep.a.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.05) continue;

    // Kumpulkan bukaan pintu yang sedang TERBUKA sehingga bisa dilewati
    const openGaps = [];
    for (const op of floor.openings) {
      if (op.wallId !== wall.id) continue;
      if (op.type === 'window') continue;
      if (!op.open) continue;
      const center = op.t * len;
      const half = Math.max(0.25, op.width * 0.48);
      openGaps.push([Math.max(0, center - half), Math.min(len, center + half)]);
    }
    openGaps.sort((a, b) => a[0] - b[0]);

    let cursor = 0;
    const halfThick = (wall.thickness || DEFAULT_WALL_THICKNESS) * 0.5;
    for (const [g0, g1] of openGaps) {
      if (g0 - cursor > 0.05) {
        segs.push({
          x1: ep.a.x + (dx * cursor) / len,
          y1: ep.a.y + (dy * cursor) / len,
          x2: ep.a.x + (dx * g0) / len,
          y2: ep.a.y + (dy * g0) / len,
          radius: halfThick,
        });
      }
      cursor = Math.max(cursor, g1);
    }
    if (len - cursor > 0.05) {
      segs.push({
        x1: ep.a.x + (dx * cursor) / len,
        y1: ep.a.y + (dy * cursor) / len,
        x2: ep.b.x,
        y2: ep.b.y,
        radius: halfThick,
      });
    }
  }
  return segs;
}

export function getWalkStartPosition(project) {
  const f1 = getFloor(project, 1);
  // Cari pintu depan (biasanya dengan y terbesar)
  let best = null;
  let maxY = -Infinity;
  for (const op of f1.openings) {
    if (op.type === 'window') continue;
    const wall = getWallById(f1, op.wallId);
    if (!wall) continue;
    const ep = getWallEndpoints(f1, wall);
    if (!ep) continue;
    const px = ep.a.x + (ep.b.x - ep.a.x) * op.t;
    const py = ep.a.y + (ep.b.y - ep.a.y) * op.t;
    if (py > maxY) {
      maxY = py;
      best = { x: px, y: py };
    }
  }
  if (best) {
    return { x: best.x, y: best.y + 3.2, yaw: 0, floor: 1 };
  }
  const bounds = getFloorBounds(project);
  return { x: bounds.cx, y: bounds.maxY + 3.5, yaw: 0, floor: 1 };
}

export function validateProject(data) {
  if (!data || typeof data !== 'object' || !data.floors) return null;
  const project = createEmptyProject(data.name || 'Proyek Impor');
  project.wallHeight = Number(data.wallHeight) > 2 ? Number(data.wallHeight) : DEFAULT_WALL_HEIGHT;
  project.slabThickness = Number(data.slabThickness) > 0.05 ? Number(data.slabThickness) : SLAB_THICKNESS;
  project.roofStyle = ['hip', 'gable', 'flat', 'none'].includes(data.roofStyle) ? data.roofStyle : 'hip';
  project.roofColor = typeof data.roofColor === 'string' ? data.roofColor : '#5c3a2e';
  project.lightingMode = ['day', 'evening', 'night'].includes(data.lightingMode) ? data.lightingMode : 'day';
  project.activeFloor = data.activeFloor === 2 ? 2 : 1;

  for (const fNum of [1, 2]) {
    const src = data.floors[fNum];
    if (!src || typeof src !== 'object') continue;
    project.floors[fNum] = {
      nodes: Array.isArray(src.nodes) ? src.nodes : [],
      walls: Array.isArray(src.walls) ? src.walls : [],
      rooms: Array.isArray(src.rooms) ? src.rooms : [],
      openings: Array.isArray(src.openings) ? src.openings : [],
      stairs: Array.isArray(src.stairs) ? src.stairs : [],
      furniture: Array.isArray(src.furniture) ? src.furniture : [],
    };
  }
  return project;
}
