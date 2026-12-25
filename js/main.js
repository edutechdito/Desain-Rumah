// Kontroler Utama Aplikasi DenahKita 3D
import {
  cloneProject,
  getFloor,
  getBuildingStats,
  validateProject,
  FURNITURE_CATALOG,
  ROOM_MATERIALS,
  hasFloor2Content,
} from './model.js';
import { TEMPLATES, createMinimalist2StoryTemplate } from './templates.js';
import { Editor2D } from './editor2d.js';

const STORAGE_KEY = 'denahkita_3d_project_v1';

const TOOL_HINTS = {
  select: 'Ketuk objek untuk ubah properti • Seret titik sudut dinding untuk ubah bentuk',
  wall: 'Ketuk titik awal & akhir dinding • Ketuk 2x / Enter untuk selesai',
  room: 'Seret di canvas untuk membuat ruangan persegi lengkap dengan dinding',
  door: 'Ketuk langsung pada garis dinding untuk memasang pintu tunggal',
  'double-door': 'Ketuk langsung pada garis dinding untuk memasang pintu ganda',
  'sliding-door': 'Ketuk langsung pada garis dinding untuk memasang pintu geser kaca',
  window: 'Ketuk langsung pada garis dinding untuk memasang jendela',
  stair: 'Ketuk lokasi tangga di Lantai 1 (otomatis memotong lubang Lantai 2)',
  furniture: 'Pilih furnitur lalu ketuk di denah untuk meletakkan',
  pan: 'Seret layar untuk menggeser denah • Cubit / Scroll untuk zoom',
  delete: 'Ketuk dinding, pintu, jendela, ruang, tangga, atau furnitur untuk menghapus',
};

let project = loadFromStorage() || createMinimalist2StoryTemplate();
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
  roofColorInput: document.getElementById('roofColorInput'),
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
  el.projectNameLabel.textContent = project.name || 'Rumah Baru';
  const st = getBuildingStats(project);
  el.statsBadge.textContent = `Luas: ${st.totalArea.toFixed(1)} m² • ${st.floorCount} Lt • ${st.doorCount} Pintu • ${st.windowCount} Jendela`;

  document.querySelectorAll('.floor-tab').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.editFloor) === project.activeFloor);
  });
  el.roofStyleSelect.value = project.roofStyle || 'hip';
  document.querySelectorAll('[data-light]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.light === (project.lightingMode || 'day'));
  });
}

function syncProjectToViews(refit = false) {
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

// Daftar Furnitur
function buildFurniturePicker() {
  el.furnitureList.innerHTML = '';
  for (const spec of FURNITURE_CATALOG) {
    const btn = document.createElement('button');
    btn.className = `fp-item${spec.kind === 'sofa' ? ' active' : ''}`;
    btn.textContent = spec.label;
    btn.addEventListener('click', () => {
      document.querySelectorAll('.fp-item').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      editor2d.setFurnitureKind(spec.kind);
    });
    el.furnitureList.appendChild(btn);
  }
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

    el.inspectorBody.append(nameGroup, matGroup, colorGroup, makeDeleteBtn());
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
      const btnRow = document.createElement('div');
      btnRow.className = 'btn-row';
      const flipBtn = document.createElement('button');
      flipBtn.className = 'btn-secondary';
      flipBtn.textContent = 'Balik Ayunan';
      flipBtn.addEventListener('click', () => {
        op.swing = (op.swing || 1) * -1;
        editor2d.markDirty();
        if (viewer3d) viewer3d.rebuild();
        scheduleSave();
      });
      const openBtn = document.createElement('button');
      openBtn.className = 'btn-secondary';
      openBtn.textContent = op.open ? 'Tutup' : 'Buka';
      openBtn.addEventListener('click', () => {
        op.open = !op.open;
        openBtn.textContent = op.open ? 'Tutup' : 'Buka';
        if (viewer3d) viewer3d.rebuild();
        scheduleSave();
      });
      btnRow.append(flipBtn, openBtn);
      el.inspectorBody.append(btnRow);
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
    rotRow.append(rotL, rotR);

    el.inspectorBody.append(
      rotRow,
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
  btn.addEventListener('click', () => {
    const tool = btn.dataset.tool;
    document.querySelectorAll('.tool-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    editor2d.setTool(tool);
    el.hint2d.textContent = TOOL_HINTS[tool] || '';
    el.furniturePicker.classList.toggle('hidden', tool !== 'furniture');
  });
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
  if (viewer3d) viewer3d.rebuild();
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
  pushUndo();
  localStorage.removeItem(STORAGE_KEY);
  project = createMinimalist2StoryTemplate();
  el.menuModal.classList.add('hidden');
  syncProjectToViews(true);
  showToast('Dikembalikan ke template demo 2 lantai');
});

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
