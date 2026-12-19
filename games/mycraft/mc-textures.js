/* MyCraft · JS port — procedural 16x16 pixel-art textures.
 * Ported from textures.py; tiles are painted to offscreen canvases that
 * become WebGL textures. Deterministic RNG (mulberry32) replaces numpy PCG64. */
(function (global) {
  "use strict";
  var MC = global.MC || (global.MC = {});
  var RNG = MC.RNG;
  var B = MC.blocks;

  var TILE = 16;

  function makeTile() {
    return new Uint8Array(TILE * TILE * 4);
  }

  function base(color, alpha) {
    var a = makeTile();
    for (var i = 0; i < TILE * TILE; i++) {
      a[i * 4] = color[0]; a[i * 4 + 1] = color[1];
      a[i * 4 + 2] = color[2]; a[i * 4 + 3] = alpha === undefined ? 255 : alpha;
    }
    return a;
  }

  function px(arr, x, y, color, alpha) {
    if (x < 0 || x >= TILE || y < 0 || y >= TILE) return;
    var i = (y * TILE + x) * 4;
    arr[i] = color[0]; arr[i + 1] = color[1]; arr[i + 2] = color[2];
    if (alpha !== undefined) arr[i + 3] = alpha;
  }

  function noise(arr, rng, amount) {
    var coarse = [];
    for (var cy = 0; cy < 8; cy++) {
      coarse[cy] = [];
      for (var cx = 0; cx < 8; cx++) coarse[cy][cx] = rng.integer(-amount, amount + 1);
    }
    for (var y = 0; y < TILE; y++) {
      for (var x = 0; x < TILE; x++) {
        var fine = rng.integer(-amount, amount + 1);
        var co = coarse[y >> 1][x >> 1] * 0.7;
        var i = (y * TILE + x) * 4;
        arr[i] = Math.max(0, Math.min(255, arr[i] + fine + co));
        arr[i + 1] = Math.max(0, Math.min(255, arr[i + 1] + fine + co));
        arr[i + 2] = Math.max(0, Math.min(255, arr[i + 2] + fine + co));
      }
    }
  }

  function finish(arr) {
    for (var i = 0; i < arr.length; i++) arr[i] = Math.max(0, Math.min(255, arr[i]));
    return arr;
  }

  /* ---- builders ---------------------------------------------------------- */

  function grassTop(rng) {
    var a = base([89, 151, 59]);
    noise(a, rng, 15);
    for (var k = 0; k < 18; k++) {
      var x = rng.integer(0, TILE), y = rng.integer(0, TILE);
      var c = [rng.integer(65, 112), rng.integer(135, 182), rng.integer(45, 85)];
      px(a, x, y, c); px(a, x, y + 1, c);
    }
    return finish(a);
  }

  function dirt(rng) {
    var a = base([119, 83, 55]);
    noise(a, rng, 18);
    for (var k = 0; k < 16; k++) {
      var x = rng.integer(0, TILE), y = rng.integer(0, TILE);
      var c = [rng.integer(85, 112), rng.integer(57, 77), rng.integer(38, 55)];
      px(a, x, y, c);
      if (rng.random() < 0.5) px(a, x + 1, y, c);
    }
    return finish(a);
  }

  function grassSide(rng) {
    var a = dirt(rng);
    for (var x = 0; x < TILE; x++) {
      var depth = 3 + rng.integer(0, 2);
      for (var y = 0; y <= depth; y++) {
        if (y === depth && rng.random() < 0.45) continue;
        var sh = rng.inclusive(-14, 14);
        px(a, x, y, [87 + sh, 146 + sh, 58 + sh]);
      }
      if (rng.random() < 0.28) px(a, x, depth + 1, [72, 120, 48]);
    }
    return finish(a);
  }

  function stone(rng) {
    var a = base([128, 128, 128]);
    noise(a, rng, 14);
    for (var k = 0; k < 5; k++) {
      var x = rng.integer(0, TILE), y = rng.integer(0, TILE);
      var steps = rng.integer(3, 8);
      for (var s = 0; s < steps; s++) {
        px(a, x, y, [99, 99, 101]);
        x += rng.integer(-1, 2); y += rng.integer(0, 2);
      }
    }
    return finish(a);
  }

  function sand(rng) {
    var a = base([216, 201, 143]);
    noise(a, rng, 12);
    for (var k = 0; k < 24; k++) {
      px(a, rng.integer(0, TILE), rng.integer(0, TILE),
        [rng.integer(185, 208), rng.integer(169, 190), rng.integer(112, 135)]);
    }
    return finish(a);
  }

  function logSide(rng) {
    var a = base([105, 76, 47]);
    noise(a, rng, 10);
    var light = [0, 1, 7, 8, 14], dark = [2, 5, 11, 13];
    for (var y = 0; y < TILE; y++) {
      for (var x = 0; x < TILE; x++) {
        var i = (y * TILE + x) * 4, d = 0;
        if (light.indexOf(x) >= 0) d = 20;
        else if (dark.indexOf(x) >= 0) d = -20;
        arrShade(a, i, d);
      }
    }
    for (var k = 0; k < 3; k++) {
      var x = rng.integer(2, 14), y = rng.integer(2, 13);
      for (var dy = 0; dy < 3; dy++)
        for (var dx = 0; dx < 2; dx++) px(a, x + dx, y + dy, [66, 45, 28]);
    }
    return finish(a);
  }

  function arrShade(a, i, d) {
    a[i] = Math.max(0, Math.min(255, a[i] + d));
    a[i + 1] = Math.max(0, Math.min(255, a[i + 1] + d));
    a[i + 2] = Math.max(0, Math.min(255, a[i + 2] + d));
  }

  function logTop(rng) {
    var a = base([160, 121, 74]);
    var cx = 7.5, cy = 7.5;
    for (var y = 0; y < TILE; y++) {
      for (var x = 0; x < TILE; x++) {
        var dx = x - cx, dy = y - cy;
        var d = Math.sqrt(dx * dx + dy * dy);
        var ring = Math.floor(12 * Math.sin(d * 2.4 + rng.normal(0, 0.15)) + 128);
        var edge = Math.min(x, y, 15 - x, 15 - y);
        var c;
        if (edge < 1) c = [95, 66, 39];
        else if (edge < 2) c = [120, 86, 50];
        else c = [ring + 24, Math.floor(ring * 0.78) + 22, Math.floor(ring * 0.5) + 10];
        px(a, x, y, c);
      }
    }
    [[7, 7], [8, 7], [7, 8], [8, 8]].forEach(function (p) { px(a, p[0], p[1], [82, 56, 32]); });
    return finish(a);
  }

  function leaves(rng) {
    var a = base([57, 112, 41], 0);
    for (var y = 0; y < TILE; y++) {
      for (var x = 0; x < TILE; x++) {
        if (rng.random() < 0.085) continue;
        var sh = rng.inclusive(-22, 24);
        if ((x + y) % 5 === 0) sh -= 12;
        px(a, x, y,
          [Math.max(0, 48 + sh), Math.max(0, 107 + sh), Math.max(0, 35 + sh)], 255);
      }
    }
    for (var k = 0; k < 8; k++) px(a, rng.integer(0, TILE), rng.integer(0, TILE), [33, 82, 28]);
    return finish(a);
  }

  function planks(rng) {
    var a = base([164, 122, 73]);
    noise(a, rng, 9);
    for (var y = 0; y < TILE; y++) {
      if (y % 4 === 3) for (var x = 0; x < TILE; x++) px(a, x, y, [101, 73, 42]);
    }
    for (var board = 0; board < 4; board++) {
      var seam = rng.integer(2, 14);
      for (var y = board * 4; y < board * 4 + 3; y++) {
        if (y >= 0 && y < TILE) px(a, seam, y, [112, 81, 48]);
      }
      for (var x = 0; x < TILE; x++) {
        if (rng.random() < 0.18) {
          var yy = board * 4 + rng.integer(0, 3);
          var i = (yy * TILE + x) * 4;
          arrShade(a, i, -9);
        }
      }
    }
    return finish(a);
  }

  function cobblestone(rng) {
    var a = base([78, 78, 80]);
    var cells = [[0, 0], [6, 0], [12, 0], [0, 6], [5, 5], [11, 6], [2, 12], [8, 11], [13, 12]];
    cells.forEach(function (c) {
      var w = rng.integer(4, 7), h = rng.integer(3, 6);
      var x0 = Math.max(0, c[0] + rng.integer(-1, 2));
      var y0 = Math.max(0, c[1] + rng.integer(-1, 2));
      var g = rng.integer(105, 150);
      for (var y = y0; y < Math.min(TILE, y0 + h); y++) {
        for (var x = x0; x < Math.min(TILE, x0 + w); x++) {
          var edge = x === x0 || y === y0 || x === x0 + w - 1 || y === y0 + h - 1;
          var shade = edge ? g - 24 : g + rng.integer(-12, 13);
          px(a, x, y, [shade, shade, Math.min(255, shade + 3)]);
        }
      }
    });
    return finish(a);
  }

  function glass(rng) {
    var a = base([190, 226, 235], 0);
    for (var x = 0; x < TILE; x++) {
      px(a, x, 0, [202, 233, 241], 235); px(a, x, TILE - 1, [202, 233, 241], 235);
    }
    for (var y = 0; y < TILE; y++) {
      px(a, 0, y, [202, 233, 241], 235); px(a, TILE - 1, y, [202, 233, 241], 235);
    }
    for (var i = 2; i < 6; i++) {
      px(a, 2, i, [236, 250, 255], 255); px(a, i, 2, [236, 250, 255], 255);
    }
    [[13, 13], [12, 13], [13, 12]].forEach(function (p) { px(a, p[0], p[1], [226, 246, 251], 220); });
    return finish(a);
  }

  function water(rng) {
    var a = base([48, 102, 178]);
    for (var y = 0; y < TILE; y++) {
      for (var x = 0; x < TILE; x++) {
        var n = rng.inclusive(-3, 3);
        px(a, x, y, [48 + n, 102 + n, 178 + n]);
      }
    }
    for (var k = 0; k < 6; k++) px(a, rng.integer(0, TILE), rng.integer(0, TILE), [60, 118, 192]);
    return finish(a);
  }

  function bedrock(rng) {
    var a = base([63, 63, 67]);
    for (var y = 0; y < TILE; y++) {
      for (var x = 0; x < TILE; x++) {
        var n = rng.inclusive(-35, 35);
        if (rng.random() < 0.10) n -= 30;
        var c = Math.max(0, 63 + n);
        px(a, x, y, [c, c, Math.min(255, c + 4)]);
      }
    }
    return finish(a);
  }

  function brick(rng) {
    var a = base([188, 178, 161]);
    for (var row = 0; row < 4; row++) {
      var y0 = row * 4, offset = row % 2 === 0 ? 0 : 4;
      for (var bx = -1; bx < 3; bx++) {
        var x0 = bx * 8 + offset;
        for (var y = y0; y < y0 + 3; y++) {
          for (var x = x0; x < x0 + 8; x++) {
            if (x >= 0 && x < TILE && y >= 0 && y < TILE) {
              var n = rng.inclusive(-13, 13);
              px(a, x, y, [139 + n, 70 + Math.floor(n / 2), 55 + Math.floor(n / 3)]);
            }
          }
        }
      }
    }
    return finish(a);
  }

  function snow(rng) {
    var a = base([236, 243, 249]);
    noise(a, rng, 7);
    for (var k = 0; k < 12; k++) px(a, rng.integer(0, TILE), rng.integer(0, TILE), [205, 220, 236]);
    return finish(a);
  }

  function ore(rng, color, count) {
    var a = stone(rng);
    for (var k = 0; k < count; k++) {
      var cx = rng.integer(2, 14), cy = rng.integer(2, 14);
      var steps = rng.integer(4, 9);
      for (var s = 0; s < steps; s++) {
        var x = cx + rng.integer(-2, 3), y = cy + rng.integer(-2, 3);
        var n = rng.inclusive(-18, 18);
        px(a, x, y, [Math.max(0, color[0] + n), Math.max(0, color[1] + n), Math.max(0, color[2] + n)]);
      }
    }
    return finish(a);
  }

  function glowstone(rng) {
    var a = base([171, 121, 54]);
    noise(a, rng, 18);
    for (var k = 0; k < 12; k++) {
      var x = rng.integer(1, 15), y = rng.integer(1, 15);
      [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(function (d) {
        if (rng.random() < 0.75) px(a, x + d[0], y + d[1], [244, 207, 91]);
      });
    }
    return finish(a);
  }

  function cloud(rng) {
    var a = base([244, 248, 252], 0);
    for (var k = 0; k < 9; k++) {
      var cx = rng.uniform(0, TILE), cy = rng.uniform(0, TILE);
      var rx = rng.uniform(2.5, 5.5), ry = rng.uniform(1.5, 3.5);
      for (var y = 0; y < TILE; y++) {
        for (var x = 0; x < TILE; x++) {
          var dx = Math.min(Math.abs(x - cx), TILE - Math.abs(x - cx)) / rx;
          var dy = Math.min(Math.abs(y - cy), TILE - Math.abs(y - cy)) / ry;
          var d = dx * dx + dy * dy;
          if (d < 1) {
            var alpha = Math.floor(200 * Math.sqrt(1 - d));
            var i = (y * TILE + x) * 4;
            if (alpha > a[i + 3]) { a[i] = 244; a[i + 1] = 248; a[i + 2] = 252; a[i + 3] = alpha; }
          }
        }
      }
    }
    return finish(a);
  }

  var BUILDERS = {
    grassTop: grassTop, grassSide: grassSide, dirt: dirt, stone: stone, sand: sand,
    logSide: logSide, logTop: logTop, leaves: leaves, planks: planks,
    cobblestone: cobblestone, glass: glass, water: water, bedrock: bedrock,
    brick: brick, snow: snow, coalOre: function (r) { return ore(r, [58, 58, 62], 4); },
    ironOre: function (r) { return ore(r, [188, 137, 97], 4); },
    glowstone: glowstone, cloud: cloud
  };

  // Python texture-name order (preferred list).
  var PREFERRED = ["grass_top", "grass_side", "dirt", "stone", "sand", "log_side",
    "log_top", "leaves", "planks", "cobblestone", "glass", "water", "bedrock",
    "brick", "snow", "coal_ore", "iron_ore", "glowstone", "cloud"];

  var KEY_MAP = {
    grass_top: "grassTop", grass_side: "grassSide", dirt: "dirt", stone: "stone",
    sand: "sand", log_side: "logSide", log_top: "logTop", leaves: "leaves",
    planks: "planks", cobblestone: "cobblestone", glass: "glass", water: "water",
    bedrock: "bedrock", brick: "brick", snow: "snow", coal_ore: "coalOre",
    iron_ore: "ironOre", glowstone: "glowstone", cloud: "cloud"
  };

  function orderedNames() {
    var used = { cloud: true };
    B.BLOCKS.forEach(function (blk) {
      if (!blk || blk.id === B.AIR) return;
      [blk.top, blk.bottom, blk.side, blk.icon].forEach(function (n) { used[n] = true; });
    });
    var names = PREFERRED.filter(function (n) { return used[n]; });
    Object.keys(used).forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); });
    return names;
  }

  function buildTextures() {
    var names = orderedNames();
    var index = {};
    var tiles = {};
    names.forEach(function (name, i) {
      var rng = new RNG(0xC0FFEE + i * 7919);
      var key = KEY_MAP[name];
      tiles[name] = BUILDERS[key] ? BUILDERS[key](rng) : base([255, 0, 255]);
      index[name] = i;
    });

    // Atlas canvas: one tile per row. Rows are flipped vertically to match
    // OpenGL's bottom-row-first upload (Python: np.flipud per tile).
    var layers = names.length;
    var atlas = document.createElement("canvas");
    atlas.width = TILE; atlas.height = TILE * layers;
    var actx = atlas.getContext("2d");
    var img = actx.createImageData(TILE, TILE * layers);
    names.forEach(function (name, layer) {
      var src = tiles[name];
      for (var y = 0; y < TILE; y++) {
        var sy = TILE - 1 - y;
        for (var x = 0; x < TILE; x++) {
          var si = (sy * TILE + x) * 4, di = ((layer * TILE + y) * TILE + x) * 4;
          img.data[di] = src[si]; img.data[di + 1] = src[si + 1];
          img.data[di + 2] = src[si + 2]; img.data[di + 3] = src[si + 3];
        }
      }
    });
    actx.putImageData(img, 0, 0);

    // Hotbar icon strip, horizontal.
    var n = B.HOTBAR.length;
    var icon = document.createElement("canvas");
    icon.width = TILE * n; icon.height = TILE;
    var ictx = icon.getContext("2d");
    var iimg = ictx.createImageData(TILE * n, TILE);
    var iconUvs = [];
    B.HOTBAR.forEach(function (bid, slot) {
      var blk = B.BLOCKS[bid];
      var src = tiles[blk.icon];
      var u0 = slot / n, u1 = (slot + 1) / n;
      iconUvs.push([u0, 0, u1 - u0, 1]);
      for (var y = 0; y < TILE; y++) {
        var sy = TILE - 1 - y;
        for (var x = 0; x < TILE; x++) {
          var si = (sy * TILE + x) * 4, di = (y * TILE + x + slot * TILE) * 4;
          iimg.data[di] = src[si]; iimg.data[di + 1] = src[si + 1];
          iimg.data[di + 2] = src[si + 2]; iimg.data[di + 3] = src[si + 3];
        }
      }
    });
    ictx.putImageData(iimg, 0, 0);

    return { atlas: atlas, index: index, iconCanvas: icon, iconUvs: iconUvs,
             tiles: tiles, names: names };
  }

  MC.textures = { buildTextures: buildTextures, TILE: TILE };
})(window);
