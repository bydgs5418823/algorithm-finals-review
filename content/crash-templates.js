(function () {
  "use strict";

  const node = typeof module === "object" && module.exports;
  const { number: n } = node ? require("./crash-practice.js") : globalThis.ReviewCrashPractice;
  const quick = node ? require("../assets/quicksort.js") : globalThis.ReviewQuickSort;
  const tsp = node ? require("../assets/tsp.js") : globalThis.ReviewTsp;
  const bag = node ? require("../assets/knapsack.js") : globalThis.ReviewKnapsack;
  const list = values => "[" + values.join(",") + "]";
  const sorted = values => [...values].sort((a, b) => a - b);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const verify = (condition, label) => { if (!condition) throw new Error("速成样例校验失败：" + label); };
  const inversions = values => values.reduce((total, item, i) => total + values.slice(i + 1).filter(next => next < item).length, 0);

  function bubble(input, firstPass) {
    const a = [...input];
    let swaps = 0;
    let comparisons = 0;
    const passes = [];
    for (let end = a.length - 1; end >= 1; end--) {
      const before = swaps;
      for (let i = 0; i < end; i++) {
        comparisons++;
        if (a[i] > a[i + 1]) {
          [a[i], a[i + 1]] = [a[i + 1], a[i]];
          swaps++;
        }
      }
      passes.push({ state: list(a), swaps: swaps - before });
    }
    verify(same(a, sorted(input)) && swaps === inversions(input) && comparisons === a.length * (a.length - 1) / 2, "冒泡");
    const num = firstPass ? passes[0].swaps : comparisons;
    // In one left-to-right pass, every item below the running maximum is swapped once.
    const firstReference = input.slice(1).filter((value, i) => value < Math.max(...input.slice(0, i + 1))).length;
    verify(passes[0].swaps === firstReference, "冒泡首轮");
    return n("从左到右比较相邻项，逆序就交换。用冒泡排序排 " + list(input) + "，每趟排好一项末尾，做到只剩首项。" +
      (firstPass ? "第一趟发生多少次交换？" : "整个算法比较元素大小多少次？包含未发生交换的比较。"), num,
    "外层每趟缩短一个末端位置。", firstPass ? "左向右比较时，当前最大值一直留在后面。" : "把每趟的活动长度减 1 后相加。",
    ...passes.map((pass, i) => "第 " + (i + 1) + " 趟做 " + (a.length - 1 - i) + " 次比较、" + pass.swaps + " 次交换，得到 " + pass.state + "。"),
    firstPass ? "仅取第一趟的交换数。" : "固定循环的比较次数与交换次数是不同的计数。");
  }

  function merge(left, right) {
    let i = 0, j = 0, comparisons = 0;
    const result = [], checked = [];
    while (i < left.length && j < right.length) {
      const takeLeft = left[i] <= right[j];
      checked.push(left[i] + " 与 " + right[j] + " 比，写入 " + (takeLeft ? left[i] : right[j]));
      comparisons++;
      result.push(takeLeft ? left[i++] : right[j++]);
    }
    result.push(...left.slice(i), ...right.slice(j));
    const tagged = [...left.map(value => ({ value, left: true })), ...right.map(value => ({ value, left: false }))]
      .sort((a, b) => a.value - b.value);
    const usedUp = Math.min(tagged.findLastIndex(item => item.left), tagged.findLastIndex(item => !item.left)) + 1;
    verify(same(result, tagged.map(item => item.value)) && comparisons === usedUp, "稳定合并");
    return { result, comparisons, checked };
  }

  function mergeQuestion(left, right, position = 0) {
    const step = merge(left, right);
    const tail = "一段用完后，直接复制另一段，完整结果 " + list(step.result) + "。";
    return n("合并两个升序段 " + list(left) + " 与 " + list(right) + (position ?
      "，结果第 " + position + " 项是什么？从 1 开始数。" : "。复制余项不做键值比较，共比较几个段首？"),
    position ? step.result[position - 1] : step.comparisons, "两个指针分别看各自段首。",
    position ? "写入一项就把对应指针右移。" : "有一个指针到末尾就停止比较。",
    step.checked.join("。") + "。", tail);
  }

  function mergePasses(input, askCalls) {
    let current = [...input], calls = 0;
    const rounds = [];
    for (let size = 1; size < input.length; size *= 2) {
      const parts = [];
      for (let i = 0; i < current.length; i += size * 2) {
        const left = current.slice(i, i + size), right = current.slice(i + size, i + 2 * size);
        if (right.length) calls++;
        parts.push(right.length ? merge(left, right).result : left);
      }
      const reference = parts.flatMap((_, index) => sorted(input.slice(index * 2 * size, (index + 1) * 2 * size)));
      current = parts.flat();
      verify(same(current, reference), "底向上每轮有序段");
      rounds.push(current);
    }
    verify(calls === input.length - 1, "每次 merge 使段数少一");
    return n("自底向上合并排序处理 " + list(input) +
      (askCalls ? "。实际合并了多少对相邻有序段？单独余段无需调用。" : "。第 2 轮结束后第 3 项是什么？从 1 数。"),
    askCalls ? calls : rounds[1][2], "开始时单项天然有序。", "每轮把邻段两两合并，段长翻倍，单独尾段照留。",
    ...rounds.map((row, i) => "第 " + (i + 1) + " 轮可得到 " + list(row) + "。"),
    askCalls ? "最初 " + input.length + " 个段，每次实际合并使段数减一，最终只剩 1 段。" : "第二轮合并的基本段长为 2，下一轮才合并更长的段。");
  }

  function insertion(input, askLast) {
    const a = [...input], rounds = [];
    for (let i = 1; i < a.length; i++) {
      const key = a[i];
      let j = i, shells = 0;
      while (j > 0 && a[j - 1] > key) {
        a[j] = a[j - 1];
        j--;
        shells++;
      }
      a[j] = key;
      verify(same(a.slice(0, i + 1), sorted(input.slice(0, i + 1))), "插入前缀");
      rounds.push({ key, shells, state: list(a) });
    }
    const count = rounds.reduce((sum, round) => sum + round.shells, 0);
    verify(count === inversions(input) && rounds.at(-1).shells === input.slice(0, -1).filter(item => item > input.at(-1)).length,
      "插入右移次数");
    return n("用教材的升序直接插入排序处理 " + list(input) +
      (askLast ? "。最后一轮有多少已有元素右移？不计待插入值回填。" : "。全过程移动了多少个已有元素？只计右移动作。"),
    askLast ? rounds.at(-1).shells : count, "每次先保存待插入值。", "已有前缀从右向左，只有严格更大的项才右移。",
    ...rounds.map(round => "插入 " + round.key + " 时右移 " + round.shells + " 项，得到 " + round.state + "。"));
  }

  function binary(input, target, countOnly) {
    let low = 0, high = input.length - 1, found = -1;
    const reads = [];
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      reads.push("在 [" + low + "," + high + "] 查下标 " + mid + "，值为 " + input[mid] + "。");
      if (input[mid] === target) { found = mid; break; }
      if (input[mid] < target) low = mid + 1;
      else high = mid - 1;
    }
    verify(found === input.indexOf(target), "折半查找");
    return n("在升序数组 " + list(input) + " 找 " + target + "。使用包含两端的闭区间，中点向下取整，" +
      (countOnly ? "共探查几个中点？" : "返回哪个从 0 起的下标？未找到填 −1。"),
    countOnly ? reads.length : found, "开始时区间包括整个数组。", "每次比较后跨过已经排除的中点。",
    ...reads, found === -1 ? "候选区间变空，返回 −1。" : "命中后立即返回该下标。");
  }

  function horner(coefficients, x, firstOnly) {
    let value = coefficients[0];
    const values = [];
    for (const a of coefficients.slice(1)) {
      const before = value;
      value = value * x + a;
      values.push({ value, text: before + " × " + x + " + (" + a + ") = " + value + "。" });
    }
    const direct = coefficients.reduce((sum, a, i) => sum + a * x ** (coefficients.length - i - 1), 0);
    verify(value === direct && values[0].value === coefficients[0] * x + coefficients[1], "Horner");
    return n("Horner 输入从高次到低次的系数 " + list(coefficients) + "，x=" + x +
      (firstOnly ? "。从最高次系数开始，第一个乘加更新后存什么值？" : "。整个多项式值是多少？"),
    firstOnly ? values[0].value : value, "先拿第一个系数当暂存值。", "每一步都是已有值乘 x 再加下一个系数。",
    ...values.map(row => row.text));
  }

  function quickQuestion(input, count) {
    const run = quick.trace(input);
    const first = run.partitions[0];
    const at = input.slice(1).filter(value => value <= input[0]).length;
    const expected = input.length * (input.length - 1) / 2;
    verify(same(run.array, sorted(input)) && first.pivot === at && (!count || run.comparisons === expected), "教材快排");
    if (count) return n("对严格递增的 " + list(input) + " 做快排。每段取首项 x 作枢点，其余项各和 x 比一次，不大于 x 的放左侧，归位后递归两侧。关键字比较共多少次？",
      run.comparisons, "首元素每次是区间最小值。", "每轮只解决首项，另一侧仍需排序。",
      ...run.partitions.map(part => "区间长度 " + (part.high - part.low + 1) + "，比较 " + (part.high - part.low) + " 次，左右长度 " + part.left + " 与 " + part.right + "。"));
    const swaps = run.frames.filter(frame => frame.stack.length === 1 && frame.kind === "swap");
    return n("快排首次划分 " + list(input) + "。首项作枢点，其余项中不大于它的收在左边，较大的留右边，最后把枢点换到两组之间。枢点最终下标是多少？从 0 编号。",
      at, "把首元素留作比较标准。", "相等归左，结束后把枢点换到左区末尾。",
      "枢点为 " + first.x + "。其余数中有 " + at + " 项不大于它，i 最后为 " + at + "。",
      ...swaps.map(frame => "交换 " + frame.exchanged.join(" 与 ") + " 得 " + list(frame.array) + "。"),
      "枢点归位后为 " + list(first.array) + "。递归两侧要避开该下标。");
  }

  const edgeLabels = (names, edges) => edges.map(([from, to, cost]) => names[from] + "→" + names[to] + "=" + cost).join("、");
  const costsText = (names, values) => values.map((value, i) => names[i] + "=" + (value === Infinity ? "∞" : value)).join("、");
  const graphNames = ["S", "A", "B", "T"];

  function dijkstra(edges) {
    const dist = [0, Infinity, Infinity, Infinity];
    const settled = new Set();
    const rounds = [];
    for (let i = 0; i < dist.length; i++) {
      const next = dist.reduce((best, value, j) => !settled.has(j) && value < (best < 0 ? Infinity : dist[best]) ? j : best, -1);
      if (next === -1) break;
      settled.add(next);
      for (const [from, to, cost] of edges) {
        if (from === next && !settled.has(to)) dist[to] = Math.min(dist[to], dist[from] + cost);
      }
      rounds.push({ next, dist: dist.slice() });
    }
    const reference = [0, Infinity, Infinity, Infinity];
    for (let pass = 1; pass < reference.length; pass++) {
      for (const [from, to, cost] of edges) reference[to] = Math.min(reference[to], reference[from] + cost);
    }
    verify(same(dist, reference) && rounds.length === 4, "Dijkstra 与逐边松弛");
    return { dist, rounds };
  }

  function dijkstraQuestion(edges, checkRound = 0) {
    const { dist, rounds } = dijkstra(edges);
    const value = checkRound ? rounds[checkRound].dist[1] : dist[3];
    return n("有向图的边为 " + edgeLabels(graphNames, edges) +
      "，用 Dijkstra 从 S 出发。" + (checkRound ? "从 S 之后再确定 " + checkRound + " 个顶点并做松弛，此时 A 的暂定距离是几？" :
      "到 T 的最终距离是多少？"), value,
    "起点已知为 0，按暂定距离从小到大确定。", "每次用已确定的总距加一条出边去改善旧距离。",
    ...rounds.slice(0, checkRound ? checkRound + 1 : rounds.length).map(round =>
      "确定 " + graphNames[round.next] + " 并更新后，" + costsText(graphNames, round.dist) + "。"));
  }

  function dagQuestion(edges, longest) {
    const names = ["A", "B", "C", "T"];
    const unreachable = longest ? -Infinity : Infinity;
    const combine = longest ? Math.max : Math.min;
    const table = [unreachable, unreachable, unreachable, 0], details = [];
    for (let from = 2; from >= 0; from--) {
      const terms = edges.filter(([start]) => start === from).map(([, to, cost]) => [to, cost, table[to]]);
      table[from] = combine(...terms.map(([, x, y]) => x + y));
      details.push("从 " + names[from] + " 出发试 " + terms.map(([to, cost, rest]) =>
        names[to] + " 的 " + cost + "+" + rest).join("、") + "，这一格为 " + table[from] + "。");
    }
    function paths(from) {
      return from === 3 ? [0] : edges.filter(([i]) => i === from)
        .flatMap(([, to, cost]) => paths(to).map(length => cost + length));
    }
    verify(table[0] === combine(...paths(0)), "多段图逐路枚举");
    return n("多段有向图有 " + edgeLabels(names, edges) + "，从 A 到 T 的" + (longest ? "最长" : "最短") + "路径费用是多少？",
      table[0], "先写终点到终点的费用 0。", "逆着箭头从后往前填，每个候选都是一跳费加余程费。",
      "终点 T 的状态为 0。", ...details);
  }

  const presentMatrix = values => values.map(row => list(row)).join("、");
  function tspQuestion(matrix, subproblem) {
    const run = tsp.solve(matrix);
    verify(run.verified && run.best !== Infinity, "货郎担穷举校验");
    const key = subproblem ? tsp.key(1, 12) : tsp.key(0, run.full);
    const frame = run.frames.find(item => item.kind === "commit" && item.state.key === key);
    if (subproblem) {
      const fee = (route) => route.slice(1).reduce((sum, next, i) => sum + matrix[route[i]][next], 0);
      verify(tsp.costText(frame.state.value) === String(Math.min(fee([1, 2, 3, 0]), fee([1, 3, 2, 0]))), "货郎担余程独立枚举");
    }
    const states = new Map(run.rows.map(row => [row.key, row]));
    const choices = frame.options.map(({ k, edge, dependency, total }) => {
      const legs = [];
      let row = dependency;
      while (row.mask && row.next !== null) {
        legs.push(tsp.costText(run.costs[row.i][row.next]));
        row = states.get(tsp.key(row.next, row.mask ^ (1 << row.next)));
      }
      legs.push(tsp.costText(run.costs[row.i][run.start]));
      const suffix = Number.isFinite(dependency.value) ? "到达后，剩余各段的费用是 " + legs.join("+") + "，合计 " +
        tsp.costText(dependency.value) : "该站的余程无解";
      return "若先去 " + (k + 1) + "，先付 " + tsp.costText(edge) + "。" + suffix + "。这条候选总费为 " + tsp.costText(total) + "。";
    });
    return n("固定起点为城市 1，从 1 编号的有向费用矩阵逐行是 " + presentMatrix(matrix) +
      "，∞ 表示无直达边。" + (subproblem ? "当前在 2，还要去 3、4 再回 1。d(2,{3,4}) 的值是多少？" :
        "访问其他城市各一次并回到 1 的最小费用是多少？"), tsp.costText(frame.state.value),
    "先写没有剩余城市的回家费用。", "试每个合法下一站，把当前边与后继状态相加。",
    ...choices,
    "取最小 " + tsp.costText(frame.state.value) + (subproblem ? "，此格的 next 是 " + (frame.state.next + 1) + "。" :
      "，按 next 得 " + run.route.map(i => i + 1).join("→") + "。"));
  }

  function allocation(profits) {
    const total = profits[0].length - 1;
    const table = [profits[0].slice()], choice = [profits[0].map((_, j) => j)];
    for (const [i, row] of profits.entries()) {
      if (i === 0) continue;
      const values = [], take = [];
      for (let shares = 0; shares <= total; shares++) {
        const candidates = row.slice(0, shares + 1).map((value, z) => value + table[i - 1][shares - z]);
        values.push(Math.max(...candidates));
        take.push(candidates.indexOf(values.at(-1)));
      }
      table.push(values);
      choice.push(take);
    }
    function enumerate(i, shares) {
      if (i === 0) return [{ parts: [shares], value: profits[0][shares] }];
      return profits[i].slice(0, shares + 1).flatMap((value, z) =>
        enumerate(i - 1, shares - z).map(row => ({ parts: [...row.parts, z], value: row.value + value })));
    }
    for (const [i, row] of table.entries()) {
      for (const [j, value] of row.entries()) verify(value === Math.max(...enumerate(i, j).map(entry => entry.value)), "资源表逐列枚举");
    }
    let remainder = total;
    const split = [];
    for (let i = profits.length - 1; i >= 0; i--) {
      const z = choice[i][remainder];
      split.unshift(z);
      remainder -= z;
    }
    const best = table.at(-1)[total];
    const optimal = enumerate(profits.length - 1, total).filter(row => row.value === best);
    verify(optimal.length === 1 && same(optimal[0].parts, split), "资源回推的唯一份额");
    return { table, split, best, total };
  }

  function resourceQuestion(profits, target) {
    const { table, split, best, total } = allocation(profits);
    const ask = { best: "最大总收益是多少？", row: "前两项目恰分 " + total + " 份的最优值是多少？",
      last: "最优方案中第 3 项目拿几份？", rest: "回推确定第 3 项目后，给前两个项目还剩几份？" };
    const values = { best, row: table[1][total], last: split[2], rest: total - split[2] };
    const last = profits[2].map((p, z) => p + table[1][total - z]);
    const secondRow = profits[1].map((p, z) => p + "+" + table[0][total - z] + "=" + (p + table[0][total - z]));
    const rowSteps = ["工程 2 从 0 到 " + total + " 份，每个候选都是它的收益加工程 1 用余量的收益。",
      "依次比较 " + secondRow.join("、") + "，取最大值 " + values.row + "。此题到前两项目为止。"];
    const wholeSteps = ["按项目逐行得到 " + presentMatrix(table) + "。",
      "最后一行总份额格，给第三项目 0 到 " + total + " 份的候选依次为 " + list(last) + "。取最大 " + best + "。",
      "依决策回推，得到分配 " + list(split) + "，确定第 3 项目的份额后剩 " + (total - split[2]) + " 份。"];
    return n("把 " + total + " 份资源恰好分给三项工程。各项目从 0 份起的收益依次为 " + presentMatrix(profits) + "。" + ask[target],
      values[target], "第一行就是全部分给项目 1 的收益。", "每格枚举本项目的份额，其余份额去上一行查。",
      ...(target === "row" ? rowSteps : wholeSteps));
  }

  function subsets(items, capacity) {
    const valid = [];
    for (let mask = 0; mask < 2 ** items.length; mask++) {
      let w = 0, p = 0;
      const chosen = [];
      for (const [i, [weight, value]] of items.entries()) {
        if (!(mask & (1 << i))) continue;
        w += weight;
        p += value;
        chosen.push(i + 1);
      }
      if (w <= capacity) valid.push({ w, p, chosen });
    }
    return valid;
  }

  function dpBagQuestion(items, capacity, target) {
    const rows = [Array(capacity + 1).fill(0)];
    for (const [i, [weight, value]] of items.entries()) {
      const previous = rows[i];
      rows.push(previous.map((skip, j) => j < weight ? skip : Math.max(skip, previous[j - weight] + value)));
    }
    for (const [i, row] of rows.entries()) for (const [j, value] of row.entries()) {
      verify(value === Math.max(...subsets(items.slice(0, i), j).map(item => item.p)), "0/1 背包 DP 表逐格穷举");
    }
    const chosen = [];
    let j = capacity;
    const trace = [];
    const best = rows.at(-1)[capacity];
    for (let i = items.length; i > 0; i--) {
      const take = rows[i][j] > rows[i - 1][j];
      const at = "第 " + i + " 件，容量 " + j + "，本行 " + rows[i][j] + " 与上一行 " + rows[i - 1][j] + " 比。";
      if (take) {
        chosen.unshift(i);
        j -= items[i - 1][0];
      }
      trace.push(at + (take ? "取，剩余容量 " + j + "。" : "不取，容量保留。"));
    }
    verify(subsets(items, capacity).some(item => item.p === best && same(item.chosen, chosen)), "0/1 背包 DP 回填");
    const last = items.length;
    const ask = { best: "最大价值是多少？", skip: "在末格，若先算不取第 " + last + " 件的候选，它是多少？",
      rest: "从末格回填，处理完最后一件之后的容量是多少？值相等跳过。",
      weight: "依二维表倒推一组解，值相等时跳过当前物品。这组解总重量是多少？" };
    const values = { best, skip: rows[last - 1][capacity],
      rest: rows[last][capacity] > rows[last - 1][capacity] ? capacity - items.at(-1)[0] : capacity, weight: capacity - j };
    const skipStep = "末格不取第 " + last + " 件时，仍有容量 " + capacity + "，只能用前 " + (last - 1) + " 件。" +
      "所以查上行同列 optp[" + (last - 1) + "][" + capacity + "]=" + values.skip + "。";
    return n("背包容量 " + capacity + "，物品（重，值）依次为 " + presentMatrix(items) + "。只允许整件取舍，用二维 DP 表。" + ask[target],
      values[target], "列是容量，行表示允许选前几件。", "同列看不取，向上一行减过重量的列看取。回填时从最后一行比起。",
      "从容量 0 起，逐行填得 " + presentMatrix(rows) + "。",
      ...(["rest", "weight"].includes(target) ? trace : []),
      target === "skip" ? skipStep : "末格最优值 " + best + "，回填取原编号 " + list(chosen) + "，总重 " + (capacity - j) + "。");
  }

  function bagSearchQuestion(items, capacity, estimateOnly) {
    const run = bag.trace(items.map(([weight, value]) => ({ weight, value })), capacity);
    verify(run.check.verified, "0/1 背包回溯的子集校验");
    const caption = "容量 " + capacity + "，物品（重，值）依次为 " + presentMatrix(items) + "。";
    if (!estimateOnly) return n(caption + "用教材深度优先回溯，只能整件取。最大价值是多少？", run.best.p / bag.SCALE,
      "以价值重量比降序试取。超重时剪掉取支。", "上界只决定是否搜索，最好值必须来自可行的整件组合。",
      ...run.frames.filter(frame => frame.kind === "update").map(frame =>
        "找到可行组合 " + list(frame.best.chosen) + "，更新最好值为 " + frame.best.p / bag.SCALE + "。"),
      "小规模可以独立核对。所有装得下的取法及其价值是 " +
        subsets(items, capacity).map(({ chosen, p }) => (chosen.length ? list(chosen) : "空包") + " 值 " + p).join("、") + "。",
      "最高价值 " + run.best.p / bag.SCALE + "，对应取 " + list(run.best.chosen) + "，总重 " + run.best.w / bag.SCALE + "。");
    const upper = run.frames.find(frame => frame.kind === "bound").upper;
    const result = upper.numerator / upper.denominator / bag.SCALE;
    const allRelaxed = subsets(items, capacity).flatMap(row => [
      row.p, ...items.map(([w, p], i) => row.chosen.includes(i + 1) ? 0 : row.p + Math.min(w, capacity - row.w) * p / w)
    ]);
    verify(result === Math.max(...allRelaxed), "根上界枚举整件及至多一个比例件");
    return n(caption + "在教材回溯的根结点，把余下物品临时按可分割背包装入来估上界。上界是多少？", result,
      "按价值重量比从高到低。", "遇到装不下时，按剩余容量占该件重量的比例计价。",
      ...upper.terms.map(term => "物品 " + term.id + " 的估值贡献为 " +
        term.take / bag.SCALE + "/" + term.w / bag.SCALE + " × " + term.p / bag.SCALE + "。"),
      "根的现有价值为 0，加上这些贡献得 " + result + "。真正的组合只取整件，本例实际最优值为 " + run.best.p / bag.SCALE + "。");
  }

  const graph1 = [[0,1,4],[0,2,1],[0,3,9],[2,1,2],[1,3,1],[2,3,6]];
  const graph2 = [[0,1,5],[0,2,2],[0,3,10],[2,1,1],[2,3,8],[1,3,2]];
  const profit1 = [[0,3,4,5],[0,2,6,6],[0,1,2,3]];
  const profit2 = [[0,3,4,5,6],[0,2,3,5,7],[0,5,8,12,13]];
  const items1 = [[2,4],[3,6],[1,3]];
  const items2 = [[2,5],[4,7],[3,8],[1,2]];
  const x = "∞";
  const templates = {
    "K02-01": [bubble([6,2,5,3,1], false), bubble([2,1,5,3,4], true)],
    "K02-03": [mergeQuestion([1,4,8], [2,3]), mergeQuestion([2,6], [1,3,7], 3)],
    "K02-04": [insertion([6,3,5,2], false), insertion([4,2,6,4], true)],
    "K02-05": [binary([1,4,6,8,10,13], 10, false), binary([2,5,9,11,18], 10, true)],
    "K03-01": [mergePasses([5,1,7,2,3], true), mergePasses([4,6,1,2,3,5], false)],
    "K04-02": [horner([2,-3,4,1], 2, false), horner([1,0,-2,5], 3, true)],
    "K04-10": [quickQuestion([1,3,4,6,8], true), quickQuestion([5,8,2,5,7], false)],
    "K05-04": [dijkstraQuestion(graph1, 1), dijkstraQuestion(graph2, 1)],
    "K05-05": [dijkstraQuestion(graph1), dijkstraQuestion(graph2)],
    "K06-01": [tspQuestion([[x,2,8],[7,x,1],[4,5,x]], false),
      tspQuestion([[x,3,5,7],[5,x,4,2],[6,3,x,2],[4,5,6,x]], true)],
    "K06-02": [dagQuestion([[0,1,3],[0,2,5],[1,3,4],[2,3,1]], false),
      dagQuestion([[0,1,1],[0,2,2],[1,2,2],[1,3,3],[2,3,5]], true)],
    "K06-03": [resourceQuestion(profit1, "best"), resourceQuestion(profit2, "row")],
    "K06-04": [resourceQuestion(profit1, "last"), resourceQuestion(profit2, "rest")],
    "K06-05": [dpBagQuestion(items1, 4, "best"), dpBagQuestion(items2, 6, "skip")],
    "K06-06": [dpBagQuestion(items1, 4, "rest"), dpBagQuestion(items2, 6, "weight")],
    "K07-09": [bagSearchQuestion([[3,8],[1,2],[4,9]], 5, false), bagSearchQuestion([[2,6],[4,8],[3,3]], 3, true)]
  };

  if (node) module.exports = templates;
  else globalThis.ReviewCrashTemplates = templates;
}());
