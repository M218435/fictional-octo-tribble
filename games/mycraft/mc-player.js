/* MyCraft · JS port — first-person player physics, collision, DDA raycast.
 * Ported from player.py. */
(function (global) {
  "use strict";
  var MC = global.MC || (global.MC = {});
  var B = MC.blocks;

  var PLAYER_WIDTH = 0.60, PLAYER_HEIGHT = 1.80, EYE_HEIGHT = 1.62, EPS = 0.0015;
  var TAU = Math.PI * 2;

  function Player(world, x, y, z, yaw) {
    this.world = world;
    this.pos = [x, y, z];
    this.vel = [0, 0, 0];
    this.yaw = yaw || 0;
    this.pitch = -0.08;
    this.onGround = false;
    this.flying = false;
    this.inWater = false;
    this.spawn = [x, y, z, yaw || 0];
  }

  Player.prototype.eye = function () {
    return [this.pos[0], this.pos[1] + EYE_HEIGHT, this.pos[2]];
  };

  Player.prototype.direction = function () {
    var cp = Math.cos(this.pitch);
    return [Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp];
  };

  Player.prototype.applyLook = function (dx, dy, sensitivity) {
    sensitivity = sensitivity || 0.0022;
    this.yaw += dx * sensitivity;
    this.pitch -= dy * sensitivity;
    var limit = Math.PI / 180 * 89.0;
    this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
    this.yaw = Math.remainder(this.yaw, TAU);
  };

  Player.prototype.eyeInWater = function () {
    var e = this.eye();
    return this.world.getBlock(Math.floor(e[0]), Math.floor(e[1]), Math.floor(e[2])) === B.WATER;
  };

  Player.prototype.feetInWater = function () {
    return this.world.getBlock(
      Math.floor(this.pos[0]), Math.floor(this.pos[1] + 0.25), Math.floor(this.pos[2])) === B.WATER;
  };

  Player.prototype.respawn = function () {
    var s = this.spawn;
    this.pos = [s[0], s[1], s[2]];
    this.vel = [0, 0, 0];
    this.yaw = s[3]; this.pitch = -0.08; this.flying = false;
  };

  Player.prototype.update = function (dt, input) {
    input = input || {};
    var sinY = Math.sin(this.yaw), cosY = Math.cos(this.yaw);
    var fx = sinY, fz = -cosY, rx = cosY, rz = sinY;
    var wx = (input.forward ? 1 : 0) - (input.back ? 1 : 0);
    var wz = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    var wishX = fx * wx + rx * wz, wishZ = fz * wx + rz * wz;
    var wishLen = Math.hypot(wishX, wishZ);
    if (wishLen > 1e-5) { wishX /= wishLen; wishZ /= wishLen; }

    this.inWater = this.feetInWater();

    if (this.flying) {
      var speed = input.sprint ? 12.0 : 8.0;
      var txx = wishX * speed, tzz = wishZ * speed;
      var factor = 1 - Math.exp(-10 * dt);
      this.vel[0] += (txx - this.vel[0]) * factor;
      this.vel[2] += (tzz - this.vel[2]) * factor;
      var vertical = (input.jump ? 1 : 0) - (input.descend ? 1 : 0);
      this.vel[1] = vertical * speed;
      this.onGround = false;
    } else {
      var spd, gravity, accel;
      if (this.inWater) { spd = input.sprint ? 4.8 : 3.4; gravity = 9.0; accel = 8.0; }
      else { spd = input.sprint ? 7.2 : 4.7; gravity = 27.0; accel = this.onGround ? 16.0 : 5.0; }
      var tx2 = wishX * spd, tz2 = wishZ * spd;
      var f2 = 1 - Math.exp(-accel * dt);
      this.vel[0] += (tx2 - this.vel[0]) * f2;
      this.vel[2] += (tz2 - this.vel[2]) * f2;

      if (this.inWater) {
        this.vel[1] -= gravity * dt;
        this.vel[1] = Math.max(this.vel[1], -4.0);
        if (input.jump) this.vel[1] = 4.4;
      } else {
        this.vel[1] -= gravity * dt;
        this.vel[1] = Math.max(this.vel[1], -48.0);
        if (input.jump && this.onGround) { this.vel[1] = 8.4; this.onGround = false; }
      }
    }

    this._moveHorizontal(0, this.vel[0] * dt);
    this._moveHorizontal(2, this.vel[2] * dt);

    this.onGround = false;
    this._moveAxis(1, this.vel[1] * dt);

    if (this.pos[1] < -24.0) this.respawn();
  };

  Player.prototype._collides = function (p) {
    p = p || this.pos;
    var half = PLAYER_WIDTH * 0.5;
    var minX = Math.floor(p[0] - half + EPS), maxX = Math.floor(p[0] + half - EPS);
    var minY = Math.floor(p[1] + EPS), maxY = Math.floor(p[1] + PLAYER_HEIGHT - EPS);
    var minZ = Math.floor(p[2] - half + EPS), maxZ = Math.floor(p[2] + half - EPS);
    var get = this.world.getBlock, solid = B.SOLID;
    for (var bx = minX; bx <= maxX; bx++)
      for (var by = minY; by <= maxY; by++)
        for (var bz = minZ; bz <= maxZ; bz++)
          if (solid[get(bx, by, bz)]) return true;
    return false;
  };

  Player.prototype._moveAxis = function (axis, delta) {
    if (Math.abs(delta) < 1e-9) return false;
    var steps = Math.max(1, Math.ceil(Math.abs(delta) / 0.02));
    var inc = delta / steps;
    for (var s = 0; s < steps; s++) {
      var old = this.pos[axis];
      this.pos[axis] += inc;
      if (this._collides()) {
        this.pos[axis] = old;
        if (axis === 1) { if (inc < 0) this.onGround = true; this.vel[1] = 0; }
        return true;
      }
    }
    return false;
  };

  Player.prototype._moveHorizontal = function (axis, delta) {
    if (Math.abs(delta) < 1e-9) return;
    var old = this.pos[axis];
    var blocked = this._moveAxis(axis, delta);
    if (!blocked) return;
    this.pos[axis] = old;
    if (this.onGround && !this.flying && !this.inWater && this._tryStep(axis, delta)) return;
    this.vel[axis] = 0;
  };

  Player.prototype._tryStep = function (axis, delta) {
    var old = this.pos.slice();
    this.pos[1] += 1.02;
    if (this._collides()) { this.pos = old; return false; }
    var start = this.pos[axis];
    var blocked = this._moveAxis(axis, delta);
    if (!blocked && Math.abs(this.pos[axis] - start) > 1e-5) return true;
    this.pos = old;
    return false;
  };

  Player.prototype.intersectsBlock = function (bx, by, bz) {
    var half = PLAYER_WIDTH * 0.5, p = this.pos;
    return (p[0] + half > bx && p[0] - half < bx + 1 &&
            p[1] + PLAYER_HEIGHT > by && p[1] < by + 1 &&
            p[2] + half > bz && p[2] - half < bz + 1);
  };

  Player.prototype.raycast = function (maxDistance) {
    maxDistance = maxDistance || 7.0;
    var e = this.eye(), ox = e[0], oy = e[1], oz = e[2];
    var d = this.direction(), dx = d[0], dy = d[1], dz = d[2];
    var x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);

    var stepX = Math.abs(dx) < 1e-9 ? 0 : (dx > 0 ? 1 : -1);
    var stepY = Math.abs(dy) < 1e-9 ? 0 : (dy > 0 ? 1 : -1);
    var stepZ = Math.abs(dz) < 1e-9 ? 0 : (dz > 0 ? 1 : -1);

    var tDeltaX = stepX === 0 ? Infinity : Math.abs(1 / dx);
    var tDeltaY = stepY === 0 ? Infinity : Math.abs(1 / dy);
    var tDeltaZ = stepZ === 0 ? Infinity : Math.abs(1 / dz);

    var tMaxX, tMaxY, tMaxZ;
    tMaxX = stepX > 0 ? (x + 1 - ox) / dx : stepX < 0 ? (ox - x) / -dx : Infinity;
    tMaxY = stepY > 0 ? (y + 1 - oy) / dy : stepY < 0 ? (oy - y) / -dy : Infinity;
    tMaxZ = stepZ > 0 ? (z + 1 - oz) / dz : stepZ < 0 ? (oz - z) / -dz : Infinity;

    var normal = [0, 0, 0], travelled = 0, world = this.world;
    while (travelled <= maxDistance) {
      var block = world.getBlock(x, y, z);
      if (block !== B.AIR && block !== B.WATER) return [[x, y, z], normal, travelled];
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX; travelled = tMaxX; tMaxX += tDeltaX; normal = [-stepX, 0, 0];
      } else if (tMaxY < tMaxZ) {
        y += stepY; travelled = tMaxY; tMaxY += tDeltaY; normal = [0, -stepY, 0];
      } else {
        z += stepZ; travelled = tMaxZ; tMaxZ += tDeltaZ; normal = [0, 0, -stepZ];
      }
    }
    return null;
  };

  MC.player = { Player: Player, WIDTH: PLAYER_WIDTH, HEIGHT: PLAYER_HEIGHT, EYE: EYE_HEIGHT };
})(window);
