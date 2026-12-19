/* MyCraft · JS port — deterministic value noise / fBm (2D & 3D).
 * Ported from noise.py; 32-bit integer hashes via Math.imul. */
(function (global) {
  "use strict";
  var MC = global.MC || (global.MC = {});

  function hash2i(ix, iz, seed) {
    var h = (Math.imul(ix, 0x27D4EB2D) + Math.imul(iz, 0x165667B1) + (seed >>> 0)) >>> 0;
    h ^= h >>> 13;
    h = Math.imul(h, 0x5BD1E995) >>> 0;
    h ^= h >>> 15;
    return h / 4294967295;
  }

  function hash3i(ix, iy, iz, seed) {
    var h = (Math.imul(ix, 0x27D4EB2D) + Math.imul(iy, 0x9E3779B1) +
             Math.imul(iz, 0x165667B1) + Math.imul((seed >>> 0), 3) + 1) >>> 0;
    h ^= h >>> 13;
    h = Math.imul(h, 0x5BD1E995) >>> 0;
    h ^= h >>> 15;
    h = Math.imul(h, 0x85EBCA6B) >>> 0;
    h ^= h >>> 13;
    return h / 4294967295;
  }

  function smooth(t) { return t * t * (3 - 2 * t); }

  function valueNoise2(x, z, seed) {
    var x0 = Math.floor(x), z0 = Math.floor(z);
    var tx = smooth(x - x0), tz = smooth(z - z0);
    var n00 = hash2i(x0, z0, seed), n10 = hash2i(x0 + 1, z0, seed);
    var n01 = hash2i(x0, z0 + 1, seed), n11 = hash2i(x0 + 1, z0 + 1, seed);
    var a = n00 + (n10 - n00) * tx;
    var b = n01 + (n11 - n01) * tx;
    return a + (b - a) * tz;
  }

  function fbm2(x, z, octaves, lacunarity, gain, seed) {
    octaves = octaves || 4; lacunarity = lacunarity || 2.0; gain = gain || 0.5; seed = seed || 0;
    var total = 0, amp = 1, norm = 0, freq = 1;
    for (var o = 0; o < octaves; o++) {
      total += amp * valueNoise2(x * freq, z * freq, seed + o * 1013);
      norm += amp; amp *= gain; freq *= lacunarity;
    }
    return total / Math.max(norm, 1e-9);
  }

  function valueNoise3(x, y, z, seed) {
    var x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
    var tx = smooth(x - x0), ty = smooth(y - y0), tz = smooth(z - z0);
    var n000 = hash3i(x0, y0, z0, seed),     n100 = hash3i(x0 + 1, y0, z0, seed);
    var n010 = hash3i(x0, y0 + 1, z0, seed), n110 = hash3i(x0 + 1, y0 + 1, z0, seed);
    var n001 = hash3i(x0, y0, z0 + 1, seed), n101 = hash3i(x0 + 1, y0, z0 + 1, seed);
    var n011 = hash3i(x0, y0 + 1, z0 + 1, seed), n111 = hash3i(x0 + 1, y0 + 1, z0 + 1, seed);
    var x00 = n000 + (n100 - n000) * tx, x10 = n010 + (n110 - n010) * tx;
    var x01 = n001 + (n101 - n001) * tx, x11 = n011 + (n111 - n011) * tx;
    var y0 = x00 + (x10 - x00) * ty, y1 = x01 + (x11 - x01) * ty;
    return y0 + (y1 - y0) * tz;
  }

  function fbm3(x, y, z, octaves, lacunarity, gain, seed) {
    octaves = octaves || 2; lacunarity = lacunarity || 2.0; gain = gain || 0.5; seed = seed || 0;
    var total = 0, amp = 1, norm = 0, freq = 1;
    for (var o = 0; o < octaves; o++) {
      total += amp * valueNoise3(x * freq, y * freq, z * freq, seed + o * 7919);
      norm += amp; amp *= gain; freq *= lacunarity;
    }
    return total / Math.max(norm, 1e-9);
  }

  function hash01(x, y, z, seed) { return hash3i(x, y, z, seed || 0); }

  function smoothstep(e0, e1, x) {
    var t = Math.min(1, Math.max(0, (x - e0) / Math.max(e1 - e0, 1e-9)));
    return t * t * (3 - 2 * t);
  }

  MC.noise = {
    hash2i: hash2i, hash3i: hash3i,
    valueNoise2: valueNoise2, fbm2: fbm2,
    valueNoise3: valueNoise3, fbm3: fbm3,
    hash01: hash01, smoothstep: smoothstep
  };
})(window);
