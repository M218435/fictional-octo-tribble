/* MyCraft · JS port — block registry and fast lookup tables.
 * Ported from blocks.py. */
(function (global) {
  "use strict";
  var MC = global.MC || (global.MC = {});

  var AIR = 0, GRASS = 1, DIRT = 2, STONE = 3, SAND = 4, LOG = 5, LEAVES = 6,
      PLANKS = 7, COBBLESTONE = 8, GLASS = 9, WATER = 10, BEDROCK = 11,
      BRICK = 12, SNOW = 13, COAL_ORE = 14, IRON_ORE = 15, GLOWSTONE = 16;

  var DEFS = [
    // id, key, name, top, side, bottom, icon, props
    [AIR,        "air",         "空气",   "air",         "air",         "air",     "air",     { solid: false, opaque: false, occludes: false }],
    [GRASS,      "grass",       "草方块", "grass_top",   "grass_side",  "dirt",    "grass_top", {}],
    [DIRT,       "dirt",        "泥土",   "dirt",        "dirt",        "dirt",    "dirt",    {}],
    [STONE,      "stone",       "石头",   "stone",       "stone",       "stone",   "stone",   {}],
    [SAND,       "sand",       "沙子",   "sand",        "sand",        "sand",    "sand",    {}],
    [LOG,        "log",         "原木",   "log_top",     "log_side",    "log_top", "log_side",{}],
    [LEAVES,     "leaves",      "树叶",   "leaves",      "leaves",      "leaves",  "leaves",  { opaque: false, cutout: true, cullSame: true, occludes: true }],
    [PLANKS,     "planks",      "木板",   "planks",      "planks",      "planks",  "planks",  {}],
    [COBBLESTONE,"cobblestone", "圆石",   "cobblestone", "cobblestone", "cobblestone","cobblestone", {}],
    [GLASS,      "glass",       "玻璃",   "glass",       "glass",       "glass",   "glass",   { opaque: false, cutout: true, cullSame: true, occludes: false }],
    [WATER,      "water",       "水",     "water",       "water",       "water",   "water",   { solid: false, opaque: false, water: true, cullSame: true, occludes: false }],
    [BEDROCK,    "bedrock",     "基岩",   "bedrock",     "bedrock",     "bedrock", "bedrock", { unbreakable: true }],
    [BRICK,      "brick",       "红砖",   "brick",       "brick",       "brick",   "brick",   {}],
    [SNOW,       "snow",        "雪",     "snow",        "snow",        "snow",    "snow",    {}],
    [COAL_ORE,   "coal_ore",    "煤矿石", "coal_ore",    "coal_ore",    "coal_ore","coal_ore",{}],
    [IRON_ORE,   "iron_ore",    "铁矿石", "iron_ore",    "iron_ore",    "iron_ore","iron_ore",{}],
    [GLOWSTONE,  "glowstone",   "萤石",   "glowstone",   "glowstone",   "glowstone","glowstone", {}]
  ];

  var BLOCKS = [];
  DEFS.forEach(function (d) {
    var p = d[7] || {};
    BLOCKS[d[0]] = {
      id: d[0], key: d[1], name: d[2],
      top: d[3], side: d[4], bottom: d[5], icon: d[6],
      solid: p.solid !== false,
      opaque: p.opaque !== false,
      cutout: !!p.cutout,
      water: !!p.water,
      unbreakable: !!p.unbreakable,
      cullSame: !!p.cullSame,
      occludes: p.occludes !== false
    };
  });

  function _table(pred) {
    var t = new Uint8Array(256);
    for (var i = 0; i < 256; i++) t[i] = pred(BLOCKS[i], i) ? 1 : 0;
    return t;
  }

  var SOLID = _table(function (b) { return b && b.solid; });
  var OPAQUE = _table(function (b) { return b && b.opaque; });
  var CUTOUT = _table(function (b) { return b && b.cutout; });
  var WATER_BLOCK = _table(function (b) { return b && b.water; });
  var CULL_SAME = _table(function (b) { return b && b.cullSame; });
  var OCCLUDES = _table(function (b) { return b && b.occludes; });
  var UNBREAKABLE = _table(function (b) { return b && b.unbreakable; });
  var REPLACEABLE = new Uint8Array(256);
  REPLACEABLE[AIR] = 1; REPLACEABLE[WATER] = 1;

  var HOTBAR = [GRASS, DIRT, STONE, COBBLESTONE, SAND, LOG, PLANKS, LEAVES, GLASS];

  var BLOCK_NAMES = {};
  BLOCKS.forEach(function (b) { if (b) BLOCK_NAMES[b.id] = b.name; });

  // Faces ordered like renderer.py FACE_DEFS: +y, -y, +x, -x, +z, -z.
  function faces(block) {
    return [block.top, block.bottom, block.side, block.side, block.side, block.side];
  }

  MC.blocks = {
    AIR: AIR, GRASS: GRASS, DIRT: DIRT, STONE: STONE, SAND: SAND, LOG: LOG,
    LEAVES: LEAVES, PLANKS: PLANKS, COBBLESTONE: COBBLESTONE, GLASS: GLASS,
    WATER: WATER, BEDROCK: BEDROCK, BRICK: BRICK, SNOW: SNOW, COAL_ORE: COAL_ORE,
    IRON_ORE: IRON_ORE, GLOWSTONE: GLOWSTONE,
    BLOCKS: BLOCKS, SOLID: SOLID, OPAQUE: OPAQUE, CUTOUT: CUTOUT,
    WATER_BLOCK: WATER_BLOCK, CULL_SAME: CULL_SAME, OCCLUDES: OCCLUDES,
    UNBREAKABLE: UNBREAKABLE, REPLACEABLE: REPLACEABLE, HOTBAR: HOTBAR,
    BLOCK_NAMES: BLOCK_NAMES, faces: faces
  };
})(window);
