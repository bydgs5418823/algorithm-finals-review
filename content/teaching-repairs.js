(function () {
  "use strict";

  // Verified transcriptions. The generated review-data.js remains the original source view.
  const nearest = [["∞", 3, 3, 2, 6], [3, "∞", 7, 3, 2], [3, 7, "∞", 2, 5], [2, 3, 2, "∞", 3], [6, 2, 5, 3, "∞"]];
  const backtrack = [["∞", "∞", 1, 7], [8, "∞", 5, 1], [7, 2, "∞", 6], [2, 5, 3, "∞"]];
  const dijkstra = {
    a: { b: 1, c: 4, d: 4 }, b: { c: 2, e: 9 }, c: { d: 3, e: 6, f: 3, g: 4 }, d: { g: 7 },
    e: { h: 1 }, f: { e: 2, h: 5 }, g: { f: 1, h: 3 }, h: {}
  };
  const multistage = {
    0: { 1: 4, 2: 1, 3: 3 }, 1: { 4: 9, 5: 8 }, 2: { 3: 1, 4: 6, 5: 7, 6: 8 }, 3: { 5: 4, 6: 7 },
    4: { 7: 5, 8: 6 }, 5: { 7: 8, 8: 6 }, 6: { 7: 6, 8: 5 }, 7: { 9: 7 }, 8: { 9: 3 }, 9: {}
  };
  const mst = [[0, 1, 1], [1, 2, 2], [0, 2, 3], [3, 5, 4], [2, 3, 5], [2, 5, 6], [0, 3, 7], [1, 5, 8], [1, 4, 9], [4, 5, 10]];
  const profits = [[0, 4, 26, 40, 45, 50, 51, 52, 53], [0, 5, 15, 40, 60, 70, 73, 74, 75], [0, 5, 15, 40, 80, 90, 95, 98, 100]];
  const hamilton = [[1, 2], [1, 4], [2, 3], [2, 4], [2, 5], [3, 4], [3, 5], [4, 5]];

  function table(caption, headings, rows) {
    const header = headings.map(value => `<th scope="col">${value}</th>`).join("");
    const body = rows.map(([name, ...values]) => `<tr><th scope="row">${name}</th>${values.map(value => `<td>${value}</td>`).join("")}</tr>`).join("");
    return `<div class="table-scroll" tabindex="0"><table><caption>${caption}</caption><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table></div>`;
  }

  const matrix = (caption, input) => table(caption, ["从 / 到", ...input.map((_, i) => i + 1)], input.map((row, i) => [i + 1, ...row]));
  const arcs = (caption, adjacency) => table(caption, ["出发点", "目的点（权重）"], Object.entries(adjacency).map(([name, neighbors]) =>
    [name, Object.entries(neighbors).map(([v, w]) => `${v}（${w}）`).join("、") || "无出边"]));

  function section(id, title, body) {
    return `<section class="teaching-context" data-teaching-context="${id}"><h3>${title}</h3>${body}</section>`;
  }

  const nearestData = `<p>从城市 1 出发，每座城市各去一次，再回 1。表中行是出发城、列是到达城。</p>${matrix("例 5.2 的五城费用（教材 P147 图 5.1）", nearest)}`;
  const hamiltonData = `<p>顶点是 1～5。从 1 出发，无向边为 ${hamilton.map(edge => edge.join("–")).join("、")}。每条边两个方向都能走，未列的边不可走。</p>`;
  const mstData = table("六点无向图（教材 P158 图 5.8、P162 图 5.9）", ["边", "权重"], mst.map(([a, b, w]) => [`${a}–${b}`, w]));

  const formal = {
    "K02-09": () => section("K02-09", "把移位和扣除初项做一遍", `<p>给定 \(f(1)=2\)，\(f(n)=2f(n-1)+1\)（\(n\ge2\)）。用生成函数求第 \(n\) 项。\(z\) 用来标记项号，\(G(z)\) 的 \(z^n\) 系数就是 \(f(n)\)。</p>
      <ol><li>定义 \(G(z)=\sum_{n\ge1} f(n)z^n\)。递推从第 2 项开始，所以左边求和为 \(G(z)-2z\)。</li>
      <li>右边的旧项多带一个 \(z\)，得到 \(2zG(z)\)；常数项贡献 \(z^2/(1-z)\)。</li>
      <li>合并：\((1-2z)G(z)=2z+z^2/(1-z)\)，整理得 \(G(z)=3z/(1-2z)-z/(1-z)\)。</li>
      <li>展开等比级数得 \(f(n)=3\cdot2^{n-1}-1\)。检查第 1、2 项是 2、5，符合初值和递推。</li></ol><p class="muted">数据取自指定题 E02-05-1。</p>`),
    "K05-01": () => section("K05-01", "每一步最便宜，整条路也最便宜吗？", nearestData +
      "<p>在起点 1，下一段费用最小的是 1→4（2）。之后每步也取未访问城市里最近的，得到 1→4→3→5→2→1，花 2+2+5+2+3=14。反过来，一开始付 3 去 2，沿 1→2→5→4→3→1，总费 3+2+3+2+3=13。局部便宜的选择在这里无法保证全程最优。</p>"),
    "K05-02": () => section("K05-02", "例 5.2 的输入和逐轮取边", nearestData + `<ol>${nearestSteps.map(step => `<li>${step}</li>`).join("")}</ol>`),
    "K05-05": () => section("K05-05", "例 5.3 的全部道路", "<p>从 a 到图中各点找最短路。出发点的距离记 0，其它点先记 ∞，只沿下列方向走。</p>" +
      arcs("图 5.3、5.4（教材 P152）", dijkstra) +
      "<p>先试 a 的直达边，b=1 是最小暂定值。处理 b→c 时，比较新值 1+2=3 与旧值 4，写入 3，并把 c 的前驱记为 b。下方原讲义按同样规则列出每轮的更新。最后到 h 的路径要把前驱逆序，沿 a→b→c→f→e→h 核算 1+2+3+2+1=9。</p>"),
    "K05-07": () => section("K05-07", "用完整六点图重做 Kruskal", mstData +
      "<p>把端点已经连通的边跳过。选权 1、2 后，0、1、2 已连通，权 3 的 0–2 跳过。选权 4 和 5 后，0、1、2、3、5 连通，依次跳过权 6 的 2–5、权 7 的 0–3 和权 8 的 1–5。用权 9 的 1–4 把 4 接入，五条边的权重和是 1+2+4+5+9=21。边已够五条，可以停止。</p>"),
    "K05-08": () => section("K05-08", "例 5.5 的输入和各轮候选", mstData +
      "<p>从 0 生长一棵树。每轮看在树内与树外之间的一条边。初始最轻的是 0–1（1）。接入 1 后，外点 2、3、4、5 的最小接边权分别是 2、7、9、8。接入 2 后，剩下 3、4、5 的权变成 5、9、6。再接 3，得到 4、5 的权为 9、4。选 5，4 的最轻接边仍为 1–4（9），因为 5–4 要 10。依次加的 5 条边费用是 1+2+5+4+9=21。</p>"),
    "K06-02": () => section("K06-02", "例 6.2 的有向边和逆序计算", arcs("图 6.3（教材 P179），从 0 到 9", multistage) +
      "<p>cost[i] 是从 i 到 9 的最少费用。先填 cost[9]=0，靠近终点的 8、7 分别得 3、7。表中每个加式是这一跳加已经算好的后半段。</p>" +
      table("逐点计算后半程费用", ["当前点 i", "候选（边费 + 余程）", "最小值", "下一站"], [
        [6, "6+7、5+3", 8, 8], [5, "8+7、6+3", 9, 8], [4, "5+7、6+3", 9, 8], [3, "4+9、7+8", 13, 5],
        [2, "1+13、6+9、7+9、8+8", 14, 3], [1, "9+9、8+9", 17, 5], [0, "4+17、1+14、3+13", 15, 2]
      ]) + "<p>从 0 按下一站走 0→2→3→5→8→9，沿途 1+1+4+6+3=15。图 6.3 的 2→3 可辨认，指定题 E06-03 另用图 6.12，它的权重 1 仍待核。</p>"),
    "K06-04": () => section("K06-04", "例 6.3 的利润表与最后一格", `<p>把 8 份资源分给 3 个工程，最大化利润总和。Gᵢ(x) 表示只给第 i 个工程 x 份时的利润，fᵢ(x) 表示给前 i 个工程共 x 份时的最高总利润。</p>` +
      table("各工程利润 Gᵢ(x)（教材 P183）", ["工程 / 份额", ...profits[0].map((_, i) => i)], profits.map((row, i) => [`工程 ${i + 1}`, ...row])) +
      "<p>前 2 个工程共用 2 份。第 2 个工程取 0、1、2 份时，利润分别为 0+26、5+4、15+0，所以填 26，记第 2 个工程取 0。最后给第 3 个工程试 0 到 8 份，来自 f₂(8−z) 与 G₃(z) 的总利润依次是 110、105、101、110、140、130、121、103、100。选 z=4 留 4 份给前两个工程；前两项的 4 份全给工程 2，得到 (0,4,4) 与 140。</p>"),
    "K06-06": () => section("K06-06", "先摆清例 6.6 的物品和容量", "<p>容量 10，编号 1～5 的重量分别是 2、2、6、5、4，价值分别是 6、3、5、4、6；每件最多取一次。optp[i][j] 是只用前 i 件、容量最多 j 的最大价值。比如只用前 2 件、容量 4，取第 2 件还剩 2，前 1 件在容量 2 时价值是 6，因此取它得到 6+3=9，高于跳过时的 6。下方倒查表从容量 10、前 5 件的最优值开始。（教材 P198 图 6.7）</p>"),
    "K07-07": () => section("K07-07", "例 7.3 的可走道路", hamiltonData +
      "<p>按小编号优先试。先走 1→2→3→4→5 时，虽然每个点都到了，5 到 1 没有边。退到 3，改选 5，再接 4，最后 4→1 就能闭合。（教材 P223 图 7.12）</p>"),
    "K07-08": () => section("K07-08", "在同一张图上区分完整树与试探次数", hamiltonData +
      "<p>完整树模型每层允许任取五个编号，共 1+5+25+125+625+3125=3906 个结点。真正的搜索先选 2、3、4、5，依次扫过 2、3、4、5 个编号。5 无法返回 1；退到 3 的后继位置，续试 5 扫 1 个编号，最后试到 4 再扫 4 个。合计 19 次，另计根与固定起点两个结点，共 21。考试问最好情况时，课堂计数口径仍待核。（教材 P223 图 7.12）</p>")
  };

  const nearestSteps = [
    "从 1 看 2、3、4、5，费用分别是 3、3、2、6，选 4。",
    "从 4 看未访的 2、3、5，费用 3、2、3，选 3。从 3 看 2、5，费用 7、5，选 5。",
    "从 5 只能去 2（2），最后从 2 回 1（3），共 2+2+5+2+3=14。",
    "对照 1→2→5→4→3→1，费用是 3+2+3+2+3=13。选最便宜的下一跳，整程仍可能更贵。"
  ];

  const plain = {
    "K05-02": () => section("K05-02", "五城送货费用", nearestData),
    "K06-01": data => section("K06-01", "四城题的全部条件", "<p>从城市 1 出发，每个其他城市访问一次，最后回 1。行是出发城市，列是到达城市，1→2 花 3，反向花 5。∞ 表示没有直达边。</p>" +
      matrix("教材 P176 四城费用（从 / 到）", data.tsp.matrix)),
    "K07-02": () => section("K07-02", "例 7.1 的完整数据", "<p>固定起点 1，要访问 2、3、4 再回 1，使总费用最少。行表示出发城，列表示到达城，∞ 表示无直达路。</p>" +
      matrix("教材例 7.1 图 7.3 的有向费用", backtrack))
  };

  const heapTest = id => section(id, "如何逐个检查父子关系", "<p>把数组从 1 开始编号。位置 i 的左孩子在 2i，右孩子在 2i+1；超过数组长度就没有这个孩子。最大堆要求每个父值不小于它的所有孩子，最小堆反过来。逐条检查存在的父子边，一条违反就能排除那一种堆。</p>");
  const solution = {
    "E03-07-2": () => section("E03-07-2", "先写父子位置，再修堆", "<p>输入直接放入 H[1..8]。编号 i 的子结点在 2i 和 2i+1，超过 8 的位置不存在。先从最后一个有孩子的结点 i=4 到根 i=1 处理。若父值比它较大的那个孩子还小，就交换并到相应子树继续。比如 i=2 的孩子在 4 和 5，值为 6、9，选 9 与 7 交换。</p>"),
    "E06-09": () => section("E06-09", "这道题如何建表", "<p>令 optp[i][j] 表示前 i 件、容量至多 j 时的最大价值，第 0 行、第 0 列填 0。容量不足时照抄上行同列；否则比较上行同列与上行容量 j−wᵢ 的格加本件价值。例 optp[2][8] 可以不选第 2 件得到 4，也可以选它花 5、留下容量 3 给第 1 件，得 4+6=10，所以填 10。</p>")
  };
  for (let part = 1; part <= 5; part++) {
    const id = `E03-04-${part}`;
    solution[id] = () => heapTest(id);
  }

  const star = {
    "K02-10": () => section("K02-10", "填空里的三个柱子", "<p>a 是起始柱，b 是目标柱，c 是辅助柱。n 个不同大小的盘都从 a 出发，每次只移动一柱最上面的一片，较大盘不得压在较小盘上。只数盘移动的次数。代码中的三个柱子参数分别代表当次调用的起始、目标、辅助位置。</p>")
  };
  const starSolution = Object.fromEntries(["K05-05", "K05-07", "K05-08"].map(id => [id, formal[id]]));

  // Trusted lesson text. Use the same formula markup as the Markdown builder.
  function render(group, id, data, math) {
    return (group[id]?.(data) || "").replace(/\\\(([^\n]+?)\\\)/g, (_, tex) => math.inline(tex));
  }

  function reference(item, math) {
    if (item.id !== "quick") return item.html;
    const tex = String.raw;
    const formula = math.inline(tex`C(m,n)=1+C(m,n-1)+C(m-1,A(m,n-1))`);
    return item.html.replace(" 的嵌套调用递推，见讲义", ` 统计进入函数次数。m、n 都正时，${formula}。边界 C(0,n)=1，C(m,0)=1+C(m−1,1)（m&gt;0）。`);
  }

  const api = { formal, plain, solution, star, starSolution, render, reference,
    examples: { nearest, backtrack, dijkstra, multistage, mst, profits, hamilton } };
  if (typeof module === "object" && module.exports) module.exports = api;
  else globalThis.ReviewTeachingRepairs = api;
}());
