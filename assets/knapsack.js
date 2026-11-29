(function () {
  "use strict";

  const LIMIT = 8;
  const SCALE = 1000;
  const MAX = 10000;

  function units(input, label) {
    if (typeof input === "string") {
      const text = input.normalize("NFKC").trim();
      if (!/^(?:\d+(?:\.\d{1,3})?|\.\d{1,3})$/.test(text)) {
        throw new Error(label + "请填非负数，最多三位小数。");
      }
      input = Number(text);
    }
    if (!Number.isFinite(input) || input < 0 || input > MAX) {
      throw new RangeError(label + "须在 0 至 " + MAX + " 之间。");
    }
    const scaled = Math.round(input * SCALE);
    if (Math.abs(scaled - input * SCALE) > 1e-6) throw new Error(label + "最多三位小数。");
    return scaled;
  }

  function normalize(items) {
    if (!Array.isArray(items) || items.length > LIMIT) throw new Error("一次可演示至多 " + LIMIT + " 件物品。");
    return Array.from(items, (item, index) => {
      const id = index + 1;
      const w = units(item?.weight, "物品 " + id + " 重量");
      const p = units(item?.value, "物品 " + id + " 价值");
      if (w === 0) throw new Error("物品 " + id + " 的重量须大于 0，才能计算价值重量比。");
      return { id, w, p };
    });
  }

  // For up to eight items and the input limits above, all cross-products,
  // including the fractional bound numerator, are safe integers.
  function estimate(items, node, capacity) {
    let remaining = capacity - node.w;
    let whole = node.p;
    const terms = [];
    for (let k = node.depth; k < items.length; k++) {
      const { id, w, p } = items[k];
      const take = Math.min(w, remaining);
      terms.push({ id, w, p, take });
      if (remaining <= w) {
        return { numerator: whole * w + take * p, denominator: w, terms };
      }
      whole += p;
      remaining -= w;
    }
    return { numerator: whole, denominator: 1, terms };
  }

  function verify(items, capacity, chosen, expected) {
    let optimum = 0;
    let feasible = 0;
    const checked = 1 << items.length;
    for (let mask = 0; mask < checked; mask++) {
      let weight = 0;
      let value = 0;
      for (let i = 0; i < items.length; i++) {
        if (mask & (1 << i)) {
          weight += items[i].w;
          value += items[i].p;
        }
      }
      if (weight <= capacity) {
        optimum = Math.max(optimum, value);
        feasible++;
      }
    }
    const solution = items.filter(item => chosen.includes(item.id));
    const weight = solution.reduce((total, item) => total + item.w, 0);
    const value = solution.reduce((total, item) => total + item.p, 0);
    return { checked, feasible, optimum, weight, value, verified: value === expected && optimum === expected && weight <= capacity };
  }

  function trace(input, maxWeight) {
    const original = normalize(input);
    const capacity = units(maxWeight, "背包容量");
    const items = original.slice().sort((a, b) => b.p * a.w - a.p * b.w || a.id - b.id);
    const nodes = [];
    const frames = [];
    const path = [];
    const counts = { entered: 0, overweight: 0, bounded: 0, estimates: 0 };
    let best = { p: 0, w: 0, chosen: [], prefix: "0".repeat(items.length) };

    function generate(parent, bit, kind) {
      const item = parent ? items[parent.depth] : null;
      const take = bit === 1;
      const node = {
        serial: nodes.length, parent: parent?.serial ?? null, item: item?.id ?? null, bit,
        prefix: parent ? parent.prefix + bit : "", depth: parent ? parent.depth + 1 : 0,
        w: (parent?.w ?? 0) + (take ? item.w : 0),
        p: (parent?.p ?? 0) + (take ? item.p : 0),
        kind, createdAt: frames.length, outcome: null,
        estimate: take && kind === "entered" ? parent.estimate : null,
        estimateFrom: take && kind === "entered" ? "parent" : null
      };
      nodes.push(node);
      if (kind === "entered") {
        counts.entered++;
        path.push(node);
      }
      return node;
    }

    function record(kind, node, info = {}) {
      frames.push({
        kind, node: node.serial, visible: nodes.length, upper: node.estimate, upperFrom: node.estimateFrom,
        path: path.map(node => node.serial), best, counts: { ...counts }, ...info
      });
    }

    function finishNode(node, kind) {
      node.outcome = { kind, at: frames.length };
    }

    function backtrack() {
      while (path.length > 1) {
        const from = path.pop();
        const parent = path.at(-1);
        record("backtrack", parent, { from: from.serial });
        if (from.bit === 1) {
          const right = generate(parent, 0, "entered");
          record("skip", right, { reason: "backtrack" });
          return true;
        }
      }
      return false;
    }

    const root = generate(null, null, "entered");
    record("initial", root);

    // The book bounds the root and right subtrees. Left branches proceed
    // directly on the capacity test. Reaching either kind of leaf returns.
    while (true) {
      const node = path.at(-1);
      if (node.depth === items.length) {
        node.estimate = { numerator: node.p, denominator: 1, terms: [] };
        node.estimateFrom = "leaf";
        const after = node.p > best.p;
        const previous = best.p;
        if (after) {
          const chosen = items.filter((_, i) => node.prefix[i] === "1").map(item => item.id).sort((a, b) => a - b);
          best = { p: node.p, w: node.w, chosen, prefix: node.prefix };
        }
        finishNode(node, after ? "update" : "leaf");
        record(after ? "update" : "leaf", node, { previous });
        if (!backtrack()) break;
        continue;
      }

      if (node === root || node.bit === 0) {
        const bound = estimate(items, node, capacity);
        node.estimate = bound;
        node.estimateFrom = "computed";
        counts.estimates++;
        record("bound", node);
        const comparison = bound.numerator - best.p * bound.denominator;
        if (comparison <= 0) {
          counts.bounded++;
          finishNode(node, "prune-bound");
          record("prune-bound", node, { equal: comparison === 0 });
          if (!backtrack()) break;
          continue;
        }
        record("expand", node);
      }

      const item = items[node.depth];
      if (node.w + item.w <= capacity) {
        const child = generate(node, 1, "entered");
        record("take", child);
      } else {
        counts.overweight++;
        const rejected = generate(node, 1, "rejected");
        record("prune-capacity", rejected);
        const right = generate(node, 0, "entered");
        record("skip", right, { reason: "capacity" });
      }
    }

    const check = verify(original, capacity, best.chosen, best.p);
    record("done", root);
    return { items, capacity, nodes, frames, best, counts, check };
  }

  const api = { LIMIT, SCALE, trace };
  if (typeof module === "object" && module.exports) module.exports = api;
  else globalThis.ReviewKnapsack = api;
}());
