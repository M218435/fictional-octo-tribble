/* MyCraft · JS port — assembly, state machine, input, save, main loop.
 * Ported from game.py / main.py. */
(function (global) {
  "use strict";
  var MC = global.MC || (global.MC = {});
  var B = MC.blocks, W = MC.world;

  var SAVE_KEY = "mycraft.save.v1";
  var SAVE_VERSION = 1;
  var PHYS_STEP = 1 / 120;

  function Game(canvas) {
    this.canvas = canvas;
    this.state = "loading";
    this.selected = 0;
    this.actionCooldown = 0;
    this.toastTimer = 0;
    this.saveTimer = 0;
    this.trimTimer = 0;
    this.debugTimer = 0;
    this.debugLines = [];
    this.target = null;
    this.underwater = false;
    this.elapsed = 0;
    this.fps = 0;
    this._frames = 0;
    this._fpsTime = 0;
    this.accumulator = 0;
    this.keys = {};
    this.mouse = { left: false, right: false };
    this.mouseDX = 0; this.mouseDY = 0;
    this.running = true;
    this.spawnPoint = null;
    this._init();
  }

  Game.prototype._init = function () {
    var saved = this._readSave();
    var seed;
    if (saved) { seed = saved.seed | 0; }
    else { seed = (Math.random() * 1073741824) | 0; }

    this.world = new W.World(seed);
    if (saved) {
      this.world.applyEdits(saved.edits);
    }

    var spawn = this.world.findSpawn();
    if (saved && saved.player && saved.player.pos && saved.player.pos.length === 3) {
      var p = saved.player;
      this.world.ensureChunk(Math.floor(p.pos[0]) >> 4, Math.floor(p.pos[2]) >> 4);
      this.player = new MC.player.Player(this.world, p.pos[0], p.pos[1], p.pos[2], p.yaw || 0);
      this.player.pitch = p.pitch !== undefined ? p.pitch : -0.08;
      this.player.flying = !!p.flying;
      if (this.player._collides()) {
        spawn = this.world.findSpawn();
        this.player = new MC.player.Player(this.world, spawn[0], spawn[1], spawn[2], spawn[3]);
      }
      this.selected = (saved.selected || 0) % B.HOTBAR.length;
    } else {
      this.player = new MC.player.Player(this.world, spawn[0], spawn[1], spawn[2], spawn[3]);
      this.selected = 0;
    }
    this.spawnPoint = this.world.findSpawn();

    this.textures = MC.textures.buildTextures();
    this.renderer = new MC.renderer.BlockRenderer(this.world, this.canvas, this.textures);
    this.ui = new MC.ui.UI(this.textures);
    this.ui.setSeed(this.world.seed);
    this.ui.setSelected(this.selected);
    this._bindInput();
  };

  Game.prototype.start = function () {
    var self = this;
    this.ui.showLoading(0);
    // Yield to the loading veil before generating chunks.
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        self.renderer.prepareInitial(self.player.pos, function (done, total) {
          self.ui.showLoading(done / Math.max(1, total));
        });
        self.ui.hideLoading();
        self.state = "menu";
        self.ui.setScreen("menu");
        self._loop();
      });
    });
  };

  /* ---- save ------------------------------------------------------------- */

  Game.prototype._readSave = function () {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (int(data.version) !== SAVE_VERSION) return null;
      if (data.seed === undefined || !Array.isArray(data.edits)) return null;
      return data;
    } catch (e) { return null; }
    function int(v) { return v | 0; }
  };

  Game.prototype.saveGame = function (silent) {
    if (!this.running) return;
    var payload = {
      version: SAVE_VERSION,
      seed: this.world.seed,
      player: {
        pos: [round4(this.player.pos[0]), round4(this.player.pos[1]), round4(this.player.pos[2])],
        yaw: round5(this.player.yaw), pitch: round5(this.player.pitch),
        flying: !!this.player.flying
      },
      selected: this.selected,
      edits: this.world.serializeEdits()
    };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
      this.saveTimer = 0;
      if (!silent) this.ui.toast("世界已保存");
    } catch (e) {
      if (!silent) this.ui.toast("保存失败");
    }
    function round4(v) { return Math.round(v * 10000) / 10000; }
    function round5(v) { return Math.round(v * 100000) / 100000; }
  };

  /* ---- input ------------------------------------------------------------ */

  Game.prototype._bindInput = function () {
    var self = this;

    document.addEventListener("keydown", function (e) {
      self.keys[e.code] = true;
      if (e.code === "Escape") {
        if (self.state === "playing") self._pause();
        else if (self.state === "paused") self._enterPlay();
        else self._exit();
        return;
      }
      if (self.state !== "playing") return;
      switch (e.code) {
        case "KeyF": self.player.flying = !self.player.flying;
          if (self.player.flying) self.player.vel[1] = 0;
          self.ui.toast(self.player.flying ? "飞行模式：开" : "飞行模式：关"); break;
        case "F5": e.preventDefault(); self.saveGame(); break;
        case "F2": self._screenshot(); break;
        case "KeyR": self._respawn(); break;
        default:
          if (e.code.indexOf("Digit") === 0) {
            var n = parseInt(e.code.slice(5), 10);
            if (n >= 1 && n <= 9) self.selected = n - 1;
            else if (n === 0) self.selected = B.HOTBAR.length - 1;
            self.ui.setSelected(self.selected);
          }
      }
    });
    document.addEventListener("keyup", function (e) { self.keys[e.code] = false; });

    document.addEventListener("mousemove", function (e) {
      if (self.state !== "playing") return;
      if (document.pointerLockElement === self.canvas) {
        self.mouseDX += e.movementX; self.mouseDY += e.movementY;
      }
    });

    this.canvas.addEventListener("mousedown", function (e) {
      if (self.state !== "playing") return;
      if (e.button === 0) { self.mouse.left = true; self._breakBlock(); self.actionCooldown = 0.24; }
      else if (e.button === 2) { self.mouse.right = true; self._placeBlock(); self.actionCooldown = 0.22; }
      else if (e.button === 1) { self._pickBlock(); }
    });
    window.addEventListener("mouseup", function (e) {
      if (e.button === 0) self.mouse.left = false;
      if (e.button === 2) self.mouse.right = false;
    });
    this.canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });

    document.addEventListener("wheel", function (e) {
      if (self.state !== "playing") return;
      var dir = e.deltaY < 0 ? -1 : 1;
      self.selected = (self.selected + dir + B.HOTBAR.length) % B.HOTBAR.length;
      self.ui.setSelected(self.selected);
    }, { passive: true });

    this.ui.onSelectSlot(function (i) {
      self.selected = i; self.ui.setSelected(i);
    });

    // Menu / pause overlay click to enter / continue.
    this.ui.el.menu.addEventListener("pointerdown", function () { self._enterPlay(); });
    this.ui.el.pause.addEventListener("pointerdown", function () { self._enterPlay(); });

    window.addEventListener("resize", function () { self.renderer.resize(); });
  };

  Game.prototype._enterPlay = function () {
    this.state = "playing";
    this.mouseDX = 0; this.mouseDY = 0;
    this.actionCooldown = 0.3;
    try { this.canvas.requestPointerLock(); } catch (e) {}
    this.ui.setScreen("playing");
  };

  Game.prototype._pause = function () {
    if (this.state !== "playing") return;
    this.state = "paused";
    this.saveGame(true);
    try { document.exitPointerLock(); } catch (e) {}
    this.ui.setScreen("paused");
  };

  Game.prototype._exit = function () {
    this.saveGame(true);
    this.running = false;
    try { document.exitPointerLock(); } catch (e) {}
    if (window.parent !== window) window.parent.postMessage("rtsx-close", "*");
  };

  Game.prototype._respawn = function () {
    var s = this.spawnPoint;
    if (Math.hypot(s[0] - this.player.pos[0], s[2] - this.player.pos[2]) > 40) {
      var scx = Math.floor(s[0]) >> 4, scz = Math.floor(s[2]) >> 4;
      for (var dx = -2; dx <= 2; dx++) for (var dz = -2; dz <= 2; dz++) {
        this.world.ensureChunk(scx + dx, scz + dz);
        this.renderer.markAreaDirty(scx + dx, scz + dz);
      }
    }
    this.player.pos = [s[0], s[1], s[2]];
    this.player.vel = [0, 0, 0];
    this.player.yaw = s[3]; this.player.pitch = -0.08; this.player.flying = false;
    this.ui.toast("已回到出生点");
  };

  /* ---- block actions ----------------------------------------------------- */

  Game.prototype._breakBlock = function () {
    var hit = this.player.raycast(7.0);
    if (!hit) return;
    var x = hit[0][0], y = hit[0][1], z = hit[0][2];
    var block = this.world.getBlock(x, y, z);
    if (block === B.AIR || B.UNBREAKABLE[block]) {
      if (B.UNBREAKABLE[block]) this.ui.toast("基岩无法破坏");
      return;
    }
    if (this.world.setBlock(x, y, z, B.AIR)) this.renderer.markBlockDirty(x, y, z);
  };

  Game.prototype._placeBlock = function () {
    var hit = this.player.raycast(7.0);
    if (!hit) return;
    var x = hit[0][0], y = hit[0][1], z = hit[0][2], n = hit[1];
    var px = x + n[0], py = y + n[1], pz = z + n[2];
    if (py < 0 || py >= W.CHUNK_H) return;
    var existing = this.world.getBlock(px, py, pz);
    if (!B.REPLACEABLE[existing]) return;
    if (this.player.intersectsBlock(px, py, pz)) return;
    var block = B.HOTBAR[this.selected];
    if (this.world.setBlock(px, py, pz, block)) this.renderer.markBlockDirty(px, py, pz);
  };

  Game.prototype._pickBlock = function () {
    var hit = this.player.raycast(7.0);
    if (!hit) return;
    var block = this.world.getBlock(hit[0][0], hit[0][1], hit[0][2]);
    var idx = B.HOTBAR.indexOf(block);
    if (idx >= 0) {
      this.selected = idx;
      this.ui.setSelected(idx);
      this.ui.toast("已选择 " + B.BLOCK_NAMES[block]);
    }
  };

  Game.prototype._screenshot = function () {
    var url = this.renderer.screenshotDataURL();
    var a = document.createElement("a");
    a.href = url;
    a.download = "mycraft-" + Date.now() + ".png";
    a.click();
    this.ui.toast("截图已保存");
  };

  /* ---- update ------------------------------------------------------------ */

  Game.prototype._collectInput = function () {
    var k = this.keys, t = this.ui.touch;
    var input = {
      forward: k.KeyW || t.moveY < -0.25,
      back: k.KeyS || t.moveY > 0.25,
      left: k.KeyA || t.moveX < -0.25,
      right: k.KeyD || t.moveX > 0.25,
      jump: k.Space || t.jump,
      sprint: (k.ShiftLeft || k.ShiftRight) && (k.KeyW) && !this.player.flying,
      descend: (k.ShiftLeft || k.ShiftRight) && this.player.flying
    };
    // Touch fly toggle edge.
    if (t.fly) { t.fly = false; this.player.flying = !this.player.flying; if (this.player.flying) this.player.vel[1] = 0; }
    return input;
  };

  Game.prototype._updatePlaying = function (dt) {
    var input = this._collectInput();
    this.accumulator += dt;
    var sub = 0;
    while (this.accumulator >= PHYS_STEP && sub < 10) {
      this.player.update(PHYS_STEP, input);
      this.accumulator -= PHYS_STEP; sub++;
    }
    if (sub === 10) this.accumulator = 0;

    this.player.applyLook(this.mouseDX + this.ui.touch.lookDX, this.mouseDY + this.ui.touch.lookDY);
    this.ui.touch.lookDX = 0; this.ui.touch.lookDY = 0;
    this.mouseDX = 0; this.mouseDY = 0;

    this.actionCooldown = Math.max(0, this.actionCooldown - dt);
    if (this.actionCooldown <= 0) {
      if (this.ui.touch.breakHeld || this.mouse.left) { this._breakBlock(); this.actionCooldown = 0.24; }
      else if (this.ui.touch.placeHeld || this.mouse.right) { this._placeBlock(); this.actionCooldown = 0.22; }
    }

    this.target = this.player.raycast(7.0);
    this.underwater = this.player.eyeInWater();

    this.renderer.updateStreaming(this.player.pos, 1, 1, MC.renderer.RENDER_RADIUS);
    this.trimTimer += dt;
    if (this.trimTimer > 8) { this.renderer.trim(this.player.pos); this.trimTimer = 0; }
  };

  Game.prototype._refreshDebug = function () {
    var p = this.player.pos;
    var mode = this.player.flying ? "飞行" : (this.player.inWater ? "游泳" : "行走");
    var deg = ((this.player.yaw * 180 / Math.PI) % 360 + 360) % 360;
    this.debugLines = [
      "MYCRAFT   FPS " + this.fps,
      "坐标  " + p[0].toFixed(1) + "  " + p[1].toFixed(1) + "  " + p[2].toFixed(1),
      "模式 " + mode + "    种子 " + this.world.seed,
      "区块 " + (Math.floor(p[0]) >> 4) + ", " + (Math.floor(p[2]) >> 4) + "    朝向 " + deg.toFixed(0) + "°"
    ];
    this.ui.setDebug(this.debugLines);
  };

  Game.prototype._loop = function () {
    if (!this.running) return;
    var self = this;
    var last = performance.now();

    function frame(now) {
      if (!self.running) return;
      var dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      self.elapsed += dt;

      self._frames++; self._fpsTime += dt;
      if (self._fpsTime >= 0.5) {
        self.fps = Math.round(self._frames / self._fpsTime);
        self._frames = 0; self._fpsTime = 0;
      }

      if (self.state === "playing") {
        self._updatePlaying(dt);
        if (self.toastTimer > 0) self.toastTimer = Math.max(0, self.toastTimer - dt);
        self.saveTimer += dt;
        if (self.saveTimer > 90) self.saveGame(true);
      } else {
        self.accumulator = 0;
        if (self.toastTimer > 0) self.toastTimer = Math.max(0, self.toastTimer - dt);
      }

      self.debugTimer -= dt;
      if (self.debugTimer <= 0) { self._refreshDebug(); self.debugTimer = 0.16; }

      self.underwater = self.player.eyeInWater();
      self.renderer.resize();
      self.renderer.render(self.player, self.state === "playing" ? self.target : null);
      self.ui.setWater(self.underwater);

      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  };

  MC.main = { Game: Game, SAVE_KEY: SAVE_VERSION };

  /* ---- boot ------------------------------------------------------------ */
  function boot() {
    var canvas = document.getElementById("mc-canvas");
    var game;
    try {
      game = new Game(canvas);
    } catch (err) {
      var l = document.getElementById("mc-loading");
      if (l) { l.querySelector(".t").textContent = "无法启动"; l.querySelector(".s").textContent = String(err.message || err); }
      return;
    }
    game.start();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window);
