/* Oil Wars — engine: game state, economy, combat, towers, victory/defeat, save/load.
   Pure logic (no DOM) so it can be unit-tested in Node. */
(function () {
  const OW = globalThis.OW = globalThis.OW || {};
  const C = () => OW.C;

  /* ---------------- storage (LocalStorage in browser, in-memory in Node) ---------------- */
  const SAVE_KEY = "oilwars.save.v2";
  OW.SAVE_KEY = SAVE_KEY;
  const storage = (function () {
    if (typeof localStorage !== "undefined") return localStorage;
    const m = {};
    return {
      getItem: (k) => (k in m ? m[k] : null),
      setItem: (k, v) => { m[k] = String(v); },
      removeItem: (k) => { delete m[k]; },
    };
  })();

  OW.AUTOSAVE = true; // tests can set false to speed up simulations
  OW.save = function (state) {
    if (OW.AUTOSAVE === false) return true;
    try { storage.setItem(SAVE_KEY, JSON.stringify(state)); return true; }
    catch (e) { return false; }
  };
  OW.load = function () {
    try {
      const s = storage.getItem(SAVE_KEY);
      if (!s) return null;
      const st = JSON.parse(s);
      if (!st || !st.cells || !st.players || !st.cellList) return null;
      return st;
    } catch (e) { return null; }
  };
  OW.hasSave = function () { return storage.getItem(SAVE_KEY) != null; };
  OW.clearSave = function () { try { storage.removeItem(SAVE_KEY); } catch (e) {} };

  /* ---------------- helpers ---------------- */
  OW.log = function (state, type, text) {
    state.log.unshift({ type, text, round: state.round });
    if (state.log.length > 250) state.log.length = 250;
  };

  OW.cell = (state, key) => state.cells[key];
  OW.neighbors = function (state, key) {
    const [q, r] = OW.hex.parseKey(key);
    const out = [];
    for (const n of OW.hex.neighbors(q, r)) if (state.cells[n.key]) out.push(n.key);
    return out;
  };
  OW.adjacent = function (state, a, b) {
    const [q1, r1] = OW.hex.parseKey(a), [q2, r2] = OW.hex.parseKey(b);
    const dq = q2 - q1, dr = r2 - r1;
    return OW.hex.DIRS.some((d) => d[0] === dq && d[1] === dr);
  };

  /* Reachable friendly provinces: up to 3 hexes through own empty, non-tower land. */
  OW.moveRange = function (state, fromKey, maxSteps) {
    const from = state.cells[fromKey];
    if (!from || !from.army) return [];
    const pid = from.army.owner, seen = new Set([fromKey]), queue = [{ key:fromKey, d:0 }], out = [];
    while (queue.length) {
      const cur = queue.shift();
      if (cur.d >= maxSteps) continue;
      for (const nk of OW.neighbors(state, cur.key)) {
        if (seen.has(nk)) continue;
        const c = state.cells[nk];
        if (c.owner !== pid || c.tower) continue;
        seen.add(nk); out.push(nk);
        if (!c.army) queue.push({ key:nk, d:cur.d+1 });
      }
    }
    return out;
  };

  OW.countProvinces = function (state, pid) {
    let total = 0, oil = 0, towers = 0, armyPower = 0;
    for (const k of state.cellList) {
      const c = state.cells[k];
      if (c.owner === pid) {
        total++;
        if (c.oil) oil++;
        if (c.tower) towers++;
        if (c.army) armyPower += c.army.str;
      }
    }
    return { total, oil, towers, armyPower };
  };

  OW.economyOf = function (state, pid) {
    const p = OW.countProvinces(state, pid);
    return {
      normal: p.total - p.oil,
      oil: p.oil,
      income: (p.total - p.oil) * C().NORMAL_INCOME + p.oil * C().OIL_INCOME,
      upkeep: state.cellList.reduce((sum, k) => { const c = state.cells[k]; return sum + (c.owner === pid && c.army ? OW.UNITS[c.army.str].upkeep : 0); }, 0),
    };
  };

  /* Defense of a province: max(garrison, tower protection) — tower and troops NEVER stack. */
  OW.defenseOf = function (state, key) {
    const c = state.cells[key];
    if (!c) return 0;
    const garrison = c.army ? c.army.str : 0;
    let tower = 0;
    if (c.owner >= 0) {
      for (const nk of OW.neighbors(state, key)) {
        const nc = state.cells[nk];
        if (nc && nc.owner === c.owner && nc.tower) { tower = C().TOWER_DEFENSE; break; }
      }
    }
    return Math.max(garrison, tower);
  };

  /* Battle prediction: attacker wins iff A > D; survivors = A - D (>=1). */
  OW.predict = function (state, fromKey, toKey) {
    const from = state.cells[fromKey], to = state.cells[toKey];
    const A = from && from.army ? from.army.str : 0;
    const D = to ? OW.defenseOf(state, toKey) : 0;
    return { A, D, win: A > D, remain: A - D };
  };

  /* ---------------- new game ---------------- */
  OW.newGame = function (seed) {
    if (seed == null) seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
    seed = seed >>> 0;
    const map = OW.genMap(seed);
    const players = OW.PLAYERS_DEF.map((d, i) => ({
      id: i, name: d.name, color: d.color, isAI: d.isAI, alive: true,
      gold: C().START_GOLD, lastEconomy: null,
    }));
    const state = {
      version: 1, seed, round: 1, phase: "player",
      R: map.R, cells: map.cells, cellList: map.cellList,
      players, selected: null, hover: null,
      winner: null, endReason: null, log: [],
    };
    // shuffle which empire gets which whole territory
    // (the first generated capital sits near the map center and is naturally weaker)
    const capOrder = OW.shuffle(map.capitals.map((_, i) => i), Math.random);
    const ownerMap = {}; // gen-owner -> player slot
    map.capitals.forEach((cap, idx) => { ownerMap[cap.owner] = capOrder[idx]; });
    for (const k of state.cellList) {
      const c = state.cells[k];
      if (c.owner >= 0) c.owner = ownerMap[c.owner];
    }
    for (const cap of map.capitals) {
      const slot = ownerMap[cap.owner];
      const c = map.cells[cap.key];
      c.army = { owner: slot, str: 1, moved: false };
    }
    // one extra peasant somewhere in each realm (not on the capital)
    for (let i = 0; i < players.length; i++) {
      const own = state.cellList.filter((k) => state.cells[k].owner === i && !state.cells[k].army);
      if (own.length) {
        const k = own[Math.floor(Math.random() * own.length)];
        state.cells[k].army = { owner: i, str: 1, moved: false };
      }
    }
    OW.log(state, "info", "Новая партия! Захватывайте нейтральные земли, берегите нефть и стройте башни. Удачи!");
    OW.checkEnd(state);
    OW.save(state);
    return state;
  };

  /* ---------------- end of game ---------------- */
  OW.checkEnd = function (state) {
    const n = state.players.length;
    const tot = new Array(n).fill(0), oils = new Array(n).fill(0);
    for (const k of state.cellList) {
      const o = state.cells[k].owner;
      if (o >= 0) { tot[o]++; if (state.cells[k].oil) oils[o]++; }
    }
    for (const p of state.players) {
      p.alive = tot[p.id] > 0;
      p.provinces = tot[p.id];
      p.oils = oils[p.id];
    }
    if (state.phase === "over") return;
    const total = state.cellList.length;
    const mine = tot[0];
    if (mine === 0) {
      state.phase = "over"; state.winner = -1; state.endReason = "eliminated";
      OW.log(state, "warn", "Вы потеряли все провинции — поражение.");
      return;
    }
    const enemiesAlive = state.players.slice(1).some((p) => p.alive);
    if (!enemiesAlive) {
      state.phase = "over"; state.winner = 0; state.endReason = "elimination";
      OW.log(state, "ok", "Все соперники уничтожены. ПОБЕДА!");
      return;
    }
    if (mine * 2 > total) {
      state.phase = "over"; state.winner = 0; state.endReason = "domination";
      OW.log(state, "ok", "Вы контролируете больше половины карты (" + mine + "/" + total + "). ПОБЕДА!");
      return;
    }
  };

  function afterAction(state) {
    OW.checkEnd(state);
    OW.save(state);
    if (typeof OW.onChange === "function") OW.onChange(state);
  }

  /* ---------------- actions ---------------- */
  OW.actions = {};

  /* Hire a peasant (empty own province) or upgrade existing army. pid defaults to human. */
  OW.actions.hire = function (state, key, pid) {
    if (pid == null) pid = 0;
    const c = state.cells[key];
    if (!c) return { ok: false, msg: "Нет такой провинции" };
    if (c.owner !== pid) return { ok: false, msg: "Это не ваша провинция" };
    if (c.tower) return { ok: false, msg: "На провинции с башней нельзя размещать войска" };
    const p = state.players[pid];
    if (c.army) {
      if (c.army.str >= C().MAX_ARMY) return { ok: false, msg: "Армия уже максимального уровня (Рыцарь, сила 4)" };
      const cost = OW.costToLevel(c.army.str + 1);
      if (p.gold < cost) return { ok: false, msg: "Не хватает золота: нужно " + cost + " 🪙" };
      p.gold -= cost;
      c.army.str++;
      OW.log(state, "ok", p.name + ": армия усилена до «" + OW.UNITS[c.army.str].name + "» (сила " + c.army.str + ", −" + cost + " 🪙)");
    } else {
      const cost = OW.costToLevel(1);
      if (p.gold < cost) return { ok: false, msg: "Не хватает золота: нужно " + cost + " 🪙" };
      p.gold -= cost;
      c.army = { owner: pid, str: 1, moved: false };
      OW.log(state, "ok", p.name + ": нанят «Крестьянин» (−" + cost + " 🪙)");
    }
    afterAction(state);
    return { ok: true };
  };

  /* Build a defense tower: own province, no tower, no army, 15 gold. */
  OW.actions.buildTower = function (state, key, pid) {
    if (pid == null) pid = 0;
    const c = state.cells[key];
    if (!c) return { ok: false, msg: "Нет такой провинции" };
    if (c.owner !== pid) return { ok: false, msg: "Это не ваша провинция" };
    if (c.tower) return { ok: false, msg: "Башня здесь уже построена" };
    if (c.army) return { ok: false, msg: "Нельзя строить башню на провинции, где стоит армия" };
    const p = state.players[pid];
    if (p.gold < C().TOWER_COST) return { ok: false, msg: "Не хватает золота: нужно " + C().TOWER_COST + " 🪙" };
    p.gold -= C().TOWER_COST;
    c.tower = true;
    OW.log(state, "ok", p.name + ": построена оборонительная башня (−" + C().TOWER_COST + " 🪙). Она защищает соседние провинции (+" + C().TOWER_DEFENSE + " к обороне)");
    afterAction(state);
    return { ok: true };
  };

  /* Move / merge / attack. from must hold an army that has not moved this round. */
  OW.actions.move = function (state, fromKey, toKey) {
    const from = state.cells[fromKey], to = state.cells[toKey];
    if (!from || !to) return { ok: false, msg: "Неверная клетка" };
    const a = from.army;
    if (!a || a.str <= 0) return { ok: false, msg: "Здесь нет армии" };
    if (a.moved) return { ok: false, msg: "Эта армия уже ходила в этом раунде" };
    const pid = a.owner;
    const p = state.players[pid];
    if (to.owner === pid) {
      if (!OW.moveRange(state, fromKey, 3).includes(toKey)) return { ok:false, msg:"По своей территории можно пройти не более 3 клеток за ход" };
    } else if (!OW.adjacent(state, fromKey, toKey)) {
      return { ok:false, msg:"На нейтральную или вражескую территорию можно перейти только из соседней клетки" };
    }

    if (to.owner === pid) {
      /* friendly province: move or merge */
      if (to.tower) return { ok: false, msg: "На провинции с башней нельзя размещать войска" };
      if (to.army) {
        const sum = to.army.str + a.str;
        if (sum > C().MAX_ARMY) return { ok: false, msg: "Сумма сил (" + sum + ") больше 4 — армии не могут соединиться" };
        to.army.str = sum;
        to.army.moved = true;
        from.army = null;
        OW.log(state, "info", p.name + ": армии соединились, сила " + sum + " («" + OW.UNITS[sum].name + "»)");
      } else {
        to.army = { owner: pid, str: a.str, moved: true };
        from.army = null;
        OW.log(state, "info", p.name + ": армия «" + OW.UNITS[a.str].name + "» перешла на соседнюю провинцию");
      }
    } else {
      /* attack: neutral or enemy */
      const D = OW.defenseOf(state, toKey);
      const A = a.str;
      const defOwner = to.owner;
      const defP = defOwner >= 0 ? state.players[defOwner] : null;
      const who = defP ? defP.name : "нейтралов";
      const what = to.oil ? " нефтяную провинцию" : " провинцию";
      if (A >= D) {
        const hadTower = to.tower;
        const hadArmy = !!to.army;
        const remain = A - D;
        to.owner = pid;
        if (hadTower) to.tower = false;          // tower destroyed on capture
        to.army = remain > 0 ? { owner: pid, str: remain, moved: true } : null;
        from.army = null;
        let msg = p.name + ": захватил" + what + " у " + who + " (сила " + A + (A === D ? " = оборона " : " > оборона ") + D + ")";
        if (hadArmy) msg += " — защитники уничтожены";
        if (hadTower) msg += " — башня разрушена";
        msg += remain > 0 ? "; осталось сил: " + remain : "; ничья — атакующая армия тоже уничтожена";
        OW.log(state, "battle", msg);
        if (defOwner >= 0) {
          const left = OW.countProvinces(state, defOwner).total;
          if (left === 0) {
            state.players[defOwner].alive = false;
            OW.log(state, "warn", defP.name + " полностью уничтожена!");
          }
        }
      } else {
        from.army = null; // attacker destroyed on failed attack
        OW.log(state, "battle", p.name + ": атака на" + what + " (" + who + ") отбита: сила " + A + " < оборона " + D + " — атакующая армия уничтожена");
      }
    }
    afterAction(state);
    return { ok: true };
  };

  /* ---------------- round / turn processing ---------------- */
  OW.applyRoundEconomy = function (state, pid) {
    const p = state.players[pid];
    const e = OW.economyOf(state, pid);
    p.gold += e.income;
    if (p.gold >= e.upkeep) {
      p.gold -= e.upkeep;
    } else {
      let deficit = e.upkeep - p.gold;
      p.gold = 0;
      const keys = OW.shuffle(
        state.cellList.filter((k) => { const c = state.cells[k]; return c.owner === pid && c.army; }),
        Math.random
      );
      let lost = 0;
      for (const k of keys) {
        if (deficit <= 0) break;
        const a = state.cells[k].army;
        if (!a) continue;
        while (deficit > 0 && a.str > 0) { a.str--; deficit--; lost++; }
        if (a.str <= 0) state.cells[k].army = null;
      }
      OW.log(state, "warn", p.name + ": не хватает золота на содержание армии! Экономические трудности — " + lost + " воинов дезертировали.");
    }
    p.lastEconomy = { income: e.income, upkeep: e.upkeep, normal: e.normal, oil: e.oil };
    return e;
  };

  OW.endTurn = function (state) {
    if (state.phase !== "player") return { ok: false, msg: "Сейчас не ваш ход" };
    state.phase = "ai";
    const order = OW.shuffle(state.players.filter((p) => p.isAI && p.alive).map((p) => p.id), Math.random);
    for (const pid of order) {
      if (state.phase === "over") break;
      OW.aiTurn(state, pid);
    }
    if (state.phase !== "over") {
      state.round++;
      for (const p of state.players) {
        if (!p.alive) continue;
        OW.applyRoundEconomy(state, p.id);
      }
      for (const k of state.cellList) {
        const c = state.cells[k];
        if (c.army) c.army.moved = false;
      }
      OW.log(state, "info", "—— Раунд " + state.round + " ——");
      state.phase = "player";
    }
    state.selected = null;
    state.hover = null;
    afterAction(state);
    return { ok: true };
  };
})();
