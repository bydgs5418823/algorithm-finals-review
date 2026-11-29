(function () {
  "use strict";
  const algorithms = globalThis.ReviewPaperAlgorithms;
  const { cases } = globalThis.ReviewPastPapers;
  const { table, input, run: solveCase, list, allocationTable, huffmanTree, treeRows } = globalThis.ReviewPaperWork;
  const { escape } = globalThis.ReviewLabPlayer;
  const { format } = algorithms;
  const tex = String.raw;
  const ids = n => Array.from({ length: n }, (_, i) => i + 1);
  const edgeName = edge => edge.slice(0, 2).join("–") + "（" + edge[2] + "）";

  const specs = {
    prim: {
      title: "Prim 最小生成树", source: "教材 §5.4.3，例 5.5 · 历年卷 2023—2024 二·3",
      prerequisites: ["K05-06"], example: { ...cases.mstPractice, kind: "prim", start: 1 },
      story: "要用电缆让所有城市相互连通。每条可铺的边有价格，先从城市 1 开始。",
      input: "连通的无向带权图，顶点从 1 编号。第一行写顶点数和起点，后续每行写两端点号和非负权重。",
      goal: "让所有顶点连通，铺线总价最低。", output: "边的接入顺序、最终边集和总权。",
      direct: "可以试所有 n−1 条边的组合，再判断方案是否连通。",
      insight: "只让已有线路多接入一个点。找已连到未连的边，选最轻一条。",
      trick: "切分的一条最轻边是安全的。某个最优树没有它时，可循环替换一条不更轻的跨界边。",
      worked: "示范中 1 连到 2 权为 2。已有 {1,2} 时，候选 2–3（1）比 1–3（3）更轻。",
      steps: "给定起点，列 S、外点最轻接入边、每轮接入和最后的总权。",
      complexity: "教材矩阵扫描时间 Θ(n²)，额外的 w、neig 与选边空间 Θ(n)。",
      mistake: "跨界只算一条边权。不能拿路径累积距离做 Prim 的比较。",
      formula: tex`w[v]=\min_{u\in S} c_{uv}`, variables: [["S","S","已经接入的顶点"],["w","w[v]","把外点 v 接入 S 的最轻一条边"]],
      code: "S = {start}; T = ∅\n初始化每个外点的 w、neig\n重复至 S=V 或没有跨界边:\n  选 w 最小的外点 v\n  加入 (neig[v], v)，把 v 加入 S\n  用 v 的邻边更新其余外点的 w、neig\n返回 T"
    },
    kruskal: {
      title: "Kruskal 最小生成树", source: "教材 §5.4.2，例 5.4 · 历年卷 2021—2022 二·2",
      prerequisites: ["K05-06", "K03-02"], example: cases.mstPractice,
      story: "规划可双向通行的几段路，每条路有价格。可以先在不同角落施工。",
      input: "无向带权图。第一行写顶点数，后续每行给两个端点和权重。权重为非负整数。",
      goal: "连接全部顶点并使总花费最小。", output: "排序后的检查次序、选边、分量和总权。",
      direct: "可以枚举边集，每次检查是否连到所有点。",
      insight: "先查看便宜的边。若两端已经可相互到达，加边会形成环，直接跳过。",
      trick: "取一条轻跨分量边就合并两团。连通图一共接 n−1 条。",
      worked: "先选 2–3（1），再取 1–2（2），此时 1、3 已经连通，1–3（3）应跳过。",
      steps: "按权不降序，逐边写不同分量接入或同分量跳过。总权加的只有选中边。",
      complexity: "教材边堆和并查集时间 O(m log m)，额外分量和选边 Θ(n)，输入边堆 O(m)。",
      mistake: "翻到同权时可用不同合法边。画树不能把成环边留在树内。",
      formula: tex`\mathrm{find}(u)\ne\mathrm{find}(v)`, variables: [["u","u,v","当前边的两个端点"],["r",tex`\mathrm{find}`,"查询所在连通分量"]],
      code: "每个顶点先成一组，T = ∅\n沿权重不降顺序检查边 (u,v)\n  若 find(u) == find(v): 跳过\n  合并两组，T 加入这条边\n  当 |T| = n - 1 停止\n返回 T"
    },
    huffman: {
      title: "哈夫曼前缀编码", source: "2021—2022 二·3 · 当前教材 §5.5.1 只指定前缀码定义",
      prerequisites: ["K05-01"], example: cases.huffmanPractice,
      story: "把字符换成二进制串。常用字符应尽量短，拼在一起仍能分清字符边界。",
      input: "2～10 行，每行输入一个英数字符和其正整数频率。",
      goal: "保证前缀条件，并使按出现次数计的编码总位数最少。", output: "合并树、每个字符的 0/1 串、带权路径长度。",
      direct: "可以为固定字符集试许多二叉树，再逐棵计算总位数。",
      insight: "把两个最少见的符号先放到同一个父下。把这两个孩子的频率加起来当成一个新节点。",
      trick: "每一步选的是当前队列中的两个最小根，已经合并过的新节点也要参与比较。",
      worked: "频率 2、3、4、8 中先合 2+3=5，队列中现在是 4、5、8。叶子的路线左写 0，右写 1。",
      steps: "列每次被合并的两根，标左右，沿根到叶读码，最后频率与码长相乘求和。",
      complexity: "使用最小堆时 O(n log n) 时间和 O(n) 空间。此练习对小队列排序以便观察。",
      mistake: "同频分支存在并列。编码可以不同，前缀性质与最小总位数必须一致。",
      formula: tex`L=\sum_i f_i\,\ell_i`, variables: [["f","f_i","字符 i 的出现频率"],["l",tex`\ell_i`,"从根走到字符 i 所用的位数"]],
      code: "每个字符为一棵单叶树\nwhile 队列有至少两棵树:\n  取最小频率的两根 a、b\n  按左 a、右 b 新建父节点并入队\n沿根到叶，左写 0，右写 1"
    },
    allocation: {
      title: "资源分配动态规划", source: "教材 §6.3.1，例 6.3 · 历年卷 2021—2022 三·2 和 22 级三·3",
      prerequisites: ["K05-01"], example: cases.allocPractice,
      story: "要把预算分给几项工程。投同样的份额，各工程赚的金额可以不同。",
      input: "1～6 行等长收益表；每行从 0 份排到总份额，最多 13 个整数。",
      goal: "恰好分完，使总收益最大。", output: "每个工程分多少份、最大收益和回查过程。",
      direct: "枚举每项工程分多少份，会反复解同一个前缀分配题。",
      insight: "先只看第一个工程。以后每加一项，固定给它的份额，前面的只需查表。",
      trick: "一张表存最大收益，另一张表存取得它的份额，从最后一格往回找方案。",
      worked: "若给第 2 项 1 份得 4，要一共用 2 份，就把第 1 项 1 份的 3 加上，候选 7。其余份额也要比较。",
      steps: "写第一行、枚举 z、记下最大值和取法，最后逆推各项份额。",
      complexity: "n 项、M 份时 O(nM²) 时间与 O(nM) 表空间。",
      mistake: "题面若要求恰好分完，从最后一行 M 列回推，不能自行少分。",
      formula: tex`f_i(x)=\max_{0\le z\le x}(G_i(z)+f_{i-1}(x-z))`,
      variables: [["i","i","前 i 项工程"],["x","x","这些工程恰用的总份额"],["z","z","当前第 i 项分到的份额"]],
      code: "for x = 0 .. M: f[1,x] = G[1,x]; take[1,x] = x\nfor i = 2 .. n:\n  for x = 0 .. M:\n    比较 z=0..x 的 G[i,z]+f[i-1,x-z]\n    写入最大值和对应 z\n从 f[n,M] 倒查 take，逐层减份额"
    },
    multistage: {
      title: "多段图动态规划", source: "教材 §6.2.1 · 2022—2023 二·3",
      prerequisites: ["K05-04"], example: cases.stagesPractice,
      story: "要分几段到终点。路只向后续阶段开通，最后一段往常最先算清。",
      input: "第一行写顶点数 1～12。之后每行写弧的起点、终点、费用，终点编号须较大。",
      goal: "从 1 走到末点，使沿边费用之和最小。", output: "逐点剩余费用、最小后继和路线。",
      direct: "可以逐条试从源点到收点的路。上游几条路常共享同一段余程。",
      insight: "先给终点费用 0。向前推，比较所有下一站的路费加它的已知余程。",
      trick: "反方向计算表，正方向沿后继恢复路径。",
      worked: "终点 4 的剩余费用 0。2→4 要 8，3→4 要 1。若 1→2 要 2、1→3 要 3，则比 10 与 4。",
      steps: "先填收点；逆序扫描各点并存后继；最后从起点恢复。卷面 0 编号时收点 n−1。",
      complexity: "教材邻接表 Θ(n+m) 时间，费用和后继表 Θ(n) 空间。",
      mistake: "path 是从当前点到收点的下一跳。遇到无路时不能继续查空后继。",
      formula: tex`\mathrm{cost}[i]=\min_{i\to j}(c_{ij}+\mathrm{cost}[j])`,
      variables: [["i","i","当前顶点"],["j","j","下一站"],["cost",tex`\mathrm{cost}[i]`,"从 i 到收点的余下最低花费"]],
      code: "cost[1..n] = ∞; next[1..n] = 空\ncost[n] = 0\nfor i = n-1 downto 1:\n  枚举 i→j，计算权重+cost[j]\n  保存最小值与 next[i]\n从 1 沿 next 到收点"
    },
    coloring: {
      title: "图着色回溯", source: "教材 §7.3.1，例 7.2 · 2021—2022 四",
      prerequisites: ["K07-01"], example: cases.coloringPractice,
      story: "给相邻的区域涂不同颜色。只有三支彩笔，已经涂的地方会限制下一块的颜色。",
      input: "首行写顶点数与颜色数，后续写无向边两端。1～6 点、1～3 色。",
      goal: "找出所有相邻点不同色的方案。", output: "试探树、剪枝原因及颜色向量。",
      direct: "把所有顶点涂完再统一检查，能避免错过解，但很多方案一开始就已经违规。",
      insight: "每次给一个点试色。只跟已经着色的邻点比，违规的整支不用往下走。",
      trick: "下层无解或已搜完就撤销本层选择，试下一色。",
      worked: "若点 1 已用色 1，设 1–2 有边，点 2 试色 1 时当场剪掉。色 2 可继续。",
      steps: "写顶点顺序、颜色编号、约束。每层给有效分支和剪掉的理由，再展示撤销。",
      complexity: "n 点、m 色的未剪枝树有 O(mⁿ) 结点（m≥2），每次逐个比较邻点至多 O(n)，递归路径 O(n)。",
      mistake: "没有边的点允许同色。切勿把三个颜色的全排列误当成唯一答案。",
      formula: tex`(i,j)\in E\Longrightarrow x_i\ne x_j`,
      variables: [["x","x_i","顶点 i 使用的颜色"],["E","E","存在的无向边集合"]],
      code: "若所有点已着色，输出方案\n对当前点逐个试颜色:\n  若已着色的邻点有同色，剪枝\n  否则记录该色，递归下一点\n  撤销后试下一色"
    },
    hamilton: {
      title: "哈密尔顿回路回溯", source: "教材 §7.4，例 7.3 · 2022—2023 四",
      prerequisites: ["K07-01"], example: { kind: "hamilton", n: 4, edges: [[1,2],[1,4],[2,3],[2,4],[3,4]] },
      story: "你要参观每处展区恰好一次，最后回到入口。路线只能沿现有连线走。",
      input: "首行是顶点数 1～6，其余每行给无向边两端。规定固定起点 1，教学模型的回路至少 3 点。",
      goal: "寻找走遍全部顶点且从末点回起点的闭环。", output: "按前缀扩展的搜索树、候选剪枝与合法闭环。",
      direct: "可以列出其余顶点的所有顺序，逐条检查相邻和闭合。",
      insight: "每走一格，尽快排除已访问的点或没有路的点。最后才额外检查到起点的边。",
      trick: "构造失败就撤销最后一次选择，下一次从同层剩余候选继续。",
      worked: "即使 1→2→3→4 都有边，缺少 4–1 也只是通路。若图加上 4–1，末点才允许闭合。",
      steps: "固定起点。写未访问、可连接、末点可闭合三条件，再写搜索树与找到的回路。",
      complexity: "教材按未剪枝 n 叉树给 O(nⁿ) 最坏上界，邻接矩阵常数查边，路径和标记 Θ(n)。",
      mistake: "只查最后一跳是否回得来，不能省略沿途连续两点的边检查。",
      formula: tex`v\notin P,\quad (P_{\mathrm{last}},v)\in E,\quad k=n\Rightarrow(v,s)\in E`,
      variables: [["v","v","当前候选顶点"],["P","P","已访问路径前缀"]],
      code: "固定 P=[1]，标记起点已访问\nfor v in 顶点编号顺序:\n  拒绝重复点、无相邻边或末点不能闭合\n  否则放下 v、进入下一层\n  路径满且可闭合时输出\n  返回后撤销 v"
    },
    extrema: {
      title: "分治求最大与最小", source: "教材算法 4.9 · 22 级三·2",
      prerequisites: ["K04-01","K04-09"], example: { kind: "extrema", values: [6,10,32,8] },
      story: "从一堆金块选最重和最轻。比较两块一次，就知道其中谁重谁轻。",
      input: "一行 1～16 个整数，范围 −999～999。每个区间的两个端点都包含在内。",
      goal: "返回最大的重量与最小的重量，并数清比较次数。", output: "分区、回传的最大/最小二元组、比较次数。",
      direct: "可以逐个与当前最大、最小比较。许多元素要比两次。",
      insight: "小组先求各自的最大和最小。合并时只比两组的最大、两组的最小。",
      trick: "两元素是一次比较的基础情形，避免先拆成两个单元素后用两次比较合并。",
      worked: "在 [6,10,32,8] 中，两对各比一次。回传 (10,6) 和 (32,8) 后，再两次得到 (32,6)。",
      steps: "列两个基础情形、子区间、子结果与合并次数，再解或估计递推。",
      complexity: "时间 Θ(n)，递归栈 Θ(log n)。n≥2 为 2 的幂时比较 3n/2−2 次。",
      mistake: "非二次幂必须按实际切分推，n=1 的比较次数为 0。",
      formula: tex`C(n)=C(\lceil n/2\rceil)+C(\lfloor n/2\rfloor)+2\quad(n>2)`,
      variables: [["range","[l,r]","当前闭区间的首末下标"],["c","C(n)","处理 n 个元素时的关键字比较次数"]],
      code: "若区间一项: 直接返回 (x,x)\n若区间两项: 比较一次并回传\nmid = (low + high) div 2\n递归左右两段，分别得到 (max,min)\n比较两最大、两最小并回传"
    }
  };

  function serialize(sample) {
    if (sample.kind === "dijkstra") return [[sample.n, 0], ...sample.edges.map(([u,v,w]) => [u - 1,v - 1,w])]
      .map(row => row.join(" ")).join("\n");
    if (sample.kind === "bagdp") return [[sample.capacity], ...sample.weights.map((w,i) => [w, sample.prices[i]])]
      .map(row => row.join(" ")).join("\n");
    if (sample.kind === "queens") return String(sample.n);
    if (sample.edges) return [[sample.n, ...(sample.kind === "prim" ? [sample.start] :
      sample.kind === "coloring" ? [sample.colors] : [])], ...sample.edges].map(row => row.join(" ")).join("\n");
    return (sample.gains || sample.items || [sample.values]).map(row => row.join(" ")).join("\n");
  }

  function parse(kind, text) {
    const rows = text.trim().split(/\r?\n/).filter(line => line.trim()).map(line => line.trim().split(/[\s,，]+/));
    if (kind === "huffman") {
      if (rows.some(row => row.length !== 2 || !/^\d+$/.test(row[1]))) throw new Error("一行填写一个字符和一个正整数。");
      return { kind, items: rows.map(([symbol, weight]) => [symbol, Number(weight)]) };
    }
    if (rows.some(row => row.some(value => !/^-?\d+$/.test(value)))) throw new Error("请用空格或逗号隔开整数。");
    const [head, ...edges] = rows.map(row => row.map(Number));
    if (!head) throw new Error("请填写输入。");
    if (kind === "allocation") return { kind, gains: [head, ...edges] };
    if (kind === "extrema") return { kind, values: [head, ...edges].flat() };
    const paired = kind === "prim" || kind === "coloring";
    if (head.length !== (paired ? 2 : 1)) throw new Error("首行格式不对，请检查顶点数和起点或颜色数。");
    return { kind, n: head[0], edges, start: kind === "prim" ? head[1] : undefined, colors: kind === "coloring" ? head[1] : undefined };
  }

  function verify(kind, result) {
    if (kind === "allocation") {
      function brute(i, left) {
        if (i === 0) return result.gains[i][left];
        return Math.max(...Array.from({ length: left + 1 }, (_, z) => result.gains[i][z] + brute(i - 1, left - z)));
      }
      return result.value === brute(result.gains.length - 1, result.total) &&
        result.shares.reduce((a, b) => a + b, 0) === result.total &&
        result.shares.reduce((a, b, i) => a + result.gains[i][b], 0) === result.value;
    }
    if (kind === "multistage") {
      const from = Array(result.n).fill(Infinity);
      from[0] = 0;
      for (let i = 1; i < result.n; i++) {
        for (const [a, b, w] of result.edges) if (a === i) from[b - 1] = Math.min(from[b - 1], from[i - 1] + w);
      }
      return result.value === from.at(-1);
    }
    if (kind === "prim" || kind === "kruskal") {
      const alternate = algorithms.mst(result.n, result.edges, kind === "prim" ? "kruskal" : "prim", result.start);
      return result.connected === alternate.connected && (!result.connected || result.total === alternate.total);
    }
    if (kind === "huffman") {
      let cost = 0;
      const weights = result.items.map(([, w]) => w);
      while (weights.length > 1) {
        weights.sort((a, b) => a - b);
        const total = weights.shift() + weights.shift();
        cost += total;
        weights.push(total);
      }
      const words = Object.values(result.codes);
      return words.every((word, i) => words.every((other, j) => i === j || !other.startsWith(word))) &&
        result.items.reduce((sum, [s, w]) => sum + w * result.codes[s].length, 0) === cost;
    }
    if (kind === "extrema") return algorithms.same(result.result, [Math.max(...result.values), Math.min(...result.values)]);
    if (kind === "coloring") {
      let count = 0;
      for (let mask = 0; mask < result.colors ** result.n; mask++) {
        const vector = ids(result.n).map(i => 1 + Math.floor(mask / result.colors ** (i - 1)) % result.colors);
        if (result.edges.every(([u, v]) => vector[u - 1] !== vector[v - 1])) count++;
      }
      return result.solutions.length === count && result.solutions.every(row => result.edges.every(([u, v]) => row[u - 1] !== row[v - 1]));
    }
    const edgeSet = new Set(result.edges.map(([u, v]) => u + "/" + v));
    const adjacent = (a, b) => edgeSet.has(Math.min(a, b) + "/" + Math.max(a, b));
    const cycle = nodes => nodes.every((v, i) => adjacent(v, nodes[(i + 1) % nodes.length]));
    function permutations(left, placed) {
      if (!left.length) return Number(cycle([1, ...placed]));
      return left.reduce((sum, v) => sum + permutations(left.filter(w => w !== v), [...placed, v]), 0);
    }
    return (result.n < 3 ? result.solutions.length === 0 : result.solutions.length === permutations(ids(result.n).slice(1), [])) &&
      result.solutions.every(cycle);
  }

  function solve(kind, text, preset) {
    const sample = preset ?? parse(kind, text);
    const result = solveCase(sample);
    return { ...result, sample, verified: verify(kind, result) };
  }

  function done(kind, run) {
    if (kind === "prim" || kind === "kruskal") return run.connected ? `选边 ${run.tree.map(edgeName).join("、") || "无"}，总权 ${run.total}。` :
      "没有覆盖所有点的一棵生成树。请检查图是否连通。";
    if (kind === "allocation") return `方案 ${list(run.shares)}，最大总收益 ${run.value}。`;
    if (kind === "multistage") return run.path.length ? `路径 ${run.path.join("→")}，最小花费 ${run.value}。` : "源点无法到达收点。";
    if (kind === "huffman") return `编码 ${Object.entries(run.codes).map(([s, word]) => s + "=" + word).join("、")}，带权路径长 ${run.total}。`;
    if (kind === "extrema") return `最大 ${run.result[0]}，最小 ${run.result[1]}，比较 ${run.count} 次。`;
    return run.solutions.length ? `找到 ${run.solutions.length} 组；第一组 ${list(kind === "hamilton" ? [...run.solutions[0], 1] : run.solutions[0])}。` : "这些条件下没有合法解。";
  }

  function describe(kind, run, i) {
    const f = run.frames[i];
    const spec = specs[kind];
    const step = (title, text, line, why = spec.insight) => ({ title, text, why, lines: [line - 1], formula: spec.formula, active: spec.variables.map(([key]) => key) });
    if (f.kind === "done") return step("得到结论", done(kind, run), spec.code.split("\n").length, spec.steps);
    if (kind === "prim" || kind === "kruskal") {
      if (f.kind === "initial") return step("初始化", kind === "prim" ? `先把 ${run.start} 放进 S。` : "给每个顶点单独一个分量。", 1);
      if (f.kind === "consider") return step("检查候选边", `${edgeName(f.edge)} 是此步最轻候选。`,
        kind === "prim" ? 4 : 2, kind === "prim" ? "只看一端已接、一端未接的边。" : "准备比较两端的分量代表。");
      if (f.kind === "skip") return step("跳过环边", `${edgeName(f.edge)} 已经连通，累计权重不变。`, 3, "两端之间已有路径。再加这条边会闭环。");
      return step("接入这条边", `${edgeName(f.edge)} 入树，累计 ${f.total}。`,
        kind === "prim" ? 5 : 4, kind === "prim" ? "已有集合多一个点，接着比较这个点的弧能否改善外点候选。" : "两端分量合并，以后更容易判定成环。");
    }
    if (kind === "allocation") {
      if (f.kind === "base") return step("填边界行", "第一项是唯一可选工程，每格收益直接照抄。", 1);
      if (f.kind === "trace") return step("回查决策", `第 ${f.row + 1} 项，在 ${f.column} 份中分 ${f.take} 份。`, 6);
      return step("计算一格", `第 ${f.row + 1} 行、${f.column} 份，共 ${f.options.length} 个候选，最大值 ${f.best.value}。`, 4);
    }
    if (kind === "multistage") {
      if (f.kind === "base") return step("给收点赋 0", `已经到 ${run.n}，剩余权重是 0。`, 2);
      if (f.kind === "trace") return step("按后继恢复路线", `从 ${f.vertex} 走向 ${run.next[f.vertex - 1]}。`, 6);
      return step("逆序更新一格", `点 ${f.vertex} 的最小余程 ${format(run.cost[f.vertex - 1])}。`, 4,
        f.options.length ? "每个合法候选是直达费用加上下一点的已知余程。" : "当前点没有出边可走。");
    }
    if (kind === "huffman") {
      if (f.kind === "initial") return step("初始化队列", "每个字符当前是一棵单叶树，键是字符频率。", 1);
      return step("合并最小两根", `${f.left.weight}+${f.right.weight}=${f.node.weight}，新根回队，两个旧根变成孩子。`, 3);
    }
    if (kind === "extrema") {
      const range = `[${f.low},${f.high}]`;
      if (f.kind === "base") return step("计算基础段", `${range} 回传 ${list(f.result)}。`, f.low === f.high ? 1 : 2);
      if (f.kind === "split") return step("划分左右", `${range} 用中点 ${f.mid} 划成两段。`, 3);
      return step("合并结果", `比较 ${list(f.left)} 与 ${list(f.right)} 的最大和最小，得到 ${list(f.result)}。`, 5);
    }
    if (f.kind === "initial") return step("从根开始", f.prefix.length ? "固定第一个顶点为 1。" : "先从没有着色的状态开始。", 1);
    if (f.kind === "solution") return step("记录合法解", `完整前缀 ${list(f.prefix)}。`, kind === "hamilton" ? 5 : 1);
    if (f.kind === "back") return step("退回分岔口", `撤销刚才的 ${f.value}，回到 ${list(f.prefix)}。`, 5);
    return step(f.reason ? "剪枝" : "候选通过", `${list(f.prefix)} 试 ${f.value}。${f.reason || "可推进到下一层" }。`, f.reason ? 3 : 4);
  }

  function prediction(kind, run) {
    const index = run.frames.findIndex((f, i) => i > 0 && (kind === "prim" || kind === "kruskal" ? f.kind === "consider" :
      kind === "allocation" ? f.kind === "cell" && f.column >= 1 : kind === "multistage" ? f.kind === "cell" && f.options.length > 1 && Number.isFinite(run.cost[f.vertex - 1]) :
      kind === "huffman" ? f.kind === "merge" : kind === "extrema" ? f.kind === "base" && f.low < f.high : f.kind === "try"));
    if (index === -1) return new Map();
    const f = run.frames[index];
    let prompt, options, correct, reason;
    if (kind === "prim" || kind === "kruskal" || kind === "hamilton" || kind === "coloring") {
      const keep = !f.reason && run.frames[index + 1]?.kind !== "skip";
      prompt = f.edge ? `候选 ${edgeName(f.edge)} 该留下还是跳过？` : `前缀 ${list(f.prefix)} 试 ${f.value}，能通过约束吗？`;
      options = ["可以留下", "应剪去或跳过"];
      correct = keep ? 0 : 1;
      reason = f.reason || (keep ? specs[kind].insight : "两个端点已经在同一个分量。");
    } else {
      const value = kind === "allocation" ? f.best.value : kind === "multistage" ? run.cost[f.vertex - 1] :
        kind === "huffman" ? f.node.weight : f.result[0];
      prompt = kind === "huffman" ? "新父节点应记多少频率？" : kind === "extrema" ? "这个两项区间的最大值是多少？" : "当前格应写入多少？";
      options = [String(value + 1), String(value)];
      correct = 1;
      reason = describe(kind, run, index).text + " " + specs[kind].insight;
    }
    return new Map([[index, { prompt, worked: specs[kind].worked, options, correct, reason }]]);
  }

  function graphSvg(run, frame) {
    const node = ids(run.n).map((v, i) => {
      const angle = 2 * Math.PI * i / run.n - Math.PI / 2;
      return [150 + 106 * Math.cos(angle), 110 + 85 * Math.sin(angle)];
    });
    const prefix = frame.prefix ?? [];
    return `<svg class="study-graph paper-graph" viewBox="0 0 300 220" role="img" aria-label="当前图，边权在下表">
      ${run.edges.map(edge => {
        const [a,b] = edge, [x1,y1] = node[a - 1], [x2,y2] = node[b - 1];
        const selected = frame.tree?.includes(edge);
        return `<g class="${frame.edge === edge || selected ? "is-edge-active" : ""}">
          <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>${edge.length === 3 && (selected || frame.edge === edge || run.edges.length <= 8) ?
            `<text x="${(x1+x2)/2+2}" y="${(y1+y2)/2-4}">${edge[2]}</text>` : ""}</g>`;
      }).join("")}
      ${node.map(([x,y], i) => {
        const value = run.sample.kind === "coloring" ? prefix[i] : null;
        const active = run.sample.kind === "coloring" ? value !== undefined : frame.reached?.includes(i + 1) || prefix.includes(i + 1);
        return `<g class="${active ? "is-vertex-settled" : ""}"><circle cx="${x}" cy="${y}" r="14"/>
          <text x="${x}" y="${y+4}">${escape(run.sample.labels?.[i] ?? i + 1)}${value ? "/" + value : ""}</text></g>`;
      }).join("")}</svg>`;
  }

  function board(kind, run, index, selected) {
    const f = run.frames[index];
    if (kind === "allocation") return allocationTable(run, f, selected);
    if (kind === "multistage") {
      const current = selected?.[0] ?? f.vertex;
      const frame = run.frames.find(row => row.kind === "cell" && row.vertex === current);
      const high = f.kind === "base" || f.kind === "cell" ? f.vertex : 1;
      return table("逆序写入，点已知可展开", ["顶点", "到收点最低费用", "下一站"],
        ids(run.n).reverse().map(i => [i, i >= high ? format(run.cost[i - 1]) : "—", i >= high ? run.next[i - 1] ?? "—" : "—"]),
        (value, row, col) => col !== 1 || value === "—" ? escape(value) :
          `<button type="button" class="paper-cell ${run.n - row === current ? "state-active" : frame?.options.some(o => o.v === run.n - row) ? "state-dependency" : ""}"
           aria-pressed="${run.n-row === current}" data-paper-cell="${run.n-row}">${value}</button>`) +
        `<p class="paper-calculation">${current === run.n ? "收点无余程，费用为 0。" : frame.options.length ?
          frame.options.map(o => `${current}→${o.v}：${o.w}+${format(o.rest)}=${format(o.value)}`).join("；") : "没有出边，填 ∞。"}</p>`;
    }
    if (kind === "huffman") return table("当前根队列", ["根包含字符", "权重"], f.queue.map(node => [node.label, node.weight])) +
      `<ol class="paper-tree">${f.node ? huffmanTree(f.node) : f.kind === "done" ? huffmanTree(run.root) : ""}</ol>`;
    if (kind === "extrema") return `<ol class="study-array">${run.values.map((value, i) =>
      `<li class="${i >= f.low && i <= f.high ? "state-active" : ""}"><small>下标 ${i}</small><strong>${value}</strong></li>`).join("")}</ol>
      <p>当前比较计数 ${f.count}${f.result ? "，回传 " + list(f.result) : ""}。</p>`;
    if (kind === "prim" || kind === "kruskal") return graphSvg(run, f) +
      `<p>已选 ${f.tree.map(edgeName).join("、") || "无"}。${kind === "prim" ? "S = " + list(f.reached) : "各点的分量代表 " + list(f.groups)}。</p>` +
      (f.candidates.length ? `<p>当前跨界候选 ${f.candidates.map(edgeName).join("、")}。</p>` : "");
    const visited = run.frames.slice(Math.max(1, index - 7), index + 1).filter(row => row.kind === "try" || row.kind === "back");
    return graphSvg(run, f) +
      table("搜索树最近展开的分支", ["父前缀", "动作", "判断"], visited.map(
        row => [list(row.prefix), (row.kind === "back" ? "撤销 " : "尝试 ") + row.value, row.reason || (row.kind === "back" ? "回退" : "保留")])) +
      `<p>当前前缀 ${list(f.prefix)}。${f.kind === "done" ? escape(done(kind, run)) : ""}</p>` +
      (f.kind === "done" ? `<details><summary>查看完整搜索树</summary>${treeRows(run)}</details>` : "");
  }

  for (const [kind, spec] of Object.entries(specs)) {
    globalThis.ReviewLabCurriculum[kind] = {
      ...spec, name: spec.title, sample: serialize(spec.example), field: "输入数据", format: spec.input,
      observation: spec.steps, practice: "试着判断这一格或这一支，查看系统给出的依据。",
      exam: { ...spec, idea: spec.insight, writing: spec.steps }
    };
    globalThis.ReviewStudyLabSteps[kind] = {
      board: "当前数据与状态", code: spec.code.split("\n"), variables: spec.variables, steps: (run, i) => describe(kind, run, i),
      plans: run => prediction(kind, run), recap: run => [done(kind, run)]
    };
    const teaching = globalThis.ReviewLabTeaching;
    const entry = globalThis.ReviewStudyLabSteps[kind];
    teaching.variables[kind] = entry.variables;
    teaching.steps[kind] = entry.steps;
    teaching.plans[kind] = entry.plans;
    teaching.effects[kind] = {};
  }

  globalThis.ReviewPaperLab = { specs, serialize, solve, input, board, done, verify };
}());
