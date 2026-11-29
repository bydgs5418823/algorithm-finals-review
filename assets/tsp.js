(function () {
  "use strict";

  const LIMIT = 8;
  const SCALE = 1000;
  const MAX_COST = 1_000_000_000;

  // The editor allows three decimal places. Fixed-point integers keep all
  // additions and comparisons exact for the supported range.
  function toUnits(input) {
    if (typeof input === "string") {
      const text = input.normalize("NFKC").trim().toLowerCase();
      if (["∞", "inf", "infinity", "x", "—"].includes(text)) return Infinity;
      if (!/^(?:\d+(?:\.\d{1,3})?|\.\d{1,3})$/.test(text)) {
        throw new TypeError("填非负数（最多三位小数），或用 ∞ 表示无边。");
      }
      input = Number(text);
    }
    if (input === Infinity) return Infinity;
    if (!Number.isFinite(input) || input < 0 || input > MAX_COST) {
      throw new RangeError("单条边的费用须在 0 至 10 亿之间。");
    }
    const scaled = input * SCALE;
    if (Math.abs(Math.round(scaled) - scaled) > 0.0002) {
      throw new RangeError("费用最多保留三位小数。");
    }
    return Math.round(scaled);
  }

  function matrixUnits(matrix) {
    const n = Array.isArray(matrix) ? matrix.length : 0;
    if (n < 1 || n > LIMIT || !matrix.every(row => Array.isArray(row) && row.length === n)) {
      throw new RangeError("请使用 1 至 8 个城市的方阵。");
    }
    return Array.from(matrix, (row, from) => Array.from(row, (value, to) => {
      if (from === to) return Infinity;
      try {
        return toUnits(value);
      } catch (error) {
        throw new Error("城市 " + (from + 1) + "→" + (to + 1) + "：" + error.message);
      }
    }));
  }

  function checkStart(n, start) {
    if (!Number.isInteger(start) || start < 0 || start >= n) {
      throw new RangeError("起点须为矩阵中的城市。");
    }
  }

  function generateExample(n) {
    if (!Number.isInteger(n) || n < 1 || n > LIMIT) throw new RangeError("城市数须在 1 至 8 之间。");
    return Array.from({ length: n }, (_, from) => Array.from({ length: n }, (_, to) => {
      if (from === to) return "∞";
      // The forward cycle is always present and each of its edges is the cheapest exit.
      const value = to === (from + 1) % n ? 1 + (from * 3) % 4 : 9 + (from * 7 + to * 3) % 9;
      return String(value);
    }));
  }

  function inspectGraph(costs, start) {
    const n = costs.length;
    checkStart(n, start);
    const cities = costs.map((_, i) => i);
    const withoutExit = cities.filter(i => n > 1 && costs[i].every(value => value === Infinity));
    const withoutEntry = cities.filter(i => n > 1 && costs.every(row => row[i] === Infinity));
    const isolated = withoutExit.filter(i => withoutEntry.includes(i));

    function unreachable(reversed) {
      const seen = new Set([start]);
      const queue = [start];
      for (const city of queue) {
        for (const to of cities) {
          const edge = reversed ? costs[to][city] : costs[city][to];
          if (edge !== Infinity && !seen.has(to)) {
            seen.add(to);
            queue.push(to);
          }
        }
      }
      return cities.filter(i => !seen.has(i));
    }

    const cannotReach = unreachable(false);
    const cannotReturn = unreachable(true);
    return { isolated, withoutExit, withoutEntry, cannotReach, cannotReturn,
      possible: cannotReach.length === 0 && cannotReturn.length === 0 };
  }

  function costText(units) {
    return units === Infinity ? "∞" : units === null || units === undefined ? "—" : String(units / SCALE);
  }

  function members(mask, n) {
    return Array.from({ length: n }, (_, i) => i).filter(i => mask & (1 << i));
  }

  function key(i, mask) {
    return i + ":" + mask;
  }

  // Visit each permutation independently of the DP and count even the
  // permutations whose edges make them infeasible.
  function bruteForce(costs, start) {
    const n = costs.length;
    if (n === 1) return { best: 0, route: [start], checked: 1, feasible: 1 };
    const used = new Array(n).fill(false);
    used[start] = true;
    const path = [start];
    let best = Infinity;
    let route = [];
    let checked = 0;
    let feasible = 0;

    function visit(i, total) {
      if (path.length === n) {
        const complete = total + costs[i][start];
        checked++;
        if (complete !== Infinity) feasible++;
        if (complete < best) {
          best = complete;
          route = path.concat(start);
        }
        return;
      }
      for (let k = 0; k < n; k++) {
        if (used[k]) continue;
        used[k] = true;
        path.push(k);
        visit(k, total + costs[i][k]);
        path.pop();
        used[k] = false;
      }
    }

    visit(start, 0);
    return { best, route, checked, feasible };
  }

  function checkRoute(costs, start, route) {
    const n = costs.length;
    if (n === 1 && route.length === 1 && route[0] === start) return 0;
    if (route.length !== n + 1 || route[0] !== start || route[n] !== start) return Infinity;
    const visited = new Set(route.slice(0, n));
    if (visited.size !== n || [...visited].some(i => !Number.isInteger(i) || i < 0 || i >= n)) {
      return Infinity;
    }
    let total = 0;
    for (let i = 0; i < n; i++) total += costs[route[i]][route[i + 1]];
    return total;
  }

  function solve(matrix, start = 0) {
    return solveUnits(matrixUnits(matrix), start);
  }

  function solveUnits(costs, start) {
    const n = costs.length;
    checkStart(n, start);
    const full = ((1 << n) - 1) ^ (1 << start);
    const otherCities = members(full, n);
    const rows = [];
    const frames = [];
    const states = new Map();

    function frame(kind, info = {}) {
      frames.push({ kind, computed: rows.length, ...info });
    }

    function save(state, value, next) {
      const row = { ...state, value, next };
      rows.push(row);
      states.set(state.key, row);
      return row;
    }

    function evaluate(i, mask, layer) {
      const state = { i, mask, layer, key: key(i, mask) };
      let best = Infinity;
      let next = null;
      const options = [];
      frame("open", { state });

      for (const k of members(mask, n)) {
        const child = states.get(key(k, mask ^ (1 << k)));
        if (!child) throw new Error("状态计算顺序有误。");
        const edge = costs[i][k];
        const total = edge + child.value;
        const improved = total < best;
        if (improved) {
          best = total;
          next = k;
        }
        const candidate = { k, dependency: child, edge, total, improved };
        options.push(candidate);
        frame("candidate", { state, candidate, options: options.slice(), best, next });
      }
      const row = save(state, best, next);
      frame("commit", { state: row, options, best, next });
    }

    frame("initial");
    for (const i of (n === 1 ? [start] : otherCities)) {
      const value = n === 1 ? 0 : costs[i][start];
      const state = save({ i, mask: 0, layer: 0, key: key(i, 0) }, value, null);
      frame("base", { state, best: value });
    }
    // Only fill the states that can be reached from d(s, V−{s}).
    // The current city is outside U. Only the root uses s as current city.
    for (let layer = 1; layer < n - 1; layer++) {
      for (let mask = 1; mask <= full; mask++) {
        if ((mask & ~full) !== 0 || members(mask, n).length !== layer) continue;
        for (const i of otherCities) {
          if (!(mask & (1 << i))) evaluate(i, mask, layer);
        }
      }
    }
    if (n > 1) evaluate(start, full, n - 1);

    const root = states.get(key(start, full));
    const best = root.value;
    const route = best === Infinity ? [] : [start];
    let sum = 0;
    frame("optimum", { state: root, best, path: route.slice(), sum });
    if (best !== Infinity) {
      let i = start;
      let remaining = full;
      while (remaining) {
        const state = states.get(key(i, remaining));
        const k = state.next;
        const edge = costs[i][k];
        sum += edge;
        route.push(k);
        frame("trace", { state, next: k, edge, path: route.slice(), sum, best });
        remaining ^= 1 << k;
        i = k;
      }
      if (n > 1) {
        const edge = costs[i][start];
        sum += edge;
        route.push(start);
        frame("return", { state: states.get(key(i, 0)), next: start, edge, path: route.slice(), sum, best });
      }
    }
    const brute = bruteForce(costs, start);
    const routeValue = checkRoute(costs, start, route);
    const verified = best === brute.best &&
      (best === Infinity ? route.length === 0 && brute.feasible === 0 : routeValue === best);
    frame("done", { state: root, best, path: route.slice(), sum });
    return { costs, start, full, rows, frames, route, best, brute, routeValue, verified };
  }

  const api = { LIMIT, SCALE, toUnits, matrixUnits, costText, members, key, generateExample, inspectGraph,
    solve, solveUnits, bruteForce, checkRoute };
  if (typeof module === "object" && module.exports) module.exports = api;
  else globalThis.ReviewTsp = api;
}());
