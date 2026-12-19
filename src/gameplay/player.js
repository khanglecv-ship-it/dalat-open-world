import * as THREE from 'three';
import { makeHuman, animateHuman } from './avatar.js';

// On-foot controller: first/third person, eye height 1.62 m, walk 1.4 m/s, run 4.2 m/s, step-up 0.5 m,
// gravity, head bob, camera collision against terrain/buildings in 3rd person.
// Look: pointer lock when available, otherwise drag-to-look (Claude browser pane refuses pointer lock).
export class Player {
  constructor(scene, camera, phys, input) {
    this.scene = scene; this.camera = camera; this.phys = phys; this.input = input;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.yaw = 0; this.pitch = 0;
    this.eye = 1.62; this.radius = 0.3; this.onGround = true; this.mode = 'fp'; this.bob = 0;
    this.avatar = makeHuman({ shirt: 0x5b6b4a, jacket: 0x3a4652 }); scene.add(this.avatar);
    this.camDist = 4.2; this.active = true; this.speedNow = 0;
  }
  place(x, z, yaw = 0, y = undefined) {
    // never start inside a collider (teleports / QA poses / spawns landed in walls): push out like a normal step
    if (y === undefined) for (let k = 0; k < 4; k++) { const c = this.phys.collide(x, z, this.radius + 0.05, this.phys.ground(x, z, 1e9).y); if (!c) break; x = c[0]; z = c[1]; }
    const g = this.phys.ground(x, z, y ?? 1e9);
    this.pos.set(x, y ?? g.y, z); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = 0;
  }
  update(dt) {
    const inp = this.input;
    this.avatar.visible = this.active && this.mode === 'tp';
    if (!this.active) return;
    this.yaw -= inp.lookDX * 0.0024; this.pitch -= inp.lookDY * 0.0022;
    this.yaw -= inp.axis('turn') * dt * 1.8;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
    const run = inp.down('ShiftLeft') || inp.down('ShiftRight');
    const sp = inp.fly ? (run ? 60 : 15) : run ? 4.2 : 1.6;
    const f = inp.axis('fwd'), s = inp.axis('side');
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    let mx = (fx * f + rx * s), mz = (fz * f + rz * s); const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
    const accel = inp.fly ? 0 : this.onGround ? 12 : 2;
    this.vel.x += (mx * sp - this.vel.x) * Math.min(1, accel * dt);
    this.vel.z += (mz * sp - this.vel.z) * Math.min(1, accel * dt);
    if (inp.fly) {
      // free flight: W/S move along the view direction (pitch included), A/D strafe, Space/E up, C/Q down,
      // Shift = fast, mouse wheel = speed multiplier. Velocity is smoothed so the camera glides.
      const fsp = (run ? 70 : 18) * (inp.flySpeed || 1);
      const cp = Math.cos(this.pitch), spP = Math.sin(this.pitch);
      const up = (inp.down('Space') || inp.down('KeyE') ? 1 : 0) - (inp.down('KeyC') || inp.down('KeyQ') ? 1 : 0);
      const tx = (fx * cp * f + rx * s) * fsp, tz = (fz * cp * f + rz * s) * fsp, ty = (spP * f + up) * fsp;
      const k = Math.min(1, 5 * dt);
      this.vel.x += (tx - this.vel.x) * k; this.vel.z += (tz - this.vel.z) * k; this.vel.y += (ty - this.vel.y) * k;
      this.pos.addScaledVector(this.vel, dt);
      this.onGround = false;
      const g = this.phys.ground(this.pos.x, this.pos.z); this.pos.y = Math.max(this.pos.y, g.y);
    } else {
      this.vel.y -= 9.81 * dt;
      if (this.onGround && inp.pressed('Space')) { this.vel.y = 3.6; this.onGround = false; }
      // horizontal move with collision (sub-stepped)
      const steps = Math.ceil(Math.hypot(this.vel.x, this.vel.z) * dt / 0.25) || 1;
      for (let i = 0; i < steps; i++) {
        let nx = this.pos.x + this.vel.x * dt / steps, nz = this.pos.z + this.vel.z * dt / steps;
        const g1 = this.phys.ground(nx, nz, this.pos.y);
        if (g1.y - this.pos.y > 0.55 && this.onGround) { nx = this.pos.x; nz = this.pos.z; } // too steep / wall
        const c = this.phys.collide(nx, nz, this.radius, this.pos.y);
        if (c) { nx = c[0]; nz = c[1]; }
        this.pos.x = nx; this.pos.z = nz;
      }
      this.pos.y += this.vel.y * dt;
      const g = this.phys.ground(this.pos.x, this.pos.z, this.pos.y + 0.05);
      if (this.pos.y <= g.y + 0.02 || (this.onGround && this.pos.y - g.y < 0.45 && this.vel.y <= 0)) {
        // snap down slopes/stairs, smooth step-up
        this.pos.y = this.onGround && g.y > this.pos.y ? this.pos.y + (g.y - this.pos.y) * Math.min(1, dt * 18) : g.y;
        if (Math.abs(this.pos.y - g.y) < 0.6 && g.y > this.pos.y) this.pos.y = Math.max(this.pos.y, g.y - 0.2);
        this.vel.y = Math.max(0, this.vel.y); this.onGround = true;
      } else this.onGround = false;
      this.groundSrc = g.src;
    }
    this.speedNow = Math.hypot(this.vel.x, this.vel.z);
    this.bob += this.speedNow * dt * 2.1;
    // avatar
    this.avatar.position.copy(this.pos); this.avatar.rotation.y = this.yaw;
    animateHuman(this.avatar, this.speedNow, dt);
  }
  updateCamera(dt) {
    const cam = this.camera;
    if (this.mode === 'fp') {
      const bobY = this.onGround ? Math.sin(this.bob * 2) * 0.035 * Math.min(this.speedNow / 2, 1.5) : 0;
      const bobX = this.onGround ? Math.cos(this.bob) * 0.025 * Math.min(this.speedNow / 2, 1.5) : 0;
      cam.position.set(this.pos.x + Math.cos(this.yaw) * bobX, this.pos.y + this.eye + bobY, this.pos.z - Math.sin(this.yaw) * bobX);
      cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    } else {
      const head = new THREE.Vector3(this.pos.x, this.pos.y + 1.55, this.pos.z);
      const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), -Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
      // camera collision: march back until blocked by building or terrain
      let d = this.camDist;
      for (let t = 0.5; t <= this.camDist; t += 0.25) {
        const p = head.clone().addScaledVector(dir, t);
        if (p.y < this.phys.hf.height(p.x, p.z) + 0.3 || this.phys.collide(p.x, p.z, 0.2, p.y)) { d = Math.max(0.6, t - 0.3); break; }
      }
      cam.position.copy(head).addScaledVector(dir, d).add(new THREE.Vector3(Math.cos(this.yaw) * 0.45, 0.15, -Math.sin(this.yaw) * 0.45));
      cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    }
  }
}
