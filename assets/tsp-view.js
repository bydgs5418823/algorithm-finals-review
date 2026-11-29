(function () {
  "use strict";

  const PAGE_SIZE = 24;
  const city = index => String(index + 1);
  const noTour = "当前图不存在满足条件的货郎担回路。";
  const ranges = new WeakMap();

  function resizeMatrix(draft, n) {
    return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) =>
      i === j ? "∞" : draft[i]?.[j] ?? "∞"));
  }

  function missingReason(issue, start) {
    const names = list => list.map(city).join("、");
    const { isolated, withoutExit, withoutEntry, cannotReach, cannotReturn } = issue;
    const missingExits = withoutExit.filter(i => !isolated.includes(i));
    const missingEntries = withoutEntry.filter(i => !isolated.includes(i));
    const reasons = [];
    if (isolated.length) reasons.push("城市 " + names(isolated) + " 孤立，没有入边和出边。");
    if (missingExits.length) reasons.push("城市 " + names(missingExits) + " 没有出边。");
    if (missingEntries.length) reasons.push("城市 " + names(missingEntries) + " 没有入边。");
    if (!reasons.length) {
      if (cannotReach.length) reasons.push("从起点 " + city(start) + " 无法到达城市 " + names(cannotReach) + "。");
      if (cannotReturn.length) reasons.push("城市 " + names(cannotReturn) + " 无法沿有向道路返回起点 " + city(start) + "。");
    }
    return reasons.join("");
  }

  function rowRanges(run) {
    if (ranges.has(run)) return ranges.get(run);
    const layers = new Map();
    const byKey = new Map();
    run.rows.forEach((row, index) => {
      if (!layers.has(row.layer)) layers.set(row.layer, { from: index, to: index + 1 });
      else layers.get(row.layer).to = index + 1;
      byKey.set(row.key, index);
    });
    const result = { layers, byKey };
    ranges.set(run, result);
    return result;
  }

  function statePage(run, frame, scope, requestedPage = null) {
    const pending = ["open", "candidate"].includes(frame.kind);
    if (scope === "focus") {
      const context = frame.options?.length ? frame.options.map(item => item.dependency) :
        run.rows.slice(Math.max(0, frame.computed - 4), frame.computed);
      const rows = new Map(context.map(row => [row.key, row]));
      if (frame.state) rows.set(frame.state.key, frame.state);
      return { rows: [...rows.values()], page: 0, pages: 1 };
    }
    const total = frame.computed + Number(pending);
    const { layers, byKey } = rowRanges(run);
    const span = scope === "layer" ? layers.get(frame.state?.layer ?? 0) : { from: 0, to: total };
    const from = span?.from ?? 0;
    const to = Math.min(span?.to ?? 0, total);
    const pages = Math.max(1, Math.ceil((to - from) / PAGE_SIZE));
    const active = frame.state ? byKey.get(frame.state.key) : undefined;
    const follow = active === undefined ? 0 : Math.floor((active - from) / PAGE_SIZE);
    const page = Math.max(0, Math.min(pages - 1, requestedPage ?? follow));
    const first = from + page * PAGE_SIZE;
    const end = Math.min(to, first + PAGE_SIZE);
    const rows = run.rows.slice(first, Math.min(end, frame.computed));
    if (pending && first <= frame.computed && frame.computed < end) rows.push(frame.state);
    return { rows, page, pages };
  }

  function graphEdges(costs, mode, { current, targets = [], candidate = null, path = [] }) {
    const edges = new Map();
    const add = (from, to, role) => {
      if (from === to || !Number.isFinite(costs[from]?.[to])) return;
      edges.set(from + ":" + to, { from, to, role, value: costs[from][to] });
    };
    if (mode === "all") {
      costs.forEach((row, from) => row.forEach((_, to) => add(from, to, "road")));
    } else if (mode === "related") {
      for (const to of targets) add(current, to, "road");
    }
    if (mode !== "route" && candidate !== null) add(current, candidate, "candidate");
    for (let i = 1; i < path.length; i++) add(path[i - 1], path[i], "route");
    return [...edges.values()];
  }

  const api = { PAGE_SIZE, noTour, missingReason, resizeMatrix, statePage, graphEdges };
  if (typeof module === "object" && module.exports) module.exports = api;
  else globalThis.ReviewTspView = api;
}());
