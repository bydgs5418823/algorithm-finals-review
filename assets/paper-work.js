(function () {
  "use strict";

  const solvers = globalThis.ReviewPaperAlgorithms;
  const study = globalThis.ReviewStudyAlgorithms;
  const tsp = globalThis.ReviewTsp;
  const { escape } = globalThis.ReviewLabPlayer;
  const { format } = solvers;
  const indices = n => Array.from({ length: n }, (_, i) => i + 1);
  const list = values => "(" + values.join("，") + ")";

  function table(title, columns, rows, cell = value => escape(value)) {
    return `<div class="table-scroll paper-table" tabindex="0"><table><caption>${escape(title)}</caption><thead>
      <tr>${columns.map(label => `<th scope="col">${escape(label)}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((row, r) => `<tr>${row.map((value, c) =>
        c === 0 ? `<th scope="row">${cell(value, r, c)}</th>` : `<td>${cell(value, r, c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }

  function input(example) {
    if (!example) return "";
    const { kind, matrix, edges, n, gains, values, items, weights, prices, capacity, start, labels, colors } = example;
    if (matrix) return `<p>起点 V${start}。行是出发城市，列是到达城市。∞ 表示没有这条边。</p>` +
      table("距离矩阵", ["出发 ＼ 到达", ...indices(matrix.length).map(i => "V" + i)],
        matrix.map((row, i) => ["V" + (i + 1), ...row.map(value => value ?? "∞")]));
    if (edges) {
      const label = i => labels?.[i - 1] ?? i;
      const directed = ["dijkstra", "multistage"].includes(kind);
      const weighted = !["coloring", "hamilton"].includes(kind);
      const first = start ? "；起点 " + start : kind === "hamilton" ? "；演示固定起点 1" :
        kind === "coloring" ? "；颜色为 1～" + colors : kind === "multistage" ? "；源点 1、收点 " + n : "";
      return `<p>顶点 ${indices(n).map(label).join("、")}${first}。下表为全部${directed ? "有向弧" : "无向边"}。</p>` +
        table("边表", directed ? ["起点", "终点", "费用"] : ["端点", "端点", ...(weighted ? ["权重"] : [])],
          edges.map(([u, v, w]) => [label(u), label(v), ...(weighted ? [w] : [])]));
    }
    if (gains) return table("分配不同份额的收益", ["工程 ＼ 份额", ...gains[0].map((_, x) => x)],
      gains.map((row, i) => ["G" + (i + 1), ...row]));
    if (weights) return `<p>容量 ${capacity}。</p>` +
      table("物品表", ["原编号", "重量", "价值"], weights.map((w, i) => [i + 1, w, prices[i]]));
    if (items) return table("字符频率", ["字符", "频率"], items);
    if (values) return `<p>输入序列 <code>${escape(list(values))}</code>。</p>`;
    return `<p>棋盘为 ${n}×${n}，行和列从 1 开始编号。</p>`;
  }

  function run(example) {
    const { kind, n, edges, start, matrix, gains, items, colors, values, weights, prices, capacity } = example;
    switch (kind) {
      case "prim": case "kruskal": return solvers.mst(n, edges, kind, start);
      case "huffman": return solvers.huffman(items);
      case "allocation": return solvers.allocation(gains);
      case "coloring": case "hamilton": return solvers.searchTree(n, edges, kind, colors);
      case "dijkstra": return solvers.dijkstra(n, edges);
      case "multistage": return solvers.stages(n, edges);
      case "fraction": return solvers.fractions(weights, prices, capacity);
      case "tsp": return tsp.solve(matrix.map(row => row.map(value => value ?? Infinity)), start - 1);
      case "queens": return study.queens(n);
      case "bagdp": return study.backpack(weights.map((weight, i) => ({ weight, value: prices[i] })), capacity);
      case "merge": return study.merge(values);
      case "radix": return solvers.radix(values);
      case "extrema": return solvers.extrema(values);
    }
  }

  function allocationOptions(data, i, x) {
    if (i === 0) return `只有第一项，全部 ${x} 份给它，f₁(${x})=G₁(${x})=${data.table[0][x]}。`;
    return `给工程 ${i + 1} 的 z 从 0 到 ${x}。` +
      Array.from({ length: x + 1 }, (_, z) =>
        `z=${z}：G${i + 1}(${z})+f${i}(${x - z})=${data.gains[i][z]}+${data.table[i - 1][x - z]}`).join("；") +
      `。最大值 ${data.table[i][x]}，记 z=${data.choices[i][x]}。`;
  }

  function allocationTable(data, frame, selected) {
    const written = frame?.kind === "cell" || frame?.kind === "base";
    const rows = data.table.map((row, i) => [
      "f" + (i + 1), ...row.map((value, x) => {
        if (written && (i > frame.row || (i > 0 && i === frame.row && x > frame.column))) return "—";
        return value;
      })
    ]);
    const [activeRow, activeCol] = selected ?? (frame ? [frame.row, frame.column] : [data.table.length - 1, data.total]);
    return table("每格可查看计算依据", ["工程 ＼ 份额", ...data.table[0].map((_, x) => x)], rows, (value, i, c) => {
      if (!c || typeof value !== "number") return escape(value);
      const x = c - 1;
      const active = activeRow === i && activeCol === x;
      const depends = activeRow === i + 1 && x <= activeCol;
      return `<button type="button" class="paper-cell ${active ? "state-active" : depends ? "state-dependency" : ""}"
        aria-pressed="${active}" aria-label="第 ${i + 1} 行 ${x} 份，收益 ${value}" data-paper-cell="${i}/${x}">${value}</button>`;
    }) + `<p class="paper-calculation" data-paper-calculation aria-live="polite">${escape(allocationOptions(data, activeRow, activeCol))}</p>`;
  }

  function huffmanTree(node) {
    return `<li><span>${escape(node.left ? node.weight : node.label + " · " + node.weight)}</span>${node.left ?
      `<ol aria-label="左 0、右 1">${huffmanTree(node.left)}${huffmanTree(node.right)}</ol>` : ""}</li>`;
  }

  function treeRows(data, starter = null) {
    const byPrefix = new Map();
    for (const frame of data.frames) {
      if (frame.kind !== "try" || (starter !== null && frame.prefix[0] !== starter)) continue;
      const name = frame.prefix.join(",") || "根";
      if (!byPrefix.has(name)) byPrefix.set(name, []);
      byPrefix.get(name).push(`${frame.value}${frame.reason ? " × " + frame.reason : " ✓"}`);
    }
    return table("按前缀重建完整搜索树", ["结点前缀", "子枝（✓ 下降，× 剪掉）"],
      [...byPrefix.entries()].map(([name, candidates]) => [name, candidates.join("；")]));
  }

  function answer(example, item) {
    const data = run(example);
    switch (example.kind) {
      case "prim": case "kruskal": {
        const trace = data.frames.filter(f => f.kind === "take" || f.kind === "skip");
        return table("生成过程", ["次序", "边 / 权", "处理", "累计权重"], trace.map((f, i) => [
          i + 1, f.edge.slice(0, 2).join("–") + " / " + f.edge[2], f.kind === "take" ? "选入" : "成环，跳过", f.total
        ])) + `<p>生成树总权重 <strong>${data.total}</strong>。</p>`;
      }
      case "huffman": return table("两个最小根合并的顺序", ["轮次", "左", "右", "父权"], data.frames.filter(f => f.kind === "merge")
        .map((f, i) => [i + 1, f.left.label + " · " + f.left.weight, f.right.label + " · " + f.right.weight, f.node.weight])) +
        `<ol class="paper-tree">${huffmanTree(data.root)}</ol>` +
        table("一组最优编码", ["字符", "码字", "频率 × 码长"], example.items.map(([s, w]) => [s, data.codes[s], w * data.codes[s].length])) +
        `<p>带权路径长度 <strong>${data.total}</strong>。</p>`;
      case "allocation": return allocationTable(data) +
        `<p>按工程原序分配 ${list(data.shares)}，利润 <strong>${data.value}</strong>。</p>`;
      case "dijkstra": return table("定型后各点的暂定距离", ["定型顶点", ...indices(example.n)], data.rows.map(([v, ...values]) => [v, ...values.map(format)])) +
        table("从 1 正向写出最短路", ["终点", "距离", "路径"], data.paths.map((p, i) => [i + 1, format(data.costs[i]), p.join(" → ") || "无路"]));
      case "multistage": return table("逆序更新", ["顶点", "剩余费用", "下一站"], data.cost.map((value, i) => [i + 1, format(value), data.next[i] ?? "—"]).reverse()) +
        `<p>顺着后继走 ${data.path.join(" → ")}，费用 <strong>${format(data.value)}</strong>。</p>`;
      case "fraction": {
        const fractional = item.id === "y22-3-2" ? solvers.fractionalTable(example.weights, example.prices, example.capacity) : null;
        return (fractional ? table("分割 DP 的 H(i,c)", ["前 i 件 ＼ 容量", ...fractional.rows[0].map((_, c) => c)],
          fractional.rows.map((row, i) => [i, ...row])) : "") +
          table(fractional ? "独立复核的密度贪心" : "按密度排序的装载步骤", ["原编号", "价值/重量", "取用重量", "剩余容量"],
            data.rows.map(r => [r.i + 1, r.price + "/" + r.weight, r.taken, r.remaining]));
      }
      case "tsp": return table("按剩余集合大小填表", ["当前位置 i", "待访集合 U", "候选费用", "d(i,U)", "下一站"],
        data.rows.map(row => {
          const frame = data.frames.find(f => f.kind === "commit" && f.state.key === row.key);
          return [row.i + 1, "{" + tsp.members(row.mask, data.costs.length).map(k => k + 1).join(",") + "}",
            frame?.options.map(o => tsp.costText(o.edge) + "+" + tsp.costText(o.dependency.value)).join("；") ?? "直返",
            tsp.costText(row.value), row.next === null ? "直接返回" : row.next + 1];
        })) + `<p>最优费用 <strong>${tsp.costText(data.best)}</strong>，路线 ${data.route.map(v => "V" + (v + 1)).join(" → ")}。</p>`;
      case "coloring": case "hamilton": {
        const starter = item.id === "v-color" ? 1 : null;
        const answers = data.solutions.filter(solution => starter === null || solution[0] === starter);
        return treeRows(data, starter) + `<p>${answers.length ? "完整解 " + answers.map(values =>
          example.kind === "hamilton" ? values.concat(1).join(" → ") : list(values)).join("；") : "没有可行闭环。"}。</p>`;
      }
      case "queens": return table("到第一个解的试探", ["行", "候选列", "判断"], data.frames.filter(f => f.kind === "try")
        .map(f => [f.row, f.col, f.rule ? "与第 " + f.conflict + " 行" + f.rule : "通过"])) +
        `<p>第一个解 ${list(data.solution)}。</p>`;
      case "bagdp": return table("0/1 背包状态表", ["前 i 件 ＼ 容量", ...data.table[0].map((_, c) => c)], data.table.map((row, i) => [i, ...row]));
      case "radix": return table("低位到高位的稳定收桶", ["轮次", "顺序"], data.map((row, i) => [i + 1, row.join(" → ")]));
      case "extrema": return table("子问题回传过程", ["区间（0 起）", "最大", "最小", "累计比较"], data.frames.filter(f => f.kind === "base" || f.kind === "merge")
        .map(f => ["[" + f.low + "," + f.high + "]", ...f.result, f.count]));
      case "merge": return "";
    }
  }

  globalThis.ReviewPaperWork = { input, run, answer, table, treeRows, huffmanTree, allocationTable, list };
}());
