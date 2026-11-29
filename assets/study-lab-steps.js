(function () {
  "use strict";

  const tex = String.raw;
  const distance = value => value === Infinity ? "∞" : String(value);
  const list = values => "[" + values.join(", ") + "]";
  const values = items => list(items.map(item => item.value));
  const interval = frame => `[${frame.low}, ${frame.high}]`;
  const lesson = (title, text, why, formula, active, lines) => ({ title, text, why, formula, active, lines });
  const question = (prompt, worked, options, correct, reason) => ({ prompt, worked, options, correct, reason });
  const definitions = {
    merge: {
      board: "闭区间与合并缓冲区",
      code: ["mergesort(A, low, high):", "    if low >= high: return", "    mid = (low + high) // 2",
        "    mergesort(A, low, mid)", "    mergesort(A, mid+1, high)", "    merge(A, low, mid, high)",
        "merge: i = low; j = mid+1; B = []", "    while 两段都还有号可取:", "        取较小队头进 B（相等先左），推进相应指针",
        "    将未用完的一段接到 B 后", "    依次把 B 写回 A[low..high]"],
      variables: [["range", "low,mid,high", "本层闭区间的开头、分界、结尾下标。"],
        ["pointers", "i,j", "左右两叠中还没取走的第一张卡片的位置。"], ["buffer", "B", "按先后顺序存放取出的项，整段准备好后写回。"]],
      steps(run, index) {
        const f = run.frames[index];
        const split = tex`[low,mid],\quad[mid+1,high]`;
        if (f.kind === "split") return lesson(`拆分 ${interval(f)}`, `中点 ${f.mid}，先排左段 [${f.low}, ${f.mid}]，再排右段 [${f.mid + 1}, ${f.high}]。`,
          "两个闭区间不重叠，合起来恰好覆盖原区间。先让小段有序，合并时才能只看队头。", split, ["range"], [2, 3, 4]);
        if (f.kind === "base") return lesson(`停止拆分 ${interval(f)}`, "这一段为空或只剩一个元素，可以直接返回。",
          "没有一对元素需要比较。上一层拿到已排好的小段后负责合并。", tex`low\ge high`, ["range"], [1]);
        if (f.kind === "compare") return lesson("比较两个队头", `左边下标 ${f.i} 是 ${f.array[f.i].value}，右边下标 ${f.j} 是 ${f.array[f.j].value}。合并缓冲区目前是 ${values(f.buffer)}。`,
          "两段各自有序，未取元素中最小的一定在这两个位置。取完只有那一边的指针右移。", tex`A[i]\le A[j]\ \Longrightarrow\ \text{先取左边}`, ["pointers", "buffer"], [6, 7, 8]);
        if (f.kind === "append") return lesson("接上剩余元素", `缓冲区现在是 ${values(f.buffer)}。接上还剩的 ${values(f.remaining)} 后即可写回。`,
          "另一段已经取空，剩下的一段本来有序，每一项都不小于已取出的末项。", "", ["buffer"], [9]);
        if (f.kind === "merge") return lesson(`写回 ${interval(f)}`, `按 ${values(f.buffer)} 逐项写回，这一整段有序了。`,
          "父区间会用这段有序结果做下一次合并。写回时每个位置只赋值一次。", "", ["range", "buffer"], [10]);
        if (f.kind === "done") return lesson("排序结束", `结果 ${values(run.array)}，元素比较 ${run.comparisons} 次。`,
          "同分时先取左半原位置更靠前的卡片，因此排序稳定。已独立对照按值与原位置排序的结果。", "", [], []);
        return lesson("指定整个区间", "从数组首尾开始。演示下标从 0 编号，卡片会保留原下标。",
          "当前数组没有排序要求以外的假设。先拆分，再使用同一个合并操作向上收拢。", "", ["range"], [0]);
      },
      plans(run) {
        const firstMerge = run.frames.findIndex(f => f.kind === "merge");
        const index = run.frames.findIndex((f, i) => f.kind === "compare" && firstMerge >= 0 && i > firstMerge);
        if (index < 0) return new Map();
        const f = run.frames[index];
        return new Map([[index, question(`比较 ${f.array[f.i].value} 和 ${f.array[f.j].value}，先抄哪侧的队头？`,
          "将 [2] 和 [5] 合并时，先抄左边的 2，再接上剩下的 5。", ["左段队头", "右段队头"],
          Number(f.take === f.j), `两段各自有序，先抄较小的 ${f.array[f.take].value}。同值时先抄左边以保留原顺序。`)]]);
      },
      recap: run => [`排好 ${values(run.array)}。`, `元素比较 ${run.comparisons} 次。先拆分，再比较两个队头，最后写回。`]
    },
    dijkstra: {
      board: "道路与距离标签",
      code: ["d[u] = 0; 其他 d = ∞; p = 未定", "S = {u}; 先松弛 u 的出边", "t = 未确定点中暂定 d 最小的点",
        "若 t 不存在或 d[t] 为 ∞：退出", "把 t 加入 S", "对于 t 的出边 t→v:",
        "    若 v 未确定且 d[t]+len < d[v]:", "        d[v] = d[t]+len; p[v] = t", "返回 d, p；从终点沿 p 还原路径"],
      variables: [["set", "S,t", "已经确定最短距离的点集，与这次新确定的点。"],
        ["distance", "d[v]", "此时从源到 v 的最好已知费用，确定前仍可能变小。"],
        ["pred", "p[v]", "以当前最好路线抵达 v 时，v 前面的一个点。"], ["edge", "w(t,v)", "从 t 直接去 v 的这一段费用。"]],
      steps(run, index) {
        const f = run.frames[index];
        const relax = tex`d[v]\gets d[t]+w(t,v)\quad\text{若 }v\notin S\text{ 且候选更短}`;
        if (f.kind === "relax") {
          const { from, to, weight } = f.edge;
          const outcome = f.changed ? `比原值 ${distance(f.old)} 短，写入 ${f.candidate}，前驱改为 ${from}。` :
            f.settled[to] ? `顶点 ${to} 的距离已经确定，保留 ${distance(f.old)}。` : `没有严格缩短原值 ${distance(f.old)}，保留原标签。`;
          return lesson(`检查边 ${from} → ${to}`, `候选 ${f.d[from]}+${weight}=${f.candidate}。${outcome}`,
            "把从源点到当前点的路段和新边拼起来。只有到未确定邻居的整段路更短时才替换。", relax, ["distance", "edge", "pred"], [5, 6, ...(f.changed ? [7] : [])]);
        }
        if (f.kind === "select") return lesson(`确定顶点 ${f.vertex}`, `它的暂定距离 ${f.d[f.vertex]} 是所有未确定点中最小的，加入 S。`,
          "绕到其他未确定点至少要走这么远，后续边非负，绕路不可能再缩短这个距离。接着沿它的出边试更新邻居。", tex`t=\arg\min_{v\notin S} d[v]`, ["set", "distance"], [2, 4]);
        if (f.kind === "stop") return lesson("余下的点不可达", "所有未确定点的暂定距离仍是 ∞，可以结束。",
          "如果存在一条可达路径，它从已确定区间跨出去的第一条边早已检查。没有新的有限标签，说明无路可达。", "", ["set", "distance"], [3]);
        if (f.kind === "done") return lesson("读距离并回推路线", `按顶点编号的距离是 ${list(run.distances.map(distance))}。表中列出逆读前驱后得到的路线。`,
          "前驱只在找到更短路线时记录。有限距离的每条路线费用都独立核查，∞ 表示从源点到不了。", "", ["pred"], [8]);
        return lesson("先给源点标 0", `源点 ${run.start} 已经确定，其他点先记 ∞。接着看源点能直达哪些点。`,
          "不走路就已经在起点。还没有找到其他点的路线，之后用源点出边更新这些初始距离。", tex`d[u]=0,\quad S=\{u\}`, ["distance", "set"], [0, 1]);
      },
      plans(run) {
        const index = run.frames.findIndex((f, i) => f.kind === "select" && run.frames[i + 1]?.kind === "relax" &&
          !run.frames[i + 1].settled[run.frames[i + 1].edge.to]);
        if (index < 0) return new Map();
        const next = run.frames[index + 1];
        const { from, to, weight } = next.edge;
        return new Map([[index, question(`接着检查 ${from}→${to}（权 ${weight}）。到 ${to} 的旧值 ${distance(next.old)} 要更新吗？`,
          "若到当前点的路长为 4，新边长 3，到邻居的旧路长为 9，则候选 4+3=7，应该更新。",
          ["保留原距离", "更新距离和前驱"], Number(next.changed),
          `候选为 ${next.d[from]}+${weight}=${next.candidate}。与旧值 ${distance(next.old)} 比较，只有严格变短才更新。`)]]);
      },
      recap: run => [`源点 ${run.start}；按顶点编号的距离 ${list(run.distances.map(distance))}。`,
        ...run.paths.map((path, v) => path.length ? `到 ${v}：${path.join(" → ")}，费用 ${run.distances[v]}。` : `到 ${v}：不可达。`)]
    },
    bagdp: {
      board: "按物品填价值表",
      code: ["optp[0][j] = 0; optp[i][0] = 0", "for i = 1..n:", "    for j = 1..M:",
        "        skip = optp[i-1][j]", "        若 j >= w[i]：take = optp[i-1][j-w[i]] + p[i]",
        "        写入可用候选中的较大值 optp[i][j]", "j = M; 从 i=n 逐行倒查",
        "    若 optp[i][j] > optp[i-1][j]：记 i，j -= w[i]", "返回 optp[n][M] 和选中物品"],
      variables: [["cell", "i,j", "前 i 件物品、这一格允许的最大总重量 j。"], ["item", "w_i,p_i", "第 i 件物品的重量、价值。"],
        ["prev", tex`\operatorname{optp}[i-1][j-w_i]`, "已经拿了第 i 件后，余下容量给前 i−1 件所能取得的最大价值。"]],
      steps(run, index) {
        const f = run.frames[index];
        if (f.kind === "compare" || f.kind === "write") {
          const item = run.items[f.i - 1];
          const choices = `不取：上行同列是 ${f.skip}。${f.take === null ? "当前容量小于重量，取件不可行。" :
            `取：容量剩 ${f.rest}，查上行该列得 ${f.previous}，加本件价值 ${item.value} 得 ${f.take}。`}`;
          return lesson(`${f.kind === "write" ? "写入" : "准备填"} optp[${f.i}][${f.j}]`,
            f.kind === "write" ? choices + ` 本格写 ${f.best}。` : choices,
            "前一行的方案没有第 i 件。用前一行既能复用小问题的最优值，也保证本件只取一次。",
            f.take === null ? tex`\operatorname{optp}[i][j]=\operatorname{optp}[i-1][j]\quad(j<w_i)` :
              tex`\max\{\operatorname{optp}[i-1][j],\ \operatorname{optp}[i-1][j-w_i]+p_i\}`,
            ["cell", "item", ...(f.take === null ? [] : ["prev"])], f.kind === "write" ? [5] : [2, 3, ...(f.take === null ? [] : [4])]);
        }
        if (f.kind === "trace") return lesson(`倒查第 ${f.i} 件`, `当前值 ${run.table[f.i][f.j]}，上行同列 ${run.table[f.i - 1][f.j]}。${f.pick ?
          `取本件，再到上一行容量 ${f.nextCapacity}。` : `可跳过本件，上一行仍查容量 ${f.j}。`}`,
          "如果跳过也能得到同样的最大值，可以沿不取的路径构造一组最优解。只有本件让价值提高时才必须选。",
          tex`\operatorname{optp}[i][j]>\operatorname{optp}[i-1][j]\ \Longrightarrow\ x_i=1`, ["cell", "item"], [6, 7]);
        if (f.kind === "done") return lesson("得到最优装法", `选择 ${run.chosen.join("、") || "空集"}，总重量 ${run.weight}，价值 ${run.best}。`,
          "末格给最大价值，回推给一组物品。独立枚举全部取舍组合，校验价值与重量。", "", [], [8]);
        return lesson("先填零边界", "前 0 件或容量为 0 时，价值都是 0。按物品一行一行往下填。",
          "没有物品可以选，或重量都为正而没有容量，只能空包。后续格子要用这些小答案。", tex`\operatorname{optp}[0][j]=\operatorname{optp}[i][0]=0`, ["cell"], [0, 1]);
      },
      plans(run) {
        const index = run.frames.findIndex(f => f.kind === "compare" && f.i > 1 && f.take !== null && f.skip !== f.take);
        if (index < 0) return new Map();
        const f = run.frames[index];
        return new Map([[index, question(`optp[${f.i}][${f.j}] 应该填哪个值？`, "若跳过本件得 2，取本件得 1+4=5，两种都可行，就填 5。",
          [String(f.skip), String(f.take)], Number(f.take > f.skip), `这里确实装得下，两条路分别给 ${f.skip} 和 ${f.take}。目标是最大价值，所以填 ${f.best}。`)]]);
      },
      recap: run => [`最大价值 ${run.best}，总重量 ${run.weight}，容量 ${run.capacity}。`,
        `从表末格倒查得到原编号 ${run.chosen.join("、") || "空集"}。共填 ${run.items.length * run.capacity} 个非边界格。`]
    },
    queens: {
      board: "候选格与已放皇后",
      code: ["从第 1 行、第 1 列开始", "检查本格与各已放皇后：列相同或绝对行差等于绝对列差就冲突",
        "    若冲突：试下一列", "    若可放：保存列号，推进到下一行的列 1",
        "若列用尽：撤销上一行的选择，并从它右边续试", "行放满：返回解；退过第 1 行：无解"],
      variables: [["row", "i,j", "这轮尝试的行、一个已放皇后的行。"],
        ["cols", "x_i,x_j", "两行分别使用的列号。"], ["delta", "|x_i-x_j|,|i-j|", "列差与行差，相等表示在同一条斜线上。"]],
      steps(run, index) {
        const f = run.frames[index];
        const constraint = tex`x_i\ne x_j,\qquad |x_i-x_j|\ne |i-j|`;
        if (f.kind === "try") {
          const col = f.columns[f.conflict - 1];
          const reason = f.conflict ? (f.rule === "同列" ? `两枚都在列 ${f.col}。` :
            `列差 |${f.col}−${col}|=${Math.abs(f.col - col)}，行差 ${f.row}−${f.conflict}=${f.row - f.conflict}，两者相等。`) :
            "与已放的点逐对比较，列不同且行差、列差不相等。";
          return lesson(`检查 (${f.row}, ${f.col})`, f.conflict ? `和第 ${f.conflict} 行的皇后${f.rule}。${reason} 跳到下一列。` :
            reason + " 这格可以放。", "前面已经放好的皇后彼此合法。加入一枚时，只需检查它与已有的位置。",
          constraint, ["row", "cols", "delta"], f.conflict ? [1, 2] : [1]);
        }
        if (f.kind === "place") return lesson(`放在 (${f.row}, ${f.col})`, f.row === run.n ? `已放满 ${run.n} 行。` :
          `保留前缀 ${list(f.columns)}，下一行从列 1 开始。`, "当前放法只保证目前合法。遇到后面的死路时还可以回来换位置。", "", ["row", "cols"], [3]);
        if (f.kind === "backtrack") return lesson(`第 ${f.row} 行的候选已用完`, f.previous ?
          `撤销上一行列 ${f.previous} 的皇后。上一行将从列 ${f.previous + 1} 续试。` : "已经退过第 1 行，没有其他走法。",
        "保持当前前缀就不可能再放一枚，只能换动之前的选择；左侧试过的列不必重复。", "", ["row", "cols"], [4]);
        if (f.kind === "done") return lesson(run.solution ? "找到第一组解" : "当前棋盘无解", run.solution ?
          `从上到下的列号是 ${list(run.solution)}。` : `${run.n}×${run.n} 棋盘上放不下 ${run.n} 枚互不攻击的皇后。`,
        "独立枚举不同列的排列，用两条斜线的编号核对是否存在解和首解。", "", ["cols"], [5]);
        return lesson("从空棋盘开始", "每行只能放一枚，先在第 1 行从左向右试。", "把选择顺序固定下来，失败时就知道应回到哪一格继续试。", "", ["row"], [0]);
      },
      plans(run) {
        const index = run.frames.findIndex((f, i) => f.kind === "try" && f.conflict &&
          run.frames[i + 1]?.kind === "try" && run.frames[i + 1].row === f.row);
        if (index < 0) return new Map();
        const next = run.frames[index + 1];
        return new Map([[index, question(`下一轮试 (${next.row}, ${next.col})，是否可以放？`,
          "(1,2) 与 (2,3) 的行差和列差都是 1，在同一条斜线，不能一起放。", ["有冲突", "可以放"],
          Number(!next.conflict), next.conflict ? `第 ${next.conflict} 行的皇后与它${next.rule}，应试再右边的一列。` :
            "对前面每一行，列既不相同，绝对列差也不等于行差。可以放下本枚再看下一行。")]]);
      },
      recap: run => [`检查了 ${run.attempts} 个候选格，${run.frames.filter(f => f.kind === "backtrack").length} 次退回。`,
        run.solution ? `布局 ${list(run.solution)}，序号为行号，每项为该行列号。` : `${run.n}×${run.n} 棋盘上没有合法布局。`]
    }
  };

  if (typeof module === "object" && module.exports) module.exports = definitions;
  else {
    globalThis.ReviewStudyLabSteps = definitions;
    const teaching = globalThis.ReviewLabTeaching;
    for (const [kind, entry] of Object.entries(definitions)) {
      teaching.variables[kind] = entry.variables;
      teaching.steps[kind] = entry.steps;
      teaching.plans[kind] = entry.plans;
      teaching.effects[kind] = {};
    }
  }
}());
