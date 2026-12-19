/* Oil Wars — util: namespace, RNG, hex math (axial coordinates, pointy-top) */
(function () {
  const OW = (globalThis.OW = globalThis.OW || {});

  /* Deterministic PRNG (mulberry32) */
  OW.mulberry32 = function (seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  OW.shuffle = function (arr, rand) {
    rand = rand || Math.random;
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  };

  OW.clamp = function (v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; };

  /* ---------------- Hex math (axial coords, pointy-top) ---------------- */
  const SQRT3 = Math.sqrt(3);
  OW.hex = {
    DIRS: [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]],
    key: (q, r) => q + "," + r,
    parseKey: (k) => { const p = k.split(","); return [Number(p[0]), Number(p[1])]; },
    dist: function (q1, r1, q2, r2) {
      return (Math.abs(q1 - q2) + Math.abs(r1 - r2) + Math.abs(q1 + r1 - q2 - r2)) / 2;
    },
    cellsInRadius: function (R) {
      const out = [];
      for (let q = -R; q <= R; q++) {
        const r1 = Math.max(-R, -q - R), r2 = Math.min(R, -q + R);
        for (let r = r1; r <= r2; r++) out.push({ q, r });
      }
      return out;
    },
    neighbors: function (q, r) {
      return OW.hex.DIRS.map((d) => ({ q: q + d[0], r: r + d[1], key: OW.hex.key(q + d[0], r + d[1]) }));
    },
    /* pointy-top pixel position of hex center */
    pixel: function (q, r, size) {
      return { x: size * SQRT3 * (q + r / 2), y: size * 1.5 * r };
    },
    corners: function (cx, cy, size) {
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 180) * (60 * i - 30);
        pts.push({ x: cx + size * Math.cos(ang), y: cy + size * Math.sin(ang) });
      }
      return pts;
    },
    pixelToHex: function (px, py, size) {
      const q = (SQRT3 / 3 * px - 1 / 3 * py) / size;
      const r = (2 / 3 * py) / size;
      let x = q, z = r, y = -x - z;
      let rx = Math.round(x), ry = Math.round(y), rz = Math.round(z);
      const dx = Math.abs(rx - x), dy = Math.abs(ry - y), dz = Math.abs(rz - z);
      if (dx > dy && dx > dz) rx = -ry - rz;
      else if (dy > dz) ry = -rx - rz;
      else rz = -rx - ry;
      return { q: rx, r: rz };
    },
  };

  /* ---------------- Game constants ---------------- */
  OW.C = {
    MAP_RADIUS: 16,         // large irregular map, about 800 provinces
    PLAYER_COUNT: 24,        // 1 human + 23 AI
    START_GOLD: 36,
    NORMAL_INCOME: 1,
    OIL_INCOME: 10,
    TOWER_COST: 15,
    TOWER_DEFENSE: 2,        // same as a spearman; never stacks with garrison
    MAX_ARMY: 4,
    DOMINATION: 0.5,        // win by holding > 50% of ALL cells
    NEUTRAL_SHARE: 0.16,     // ~16% of map stays neutral at start
    OIL_MIN_DIST: 3,        // min hex distance between oil fields
    BASE_HEX: 36,           // base hex size in px (before zoom)
  };

  /* Unit levels 1..4. Strength of an army == its level (merge sums, cap 4). */
  OW.UNITS = {
    1: { name: "Крестьянин", upkeep: 2, desc: "Лёгкое ополчение" },
    2: { name: "Копейщик", upkeep: 6, desc: "Пехота с копьём и щитом" },
    3: { name: "Рыцарь", upkeep: 17, desc: "Тяжёлая конница" },
    4: { name: "Паладин", upkeep: 40, desc: "Элитный тяжёлый воин" },
  };
  /* Cost to reach level n (hire at 1, upgrade to n): 4*n gold */
  OW.costToLevel = function (n) { return [0, 5, 14, 30, 55][n] || 55; };

  const palette = ["#22c55e","#ef4444","#3b82f6","#a855f7","#f97316","#06b6d4","#ec4899","#b45309","#84cc16","#0ea5e9","#e11d48","#8b5cf6","#14b8a6","#f59e0b","#64748b","#d946ef","#65a30d","#0284c7","#be123c","#7c3aed","#0f766e","#ca8a04","#475569","#c2410c","#16a34a"];
  const names = ["Вы","Алый престол","Лазурная империя","Фиолетовое королевство","Янтарный союз","Бирюзовая орда","Розовый легион","Каменный дом","Изумрудный край","Северный союз","Багряная марка","Сиреневый двор","Морская держава","Золотая лига","Стальной бастион","Аметистовый трон","Зелёные холмы","Сапфировый берег","Красная корона","Пурпурный союз","Тихая гавань","Солнечное княжество","Серые горы","Медный удел"];
  OW.PLAYERS_DEF = names.slice(0, OW.C.PLAYER_COUNT).map((name, i) => ({ name, color: palette[i], isAI: i !== 0 }));
})();
