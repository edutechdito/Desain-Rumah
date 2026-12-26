// Template rumah siap pakai agar pengguna langsung bisa melihat hasil 2D, 3D & berjalan
import {
  createEmptyProject,
  addWall,
  addOpening,
  addFurniture,
  addStair,
  getFloor,
} from './model.js?v=20261226c';

function pushRoom(floor, name, x1, y1, x2, y2, floorMaterial, floorColor) {
  floor.rooms.push({
    id: `r_${Math.random().toString(36).slice(2, 8)}`,
    name,
    points: [
      { x: x1, y: y1 },
      { x: x2, y: y1 },
      { x: x2, y: y2 },
      { x: x1, y: y2 },
    ],
    floorMaterial,
    floorColor,
  });
}

function addOpeningAtWall(floor, x1, y1, x2, y2, type, t, opts = {}) {
  const wall = addWall(floor, x1, y1, x2, y2, opts.wallOpts || {});
  if (wall) {
    return addOpening(floor, wall.id, type, t, opts);
  }
  return null;
}

export function createMinimalist2StoryTemplate() {
  const project = createEmptyProject('Rumah Minimalis 2 Lantai', 2);
  project.roofStyle = 'hip';
  project.roofColor = '#543c32';
  project.wallHeight = 3.2;
  project.lightingMode = 'day';

  // ==================== LANTAI 1 ====================
  const f1 = getFloor(project, 1);

  // Ruangan Lantai 1 (x: 0..9, y: 0..9.6; Teras & Carport y: 9.6..13.6)
  pushRoom(f1, 'Kamar Tamu', 0, 0, 3.8, 3.6, 'wood', '#c49a6c');
  pushRoom(f1, 'Kamar Mandi', 3.8, 0, 5.6, 3.6, 'bathroom', '#cbd5e1');
  pushRoom(f1, 'Dapur', 5.6, 0, 9.0, 3.6, 'tile', '#ded8ce');
  pushRoom(f1, 'Ruang Tamu & Keluarga', 0, 3.6, 5.6, 9.6, 'tile', '#eae3d8');
  pushRoom(f1, 'Ruang Makan & Tangga', 5.6, 3.6, 9.0, 9.6, 'tile', '#e7e0d4');
  pushRoom(f1, 'Teras Depan', 0.4, 9.6, 5.6, 11.6, 'concrete', '#b0b8c1');
  pushRoom(f1, 'Carport', 5.6, 9.6, 9.0, 13.6, 'concrete', '#8d96a0');

  // Dinding luar Lantai 1 (putih hangat / cream)
  const extOpts = { thickness: 0.16, color: '#f5f2eb' };
  const intOpts = { thickness: 0.13, color: '#faf8f4' };

  // Belakang y=0
  addWall(f1, 0, 0, 3.8, 0, extOpts);
  addWall(f1, 3.8, 0, 5.6, 0, extOpts);
  addWall(f1, 5.6, 0, 9.0, 0, extOpts);
  // Kiri x=0
  addWall(f1, 0, 0, 0, 3.6, extOpts);
  addWall(f1, 0, 3.6, 0, 9.6, extOpts);
  // Kanan x=9
  addWall(f1, 9.0, 0, 9.0, 3.6, extOpts);
  addWall(f1, 9.0, 3.6, 9.0, 9.6, extOpts);
  // Depan y=9.6
  addWall(f1, 0, 9.6, 5.6, 9.6, extOpts);
  addWall(f1, 5.6, 9.6, 9.0, 9.6, extOpts);

  // Dinding dalam Lantai 1
  addWall(f1, 3.8, 0, 3.8, 3.6, intOpts);
  addWall(f1, 5.6, 0, 5.6, 3.6, intOpts);
  addWall(f1, 0, 3.6, 3.8, 3.6, intOpts);
  addWall(f1, 3.8, 3.6, 5.6, 3.6, intOpts);
  // Kolom kecil teras depan (estetika minimalis)
  addWall(f1, 0.4, 11.4, 0.62, 11.4, { thickness: 0.22, color: '#334155' });
  addWall(f1, 5.4, 11.4, 5.6, 11.4, { thickness: 0.22, color: '#334155' });

  // Bukaan Pintu & Jendela Lantai 1
  // Pintu utama ganda di depan Ruang Tamu
  addOpeningAtWall(f1, 0, 9.6, 5.6, 9.6, 'double-door', 0.56, { width: 1.65, height: 2.2 });
  // Jendela besar depan Ruang Tamu
  addOpeningAtWall(f1, 0, 9.6, 5.6, 9.6, 'window', 0.2, { width: 1.5, height: 1.5, sillHeight: 0.75 });
  // Jendela depan dekat carport/makan
  addOpeningAtWall(f1, 5.6, 9.6, 9.0, 9.6, 'window', 0.35, { width: 1.35, height: 1.35, sillHeight: 0.9 });
  // Jendela samping kiri Ruang Tamu
  addOpeningAtWall(f1, 0, 3.6, 0, 9.6, 'window', 0.5, { width: 2.0, height: 1.4, sillHeight: 0.85 });
  // Jendela Kamar Tamu (belakang)
  addOpeningAtWall(f1, 0, 0, 3.8, 0, 'window', 0.5, { width: 1.4, height: 1.25, sillHeight: 0.95 });
  // Jendela kecil Kamar Mandi Bawah (ventilasi atas)
  addOpeningAtWall(f1, 3.8, 0, 5.6, 0, 'window', 0.5, { width: 0.7, height: 0.55, sillHeight: 1.8 });
  // Jendela Dapur belakang
  addOpeningAtWall(f1, 5.6, 0, 9.0, 0, 'window', 0.52, { width: 1.5, height: 1.15, sillHeight: 1.1 });
  // Pintu Kamar Tamu
  addOpeningAtWall(f1, 0, 3.6, 3.8, 3.6, 'door', 0.8, { width: 0.9, height: 2.1, swing: 1 });
  // Pintu Kamar Mandi Bawah
  addOpeningAtWall(f1, 3.8, 3.6, 5.6, 3.6, 'door', 0.45, { width: 0.78, height: 2.05, swing: -1 });
  // Pintu samping dapur ke ruang makan / area tangga
  addOpeningAtWall(f1, 5.6, 0, 5.6, 3.6, 'door', 0.78, { width: 0.9, height: 2.1, open: true });

  // Tangga menuju Lantai 2 (naik dari y=8.55 ke y=4.55 di sisi kanan)
  addStair(f1, 8.15, 6.55, {
    width: 1.25,
    length: 4.0,
    rotation: -Math.PI / 2,
    steps: 16,
  });

  // Furnitur Lantai 1
  addFurniture(f1, 'sofa', 2.4, 6.0, { rotation: 0, color: '#475569' });
  addFurniture(f1, 'tv', 2.4, 8.4, { rotation: Math.PI, color: '#1e293b', height: 1.3 });
  addFurniture(f1, 'plant', 0.65, 8.9, { color: '#2f855a' });
  addFurniture(f1, 'plant', 4.9, 8.9, { color: '#2f855a' });
  addFurniture(f1, 'table', 6.1, 6.4, { rotation: Math.PI / 2, color: '#8b5a2b' });
  addFurniture(f1, 'chair', 5.3, 6.0, { rotation: Math.PI / 2 });
  addFurniture(f1, 'chair', 5.3, 6.8, { rotation: Math.PI / 2 });
  addFurniture(f1, 'chair', 6.9, 6.0, { rotation: -Math.PI / 2 });
  addFurniture(f1, 'chair', 6.9, 6.8, { rotation: -Math.PI / 2 });
  addFurniture(f1, 'kitchen', 7.3, 0.55, { rotation: 0, width: 2.6, color: '#334155' });
  addFurniture(f1, 'sink', 6.6, 0.52, { rotation: 0, width: 0.6, depth: 0.45, height: 0.92 });
  addFurniture(f1, 'bed', 1.45, 1.35, { rotation: 0, color: '#dbeafe' });
  addFurniture(f1, 'wardrobe', 3.35, 1.1, { rotation: -Math.PI / 2, color: '#8c6239' });
  addFurniture(f1, 'toilet', 4.35, 0.65, { rotation: 0 });
  addFurniture(f1, 'sink', 5.15, 0.55, { rotation: 0 });
  addFurniture(f1, 'car', 7.3, 11.7, { rotation: 0, color: '#2563eb' });

  // ==================== LANTAI 2 ====================
  const f2 = getFloor(project, 2);

  pushRoom(f2, 'Kamar Utama', 0, 0, 4.5, 3.6, 'wood', '#b98d5e');
  pushRoom(f2, 'KM Atas', 4.5, 0, 6.5, 3.6, 'bathroom', '#cbd5e1');
  pushRoom(f2, 'Ruang Kerja', 6.5, 0, 9.0, 3.6, 'wood', '#c79f72');
  pushRoom(f2, 'Kamar Anak', 0, 3.6, 4.5, 7.6, 'wood', '#c9a378');
  pushRoom(f2, 'Ruang Santai Atas', 4.5, 3.6, 9.0, 9.6, 'tile', '#e9e2d7');
  pushRoom(f2, 'Balkon Depan', 0, 7.6, 4.5, 9.6, 'concrete', '#aeb6bf');

  // Dinding luar Lantai 2
  addWall(f2, 0, 0, 4.5, 0, extOpts);
  addWall(f2, 4.5, 0, 6.5, 0, extOpts);
  addWall(f2, 6.5, 0, 9.0, 0, extOpts);
  addWall(f2, 0, 0, 0, 3.6, extOpts);
  addWall(f2, 0, 3.6, 0, 7.6, extOpts);
  addWall(f2, 9.0, 0, 9.0, 3.6, extOpts);
  addWall(f2, 9.0, 3.6, 9.0, 9.6, extOpts);
  addWall(f2, 4.5, 9.6, 9.0, 9.6, extOpts);
  // Dinding pemisah balkon & kamar anak
  addWall(f2, 0, 7.6, 4.5, 7.6, extOpts);
  // Railing balkon (dinding pendek 1.05m)
  const railOpts = { thickness: 0.12, height: 1.05, color: '#334155' };
  addWall(f2, 0, 7.6, 0, 9.6, railOpts);
  addWall(f2, 0, 9.6, 4.5, 9.6, railOpts);

  // Dinding dalam Lantai 2
  addWall(f2, 4.5, 0, 4.5, 3.6, intOpts);
  addWall(f2, 6.5, 0, 6.5, 3.6, intOpts);
  addWall(f2, 0, 3.6, 4.5, 3.6, intOpts);
  addWall(f2, 4.5, 3.6, 6.5, 3.6, intOpts);
  addWall(f2, 6.5, 3.6, 9.0, 3.6, intOpts);
  addWall(f2, 4.5, 3.6, 4.5, 7.6, intOpts);
  addWall(f2, 4.5, 7.6, 4.5, 9.6, intOpts);

  // Bukaan Pintu & Jendela Lantai 2
  addOpeningAtWall(f2, 0, 3.6, 4.5, 3.6, 'door', 0.84, { width: 0.9, height: 2.1, swing: 1 });
  addOpeningAtWall(f2, 4.5, 3.6, 6.5, 3.6, 'door', 0.5, { width: 0.78, height: 2.05, swing: -1 });
  addOpeningAtWall(f2, 6.5, 3.6, 9.0, 3.6, 'door', 0.42, { width: 0.88, height: 2.1, swing: 1 });
  addOpeningAtWall(f2, 4.5, 3.6, 4.5, 7.6, 'door', 0.25, { width: 0.9, height: 2.1, swing: 1 });
  // Pintu geser balkon dari Kamar Anak & dari Ruang Santai Atas
  addOpeningAtWall(f2, 0, 7.6, 4.5, 7.6, 'sliding-door', 0.5, { width: 1.9, height: 2.15 });
  addOpeningAtWall(f2, 4.5, 7.6, 4.5, 9.6, 'door', 0.5, { width: 0.88, height: 2.1 });
  // Jendela-jendela Lantai 2
  addOpeningAtWall(f2, 0, 0, 4.5, 0, 'window', 0.48, { width: 1.6, height: 1.3, sillHeight: 0.9 });
  addOpeningAtWall(f2, 4.5, 0, 6.5, 0, 'window', 0.5, { width: 0.7, height: 0.55, sillHeight: 1.8 });
  addOpeningAtWall(f2, 6.5, 0, 9.0, 0, 'window', 0.5, { width: 1.25, height: 1.25, sillHeight: 0.95 });
  addOpeningAtWall(f2, 0, 3.6, 0, 7.6, 'window', 0.5, { width: 1.5, height: 1.3, sillHeight: 0.9 });
  addOpeningAtWall(f2, 4.5, 9.6, 9.0, 9.6, 'window', 0.45, { width: 2.2, height: 1.45, sillHeight: 0.8 });

  // Furnitur Lantai 2
  addFurniture(f2, 'bed', 1.6, 1.35, { rotation: 0, width: 2.0, depth: 2.1, color: '#fef3c7' });
  addFurniture(f2, 'wardrobe', 3.9, 1.15, { rotation: -Math.PI / 2, color: '#785032' });
  addFurniture(f2, 'toilet', 5.05, 0.65, { rotation: 0 });
  addFurniture(f2, 'sink', 5.95, 0.55, { rotation: 0 });
  addFurniture(f2, 'table', 7.7, 1.25, { rotation: 0, width: 1.5, depth: 0.75, color: '#6b4423' });
  addFurniture(f2, 'chair', 7.7, 2.05, { rotation: Math.PI });
  addFurniture(f2, 'bed', 1.6, 5.5, { rotation: Math.PI / 2, width: 1.5, depth: 1.95, color: '#d1fae5' });
  addFurniture(f2, 'wardrobe', 3.95, 6.4, { rotation: -Math.PI / 2, width: 1.3, color: '#9a6b3e' });
  addFurniture(f2, 'sofa', 5.95, 7.2, { rotation: Math.PI / 2, width: 1.9, color: '#3b82f6' });
  addFurniture(f2, 'plant', 0.65, 9.0, { color: '#2f855a' });
  addFurniture(f2, 'plant', 3.9, 9.0, { color: '#2f855a' });

  return project;
}

export function createType45Template() {
  const project = createEmptyProject('Rumah Tipe 45 (1 Lantai)', 1);
  project.roofStyle = 'hip';
  project.roofColor = '#6b3e2e';
  project.wallHeight = 3.1;

  const f1 = getFloor(project, 1);
  pushRoom(f1, 'Kamar Tidur 1', 0, 0, 3.5, 3.0, 'wood', '#c49a6c');
  pushRoom(f1, 'Kamar Mandi', 3.5, 0, 5.0, 2.0, 'bathroom', '#cbd5e1');
  pushRoom(f1, 'Dapur', 5.0, 0, 7.5, 3.0, 'tile', '#ded8ce');
  pushRoom(f1, 'Kamar Tidur 2', 0, 3.0, 3.5, 6.0, 'wood', '#c49a6c');
  pushRoom(f1, 'Ruang Tamu & Keluarga', 3.5, 2.0, 7.5, 6.0, 'tile', '#eae3d8');
  pushRoom(f1, 'Teras Depan', 3.5, 6.0, 7.5, 7.6, 'concrete', '#adb5bd');
  pushRoom(f1, 'Taman Depan', 0, 6.0, 3.5, 7.6, 'grass', '#689f4e');

  const ext = { thickness: 0.15, color: '#f8f5ef' };
  const inn = { thickness: 0.12, color: '#fbfaf7' };

  addWall(f1, 0, 0, 3.5, 0, ext);
  addWall(f1, 3.5, 0, 5.0, 0, ext);
  addWall(f1, 5.0, 0, 7.5, 0, ext);
  addWall(f1, 0, 0, 0, 3.0, ext);
  addWall(f1, 0, 3.0, 0, 6.0, ext);
  addWall(f1, 7.5, 0, 7.5, 3.0, ext);
  addWall(f1, 7.5, 3.0, 7.5, 6.0, ext);
  addWall(f1, 0, 6.0, 3.5, 6.0, ext);
  addWall(f1, 3.5, 6.0, 7.5, 6.0, ext);

  // Tiang teras depan bergaya minimalis
  addWall(f1, 3.55, 7.4, 3.77, 7.4, { thickness: 0.22, height: 3.1, color: '#334155' });
  addWall(f1, 7.25, 7.4, 7.47, 7.4, { thickness: 0.22, height: 3.1, color: '#334155' });

  addWall(f1, 3.5, 0, 3.5, 2.0, inn);
  addWall(f1, 3.5, 2.0, 3.5, 3.0, inn);
  addWall(f1, 3.5, 3.0, 3.5, 6.0, inn);
  addWall(f1, 5.0, 0, 5.0, 2.0, inn);
  addWall(f1, 0, 3.0, 3.5, 3.0, inn);
  addWall(f1, 3.5, 2.0, 5.0, 2.0, inn);

  addOpeningAtWall(f1, 3.5, 6.0, 7.5, 6.0, 'double-door', 0.34, { width: 1.45, height: 2.15 });
  addOpeningAtWall(f1, 3.5, 6.0, 7.5, 6.0, 'window', 0.76, { width: 1.35, height: 1.35, sillHeight: 0.85 });
  addOpeningAtWall(f1, 0, 6.0, 3.5, 6.0, 'window', 0.5, { width: 1.55, height: 1.35, sillHeight: 0.85 });
  addOpeningAtWall(f1, 0, 0, 3.5, 0, 'window', 0.5, { width: 1.3, height: 1.25, sillHeight: 0.95 });
  addOpeningAtWall(f1, 5.0, 0, 7.5, 0, 'window', 0.5, { width: 1.2, height: 1.15, sillHeight: 1.05 });
  addOpeningAtWall(f1, 3.5, 2.0, 3.5, 3.0, 'door', 0.5, { width: 0.82, height: 2.05 });
  addOpeningAtWall(f1, 3.5, 3.0, 3.5, 6.0, 'door', 0.22, { width: 0.85, height: 2.05 });
  addOpeningAtWall(f1, 3.5, 2.0, 5.0, 2.0, 'door', 0.5, { width: 0.75, height: 2.0 });

  addFurniture(f1, 'bed', 1.4, 1.35, { rotation: 0, width: 1.6, depth: 1.95, color: '#60a5fa' });
  addFurniture(f1, 'wardrobe', 3.1, 1.15, { rotation: -Math.PI / 2, width: 1.3, color: '#8c6239' });
  addFurniture(f1, 'bed', 1.4, 4.65, { rotation: 0, width: 1.6, depth: 1.95, color: '#f472b6' });
  addFurniture(f1, 'sofa', 6.4, 4.2, { rotation: -Math.PI / 2, width: 1.9, color: '#475569' });
  addFurniture(f1, 'tv', 4.15, 4.2, { rotation: Math.PI / 2, width: 1.5 });
  addFurniture(f1, 'table', 5.4, 4.2, { rotation: Math.PI / 2, width: 1.1, depth: 0.6, height: 0.45, color: '#8b5a2b' });
  addFurniture(f1, 'kitchen', 6.25, 0.5, { width: 2.2 });
  addFurniture(f1, 'toilet', 4.15, 0.6);
  addFurniture(f1, 'sink', 4.65, 1.55, { rotation: Math.PI });
  addFurniture(f1, 'plant', 3.95, 7.05);
  addFurniture(f1, 'plant', 1.1, 6.75);
  addFurniture(f1, 'plant', 2.4, 6.85);

  return project;
}

export function createBlankTemplate(maxFloors = 1) {
  const label = maxFloors === 2 ? 'Denah Kosong (2 Lantai)' : 'Denah Kosong (1 Lantai)';
  const project = createEmptyProject(label, maxFloors);
  project.roofStyle = 'hip';
  project.wallHeight = 3.2;
  return project;
}

export const TEMPLATES = [
  { id: 'tipe45', label: '🏠 Rumah Tipe 45 (1 Lantai)', floors: 1, create: createType45Template },
  { id: 'kosong1', label: '📐 Denah Kosong (1 Lantai)', floors: 1, create: () => createBlankTemplate(1) },
  { id: 'minimalis2', label: '🏢 Rumah Minimalis (2 Lantai)', floors: 2, create: createMinimalist2StoryTemplate },
  { id: 'kosong2', label: '📐 Denah Kosong (2 Lantai)', floors: 2, create: () => createBlankTemplate(2) },
];
