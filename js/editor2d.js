// Editor Denah 2D Interaktif (mendukung Mouse/Trackpad Laptop & Touch/Pinch Android)
import {
  getFloor,
  getWallById,
  getWallEndpoints,
  getWallLength,
  getFloorBounds,
  addWall,
  addRoomBox,
  addFloorSlab,
  addOpening,
  addFurniture,
  addStair,
  removeWall,
  pruneOrphanNodes,
  computePolygonArea,
  computePolygonCentroid,
  pointInPolygon,
  distToSegment,
  getRoomBounds,
  detachRoomSharedNodes,
  clamp,
  roundCoord,
  FURNITURE_CATALOG,
} from './model.js?v=20261226c';

export class Editor2D {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.callbacks = callbacks;

    this.project = null;
    this.tool = 'select'; // 'select' | 'pan' | 'wall' | 'room' | 'door' | 'double-door' | 'sliding-door' | 'window' | 'stair' | 'furniture' | 'delete'
    this.furnitureKind = 'sofa';
    this.snapGrid = 0.25;
    this.showDimensions = true;

    // Pengaturan geser & tarik ukuran ruangan yang dipilih
    this.allowMoveRoom = true;
    this.allowResizeRoom = true;
    this.moveRoomWithWalls = true;

    // Kamera 2D (koordinat dunia meter -> layar px)
    this.camX = 4.5;
    this.camY = 6.0;
    this.scale = 48; // pixel per meter

    // Interaksi pointer & multitouch
    this.pointers = new Map();
    this.pinchPrevDist = null;
    this.pinchPrevCenter = null;

    this.hoverWorld = null;
    this.hoverSnapNode = null;
    this.hoverWall = null;
    this.wallChainStart = null; // titik awal saat menggambar dinding berantai
    this.roomDragStart = null;
    this.panPrev = null;
    this.dragState = null;
    this.selected = null; // { kind: 'wall'|'opening'|'room'|'furniture'|'stair', id }
    this.spaceDown = false;
    this.dirty = true;
    this.rafId = null;

    this.bindEvents();
    this.resize();
    this.loop();
  }

  setProject(project, shouldFit = false) {
    this.project = project;
    this.selected = null;
    this.wallChainStart = null;
    this.roomDragStart = null;
    if (shouldFit) this.fitView();
    this.markDirty();
  }

  setTool(tool) {
    this.tool = tool;
    this.wallChainStart = null;
    this.roomDragStart = null;
    this.dragState = null;
    this.updateCursor();
    this.markDirty();
  }

  setFurnitureKind(kind) {
    this.furnitureKind = kind;
    this.markDirty();
  }

  clearSelection() {
    this.selected = null;
    this.callbacks.onSelect?.(null);
    this.markDirty();
  }

  markDirty() {
    this.dirty = true;
  }

  updateCursor() {
    if (this.spaceDown || this.tool === 'pan') {
      this.canvas.style.cursor = 'grab';
    } else if (this.tool === 'delete') {
      this.canvas.style.cursor = 'not-allowed';
    } else if (this.tool === 'select') {
      this.canvas.style.cursor = 'default';
    } else {
      this.canvas.style.cursor = 'crosshair';
    }
  }

  fitView() {
    if (!this.project) return;
    const b = getFloorBounds(this.project);
    const w = this.canvas.clientWidth || 800;
    const h = this.canvas.clientHeight || 600;
    const pad = 1.38;
    const sx = w / (b.width * pad);
    const sy = h / (b.depth * pad);
    this.scale = clamp(Math.min(sx, sy), 18, 120);
    this.camX = b.cx;
    this.camY = b.cy;
    this.markDirty();
  }

  zoomBy(factor, screenX, screenY) {
    const cx = screenX ?? this.canvas.clientWidth / 2;
    const cy = screenY ?? this.canvas.clientHeight / 2;
    const before = this.screenToWorld(cx, cy);
    this.scale = clamp(this.scale * factor, 14, 180);
    const after = this.screenToWorld(cx, cy);
    this.camX += before.x - after.x;
    this.camY += before.y - after.y;
    this.markDirty();
  }

  resize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(100, Math.floor(rect?.width || window.innerWidth));
    const h = Math.max(100, Math.floor(rect?.height || window.innerHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.markDirty();
  }

  worldToScreen(wx, wy) {
    const w = this.canvas.clientWidth || 800;
    const h = this.canvas.clientHeight || 600;
    return {
      x: (wx - this.camX) * this.scale + w / 2,
      y: (wy - this.camY) * this.scale + h / 2,
    };
  }

  screenToWorld(sx, sy) {
    const w = this.canvas.clientWidth || 800;
    const h = this.canvas.clientHeight || 600;
    return {
      x: (sx - w / 2) / this.scale + this.camX,
      y: (sy - h / 2) / this.scale + this.camY,
    };
  }

  snapPoint(wx, wy, refPoint = null) {
    const floor = getFloor(this.project);
    const nodeSnapMeters = 15 / this.scale;
    let bestNode = null;
    let bestDist = nodeSnapMeters;
    for (const n of floor.nodes) {
      const d = Math.hypot(n.x - wx, n.y - wy);
      if (d < bestDist) {
        bestDist = d;
        bestNode = n;
      }
    }
    if (bestNode) {
      return { x: bestNode.x, y: bestNode.y, node: bestNode };
    }

    // Jika lantai 2, juga snap lembut ke titik lantai 1
    if (this.project.activeFloor === 2) {
      const f1 = getFloor(this.project, 1);
      for (const n of f1.nodes) {
        const d = Math.hypot(n.x - wx, n.y - wy);
        if (d < nodeSnapMeters * 0.85) {
          return { x: n.x, y: n.y, node: null };
        }
      }
    }

    let x = Math.round(wx / this.snapGrid) * this.snapGrid;
    let y = Math.round(wy / this.snapGrid) * this.snapGrid;

    if (refPoint) {
      const dx = Math.abs(wx - refPoint.x);
      const dy = Math.abs(wy - refPoint.y);
      if (dx < 0.2 && dy > 0.4) x = refPoint.x;
      if (dy < 0.2 && dx > 0.4) y = refPoint.y;
    }

    return { x: roundCoord(x), y: roundCoord(y), node: null };
  }

  findWallAt(wx, wy, toleranceMeters = 14 / this.scale) {
    const floor = getFloor(this.project);
    let best = null;
    let minDist = toleranceMeters;
    for (const wall of floor.walls) {
      const ep = getWallEndpoints(floor, wall);
      if (!ep) continue;
      const res = distToSegment(wx, wy, ep.a.x, ep.a.y, ep.b.x, ep.b.y);
      const eff = res.dist - wall.thickness * 0.5;
      if (eff < minDist) {
        minDist = eff;
        best = { wall, t: res.t, cx: res.cx, cy: res.cy, ep };
      }
    }
    return best;
  }

  findOpeningAt(wx, wy) {
    const floor = getFloor(this.project);
    const tol = Math.max(0.28, 16 / this.scale);
    for (const op of floor.openings) {
      const wall = getWallById(floor, op.wallId);
      if (!wall) continue;
      const ep = getWallEndpoints(floor, wall);
      if (!ep) continue;
      const px = ep.a.x + (ep.b.x - ep.a.x) * op.t;
      const py = ep.a.y + (ep.b.y - ep.a.y) * op.t;
      if (Math.hypot(wx - px, wy - py) <= Math.max(tol, op.width * 0.48)) {
        return op;
      }
    }
    return null;
  }

  findFurnitureAt(wx, wy) {
    const floor = getFloor(this.project);
    for (let i = floor.furniture.length - 1; i >= 0; i--) {
      const item = floor.furniture[i];
      const dx = wx - item.x;
      const dy = wy - item.y;
      const c = Math.cos(-item.rotation);
      const s = Math.sin(-item.rotation);
      const lx = dx * c - dy * s;
      const ly = dx * s + dy * c;
      if (Math.abs(lx) <= item.width / 2 + 0.12 && Math.abs(ly) <= item.depth / 2 + 0.12) {
        return item;
      }
    }
    return null;
  }

  findStairAt(wx, wy) {
    const floor = getFloor(this.project);
    for (let i = floor.stairs.length - 1; i >= 0; i--) {
      const st = floor.stairs[i];
      const dx = wx - st.x;
      const dy = wy - st.y;
      const c = Math.cos(-st.rotation);
      const s = Math.sin(-st.rotation);
      const lx = dx * c - dy * s;
      const ly = dx * s + dy * c;
      if (Math.abs(lx) <= st.length / 2 + 0.15 && Math.abs(ly) <= st.width / 2 + 0.15) {
        return st;
      }
    }
    return null;
  }

  findNodeAt(wx, wy) {
    const floor = getFloor(this.project);
    const tol = 14 / this.scale;
    let best = null;
    let bestDist = tol;
    for (const n of floor.nodes) {
      const d = Math.hypot(n.x - wx, n.y - wy);
      if (d < bestDist) {
        bestDist = d;
        best = n;
      }
    }
    return best;
  }

  findRoomAt(wx, wy) {
    const floor = getFloor(this.project);
    for (let i = floor.rooms.length - 1; i >= 0; i--) {
      const r = floor.rooms[i];
      if (pointInPolygon(wx, wy, r.points)) return r;
    }
    return null;
  }

  getRoomHandles(room) {
    const b = getRoomBounds(room);
    if (!b) return [];
    const mx = (b.minX + b.maxX) / 2;
    const my = (b.minY + b.maxY) / 2;
    return [
      { id: 'nw', x: b.minX, y: b.minY, cursor: 'nwse-resize' },
      { id: 'n', x: mx, y: b.minY, cursor: 'ns-resize' },
      { id: 'ne', x: b.maxX, y: b.minY, cursor: 'nesw-resize' },
      { id: 'e', x: b.maxX, y: my, cursor: 'ew-resize' },
      { id: 'se', x: b.maxX, y: b.maxY, cursor: 'nwse-resize' },
      { id: 's', x: mx, y: b.maxY, cursor: 'ns-resize' },
      { id: 'sw', x: b.minX, y: b.maxY, cursor: 'nesw-resize' },
      { id: 'w', x: b.minX, y: my, cursor: 'ew-resize' },
    ];
  }

  findRoomHandleAt(wx, wy) {
    if (!this.allowResizeRoom || this.tool !== 'select' || this.selected?.kind !== 'room') return null;
    const floor = getFloor(this.project);
    const room = floor.rooms.find((r) => r.id === this.selected.id);
    if (!room || room.locked) return null;
    const tol = Math.max(0.24, 16 / this.scale);
    let best = null;
    let bestDist = tol;
    for (const h of this.getRoomHandles(room)) {
      const d = Math.hypot(wx - h.x, wy - h.y);
      if (d <= bestDist) {
        bestDist = d;
        best = { handle: h, room };
      }
    }
    return best;
  }

  getLocalXY(e) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  bindEvents() {
    this.canvas.style.touchAction = 'none';

    this.onPointerDown = (e) => {
      if (!this.project) return;
      this.canvas.setPointerCapture?.(e.pointerId);
      const pt = this.getLocalXY(e);
      this.pointers.set(e.pointerId, pt);

      // Multitouch pinch-zoom di Android
      if (this.pointers.size === 2) {
        this.dragState = null;
        this.roomDragStart = null;
        const pts = [...this.pointers.values()];
        this.pinchPrevDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        this.pinchPrevCenter = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        return;
      }

      if (e.button === 1 || this.spaceDown || this.tool === 'pan') {
        this.panPrev = pt;
        this.canvas.style.cursor = 'grabbing';
        return;
      }

      const world = this.screenToWorld(pt.x, pt.y);
      const floor = getFloor(this.project);

      if (this.tool === 'wall') {
        const snapped = this.snapPoint(world.x, world.y, this.wallChainStart);
        if (!this.wallChainStart) {
          this.wallChainStart = { x: snapped.x, y: snapped.y };
        } else {
          const dist = Math.hypot(snapped.x - this.wallChainStart.x, snapped.y - this.wallChainStart.y);
          if (dist >= 0.25) {
            this.callbacks.onBeforeMutate?.();
            addWall(floor, this.wallChainStart.x, this.wallChainStart.y, snapped.x, snapped.y);
            this.wallChainStart = { x: snapped.x, y: snapped.y };
            this.callbacks.onMutate?.();
          } else {
            this.wallChainStart = null;
          }
        }
        this.markDirty();
        return;
      }

      if (this.tool === 'room' || this.tool === 'slab') {
        const snapped = this.snapPoint(world.x, world.y);
        this.roomDragStart = { x: snapped.x, y: snapped.y };
        this.hoverWorld = { x: snapped.x, y: snapped.y };
        this.markDirty();
        return;
      }

      if (['door', 'double-door', 'sliding-door', 'window'].includes(this.tool)) {
        const hit = this.findWallAt(world.x, world.y, Math.max(0.45, 22 / this.scale));
        if (hit) {
          this.callbacks.onBeforeMutate?.();
          const op = addOpening(floor, hit.wall.id, this.tool, hit.t);
          if (op) {
            this.selected = { kind: 'opening', id: op.id };
            this.callbacks.onSelect?.(this.selected);
            this.callbacks.onMutate?.();
            this.callbacks.onToast?.(
              this.tool === 'window' ? 'Jendela terpasang di dinding' : 'Pintu terpasang di dinding'
            );
          }
        } else {
          this.callbacks.onToast?.('Ketuk langsung pada garis dinding untuk memasang bukaan');
        }
        this.markDirty();
        return;
      }

      if (this.tool === 'stair') {
        if (this.project.activeFloor !== 1) {
          this.callbacks.onToast?.('Tangga diletakkan di Lantai 1 (otomatis menembus Lantai 2)');
          return;
        }
        const snapped = this.snapPoint(world.x, world.y);
        this.callbacks.onBeforeMutate?.();
        const st = addStair(floor, snapped.x, snapped.y);
        this.selected = { kind: 'stair', id: st.id };
        this.callbacks.onSelect?.(this.selected);
        this.callbacks.onMutate?.();
        this.callbacks.onToast?.('Tangga ditambahkan — putar di panel properti jika perlu');
        this.markDirty();
        return;
      }

      if (this.tool === 'furniture') {
        const snapped = this.snapPoint(world.x, world.y);
        this.callbacks.onBeforeMutate?.();
        const item = addFurniture(floor, this.furnitureKind, snapped.x, snapped.y);
        this.selected = { kind: 'furniture', id: item.id };
        this.callbacks.onSelect?.(this.selected);
        this.callbacks.onMutate?.();
        this.markDirty();
        return;
      }

      if (this.tool === 'delete') {
        const hitOp = this.findOpeningAt(world.x, world.y);
        if (hitOp) {
          this.callbacks.onBeforeMutate?.();
          floor.openings = floor.openings.filter((o) => o.id !== hitOp.id);
          this.callbacks.onMutate?.();
          this.clearSelection();
          return;
        }
        const hitFurn = this.findFurnitureAt(world.x, world.y);
        if (hitFurn) {
          this.callbacks.onBeforeMutate?.();
          floor.furniture = floor.furniture.filter((f) => f.id !== hitFurn.id);
          this.callbacks.onMutate?.();
          this.clearSelection();
          return;
        }
        const hitStair = this.findStairAt(world.x, world.y);
        if (hitStair) {
          this.callbacks.onBeforeMutate?.();
          floor.stairs = floor.stairs.filter((s) => s.id !== hitStair.id);
          this.callbacks.onMutate?.();
          this.clearSelection();
          return;
        }
        const hitWall = this.findWallAt(world.x, world.y);
        if (hitWall) {
          this.callbacks.onBeforeMutate?.();
          removeWall(floor, hitWall.wall.id);
          this.callbacks.onMutate?.();
          this.clearSelection();
          return;
        }
        const hitRoom = this.findRoomAt(world.x, world.y);
        if (hitRoom) {
          this.callbacks.onBeforeMutate?.();
          floor.rooms = floor.rooms.filter((r) => r.id !== hitRoom.id);
          this.callbacks.onMutate?.();
          this.clearSelection();
          return;
        }
        return;
      }

      // Mode 'select'
      // 1. Cek handle tarik ukuran ruangan yang sedang terpilih (prioritas tertinggi agar mudah ditarik!)
      const hitHandle = this.findRoomHandleAt(world.x, world.y);
      if (hitHandle) {
        const { handle, room } = hitHandle;
        const b = getRoomBounds(room);
        const eps = 0.08;
        const leftNodes = [];
        const rightNodes = [];
        const topNodes = [];
        const bottomNodes = [];
        if (this.moveRoomWithWalls && !room.isTerrace) {
          for (const n of floor.nodes) {
            if (n.x >= b.minX - eps && n.x <= b.maxX + eps && n.y >= b.minY - eps && n.y <= b.maxY + eps) {
              if (Math.abs(n.x - b.minX) < eps) leftNodes.push({ id: n.id, x: n.x, y: n.y });
              if (Math.abs(n.x - b.maxX) < eps) rightNodes.push({ id: n.id, x: n.x, y: n.y });
              if (Math.abs(n.y - b.minY) < eps) topNodes.push({ id: n.id, x: n.x, y: n.y });
              if (Math.abs(n.y - b.maxY) < eps) bottomNodes.push({ id: n.id, x: n.x, y: n.y });
            }
          }
        }
        this.dragState = {
          kind: 'room-resize',
          id: room.id,
          handle: handle.id,
          origBounds: { ...b },
          origPoints: room.points.map((p) => ({ x: p.x, y: p.y })),
          leftNodes,
          rightNodes,
          topNodes,
          bottomNodes,
          pushedUndo: false,
        };
        this.canvas.style.cursor = handle.cursor;
        return;
      }

      const hitNode = this.findNodeAt(world.x, world.y);
      if (hitNode) {
        this.dragState = { kind: 'node', id: hitNode.id, pushedUndo: false };
        return;
      }
      const hitOp = this.findOpeningAt(world.x, world.y);
      if (hitOp) {
        this.selected = { kind: 'opening', id: hitOp.id };
        this.callbacks.onSelect?.(this.selected);
        this.dragState = { kind: 'opening', id: hitOp.id, pushedUndo: false };
        this.markDirty();
        return;
      }
      const hitFurn = this.findFurnitureAt(world.x, world.y);
      if (hitFurn) {
        this.selected = { kind: 'furniture', id: hitFurn.id };
        this.callbacks.onSelect?.(this.selected);
        if (!hitFurn.locked) {
          this.dragState = {
            kind: 'furniture',
            id: hitFurn.id,
            offX: hitFurn.x - world.x,
            offY: hitFurn.y - world.y,
            pushedUndo: false,
          };
        }
        this.markDirty();
        return;
      }
      const hitStair = this.findStairAt(world.x, world.y);
      if (hitStair) {
        this.selected = { kind: 'stair', id: hitStair.id };
        this.callbacks.onSelect?.(this.selected);
        this.dragState = {
          kind: 'stair',
          id: hitStair.id,
          offX: hitStair.x - world.x,
          offY: hitStair.y - world.y,
          pushedUndo: false,
        };
        this.markDirty();
        return;
      }
      const hitWall = this.findWallAt(world.x, world.y);
      if (hitWall) {
        this.selected = { kind: 'wall', id: hitWall.wall.id };
        this.callbacks.onSelect?.(this.selected);
        this.markDirty();
        return;
      }
      const hitRoom = this.findRoomAt(world.x, world.y);
      if (hitRoom) {
        this.selected = { kind: 'room', id: hitRoom.id };
        this.callbacks.onSelect?.(this.selected);
        if (this.allowMoveRoom && !hitRoom.locked) {
          this.dragState = {
            kind: 'room-move',
            id: hitRoom.id,
            startWorldX: world.x,
            startWorldY: world.y,
            startScreenX: pt.x,
            startScreenY: pt.y,
            origPoints: hitRoom.points.map((p) => ({ x: p.x, y: p.y })),
            origFurn: floor.furniture
              .filter((f) => pointInPolygon(f.x, f.y, hitRoom.points))
              .map((f) => ({ id: f.id, x: f.x, y: f.y })),
            origNodes: null,
            detached: false,
            pushedUndo: false,
          };
        }
        this.markDirty();
        return;
      }

      // Klik area kosong -> pan dengan drag
      this.clearSelection();
      this.panPrev = pt;
    };

    this.onPointerMove = (e) => {
      if (!this.project) return;
      const pt = this.getLocalXY(e);
      if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, pt);

      if (this.pointers.size === 2) {
        const pts = [...this.pointers.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const center = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        if (this.pinchPrevDist && dist > 10) {
          this.zoomBy(dist / this.pinchPrevDist, center.x, center.y);
        }
        if (this.pinchPrevCenter) {
          this.camX -= (center.x - this.pinchPrevCenter.x) / this.scale;
          this.camY -= (center.y - this.pinchPrevCenter.y) / this.scale;
        }
        this.pinchPrevDist = dist;
        this.pinchPrevCenter = center;
        this.markDirty();
        return;
      }

      if (this.panPrev) {
        this.camX -= (pt.x - this.panPrev.x) / this.scale;
        this.camY -= (pt.y - this.panPrev.y) / this.scale;
        this.panPrev = pt;
        this.markDirty();
        return;
      }

      const world = this.screenToWorld(pt.x, pt.y);
      const floor = getFloor(this.project);

      if (this.dragState) {
        if (this.dragState.kind === 'room-move') {
          const movedPx = Math.hypot(pt.x - this.dragState.startScreenX, pt.y - this.dragState.startScreenY);
          if (!this.dragState.detached && movedPx < 5) return;
        }
        if (!this.dragState.pushedUndo) {
          this.callbacks.onBeforeMutate?.();
          this.dragState.pushedUndo = true;
        }
        if (this.dragState.kind === 'node') {
          const node = floor.nodes.find((n) => n.id === this.dragState.id);
          if (node) {
            const x = roundCoord(Math.round(world.x / this.snapGrid) * this.snapGrid);
            const y = roundCoord(Math.round(world.y / this.snapGrid) * this.snapGrid);
            node.x = x;
            node.y = y;
            this.callbacks.onMutate?.(true);
          }
        } else if (this.dragState.kind === 'opening') {
          const op = floor.openings.find((o) => o.id === this.dragState.id);
          if (op) {
            const wall = getWallById(floor, op.wallId);
            const ep = wall ? getWallEndpoints(floor, wall) : null;
            if (wall && ep) {
              const len = Math.hypot(ep.b.x - ep.a.x, ep.b.y - ep.a.y);
              const res = distToSegment(world.x, world.y, ep.a.x, ep.a.y, ep.b.x, ep.b.y);
              const margin = (op.width / 2 + 0.08) / Math.max(len, 0.01);
              op.t = roundCoord(clamp(res.t, Math.min(0.5, margin), Math.max(0.5, 1 - margin)));
              this.callbacks.onMutate?.(true);
            }
          }
        } else if (this.dragState.kind === 'furniture') {
          const item = floor.furniture.find((f) => f.id === this.dragState.id);
          if (item) {
            const step = 0.1;
            item.x = roundCoord(Math.round((world.x + this.dragState.offX) / step) * step);
            item.y = roundCoord(Math.round((world.y + this.dragState.offY) / step) * step);
            this.callbacks.onMutate?.(true);
          }
        } else if (this.dragState.kind === 'stair') {
          const st = floor.stairs.find((s) => s.id === this.dragState.id);
          if (st) {
            const step = 0.1;
            st.x = roundCoord(Math.round((world.x + this.dragState.offX) / step) * step);
            st.y = roundCoord(Math.round((world.y + this.dragState.offY) / step) * step);
            this.callbacks.onMutate?.(true);
          }
        } else if (this.dragState.kind === 'room-move') {
          const room = floor.rooms.find((r) => r.id === this.dragState.id);
          if (!room) return;
          const movedPx = Math.hypot(pt.x - this.dragState.startScreenX, pt.y - this.dragState.startScreenY);
          if (!this.dragState.detached && movedPx < 5) return;

          if (!this.dragState.detached) {
            this.dragState.detached = true;
            if (this.moveRoomWithWalls && !room.isTerrace) {
              const nodeIds = detachRoomSharedNodes(floor, room);
              this.dragState.origNodes = floor.nodes
                .filter((n) => nodeIds.has(n.id))
                .map((n) => ({ id: n.id, x: n.x, y: n.y }));
            } else {
              this.dragState.origNodes = [];
            }
          }

          const rawDx = world.x - this.dragState.startWorldX;
          const rawDy = world.y - this.dragState.startWorldY;
          const dx = roundCoord(Math.round(rawDx / this.snapGrid) * this.snapGrid);
          const dy = roundCoord(Math.round(rawDy / this.snapGrid) * this.snapGrid);

          room.points.forEach((p, i) => {
            p.x = roundCoord(this.dragState.origPoints[i].x + dx);
            p.y = roundCoord(this.dragState.origPoints[i].y + dy);
          });
          for (const on of this.dragState.origNodes) {
            const node = floor.nodes.find((n) => n.id === on.id);
            if (node) {
              node.x = roundCoord(on.x + dx);
              node.y = roundCoord(on.y + dy);
            }
          }
          for (const ofn of this.dragState.origFurn) {
            const item = floor.furniture.find((f) => f.id === ofn.id);
            if (item) {
              item.x = roundCoord(ofn.x + dx);
              item.y = roundCoord(ofn.y + dy);
            }
          }
          this.canvas.style.cursor = 'grabbing';
          this.callbacks.onMutate?.(true);
        } else if (this.dragState.kind === 'room-resize') {
          const room = floor.rooms.find((r) => r.id === this.dragState.id);
          if (!room) return;
          const ob = this.dragState.origBounds;
          const hId = this.dragState.handle;
          const minSize = 0.6;
          const sx = roundCoord(Math.round(world.x / this.snapGrid) * this.snapGrid);
          const sy = roundCoord(Math.round(world.y / this.snapGrid) * this.snapGrid);

          let minX = ob.minX;
          let maxX = ob.maxX;
          let minY = ob.minY;
          let maxY = ob.maxY;
          if (hId.includes('w')) minX = Math.min(ob.maxX - minSize, sx);
          if (hId.includes('e')) maxX = Math.max(ob.minX + minSize, sx);
          if (hId.includes('n')) minY = Math.min(ob.maxY - minSize, sy);
          if (hId.includes('s')) maxY = Math.max(ob.minY + minSize, sy);

          const scaleX = (maxX - minX) / Math.max(0.1, ob.width);
          const scaleY = (maxY - minY) / Math.max(0.1, ob.depth);
          room.points.forEach((p, i) => {
            const op = this.dragState.origPoints[i];
            p.x = roundCoord(minX + (op.x - ob.minX) * scaleX);
            p.y = roundCoord(minY + (op.y - ob.minY) * scaleY);
          });

          if (this.moveRoomWithWalls && !room.isTerrace) {
            if (hId.includes('w')) {
              for (const on of this.dragState.leftNodes) {
                const node = floor.nodes.find((n) => n.id === on.id);
                if (node) node.x = minX;
              }
            }
            if (hId.includes('e')) {
              for (const on of this.dragState.rightNodes) {
                const node = floor.nodes.find((n) => n.id === on.id);
                if (node) node.x = maxX;
              }
            }
            if (hId.includes('n')) {
              for (const on of this.dragState.topNodes) {
                const node = floor.nodes.find((n) => n.id === on.id);
                if (node) node.y = minY;
              }
            }
            if (hId.includes('s')) {
              for (const on of this.dragState.bottomNodes) {
                const node = floor.nodes.find((n) => n.id === on.id);
                if (node) node.y = maxY;
              }
            }
          }
          this.callbacks.onMutate?.(true);
        }
        this.markDirty();
        return;
      }

      if (this.tool === 'wall' || this.tool === 'room' || this.tool === 'slab') {
        const snapped = this.snapPoint(world.x, world.y, this.wallChainStart);
        this.hoverWorld = { x: snapped.x, y: snapped.y };
        this.hoverSnapNode = snapped.node;
        this.hoverWall = null;
      } else if (['door', 'double-door', 'sliding-door', 'window'].includes(this.tool)) {
        this.hoverWall = this.findWallAt(world.x, world.y, Math.max(0.45, 22 / this.scale));
        this.hoverWorld = world;
      } else if (this.tool === 'furniture' || this.tool === 'stair') {
        const snapped = this.snapPoint(world.x, world.y);
        this.hoverWorld = { x: snapped.x, y: snapped.y };
        this.hoverWall = null;
      } else {
        this.hoverWorld = world;
        this.hoverWall = null;
        this.hoverSnapNode = null;
        if (this.tool === 'select' && !this.spaceDown) {
          const h = this.findRoomHandleAt(world.x, world.y);
          if (h) {
            this.canvas.style.cursor = h.handle.cursor;
          } else {
            const hr = this.findRoomAt(world.x, world.y);
            this.canvas.style.cursor = hr && this.allowMoveRoom && !hr.locked ? 'move' : 'default';
          }
        }
      }
      this.markDirty();
    };

    this.onPointerUp = (e) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) {
        this.pinchPrevDist = null;
        this.pinchPrevCenter = null;
      }
      if (this.roomDragStart && this.hoverWorld && (this.tool === 'room' || this.tool === 'slab')) {
        const w = Math.abs(this.hoverWorld.x - this.roomDragStart.x);
        const h = Math.abs(this.hoverWorld.y - this.roomDragStart.y);
        if (w >= 0.6 && h >= 0.6) {
          this.callbacks.onBeforeMutate?.();
          const room =
            this.tool === 'slab'
              ? addFloorSlab(
                  getFloor(this.project),
                  this.roomDragStart.x,
                  this.roomDragStart.y,
                  this.hoverWorld.x,
                  this.hoverWorld.y,
                  { isFloor2: this.project.activeFloor === 2 }
                )
              : addRoomBox(
                  getFloor(this.project),
                  this.roomDragStart.x,
                  this.roomDragStart.y,
                  this.hoverWorld.x,
                  this.hoverWorld.y
                );
          if (room) {
            this.selected = { kind: 'room', id: room.id };
            this.callbacks.onSelect?.(this.selected);
            this.callbacks.onMutate?.();
            if (this.tool === 'slab') {
              this.callbacks.onToast?.('Lantai/Teras ditambahkan (tanpa dinding)');
            }
          }
        }
        this.roomDragStart = null;
      }
      if (this.dragState?.pushedUndo) {
        pruneOrphanNodes(getFloor(this.project));
        this.callbacks.onMutate?.(false);
        if (this.dragState.kind === 'room-resize' && this.selected?.kind === 'room') {
          this.callbacks.onSelect?.(this.selected);
        }
      }
      this.dragState = null;
      this.panPrev = null;
      this.updateCursor();
      this.markDirty();
    };

    this.onDoubleClick = () => {
      if (this.tool === 'wall' && this.wallChainStart) {
        this.wallChainStart = null;
        this.markDirty();
      }
    };

    this.onWheel = (e) => {
      e.preventDefault();
      const pt = this.getLocalXY(e);
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      this.zoomBy(factor, pt.x, pt.y);
    };

    this.onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
      if (e.code === 'Space') {
        this.spaceDown = true;
        this.updateCursor();
      } else if (e.key === 'Escape') {
        this.wallChainStart = null;
        this.roomDragStart = null;
        this.clearSelection();
        this.markDirty();
      } else if (e.key === 'Enter' && this.tool === 'wall') {
        this.wallChainStart = null;
        this.markDirty();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && this.selected) {
        this.deleteSelected();
      } else if ((e.key === 'r' || e.key === 'R') && this.selected) {
        this.rotateSelected(Math.PI / 4);
      }
    };

    this.onKeyUp = (e) => {
      if (e.code === 'Space') {
        this.spaceDown = false;
        this.updateCursor();
      }
    };

    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    this.canvas.addEventListener('dblclick', this.onDoubleClick);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  deleteSelected() {
    if (!this.selected || !this.project) return;
    const floor = getFloor(this.project);
    this.callbacks.onBeforeMutate?.();
    if (this.selected.kind === 'wall') removeWall(floor, this.selected.id);
    else if (this.selected.kind === 'opening')
      floor.openings = floor.openings.filter((o) => o.id !== this.selected.id);
    else if (this.selected.kind === 'room') floor.rooms = floor.rooms.filter((r) => r.id !== this.selected.id);
    else if (this.selected.kind === 'furniture')
      floor.furniture = floor.furniture.filter((f) => f.id !== this.selected.id);
    else if (this.selected.kind === 'stair') floor.stairs = floor.stairs.filter((s) => s.id !== this.selected.id);
    this.clearSelection();
    this.callbacks.onMutate?.();
  }

  rotateSelected(deltaRad = Math.PI / 2) {
    if (!this.selected || !this.project) return;
    const floor = getFloor(this.project);
    if (this.selected.kind === 'furniture') {
      const f = floor.furniture.find((i) => i.id === this.selected.id);
      if (f) {
        this.callbacks.onBeforeMutate?.();
        f.rotation = (f.rotation || 0) + deltaRad;
        this.callbacks.onMutate?.();
        this.markDirty();
      }
    } else if (this.selected.kind === 'stair') {
      const s = floor.stairs.find((i) => i.id === this.selected.id);
      if (s) {
        this.callbacks.onBeforeMutate?.();
        s.rotation = (s.rotation || 0) + deltaRad;
        this.callbacks.onMutate?.();
        this.markDirty();
      }
    }
  }

  loop() {
    this.rafId = requestAnimationFrame(() => this.loop());
    if (this.dirty) {
      this.dirty = false;
      this.render();
    }
  }

  render() {
    const ctx = this.ctx;
    const w = this.canvas.clientWidth || 800;
    const h = this.canvas.clientHeight || 600;

    // Background grid studio bersih seperti referensi FloorCraft
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);

    this.drawGrid(ctx, w, h);

    if (!this.project) return;

    const activeFloor = getFloor(this.project);

    // Bayangan denah Lantai 1 (underlay) saat mengedit Lantai 2
    if (this.project.activeFloor === 2) {
      this.drawUnderlayFloor1(ctx, getFloor(this.project, 1));
    }

    // 1. Ruangan / Lantai
    for (const room of activeFloor.rooms) {
      this.drawRoom(ctx, room, this.selected?.kind === 'room' && this.selected.id === room.id);
    }

    // 2. Tangga (hanya ditampilkan saat mode 2 lantai aktif)
    if (this.project.maxFloors === 2) {
      const stairsToDraw =
        this.project.activeFloor === 1 ? activeFloor.stairs : getFloor(this.project, 1).stairs;
      for (const st of stairsToDraw) {
        this.drawStair(
          ctx,
          st,
          this.selected?.kind === 'stair' && this.selected.id === st.id,
          this.project.activeFloor === 2
        );
      }
    }

    // 3. Furnitur
    for (const item of activeFloor.furniture) {
      this.drawFurniture(
        ctx,
        item,
        this.selected?.kind === 'furniture' && this.selected.id === item.id
      );
    }

    // 4. Dinding & Dimensi
    for (const wall of activeFloor.walls) {
      this.drawWall(ctx, activeFloor, wall, this.selected?.kind === 'wall' && this.selected.id === wall.id);
    }

    // 5. Bukaan (Pintu & Jendela)
    for (const op of activeFloor.openings) {
      this.drawOpening(
        ctx,
        activeFloor,
        op,
        this.selected?.kind === 'opening' && this.selected.id === op.id
      );
    }

    // 6. Titik sudut (Node) dinding
    if (this.tool === 'select' || this.tool === 'wall' || this.tool === 'room') {
      for (const n of activeFloor.nodes) {
        const sp = this.worldToScreen(n.x, n.y);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, this.hoverSnapNode?.id === n.id ? 6 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = this.hoverSnapNode?.id === n.id ? '#10b981' : '#334155';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // 6b. Handle tarik ukuran (8 titik) untuk ruangan yang sedang dipilih
    if (this.tool === 'select' && this.selected?.kind === 'room') {
      const selRoom = activeFloor.rooms.find((r) => r.id === this.selected.id);
      if (selRoom) this.drawRoomHandles(ctx, selRoom);
    }

    // 7. Pratinjau alat gambar aktif
    this.drawToolPreview(ctx);

    // 8. Skala bar sederhana di kiri bawah
    this.drawScaleBar(ctx, w, h);
  }

  drawGrid(ctx, w, h) {
    const tl = this.screenToWorld(0, 0);
    const br = this.screenToWorld(w, h);
    const minX = Math.floor(tl.x);
    const maxX = Math.ceil(br.x);
    const minY = Math.floor(tl.y);
    const maxY = Math.ceil(br.y);

    // Minor grid 0.5m
    if (this.scale >= 28) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = minX; x <= maxX; x += 0.5) {
        const sx = this.worldToScreen(x, 0).x;
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, h);
      }
      for (let y = minY; y <= maxY; y += 0.5) {
        const sy = this.worldToScreen(0, y).y;
        ctx.moveTo(0, sy);
        ctx.lineTo(w, sy);
      }
      ctx.stroke();
    }

    // Major grid 1m
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = minX; x <= maxX; x += 1) {
      const sx = this.worldToScreen(x, 0).x;
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, h);
    }
    for (let y = minY; y <= maxY; y += 1) {
      const sy = this.worldToScreen(0, y).y;
      ctx.moveTo(0, sy);
      ctx.lineTo(w, sy);
    }
    ctx.stroke();

    // Sumbu asal (0,0)
    const o = this.worldToScreen(0, 0);
    ctx.strokeStyle = 'rgba(14, 165, 233, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(o.x - 16, o.y);
    ctx.lineTo(o.x + 16, o.y);
    ctx.moveTo(o.x, o.y - 16);
    ctx.lineTo(o.x, o.y + 16);
    ctx.stroke();
  }

  drawUnderlayFloor1(ctx, f1) {
    ctx.save();
    ctx.strokeStyle = 'rgba(14, 165, 233, 0.35)';
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 2;
    for (const wall of f1.walls) {
      const ep = getWallEndpoints(f1, wall);
      if (!ep) continue;
      const a = this.worldToScreen(ep.a.x, ep.a.y);
      const b = this.worldToScreen(ep.b.x, ep.b.y);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawRoom(ctx, room, isSelected) {
    if (!room.points || room.points.length < 3) return;
    ctx.save();
    ctx.beginPath();
    room.points.forEach((p, idx) => {
      const sp = this.worldToScreen(p.x, p.y);
      if (idx === 0) ctx.moveTo(sp.x, sp.y);
      else ctx.lineTo(sp.x, sp.y);
    });
    ctx.closePath();
    ctx.fillStyle = room.floorColor || '#e7e0d4';
    ctx.globalAlpha = 0.85;
    ctx.fill();
    ctx.globalAlpha = 1;

    if (isSelected) {
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 3;
      ctx.stroke();
    } else if (room.isTerrace || room.noCeiling) {
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Label nama & luas m²
    const c = computePolygonCentroid(room.points);
    const sc = this.worldToScreen(c.x, c.y);
    const area = computePolygonArea(room.points);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontSize = clamp(Math.round(this.scale * 0.27), 10, 14);
    ctx.font = `600 ${fontSize}px system-ui, sans-serif`;
    ctx.fillStyle = '#1e293b';
    ctx.fillText(room.name, sc.x, sc.y - fontSize * 0.52);
    ctx.font = `500 ${Math.max(9, fontSize - 2)}px system-ui, sans-serif`;
    ctx.fillStyle = '#475569';
    ctx.fillText(`${area.toFixed(1)} m²`, sc.x, sc.y + fontSize * 0.62);
    if (room.locked) {
      ctx.font = '600 10px system-ui, sans-serif';
      ctx.fillStyle = '#b45309';
      ctx.fillText('🔒 Terkunci', sc.x, sc.y + fontSize * 1.65);
    }
    ctx.restore();
  }

  drawRoomHandles(ctx, room) {
    const b = getRoomBounds(room);
    if (!b) return;
    const tl = this.worldToScreen(b.minX, b.minY);
    const br = this.worldToScreen(b.maxX, b.maxY);

    ctx.save();
    ctx.strokeStyle = room.locked ? '#f59e0b' : '#4f46e5';
    ctx.lineWidth = 2;
    ctx.setLineDash(room.locked ? [5, 4] : []);
    ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
    ctx.setLineDash([]);

    // Label ukuran L × P di tepi atas ruangan terpilih
    const dimLabel = `${b.width.toFixed(2)} × ${b.depth.toFixed(2)} m`;
    ctx.font = '700 11px system-ui, sans-serif';
    const tw = ctx.measureText(dimLabel).width;
    const lx = (tl.x + br.x) / 2;
    const ly = tl.y - 16;
    ctx.fillStyle = room.locked ? '#b45309' : '#4f46e5';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(lx - tw / 2 - 7, ly - 9, tw + 14, 18, 9) : ctx.rect(lx - tw / 2 - 7, ly - 9, tw + 14, 18);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(dimLabel, lx, ly);

    // Gambar 8 titik tarik (hanya jika tidak terkunci & allowResizeRoom aktif)
    if (this.allowResizeRoom && !room.locked) {
      const handles = this.getRoomHandles(room);
      const sz = 10;
      for (const h of handles) {
        const sp = this.worldToScreen(h.x, h.y);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#4f46e5';
        ctx.lineWidth = 2.2;
        ctx.fillRect(sp.x - sz / 2, sp.y - sz / 2, sz, sz);
        ctx.strokeRect(sp.x - sz / 2, sp.y - sz / 2, sz, sz);
      }
    }
    ctx.restore();
  }

  drawWall(ctx, floor, wall, isSelected) {
    const ep = getWallEndpoints(floor, wall);
    if (!ep) return;
    const a = this.worldToScreen(ep.a.x, ep.a.y);
    const b = this.worldToScreen(ep.b.x, ep.b.y);
    const thickPx = Math.max(4, wall.thickness * this.scale);

    ctx.save();
    ctx.lineCap = 'square';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = isSelected ? '#0284c7' : wall.height < 1.5 ? '#64748b' : '#0f172a';
    ctx.lineWidth = thickPx + (isSelected ? 3 : 0);
    ctx.stroke();

    // Isi dinding bagian dalam agar terlihat tebal seperti CAD
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = isSelected ? '#bae6fd' : wall.height < 1.5 ? '#94a3b8' : '#334155';
    ctx.lineWidth = Math.max(2, thickPx - 2);
    ctx.stroke();
    ctx.restore();

    // Dimensi panjang dinding
    const len = Math.hypot(ep.b.x - ep.a.x, ep.b.y - ep.a.y);
    if (this.showDimensions && len >= 0.7 && this.scale >= 24) {
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      let angle = Math.atan2(b.y - a.y, b.x - a.x);
      if (angle > Math.PI / 2 || angle < -Math.PI / 2) angle += Math.PI;
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(angle);
      ctx.font = '600 10px system-ui, sans-serif';
      const label = `${len.toFixed(2)}m`;
      const tw = ctx.measureText(label).width;
      const offsetY = -(thickPx / 2 + 8);
      ctx.fillStyle = 'rgba(255,255,255,0.86)';
      ctx.fillRect(-tw / 2 - 3, offsetY - 6, tw + 6, 12);
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, offsetY);
      ctx.restore();
    }
  }

  drawOpening(ctx, floor, op, isSelected) {
    const wall = getWallById(floor, op.wallId);
    if (!wall) return;
    const ep = getWallEndpoints(floor, wall);
    if (!ep) return;
    const cx = ep.a.x + (ep.b.x - ep.a.x) * op.t;
    const cy = ep.a.y + (ep.b.y - ep.a.y) * op.t;
    const sc = this.worldToScreen(cx, cy);
    const angle = Math.atan2(ep.b.y - ep.a.y, ep.b.x - ep.a.x);
    const wPx = op.width * this.scale;
    const tPx = Math.max(5, wall.thickness * this.scale + 2);

    ctx.save();
    ctx.translate(sc.x, sc.y);
    ctx.rotate(angle);

    // Kosongkan potongan dinding
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-wPx / 2, -tPx / 2, wPx, tPx);

    if (op.type === 'window') {
      ctx.strokeStyle = isSelected ? '#0284c7' : '#0ea5e9';
      ctx.lineWidth = 2;
      ctx.strokeRect(-wPx / 2, -tPx / 2 + 1, wPx, tPx - 2);
      ctx.beginPath();
      ctx.moveTo(-wPx / 2, 0);
      ctx.lineTo(wPx / 2, 0);
      ctx.stroke();
    } else if (op.type === 'sliding-door') {
      ctx.strokeStyle = isSelected ? '#0284c7' : '#d97706';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-wPx / 2, -2);
      ctx.lineTo(wPx * 0.08, -2);
      ctx.moveTo(-wPx * 0.08, 2);
      ctx.lineTo(wPx / 2, 2);
      ctx.stroke();
    } else if (op.type === 'double-door') {
      const half = wPx / 2;
      const swing = op.swing || 1;
      ctx.strokeStyle = isSelected ? '#0284c7' : '#b45309';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-half, 0);
      ctx.lineTo(-half, swing * half);
      ctx.moveTo(half, 0);
      ctx.lineTo(half, swing * half);
      ctx.stroke();
      ctx.strokeStyle = isSelected ? 'rgba(2,132,199,0.6)' : 'rgba(180,83,9,0.5)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(-half, 0, half, swing > 0 ? 0 : -Math.PI / 2, swing > 0 ? Math.PI / 2 : 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(half, 0, half, swing > 0 ? Math.PI / 2 : Math.PI, swing > 0 ? Math.PI : Math.PI * 1.5);
      ctx.stroke();
    } else if (op.openMode === 'up') {
      const swing = op.swing || 1;
      ctx.strokeStyle = isSelected ? '#0284c7' : '#b45309';
      ctx.lineWidth = 2;
      ctx.strokeRect(-wPx / 2, swing > 0 ? 0 : -wPx * 0.45, wPx, wPx * 0.45);
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.fillStyle = '#b45309';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('▲', 0, swing * wPx * 0.22);
    } else {
      const swing = op.swing || 1;
      const flip = op.flip || 1;
      const hingeX = flip === 1 ? -wPx / 2 : wPx / 2;
      ctx.strokeStyle = isSelected ? '#0284c7' : '#b45309';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(hingeX, 0);
      ctx.lineTo(hingeX, swing * wPx);
      ctx.stroke();
      ctx.strokeStyle = isSelected ? 'rgba(2,132,199,0.6)' : 'rgba(180,83,9,0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      if (flip === 1) {
        ctx.arc(hingeX, 0, wPx, swing > 0 ? 0 : -Math.PI / 2, swing > 0 ? Math.PI / 2 : 0);
      } else {
        ctx.arc(hingeX, 0, wPx, swing > 0 ? Math.PI / 2 : Math.PI, swing > 0 ? Math.PI : Math.PI * 1.5);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  drawStair(ctx, st, isSelected, asHole) {
    const sc = this.worldToScreen(st.x, st.y);
    const lPx = st.length * this.scale;
    const wPx = st.width * this.scale;
    ctx.save();
    ctx.translate(sc.x, sc.y);
    ctx.rotate(st.rotation);

    ctx.fillStyle = asHole ? 'rgba(226, 232, 240, 0.92)' : '#e2d5c3';
    ctx.fillRect(-lPx / 2, -wPx / 2, lPx, wPx);
    ctx.strokeStyle = isSelected ? '#0284c7' : asHole ? '#0ea5e9' : '#78350f';
    ctx.lineWidth = isSelected ? 3 : 2;
    if (asHole) ctx.setLineDash([6, 4]);
    ctx.strokeRect(-lPx / 2, -wPx / 2, lPx, wPx);
    ctx.setLineDash([]);

    if (asHole) {
      // Simbol lubang tangga di Lantai 2
      ctx.strokeStyle = 'rgba(14,165,233,0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-lPx / 2, -wPx / 2);
      ctx.lineTo(lPx / 2, wPx / 2);
      ctx.moveTo(lPx / 2, -wPx / 2);
      ctx.lineTo(-lPx / 2, wPx / 2);
      ctx.stroke();
    } else {
      const steps = st.steps || 14;
      ctx.strokeStyle = 'rgba(120, 53, 15, 0.65)';
      ctx.lineWidth = 1;
      for (let i = 1; i < steps; i++) {
        const lx = -lPx / 2 + (lPx * i) / steps;
        ctx.beginPath();
        ctx.moveTo(lx, -wPx / 2);
        ctx.lineTo(lx, wPx / 2);
        ctx.stroke();
      }
      // Panah arah naik
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-lPx * 0.34, 0);
      ctx.lineTo(lPx * 0.34, 0);
      ctx.lineTo(lPx * 0.2, -8);
      ctx.moveTo(lPx * 0.34, 0);
      ctx.lineTo(lPx * 0.2, 8);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawFurniture(ctx, item, isSelected) {
    const sc = this.worldToScreen(item.x, item.y);
    const wPx = item.width * this.scale;
    const dPx = item.depth * this.scale;
    ctx.save();
    ctx.translate(sc.x, sc.y);
    ctx.rotate(item.rotation || 0);

    if (item.kind === 'plant' || item.kind === 'water-tank' || item.kind === 'floor-lamp') {
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(8, wPx * 0.48), 0, Math.PI * 2);
      ctx.fillStyle =
        item.kind === 'plant' ? '#22c55e' : item.kind === 'water-tank' ? item.color || '#0284c7' : '#fde68a';
      ctx.globalAlpha = 0.88;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = isSelected ? '#0284c7' : item.kind === 'plant' ? '#166534' : '#0f172a';
      ctx.lineWidth = isSelected ? 2.5 : 1.5;
      ctx.stroke();
    } else if (item.kind === 'coffee-table') {
      ctx.beginPath();
      ctx.ellipse(0, 0, wPx / 2, dPx / 2, 0, 0, Math.PI * 2);
      ctx.fillStyle = item.color || '#8b5a2b';
      ctx.globalAlpha = 0.85;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = isSelected ? '#0284c7' : 'rgba(15,23,42,0.6)';
      ctx.lineWidth = isSelected ? 2.5 : 1.3;
      ctx.stroke();
    } else {
      ctx.fillStyle = item.color || '#64748b';
      ctx.globalAlpha = item.kind === 'rug' ? 0.48 : 0.82;
      ctx.fillRect(-wPx / 2, -dPx / 2, wPx, dPx);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = isSelected ? '#0284c7' : 'rgba(15,23,42,0.55)';
      ctx.lineWidth = isSelected ? 2.5 : 1.2;
      ctx.strokeRect(-wPx / 2, -dPx / 2, wPx, dPx);

      // Detail simbol arsitektural 2D agar mudah dikenali
      if (item.kind === 'bed') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-wPx * 0.42, -dPx * 0.44, wPx * 0.36, dPx * 0.22);
        ctx.fillRect(wPx * 0.06, -dPx * 0.44, wPx * 0.36, dPx * 0.22);
      } else if (item.kind === 'single-bed') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-wPx * 0.34, -dPx * 0.44, wPx * 0.68, dPx * 0.2);
      } else if (item.kind === 'sofa' || item.kind === 'armchair') {
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(-wPx * 0.46, -dPx * 0.42, wPx * 0.92, dPx * 0.26);
      } else if (item.kind === 'car') {
        ctx.fillStyle = 'rgba(186,230,253,0.75)';
        ctx.fillRect(-wPx * 0.4, -dPx * 0.16, wPx * 0.8, dPx * 0.36);
      } else if (item.kind === 'stove') {
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.4;
        for (const sx of [-0.22, 0.22]) {
          for (const sy of [-0.2, 0.2]) {
            ctx.beginPath();
            ctx.arc(wPx * sx, dPx * sy, Math.min(wPx, dPx) * 0.13, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      } else if (item.kind === 'shower') {
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-wPx / 2, -dPx / 2);
        ctx.lineTo(wPx / 2, dPx / 2);
        ctx.moveTo(wPx / 2, -dPx / 2);
        ctx.lineTo(-wPx / 2, dPx / 2);
        ctx.stroke();
      } else if (item.kind === 'bathtub') {
        ctx.fillStyle = '#bae6fd';
        ctx.beginPath();
        ctx.ellipse(0, 0, wPx * 0.36, dPx * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (item.kind === 'washing-machine') {
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, Math.min(wPx, dPx) * 0.28, 0, Math.PI * 2);
        ctx.stroke();
      } else if (item.kind === 'toilet') {
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.ellipse(0, dPx * 0.1, wPx * 0.38, dPx * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (item.kind === 'fence' || item.kind === 'gate') {
        const ticks = Math.max(4, Math.floor(wPx / 10));
        ctx.strokeStyle = item.kind === 'gate' ? '#f59e0b' : '#f8fafc';
        ctx.lineWidth = 1.4;
        for (let i = 1; i < ticks; i++) {
          const tx = -wPx / 2 + (wPx * i) / ticks;
          ctx.beginPath();
          ctx.moveTo(tx, -dPx / 2);
          ctx.lineTo(tx, dPx / 2);
          ctx.stroke();
        }
      } else if (item.kind === 'fence-wall') {
        ctx.fillStyle = '#475569';
        ctx.fillRect(-wPx / 2, -dPx / 2 - 2, 8, dPx + 4);
        ctx.fillRect(wPx / 2 - 8, -dPx / 2 - 2, 8, dPx + 4);
      } else if (item.kind === 'canopy' || item.kind === 'tiered-canopy') {
        ctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
        ctx.fillRect(-wPx / 2, -dPx / 2, wPx, dPx);
        ctx.strokeStyle = '#0284c7';
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 1.6;
        ctx.strokeRect(-wPx / 2, -dPx / 2, wPx, dPx);
        ctx.setLineDash([]);
        if (item.kind === 'tiered-canopy') {
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.4;
          ctx.strokeRect(-wPx * 0.38, -dPx * 0.35, wPx * 0.76, dPx * 0.7);
        }
      } else if (item.kind === 'wood-loft') {
        // Loft kayu dalam ruangan: papan kayu hangat + balok depan gelap + rel & tangga geser kiri
        ctx.fillStyle = item.color || '#a87442';
        ctx.fillRect(-wPx / 2, -dPx / 2, wPx, dPx);
        // Garis serat/papan kayu horizontal
        ctx.strokeStyle = 'rgba(62, 40, 23, 0.25)';
        ctx.lineWidth = 1;
        const planks = Math.max(4, Math.round(item.depth / 0.28));
        for (let i = 1; i < planks; i++) {
          const py = -dPx / 2 + (dPx * i) / planks;
          ctx.beginPath();
          ctx.moveTo(-wPx / 2 + 1, py);
          ctx.lineTo(wPx / 2 - 1, py);
          ctx.stroke();
        }
        // Balok tepi depan cokelat tua + bingkai
        ctx.fillStyle = '#3e2817';
        const beamPx = Math.max(4, Math.min(8, 0.1 * this.scale));
        ctx.fillRect(-wPx / 2, dPx / 2 - beamPx, wPx, beamPx);
        ctx.strokeStyle = '#3e2817';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(-wPx / 2, -dPx / 2, wPx, dPx);
        // Garis rel besi hitam di depan balok
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-wPx / 2 + 4, dPx / 2 + 3);
        ctx.lineTo(wPx / 2 - 4, dPx / 2 + 3);
        ctx.stroke();
        // Simbol tangga kayu gelap miring di sisi kiri depan
        const lw = Math.min(wPx * 0.2, 0.56 * this.scale);
        const lLen = Math.min(dPx * 0.42, 0.78 * this.scale);
        const lx = -wPx / 2 + Math.min(0.24 * this.scale, wPx * 0.08);
        ctx.fillStyle = 'rgba(42, 39, 36, 0.85)';
        ctx.fillRect(lx, dPx / 2 + 2, 3.5, lLen);
        ctx.fillRect(lx + lw - 3.5, dPx / 2 + 2, 3.5, lLen);
        ctx.strokeStyle = '#2a2724';
        ctx.lineWidth = 1.6;
        for (let i = 1; i <= 4; i++) {
          const sy = dPx / 2 + 2 + (lLen * i) / 5;
          ctx.beginPath();
          ctx.moveTo(lx, sy);
          ctx.lineTo(lx + lw, sy);
          ctx.stroke();
        }
      } else if (item.kind === 'mezzanine') {
        // Lantai mezzanine putih + garis railing gelap + simbol tangga kiri
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-wPx / 2, -dPx / 2, wPx, dPx);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.strokeRect(-wPx / 2, -dPx / 2, wPx, dPx);
        // Garis tangga depan-kiri
        const sw = Math.min(wPx * 0.22, 0.9 * this.scale);
        const stLen = Math.min(dPx * 0.65, 1.8 * this.scale);
        ctx.fillStyle = 'rgba(100, 116, 139, 0.6)';
        ctx.fillRect(-wPx / 2 + 2, dPx / 2, sw, stLen);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1;
        for (let i = 1; i <= 5; i++) {
          const sy = dPx / 2 + (stLen * i) / 6;
          ctx.beginPath();
          ctx.moveTo(-wPx / 2 + 2, sy);
          ctx.lineTo(-wPx / 2 + 2 + sw, sy);
          ctx.stroke();
        }
      } else if (item.kind === 'outdoor-lounge') {
        // Decking kayu hangat + dinding sudut L belakang & kanan + planter box
        ctx.fillStyle = '#c49a6c';
        ctx.fillRect(-wPx / 2, -dPx / 2, wPx, dPx);
        ctx.strokeStyle = '#6b8e6b';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(-wPx / 2, -dPx / 2 + 2);
        ctx.lineTo(wPx / 2 - 2, -dPx / 2 + 2);
        ctx.lineTo(wPx / 2 - 2, dPx / 2);
        ctx.stroke();
        // Planter pot sudut kanan depan
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(wPx / 2 - 18, dPx / 2 - 18, 14, 14);
        ctx.fillStyle = '#84cc16';
        ctx.beginPath();
        ctx.arc(wPx / 2 - 11, dPx / 2 - 11, 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (item.kind === 'roster-wall') {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        const cells = Math.max(3, Math.floor(wPx / 12));
        for (let i = 1; i < cells; i++) {
          const rx = -wPx / 2 + (wPx * i) / cells;
          ctx.beginPath();
          ctx.moveTo(rx, -dPx / 2);
          ctx.lineTo(rx, dPx / 2);
          ctx.stroke();
        }
      } else if (item.kind === 'ceiling-fan') {
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 2.5;
        for (let i = 0; i < 3; i++) {
          const ang = (i * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(ang) * (wPx * 0.48), Math.sin(ang) * (wPx * 0.48));
          ctx.stroke();
        }
      }
    }

    if (
      this.scale >= 34 &&
      !['chair', 'plant', 'floor-lamp', 'nightstand', 'rug'].includes(item.kind)
    ) {
      ctx.fillStyle = '#0f172a';
      ctx.font = '600 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      const tag = item.kind.toUpperCase();
      const tw = ctx.measureText(tag).width;
      ctx.fillRect(-tw / 2 - 2, -6, tw + 4, 12);
      ctx.fillStyle = '#0f172a';
      ctx.fillText(tag, 0, 0);
    }

    ctx.restore();
  }

  drawToolPreview(ctx) {
    if (!this.hoverWorld) return;

    if (this.tool === 'wall' && this.wallChainStart) {
      const a = this.worldToScreen(this.wallChainStart.x, this.wallChainStart.y);
      const b = this.worldToScreen(this.hoverWorld.x, this.hoverWorld.y);
      const len = Math.hypot(
        this.hoverWorld.x - this.wallChainStart.x,
        this.hoverWorld.y - this.wallChainStart.y
      );
      ctx.save();
      ctx.strokeStyle = '#0284c7';
      ctx.setLineDash([7, 5]);
      ctx.lineWidth = Math.max(4, 0.15 * this.scale);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#0284c7';
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.fillText(`${len.toFixed(2)} m`, (a.x + b.x) / 2 + 8, (a.y + b.y) / 2 - 10);
      ctx.restore();
    } else if ((this.tool === 'room' || this.tool === 'slab') && this.roomDragStart) {
      const a = this.worldToScreen(this.roomDragStart.x, this.roomDragStart.y);
      const b = this.worldToScreen(this.hoverWorld.x, this.hoverWorld.y);
      const rw = Math.abs(this.hoverWorld.x - this.roomDragStart.x);
      const rh = Math.abs(this.hoverWorld.y - this.roomDragStart.y);
      const isSlab = this.tool === 'slab';
      ctx.save();
      ctx.fillStyle = isSlab ? 'rgba(16, 185, 129, 0.2)' : 'rgba(14, 165, 233, 0.18)';
      ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
      ctx.strokeStyle = isSlab ? '#059669' : '#0284c7';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 2.5;
      ctx.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
      ctx.setLineDash([]);
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        `${isSlab ? 'Teras: ' : ''}${rw.toFixed(1)} × ${rh.toFixed(1)} m (${(rw * rh).toFixed(1)} m²)`,
        (a.x + b.x) / 2,
        (a.y + b.y) / 2
      );
      ctx.restore();
    } else if (['door', 'double-door', 'sliding-door', 'window'].includes(this.tool) && this.hoverWall) {
      const sc = this.worldToScreen(this.hoverWall.cx, this.hoverWall.cy);
      ctx.save();
      ctx.beginPath();
      ctx.arc(sc.x, sc.y, 10, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(14, 165, 233, 0.35)';
      ctx.fill();
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    } else if (this.tool === 'furniture') {
      const spec = FURNITURE_CATALOG.find((c) => c.kind === this.furnitureKind) || FURNITURE_CATALOG[0];
      const sc = this.worldToScreen(this.hoverWorld.x, this.hoverWorld.y);
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = spec.color;
      ctx.fillRect(
        sc.x - (spec.width * this.scale) / 2,
        sc.y - (spec.depth * this.scale) / 2,
        spec.width * this.scale,
        spec.depth * this.scale
      );
      ctx.restore();
    }
  }

  drawScaleBar(ctx, w, h) {
    const barMeters = this.scale >= 60 ? 1 : this.scale >= 30 ? 2 : 5;
    const barPx = barMeters * this.scale;
    const x = 14;
    const y = h - 18;
    ctx.save();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y - 5);
    ctx.lineTo(x, y);
    ctx.lineTo(x + barPx, y);
    ctx.lineTo(x + barPx, y - 5);
    ctx.stroke();
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.fillStyle = '#334155';
    ctx.fillText(`${barMeters} m`, x + barPx / 2 - 10, y - 7);
    ctx.restore();
  }

  destroy() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.canvas.removeEventListener('dblclick', this.onDoubleClick);
    this.canvas.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
  }
}
