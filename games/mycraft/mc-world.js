/* MyCraft · JS port — chunk storage, procedural terrain / caves / ores / trees.
 * world.py source was missing; this is an equivalent generator rebuilt from
 * the README description and the public interface used by game.py/renderer.py. */
(function (global) {
  "use strict";
  var MC = global.MC || (global.MC = {});
  var B = MC.blocks, N = MC.noise;

  var CHUNK_W = 16, CHUNK_H = 96, SEA_LEVEL = 48;

  function chunkKey(cx, cz) { return cx + "," + cz; }
  function blockKey(x, y, z) { return x + "," + y + "," + z; }

  function World(seed) {
    this.seed = seed | 0;
    this.chunks = new Map();
    this.edits = new Map();
    this.editsByChunk = new Map();
  }

  /* ---- terrain helpers -------------------------------------------------- */

  World.prototype._surfaceHeight = function (x, z) {
    var seed = this.seed;
    var continent = N.fbm2(x / 130, z / 130, 4, 2, 0.5, seed);
    var hills = N.fbm2(x / 42, z / 42, 3, 2, 0.5, seed + 101);
    var ridge = 1 - Math.abs(2 * N.fbm2(x / 58, z / 58, 2, 2, 0.5, seed + 202) - 1);
    var detail = N.fbm2(x / 11, z / 11, 2, 2, 0.5, seed + 303);
    var h = 34 + continent * 24 + hills * 11 + ridge * 9 + detail * 5;
    if (continent < 0.30) h = 28 + (continent - 0.30) * 50;
    return Math.max(6, Math.min(90, Math.round(h)));
  };

  World.prototype._surfaceType = function (x, z, h) {
    var hum = N.fbm2(x / 55, z / 55, 2, 2, 0.5, this.seed + 404);
    if (h <= SEA_LEVEL + 1) return B.SAND;
    if (h >= 76) return B.SNOW;
    if (h >= 64) return B.STONE;
    if (hum > 0.62) return B.SAND;
    return B.GRASS;
  };

  World.prototype.getChunk = function (cx, cz) {
    return this.chunks.get(chunkKey(cx, cz)) || null;
  };

  World.prototype.ensureChunk = function (cx, cz) {
    var key = chunkKey(cx, cz);
    var existing = this.chunks.get(key);
    if (existing) return existing;
    var chunk = { cx: cx, cz: cz, blocks: new Uint8Array(CHUNK_H * CHUNK_W * CHUNK_W), maxY: 0 };
    this.chunks.set(key, chunk);
    this._generate(chunk);
    return chunk;
  };

  function localIndex(y, lz, lx) { return (y * CHUNK_W + lz) * CHUNK_W + lx; }

  World.prototype._generate = function (chunk) {
    var seed = this.seed, ox = chunk.cx * CHUNK_W, oz = chunk.cz * CHUNK_W;
    var blocks = chunk.blocks;
    var self = this;

    for (var lz = 0; lz < CHUNK_W; lz++) {
      for (var lx = 0; lx < CHUNK_W; lx++) {
        var wx = ox + lx, wz = oz + lz;
        var h = this._surfaceHeight(wx, wz);
        var type = this._surfaceType(wx, wz, h);

        for (var y = 0; y <= h; y++) {
          var id = B.STONE;
          if (y === 0) { id = B.BEDROCK; }
          else if (y === h) { id = type; }
          else if (y >= h - 2) {
            id = (type === B.SAND || type === B.STONE || type === B.SNOW) ? type : B.DIRT;
          }

          // 3D noise caves, a couple blocks below the surface.
          if (y > 1 && y < h - 2) {
            var cav = N.fbm3(wx / 14, y / 14, wz / 14, 2, 2, 0.5, seed + 505);
            if (cav > 0.63) { id = B.AIR; }
            else if (id === B.STONE) {
              var r = N.hash01(wx, y, wz, seed + 707);
              if (y >= 4 && y <= 32 && r < 0.010) id = B.IRON_ORE;
              else if (y >= 8 && y <= 52 && r < 0.014) id = B.COAL_ORE;
            }
          }

          blocks[localIndex(y, lz, lx)] = id;
        }

        // Water fill up to sea level.
        for (var wy = h + 1; wy <= SEA_LEVEL; wy++) {
          blocks[localIndex(wy, lz, lx)] = B.WATER;
        }

        // Trees (grass surface only). Leaves can spill into neighbouring chunks.
        if (type === B.GRASS && N.hash01(wx, 7, wz, seed + 606) < 0.045) {
          var trunkH = 4 + (N.hash01(wx, 9, wz, seed + 607) < 0.5 ? 1 : 0);
          this._plantTree(wx, wz, h, trunkH);
        }

        if (h > chunk.maxY) chunk.maxY = h;
      }
    }
  };

  World.prototype._plantTree = function (wx, wz, surfaceY, trunkH) {
    // Trunk
    for (var dy = 1; dy <= trunkH; dy++) this._setRaw(wx, surfaceY + dy, wz, B.LOG);
    // Canopy: broad lower layer, narrow top.
    for (var ly = trunkH - 2; ly <= trunkH + 1; ly++) {
      var radius = ly === trunkH + 1 ? 1 : 2;
      for (var dx = -radius; dx <= radius; dx++) {
        for (var dz = -radius; dz <= radius; dz++) {
          if (dx === 0 && dz === 0 && ly <= trunkH) continue; // trunk column
          if (dx * dx + dz * dz > radius * radius + 1) continue;
          var bx = wx + dx, bz = wz + dz, by = surfaceY + ly;
          if (by < 1 || by >= CHUNK_H) continue;
          var cur = this.getBlock(bx, by, bz);
          if (cur === B.AIR || cur === B.LEAVES) this._setRaw(bx, by, bz, B.LEAVES);
        }
      }
    }
  };

  World.prototype._setRaw = function (x, y, z, block) {
    var cx = x >> 4, cz = z >> 4;
    var chunk = this.ensureChunk(cx, cz);
    var lx = x & 15, lz = z & 15;
    chunk.blocks[localIndex(y, lz, lx)] = block;
  };

  World.prototype.getBlock = function (x, y, z) {
    if (y < 0) return B.BEDROCK;
    if (y >= CHUNK_H) return B.AIR;
    var e = this.edits.get(blockKey(x, y, z));
    if (e !== undefined) return e;
    var chunk = this.getChunk(x >> 4, z >> 4);
    if (!chunk) return B.AIR;
    return chunk.blocks[localIndex(y, z & 15, x & 15)];
  };

  World.prototype.setBlock = function (x, y, z, block) {
    if (y < 0 || y >= CHUNK_H) return false;
    var cur = this.getBlock(x, y, z);
    if (cur === block) return false;
    this.edits.set(blockKey(x, y, z), block);
    var ck = chunkKey(x >> 4, z >> 4);
    var map = this.editsByChunk.get(ck);
    if (!map) { map = new Map(); this.editsByChunk.set(ck, map); }
    map.set(blockKey(x, y, z), block);
    var chunk = this.getChunk(x >> 4, z >> 4);
    if (chunk) chunk.blocks[localIndex(y, z & 15, x & 15)] = block;
    return true;
  };

  World.prototype.findSpawn = function () {
    for (var r = 0; r <= 24; r += 2) {
      for (var a = -r; a <= r; a++) {
        var candidates = [[a, -r], [a, r], [-r, a], [r, a]];
        for (var c = 0; c < candidates.length; c++) {
          var x = candidates[c][0], z = candidates[c][1];
          var h = this._surfaceHeight(x, z);
          if (h <= SEA_LEVEL) continue;
          var type = this._surfaceType(x, z, h);
          if (type === B.STONE) continue;
          this.ensureChunk(x >> 4, z >> 4);
          var ground = this.getBlock(x, h, z);
          if (ground === B.AIR || ground === B.WATER) continue;
          return [x + 0.5, h + 1.0, z + 0.5, 0.6];
        }
      }
    }
    return [0.5, SEA_LEVEL + 2, 0.5, 0.6];
  };

  /* ---- save / restore --------------------------------------------------- */

  World.prototype.serializeEdits = function () {
    var out = [];
    this.edits.forEach(function (block, key) {
      var p = key.split(",");
      out.push([parseInt(p[0], 10), parseInt(p[1], 10), parseInt(p[2], 10), block]);
    });
    return out;
  };

  World.prototype.applyEdits = function (edits) {
    var self = this;
    (edits || []).forEach(function (item) {
      if (!item || item.length !== 4) return;
      var x = item[0], y = item[1], z = item[2], block = item[3];
      if (y < 0 || y >= CHUNK_H || block < 0 || block > 16) return;
      self.edits.set(blockKey(x, y, z), block);
      var ck = chunkKey(x >> 4, z >> 4);
      var map = self.editsByChunk.get(ck);
      if (!map) { map = new Map(); self.editsByChunk.set(ck, map); }
      map.set(blockKey(x, y, z), block);
    });
  };

  MC.world = { World: World, CHUNK_W: CHUNK_W, CHUNK_H: CHUNK_H, SEA_LEVEL: SEA_LEVEL };
})(window);
