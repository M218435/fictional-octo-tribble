/* MyCraft · JS port — DOM HUD: menu, pause, hotbar, debug, toast, touch controls.
 * Ported from ui.py / game.py UI drawing. */
(function (global) {
  "use strict";
  var MC = global.MC || (global.MC = {});

  var CSS = [
    "#mc-ui, #mc-ui *{box-sizing:border-box;-webkit-tap-highlight-color:transparent;}",
    "#mc-ui{position:fixed;inset:0;pointer-events:none;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;color:#f5f5f5;}",
    ".mc-overlay{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;pointer-events:auto;}",
    ".mc-overlay.on{display:flex;}",
    "#mc-loading{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#0e131a;z-index:40;}",
    "#mc-loading.hide{display:none;}",
    "#mc-loading .t{font:700 30px/1 Georgia,'Songti SC',serif;letter-spacing:.22em;color:#a9d78b;}",
    "#mc-loading .bar{width:min(56vw,260px);height:4px;background:rgba(169,215,139,.16);overflow:hidden;border-radius:2px;}",
    "#mc-loading .bar i{display:block;height:100%;width:0;background:#a9d78b;transition:width .15s linear;}",
    "#mc-loading .s{font-size:12.5px;color:#cfd8c8;letter-spacing:.08em;}",
    "#mc-menu{background:rgba(4,8,10,.62);}",
    "#mc-menu h1{margin:0;font:700 clamp(34px,7vw,52px)/1 Georgia,'Songti SC',serif;letter-spacing:.02em;color:#f8f7ee;}",
    "#mc-menu .sub{margin:12px 0 0;color:#abdba9;font-size:clamp(15px,2.6vw,20px);}",
    "#mc-menu .rule{width:190px;height:3px;background:rgba(123,180,107,.66);margin:18px 0 26px;}",
    "#mc-menu .panel{display:flex;gap:48px;padding:26px 34px;border:1px solid rgba(110,132,112,.66);border-radius:6px;background:rgba(7,11,15,.82);}",
    "#mc-menu .col{display:flex;flex-direction:column;gap:14px;}",
    "#mc-menu .row{display:flex;gap:14px;font-size:14px;}",
    "#mc-menu .key{color:#f6de98;min-width:96px;}",
    "#mc-menu .desc{color:#e1e6e1;}",
    "#mc-menu .prompt{margin-top:30px;font:700 clamp(18px,3vw,24px)/1 Georgia,serif;color:#fff6d2;animation:mcpulse 1.6s ease-in-out infinite;}",
    "#mc-menu .seed{margin-top:16px;font-size:13px;color:#82918c;}",
    "@keyframes mcpulse{0%,100%{opacity:.62}50%{opacity:1}}",
    "#mc-pause{background:rgba(3,5,8,.65);}",
    "#mc-pause .panel{display:flex;flex-direction:column;align-items:center;gap:14px;padding:34px 48px;border:1px solid rgba(110,132,112,.7);border-radius:6px;background:rgba(7,11,15,.9);}",
    "#mc-pause h2{margin:0;font:700 clamp(26px,4vw,34px)/1 Georgia,serif;color:#f5f4ea;}",
    "#mc-pause .saved{color:#a0cd9b;font-size:15px;}",
    "#mc-pause .cont{margin-top:6px;font:700 clamp(17px,2.6vw,22px)/1 Georgia,serif;color:#fff4cd;animation:mcpulse 1.6s ease-in-out infinite;}",
    "#mc-pause .keys{font-size:13px;color:#b4bbb9;}",
    "#mc-hud{position:absolute;inset:0;display:none;}",
    "#mc-hud.on{display:block;}",
    "#mc-crosshair{position:absolute;left:50%;top:50%;width:22px;height:2px;background:#eeeeeb;transform:translate(-50%,-50%);box-shadow:0 0 2px #000;}",
    "#mc-crosshair:before{content:'';position:absolute;left:50%;top:50%;width:2px;height:22px;background:#eeeeeb;transform:translate(-50%,-50%);box-shadow:0 0 2px #000;}",
    "#mc-debug{position:absolute;left:18px;top:18px;padding:10px 14px;border:1px solid rgba(92,110,100,.55);border-radius:4px;background:rgba(6,9,12,.6);font:12.5px/1.55 ui-monospace,Consolas,monospace;color:#dce2e2;white-space:pre;}",
    "#mc-hotbar{position:absolute;left:50%;bottom:28px;transform:translateX(-50%);display:flex;gap:4px;padding:8px;border:1px solid rgba(95,105,100,.5);border-radius:6px;background:rgba(8,10,13,.58);}",
    "#mc-slot{position:relative;width:52px;height:52px;border:2px solid rgba(80,82,84,.85);border-radius:3px;background:rgba(26,29,32,.82);background-size:52px 52px;background-position:center;}",
    "#mc-slot.sel{border-color:#fff2c8;background:rgba(55,60,52,.92);}",
    "#mc-slot .idx{position:absolute;left:3px;top:1px;font:9px ui-monospace,monospace;color:#9aa;}",
    "#mc-slot-name{position:absolute;left:50%;bottom:92px;transform:translateX(-50%);padding:5px 14px;border:1px solid rgba(110,110,100,.6);border-radius:4px;background:rgba(8,10,13,.7);color:#ffefbe;font-size:15px;white-space:nowrap;}",
    "#mc-toast{position:absolute;left:50%;bottom:160px;transform:translateX(-50%);padding:8px 18px;border:1px solid rgba(120,150,120,.6);border-radius:4px;background:rgba(8,10,13,.72);color:#e6f0dc;font-size:14px;opacity:0;transition:opacity .25s;white-space:nowrap;}",
    "#mc-toast.on{opacity:1;}",
    "#mc-hint{position:absolute;right:20px;bottom:28px;font-size:12.5px;color:#d2d6d2;opacity:.7;}",
    "#mc-water{position:absolute;inset:0;background:rgba(24,96,170,.21);display:none;}",
    "#mc-water.on{display:block;}",
    "#mc-touch{position:absolute;inset:0;display:none;pointer-events:none;}",
    "#mc-touch.on{display:block;}",
    "#mc-stick{position:absolute;left:26px;bottom:34px;width:112px;height:112px;border:1px solid rgba(255,255,255,.25);border-radius:50%;background:rgba(255,255,255,.06);pointer-events:auto;}",
    "#mc-stick .knob{position:absolute;left:50%;top:50%;width:48px;height:48px;margin:-24px 0 0 -24px;border-radius:50%;background:rgba(255,255,255,.32);}",
    ".mc-tbtn{position:absolute;pointer-events:auto;border:1px solid rgba(255,255,255,.3);border-radius:50%;background:rgba(255,255,255,.12);color:#fff;font:700 15px/1 sans-serif;display:flex;align-items:center;justify-content:center;user-select:none;}",
    "#mc-btn-break{right:30px;bottom:40px;width:74px;height:74px;}",
    "#mc-btn-place{right:120px;bottom:64px;width:58px;height:58px;}",
    "#mc-btn-jump{right:44px;bottom:132px;width:56px;height:56px;}",
    ".mc-tbtn.active{background:rgba(255,255,255,.3);}"
  ].join("\n");

  function UI(textures) {
    this.textures = textures;
    this.touch = {
      active: false, moveX: 0, moveY: 0, lookDX: 0, lookDY: 0,
      jump: false, breakHeld: false, placeHeld: false, fly: false
    };
    this._slotHandlers = [];
    this._build();
  }

  UI.prototype._build = function () {
    var style = document.createElement("style");
    style.textContent = CSS;
    document.head.appendChild(style);

    var root = document.createElement("div");
    root.id = "mc-ui";
    root.innerHTML =
      '<div id="mc-loading"><div class="t">MYCRAFT</div><div class="bar"><i></i></div><div class="s">正在生成方块世界 <b>0%</b></div></div>' +
      '<div id="mc-menu" class="mc-overlay">' +
        '<h1>MYCRAFT</h1><div class="sub">JS 版 · 我的世界</div><div class="rule"></div>' +
        '<div class="panel"><div class="col">' +
          '<div class="row"><span class="key">W A S D</span><span class="desc">移动</span></div>' +
          '<div class="row"><span class="key">空格</span><span class="desc">跳跃 / 上升</span></div>' +
          '<div class="row"><span class="key">鼠标</span><span class="desc">环顾四周</span></div>' +
          '<div class="row"><span class="key">左键</span><span class="desc">破坏方块</span></div>' +
        '</div><div class="col">' +
          '<div class="row"><span class="key">右键</span><span class="desc">放置方块</span></div>' +
          '<div class="row"><span class="key">1-9 / 滚轮</span><span class="desc">选择方块</span></div>' +
          '<div class="row"><span class="key">F</span><span class="desc">切换飞行模式</span></div>' +
          '<div class="row"><span class="key">ESC</span><span class="desc">暂停 / 释放鼠标</span></div>' +
        '</div></div>' +
        '<div class="prompt">点击进入世界</div><div class="seed" id="mc-menu-seed"></div>' +
      '</div>' +
      '<div id="mc-pause" class="mc-overlay"><div class="panel">' +
        '<h2>游戏已暂停</h2><div class="saved">世界已自动保存</div>' +
        '<div class="cont">点击继续 / 按 ESC 返回游戏</div>' +
        '<div class="keys">F5 保存世界 · F2 截图 · R 回到出生点</div>' +
      '</div></div>' +
      '<div id="mc-hud">' +
        '<div id="mc-water"></div><div id="mc-crosshair"></div><div id="mc-debug"></div>' +
        '<div id="mc-hotbar"></div><div id="mc-slot-name"></div><div id="mc-toast"></div><div id="mc-hint">ESC 暂停 · F5 保存</div>' +
      '</div>' +
      '<div id="mc-touch">' +
        '<div id="mc-stick"><div class="knob"></div></div>' +
        '<div id="mc-btn-jump" class="mc-tbtn">跳</div>' +
        '<div id="mc-btn-place" class="mc-tbtn">放</div>' +
        '<div id="mc-btn-break" class="mc-tbtn">挖</div>' +
      '</div>';
    document.body.appendChild(root);

    this.el = {
      loading: root.querySelector("#mc-loading"),
      loadBar: root.querySelector("#mc-loading .bar i"),
      loadText: root.querySelector("#mc-loading .s b"),
      menu: root.querySelector("#mc-menu"),
      menuSeed: root.querySelector("#mc-menu-seed"),
      pause: root.querySelector("#mc-pause"),
      hud: root.querySelector("#mc-hud"),
      debug: root.querySelector("#mc-debug"),
      hotbar: root.querySelector("#mc-hotbar"),
      slotName: root.querySelector("#mc-slot-name"),
      toast: root.querySelector("#mc-toast"),
      water: root.querySelector("#mc-water"),
      touch: root.querySelector("#mc-touch"),
      stick: root.querySelector("#mc-stick"),
      knob: root.querySelector("#mc-stick .knob")
    };

    this._buildHotbar();
    this._bindTouch();
  };

  UI.prototype._buildHotbar = function () {
    var B = MC.blocks;
    var self = this;
    var iconUrl = this.textures.iconCanvas.toDataURL("image/png");
    B.HOTBAR.forEach(function (bid, i) {
      var slot = document.createElement("div");
      slot.className = "mc-slot";
      slot.style.backgroundImage = "url(" + iconUrl + ")";
      slot.style.backgroundPosition = (-i * 52) + "px 0";
      slot.dataset.index = i;
      var idx = document.createElement("span"); idx.className = "idx"; idx.textContent = i + 1;
      slot.appendChild(idx);
      slot.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        self._slotHandlers.forEach(function (fn) { fn(i); });
      });
      self.el.hotbar.appendChild(slot);
    });
  };

  UI.prototype.onSelectSlot = function (fn) { this._slotHandlers.push(fn); };

  UI.prototype.setScreen = function (state) {
    this.el.menu.classList.toggle("on", state === "menu");
    this.el.pause.classList.toggle("on", state === "paused");
    this.el.hud.classList.toggle("on", state === "playing");
    this.el.touch.classList.toggle("on", state === "playing" && this.touch.active);
  };

  UI.prototype.setSeed = function (seed) {
    this.el.menuSeed.textContent = "世界种子 " + seed + " · 自动保存已开启";
  };

  UI.prototype.setSelected = function (selected) {
    var slots = this.el.hotbar.querySelectorAll(".mc-slot");
    slots.forEach(function (s, i) { s.classList.toggle("sel", i === selected); });
    var B = MC.blocks;
    this.el.slotName.textContent = MC.blocks.BLOCK_NAMES[B.HOTBAR[selected]];
  };

  UI.prototype.setDebug = function (lines) {
    this.el.debug.textContent = lines.join("\n");
  };

  UI.prototype.setWater = function (on) { this.el.water.classList.toggle("on", on); };

  UI.prototype.toast = function (text) {
    var self = this;
    this.el.toast.textContent = text;
    this.el.toast.classList.add("on");
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(function () { self.el.toast.classList.remove("on"); }, 2400);
  };

  UI.prototype.showLoading = function (frac) {
    this.el.loading.classList.remove("hide");
    this.el.loadBar.style.width = Math.round(frac * 100) + "%";
    this.el.loadText.textContent = Math.round(frac * 100) + "%";
  };
  UI.prototype.hideLoading = function () { this.el.loading.classList.add("hide"); };

  UI.prototype._bindTouch = function () {
    var self = this;
    var isTouch = ("ontouchstart" in window) || (navigator.maxTouchPoints > 0);
    if (!isTouch) return;
    this.touch.active = true;

    var stick = this.el.stick, knob = this.el.knob;
    var stickId = null, origin = [0, 0];
    var R = 40;

    function stickMove(x, y) {
      var dx = x - origin[0], dy = y - origin[1];
      var len = Math.hypot(dx, dy);
      if (len > R) { dx = dx / len * R; dy = dy / len * R; }
      knob.style.transform = "translate(" + dx + "px," + dy + "px)";
      self.touch.moveX = dx / R; self.touch.moveY = dy / R;
    }
    stick.addEventListener("pointerdown", function (e) {
      stickId = e.pointerId; stick.setPointerCapture(stickId);
      var r = stick.getBoundingClientRect();
      origin = [r.left + r.width / 2, r.top + r.height / 2];
      stickMove(e.clientX, e.clientY);
      e.preventDefault(); e.stopPropagation();
    });
    stick.addEventListener("pointermove", function (e) {
      if (e.pointerId === stickId) { stickMove(e.clientX, e.clientY); e.stopPropagation(); }
    });
    function stickEnd(e) {
      if (e.pointerId !== stickId) return;
      stickId = null; self.touch.moveX = 0; self.touch.moveY = 0;
      knob.style.transform = "translate(0,0)";
    }
    stick.addEventListener("pointerup", stickEnd);
    stick.addEventListener("pointercancel", stickEnd);

    // Look drag: anywhere outside the movement stick / action buttons.
    var lookId = null, last = [0, 0];
    var lookZone = document;
    function isControl(t) { return t.closest && (t.closest("#mc-stick") || t.closest(".mc-tbtn")); }
    lookZone.addEventListener("pointerdown", function (e) {
      if (isControl(e.target) || lookId !== null) return;
      lookId = e.pointerId; last = [e.clientX, e.clientY];
    });
    lookZone.addEventListener("pointermove", function (e) {
      if (e.pointerId !== lookId) return;
      self.touch.lookDX += e.clientX - last[0];
      self.touch.lookDY += e.clientY - last[1];
      last = [e.clientX, e.clientY];
    });
    function lookEnd(e) { if (e.pointerId === lookId) lookId = null; }
    lookZone.addEventListener("pointerup", lookEnd);
    lookZone.addEventListener("pointercancel", lookEnd);

    function bindBtn(btn, key, isToggle) {
      btn.addEventListener("pointerdown", function (e) {
        e.preventDefault(); e.stopPropagation(); btn.classList.add("active");
        if (isToggle) self.touch.fly = true; else self.touch[key] = true;
      });
      function release() { btn.classList.remove("active"); if (!isToggle) self.touch[key] = false; }
      btn.addEventListener("pointerup", release);
      btn.addEventListener("pointercancel", release);
    }
    bindBtn(document.getElementById("mc-btn-break"), "breakHeld");
    bindBtn(document.getElementById("mc-btn-place"), "placeHeld");
    bindBtn(document.getElementById("mc-btn-jump"), "jump");
    var flyBtn = document.createElement("div");
    flyBtn.className = "mc-tbtn"; flyBtn.id = "mc-btn-fly"; flyBtn.textContent = "飞";
    flyBtn.style.right = "176px"; flyBtn.style.bottom = "88px"; flyBtn.style.width = "52px"; flyBtn.style.height = "52px";
    this.el.touch.appendChild(flyBtn);
    bindBtn(flyBtn, "fly", true);
  };

  MC.ui = { UI: UI };
})(window);
