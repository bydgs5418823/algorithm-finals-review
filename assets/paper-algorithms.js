(function () {
  "use strict";

  const number = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
  const vertices = n => Array.from({ length: n }, (_, i) => i + 1);
  const orderEdges = (a, b) => a[2] - b[2] || a[0] - b[0] || a[1] - b[1];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const format = value => Number.isFinite(value) ? String(value) : value < 0 ? "−∞" : "∞";

  function graph(n, rows, directed = false, weighted = true) {
    if (!number(n, 1, directed ? 12 : 8) || !Array.isArray(rows)) {
      throw new Error(directed ? "顶点数须为 1～12。" : "顶点数须为 1～8。");
    }
    const seen = new Set();
    return rows.map(row => {
      const [a, b, w] = row;
      if (row.length !== (weighted ? 3 : 2) || !number(a, 1, n) || !number(b, 1, n) ||
          a === b || (directed && a >= b) || (weighted && !number(w, 0, 999))) {
        throw new Error(directed ? "每条弧须为“较小编号 较大编号 非负费用”，顶点号从 1 开始。" :
          "请检查边的字段数、顶点号和权重。禁止自环，权重范围是 0～999。");
      }
      const [u, v] = directed || a < b ? [a, b] : [b, a];
      const key = u + "/" + v;
      if (seen.has(key)) throw new Error("边 " + u + "–" + v + " 重复。");
      seen.add(key);
      return weighted ? [u, v, w] : [u, v];
    });
  }

  function mst(n, input, mode, start = 1) {
    const edges = graph(n, input);
    if (!number(start, 1, n) || !["prim", "kruskal"].includes(mode)) throw new Error("起点或算法无效。");
    const tree = [], frames = [];
    const reached = new Set([start]);
    const parent = vertices(n);
    const root = x => parent[x - 1] === x ? x : (parent[x - 1] = root(parent[x - 1]));
    let total = 0;
    const add = (kind, edge = null, candidates = []) => frames.push({
      kind, edge, candidates, tree: tree.slice(), total, reached: [...reached], groups: vertices(n).map(root)
    });
    add("initial");
    if (mode === "prim") {
      const neighbors = Array.from({ length: n }, () => []);
      for (const edge of edges) {
        neighbors[edge[0] - 1].push([edge[1], edge]);
        neighbors[edge[1] - 1].push([edge[0], edge]);
      }
      const nearest = Array(n).fill(null);
      function update(source) {
        for (const [j, edge] of neighbors[source - 1]) {
          if (!reached.has(j) && (!nearest[j - 1] || orderEdges(edge, nearest[j - 1]) < 0)) nearest[j - 1] = edge;
        }
      }
      update(start);
      while (reached.size < n) {
        const candidates = nearest.filter(Boolean);
        if (!candidates.length) break;
        const edge = candidates.reduce((a, b) => orderEdges(a, b) <= 0 ? a : b);
        add("consider", edge, candidates);
        const v = reached.has(edge[0]) ? edge[1] : edge[0];
        reached.add(v);
        nearest[v - 1] = null;
        update(v);
        tree.push(edge);
        total += edge[2];
        add("take", edge, candidates);
      }
    } else {
      for (const edge of edges.slice().sort(orderEdges)) {
        if (tree.length === n - 1) break;
        add("consider", edge);
        const [u, v, w] = edge;
        if (root(u) === root(v)) {
          add("skip", edge);
          continue;
        }
        parent[root(v) - 1] = root(u);
        tree.push(edge);
        total += w;
        add("take", edge);
      }
    }
    add("done");
    return { n, edges, mode, start, tree, total, connected: tree.length === n - 1, frames };
  }

  function allocation(gains) {
    if (!Array.isArray(gains) || !number(gains.length, 1, 6) || !number(gains[0]?.length, 1, 13) ||
        gains.some(row => row.length !== gains[0].length || row.some(value => !number(value, -999, 999)))) {
      throw new Error("请输入 1～6 行等长整数收益，每行 1～13 个数，对应 0 到总份额。");
    }
    const total = gains[0].length - 1;
    const table = [gains[0].slice()], choices = [Array.from({ length: total + 1 }, (_, x) => x)];
    const frames = [{ kind: "base", row: 0, column: total }];
    for (let i = 1; i < gains.length; i++) {
      table.push([]);
      choices.push([]);
      for (let x = 0; x <= total; x++) {
        const options = Array.from({ length: x + 1 }, (_, z) => ({
          z, last: x - z, gain: gains[i][z], previous: table[i - 1][x - z],
          value: gains[i][z] + table[i - 1][x - z]
        }));
        const best = options.reduce((a, b) => a.value >= b.value ? a : b);
        table[i][x] = best.value;
        choices[i][x] = best.z;
        frames.push({ kind: "cell", row: i, column: x, options, best });
      }
    }
    let rest = total;
    const shares = Array(gains.length);
    for (let i = gains.length - 1; i >= 0; i--) {
      const z = choices[i][rest];
      shares[i] = z;
      frames.push({ kind: "trace", row: i, column: rest, take: z });
      rest -= z;
    }
    frames.push({ kind: "done", row: gains.length - 1, column: total });
    return { gains, total, table, choices, frames, shares, value: table.at(-1)[total] };
  }

  function stages(n, input) {
    const edges = graph(n, input, true);
    const cost = Array(n).fill(Infinity), next = Array(n).fill(null);
    const frames = [{ kind: "base", vertex: n }];
    cost[n - 1] = 0;
    const by = Array.from({ length: n }, () => []);
    for (const edge of edges) by[edge[0] - 1].push(edge);
    for (let i = n - 1; i >= 1; i--) {
      const options = by[i - 1].map(([, v, w]) => ({ v, w, rest: cost[v - 1], value: w + cost[v - 1] }));
      for (const move of options) {
        if (move.value < cost[i - 1]) {
          cost[i - 1] = move.value;
          next[i - 1] = move.v;
        }
      }
      frames.push({ kind: "cell", vertex: i, options });
    }
    const path = Number.isFinite(cost[0]) ? [1] : [];
    while (path.length && path.at(-1) !== n) {
      const vertex = path.at(-1);
      frames.push({ kind: "trace", vertex });
      path.push(next[vertex - 1]);
    }
    frames.push({ kind: "done", vertex: 1 });
    return { n, edges, cost, next, path, value: cost[0], frames };
  }

  // The ten-vertex past paper uses 1-based labels and increasing arc endpoints.
  function dijkstra(n, input) {
    const edges = graph(n, input, true);
    const costs = Array(n).fill(Infinity), parent = Array(n).fill(null);
    const seen = new Set(), rows = [];
    costs[0] = 0;
    while (seen.size < n) {
      const v = vertices(n).filter(i => !seen.has(i)).reduce((a, b) => costs[a - 1] <= costs[b - 1] ? a : b);
      if (!Number.isFinite(costs[v - 1])) break;
      seen.add(v);
      for (const [, to, w] of edges.filter(([u]) => u === v)) {
        const candidate = costs[v - 1] + w;
        if (candidate < costs[to - 1]) {
          costs[to - 1] = candidate;
          parent[to - 1] = v;
        }
      }
      rows.push([v, ...costs]);
    }
    const paths = costs.map((value, i) => {
      const path = [];
      for (let v = Number.isFinite(value) ? i + 1 : null; v !== null; v = parent[v - 1]) path.unshift(v);
      return path;
    });
    return { costs, parent, paths, rows };
  }

  function huffman(items) {
    if (!Array.isArray(items) || !number(items.length, 2, 10) ||
        items.some(([symbol, w]) => !/^[A-Za-z0-9]$/.test(symbol) || !number(w, 1, 999)) ||
        new Set(items.map(([symbol]) => symbol)).size !== items.length) {
      throw new Error("请输入 2～10 个不重复的单字母或数字，每个符号的频率为正整数 1～999。");
    }
    const queue = items.map(([label, weight], id) => ({ label, weight, id }));
    const ranked = () => queue.slice().sort((a, b) => a.weight - b.weight || a.id - b.id);
    const frames = [{ kind: "initial", queue: ranked() }];
    let total = 0;
    while (queue.length > 1) {
      const [left, right] = ranked();
      const node = { label: left.label + right.label, weight: left.weight + right.weight,
        id: items.length + frames.length - 1, left, right };
      frames.push({ kind: "merge", queue: ranked(), left, right, node });
      queue.splice(queue.indexOf(left), 1);
      queue.splice(queue.indexOf(right), 1);
      queue.push(node);
      total += node.weight;
    }
    const codes = {};
    function walk(node, prefix) {
      if (!node.left) codes[node.label] = prefix;
      else {
        walk(node.left, prefix + "0");
        walk(node.right, prefix + "1");
      }
    }
    walk(queue[0], "");
    frames.push({ kind: "done", queue: ranked() });
    return { items, root: queue[0], codes, total, frames };
  }

  function searchTree(n, input, mode, colors = 3) {
    if (!number(n, 1, 6) || (mode === "coloring" && !number(colors, 1, 3)) ||
        !["coloring", "hamilton"].includes(mode)) throw new Error("顶点数须为 1～6，着色数须为 1～3。");
    const edges = graph(n, input, false, false);
    const adj = (u, v) => edges.some(([a, b]) => (a === u && b === v) || (b === u && a === v));
    const coloring = mode === "coloring";
    const prefix = coloring ? [] : [1];
    const candidates = vertices(coloring ? colors : n);
    const frames = [{ kind: "initial", prefix: prefix.slice() }], solutions = [];
    function visit() {
      if (prefix.length === n) {
        solutions.push(prefix.slice());
        frames.push({ kind: "solution", prefix: prefix.slice() });
        return;
      }
      for (const value of candidates) {
        const prior = prefix.indexOf(value);
        let reason = "";
        if (coloring) {
          const conflict = prefix.findIndex((old, i) => old === value && adj(i + 1, prefix.length + 1));
          if (conflict !== -1) reason = "与相邻顶点 " + (conflict + 1) + " 同色";
        } else if (prior !== -1) reason = "顶点已访问";
        else if (!adj(prefix.at(-1), value)) reason = "与上一顶点不相邻";
        else if (prefix.length === n - 1 && !adj(value, 1)) reason = "最后一站无法回到起点 1";
        frames.push({ kind: "try", prefix: prefix.slice(), value, reason, depth: prefix.length + 1 });
        if (reason) continue;
        prefix.push(value);
        visit();
        prefix.pop();
        frames.push({ kind: "back", prefix: prefix.slice(), value });
      }
    }
    if (coloring || n >= 3) visit();
    frames.push({ kind: "done", prefix: prefix.slice() });
    return { n, edges, mode, colors, solutions, frames };
  }

  function extrema(values) {
    if (!Array.isArray(values) || !number(values.length, 1, 16) ||
        !values.every(value => number(value, -999, 999))) throw new Error("请输入 1～16 个 −999 至 999 的整数。");
    const frames = [];
    let count = 0;
    function split(low, high) {
      const range = { low, high };
      if (high - low <= 1) {
        if (low !== high) count++;
        const result = [Math.max(values[low], values[high]), Math.min(values[low], values[high])];
        frames.push({ kind: "base", ...range, result, count });
        return result;
      }
      const mid = Math.floor((low + high) / 2);
      frames.push({ kind: "split", ...range, mid, count });
      const left = split(low, mid), right = split(mid + 1, high);
      count += 2;
      const result = [Math.max(left[0], right[0]), Math.min(left[1], right[1])];
      frames.push({ kind: "merge", ...range, mid, left, right, result, count });
      return result;
    }
    const result = split(0, values.length - 1);
    frames.push({ kind: "done", low: 0, high: values.length - 1, result, count });
    return { values, result, count, frames };
  }

  function fractions(weights, prices, capacity) {
    const sorted = weights.map((weight, i) => ({ i, weight, price: prices[i] }))
      .sort((a, b) => b.price * a.weight - a.price * b.weight || a.i - b.i);
    let remaining = capacity;
    const rows = sorted.map(({ i, weight, price }) => {
      const taken = Math.min(weight, remaining);
      remaining -= taken;
      return { i, weight, price, taken, remaining };
    });
    return { rows, value: rows.reduce((sum, row) => sum + row.taken * row.price / row.weight, 0) };
  }

  function fractionalTable(weights, prices, capacity) {
    if (!number(capacity, 0, 12) || !weights.length || weights.length > 6 || prices.length !== weights.length ||
        !weights.every(w => number(w, 1, 12)) || !prices.every(p => number(p, 0, 999))) {
      throw new Error("分割背包手算表支持 1～6 件物品和 0～12 的整数容量。");
    }
    const gcd = (a, b) => b ? gcd(b, a % b) : a;
    const scale = weights.reduce((a, b) => a / gcd(a, b) * b, 1);
    const rows = [Array(capacity + 1).fill(0)], decisions = [];
    const fractions = value => {
      const div = gcd(value, scale);
      return div === scale ? String(value / scale) : (value / div) + "/" + (scale / div);
    };
    weights.forEach((w, i) => {
      const gains = Array.from({ length: capacity + 1 }, (_, c) => {
        let value = 0, take = 0;
        for (let y = 0; y <= Math.min(w, c); y++) {
          const v = prices[i] * (scale / w) * y + rows[i][c - y];
          if (v > value) {
            value = v;
            take = y;
          }
        }
        return { value, take };
      });
      decisions.push(gains.map(row => row.take));
      rows.push(gains.map(row => row.value));
    });
    let rest = capacity;
    const take = Array(weights.length);
    for (let i = take.length - 1; i >= 0; i--) {
      take[i] = decisions[i][rest];
      rest -= take[i];
    }
    return { rows: rows.map(row => row.map(fractions)), take, value: rows.at(-1)[capacity] / scale };
  }

  function radix(values) {
    const widths = values.map(String);
    const max = Math.max(...widths.map(text => text.length));
    let result = widths.map(text => text.padStart(max, "0"));
    const passes = [];
    for (let column = max - 1; column >= 0; column--) {
      const bins = Array.from({ length: 10 }, () => []);
      result.forEach(text => bins[Number(text[column])].push(text));
      result = bins.flat();
      passes.push(result);
    }
    return passes;
  }

  const api = { mst, allocation, stages, dijkstra, huffman, searchTree, extrema, fractions, fractionalTable, radix, same, format };
  if (typeof module === "object" && module.exports) module.exports = api;
  else globalThis.ReviewPaperAlgorithms = api;
}());
