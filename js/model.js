// Model data tunggal (Single Source of Truth) untuk Rumah Design Studio Edutechdito
// Satuan: 1 unit = 1 meter.
// Sistem koordinat: 2D (x, y) -> 3D (x, z), tinggi 3D = y_3d (ke atas).

export const MAX_FLOORS = 2;
export const DEFAULT_WALL_HEIGHT = 3.2;
export const SLAB_THICKNESS = 0.15;
export const FLOOR_HEIGHT = DEFAULT_WALL_HEIGHT + SLAB_THICKNESS; // 3.35 m
export const DEFAULT_WALL_THICKNESS = 0.15;

export const FURNITURE_CATEGORIES = [
  { id: 'all', label: 'Semua' },
  { id: 'tamu', label: 'Tamu' },
  { id: 'kamar', label: 'Kamar' },
  { id: 'dapur', label: 'Dapur' },
  { id: 'km', label: 'KM' },
  { id: 'luar', label: 'Luar' },
];

export const FURNITURE_CATALOG = [
  // Ruang Tamu & Keluarga
  { kind: 'sofa', category: 'tamu', label: 'Sofa 3 Dudukan', width: 2.2, depth: 0.9, height: 0.85, color: '#475569' },
  { kind: 'armchair', category: 'tamu', label: 'Kursi Armchair', width: 0.85, depth: 0.82, height: 0.82, color: '#0f766e' },
  { kind: 'coffee-table', category: 'tamu', label: 'Meja Tamu', width: 1.15, depth: 0.65, height: 0.42, color: '#8b5a2b' },
  { kind: 'tv', category: 'tamu', label: 'Meja TV', width: 1.8, depth: 0.42, height: 1.35, color: '#1e293b' },
  { kind: 'bookshelf', category: 'tamu', label: 'Rak Buku', width: 1.2, depth: 0.35, height: 1.85, color: '#785032' },
  { kind: 'rug', category: 'tamu', label: 'Karpet', width: 2.4, depth: 1.7, height: 0.03, color: '#94a3b8' },
  { kind: 'floor-lamp', category: 'tamu', label: 'Lampu Berdiri', width: 0.42, depth: 0.42, height: 1.6, color: '#fbbf24' },
  { kind: 'ac', category: 'tamu', label: 'AC Split', width: 0.92, depth: 0.24, height: 0.3, color: '#f8fafc' },
  { kind: 'mezzanine', category: 'tamu', label: 'Mezzanine / Loft', width: 4.5, depth: 2.8, height: 3.45, color: '#18181b' },
  { kind: 'wood-loft', category: 'tamu', label: 'Loft Kayu & Tangga', width: 3.2, depth: 2.2, height: 2.35, color: '#a87442' },

  // Kamar Tidur & Kerja
  { kind: 'bed', category: 'kamar', label: 'Kasur Queen', width: 1.8, depth: 2.05, height: 0.6, color: '#60a5fa' },
  { kind: 'single-bed', category: 'kamar', label: 'Kasur Single', width: 1.05, depth: 2.0, height: 0.58, color: '#34d399' },
  { kind: 'wardrobe', category: 'kamar', label: 'Lemari Pakaian', width: 1.6, depth: 0.6, height: 2.1, color: '#9a6b3e' },
  { kind: 'nightstand', category: 'kamar', label: 'Nakas', width: 0.48, depth: 0.42, height: 0.52, color: '#8c6239' },
  { kind: 'desk', category: 'kamar', label: 'Meja Kerja', width: 1.3, depth: 0.62, height: 0.76, color: '#6b4423' },
  { kind: 'dressing-table', category: 'kamar', label: 'Meja Rias', width: 1.0, depth: 0.48, height: 1.45, color: '#d6c7b2' },

  // Dapur, Makan & Cuci
  { kind: 'kitchen', category: 'dapur', label: 'Meja Dapur', width: 2.4, depth: 0.65, height: 0.9, color: '#334155' },
  { kind: 'island', category: 'dapur', label: 'Kitchen Island', width: 1.8, depth: 0.85, height: 0.92, color: '#475569' },
  { kind: 'fridge', category: 'dapur', label: 'Kulkas 2 Pintu', width: 0.82, depth: 0.72, height: 1.82, color: '#cbd5e1' },
  { kind: 'stove', category: 'dapur', label: 'Kompor & Oven', width: 0.68, depth: 0.64, height: 0.9, color: '#1e293b' },
  { kind: 'table', category: 'dapur', label: 'Meja Makan', width: 1.6, depth: 0.9, height: 0.76, color: '#8b5a2b' },
  { kind: 'chair', category: 'dapur', label: 'Kursi', width: 0.5, depth: 0.5, height: 0.88, color: '#6b4423' },
  { kind: 'washing-machine', category: 'dapur', label: 'Mesin Cuci', width: 0.62, depth: 0.62, height: 0.86, color: '#e2e8f0' },

  // Kamar Mandi
  { kind: 'toilet', category: 'km', label: 'Kloset', width: 0.44, depth: 0.68, height: 0.78, color: '#f8fafc' },
  { kind: 'sink', category: 'km', label: 'Wastafel', width: 0.65, depth: 0.48, height: 0.85, color: '#f1f5f9' },
  { kind: 'shower', category: 'km', label: 'Shower Kaca', width: 1.0, depth: 1.0, height: 2.1, color: '#bae6fd' },
  { kind: 'bathtub', category: 'km', label: 'Bathtub', width: 0.82, depth: 1.65, height: 0.58, color: '#f8fafc' },

  // Eksterior, Teras Santai, Pagar, Kanopi & Garasi
  { kind: 'outdoor-lounge', category: 'luar', label: 'Teras Santai Roster', width: 4.2, depth: 3.4, height: 3.1, color: '#6b8e6b' },
  { kind: 'roster-wall', category: 'luar', label: 'Dinding Roster', width: 1.6, depth: 0.14, height: 1.8, color: '#6b8e6b' },
  { kind: 'wood-slat-panel', category: 'luar', label: 'Kisi Kayu (WPC)', width: 1.1, depth: 0.1, height: 2.6, color: '#9c6639' },
  { kind: 'ceiling-fan', category: 'tamu', label: 'Kipas Plafon', width: 1.25, depth: 1.25, height: 0.42, color: '#18181b' },
  { kind: 'fence', category: 'luar', label: 'Pagar Besi', width: 3.0, depth: 0.14, height: 1.45, color: '#1e293b' },
  { kind: 'gate', category: 'luar', label: 'Pintu Pagar', width: 3.2, depth: 0.18, height: 1.55, color: '#475569' },
  { kind: 'fence-wall', category: 'luar', label: 'Dinding Pagar', width: 3.0, depth: 0.22, height: 1.65, color: '#e2e8f0' },
  { kind: 'canopy', category: 'luar', label: 'Kanopi Luar', width: 3.6, depth: 3.2, height: 2.85, color: '#334155' },
  { kind: 'tiered-canopy', category: 'luar', label: 'Kanopi Balkon 2 Lt', width: 4.5, depth: 3.6, height: 6.3, color: '#27272a' },
  { kind: 'plant', category: 'luar', label: 'Tanaman Pot', width: 0.55, depth: 0.55, height: 1.25, color: '#2f855a' },
  { kind: 'bench', category: 'luar', label: 'Bangku Taman', width: 1.5, depth: 0.52, height: 0.8, color: '#8c5a32' },
  { kind: 'motorcycle', category: 'luar', label: 'Sepeda Motor', width: 0.72, depth: 1.9, height: 1.1, color: '#dc2626' },
  { kind: 'car', category: 'luar', label: 'Mobil (Carport)', width: 1.85, depth: 4.1, height: 1.48, color: '#2563eb' },
  { kind: 'water-tank', category: 'luar', label: 'Toren Air', width: 1.05, depth: 1.05, height: 1.45, color: '#0284c7' },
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

export function createEmptyProject(name = 'Rumah Baru', maxFloors = 1) {
  return {
    version: 1,
    name,
    maxFloors: maxFloors === 2 ? 2 : 1,
    wallHeight: DEFAULT_WALL_HEIGHT,
    floor2Height: 3.0,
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

export function addFloorSlab(floor, x1, y1, x2, y2, options = {}) {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);
  if (maxX - minX < 0.5 || maxY - minY < 0.5) return null;

  const isFloor2 = options.isFloor2 === true;
  const room = {
    id: genId('r'),
    name: options.name ?? (isFloor2 ? 'Balkon' : 'Teras / Lantai Luar'),
    points: [
      { x: roundCoord(minX), y: roundCoord(minY) },
      { x: roundCoord(maxX), y: roundCoord(minY) },
      { x: roundCoord(maxX), y: roundCoord(maxY) },
      { x: roundCoord(minX), y: roundCoord(maxY) },
    ],
    floorMaterial: options.floorMaterial ?? 'concrete',
    floorColor: options.floorColor ?? '#b0b8c1',
    noCeiling: true,
    isTerrace: true,
  };
  floor.rooms.push(room);
  return room;
}

// Deteksi otomatis area ruangan tertutup dari garis dinding yang digambar manual (planar face finder)
export function detectClosedRooms(floor) {
  const nodeMap = new Map(floor.nodes.map((n) => [n.id, n]));
  const adj = new Map();
  const halfEdges = [];

  for (const w of floor.walls) {
    if ((w.height ?? DEFAULT_WALL_HEIGHT) < 1.2) continue; // abaikan pagar pendek
    const a = nodeMap.get(w.a);
    const b = nodeMap.get(w.b);
    if (!a || !b || a.id === b.id) continue;
    const e1 = { id: halfEdges.length, from: a.id, to: b.id, angle: Math.atan2(b.y - a.y, b.x - a.x), visited: false };
    halfEdges.push(e1);
    const e2 = { id: halfEdges.length, from: b.id, to: a.id, angle: Math.atan2(a.y - b.y, a.x - b.x), visited: false };
    halfEdges.push(e2);
    if (!adj.has(a.id)) adj.set(a.id, []);
    if (!adj.has(b.id)) adj.set(b.id, []);
    adj.get(a.id).push(e1);
    adj.get(b.id).push(e2);
  }

  if (halfEdges.length < 6) return 0;

  for (const list of adj.values()) {
    list.sort((u, v) => u.angle - v.angle);
  }

  let created = 0;
  for (const startEdge of halfEdges) {
    if (startEdge.visited) continue;
    const cycle = [];
    let cur = startEdge;
    let guard = 0;
    let valid = true;

    while (cur && !cur.visited && guard < 100) {
      guard += 1;
      cur.visited = true;
      cycle.push(cur);
      const nextNode = cur.to;
      const outEdges = adj.get(nextNode);
      if (!outEdges || outEdges.length < 2) {
        valid = false;
        break;
      }
      const backAngle = Math.atan2(
        nodeMap.get(cur.from).y - nodeMap.get(nextNode).y,
        nodeMap.get(cur.from).x - nodeMap.get(nextNode).x
      );
      let backIdx = -1;
      let bestDiff = Infinity;
      for (let i = 0; i < outEdges.length; i++) {
        let diff = Math.abs(outEdges[i].angle - backAngle);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        if (diff < bestDiff) {
          bestDiff = diff;
          backIdx = i;
        }
      }
      const nextIdx = (backIdx - 1 + outEdges.length) % outEdges.length;
      cur = outEdges[nextIdx];
      if (cur.id === startEdge.id) break;
    }

    if (!valid || cur?.id !== startEdge.id || cycle.length < 3) continue;

    const pts = cycle.map((e) => {
      const n = nodeMap.get(e.from);
      return { x: roundCoord(n.x), y: roundCoord(n.y) };
    });

    // Hitung signed area; buang sisi terluar (unbounded outer face) & area terlalu kecil
    let signedArea = 0;
    for (let i = 0; i < pts.length; i++) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % pts.length];
      signedArea += p1.x * p2.y - p2.x * p1.y;
    }
    signedArea *= 0.5;
    if (signedArea <= 0.45) continue;

    const c = computePolygonCentroid(pts);
    const alreadyExists = floor.rooms.some((r) => pointInPolygon(c.x, c.y, r.points));
    if (alreadyExists) continue;

    floor.rooms.push({
      id: genId('r'),
      name: `Ruang ${floor.rooms.length + 1}`,
      points: pts,
      floorMaterial: 'tile',
      floorColor: '#e7e0d4',
    });
    created += 1;
  }

  return created;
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
  const maxF = project.maxFloors === 2 ? 2 : 1;
  let hasFloor2 = false;
  for (const fNum of maxF === 2 ? [1, 2] : [1]) {
    const fl = getFloor(project, fNum);
    if (fNum === 2 && (fl.walls.length > 0 || fl.rooms.length > 0)) hasFloor2 = true;
    for (const r of fl.rooms) totalArea += computePolygonArea(r.points);
    wallCount += fl.walls.length;
    for (const op of fl.openings) {
      if (op.type === 'window') windowCount += 1;
      else doorCount += 1;
    }
  }
  return { totalArea, wallCount, doorCount, windowCount, floorCount: hasFloor2 ? 2 : 1, maxFloors: maxF };
}

export function isOutdoorRoom(room) {
  if (!room) return false;
  if (room.isTerrace || room.noCeiling) return true;
  if (room.floorMaterial === 'grass' || room.floorMaterial === 'concrete') return true;
  return /teras|balkon|taman|carport|garasi|halaman/i.test(room.name || '');
}

export function getDetailedAreaSummary(project) {
  const maxF = project.maxFloors === 2 ? 2 : 1;
  const buildFloorSummary = (fNum) => {
    const fl = getFloor(project, fNum);
    const rooms = [];
    let indoor = 0;
    let outdoor = 0;
    for (const r of fl.rooms) {
      const area = computePolygonArea(r.points);
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of r.points || []) {
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
      }
      const width = isFinite(minX) ? Math.max(0, maxX - minX) : 0;
      const depth = isFinite(minY) ? Math.max(0, maxY - minY) : 0;
      const outdoorFlag = isOutdoorRoom(r);
      if (outdoorFlag) outdoor += area;
      else indoor += area;
      rooms.push({ id: r.id, floor: fNum, name: r.name || 'Ruang', width, depth, area, isOutdoor: outdoorFlag });
    }
    return { floor: fNum, indoor, outdoor, total: indoor + outdoor, rooms };
  };

  const f1 = buildFloorSummary(1);
  const f2 = maxF === 2 ? buildFloorSummary(2) : { floor: 2, indoor: 0, outdoor: 0, total: 0, rooms: [] };
  const grandIndoor = f1.indoor + f2.indoor;
  const grandOutdoor = f1.outdoor + f2.outdoor;
  return {
    maxFloors: maxF,
    floor1: f1,
    floor2: f2,
    grandIndoor,
    grandOutdoor,
    grandTotal: grandIndoor + grandOutdoor,
  };
}

export function getRoomBounds(room) {
  if (!room || !room.points || room.points.length === 0) return null;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of room.points) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  return {
    minX,
    maxX,
    minY,
    maxY,
    width: Math.max(0.2, maxX - minX),
    depth: Math.max(0.2, maxY - minY),
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
}

function isPointOnRoomBoundary(x, y, room, eps = 0.08) {
  if (!room || !room.points || room.points.length < 3) return false;
  for (let i = 0; i < room.points.length; i++) {
    const a = room.points[i];
    const b = room.points[(i + 1) % room.points.length];
    if (distToSegment(x, y, a.x, a.y, b.x, b.y).dist <= eps) return true;
  }
  return false;
}

export function isWallOnRoomBoundary(floor, wall, room, eps = 0.09) {
  const ep = getWallEndpoints(floor, wall);
  if (!ep) return false;
  const mx = (ep.a.x + ep.b.x) / 2;
  const my = (ep.a.y + ep.b.y) / 2;
  return (
    isPointOnRoomBoundary(ep.a.x, ep.a.y, room, eps) &&
    isPointOnRoomBoundary(ep.b.x, ep.b.y, room, eps) &&
    isPointOnRoomBoundary(mx, my, room, eps)
  );
}

// Memisahkan node/dinding ruangan dari ruangan lain saat digeser agar tidak menarik dinding miring
export function detachRoomSharedNodes(floor, room) {
  const otherRooms = floor.rooms.filter((r) => r.id !== room.id && !r.isTerrace);
  const eps = 0.09;
  const roomNodeIds = new Set();
  for (const n of floor.nodes) {
    if (isPointOnRoomBoundary(n.x, n.y, room, eps)) {
      roomNodeIds.add(n.id);
    }
  }
  const sharedNodeMap = new Map(); // oldNodeId -> clonedNodeId
  for (const nId of roomNodeIds) {
    const n = getNodeById(floor, nId);
    if (!n) continue;
    const touchedByOther = otherRooms.some((or) => isPointOnRoomBoundary(n.x, n.y, or, eps));
    if (touchedByOther) {
      const clone = { id: genId('n'), x: n.x, y: n.y };
      floor.nodes.push(clone);
      sharedNodeMap.set(n.id, clone.id);
    }
  }
  if (sharedNodeMap.size === 0) return roomNodeIds;

  const newWalls = [];
  for (const w of floor.walls) {
    const onThis = isWallOnRoomBoundary(floor, w, room, eps);
    if (!onThis) continue;
    const onOther = otherRooms.some((or) => isWallOnRoomBoundary(floor, w, or, eps));
    if (onOther) {
      // Dinding bersama: biarkan dinding asli untuk ruang lain, buat salinan untuk ruang ini
      newWalls.push({
        id: genId('w'),
        a: sharedNodeMap.get(w.a) || w.a,
        b: sharedNodeMap.get(w.b) || w.b,
        thickness: w.thickness,
        height: w.height,
        color: w.color,
      });
    } else {
      // Dinding eksklusif milik ruang ini: sambungkan ke node hasil klon
      if (sharedNodeMap.has(w.a)) w.a = sharedNodeMap.get(w.a);
      if (sharedNodeMap.has(w.b)) w.b = sharedNodeMap.get(w.b);
    }
  }
  for (const nw of newWalls) floor.walls.push(nw);

  // Kembalikan kumpulan ID node yang eksklusif bergerak bersama ruangan ini
  const resultIds = new Set();
  for (const nId of roomNodeIds) {
    resultIds.add(sharedNodeMap.get(nId) || nId);
  }
  return resultIds;
}

export function translateRoom(floor, roomId, dx, dy, moveWithWalls = true) {
  const room = floor.rooms.find((r) => r.id === roomId);
  if (!room || (!dx && !dy)) return false;

  const origPts = room.points.map((p) => ({ x: p.x, y: p.y }));
  let moveNodeIds = new Set();
  if (moveWithWalls && !room.isTerrace) {
    moveNodeIds = detachRoomSharedNodes(floor, room);
  }

  for (const p of room.points) {
    p.x = roundCoord(p.x + dx);
    p.y = roundCoord(p.y + dy);
  }
  if (moveWithWalls && !room.isTerrace) {
    for (const n of floor.nodes) {
      if (moveNodeIds.has(n.id)) {
        n.x = roundCoord(n.x + dx);
        n.y = roundCoord(n.y + dy);
      }
    }
  }
  for (const f of floor.furniture) {
    if (pointInPolygon(f.x, f.y, origPts)) {
      f.x = roundCoord(f.x + dx);
      f.y = roundCoord(f.y + dy);
    }
  }
  return true;
}

export function setRoomSize(floor, roomId, targetW, targetD, moveWithWalls = true) {
  const room = floor.rooms.find((r) => r.id === roomId);
  const b = getRoomBounds(room);
  if (!room || !b) return false;
  const newW = Math.max(0.6, Math.min(25, roundCoord(Number(targetW) || b.width)));
  const newD = Math.max(0.6, Math.min(25, roundCoord(Number(targetD) || b.depth)));
  const sx = newW / b.width;
  const sy = newD / b.depth;
  const eps = 0.08;

  if (moveWithWalls && !room.isTerrace) {
    for (const n of floor.nodes) {
      if (n.x >= b.minX - eps && n.x <= b.maxX + eps && n.y >= b.minY - eps && n.y <= b.maxY + eps) {
        if (Math.abs(n.x - b.maxX) < eps) n.x = roundCoord(b.minX + newW);
        if (Math.abs(n.y - b.maxY) < eps) n.y = roundCoord(b.minY + newD);
      }
    }
  }
  for (const p of room.points) {
    p.x = roundCoord(b.minX + (p.x - b.minX) * sx);
    p.y = roundCoord(b.minY + (p.y - b.minY) * sy);
  }
  return true;
}

export function resizeRoom(floor, roomId, dw, dd, moveWithWalls = true) {
  const room = floor.rooms.find((r) => r.id === roomId);
  const b = getRoomBounds(room);
  if (!room || !b) return false;
  return setRoomSize(floor, roomId, b.width + dw, b.depth + dd, moveWithWalls);
}

export function hasFloor2Content(project) {
  if (project.maxFloors !== 2) return false;
  const f2 = getFloor(project, 2);
  return f2.walls.length > 0 || f2.rooms.length > 0;
}

export function copyFloor1OutlineToFloor2(project) {
  const f1 = getFloor(project, 1);
  const f2 = getFloor(project, 2);
  // Salin node & dinding tinggi (bukan kolom pendek/pagar) sebagai dasar lantai 2
  const nodeMap = new Map();
  for (const n of f1.nodes) {
    const copy = { id: genId('n2'), x: n.x, y: n.y };
    f2.nodes.push(copy);
    nodeMap.set(n.id, copy.id);
  }
  for (const w of f1.walls) {
    if ((w.height || DEFAULT_WALL_HEIGHT) < 1.5) continue;
    const na = nodeMap.get(w.a);
    const nb = nodeMap.get(w.b);
    if (!na || !nb) continue;
    f2.walls.push({
      id: genId('w2'),
      a: na,
      b: nb,
      thickness: w.thickness,
      height: project.floor2Height || 3.0,
      color: w.color,
    });
  }
  pruneOrphanNodes(f2);
}

export function getFloorBoundsByNum(project, floorNum) {
  const fl = getFloor(project, floorNum);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const n of fl.nodes) {
    minX = Math.min(minX, n.x); maxX = Math.max(maxX, n.x);
    minY = Math.min(minY, n.y); maxY = Math.max(maxY, n.y);
  }
  for (const r of fl.rooms) {
    for (const p of r.points) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
  }
  if (!isFinite(minX)) return null;
  return {
    minX,
    maxX,
    minY,
    maxY,
    width: Math.max(0.5, maxX - minX),
    depth: Math.max(0.5, maxY - minY),
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
}

export function applyFloor2Size(project, targetWidth, targetDepth, targetHeight) {
  const w = Math.max(2, Math.min(24, Number(targetWidth) || 6));
  const d = Math.max(2, Math.min(24, Number(targetDepth) || 6));
  const h = Math.max(2.2, Math.min(4.8, Number(targetHeight) || 3.0));
  project.maxFloors = 2;
  project.floor2Height = roundCoord(h);

  const f2 = getFloor(project, 2);
  const f2Bounds = getFloorBoundsByNum(project, 2);

  if (!f2Bounds) {
    // Jika lantai 2 kosong, buat ruangan kotak siap edit tepat di atas pusat lantai 1
    const f1Bounds = getFloorBoundsByNum(project, 1) || { cx: 4, cy: 4 };
    addRoomBox(f2, f1Bounds.cx - w / 2, f1Bounds.cy - d / 2, f1Bounds.cx + w / 2, f1Bounds.cy + d / 2, {
      name: 'Ruang Lantai 2',
      height: project.floor2Height,
      floorMaterial: 'wood',
      floorColor: '#c49a6c',
    });
    return 'created';
  }

  // Skala seluruh titik, ruangan, dan furnitur Lantai 2 secara proporsional dari titik tengah
  const sx = w / f2Bounds.width;
  const sy = d / f2Bounds.depth;
  const cx = f2Bounds.cx;
  const cy = f2Bounds.cy;

  for (const n of f2.nodes) {
    n.x = roundCoord(cx + (n.x - cx) * sx);
    n.y = roundCoord(cy + (n.y - cy) * sy);
  }
  for (const r of f2.rooms) {
    for (const p of r.points) {
      p.x = roundCoord(cx + (p.x - cx) * sx);
      p.y = roundCoord(cy + (p.y - cy) * sy);
    }
  }
  for (const f of f2.furniture) {
    f.x = roundCoord(cx + (f.x - cx) * sx);
    f.y = roundCoord(cy + (f.y - cy) * sy);
  }
  for (const wall of f2.walls) {
    // Jangan ubah tinggi railing balkon pendek (< 1.5m)
    if ((wall.height || h) >= 1.5) wall.height = project.floor2Height;
  }
  return 'resized';
}

export function setFloor2WallHeight(project, height) {
  const h = Math.max(2.2, Math.min(4.8, Number(height) || 3.0));
  project.floor2Height = roundCoord(h);
  const f2 = getFloor(project, 2);
  for (const wall of f2.walls) {
    if ((wall.height || h) >= 1.5) wall.height = project.floor2Height;
  }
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

    // Kumpulkan bukaan pintu yang sedang TERBUKA (termasuk dinding segaris tumpang tindih!)
    const openGaps = [];
    const ux = dx / len;
    const uy = dy / len;
    for (const op of floor.openings) {
      if (op.type === 'window' || !op.open) continue;
      if (op.wallId === wall.id) {
        const center = op.t * len;
        const half = Math.max(0.25, op.width * 0.48);
        openGaps.push([Math.max(0, center - half), Math.min(len, center + half)]);
      } else {
        const ow = floor.walls.find((w) => w.id === op.wallId);
        const oep = ow ? getWallEndpoints(floor, ow) : null;
        if (!ow || !oep) continue;
        const odx = oep.b.x - oep.a.x;
        const ody = oep.b.y - oep.a.y;
        const olen = Math.hypot(odx, ody);
        if (olen < 0.05) continue;
        if (Math.abs((odx / olen) * ux + (ody / olen) * uy) < 0.985) continue;
        const relX = oep.a.x + odx * op.t - ep.a.x;
        const relY = oep.a.y + ody * op.t - ep.a.y;
        const along = relX * ux + relY * uy;
        const perp = Math.abs(-relX * uy + relY * ux);
        if (perp > Math.max(wall.thickness || DEFAULT_WALL_THICKNESS, ow.thickness || DEFAULT_WALL_THICKNESS) * 0.95) continue;
        const half = Math.max(0.25, op.width * 0.48);
        if (along + half > 0 && along - half < len) {
          openGaps.push([Math.max(0, along - half), Math.min(len, along + half)]);
        }
      }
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
  project.floor2Height = Number(data.floor2Height) >= 2.2 ? Number(data.floor2Height) : 3.0;
  project.slabThickness = Number(data.slabThickness) > 0.05 ? Number(data.slabThickness) : SLAB_THICKNESS;
  project.roofStyle = ['hip', 'gable', 'flat', 'none'].includes(data.roofStyle) ? data.roofStyle : 'hip';
  project.roofColor = typeof data.roofColor === 'string' ? data.roofColor : '#5c3a2e';
  project.lightingMode = ['day', 'evening', 'night'].includes(data.lightingMode) ? data.lightingMode : 'day';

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
  const hasF2Data = project.floors[2].walls.length > 0 || project.floors[2].rooms.length > 0;
  project.maxFloors = data.maxFloors === 2 || (data.maxFloors == null && hasF2Data) ? 2 : 1;
  project.activeFloor = project.maxFloors === 2 && data.activeFloor === 2 ? 2 : 1;
  return project;
}
