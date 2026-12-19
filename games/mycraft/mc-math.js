/* MyCraft · JS port — 4x4 matrix / vector helpers (column-major Float32Array).
 * Ported from renderer.py: perspective / look_at. */
(function (global) {
  "use strict";

  var MC = global.MC || (global.MC = {});

  function perspective(fovDeg, aspect, near, far) {
    var f = 1.0 / Math.tan(fovDeg * Math.PI / 360.0);
    var nf = 1.0 / (near - far);
    var m = new Float32Array(16);
    m[0] = f / aspect;
    m[5] = f;
    m[10] = (far + near) * nf;
    m[11] = -1.0;
    m[14] = 2.0 * far * near * nf;
    return m;
  }

  function _norm3(v) {
    var l = Math.hypot(v[0], v[1], v[2]) || 1e-9;
    return [v[0] / l, v[1] / l, v[2] / l];
  }

  function _cross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ];
  }

  function lookAt(eye, center, up) {
    var fwd = _norm3([center[0] - eye[0], center[1] - eye[1], center[2] - eye[2]]);
    var side = _norm3(_cross(fwd, up || [0, 1, 0]));
    var trueUp = _cross(side, fwd);
    var m = new Float32Array(16);
    // column-major: columns are side, trueUp, -fwd, translation
    m[0] = side[0];  m[1] = trueUp[0];  m[2] = -fwd[0];  m[3] = 0;
    m[4] = side[1];  m[5] = trueUp[1];  m[6] = -fwd[1];  m[7] = 0;
    m[8] = side[2];  m[9] = trueUp[2];  m[10] = -fwd[2]; m[11] = 0;
    m[12] = -(side[0] * eye[0] + side[1] * eye[1] + side[2] * eye[2]);
    m[13] = -(trueUp[0] * eye[0] + trueUp[1] * eye[1] + trueUp[2] * eye[2]);
    m[14] = fwd[0] * eye[0] + fwd[1] * eye[1] + fwd[2] * eye[2];
    m[15] = 1;
    return m;
  }

  // A * B, column-major.
  function mul(a, b) {
    var out = new Float32Array(16);
    for (var c = 0; c < 4; c++) {
      for (var r = 0; r < 4; r++) {
        out[c * 4 + r] =
          a[0 * 4 + r] * b[c * 4 + 0] +
          a[1 * 4 + r] * b[c * 4 + 1] +
          a[2 * 4 + r] * b[c * 4 + 2] +
          a[3 * 4 + r] * b[c * 4 + 3];
      }
    }
    return out;
  }

  MC.math = { perspective: perspective, lookAt: lookAt, mul: mul };
})(window);
