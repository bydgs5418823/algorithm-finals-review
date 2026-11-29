(function () {
  "use strict";

  const node = typeof module === "object" && module.exports;
  const tsp = node ? require("./tsp.js") : globalThis.ReviewTsp;
  const bag = node ? require("./knapsack.js") : globalThis.ReviewKnapsack;
  const tex = String.raw;
  const city = index => String(index + 1);
  const cost = tsp.costText;
  const amount = units => String(units / bag.SCALE);

  function numberTex(value) {
    if (value === Infinity || value === "∞") return "\\infty";
    return String(value).replace(/^(.+)e\+?(-?\d+)$/, "$1\\times 10^{$2}");
  }

  function bagUpper(upper) {
    if (!upper) return "待估值";
    if (upper.numerator % upper.denominator === 0) return amount(upper.numerator / upper.denominator);
    const rounded = (upper.numerator / upper.denominator / bag.SCALE).toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
    return "约 " + rounded;
  }

  function stateText(run, state) {
    const cities = tsp.members(state.mask, run.costs.length).map(city);
    return "d(" + city(state.i) + ", " + (cities.length ? "{" + cities.join(",") + "}" : "∅") + ")";
  }

  function stateTex(run, state) {
    return stateText(run, state).replace(/[{}]/g, "\\$&").replace("∅", "\\varnothing");
  }

  const interval = (low, high) => "[" + low + ", " + high + "]";
  const path = cities => cities.map(city).join(" → ");
  const rule = (formula, why, ...active) => ({ formula, why, active });

  const variables = {
    quicksort: [
      ["x", "x", "当前区间的首元素值，作为比较标准。"],
      ["interval", tex`[\mathrm{low},\mathrm{high}]`, "本次递归处理的闭区间，包含两端。"],
      ["i", "i", "左区边界。刚递增而尚未交换时，它指向准备接收新元素的格。"],
      ["k", "k", "划分中扫描的下标。quick_sort 中同名变量接收最终枢点下标。"],
      ["count", "C(n)", "关键字比较次数。一次长度为 n 的划分做 n−1 次。"]
    ],
    tsp: [
      ["s", "s", "固定的出发城市，也是最后必须回到的城市。"],
      ["i", "i", "当前所在城市。"],
      ["U", "U", "还没访问的城市集合。集合越小，待计算的余程越短。"],
      ["k", "k", "当前尝试的下一站，从 U 中挑选。"],
      ["c", "c_{ik}", "从 i 到 k 的一跳边费。"],
      ["d", "d(i,U)", "从 i 走完 U 再回 s 的最小余程费用。"],
      ["next", "\\mathrm{next}", "取得一格最小值时存下的下一站，用来恢复路线。"]
    ],
    knapsack: [
      ["k", "k", "密度排序后，下一件尚未决定的物品下标。树中的 1 取这件，0 跳过。"],
      ["M", "M", "允许的最大总重量。"],
      ["w", "w_{\\mathrm{cur}}", "当前分支已选物品的总重量。"],
      ["p", "p_{\\mathrm{cur}}", "当前分支已选物品的总价值。"],
      ["upper", "p_{\\mathrm{est}}", "将剩余物品临时允许切分求得的上界。"],
      ["best", "p_{\\mathrm{total}}", "目前找到的最好可行价值。"],
      ["density", "p_k/w_k", "单位重量的价值，用于排序和分数估值。"],
      ["fraction", "P,r,j", "估值中新整装的总价值、此后还能装的重量、拿一部分的物品下标。没有分割时比例项为零。"]
    ]
  };

  function quickStep(run, index) {
    const frame = run.frames[index];
    const { scan, partition: part } = frame;
    const current = frame.stack.at(-1);
    switch (frame.kind) {
      case "initial":
        return rule(tex`\mathrm{quick\_sort}(A,0,n-1)`, "先把整个数组交给同一套过程。每一层只处理自己的区间。", "interval");
      case "call":
        return rule(tex`\mathrm{low}<\mathrm{high}`, "两端严格分开才至少有两项。只有这样的区间需要选枢点和继续划分。", "interval");
      case "base":
        return rule(tex`\mathrm{low}\ge\mathrm{high}`, "没有元素，或只有一项时，区间已满足顺序。这一路递归到此为止。", "interval");
      case "pivot":
        return rule(tex`x=A[\mathrm{low}],\quad i=\mathrm{low},\quad k=\mathrm{low}+1`,
          "先把首项留在原处当尺子。左边暂时还没归入其他元素，所以 i 从首项开始，k 从它的右邻开始。", "x", "i", "k");
      case "compare": {
        const comparison = numberTex(frame.value) + (frame.accepted ? "\\le " : ">") + numberTex(scan.x);
        return rule("A[k]=" + comparison,
          frame.accepted ? "这个数符合左区条件。同值也算，所以需要先给它腾出一格，再检查是否需要换位置。" :
            "这个数属于右区。保留左区边界，接着检查尚未扫到的元素。", "x", "i", "k");
      }
      case "advance":
        return rule("i\\gets " + frame.from + "+1=" + scan.i,
          "刚扫到的数满足左区条件，边界先划出给它的位置。把新的 i 与 k 对照，就能判断两个下标是否指向同一项。", "i", "k");
      case "swap":
        return rule(tex`\operatorname{swap}(A[i],A[k])`,
          "小数填进左区刚打开的格，换出的较大数放回已扫的右区。后面仍只需向右扫描。", "i", "k");
      case "pivot-swap":
        return rule(tex`\operatorname{swap}(A[\mathrm{low}],A[i])`,
          "所有其他数已分好区。把枢点放到左区末尾，它左边的数都不大于它，右边都大于它。", "x", "i");
      case "partition":
        return rule(tex`A[\mathrm{low}..i-1]\le x,\qquad A[i+1..\mathrm{high}]>x`,
          "枢点这格已经到位。左右各自仍可能乱序，下一层处理时从区间里去掉这格。", "x", "i", "interval");
      case "left":
        return rule(interval(part.low, part.pivot - 1), "左区终点是枢点前一格。左区为空也会走到基例后返回。", "interval", "x");
      case "right":
        return rule(interval(part.pivot + 1, part.high), "左区的调用已经返回。现在用同一套划分法处理枢点右边。", "interval", "x");
      case "return":
        return rule(interval(frame.call.low, frame.call.high),
          current ? "这一层的区间已经有序，把控制权交回上一层，上一层可以继续未处理的一侧。" :
            "整个区间已经处理完，根调用返回后本次排序结束。", "interval");
      case "done":
        return rule("C(" + frame.array.length + ")=" + frame.comparisons,
          "比较总数是各次划分的比较数之和。划分是否接近平衡，决定了需要把这些工作累加多少层。", "count");
    }
  }

  const tspRecurrence = tex`d(i,U)=\min_{k\in U}\{c_{ik}+d(k,U-\{k\})\}`;

  function tspStep(run, index) {
    const frame = run.frames[index];
    const state = frame.state;
    switch (frame.kind) {
      case "initial":
        return rule(tex`d(s,V-\{s\})`, "先记住要填的是从起点出发的那一格。它依赖更小的剩余城市集合，所以先从空集算起。", "s", "U", "d");
      case "base":
        return run.costs.length === 1 ?
          rule(tex`d(s,\varnothing)=0`, "只有起点，已经在目的地。空回路无需支付边费。", "s", "d") :
          rule(stateTex(run, state) + "=c_{" + city(state.i) + city(run.start) + "}=" + numberTex(cost(state.value)),
            state.value === Infinity ? "没有下一座城市可试，也没有从当前位置直接回起点的边，所以这格不可达。" :
              "其他城市都已访问，只需走回起点的那条边。空集指剩余城市为空，回程边仍要计费。", "s", "c", "d");
      case "open":
        return rule(tspRecurrence, "有效路线的下一站一定在 U 里，把每个可能先去的城市都试一次就覆盖了所有走法。选定后剩余城市少一个，所需的格子已经在前一层算过。", "i", "U", "k", "d");
      case "candidate": {
        const { edge, dependency, total } = frame.candidate;
        return rule(tex`c_{ik}+d(k,U-\{k\})=` + numberTex(cost(edge)) + "+" + numberTex(cost(dependency.value)) + "=" + numberTex(cost(total)),
          total === Infinity ? "这一跳与余程中至少一段不可达，组合起来也无法完成回路。" :
            "先付到下一站的费用，再查表加上剩下整段路。只比较眼前这一跳，可能漏掉余程更省的选择。", "c", "k", "U", "d");
      }
      case "commit":
        return rule(stateTex(run, state) + "=" + numberTex(cost(state.value)),
          frame.next === null ? "所有候选都无法回到起点，这格记为无穷，也就没有可记的下一站。" :
            "所有可能的下一站已经比较完。记下最小总费用，再把取到这笔费用的城市写到 next。并列时演示保留先遇到的一项。", "d", "next");
      case "optimum":
        return rule(stateTex(run, state) + "=" + numberTex(cost(frame.best)),
          frame.best === Infinity ? "初始状态不可达，说明输入的边无法组成所需回路。" :
            "这格给出了整条路线的最低费用。要列出实际走法，接着读表里的下一站。", "s", "d", "next");
      case "trace":
        return rule(tex`i\gets k,\qquad U\gets U-\{k\}`,
          "沿 next 走到下一城后，当前位置和剩余城市集合都要更新。用更新后的两个值去查下一格。", "i", "k", "U", "next");
      case "return":
        return rule("i\\to s,\\qquad c_{is}=" + numberTex(cost(frame.edge)),
          "最后一个待访城市已从集合中删掉。补上回起点的边，路径才成为回路。", "U", "s", "c");
      case "done":
        return rule(stateTex(run, state) + "=" + numberTex(cost(frame.best)),
          frame.best === Infinity ? "最终表值依然不可达，演示的穷举核对也会覆盖不能闭合的访问顺序。" :
            "把选定路线上的费用逐条加起来，可核对它与初始状态的表值是否相等。", "d", "next");
    }
  }

  const capacityRule = tex`w_{\mathrm{cur}}+w[k]\le M`;
  const limitRule = tex`p_{\mathrm{est}}\le p_{\mathrm{total}}`;

  function bagStep(run, index) {
    const frame = run.frames[index];
    const current = run.nodes[frame.node];
    const parent = run.nodes[current.parent];
    switch (frame.kind) {
      case "initial":
        return rule(tex`w_{\mathrm{cur}}=p_{\mathrm{cur}}=p_{\mathrm{total}}=0`,
          "空包总能装得下，所以已有一个价值为零的可行选择。预先按单位重量值多少排序，后面可以顺序估值。", "w", "best", "density");
      case "bound":
        return rule(tex`p_{\mathrm{est}}=p_{\mathrm{cur}}+P+\frac{r}{w[j]}p[j]`,
          "根和右子树需要估值。先保留已经装入的价值，再用剩余容量按密度装满，最后一件允许切开。这只用来估算分支的价值上限。", "p", "upper", "density", "fraction");
      case "expand":
        return rule(tex`p_{\mathrm{est}}>p_{\mathrm{total}}`,
          "乐观估计比手中的最好可行解更高，还值得找一找。接下来先尝试把下一件物品整件装入。", "upper", "best", "k");
      case "take":
        return rule(amount(parent.w) + "+" + amount(current.w - parent.w) + "=" + amount(current.w) + "\\le " + amount(run.capacity),
          "包里还有足够的容量，走代表取的左边。走到子结点后，重量和价值都加上这件物品的贡献。", "k", "M", "w", "p");
      case "skip":
        return rule(tex`(w_{\mathrm{cur}},p_{\mathrm{cur}})\ \text{沿不取分支保持}`,
          frame.reason === "capacity" ? "试取不合法，仍可以跳过这一件，看看后续更轻的物品能否装入。" :
            "包含这件的支路已经处理过。改走不包含它的支路，后续物品仍可选择。", "k", "w", "p");
      case "prune-capacity":
        return rule(amount(parent.w) + "+" + amount(current.w - parent.w) + "=" + amount(current.w) + ">" + amount(run.capacity),
          "这一件装进去就超重了，后面再装只会更重。只剪去包含这件的支路，跳过它的支路仍可继续。", "k", "M", "w");
      case "prune-bound":
        return rule(limitRule, frame.equal ?
          "就算允许切物品也只追平已有解，只求一组最优解时就到这里。如果题目要列出全部并列最优解，等号分支仍要查。" :
          "允许切分还赢不了已有解。恢复整件限制只会让可选方案更少，所以整条子树可以跳过。", "upper", "best");
      case "update":
        return rule(tex`p_{\mathrm{total}}\gets p_{\mathrm{cur}}=` + amount(current.p),
          "每件的去留都已决定，并且总重量合法。这组实际装法更值钱，才用它更新已有的最好解。", "p", "best");
      case "leaf":
        return rule(tex`p_{\mathrm{cur}}\le p_{\mathrm{total}}`,
          "已经到了一条完整的装法。它没让可行价值变得更高，保留原先的选择并往回找支路。", "p", "best");
      case "backtrack":
        return rule(tex`(w_{\mathrm{cur}},p_{\mathrm{cur}})\gets (` + amount(current.w) + "," + amount(current.p) + ")",
          "回到上一个选择点，就要恢复当时的包内重量和价值。遇到尚未搜索的右支时再转过去。", "k", "w", "p");
      case "done":
        return rule(tex`p_{\mathrm{total}}=` + amount(frame.best.p),
          "所有可能改善当前解的支路已处理完成。最后记录的是实际可装的组合，可以拿穷举结果来核对。", "best");
    }
  }

  const workedExamples = {
    scan: "枢点是 6，扫到 4，由于 4 ≤ 6，i 向右腾出一格。扫到 9 时，i 留在原地。",
    swap: "若左区待填格 i=1、扫描格 k=3，把第 3 格的元素换到第 1 格。指向同一格时，元素已经在该去的位置。",
    interval: "区间 [0,5] 的枢点落到下标 2，左边是 [0,1]，右边是 [3,5]。下标 2 已归位。",
    state: "人在城市 2，还要去 3、4。若先去 4，接下来人在 4，只剩 3，要查 d(4,{3})。",
    cost: "先付 2→3 的 2，再付后续最小费用 6，这条候选合计 8。任何一段走不通，合起来也走不通。",
    trace: "若 next[2,{3,4}] 记的是 4，先走 2→4，再到 d(4,{3}) 查下一个 next。",
    capacity: "已装 3，下一件重 4，容量是 6。取它会变成 7，所以剪掉取支。不取时仍重 3。",
    bound: "已有可行价值 9。另一支即使允许切分也最多得 8，就可以剪掉。只找一组最优解时，至多追平也可以剪。"
  };
  const question = (skill, prompt, options, correct, reason) => ({
    prompt, options, correct, reason, worked: workedExamples[skill]
  });

  function quickQuestions(run) {
    const result = new Map();
    const frames = run.frames;
    const atRoot = frame => frame.stack.length === 1;
    const pivot = frames.findIndex(frame => frame.kind === "pivot" && atRoot(frame));
    if (pivot < 0) return result;
    const first = frames[pivot + 1];
    result.set(pivot, question("scan", "先看 A[" + first.scan.k + "] = " + first.value + "。和枢点 " + first.scan.x + " 比，左区边界 i 要动吗？",
      ["i 保持不变，扫描继续", "i 先向右进一格"], first.accepted ? 1 : 0,
      first.accepted ? "这项 ≤ 枢点，左区要多收一项。先增 i，随后才检查 i 与 k 是否相同。" :
        "这项 > 枢点，留在右区。i 不动，k 继续扫描。"));
    const advance = frames.findIndex(frame => frame.kind === "advance" && atRoot(frame));
    if (advance >= 0) {
      const { i, k } = frames[advance].scan;
      const swap = frames[advance + 1].kind === "swap";
      result.set(advance, question("swap", "边界已移到 i = " + i + "，此时 k = " + k + "。接下来要交换两项吗？",
        ["交换 A[i] 和 A[k]", "这一步可直接通过"], swap ? 0 : 1,
        swap ? "i 与 k 不同，左区的新位置需要用当前扫到的值填上。" : "i、k 已指向同一项。这一项已在左区，无须执行异址交换。"));
    }
    const partition = frames.findIndex(frame => frame.kind === "partition" && atRoot(frame));
    const part = frames[partition].partition;
    result.set(partition, question("interval", "枢点在下标 " + part.pivot + "。教材先递归左边，下一次传入哪个区间？",
      [interval(part.low, part.pivot), interval(part.low, part.pivot - 1), interval(part.pivot + 1, part.high)], 1,
      "枢点已就位。左区包括低端点，到枢点前一格为止。区间两端反过来时就是空区间。"));
    return result;
  }

  function tspQuestions(run) {
    const result = new Map();
    const frames = run.frames;
    const first = frames.findIndex(frame => frame.kind === "open");
    if (first < 0) return result;
    const state = frames[first].state;
    const { k, dependency } = frames[first + 1].candidate;
    const target = stateText(run, dependency);
    result.set(first, question("state", "如果先从城市 " + city(state.i) + " 去城市 " + city(k) + "，下一步该查哪一格？",
      [stateText(run, { i: k, mask: state.mask }), target, stateText(run, { i: state.i, mask: dependency.mask })], 1,
      "已到城市 " + city(k) + "，它要从剩余集合中删掉。当前城市和剩余集合一起变，所以查 " + target + "。"));
    const root = frames.findIndex(frame => frame.kind === "open" && frame.state.i === run.start);
    if (root > first) {
      const candidate = frames[root + 1].candidate;
      const edge = cost(candidate.edge);
      const suffix = cost(candidate.dependency.value);
      const total = cost(candidate.total);
      const choices = [...new Set([edge, total, suffix, "∞"])];
      const prompt = "假设下一站是 " + city(candidate.k) + "。这一跳费用 " + edge + "，后面的最小费用 " + suffix + "。这个候选的总费用是多少？";
      const reason = "一跳边费与后继余程相加，得到 " + edge + " + " + suffix + " = " + total + "。有任一段不可达时总费用为 ∞。";
      result.set(root, choices.length > 1 ? question("cost", prompt, choices, choices.indexOf(total), reason) :
        question("cost", "这个候选的一跳无法走通。继续查表可以得到什么结果？", ["候选不可达", "按零边费继续"], 0, reason));
    }
    const optimum = frames.findIndex((frame, i) => frame.kind === "optimum" && frames[i + 1]?.kind === "trace");
    if (optimum >= 0 && run.costs.length > 2) {
      const next = frames[optimum + 1].next;
      const cities = tsp.members(run.full, run.costs.length).map(city);
      result.set(optimum, question("trace", "已经算出整条路线的最小费用。对照表里初始格的 next，第一站是哪一城？",
        cities.map(label => "城市 " + label), cities.indexOf(city(next)),
        "这一格记下的下一站是 " + city(next) + "。它比较过这一跳和后面整段路的总费用。"));
    }
    return result;
  }

  function bagQuestions(run) {
    const result = new Map();
    const frames = run.frames;
    const capacity = frames.findIndex(frame => frame.kind === "prune-capacity");
    const attempt = capacity > 0 ? capacity - 1 : frames.findIndex((frame, i) =>
      frame.kind === "expand" && frames[i + 1]?.kind === "take");
    if (attempt >= 0) {
      const next = frames[attempt + 1];
      const rejected = next.kind === "prune-capacity";
      const child = run.nodes[next.node];
      const parent = run.nodes[child.parent];
      const itemWeight = amount(child.w - parent.w);
      result.set(attempt, question("capacity", "当前重 " + amount(parent.w) + "，物品 " + child.item + " 重 " + itemWeight + "，容量是 " + amount(run.capacity) + "。试取时走哪一支？",
        ["能装入，走取的左支", "装入会超重，转不取的右支"], rejected ? 1 : 0,
        amount(parent.w) + " + " + itemWeight + " = " + amount(child.w) +
          (rejected ? "，超过容量。只剪去取的支路，仍可跳过这件继续。" : "，没有超过容量。这件可以整件装入。")));
    }
    const pruned = frames.findIndex((frame, i) => frame.kind === "bound" && frames[i + 1]?.kind === "prune-bound");
    const bound = pruned >= 0 ? pruned : frames.findIndex(frame => frame.kind === "bound");
    if (bound >= 0) {
      const frame = frames[bound];
      const next = frames[bound + 1];
      const prune = next.kind === "prune-bound";
      const { numerator, denominator } = frame.upper;
      const shown = bagUpper(frame.upper);
      const best = amount(frame.best.p);
      const upper = shown === "约 " + best && numerator !== frame.best.p * denominator ?
        numerator + "/" + (denominator * bag.SCALE) + "（保留分数）" : shown;
      result.set(bound, question("bound", "这个分支的价值上界是 " + upper + "，已有可行价值 " + best + "。该怎么处理？",
        ["可以剪枝", "保留分支继续找"], prune ? 0 : 1,
        prune ? (next.equal ? "完整精度下正好相等。只需一组最优解时，追平已有解的这支可以剪掉。" :
          "完整精度下上界小于已有可行价值，整件装法更不可能超过它。") :
          "完整精度下上界更高，仍有改进的可能。还要检查整件装入的实际可行性。"));
    }
    return result;
  }

  function recap(kind, run) {
    if (kind === "quicksort") {
      const first = run.partitions[0];
      return [
        "结果为 [" + run.array.join(", ") + "]，共比较 " + run.comparisons + " 次。",
        first ? "第一次把左、右区间分成 " + first.left + " 项与 " + first.right + " 项。每次枢点落定以后，递归都跳过它。" :
          "数组至多一项，第一次调用直接命中基例。"
      ];
    }
    if (kind === "tsp") return [
      "从空集边界开始，按剩余城市数递增填了 " + run.rows.length + " 格。",
      run.best === Infinity ? "初始格为 ∞，这组数据没有可行回路。" : "初始格的最小费用为 " + cost(run.best) + "。沿 next 得到 " + path(run.route) + "。"
    ];
    return [
      "从空包出发按密度排序，先尝试整件装入。容量剪枝 " + run.counts.overweight + " 次，限界剪枝 " + run.counts.bounded + " 次。",
      "得到价值 " + amount(run.best.p) + "，重量 " + amount(run.best.w) + "。原编号为 " + (run.best.chosen.join("、") || "空集") + "。"
    ];
  }

  const effects = {
    tsp: {
      base: "这些回程费会被只剩一座城的状态直接使用。",
      open: "这一格写完后，才能供更大的剩余集合查用。",
      candidate: "这个合计参与本格的最小值比较，取到最小值的城市才会被记下。",
      commit: "其他格可以直接查这笔最小费用。回推时也会用这格存的下一站。",
      optimum: "有有限的初始值时，可以沿表中的下一站恢复每段走法。",
      trace: "下一次查表要用刚更新的城市与集合，已经访问过的城不会再挑一次。"
    },
    quicksort: {
      compare: "这个判断决定目前元素归哪一边，也决定左区是否扩一格。",
      swap: "两格交换后，已扫描的左区仍符合分区规则，k 可以继续向右。",
      partition: "枢点所在位置已确定，左右两段可以相互独立地排序。"
    },
    knapsack: {
      bound: "把上界与最好可行值比较，决定这一整支还要不要搜。",
      take: "接下来的试取会以更新后的重量和价值为起点。",
      "prune-capacity": "这一件仍可不取，后续物品仍有机会装进包里。",
      "prune-bound": "整条分支都跳过，回到还有其他选择的分岔口。",
      update: "有了更高的可行值，后面的估值可能剪掉更多分支。"
    }
  };
  const steps = { quicksort: quickStep, tsp: tspStep, knapsack: bagStep };
  const plans = { quicksort: quickQuestions, tsp: tspQuestions, knapsack: bagQuestions };
  const api = { variables, steps, plans, recap, bagUpper, effects };
  if (node) module.exports = api;
  else globalThis.ReviewLabTeaching = api;
}());
