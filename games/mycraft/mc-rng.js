/* MyCraft · JS port — deterministic RNG (mulberry32).
 * Replaces numpy's default_rng (PCG64); texture distribution is visually
 * equivalent but not pixel-identical to the Python original. */
(function (global) {
  "use strict";
  var MC = global.MC || (global.MC = {});

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function RNG(seed) {
    this._next = mulberry32(seed | 0);
    this._spare = null;
  }

  RNG.prototype.next = function () { return this._next(); };
  RNG.prototype.random = function () { return this._next(); };

  // [lo, hi) half-open, like numpy integers(low, high).
  RNG.prototype.integer = function (lo, hi) {
    return lo + Math.floor(this._next() * (hi - lo));
  };

  // inclusive [lo, hi], matches the Python code's integers(-a, a+1) idiom.
  RNG.prototype.inclusive = function (lo, hi) {
    return lo + Math.floor(this._next() * (hi - lo + 1));
  };

  RNG.prototype.uniform = function (lo, hi) {
    return lo + this._next() * (hi - lo);
  };

  RNG.prototype.normal = function (mean, sd) {
    if (this._spare !== null) {
      var v = this._spare; this._spare = null;
      return mean + sd * v;
    }
    var u = 0, v = 0, s = 0;
    do {
      u = this._next() * 2 - 1;
      v = this._next() * 2 - 1;
      s = u * u + v * v;
    } while (s >= 1 || s === 0);
    var m = Math.sqrt(-2 * Math.log(s) / s);
    this._spare = v * m;
    return mean + sd * (u * m);
  };

  MC.RNG = RNG;
})(window);
