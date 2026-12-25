// Kontroler Utama Aplikasi DenahKita 3D
import {
  cloneProject,
  getFloor,
  getBuildingStats,
  validateProject,
  copyFloor1OutlineToFloor2,
  getFloorBoundsByNum,
  applyFloor2Size,
  setFloor2WallHeight,
  detectClosedRooms,
  FURNITURE_CATALOG,
  FURNITURE_CATEGORIES,
  ROOM_MATERIALS,
  hasFloor2Content,
} from './model.js';
import { TEMPLATES, createType45Template } from './templates.js';
import { Editor2D } from './editor2d.js';

const STORAGE_KEY = 'denahkita_3d_project_v2';

const TOOL_HINTS = {
  select: 'Ketuk objek untuk ubah properti • Seret titik sudut dinding untuk ubah bentuk',
  wall: 'Ketuk titik awal & akhir dinding • Ketuk 2x / Enter untuk selesai',
  room: 'Seret di canvas untuk membuat ruangan persegi lengkap dengan dinding',
  slab: 'Seret di canvas untuk membuat lantai / teras luar / carport / taman TANPA dinding',
  door: 'Ketuk langsung pada garis dinding untuk memasang pintu tunggal',
  'double-door': 'Ketuk langsung pada garis dinding untuk memasang pintu ganda',
  'sliding-door': 'Ketuk langsung pada garis dinding untuk memasang pintu geser kaca',
  window: 'Ketuk langsung pada garis dinding untuk memasang jendela',
  stair: 'Ketuk lokasi tangga di Lantai 1 (otomatis memotong lubang Lantai 2)',
  furniture: 'Pilih furnitur lalu ketuk di denah untuk meletakkan',
  pan: 'Seret layar untuk menggeser denah • Cubit / Scroll untuk zoom',
  delete: 'Ketuk dinding, pintu, jendela, ruang, tangga, atau furnitur untuk menghapus',
};

const savedProject = loadFromStorage();
let project = savedProject || createType45Template();
let currentMode = '2d'; // '2d' | '3d' | 'walk'
let undoStack = [];
let redoStack = [];
let toastTimer = null;
let viewer3d = null;
let walkthrough = null;
let loading3dPromise = null;
let saveTimer = null;

// Elemen DOM
const el = {
  projectNameLabel: document.getElementById('projectNameLabel'),
  view2d: document.getElementById('view2d'),
  view3d: document.getElementById('view3d'),
  canvas2d: document.getElementById('canvas2d'),
  container3d: document.getElementById('container3d'),
  hud3d: document.getElementById('hud3d'),
  hudWalk: document.getElementById('hudWalk'),
  hint2d: document.getElementById('hint2d'),
  statsBadge: document.getElementById('statsBadge'),
  furniturePicker: document.getElementById('furniturePicker'),
  furnitureList: document.getElementById('furnitureList'),
  inspector: document.getElementById('inspector'),
  inspectorTitle: document.getElementById('inspectorTitle'),
  inspectorBody: document.getElementById('inspectorBody'),
  closeInspectorBtn: document.getElementById('closeInspectorBtn'),
  undoBtn: document.getElementById('undoBtn'),
  redoBtn: document.getElementById('redoBtn'),
  menuBtn: document.getElementById('menuBtn'),
  menuModal: document.getElementById('menuModal'),
  closeMenuBtn: document.getElementById('closeMenuBtn'),
  projectNameInput: document.getElementById('projectNameInput'),
  wallHeightInput: document.getElementById('wallHeightInput'),
  modalF2HeightInput: document.getElementById('modalF2HeightInput'),
  roofColorInput: document.getElementById('roofColorInput'),
  f2SizeBar: document.getElementById('f2SizeBar'),
  f2WidthInput: document.getElementById('f2WidthInput'),
  f2DepthInput: document.getElementById('f2DepthInput'),
  f2HeightInput: document.getElementById('f2HeightInput'),
  applyF2SizeBtn: document.getElementById('applyF2SizeBtn'),
  roofStyleSelect: document.getElementById('roofStyleSelect'),
  toggleRoofBtn: document.getElementById('toggleRoofBtn'),
  resetCam3dBtn: document.getElementById('resetCam3dBtn'),
  startWalkBtn: document.getElementById('startWalkBtn'),
  exitWalkBtn: document.getElementById('exitWalkBtn'),
  templateList: document.getElementById('templateList'),
  exportJsonBtn: document.getElementById('exportJsonBtn'),
  importJsonInput: document.getElementById('importJsonInput'),
  screenshotBtn: document.getElementById('screenshotBtn'),
  resetAutoSaveBtn: document.getElementById('resetAutoSaveBtn'),
  toast: document.getElementById('toast'),
  cdnErrorBanner: document.getElementById('cdnErrorBanner'),
  floorTabs2d: document.getElementById('floorTabs2d'),
  stairToolBtn: document.getElementById('stairToolBtn'),
  copyF1Btn: document.getElementById('copyF1Btn'),
  floorFilter3d: document.getElementById('floorFilter3d'),
  welcomeModal: document.getElementById('welcomeModal'),
  closeWelcomeBtn: document.getElementById('closeWelcomeBtn'),
};

function showToast(msg) {
  if (!el.toast) return;
  el.toast.textContent = msg;
  el.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.add('hidden'), 2400);
}

function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return validateProject(JSON.parse(raw));
  } catch {
    return null;
  }
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    } catch {
      // ignore storage quota errors
    }
  }, 300);
}

function pushUndo() {
  undoStack.push(cloneProject(project));
  if (undoStack.length > 35) undoStack.shift();
  redoStack = [];
  updateUndoButtons();
}

function updateUndoButtons() {
  el.undoBtn.disabled = undoStack.length === 0;
  el.redoBtn.disabled = redoStack.length === 0;
}

function refreshStatsAndLabels() {
  const maxF = project.maxFloors === 2 ? 2 : 1;
  if (maxF === 1 && project.activeFloor === 2) project.activeFloor = 1;

  el.projectNameLabel.textContent = project.name || 'Rumah Baru';
  const st = getBuildingStats(project);
  el.statsBadge.textContent = `Luas: ${st.totalArea.toFixed(1)} m² • ${maxF} Lt • ${st.doorCount} Pintu • ${st.windowCount} Jendela`;

  document.querySelectorAll('.fc-btn').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.maxFloors) === maxF);
  });
  document.querySelectorAll('.floor-count-modal-btn').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.modalFloors) === maxF);
  });

  el.floorTabs2d.classList.toggle('hidden', maxF !== 2);
  el.stairToolBtn.classList.toggle('hidden', maxF !== 2);
  el.floorFilter3d.classList.toggle('hidden', maxF !== 2);

  const f2 = getFloor(project, 2);
  const f1 = getFloor(project, 1);
  const showCopyF1 = maxF === 2 && project.activeFloor === 2 && f2.walls.length === 0 && f1.walls.length > 0;
  el.copyF1Btn.classList.toggle('hidden', !showCopyF1);

  const showF2Size = maxF === 2 && project.activeFloor === 2;
  el.f2SizeBar.classList.toggle('hidden', !showF2Size);
  if (showF2Size) {
    const b2 = getFloorBoundsByNum(project, 2) || getFloorBoundsByNum(project, 1);
    if (b2) {
      el.f2WidthInput.value = b2.width.toFixed(1);
      el.f2DepthInput.value = b2.depth.toFixed(1);
    }
    el.f2HeightInput.value = (project.floor2Height || 3.0).toFixed(1);
  }

  document.querySelectorAll('.floor-tab').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.editFloor) === project.activeFloor);
  });
  el.roofStyleSelect.value = project.roofStyle || 'hip';
  document.querySelectorAll('[data-light]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.light === (project.lightingMode || 'day'));
  });
}

function setMaxFloors(count) {
  const next = count === 2 ? 2 : 1;
  if (project.maxFloors === next) return;
  pushUndo();
  project.maxFloors = next;
  if (next === 1) {
    project.activeFloor = 1;
    if (editor2d.tool === 'stair') {
      editor2d.setTool('select');
      document.querySelectorAll('.tool-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.tool === 'select');
      });
    }
    viewer3d?.setVisibleFloorMode('all');
    document.querySelectorAll('[data-show-floor]').forEach((b) => {
      b.classList.toggle('active', b.dataset.showFloor === 'all');
    });
    showToast('Mode 1 Lantai aktif (Lantai 2 disembunyikan)');
  } else {
    showToast('Mode 2 Lantai aktif — pilih tab Lt 2 untuk menggambar lantai atas');
  }
  editor2d.clearSelection();
  syncProjectToViews(false);
}

function syncProjectToViews(refit = false) {
  if (project.maxFloors !== 2 && viewer3d && viewer3d.visibleFloorMode !== 'all') {
    viewer3d.setVisibleFloorMode('all');
    document.querySelectorAll('[data-show-floor]').forEach((b) => {
      b.classList.toggle('active', b.dataset.showFloor === 'all');
    });
  }
  editor2d.setProject(project, refit);
  if (viewer3d) viewer3d.setProject(project, refit);
  if (walkthrough) walkthrough.refreshCollision();
  refreshStatsAndLabels();
  scheduleSave();
}

// Inisialisasi Editor 2D (langsung jalan tanpa perlu CDN!)
const editor2d = new Editor2D(el.canvas2d, {
  onBeforeMutate: () => pushUndo(),
  onMutate: (soft) => {
    if (viewer3d && !soft) viewer3d.rebuild();
    if (walkthrough) walkthrough.refreshCollision();
    refreshStatsAndLabels();
    scheduleSave();
  },
  onSelect: (sel) => renderInspector(sel),
  onToast: showToast,
});
editor2d.setProject(project, true);
refreshStatsAndLabels();
updateUndoButtons();

// Lazy-load modul Three.js (3D & Walkthrough) agar 2D instan & tidak crash bila offline
async function ensure3DReady() {
  if (viewer3d) return true;
  if (loading3dPromise) return loading3dPromise;
  loading3dPromise = (async () => {
    try {
      const [{ Viewer3D }, { WalkthroughController }] = await Promise.all([
        import('./viewer3d.js'),
        import('./walkthrough.js'),
      ]);
      viewer3d = new Viewer3D(el.container3d, {
        onDoorToggle: (op) => {
          scheduleSave();
          editor2d.markDirty();
          if (walkthrough) walkthrough.refreshCollision();
          showToast(op.open ? 'Pintu dibuka' : 'Pintu ditutup');
        },
      });
      walkthrough = new WalkthroughController(
        viewer3d,
        {
          hud: el.hudWalk,
          joystickBase: document.getElementById('joystickBase'),
          joystickKnob: document.getElementById('joystickKnob'),
          doorBtn: document.getElementById('walkDoorBtn'),
          doorLabel: document.getElementById('walkDoorLabel'),
          floorLabel: document.getElementById('walkFloorLabel'),
          lockBtn: document.getElementById('lockMouseBtn'),
          minimap: document.getElementById('minimapCanvas'),
          f1Btn: document.getElementById('walkF1Btn'),
          f2Btn: document.getElementById('walkF2Btn'),
        },
        { onToast: showToast }
      );
      viewer3d.setProject(project, true);
      el.cdnErrorBanner.classList.add('hidden');
      return true;
    } catch (err) {
      console.error('Gagal memuat Three.js:', err);
      el.cdnErrorBanner.classList.remove('hidden');
      showToast('Mode 3D membutuhkan koneksi internet untuk memuat Three.js');
      return false;
    } finally {
      loading3dPromise = null;
    }
  })();
  return loading3dPromise;
}

// Switch Mode: 2D / 3D / Berjalan
async function switchMode(mode) {
  if (mode === '3d' || mode === 'walk') {
    const ok = await ensure3DReady();
    if (!ok) return;
  }

  if (currentMode === 'walk' && mode !== 'walk' && walkthrough) {
    walkthrough.exit();
  }

  currentMode = mode;
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });

  if (mode === '2d') {
    el.view2d.classList.add('active');
    el.view3d.classList.remove('active');
    editor2d.resize();
    editor2d.markDirty();
  } else if (mode === '3d') {
    el.view2d.classList.remove('active');
    el.view3d.classList.add('active');
    el.hud3d.classList.remove('hidden');
    viewer3d.resize();
    viewer3d.setProject(project, false);
  } else if (mode === 'walk') {
    el.view2d.classList.remove('active');
    el.view3d.classList.add('active');
    el.hud3d.classList.add('hidden');
    viewer3d.resize();
    viewer3d.setProject(project, false);
    walkthrough.enter(project);
    showToast('Gunakan WASD/Joystick untuk berjalan • E untuk buka pintu');
  }
}

// Daftar Furnitur dengan Filter Kategori (Tamu, Kamar, Dapur, KM, Luar)
let activeFurnCategory = 'all';
let selectedFurnKind = 'sofa';

function renderFurnitureItems() {
  const itemsWrap = el.furnitureList.querySelector('.fp-items');
  if (!itemsWrap) return;
  itemsWrap.innerHTML = '';
  const list =
    activeFurnCategory === 'all'
      ? FURNITURE_CATALOG
      : FURNITURE_CATALOG.filter((f) => f.category === activeFurnCategory);
  for (const spec of list) {
    const btn = document.createElement('button');
    btn.className = `fp-item${spec.kind === selectedFurnKind ? ' active' : ''}`;
    btn.textContent = spec.label;
    btn.addEventListener('click', () => {
      selectedFurnKind = spec.kind;
      itemsWrap.querySelectorAll('.fp-item').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      editor2d.setFurnitureKind(spec.kind);
    });
    itemsWrap.appendChild(btn);
  }
}

function buildFurniturePicker() {
  el.furnitureList.innerHTML = '';
  const catBar = document.createElement('div');
  catBar.className = 'fp-cats';
  for (const cat of FURNITURE_CATEGORIES) {
    const btn = document.createElement('button');
    btn.className = `fp-cat${cat.id === activeFurnCategory ? ' active' : ''}`;
    btn.textContent = cat.label;
    btn.addEventListener('click', () => {
      activeFurnCategory = cat.id;
      catBar.querySelectorAll('.fp-cat').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderFurnitureItems();
    });
    catBar.appendChild(btn);
  }
  const itemsWrap = document.createElement('div');
  itemsWrap.className = 'fp-items';
  el.furnitureList.append(catBar, itemsWrap);
  renderFurnitureItems();
}
buildFurniturePicker();

// Daftar Template
function buildTemplateList() {
  el.templateList.innerHTML = '';
  for (const tpl of TEMPLATES) {
    const btn = document.createElement('button');
    btn.className = 'tpl-btn';
    btn.textContent = tpl.label;
    btn.addEventListener('click', () => {
      pushUndo();
      project = tpl.create();
      el.menuModal.classList.add('hidden');
      syncProjectToViews(true);
      editor2d.clearSelection();
      showToast(`Template "${tpl.label}" dimuat`);
    });
    el.templateList.appendChild(btn);
  }
}
buildTemplateList();

// Panel Properti Dinamis
function renderInspector(sel) {
  if (!sel) {
    el.inspector.classList.add('hidden');
    return;
  }
  const floor = getFloor(project);
  el.inspectorBody.innerHTML = '';
  el.inspector.classList.remove('hidden');

  if (sel.kind === 'room') {
    const room = floor.rooms.find((r) => r.id === sel.id);
    if (!room) return el.inspector.classList.add('hidden');
    el.inspectorTitle.textContent = 'Properti Ruangan';

    const nameGroup = makeInputField('Nama Ruangan', 'text', room.name, (val) => {
      room.name = val;
      editor2d.markDirty();
      scheduleSave();
    });

    const matGroup = document.createElement('div');
    matGroup.className = 'field-group';
    matGroup.innerHTML = '<label>Material Lantai</label>';
    const select = document.createElement('select');
    for (const m of ROOM_MATERIALS) {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = m.label;
      if (room.floorMaterial === m.id) opt.selected = true;
      select.appendChild(opt);
    }
    select.addEventListener('change', () => {
      pushUndo();
      const spec = ROOM_MATERIALS.find((m) => m.id === select.value);
      room.floorMaterial = select.value;
      if (spec) room.floorColor = spec.color;
      colorInput.value = room.floorColor;
      editor2d.markDirty();
      if (viewer3d) viewer3d.rebuild();
      scheduleSave();
    });
    matGroup.appendChild(select);

    const colorGroup = makeInputField('Warna Lantai', 'color', room.floorColor || '#e7e0d4', (val) => {
      room.floorColor = val;
      editor2d.markDirty();
      if (viewer3d) viewer3d.rebuild();
      scheduleSave();
    });
    const colorInput = colorGroup.querySelector('input');

    const ceilWrap = document.createElement('label');
    ceilWrap.className = 'checkbox-row';
    const ceilChk = document.createElement('input');
    ceilChk.type = 'checkbox';
    ceilChk.checked = Boolean(room.noCeiling || room.isTerrace);
    ceilChk.addEventListener('change', () => {
      room.noCeiling = ceilChk.checked;
      editor2d.markDirty();
      if (viewer3d) viewer3d.rebuild();
      scheduleSave();
    });
    ceilWrap.append(ceilChk, document.createTextNode(' Tanpa plafon (teras / luar)'));

    el.inspectorBody.append(nameGroup, matGroup, colorGroup, ceilWrap, makeDeleteBtn());
  } else if (sel.kind === 'wall') {
    const wall = floor.walls.find((w) => w.id === sel.id);
    if (!wall) return el.inspector.classList.add('hidden');
    el.inspectorTitle.textContent = 'Properti Dinding';

    el.inspectorBody.append(
      makeInputField('Tinggi Dinding (m)', 'number', wall.height, (val) => {
        wall.height = Math.max(0.5, Math.min(5, Number(val) || 3.2));
        editor2d.markDirty();
        if (viewer3d) viewer3d.rebuild();
        scheduleSave();
      }, { step: '0.1', min: '0.5', max: '5' }),
      makeInputField('Tebal Dinding (m)', 'number', wall.thickness, (val) => {
        wall.thickness = Math.max(0.08, Math.min(0.4, Number(val) || 0.15));
        editor2d.markDirty();
        if (viewer3d) viewer3d.rebuild();
        scheduleSave();
      }, { step: '0.01', min: '0.08', max: '0.4' }),
      makeInputField('Warna Cat', 'color', wall.color || '#f5f2eb', (val) => {
        wall.color = val;
        if (viewer3d) viewer3d.rebuild();
        scheduleSave();
      }),
      makeDeleteBtn()
    );
  } else if (sel.kind === 'opening') {
    const op = floor.openings.find((o) => o.id === sel.id);
    if (!op) return el.inspector.classList.add('hidden');
    el.inspectorTitle.textContent = op.type === 'window' ? 'Properti Jendela' : 'Properti Pintu';

    el.inspectorBody.append(
      makeInputField('Lebar (m)', 'number', op.width, (val) => {
        op.width = Math.max(0.4, Math.min(3.2, Number(val) || 0.9));
        editor2d.markDirty();
        if (viewer3d) viewer3d.rebuild();
        scheduleSave();
      }, { step: '0.05' }),
      makeInputField('Tinggi (m)', 'number', op.height, (val) => {
        op.height = Math.max(0.4, Math.min(3.0, Number(val) || 2.1));
        if (viewer3d) viewer3d.rebuild();
        scheduleSave();
      }, { step: '0.05' })
    );

    if (op.type === 'window') {
      el.inspectorBody.append(
        makeInputField('Tinggi Ambang Bawah (m)', 'number', op.sillHeight, (val) => {
          op.sillHeight = Math.max(0, Math.min(2.4, Number(val) || 0.9));
          if (viewer3d) viewer3d.rebuild();
          scheduleSave();
        }, { step: '0.05' })
      );
    } else {
      const updateDoor = () => {
        editor2d.markDirty();
        if (viewer3d) viewer3d.rebuild();
        scheduleSave();
        renderInspector(sel);
      };

      const swingLabel = document.createElement('label');
      swingLabel.textContent = 'Arah Bukaan (Depan / Belakang)';
      const swingGrp = document.createElement('div');
      swingGrp.className = 'field-group';
      const swingRow = document.createElement('div');
      swingRow.className = 'btn-row';
      const btnFront = document.createElement('button');
      btnFront.className = `btn-secondary${(op.swing || 1) === 1 ? ' active-opt' : ''}`;
      btnFront.textContent = '⬇ Depan';
      btnFront.addEventListener('click', () => { op.swing = 1; updateDoor(); });
      const btnBack = document.createElement('button');
      btnBack.className = `btn-secondary${(op.swing || 1) === -1 ? ' active-opt' : ''}`;
      btnBack.textContent = '⬆ Belakang';
      btnBack.addEventListener('click', () => { op.swing = -1; updateDoor(); });
      swingRow.append(btnFront, btnBack);
      swingGrp.append(swingLabel, swingRow);
      el.inspectorBody.append(swingGrp);

      if (op.type === 'door' || op.type === 'sliding-door') {
        const flipGrp = document.createElement('div');
        flipGrp.className = 'field-group';
        const flipLabel = document.createElement('label');
        flipLabel.textContent = op.type === 'sliding-door' ? 'Arah Geser (Kiri / Kanan)' : 'Posisi Engsel (Kiri / Kanan)';
        const flipRow = document.createElement('div');
        flipRow.className = 'btn-row';
        const btnLeft = document.createElement('button');
        btnLeft.className = `btn-secondary${(op.flip || 1) === 1 ? ' active-opt' : ''}`;
        btnLeft.textContent = op.type === 'sliding-door' ? '← Kiri' : 'Engsel Kiri';
        btnLeft.addEventListener('click', () => { op.flip = 1; updateDoor(); });
        const btnRight = document.createElement('button');
        btnRight.className = `btn-secondary${(op.flip || 1) === -1 ? ' active-opt' : ''}`;
        btnRight.textContent = op.type === 'sliding-door' ? 'Kanan →' : 'Engsel Kanan';
        btnRight.addEventListener('click', () => { op.flip = -1; updateDoor(); });
        flipRow.append(btnLeft, btnRight);
        flipGrp.append(flipLabel, flipRow);
        el.inspectorBody.append(flipGrp);
      }

      if (op.type === 'door') {
        const modeGrp = document.createElement('div');
        modeGrp.className = 'field-group';
        const modeLabel = document.createElement('label');
        modeLabel.textContent = 'Mode Ayunan Pintu';
        const modeRow = document.createElement('div');
        modeRow.className = 'btn-row';
        const btnNormal = document.createElement('button');
        btnNormal.className = `btn-secondary${op.openMode !== 'up' ? ' active-opt' : ''}`;
        btnNormal.textContent = 'Samping';
        btnNormal.addEventListener('click', () => { op.openMode = 'swing'; updateDoor(); });
        const btnUp = document.createElement('button');
        btnUp.className = `btn-secondary${op.openMode === 'up' ? ' active-opt' : ''}`;
        btnUp.textContent = '▲ Ke Atas';
        btnUp.addEventListener('click', () => { op.openMode = 'up'; updateDoor(); });
        modeRow.append(btnNormal, btnUp);
        modeGrp.append(modeLabel, modeRow);
        el.inspectorBody.append(modeGrp);
      }

      const openBtn = document.createElement('button');
      openBtn.className = 'btn-secondary';
      openBtn.textContent = op.open ? 'Tutup Pintu' : 'Buka Pintu (Coba di 3D)';
      openBtn.addEventListener('click', () => {
        op.open = !op.open;
        updateDoor();
      });
      el.inspectorBody.append(openBtn);
    }
    el.inspectorBody.append(makeDeleteBtn());
  } else if (sel.kind === 'furniture') {
    const item = floor.furniture.find((f) => f.id === sel.id);
    if (!item) return el.inspector.classList.add('hidden');
    el.inspectorTitle.textContent = item.label || 'Furnitur';

    const rotRow = document.createElement('div');
    rotRow.className = 'btn-row';
    const rotL = document.createElement('button');
    rotL.className = 'btn-secondary';
    rotL.textContent = '↺ 45°';
    rotL.addEventListener('click', () => editor2d.rotateSelected(-Math.PI / 4));
    const rotR = document.createElement('button');
    rotR.className = 'btn-secondary';
    rotR.textContent = '↻ 45°';
    rotR.addEventListener('click', () => editor2d.rotateSelected(Math.PI / 4));
    const rot90 = document.createElement('button');
    rot90.className = 'btn-secondary';
    rot90.textContent = '↻ 90°';
    rot90.addEventListener('click', () => editor2d.rotateSelected(Math.PI / 2));
    rotRow.append(rotL, rotR, rot90);

    el.inspectorBody.append(
      rotRow,
      makeInputField('Lebar (m)', 'number', item.width, (val) => {
        item.width = Math.max(0.25, Math.min(20, Number(val) || 1));
        editor2d.markDirty();
        if (viewer3d) viewer3d.rebuild();
        scheduleSave();
      }, { step: '0.1', min: '0.25', max: '20' }),
      makeInputField('Panjang / Tebal (m)', 'number', item.depth, (val) => {
        item.depth = Math.max(0.1, Math.min(20, Number(val) || 1));
        editor2d.markDirty();
        if (viewer3d) viewer3d.rebuild();
        scheduleSave();
      }, { step: '0.1', min: '0.1', max: '20' }),
      makeInputField('Tinggi (m)', 'number', item.height, (val) => {
        item.height = Math.max(0.05, Math.min(9, Number(val) || 1));
        if (viewer3d) viewer3d.rebuild();
        scheduleSave();
      }, { step: '0.1', min: '0.05', max: '9' }),
      makeInputField('Warna', 'color', item.color || '#64748b', (val) => {
        item.color = val;
        editor2d.markDirty();
        if (viewer3d) viewer3d.rebuild();
        scheduleSave();
      }),
      makeDeleteBtn()
    );
  } else if (sel.kind === 'stair') {
    const st = floor.stairs.find((s) => s.id === sel.id);
    if (!st) return el.inspector.classList.add('hidden');
    el.inspectorTitle.textContent = 'Tangga (Lt 1 → Lt 2)';

    const rotBtn = document.createElement('button');
    rotBtn.className = 'btn-secondary';
    rotBtn.textContent = '↻ Putar Arah Tangga 90°';
    rotBtn.addEventListener('click', () => editor2d.rotateSelected(Math.PI / 2));

    el.inspectorBody.append(
      rotBtn,
      makeInputField('Lebar (m)', 'number', st.width, (val) => {
        st.width = Math.max(0.8, Math.min(2.2, Number(val) || 1.2));
        editor2d.markDirty();
        if (viewer3d) viewer3d.rebuild();
        scheduleSave();
      }, { step: '0.1' }),
      makeInputField('Panjang (m)', 'number', st.length, (val) => {
        st.length = Math.max(2.4, Math.min(6.0, Number(val) || 3.8));
        editor2d.markDirty();
        if (viewer3d) viewer3d.rebuild();
        scheduleSave();
      }, { step: '0.1' }),
      makeDeleteBtn()
    );
  }
}

function makeInputField(labelText, type, value, onChange, attrs = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'field-group';
  const lbl = document.createElement('label');
  lbl.textContent = labelText;
  const input = document.createElement('input');
  input.type = type;
  input.value = value;
  Object.entries(attrs).forEach(([k, v]) => input.setAttribute(k, v));
  input.addEventListener('input', () => onChange(input.value));
  wrap.append(lbl, input);
  return wrap;
}

function makeDeleteBtn() {
  const btn = document.createElement('button');
  btn.className = 'btn-danger';
  btn.textContent = 'Hapus Objek';
  btn.addEventListener('click', () => editor2d.deleteSelected());
  return btn;
}

// ==================== EVENT LISTENERS ====================
document.querySelectorAll('.mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchMode(btn.dataset.mode));
});

document.querySelectorAll('.fc-btn').forEach((btn) => {
  btn.addEventListener('click', () => setMaxFloors(Number(btn.dataset.maxFloors)));
});

document.querySelectorAll('.floor-count-modal-btn').forEach((btn) => {
  btn.addEventListener('click', () => setMaxFloors(Number(btn.dataset.modalFloors)));
});

el.copyF1Btn.addEventListener('click', () => {
  pushUndo();
  copyFloor1OutlineToFloor2(project);
  editor2d.markDirty();
  if (viewer3d) viewer3d.rebuild();
  refreshStatsAndLabels();
  scheduleSave();
  showToast('Dinding Lantai 1 disalin ke Lantai 2');
});

el.applyF2SizeBtn.addEventListener('click', () => {
  pushUndo();
  const res = applyFloor2Size(
    project,
    el.f2WidthInput.value,
    el.f2DepthInput.value,
    el.f2HeightInput.value
  );
  editor2d.markDirty();
  if (viewer3d) viewer3d.rebuild();
  refreshStatsAndLabels();
  scheduleSave();
  showToast(
    res === 'created'
      ? `Lantai 2 dibuat (${el.f2WidthInput.value}×${el.f2DepthInput.value}m, tinggi ${el.f2HeightInput.value}m)`
      : `Ukuran & tinggi Lantai 2 diperbarui`
  );
});

document.querySelectorAll('.floor-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    const fNum = Number(btn.dataset.editFloor) === 2 ? 2 : 1;
    project.activeFloor = fNum;
    editor2d.clearSelection();
    editor2d.markDirty();
    refreshStatsAndLabels();
    showToast(
      fNum === 2
        ? 'Mengedit Lantai 2 (garis putus-putus = referensi Lantai 1)'
        : 'Mengedit Lantai 1'
    );
  });
});

document.querySelectorAll('.tool-btn').forEach((btn) => {
  if (!btn.dataset.tool) return;
  btn.addEventListener('click', () => {
    const tool = btn.dataset.tool;
    document.querySelectorAll('.tool-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    editor2d.setTool(tool);
    el.hint2d.textContent = TOOL_HINTS[tool] || '';
    el.furniturePicker.classList.toggle('hidden', tool !== 'furniture');
  });
});

document.getElementById('autoFloorBtn').addEventListener('click', () => {
  const floor = getFloor(project);
  const count = detectClosedRooms(floor);
  if (count > 0) {
    editor2d.markDirty();
    if (viewer3d) viewer3d.rebuild();
    refreshStatsAndLabels();
    scheduleSave();
    showToast(`${count} lantai ruangan otomatis terdeteksi & ditambahkan!`);
  } else {
    showToast('Belum ada dinding tertutup baru — tutup dulu garis dindingnya');
  }
});

document.getElementById('zoomInBtn').addEventListener('click', () => editor2d.zoomBy(1.22));
document.getElementById('zoomOutBtn').addEventListener('click', () => editor2d.zoomBy(0.82));
document.getElementById('fitBtn').addEventListener('click', () => editor2d.fitView());
el.closeInspectorBtn.addEventListener('click', () => editor2d.clearSelection());

// Undo / Redo
el.undoBtn.addEventListener('click', () => {
  if (undoStack.length === 0) return;
  redoStack.push(cloneProject(project));
  project = undoStack.pop();
  updateUndoButtons();
  syncProjectToViews(false);
  editor2d.clearSelection();
});
el.redoBtn.addEventListener('click', () => {
  if (redoStack.length === 0) return;
  undoStack.push(cloneProject(project));
  project = redoStack.pop();
  updateUndoButtons();
  syncProjectToViews(false);
  editor2d.clearSelection();
});

// Kontrol 3D
document.querySelectorAll('[data-show-floor]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const f = btn.dataset.showFloor;
    if (f === '2' && !hasFloor2Content(project)) {
      showToast('Lantai 2 masih kosong — tambahkan di tab 2D Denah');
      return;
    }
    document.querySelectorAll('[data-show-floor]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    viewer3d?.setVisibleFloorMode(f);
  });
});

el.toggleRoofBtn.addEventListener('click', () => {
  if (!viewer3d) return;
  const next = !viewer3d.showRoof;
  el.toggleRoofBtn.classList.toggle('active', next);
  viewer3d.setShowRoof(next);
});

el.roofStyleSelect.addEventListener('change', () => {
  project.roofStyle = el.roofStyleSelect.value;
  if (viewer3d) {
    const show = project.roofStyle !== 'none';
    el.toggleRoofBtn.classList.toggle('active', show && viewer3d.showRoof);
    viewer3d.rebuild();
  }
  scheduleSave();
});

document.querySelectorAll('[data-light]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-light]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    project.lightingMode = btn.dataset.light;
    viewer3d?.applyLighting(project.lightingMode);
    scheduleSave();
  });
});

el.resetCam3dBtn.addEventListener('click', () => viewer3d?.resetCamera());
el.startWalkBtn.addEventListener('click', () => switchMode('walk'));
el.exitWalkBtn.addEventListener('click', () => switchMode('3d'));

// Modal Menu Proyek
el.menuBtn.addEventListener('click', () => {
  el.projectNameInput.value = project.name || '';
  el.wallHeightInput.value = project.wallHeight || 3.2;
  el.modalF2HeightInput.value = project.floor2Height || 3.0;
  el.roofColorInput.value = project.roofColor || '#543c32';
  el.menuModal.classList.remove('hidden');
});
el.closeMenuBtn.addEventListener('click', () => el.menuModal.classList.add('hidden'));
el.menuModal.addEventListener('click', (e) => {
  if (e.target === el.menuModal) el.menuModal.classList.add('hidden');
});

el.projectNameInput.addEventListener('input', () => {
  project.name = el.projectNameInput.value;
  refreshStatsAndLabels();
  scheduleSave();
});
el.wallHeightInput.addEventListener('change', () => {
  project.wallHeight = Math.max(2.4, Math.min(4.5, Number(el.wallHeightInput.value) || 3.2));
  if (viewer3d) viewer3d.rebuild();
  scheduleSave();
});
el.modalF2HeightInput.addEventListener('change', () => {
  pushUndo();
  setFloor2WallHeight(project, el.modalF2HeightInput.value);
  if (viewer3d) viewer3d.rebuild();
  refreshStatsAndLabels();
  scheduleSave();
  showToast(`Tinggi Lantai 2 diatur ke ${project.floor2Height.toFixed(1)} m`);
});
el.roofColorInput.addEventListener('input', () => {
  project.roofColor = el.roofColorInput.value;
  if (viewer3d) viewer3d.rebuild();
  scheduleSave();
});

// Ekspor / Impor JSON (cocok untuk backup ke GitHub!)
el.exportJsonBtn.addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = (project.name || 'denah-rumah').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  a.href = url;
  a.download = `${safeName}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('File proyek JSON berhasil diunduh');
});

el.importJsonInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = validateProject(JSON.parse(String(reader.result)));
      if (!parsed) throw new Error('Format tidak valid');
      pushUndo();
      project = parsed;
      el.menuModal.classList.add('hidden');
      syncProjectToViews(true);
      showToast('Proyek JSON berhasil dimuat');
    } catch {
      showToast('File JSON tidak valid');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
});

el.screenshotBtn.addEventListener('click', () => {
  let dataUrl = '';
  if (currentMode === '2d') {
    dataUrl = el.canvas2d.toDataURL('image/png');
  } else if (viewer3d) {
    dataUrl = viewer3d.capturePNG();
  }
  if (!dataUrl) return;
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `denahkita-${currentMode}-${Date.now()}.png`;
  a.click();
  showToast('Gambar berhasil disimpan');
});

el.resetAutoSaveBtn.addEventListener('click', () => {
  localStorage.removeItem(STORAGE_KEY);
  el.menuModal.classList.add('hidden');
  el.welcomeModal.classList.remove('hidden');
});

// Modal pilihan jumlah lantai saat pertama kali dibuka
el.closeWelcomeBtn.addEventListener('click', () => el.welcomeModal.classList.add('hidden'));
el.welcomeModal.addEventListener('click', (e) => {
  if (e.target === el.welcomeModal) el.welcomeModal.classList.add('hidden');
});
document.querySelectorAll('[data-pick-template]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tpl = TEMPLATES.find((t) => t.id === btn.dataset.pickTemplate);
    if (!tpl) return;
    pushUndo();
    project = tpl.create();
    el.welcomeModal.classList.add('hidden');
    syncProjectToViews(true);
    editor2d.clearSelection();
    showToast(`Membuka ${tpl.label}`);
  });
});

if (!savedProject) {
  el.welcomeModal.classList.remove('hidden');
}

// Shortcut Keyboard Global
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (e.shiftKey) el.redoBtn.click();
    else el.undoBtn.click();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
    e.preventDefault();
    el.redoBtn.click();
  }
});

// Responsif saat layar diputar (Android portrait <-> landscape) atau resize jendela
window.addEventListener('resize', () => {
  editor2d.resize();
  viewer3d?.resize();
});
