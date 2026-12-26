// Mode Berjalan (First-Person Walkthrough) untuk Laptop (WASD + Mouse) & HP Android (Joystick + Touch Look)
import {
  getFloor,
  getWallEndpoints,
  getCollisionSegments,
  getFloorElevation,
  getFloorStepHeight,
  getWalkStartPosition,
  clamp,
  hasFloor2Content,
} from './model.js?v=20261226c';

export class WalkthroughController {
  constructor(viewer3d, ui, callbacks = {}) {
    this.viewer = viewer3d;
    this.ui = ui; // { hud, joystickBase, joystickKnob, doorBtn, doorLabel, floorLabel, lockBtn, minimap, f1Btn, f2Btn }
    this.callbacks = callbacks;

    this.active = false;
    this.project = null;
    this.pos = { x: 4.5, y: 0, z: 13 };
    this.eyeHeight = 1.62;
    this.yaw = 0; // 0 menghadap -Z (ke dalam rumah)
    this.pitch = 0;
    this.currentFloor = 1;
    this.targetGroundY = 0;
    this.groundY = 0;
    this.bobPhase = 0;
    this.onStair = false;

    this.keys = new Set();
    this.joyInput = { x: 0, y: 0 };
    this.joyPointerId = null;
    this.lookPointerId = null;
    this.lookPrev = null;
    this.nearDoor = null;

    this.collisionSegs = [];
    this.collisionDirty = true;

    this.bindEvents();
  }

  enter(project) {
    this.project = project;
    this.active = true;
    const start = getWalkStartPosition(project);
    this.pos.x = start.x;
    this.pos.z = start.y;
    this.yaw = start.yaw || 0;
    this.pitch = 0.02;
    this.currentFloor = start.floor || 1;
    this.groundY = getFloorElevation(project, this.currentFloor);
    this.targetGroundY = this.groundY;
    this.collisionDirty = true;

    this.viewer.setVisibleFloorMode('all');
    this.viewer.setShowRoof(true);
    this.viewer.setWalkthroughActive(true);
    this.viewer.setExternalUpdate((dt) => this.update(dt));
    this.viewer.camera.rotation.order = 'YXZ';

    this.ui.hud.classList.remove('hidden');
    this.updateFloorIndicator();
    this.syncCamera();
  }

  exit() {
    this.active = false;
    this.keys.clear();
    this.joyInput = { x: 0, y: 0 };
    this.joyPointerId = null;
    this.lookPointerId = null;
    this.resetJoystickKnob();
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.viewer.setExternalUpdate(null);
    this.viewer.setWalkthroughActive(false);
    this.ui.hud.classList.add('hidden');
  }

  refreshCollision() {
    this.collisionDirty = true;
  }

  goToFloor(floorNum) {
    if (!this.project) return;
    if (floorNum === 2 && !hasFloor2Content(this.project)) {
      this.callbacks.onToast?.('Lantai 2 belum memiliki ruangan/dinding');
      return;
    }
    this.currentFloor = floorNum === 2 ? 2 : 1;
    this.groundY = getFloorElevation(this.project, this.currentFloor);
    this.targetGroundY = this.groundY;

    // Pindahkan dekat area tangga agar pengguna tidak terjebak di dinding saat pindah lantai
    const f1 = getFloor(this.project, 1);
    if (f1.stairs.length > 0) {
      const st = f1.stairs[0];
      const sign = this.currentFloor === 2 ? 1 : -1;
      const offset = st.length / 2 + 0.55;
      this.pos.x = st.x + Math.cos(st.rotation) * offset * sign;
      this.pos.z = st.y + Math.sin(st.rotation) * offset * sign;
    }
    this.collisionDirty = true;
    this.updateFloorIndicator();
    this.callbacks.onToast?.(`Berada di Lantai ${this.currentFloor}`);
  }

  updateFloorIndicator() {
    if (this.ui.floorLabel) this.ui.floorLabel.textContent = `Lantai ${this.currentFloor}`;
    const has2 = this.project && hasFloor2Content(this.project);
    this.ui.f1Btn?.classList.toggle('active', this.currentFloor === 1);
    this.ui.f2Btn?.classList.toggle('active', this.currentFloor === 2);
    if (this.ui.f2Btn) this.ui.f2Btn.classList.toggle('hidden', !has2);
  }

  toggleNearestDoor() {
    if (!this.nearDoor) return;
    this.viewer.toggleDoor(this.nearDoor);
    this.collisionDirty = true;
  }

  requestPointerLock() {
    this.viewer.renderer.domElement.requestPointerLock?.();
  }

  resetJoystickKnob() {
    if (this.ui.joystickKnob) {
      this.ui.joystickKnob.style.transform = 'translate(0px, 0px)';
    }
  }

  bindEvents() {
    this.onKeyDown = (e) => {
      if (!this.active) return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.add(e.code);
      if (e.code === 'KeyE') {
        this.toggleNearestDoor();
      } else if (e.code === 'Digit1') {
        this.goToFloor(1);
      } else if (e.code === 'Digit2') {
        this.goToFloor(2);
      }
    };

    this.onKeyUp = (e) => {
      this.keys.delete(e.code);
    };

    // Mouse look saat Pointer Lock aktif
    this.onMouseMove = (e) => {
      if (!this.active) return;
      if (document.pointerLockElement === this.viewer.renderer.domElement) {
        const sens = 0.0022;
        this.yaw -= e.movementX * sens;
        this.pitch = clamp(this.pitch - e.movementY * sens, -1.25, 1.25);
      }
    };

    // Touch-drag / Mouse-drag look (bekerja baik di Android & tanpa pointer lock di laptop)
    const canvas = this.viewer.renderer.domElement;
    this.onLookDown = (e) => {
      if (!this.active) return;
      if (document.pointerLockElement === canvas) return;
      if (this.lookPointerId !== null) return;
      this.lookPointerId = e.pointerId;
      this.lookPrev = { x: e.clientX, y: e.clientY };
    };
    this.onLookMove = (e) => {
      if (!this.active || e.pointerId !== this.lookPointerId || !this.lookPrev) return;
      const dx = e.clientX - this.lookPrev.x;
      const dy = e.clientY - this.lookPrev.y;
      this.lookPrev = { x: e.clientX, y: e.clientY };
      const sens = e.pointerType === 'touch' ? 0.0055 : 0.0042;
      this.yaw -= dx * sens;
      this.pitch = clamp(this.pitch - dy * sens, -1.25, 1.25);
    };
    this.onLookUp = (e) => {
      if (e.pointerId === this.lookPointerId) {
        this.lookPointerId = null;
        this.lookPrev = null;
      }
    };

    // Virtual Joystick (HP Android / Layar Sentuh)
    const jBase = this.ui.joystickBase;
    if (jBase) {
      jBase.style.touchAction = 'none';
      const updateJoy = (e) => {
        const rect = jBase.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const maxR = rect.width * 0.36;
        let dx = e.clientX - cx;
        let dy = e.clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxR) {
          dx = (dx / dist) * maxR;
          dy = (dy / dist) * maxR;
        }
        this.joyInput.x = dx / maxR;
        this.joyInput.y = dy / maxR;
        if (this.ui.joystickKnob) {
          this.ui.joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
        }
      };

      jBase.addEventListener('pointerdown', (e) => {
        if (!this.active) return;
        e.stopPropagation();
        jBase.setPointerCapture?.(e.pointerId);
        this.joyPointerId = e.pointerId;
        updateJoy(e);
      });
      jBase.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this.joyPointerId) return;
        e.stopPropagation();
        updateJoy(e);
      });
      const stopJoy = (e) => {
        if (e.pointerId !== this.joyPointerId) return;
        this.joyPointerId = null;
        this.joyInput.x = 0;
        this.joyInput.y = 0;
        this.resetJoystickKnob();
      };
      jBase.addEventListener('pointerup', stopJoy);
      jBase.addEventListener('pointercancel', stopJoy);
    }

    this.ui.doorBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleNearestDoor();
    });
    this.ui.lockBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.requestPointerLock();
    });
    this.ui.f1Btn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.goToFloor(1);
    });
    this.ui.f2Btn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.goToFloor(2);
    });

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    canvas.addEventListener('pointerdown', this.onLookDown);
    window.addEventListener('pointermove', this.onLookMove);
    window.addEventListener('pointerup', this.onLookUp);
    window.addEventListener('pointercancel', this.onLookUp);
  }

  resolveCollisions(nx, nz, radius = 0.28) {
    if (this.collisionDirty) {
      this.collisionSegs = getCollisionSegments(this.project, this.currentFloor);
      this.collisionDirty = false;
    }
    let x = nx;
    let z = nz;
    // Jangan blokir di tengah tangga saat naik/turun antar lantai
    if (this.onStair) return { x, z };

    for (let iter = 0; iter < 3; iter++) {
      for (const seg of this.collisionSegs) {
        const dx = seg.x2 - seg.x1;
        const dz = seg.y2 - seg.y1;
        const lenSq = dx * dx + dz * dz;
        const t = lenSq < 1e-8 ? 0 : clamp(((x - seg.x1) * dx + (z - seg.y1) * dz) / lenSq, 0, 1);
        const cx = seg.x1 + t * dx;
        const cz = seg.y1 + t * dz;
        const ox = x - cx;
        const oz = z - cz;
        const dist = Math.hypot(ox, oz);
        const minDist = radius + (seg.radius || 0.08);
        if (dist < minDist && dist > 1e-6) {
          const push = minDist - dist;
          x += (ox / dist) * push;
          z += (oz / dist) * push;
        }
      }
    }
    return { x, z };
  }

  updateStairElevation() {
    if (!hasFloor2Content(this.project)) {
      this.onStair = false;
      this.targetGroundY = 0;
      if (this.currentFloor !== 1) {
        this.currentFloor = 1;
        this.collisionDirty = true;
        this.updateFloorIndicator();
      }
      return;
    }
    const f1 = getFloor(this.project, 1);
    const stepH = getFloorStepHeight(this.project);
    let hitStair = false;

    for (const st of f1.stairs) {
      const dx = this.pos.x - st.x;
      const dz = this.pos.z - st.y;
      const c = Math.cos(-st.rotation);
      const s = Math.sin(-st.rotation);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;

      if (Math.abs(lx) <= st.length / 2 + 0.12 && Math.abs(lz) <= st.width / 2 + 0.08) {
        hitStair = true;
        const u = clamp((lx + st.length / 2) / st.length, 0, 1);
        this.targetGroundY = u * stepH;
        const newFloor = u >= 0.72 ? 2 : 1;
        if (newFloor !== this.currentFloor) {
          this.currentFloor = newFloor;
          this.collisionDirty = true;
          this.updateFloorIndicator();
        }
        break;
      }
    }

    this.onStair = hitStair;
    if (!hitStair) {
      this.targetGroundY = getFloorElevation(this.project, this.currentFloor);
    }
  }

  update(dt) {
    if (!this.active || !this.project) return;

    // Input gerak dari keyboard + joystick
    let moveFwd = this.joyInput.y < -0.05 || this.joyInput.y > 0.05 ? -this.joyInput.y : 0;
    let moveRight = this.joyInput.x < -0.05 || this.joyInput.x > 0.05 ? this.joyInput.x : 0;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveFwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveFwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;

    const len = Math.hypot(moveFwd, moveRight);
    if (len > 1) {
      moveFwd /= len;
      moveRight /= len;
    }

    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const speed = sprint ? 5.2 : 3.1;

    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    const vx = (fwdX * moveFwd + rightX * moveRight) * speed;
    const vz = (fwdZ * moveFwd + rightZ * moveRight) * speed;

    if (Math.hypot(vx, vz) > 0.01) {
      const next = this.resolveCollisions(this.pos.x + vx * dt, this.pos.z + vz * dt);
      this.pos.x = next.x;
      this.pos.z = next.z;
      this.bobPhase += dt * (sprint ? 12 : 8.5);
    }

    this.updateStairElevation();
    this.groundY += (this.targetGroundY - this.groundY) * Math.min(1, dt * 10);

    // Deteksi pintu terdekat untuk tombol interaktif buka/tutup
    this.nearDoor = this.viewer.getDoorNear(this.pos.x, this.pos.z, this.currentFloor, 2.5);
    if (this.ui.doorBtn) {
      if (this.nearDoor) {
        this.ui.doorBtn.classList.remove('hidden');
        if (this.ui.doorLabel) {
          this.ui.doorLabel.textContent = this.nearDoor.opening.open ? 'Tutup Pintu (E)' : 'Buka Pintu (E)';
        }
      } else {
        this.ui.doorBtn.classList.add('hidden');
      }
    }

    this.syncCamera(Math.hypot(vx, vz) > 0.2);
    this.drawMinimap();
  }

  syncCamera(moving = false) {
    const bob = moving ? Math.sin(this.bobPhase) * 0.032 : 0;
    this.viewer.camera.position.set(this.pos.x, this.groundY + this.eyeHeight + bob, this.pos.z);
    this.viewer.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  drawMinimap() {
    const canvas = this.ui.minimap;
    if (!canvas || !this.project) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fillRect(0, 0, w, h);

    const floor = getFloor(this.project, this.currentFloor);
    const scale = 7.2;
    const toMX = (wx) => w / 2 + (wx - this.pos.x) * scale;
    const toMY = (wz) => h / 2 + (wz - this.pos.z) * scale;

    // Lantai ruangan
    for (const r of floor.rooms) {
      ctx.beginPath();
      r.points.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(toMX(p.x), toMY(p.y));
        else ctx.lineTo(toMX(p.x), toMY(p.y));
      });
      ctx.closePath();
      ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.fill();
    }

    // Dinding
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    for (const wall of floor.walls) {
      const ep = getWallEndpoints(floor, wall);
      if (!ep) continue;
      ctx.beginPath();
      ctx.moveTo(toMX(ep.a.x), toMY(ep.a.y));
      ctx.lineTo(toMX(ep.b.x), toMY(ep.b.y));
      ctx.stroke();
    }

    // Tangga (hanya jika mode 2 lantai aktif)
    if (hasFloor2Content(this.project)) {
      const f1 = getFloor(this.project, 1);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.55)';
      for (const st of f1.stairs) {
        ctx.fillRect(toMX(st.x) - 5, toMY(st.y) - 9, 10, 18);
      }
    }

    // Arah pandang pemain (cone)
    const dirX = -Math.sin(this.yaw);
    const dirZ = -Math.cos(this.yaw);
    const angle = Math.atan2(dirZ, dirX);
    ctx.beginPath();
    ctx.moveTo(w / 2, h / 2);
    ctx.arc(w / 2, h / 2, 18, angle - 0.55, angle + 0.55);
    ctx.closePath();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.fill();

    // Titik pemain
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = '#38bdf8';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  destroy() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    const canvas = this.viewer.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onLookDown);
    window.removeEventListener('pointermove', this.onLookMove);
    window.removeEventListener('pointerup', this.onLookUp);
    window.removeEventListener('pointercancel', this.onLookUp);
  }
}
