(function () {
  "use strict";

  const limits = { merge: 10, dijkstra: 10, bagdp: 6, capacity: 12, queens: 8 };
  const isInt = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

  function merge(input) {
    if (!Array.isArray(input) || input.length > limits.merge || !input.every(value => isInt(value, -99, 99))) {
      throw new Error("请输入 0～10 个 −99 至 99 的整数。");
    }
    const array = input.map((value, origin) => ({ value, origin }));
    const frames = [];
    let comparisons = 0;
    const add = (kind, fields) => frames.push({ kind, array: array.slice(), comparisons, ...fields });
    function sort(low, high, depth) {
      const range = { low, high, depth };
      if (low >= high) {
        add("base", range);
        return;
      }
      const mid = Math.floor((low + high) / 2);
      add("split", { ...range, mid });
      sort(low, mid, depth + 1);
      sort(mid + 1, high, depth + 1);
      const buffer = [];
      let i = low;
      let j = mid + 1;
      while (i <= mid && j <= high) {
        const take = array[i].value <= array[j].value ? i : j;
        comparisons++;
        add("compare", { ...range, mid, i, j, take, buffer: buffer.slice() });
        buffer.push(array[take]);
        if (take === i) i++;
        else j++;
      }
      const remaining = i <= mid ? array.slice(i, mid + 1) : array.slice(j, high + 1);
      add("append", { ...range, mid, buffer: buffer.slice(), remaining });
      buffer.push(...remaining);
      array.splice(low, buffer.length, ...buffer);
      add("merge", { ...range, mid, buffer });
    }
    add("initial", {});
    sort(0, array.length - 1, 0);
    add("done", {});
    const expected = input.map((value, origin) => ({ value, origin })).sort((a, b) => a.value - b.value || a.origin - b.origin);
    return { frames, array, comparisons, verified: array.every((item, i) => item.origin === expected[i].origin) };
  }

  function shortest(n, start, edges) {
    if (!isInt(n, 1, limits.dijkstra) || !isInt(start, 0, n - 1)) throw new Error("顶点数须为 1～10，源点编号须在 0 到顶点数减一之间。");
    const outgoing = Array.from({ length: n }, () => []);
    const keys = new Set();
    for (const { from, to, weight } of edges) {
      if (!isInt(from, 0, n - 1) || !isInt(to, 0, n - 1) || from === to || !isInt(weight, 0, 99)) {
        throw new Error("边须连接两个不同的有效顶点，权重须是 0～99 的整数。");
      }
      const key = from * n + to;
      if (keys.has(key)) throw new Error("同一方向的边重复了。每对顶点的同方向直达边只填一次。");
      keys.add(key);
      outgoing[from].push({ from, to, weight });
    }
    const d = Array(n).fill(Infinity);
    const p = Array(n).fill(null);
    const settled = Array(n).fill(false);
    const frames = [];
    const add = (kind, fields) => frames.push({ kind, d: d.slice(), p: p.slice(), settled: settled.slice(), ...fields });
    d[start] = 0;
    settled[start] = true;
    add("initial", { vertex: start });

    function relax(vertex) {
      for (const edge of outgoing[vertex]) {
        const { to, weight } = edge;
        const old = d[to];
        const candidate = d[vertex] + weight;
        const changed = !settled[to] && candidate < old;
        if (changed) {
          d[to] = candidate;
          p[to] = vertex;
        }
        add("relax", { vertex, edge, old, candidate, changed });
      }
    }

    relax(start);
    for (let i = 1; i < n; i++) {
      let t = null;
      for (let v = 0; v < n; v++) {
        if (!settled[v] && d[v] < (t === null ? Infinity : d[t])) t = v;
      }
      if (t === null) {
        add("stop", {});
        break;
      }
      settled[t] = true;
      add("select", { vertex: t });
      relax(t);
    }

    const paths = d.map((cost, v) => {
      if (!Number.isFinite(cost)) return [];
      const path = [];
      for (let at = v; at !== null && path.length < n; at = p[at]) path.unshift(at);
      return path;
    });
    // Independent repeated edge relaxation, with no set of finalized vertices.
    const reference = Array(n).fill(Infinity);
    reference[start] = 0;
    for (let i = 1; i < n; i++) {
      for (const { from, to, weight } of edges) reference[to] = Math.min(reference[to], reference[from] + weight);
    }
    const verified = d.every((cost, v) => {
      if (cost !== reference[v]) return false;
      const path = paths[v];
      if (cost === Infinity) return path.length === 0;
      return path[0] === start && path.at(-1) === v && new Set(path).size === path.length &&
        path.slice(1).reduce((sum, to, i) => sum + (outgoing[path[i]].find(edge => edge.to === to)?.weight ?? Infinity), 0) === cost;
    });
    add("done", {});
    return { n, start, edges, frames, distances: d, paths, verified };
  }

  function backpack(items, capacity) {
    if (!isInt(capacity, 0, limits.capacity) || items.length > limits.bagdp ||
        !items.every(({ weight, value }) => isInt(weight, 1, 99) && isInt(value, 0, 99))) {
      throw new Error("容量须为 0～12 的整数。最多 6 件，重量 1～99，价值 0～99，均须为整数。");
    }
    const n = items.length;
    const table = Array.from({ length: n + 1 }, () => Array(capacity + 1).fill(0));
    const frames = [{ kind: "initial", written: 0 }];
    let written = 0;
    for (let i = 1; i <= n; i++) {
      const { weight, value } = items[i - 1];
      for (let j = 1; j <= capacity; j++) {
        const skip = table[i - 1][j];
        const rest = j - weight;
        const previous = rest >= 0 ? table[i - 1][rest] : null;
        const take = previous === null ? null : previous + value;
        const best = take !== null && take > skip ? take : skip;
        frames.push({ kind: "compare", written, i, j, skip, rest, previous, take, best });
        table[i][j] = best;
        frames.push({ kind: "write", written: ++written, i, j, skip, rest, previous, take, best });
      }
    }
    const chosen = [];
    let j = capacity;
    for (let i = n; i > 0; i--) {
      const pick = table[i][j] > table[i - 1][j];
      const before = j;
      if (pick) {
        chosen.unshift(i);
        j -= items[i - 1].weight;
      }
      frames.push({ kind: "trace", written, i, j: before, pick, nextCapacity: j, chosen: chosen.slice() });
    }
    const best = table[n][capacity];
    const weight = chosen.reduce((sum, i) => sum + items[i - 1].weight, 0);
    let reference = 0;
    for (let mask = 0; mask < 1 << n; mask++) {
      let w = 0;
      let v = 0;
      for (let i = 0; i < n; i++) {
        if (mask & (1 << i)) {
          w += items[i].weight;
          v += items[i].value;
        }
      }
      if (w <= capacity) reference = Math.max(reference, v);
    }
    const verified = best === reference && weight <= capacity &&
      chosen.reduce((sum, i) => sum + items[i - 1].value, 0) === best;
    frames.push({ kind: "done", written, chosen });
    return { items, capacity, table, frames, weight, chosen, best, verified };
  }

  function queens(n) {
    if (!isInt(n, 1, limits.queens)) throw new Error("棋盘边长须为 1～8 的整数。");
    const frames = [];
    const columns = [];
    let col = 1;
    let attempts = 0;
    const add = (kind, fields) => frames.push({ kind, columns: columns.slice(), attempts, ...fields });
    add("initial", {});
    while (columns.length < n && col > 0) {
      const row = columns.length + 1;
      if (col > n) {
        const previous = columns.pop() ?? 0;
        add("backtrack", { row, previous });
        col = previous === 0 ? 0 : previous + 1;
        continue;
      }
      const conflict = columns.findIndex((taken, index) => taken === col || Math.abs(taken - col) === row - (index + 1));
      const rule = conflict === -1 ? "" : columns[conflict] === col ? "同列" : "同一条斜线";
      const candidate = { row, col, conflict: conflict + 1, rule };
      attempts++;
      add("try", candidate);
      if (rule) col++;
      else {
        columns.push(col);
        add("place", candidate);
        col = 1;
      }
    }
    // Enumerate distinct columns first, then test the full permutations by diagonal identities.
    function permute(prefix, unused) {
      if (!unused.length) {
        return new Set(prefix.map((c, i) => c + i)).size === n && new Set(prefix.map((c, i) => c - i)).size === n ? prefix : null;
      }
      for (const c of unused) {
        const answer = permute([...prefix, c], unused.filter(other => other !== c));
        if (answer) return answer;
      }
      return null;
    }
    const reference = permute([], Array.from({ length: n }, (_, i) => i + 1));
    const solution = columns.length === n ? columns.slice() : null;
    add("done", {});
    return { n, frames, attempts, solution, verified: JSON.stringify(solution) === JSON.stringify(reference) };
  }

  const api = { limits, merge, shortest, backpack, queens };
  if (typeof module === "object" && module.exports) module.exports = api;
  else globalThis.ReviewStudyAlgorithms = api;
}());
