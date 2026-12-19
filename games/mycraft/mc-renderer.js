/* MyCraft · JS port — WebGL2 renderer: chunk meshes, texture atlas, sky,
 * water pass, block highlight. Ported from renderer.py. */
(function (global) {
  "use strict";
  var MC = global.MC || (global.MC = {});
  var B = MC.blocks, W = MC.world, M = MC.math;

  var RENDER_RADIUS = 4, INITIAL_RADIUS = 3;
  var FOG_START = 46.0, FOG_END = 68.0;
  var SKY_ZENITH = [0.30, 0.55, 0.90], SKY_HORIZON = [0.70, 0.82, 0.95];
  var UNDERWATER_FOG = [0.055, 0.24, 0.42];
  var AO_FACTOR = [0.47, 0.65, 0.84, 1.0];

  // 0 +y, 1 -y, 2 +x, 3 -x, 4 +z, 5 -z (CCW from outside).
  var FACE_DEFS = [
    { normal: [0, 1, 0],  verts: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], uvs: [[0, 0], [1, 0], [1, 1], [0, 1]], shade: 1.00, tangents: [[1, 0, 0], [0, 0, 1]] },
    { normal: [0, -1, 0], verts: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], uvs: [[0, 0], [1, 0], [1, 1], [0, 1]], shade: 0.55, tangents: [[1, 0, 0], [0, 0, 1]] },
    { normal: [1, 0, 0],  verts: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], uvs: [[0, 0], [1, 0], [1, 1], [0, 1]], shade: 0.88, tangents: [[0, 1, 0], [0, 0, 1]] },
    { normal: [-1, 0, 0], verts: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], uvs: [[0, 0], [1, 0], [1, 1], [0, 1]], shade: 0.76, tangents: [[0, 1, 0], [0, 0, 1]] },
    { normal: [0, 0, 1],  verts: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], uvs: [[0, 0], [1, 0], [1, 1], [0, 1]], shade: 0.92, tangents: [[1, 0, 0], [0, 1, 0]] },
    { normal: [0, 0, -1], verts: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], uvs: [[0, 0], [1, 0], [1, 1], [0, 1]], shade: 0.82, tangents: [[1, 0, 0], [0, 1, 0]] }
  ];

  function buildAoOffsets() {
    return FACE_DEFS.map(function (face) {
      var n = face.normal, t = face.tangents, per = [];
      face.verts.forEach(function (v) {
        var signs = t.map(function (tan) {
          if (tan[0]) return v[0] === 1 ? 1 : -1;
          if (tan[1]) return v[1] === 1 ? 1 : -1;
          return v[2] === 1 ? 1 : -1;
        });
        var s1 = [n[0] + signs[0] * t[0][0], n[1] + signs[0] * t[0][1], n[2] + signs[0] * t[0][2]];
        var s2 = [n[0] + signs[1] * t[1][0], n[1] + signs[1] * t[1][1], n[2] + signs[1] * t[1][2]];
        var cor = [s1[0] + s2[0] - n[0], s1[1] + s2[1] - n[1], s1[2] + s2[2] - n[2]];
        per.push([s1, s2, cor]);
      });
      return per;
    });
  }
  var AO_OFFSETS = buildAoOffsets();

  function buildVisibility() {
    var table = new Uint8Array(256 * 256);
    for (var b = 0; b < 256; b++) {
      if (b === B.AIR || b === B.WATER) continue;
      for (var n = 0; n < 256; n++) {
        var v;
        if (n === B.AIR) v = 1;
        else if (B.WATER_BLOCK[n]) v = 1;
        else if (B.OPAQUE[n]) v = 0;
        else if (n === b && B.CULL_SAME[b]) v = 0;
        else v = 1;
        table[b * 256 + n] = v;
      }
    }
    return table;
  }
  var FACE_VISIBLE = buildVisibility();

  /* ---- shaders ---------------------------------------------------------- */

  var BLOCK_VS = [
    "#version 300 es",
    "layout(location=0) in vec3 aPos;",
    "layout(location=1) in vec2 aUV;",
    "layout(location=2) in float aLayer;",
    "layout(location=3) in float aLight;",
    "uniform mat4 uView; uniform mat4 uProj;",
    "out vec2 vUV; out float vLayer; out float vLight; out vec3 vWorld;",
    "void main(){ vUV=aUV; vLayer=aLayer; vLight=aLight; vWorld=aPos;",
    "gl_Position=uProj*uView*vec4(aPos,1.0); }"
  ].join("\n");

  var BLOCK_FS = [
    "#version 300 es",
    "precision highp float;",
    "in vec2 vUV; in float vLayer; in float vLight; in vec3 vWorld;",
    "uniform sampler2D uTex; uniform vec3 uFogColor; uniform vec3 uCamPos;",
    "uniform float uFogStart; uniform float uFogEnd; uniform vec4 uTint;",
    "uniform int uAlphaTest; uniform int uLayers;",
    "out vec4 outColor;",
    "void main(){",
    "  vec2 uv = vec2(vUV.x, (float(uLayers)-1.0-vLayer+vUV.y)/float(uLayers));",
    "  vec4 c = texture(uTex, uv);",
    "  if(uAlphaTest==1 && c.a<0.45) discard;",
    "  c *= uTint; c.rgb *= vLight;",
    "  float dist = length(vWorld-uCamPos);",
    "  float fog = clamp((dist-uFogStart)/max(uFogEnd-uFogStart,0.001),0.0,1.0);",
    "  c.rgb = mix(c.rgb,uFogColor,fog);",
    "  if(c.a<0.01) discard;",
    "  outColor=c; }"
  ].join("\n");

  var LINE_VS = [
    "#version 300 es",
    "layout(location=0) in vec3 aPos;",
    "uniform mat4 uView; uniform mat4 uProj; uniform vec3 uOffset;",
    "void main(){ gl_Position=uProj*uView*vec4(aPos+uOffset,1.0); }"
  ].join("\n");

  var LINE_FS = [
    "#version 300 es",
    "precision highp float; uniform vec4 uColor; out vec4 outColor;",
    "void main(){ outColor=uColor; }"
  ].join("\n");

  var SKY_VS = [
    "#version 300 es",
    "layout(location=0) in vec2 aPos; out vec2 vUV;",
    "void main(){ vUV=aPos*0.5+0.5; gl_Position=vec4(aPos,0.0,1.0); }"
  ].join("\n");

  var SKY_FS = [
    "#version 300 es",
    "precision highp float; in vec2 vUV;",
    "uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uForward;",
    "uniform vec3 uRight; uniform vec3 uUp; uniform vec3 uSunDir;",
    "uniform float uTanHalf; uniform float uAspect;",
    "out vec4 outColor;",
    "void main(){",
    "  vec2 ndc = vUV*2.0-1.0;",
    "  vec3 dir = normalize(uForward + uRight*(ndc.x*uTanHalf*uAspect) + uUp*(ndc.y*uTanHalf));",
    "  float h = clamp(dir.y,0.0,1.0);",
    "  vec3 col = mix(uHorizon,uZenith,pow(h,0.55));",
    "  float sunDot = max(dot(dir,uSunDir),0.0);",
    "  float disc = smoothstep(0.99972,0.99988,sunDot);",
    "  float glow = pow(sunDot,220.0)*0.08 + pow(sunDot,32.0)*0.018;",
    "  col += vec3(1.0,0.93,0.74)*(disc*0.95+glow);",
    "  outColor=vec4(col,1.0); }"
  ].join("\n");

  /* ---- GL program wrapper ---------------------------------------------- */

  function Program(gl, vsSrc, fsSrc) {
    this.gl = gl;
    this.uniforms = {};
    function compile(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        throw new Error("Shader: " + gl.getShaderInfoLog(s));
      }
      return s;
    }
    var vs = compile(gl.VERTEX_SHADER, vsSrc), fs = compile(gl.FRAGMENT_SHADER, fsSrc);
    this.handle = gl.createProgram();
    gl.attachShader(this.handle, vs); gl.attachShader(this.handle, fs);
    gl.linkProgram(this.handle);
    if (!gl.getProgramParameter(this.handle, gl.LINK_STATUS)) {
      throw new Error("Link: " + gl.getProgramInfoLog(this.handle));
    }
    gl.deleteShader(vs); gl.deleteShader(fs);
  }
  Program.prototype.use = function () { this.gl.useProgram(this.handle); };
  Program.prototype.loc = function (name) {
    var l = this.uniforms[name];
    if (l === undefined) { l = this.gl.getUniformLocation(this.handle, name); this.uniforms[name] = l; }
    return l;
  };
  Program.prototype.setInt = function (n, v) { this.gl.uniform1i(this.loc(n), v); };
  Program.prototype.setFloat = function (n, v) { this.gl.uniform1f(this.loc(n), v); };
  Program.prototype.setVec2 = function (n, x, y) { this.gl.uniform2f(this.loc(n), x, y); };
  Program.prototype.setVec3 = function (n, x, y, z) { this.gl.uniform3f(this.loc(n), x, y, z); };
  Program.prototype.setVec4 = function (n, x, y, z, w) { this.gl.uniform4f(this.loc(n), x, y, z, w); };
  Program.prototype.setMat4 = function (n, m) { this.gl.uniformMatrix4fv(this.loc(n), false, m); };

  MC._Program = Program;
  MC._FACE_DEFS = FACE_DEFS;

  /* ---- BlockRenderer ---------------------------------------------------- */

  function BlockRenderer(world, canvas, textures) {
    this.world = world;
    this.canvas = canvas;
    var gl = canvas.getContext("webgl2", {
      antialias: false, alpha: false, depth: 24, stencil: false,
      preserveDrawingBuffer: true, powerPreference: "high-performance"
    });
    if (!gl) throw new Error("WebGL2 is not available in this browser.");
    this.gl = gl;
    this.meshes = new Map();
    this.dirty = new Set();
    this.textures = textures;
    this.layers = textures.names.length;

    this.blockLayers = [];
    for (var bid = 0; bid < 256; bid++) {
      var blk = B.BLOCKS[bid];
      if (!blk || bid === B.AIR) { this.blockLayers[bid] = [0, 0, 0, 0, 0, 0]; continue; }
      var names = B.faces(blk);
      var self = this;
      this.blockLayers[bid] = names.map(function (n) { return textures.index[n]; });
    }

    this.blockProg = new Program(gl, BLOCK_VS, BLOCK_FS);
    this.lineProg = new Program(gl, LINE_VS, LINE_FS);
    this.skyProg = new Program(gl, SKY_VS, SKY_FS);

    this._setupTexture();
    this._setupSky();
    this._setupHighlight();

    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.BLEND);
  }

  BlockRenderer.prototype._setupTexture = function () {
    var gl = this.gl;
    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, this.textures.atlas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.bindTexture(gl.TEXTURE_2D, null);
  };

  BlockRenderer.prototype._setupSky = function () {
    var gl = this.gl;
    var verts = new Float32Array([-1, -1, 3, -1, -1, 3]);
    this.skyVao = gl.createVertexArray();
    this.skyVbo = gl.createBuffer();
    gl.bindVertexArray(this.skyVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyVbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    gl.bindVertexArray(null);
  };

  BlockRenderer.prototype._setupHighlight = function () {
    var gl = this.gl, c = 0.003;
    var corners = [
      [-c, -c, -c], [1 + c, -c, -c], [1 + c, -c, 1 + c], [-c, -c, 1 + c],
      [-c, 1 + c, -c], [1 + c, 1 + c, -c], [1 + c, 1 + c, 1 + c], [-c, 1 + c, 1 + c]
    ];
    var edges = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4],
                 [0, 4], [1, 5], [2, 6], [3, 7]];
    var verts = [];
    edges.forEach(function (e) {
      corners[e[0]].forEach(function (v) { verts.push(v); });
      corners[e[1]].forEach(function (v) { verts.push(v); });
    });
    this.hlVao = gl.createVertexArray();
    this.hlVbo = gl.createBuffer();
    gl.bindVertexArray(this.hlVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.hlVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    gl.bindVertexArray(null);
  };

  BlockRenderer.prototype.resize = function () {
    var w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w; this.canvas.height = h;
    }
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  };

  /* ---- meshing ---------------------------------------------------------- */

  BlockRenderer.prototype._buildPad = function (chunk) {
    var H = W.CHUNK_H, pad = new Uint8Array((H + 2) * 18 * 18);
    var blocks = chunk.blocks;
    function p(y, z, x) { return (y * 18 + z) * 18 + x; }
    function g(other, y, z, x) { return other.blocks[(y * 16 + z) * 16 + x]; }
    for (var y = 0; y < H; y++)
      for (var z = 0; z < 16; z++)
        for (var x = 0; x < 16; x++)
          pad[p(y + 1, z + 1, x + 1)] = blocks[(y * 16 + z) * 16 + x];

    var west = this.world.getChunk(chunk.cx - 1, chunk.cz);
    var east = this.world.getChunk(chunk.cx + 1, chunk.cz);
    var north = this.world.getChunk(chunk.cx, chunk.cz - 1);
    var south = this.world.getChunk(chunk.cx, chunk.cz + 1);
    if (west)  for (y = 0; y < H; y++) for (z = 0; z < 16; z++) pad[p(y + 1, z + 1, 0)] = g(west, y, z, 15);
    if (east)  for (y = 0; y < H; y++) for (z = 0; z < 16; z++) pad[p(y + 1, z + 1, 17)] = g(east, y, z, 0);
    if (north) for (y = 0; y < H; y++) for (x = 0; x < 16; x++) pad[p(y + 1, 0, x + 1)] = g(north, y, 15, x);
    if (south) for (y = 0; y < H; y++) for (x = 0; x < 16; x++) pad[p(y + 1, 17, x + 1)] = g(south, y, 0, x);

    var diag = [[-1, -1, 15, 15, 0, 0], [1, -1, 0, 15, 17, 0], [-1, 1, 15, 0, 0, 17], [1, 1, 0, 0, 17, 17]];
    diag.forEach(function (d) {
      var o = this.world.getChunk(chunk.cx + d[0], chunk.cz + d[1]);
      if (o) for (y = 0; y < H; y++) pad[p(y + 1, d[5], d[4])] = g(o, y, d[3], d[2]);
    }, this);
    return pad;
  };

  BlockRenderer.prototype.buildChunk = function (cx, cz) {
    var chunk = this.world.getChunk(cx, cz);
    if (!chunk) return 0;
    var H = W.CHUNK_H, gl = this.gl;
    var pad = this._buildPad(chunk);
    var ox = cx * 16, oz = cz * 16;
    var maxY = Math.min(chunk.maxY, H - 1), my = maxY + 1;
    var opaque = [], water = [];
    var blockLayers = this.blockLayers;

    function p(y, z, x) { return (y * 18 + z) * 18 + x; }

    for (var face = 0; face < 6; face++) {
      var def = FACE_DEFS[face], n = def.normal;
      var nb = function (y, z, x) { return pad[p(1 + y + n[1], 1 + z + n[2], 1 + x + n[0])]; };
      var centerAt = function (y, z, x) { return pad[p(1 + y, 1 + z, 1 + x)]; };
      var shade = def.shade, verts = def.verts, uvs = def.uvs, offs = AO_OFFSETS[face];

      for (var y = 0; y < my; y++) {
        for (var z = 0; z < 16; z++) {
          for (var x = 0; x < 16; x++) {
            var b = centerAt(y, z, x);
            if (b === B.AIR || b === B.WATER) continue;
            if (!FACE_VISIBLE[b * 256 + nb(y, z, x)]) continue;
            var layer = blockLayers[b][face];
            var ao = [3, 3, 3, 3];
            for (var vi = 0; vi < 4; vi++) {
              var s1 = offs[vi][0], s2 = offs[vi][1], cor = offs[vi][2];
              var o1 = B.OCCLUDES[pad[p(1 + y + s1[1], 1 + z + s1[2], 1 + x + s1[0])]];
              var o2 = B.OCCLUDES[pad[p(1 + y + s2[1], 1 + z + s2[2], 1 + x + s2[0])]];
              var oc = B.OCCLUDES[pad[p(1 + y + cor[1], 1 + z + cor[2], 1 + x + cor[0])]];
              ao[vi] = (o1 && o2) ? 0 : 3 - (o1 + o2 + oc);
            }
            var order = (ao[0] + ao[2] > ao[1] + ao[3]) ? [1, 2, 3, 1, 3, 0] : [0, 1, 2, 0, 2, 3];
            var self = this;
            order.forEach(function (idx) {
              var v = verts[idx];
              var light = shade * AO_FACTOR[ao[idx]];
              opaque.push(ox + x + v[0], y + v[1], oz + z + v[2], uvs[idx][0], uvs[idx][1], layer, light);
            });
            if (B.CUTOUT[b]) {
              order.slice().reverse().forEach(function (idx) {
                var v = verts[idx];
                var light = shade * AO_FACTOR[ao[idx]];
                opaque.push(ox + x + v[0], y + v[1], oz + z + v[2], uvs[idx][0], uvs[idx][1], layer, light);
              });
            }
          }
        }
      }
    }

    // Water: separate translucent pass.
    var sea = W.SEA_LEVEL, fullTop = false;
    if (sea < my) {
      fullTop = true;
      for (var wz = 0; wz < 16 && fullTop; wz++)
        for (var wx = 0; wx < 16; wx++) {
          if (pad[p(1 + sea, 1 + wz, 1 + wx)] !== B.WATER || pad[p(2 + sea, 1 + wz, 1 + wx)] !== B.AIR) { fullTop = false; break; }
        }
    }

    for (var face2 = 0; face2 < 6; face2++) {
      var def2 = FACE_DEFS[face2], n2 = def2.normal;
      if (fullTop && face2 === 0) continue;
      var layer2 = blockLayers[B.WATER][face2];
      var verts2 = def2.verts, uvs2 = def2.uvs, shade2 = def2.shade;
      for (var y2 = 0; y2 < my; y2++) {
        for (var z2 = 0; z2 < 16; z2++) {
          for (var x2 = 0; x2 < 16; x2++) {
            var cur = pad[p(1 + y2, 1 + z2, 1 + x2)];
            if (cur !== B.WATER) continue;
            var nbid = pad[p(1 + y2 + n2[1], 1 + z2 + n2[2], 1 + x2 + n2[0])];
            if (nbid === B.WATER || B.OPAQUE[nbid]) continue;
            var idxA = [0, 1, 2, 0, 2, 3], idxB = [2, 1, 0, 3, 2, 0];
            [idxA, idxB].forEach(function (order) {
              order.forEach(function (idx) {
                var v = verts2[idx], py = y2 + v[1];
                if (v[1] === 1) py -= 0.12;
                water.push(ox + x2 + v[0], py, oz + z2 + v[2], uvs2[idx][0], uvs2[idx][1], layer2, shade2);
              });
            });
          }
        }
      }
    }

    if (fullTop) {
      var layerT = blockLayers[B.WATER][0], yTop = sea + 1.0 - 0.12;
      var tverts = [[0, 0], [16, 0], [16, 16], [0, 16]];
      [[0, 1, 2, 0, 2, 3], [2, 1, 0, 3, 2, 0]].forEach(function (order) {
        order.forEach(function (idx) {
          var v = tverts[idx];
          water.push(ox + v[0], yTop, oz + v[1], v[0], v[1], layerT, 1.0);
        });
      });
    }

    var old = this.meshes.get(cx + "," + cz);
    if (old) { if (old.opaque) old.opaque.delete(); if (old.water) old.water.delete(); }
    var opaqueMesh = opaque.length ? this._upload(opaque) : null;
    var waterMesh = water.length ? this._upload(water) : null;
    this.meshes.set(cx + "," + cz, { opaque: opaqueMesh, water: waterMesh });
    this.dirty.delete(cx + "," + cz);
    return (opaqueMesh ? opaqueMesh.count : 0) + (waterMesh ? waterMesh.count : 0);
  };

  BlockRenderer.prototype._upload = function (arr) {
    var gl = this.gl;
    var vao = gl.createVertexArray(), vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 28, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 28, 20);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 28, 24);
    gl.bindVertexArray(null);
    return {
      vao: vao, vbo: vbo, count: arr.length / 7,
      delete: function () { gl.deleteBuffer(vbo); gl.deleteVertexArray(vao); }
    };
  };

  /* ---- streaming -------------------------------------------------------- */

  BlockRenderer.prototype.markAreaDirty = function (cx, cz) {
    for (var dx = -1; dx <= 1; dx++) for (var dz = -1; dz <= 1; dz++)
      this.dirty.add((cx + dx) + "," + (cz + dz));
  };

  BlockRenderer.prototype.markBlockDirty = function (wx, wy, wz) {
    var cx = wx >> 4, cz = wz >> 4, lx = wx & 15, lz = wz & 15;
    var xs = [cx], zs = [cz];
    if (lx === 0) xs.push(cx - 1); else if (lx === 15) xs.push(cx + 1);
    if (lz === 0) zs.push(cz - 1); else if (lz === 15) zs.push(cz + 1);
    xs.forEach(function (ax) { zs.forEach(function (az) { this.dirty.add(ax + "," + az); }, this); }, this);
  };

  BlockRenderer.prototype._coords = function (center, radius) {
    var cx = Math.floor(center[0]) >> 4, cz = Math.floor(center[2]) >> 4;
    var result = [];
    for (var dx = -radius; dx <= radius; dx++)
      for (var dz = -radius; dz <= radius; dz++) {
        var dist = dx * dx + dz * dz;
        if (dist <= radius * radius + radius) result.push([dist, cx + dx, cz + dz]);
      }
    result.sort(function (a, b) { return a[0] - b[0]; });
    return result.map(function (r) { return [r[1], r[2]]; });
  };

  BlockRenderer.prototype.prepareInitial = function (center, progress) {
    var coords = this._coords(center, INITIAL_RADIUS);
    var self = this;
    coords.forEach(function (c) { self.world.ensureChunk(c[0], c[1]); });
    coords.forEach(function (c, i) {
      self.dirty.add(c[0] + "," + c[1]);
      self.buildChunk(c[0], c[1]);
      if (progress) progress(i + 1, coords.length);
    });
  };

  BlockRenderer.prototype.updateStreaming = function (center, genBudget, meshBudget, radius) {
    genBudget = genBudget || 1; meshBudget = meshBudget || 1; radius = radius || RENDER_RADIUS;
    var coords = this._coords(center, radius), self = this, generated = 0;
    coords.forEach(function (c) {
      if (generated >= genBudget) return;
      if (!self.world.getChunk(c[0], c[1])) {
        self.world.ensureChunk(c[0], c[1]);
        self.markAreaDirty(c[0], c[1]);
        generated++;
      }
    });
    if (this.dirty.size) {
      var completed = 0;
      coords.forEach(function (c) {
        if (completed >= meshBudget) return;
        var key = c[0] + "," + c[1];
        if (self.dirty.has(key) && self.world.getChunk(c[0], c[1])) {
          self.buildChunk(c[0], c[1]);
          completed++;
        }
      });
    }
  };

  BlockRenderer.prototype.trim = function (center, keepRadius) {
    keepRadius = keepRadius || RENDER_RADIUS + 2;
    var cx = Math.floor(center[0]) >> 4, cz = Math.floor(center[2]) >> 4;
    var self = this;
    Array.from(this.meshes.keys()).forEach(function (key) {
      var parts = key.split(",");
      if (Math.abs(+parts[0] - cx) > keepRadius || Math.abs(+parts[1] - cz) > keepRadius) {
        var m = self.meshes.pop(key);
        if (m.opaque) m.opaque.delete();
        if (m.water) m.water.delete();
        self.dirty.add(key);
      }
    });
  };

  /* ---- drawing ---------------------------------------------------------- */

  BlockRenderer.prototype._drawSky = function (player, underwater) {
    if (underwater) return;
    var gl = this.gl, prog = this.skyProg;
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.CULL_FACE);
    prog.use();
    prog.setVec3("uZenith", SKY_ZENITH[0], SKY_ZENITH[1], SKY_ZENITH[2]);
    prog.setVec3("uHorizon", SKY_HORIZON[0], SKY_HORIZON[1], SKY_HORIZON[2]);
    var forward = player.direction();
    var right = [Math.cos(player.yaw), 0, Math.sin(player.yaw)];
    var up = [right[1] * forward[2] - right[2] * forward[1],
              right[2] * forward[0] - right[0] * forward[2],
              right[0] * forward[1] - right[1] * forward[0]];
    var sun = [-0.72, 0.42, -0.35];
    var sl = Math.hypot(sun[0], sun[1], sun[2]) || 1e-9;
    prog.setVec3("uForward", forward[0], forward[1], forward[2]);
    prog.setVec3("uRight", right[0], right[1], right[2]);
    prog.setVec3("uUp", up[0], up[1], up[2]);
    prog.setVec3("uSunDir", sun[0] / sl, sun[1] / sl, sun[2] / sl);
    prog.setFloat("uTanHalf", Math.tan(35 * Math.PI / 180));
    prog.setFloat("uAspect", this.canvas.width / Math.max(1, this.canvas.height));
    gl.bindVertexArray(this.skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.enable(gl.CULL_FACE); gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
  };

  BlockRenderer.prototype.render = function (player, target) {
    var gl = this.gl;
    var eye = player.eye(), forward = player.direction();
    var center = [eye[0] + forward[0], eye[1] + forward[1], eye[2] + forward[2]];
    var view = M.lookAt(eye, center);
    var aspect = this.canvas.width / Math.max(1, this.canvas.height);
    var proj = M.perspective(70.0, aspect, 0.08, 240.0);
    var underwater = player.eyeInWater();

    gl.clearColor.apply(gl, underwater ? UNDERWATER_FOG.concat([1]) : SKY_HORIZON.concat([1]));
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this._drawSky(player, underwater);

    var fogColor = underwater ? UNDERWATER_FOG : SKY_HORIZON;
    var fogStart = underwater ? 3.0 : FOG_START, fogEnd = underwater ? 24.0 : FOG_END;
    var prog = this.blockProg;
    prog.use();
    prog.setMat4("uView", view); prog.setMat4("uProj", proj);
    prog.setVec3("uFogColor", fogColor[0], fogColor[1], fogColor[2]);
    prog.setVec3("uCamPos", eye[0], eye[1], eye[2]);
    prog.setFloat("uFogStart", fogStart); prog.setFloat("uFogEnd", fogEnd);
    prog.setInt("uTex", 0); prog.setInt("uAlphaTest", 1);
    prog.setVec4("uTint", 1, 1, 1, 1);
    prog.setInt("uLayers", this.layers);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);

    var camCx = Math.floor(eye[0]) >> 4, camCz = Math.floor(eye[2]) >> 4;
    var maxDist = (RENDER_RADIUS + 0.5) * 16;
    var waterList = [];
    this.meshes.forEach(function (m, key) {
      var parts = key.split(","), kx = +parts[0], kz = +parts[1];
      var dx = (kx - camCx) * 16, dz = (kz - camCz) * 16;
      if (dx * dx + dz * dz > maxDist * maxDist) return;
      var toX = kx * 16 + 8 - eye[0], toY = 48 - eye[1], toZ = kz * 16 + 8 - eye[2];
      if (toX * forward[0] + toY * forward[1] + toZ * forward[2] < -18) return;
      if (m.opaque) { gl.bindVertexArray(m.opaque.vao); gl.drawArrays(gl.TRIANGLES, 0, m.opaque.count); }
      if (m.water) waterList.push([(kx - camCx) * (kx - camCx) + (kz - camCz) * (kz - camCz), m.water]);
    });
    gl.bindVertexArray(null);

    if (waterList.length) {
      waterList.sort(function (a, b) { return b[0] - a[0]; });
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.enable(gl.BLEND);
      gl.depthMask(false);
      prog.setInt("uAlphaTest", 0);
      prog.setVec4("uTint", 0.46, 0.72, 1.0, 0.80);
      waterList.forEach(function (w) {
        gl.bindVertexArray(w[1].vao);
        gl.drawArrays(gl.TRIANGLES, 0, w[1].count);
      });
      gl.bindVertexArray(null);
      gl.depthMask(true); gl.disable(gl.BLEND);
    }

    if (target) this._drawHighlight(view, proj, target[0]);
    gl.useProgram(null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return underwater;
  };

  BlockRenderer.prototype._drawHighlight = function (view, proj, pos) {
    var gl = this.gl, prog = this.lineProg;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.lineWidth(2.0);
    prog.use();
    prog.setMat4("uView", view); prog.setMat4("uProj", proj);
    prog.setVec3("uOffset", pos[0], pos[1], pos[2]);
    prog.setVec4("uColor", 0.04, 0.04, 0.04, 0.75);
    gl.bindVertexArray(this.hlVao);
    gl.drawArrays(gl.LINES, 0, 24);
    gl.bindVertexArray(null);
    gl.lineWidth(1.0);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  };

  BlockRenderer.prototype.screenshotDataURL = function () {
    return this.canvas.toDataURL("image/png");
  };

  MC.renderer = { BlockRenderer: BlockRenderer, RENDER_RADIUS: RENDER_RADIUS };
})(window);
