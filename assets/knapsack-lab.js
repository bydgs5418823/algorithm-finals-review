(function () {
  "use strict";

  const engine = globalThis.ReviewKnapsack;
  const playback = globalThis.ReviewLabPlayer;
  const teaching = globalThis.ReviewLabGuide;
  const courseUi = globalThis.ReviewLabCourse;
  const math = globalThis.ReviewMath;
  const { escape } = playback;
  const presets = {
    starter: { name: "三件入门", capacity: 5, items: [[2, 6], [3, 7], [4, 8]] },
    book: { name: "教材例 7.4", capacity: 50, items: [[5, 12], [15, 30], [25, 44], [27, 46], [30, 50]] },
    equal: { name: "上界相等", capacity: 2, items: [[2, 6], [2, 6]] }
  };
  const labels = {
    initial: "准备", bound: "计算上界", expand: "继续搜索", take: "取物品", skip: "不取物品",
    "prune-capacity": "容量剪枝", "prune-bound": "限界剪枝", update: "更新最优", leaf: "到达叶子",
    backtrack: "回溯", done: "搜索完成"
  };
  const code = [
    "按价值重量比 p[i]/w[i] 非增排序",
    "初始化：w_cur = p_cur = p_total = 0",
    "进入根或右子树：p_est = p_cur，w_est = w_cur",
    "for i = k to n - 1:",
    "    w_est += w[i]",
    "    若 w_est < M，p_est += p[i]",
    "    否则 p_est += ((M - w_est + w[i]) / w[i]) × p[i]，结束估值",
    "若 p_est ≤ p_total，剪枝并回溯",
    "若 p_est > p_total，沿左支继续搜索",
    "若 w_cur + w[k] ≤ M，取物品并更新重量与价值",
    "否则，容量剪枝，转入对应的不取分支",
    "叶子：若 p_cur > p_total，更新 p_total 并保存选择",
    "沿已完成的分支回溯，撤销最近一项「取」，转入其右支",
    "根已处理完时，返回 p_total 与选择"
  ];
  const codeSteps = {
    initial: [0, 1], bound: [2, 3, 4, 5, 6], expand: [8], take: [9], skip: [10, 12],
    "prune-capacity": [10], "prune-bound": [7], update: [11], leaf: [11], backtrack: [12], done: [13]
  };

  const number = scaled => String(scaled / engine.SCALE);
  const nodeName = node => node.prefix || "根";

  function upperText(bound) {
    if (!bound) return "待估值";
    if (bound.numerator % bound.denominator === 0) return number(bound.numerator / bound.denominator);
    return "≈ " + (bound.numerator / bound.denominator / engine.SCALE).toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
  }

  function describe(frame, node, run) {
    const parent = run.nodes[node.parent];
    const item = run.items[node.depth - 1];
    switch (frame.kind) {
      case "initial":
        return ["从空背包出发", "先按价值重量比从高到低排列物品，把空集作为初始可行解。局部决策从根开始。"];
      case "bound":
        return ["估计前缀 " + nodeName(node) + " 的上界", "把剩余容量按密度递减的物品填满，最后一件可按比例计价。"];
      case "expand":
        return ["上界允许继续", "p_est (" + upperText(frame.upper) + ") 大于 p_total (" + number(frame.best.p) + ")，优先试取下一件。"];
      case "take":
        return ["取物品 " + node.item, number(parent.w) + " + " + number(item.w) + " = " + number(node.w) +
          " ≤ " + number(run.capacity) + "。加入该物品并沿左支下探。"];
      case "skip":
        return ["不取物品 " + node.item, (frame.reason === "capacity" ? "对应试取分支超重。" : "对应的取分支已搜索完。") +
          "沿右支继续，恢复父结点的重量与价值。"];
      case "prune-capacity":
        return ["容量剪枝 · 取物品 " + node.item, "试取重量 " + number(parent.w) + " + " + number(item.w) + " = " +
          number(node.w) + " > " + number(run.capacity) + "。试取失败，接下来走不取分支。"];
      case "prune-bound":
        return ["限界剪枝 · " + nodeName(node), "p_est (" + upperText(frame.upper) + ") " +
          (frame.equal ? "等于" : "小于") + " p_total (" + number(frame.best.p) + ")。已有解达到或超过该分支上界，回溯。"];
      case "update":
        return ["更新 p_total = " + number(frame.best.p), "叶子 " + nodeName(node) + " 的价值超过原来的 " +
          number(frame.previous) + "，保存该选择，接下来回溯。"];
      case "leaf":
        return ["叶子 " + nodeName(node), "p_cur = " + number(node.p) + " ≤ p_total = " + number(frame.best.p) + "。保留已有可行解并回溯。"];
      case "backtrack": {
        const from = run.nodes[frame.from];
        const action = from.bit === 1 ? "撤销物品 " + from.item + " 的装入，下一步转向对应的不取分支。" : "当前不取支已处理，继续沿路径向上。";
        return ["从 " + nodeName(from) + " 返回 " + nodeName(node), action];
      }
      default:
        return ["最大价值 " + number(frame.best.p), "原编号：" + (frame.best.chosen.join("、") || "空集") +
          "。总重量 " + number(frame.best.w) + "，密度顺序下的解向量为 " + (frame.best.prefix || "∅") + "。"];
    }
  }

  function layoutTree(nodes, viewportWidth) {
    const points = nodes.map(node => ({ node, x: 0, y: 31 + node.depth * 52, children: [] }));
    points.slice(1).forEach(point => points[point.node.parent].children.push(point));
    let nextLeaf = 0;
    let maxY = 0;
    let maxDepth = 0;

    function place(point) {
      // Visit the left (take) child first, then its skip sibling.
      point.children.forEach(place);
      if (point.children.length === 0) point.x = nextLeaf++;
      else point.x = (point.children[0].x + point.children.at(-1).x) / 2;
      maxY = Math.max(maxY, point.y);
      maxDepth = Math.max(maxDepth, point.node.depth);
    }

    place(points[0]);
    const half = Math.max(18, 4 * maxDepth + 5);
    const margin = half + 14;
    const gap = Math.max(2 * half + 6, Math.min(108, (viewportWidth - margin * 2) / Math.max(1, nextLeaf - 1)));
    const compactWidth = (nextLeaf - 1) * gap + margin * 2;
    const offset = margin + Math.max(0, (viewportWidth - compactWidth) / 2);
    points.forEach(point => { point.x = point.x * gap + offset; });
    return { points, half, width: Math.max(compactWidth, viewportWidth), height: maxY + 34 };
  }

  function treeView(root, select) {
    const viewport = root.querySelector("#bag-tree-window");
    const plane = root.querySelector("#bag-tree-plane");
    const canvas = root.querySelector("#bag-tree");
    const context = canvas.getContext("2d");
    let lab;
    let frame;
    let index;
    let layout;

    function nodeColor(node, active) {
      if (active) return { fill: "#5441c7", stroke: "#442db1", text: "#fff" };
      if (node.kind === "rejected") return { fill: "#fff2e0", stroke: "#bd792c", text: "#7e4909" };
      const result = node.outcome?.at <= index ? node.outcome.kind : null;
      if (result === "prune-bound") return { fill: "#fae9ef", stroke: "#c35b83", text: "#88274d" };
      if (result === "update") return { fill: "#e1f5ee", stroke: "#339d83", text: "#076655" };
      return { fill: "#fff", stroke: "#a8b4ca", text: "#2b395b" };
    }

    function draw() {
      if (!layout || !context) return;
      const width = viewport.clientWidth;
      const height = viewport.clientHeight;
      const ratio = Math.min(devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio);
      if (canvas.height !== Math.round(height * ratio)) canvas.height = Math.round(height * ratio);
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      context.translate(-viewport.scrollLeft, -viewport.scrollTop);
      context.textBaseline = "middle";
      context.textAlign = "center";
      context.font = '600 12px "Microsoft YaHei", sans-serif';
      const focusedPath = new Set(frame.path);
      layout.points.slice(1).forEach(point => {
        const parent = layout.points[point.node.parent];
        const rejected = point.node.kind === "rejected";
        const returning = frame.from === point.node.serial;
        const current = focusedPath.has(point.node.serial);
        const from = { x: parent.x, y: parent.y + 15 };
        const to = { x: point.x, y: point.y - 15 };
        const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
        context.strokeStyle = rejected ? "#bd792c" : returning ? "#198775" : current ? "#7661d9" : "#b7c1d8";
        context.lineWidth = current || returning ? 2 : 1.25;
        context.setLineDash(rejected || returning ? [4, 3] : []);
        context.beginPath();
        context.moveTo(from.x, from.y);
        context.lineTo(to.x, to.y);
        context.stroke();
        context.setLineDash([]);
        const label = point.node.bit === 1 ? "取" : "不取";
        const size = context.measureText(label).width + 8;
        context.fillStyle = "#f8faff";
        context.fillRect(mid.x - size / 2, mid.y - 8, size, 16);
        context.fillStyle = rejected ? "#825118" : "#55617b";
        context.fillText(label, mid.x, mid.y);
      });

      context.font = '700 13px "Cascadia Code", "Microsoft YaHei", monospace';
      layout.points.forEach(point => {
        const color = nodeColor(point.node, point.node.serial === frame.node);
        context.beginPath();
        context.roundRect(point.x - layout.half, point.y - 15, layout.half * 2, 30, 7);
        context.fillStyle = color.fill;
        context.fill();
        context.strokeStyle = color.stroke;
        context.lineWidth = point.node.serial === frame.node ? 2 : 1.5;
        context.setLineDash(point.node.kind === "rejected" ? [4, 3] : []);
        context.stroke();
        context.setLineDash([]);
        context.fillStyle = color.text;
        context.fillText(nodeName(point.node), point.x, point.y + 1);
      });
    }

    function align(focus) {
      layout = layoutTree(lab.nodes.slice(0, frame.visible), viewport.clientWidth);
      plane.style.width = Math.ceil(layout.width) + "px";
      plane.style.height = Math.max(layout.height, viewport.clientHeight) + "px";
      if (focus) {
        const current = layout.points[frame.node];
        const padding = layout.half + 6;
        if (current.x - padding < viewport.scrollLeft || current.x + padding > viewport.scrollLeft + viewport.clientWidth) {
          viewport.scrollLeft = current.x - viewport.clientWidth / 2;
        }
        if (current.y - 24 < viewport.scrollTop || current.y + 24 > viewport.scrollTop + viewport.clientHeight) {
          viewport.scrollTop = current.y - viewport.clientHeight / 2;
        }
      }
      draw();
    }

    function click(event) {
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left + viewport.scrollLeft;
      const y = event.clientY - rect.top + viewport.scrollTop;
      const point = layout?.points.find(point => Math.abs(point.x - x) <= layout.half && Math.abs(point.y - y) <= 15);
      if (point) {
        const outcome = point.node.outcome;
        select(outcome && outcome.at <= index ? outcome.at : point.node.createdAt);
      }
    }

    viewport.addEventListener("scroll", draw);
    canvas.addEventListener("click", click);
    const resize = new ResizeObserver(() => {
      if (lab && viewport.clientWidth) align(false);
    });
    resize.observe(viewport);
    return {
      clear() {
        lab = frame = layout = null;
        viewport.scrollTop = viewport.scrollLeft = 0;
        plane.removeAttribute("style");
        if (context) {
          context.resetTransform();
          context.clearRect(0, 0, canvas.width, canvas.height);
        }
      },
      update(run, at, nextFrame) {
        if (run !== lab || at === 0) {
          viewport.scrollTop = 0;
          viewport.scrollLeft = 0;
        }
        lab = run;
        frame = nextFrame;
        index = at;
        align(true);
      },
      dispose() {
        viewport.removeEventListener("scroll", draw);
        canvas.removeEventListener("click", click);
        resize.disconnect();
      }
    };
  }

  function mount(root) {
    let draft = [];
    let run;
    let example = "";
    const workbench = `${playback.controls("编辑物品")}
      <div class="lab-grid lab-primary knapsack-grid">
        <section class="panel lab-panel">
          <div class="lab-panel-heading"><h2>搜索树</h2><span class="badge badge-accent" id="bag-sample"></span></div>
          <div class="search-tree-window" id="bag-tree-window" tabindex="0" aria-label="搜索树滚动区域">
            <div class="search-tree-plane" id="bag-tree-plane">
              <canvas id="bag-tree" role="img" aria-label="当前搜索树"></canvas>
            </div>
          </div>
          <div class="graph-legend">
            <span><i class="legend-purple"></i>当前</span><span><i class="tree-key-capacity"></i>容量剪枝</span>
            <span><i class="tree-key-bound"></i>限界剪枝</span><span><i class="legend-green"></i>更新最优</span>
          </div>
          <p id="bag-tree-caption" class="graph-caption"></p>
          <p class="muted simulation-caption">前缀按密度顺序用 1 表示取、0 表示不取。点击结点可回看该步。容量试取单独计数。</p>
        </section>
        <section class="panel lab-panel step-panel">
          <div class="lab-panel-heading"><h2>当前步骤</h2><span id="bag-phase" class="badge badge-accent"></span></div>
          <div id="lab-step" aria-live="polite"></div>
          <dl class="simulation-stats bag-stats">
            <div><dt id="bag-weight-label">当前重量</dt><dd id="bag-weight"></dd></div>
            <div><dt id="bag-value-label">当前价值</dt><dd id="bag-value"></dd></div>
            <div><dt>子树上界</dt><dd id="bag-upper"></dd></div>
            <div><dt>最好可行值</dt><dd id="bag-best"></dd></div>
          </dl>
          <p id="bag-feasible" class="graph-caption"></p>
          <details id="bag-estimate" class="bag-estimate" hidden><summary>查看上界的分数计算</summary><div></div></details>
          ${teaching.markup()}
          <div id="bag-verification" hidden></div>
        </section>
      </div>
      <div class="lab-grid lab-secondary knapsack-grid">
        <section class="panel lab-panel">
          <div class="lab-panel-heading"><h2>物品搜索顺序</h2><span class="badge">按 p/w 非增</span></div>
          <div class="table-scroll" tabindex="0"><table class="lab-table"><thead><tr><th scope="col">原编号</th>
            <th scope="col">重量</th><th scope="col">价值</th><th scope="col">p/w</th></tr></thead><tbody id="bag-order"></tbody></table></div>
        </section>
        <details class="panel lab-panel lab-code-panel">
          <summary>教材搜索步骤（算法 7.4）</summary>
          <pre class="lab-code" id="bag-code" tabindex="0"></pre>
        </details>
      </div>
      <details class="panel lab-panel lab-extra">
        <summary>上界公式与搜索策略</summary>
        <p>教材式（7.5.4）和（7.5.5）把剩余物品临时看成可分割。按 ${math.inline("\\frac{p}{w}", "p/w")} 非增整装，遇到装不下的一件再取剩余容量对应的比例。密度相同时按输入次序。整件价值之和记为 P，余量为 r，下一件记为 j。</p>
        <div class="formula-strip">${math.display("p_{\\mathrm{est}}=p_{\\mathrm{cur}}+P+\\frac{r}{w[j]}\\times p[j]", "p_est = p_cur + P + (r / w[j]) × p[j]")}</div>
        <p>剩余物品能全部装下时，分数项取 0。子树上界满足 ${math.inline("p_{\\mathrm{est}}\\le p_{\\mathrm{total}}", "p_est ≤ p_total")} 时结束该支，本实验记录一个最优解。容量剪枝在尝试取物品时检查 ${math.inline("w_{\\mathrm{cur}}+w[k]>M", "w_cur + w[k] > M")}。</p>
        <p>本实验用深度优先回溯，在当前路径上优先尝试取，回到最近尚能尝试不取的祖先。动态规划按物品和容量填表。队列式或优先队列式分支限界从活结点表选择下一个扩展结点。</p>
        <p>教材 P231 给出的最坏时间为 ${math.inline("O(n\\cdot 2^n)", "O(n·2^n)")}，工作空间为 ${math.inline("\\Theta(n)", "Θ(n)")}。可能有指数个右子结点，每次估值最多扫 n 件。动画额外保存搜索记录，穷举另用于校验。</p>
        <p class="muted simulation-caption">末件取或不取后按教材 P230 的 ${math.inline("i\\ge n-1", "i ≥ n−1")} 到达叶子，课件第 90 张写作 ${math.inline("i\\ge n", "i ≥ n")}。页面按教材图 7.13 展示，结合 P229 的文字说明，每个叶子处理完即回溯。</p>
      </details>`;
    const advanced = `<section class="lab-panel simulation-editor" id="lab-editor" tabindex="-1">
        <div class="lab-panel-heading"><h2>编辑物品与容量</h2></div>
        <div class="lab-presets" aria-label="背包示例">
          <button type="button" class="button" data-bag-example="starter" aria-pressed="false">三件入门</button>
          <button type="button" class="button" data-bag-example="book" aria-pressed="false">教材例 7.4</button>
          <button type="button" class="button" data-bag-example="equal" aria-pressed="false">上界相等</button>
        </div>
        <form id="bag-form">
          <div class="matrix-controls">
            <label class="compact-field" for="bag-count">物品数
              <select id="bag-count">${Array.from({ length: engine.LIMIT + 1 }, (_, n) => `<option value="${n}">${n}</option>`).join("")}</select>
            </label>
            <label class="compact-field" for="bag-capacity">容量 M
              <input id="bag-capacity" class="bag-capacity" type="text" inputmode="decimal" autocomplete="off">
            </label>
            <button type="submit" class="button button-primary">应用并计算</button>
          </div>
          <p class="muted simulation-help">重量为正，容量和价值可为 0。每项至多 10,000，最多三位小数。</p>
          <p id="bag-input-status" class="matrix-status" role="status" hidden></p>
          <div class="table-scroll" tabindex="0"><table class="matrix-table bag-input-table">
            <thead><tr><th scope="col">原编号</th><th scope="col">重量 w</th><th scope="col">价值 p</th></tr></thead>
            <tbody id="bag-input-items"></tbody></table></div>
        </form>
      </section>`;
    root.innerHTML = courseUi.markup("knapsack", workbench, advanced);
    const find = id => root.querySelector("#" + id);
    const step = find("lab-step");
    const countInput = find("bag-count");
    const capacityInput = find("bag-capacity");
    const inputItems = find("bag-input-items");
    const tree = treeView(root, index => player.seek(index));

    function orderedItems(frame, node) {
      const active = frame.kind === "done" ? null :
        ["take", "skip", "prune-capacity"].includes(frame.kind) ? node.item : (run.items[node.depth]?.id ?? null);
      find("bag-order").innerHTML = run.items.map(item => `<tr class="${item.id === active ? "state-active" : ""}">
        <th scope="row">${item.id}</th><td>${number(item.w)}</td><td>${number(item.p)}</td>
        <td>${Number((item.p / item.w).toPrecision(6))}</td></tr>`).join("") ||
        '<tr><td colspan="4">当前物品表为空。</td></tr>';
    }

    function renderEstimate(frame, node) {
      const box = find("bag-estimate");
      const content = box.querySelector("div");
      box.hidden = !(frame.upperFrom === "computed" && ["bound", "expand", "prune-bound"].includes(frame.kind));
      if (box.hidden) {
        content.textContent = "";
        return;
      }
      const terms = frame.upper.terms.map(term => term.take === term.w ? number(term.p) :
        "(" + number(term.take) + " / " + number(term.w) + ") × " + number(term.p));
      const texTerms = frame.upper.terms.map(term => term.take === term.w ? number(term.p) :
        "\\frac{" + number(term.take) + "}{" + number(term.w) + "}\\times " + number(term.p));
      const estimate = math.display("p_{\\mathrm{est}}=" + [number(node.p), ...texTerms].join("+"),
        "p_est = " + [number(node.p), ...terms].join(" + "));
      content.innerHTML = estimate;
      math.render(content);
    }

    function render(index) {
      const frame = run.frames[index];
      const node = run.nodes[frame.node];
      const overweight = node.kind === "rejected";
      const done = frame.kind === "done";
      const [title, description] = describe(frame, node, run);
      step.dataset.frameKind = frame.kind;
      step.innerHTML = `<div class="step-state">${escape(title)}</div><p>${escape(description)}</p>`;
      find("bag-phase").textContent = labels[frame.kind];
      find("bag-weight-label").textContent = done ? "解的总重量" : overweight ? "试取重量" : "当前重量";
      find("bag-value-label").textContent = done ? "解的总价值" : overweight ? "试取价值" : "当前价值";
      find("bag-weight").textContent = number(done ? frame.best.w : node.w) + " / " + number(run.capacity);
      find("bag-value").textContent = number(done ? frame.best.p : node.p);
      find("bag-upper").textContent = overweight || done ? "—" : upperText(frame.upper);
      find("bag-best").textContent = number(frame.best.p);
      find("bag-feasible").textContent = (overweight ? "试取超重" : done ? "解满足容量约束" : "当前前缀满足容量约束") +
        (!done && frame.upperFrom === "parent" ? " · 左支沿用父结点上界" : "") +
        (frame.upperFrom === "leaf" ? " · 叶子上界即价值" : "");
      const { entered, overweight: capacityPrunes, bounded } = frame.counts;
      find("bag-tree-caption").textContent = "进入 " + entered + " 个结点 · 容量剪枝 " + capacityPrunes + " · 限界剪枝 " + bounded;
      find("bag-tree").setAttribute("aria-label", find("bag-tree-caption").textContent + "。当前 " + nodeName(node));
      orderedItems(frame, node);
      renderEstimate(frame, node);
      tree.update(run, index, frame);
      playback.codeLines(find("bag-code"), code, (_, line) => codeSteps[frame.kind].includes(line));
      guide.update(run, index);
      course.update(run, index);
      const check = find("bag-verification");
      check.hidden = !done;
      if (done) {
        check.className = run.check.verified ? "verification verified" : "verification invalid";
        check.textContent = (run.check.verified ? "穷举校验通过。" : "穷举校验不一致。") + "检查 " + run.check.checked +
          " 个子集，" + run.check.feasible + " 个可行。最大价值 " + number(run.check.optimum) + "，所选物品的总重量和价值也已复核。";
      } else check.textContent = "";
    }

    function status(message = "", invalid = false) {
      const element = find("bag-input-status");
      element.textContent = message;
      element.hidden = !message;
      element.classList.toggle("invalid", invalid);
    }

    function readEditor() {
      return [...inputItems.querySelectorAll("tr[data-item]")].map(row => ({
        weight: row.querySelector('[data-field="weight"]').value,
        value: row.querySelector('[data-field="value"]').value
      }));
    }

    function renderEditor() {
      countInput.value = String(draft.length);
      inputItems.innerHTML = draft.map((item, index) => `<tr data-item="${index}">
        <th scope="row">${index + 1}</th>${["weight", "value"].map(field => `<td><input type="text" data-field="${field}"
          aria-label="物品 ${index + 1} 的${field === "weight" ? "重量" : "价值"}" inputmode="decimal" autocomplete="off"
          value="${escape(item[field])}"></td>`).join("")}</tr>`).join("") ||
        '<tr><td colspan="3">可选择物品数以填写重量和价值。</td></tr>';
    }

    function apply(items, capacity, source) {
      const next = engine.trace(items, capacity);
      if (!next.check.verified) throw new Error("回溯结果与子集穷举不一致。");
      course.clear();
      run = next;
      example = source;
      find("bag-sample").textContent = presets[example]?.name || "自定义数据";
      for (const button of root.querySelectorAll("[data-bag-example]")) {
        button.setAttribute("aria-pressed", String(button.dataset.bagExample === example));
      }
      const name = presets[example]?.name || "自定义数据";
      const pairs = [...run.items].sort((a, b) => a.id - b.id).map(item => "(" + number(item.w) + "," + number(item.p) + ")");
      course.setExample('<p><strong>本次输入</strong> · ' + escape(name) + ' · 容量 ' + number(run.capacity) +
        '。按原编号列出的（重量，价值）为 ' + (pairs.join("、") || "空物品表") + '。</p>');
      course.setNotice("");
      find("lab-teaching").hidden = false;
      player.load(run.frames.length);
      course.ready();
    }

    const player = playback.mount(root, render, () => guide.reset());
    const guide = teaching.mount(root, "knapsack", player.pause);
    const course = courseUi.mount(root, "knapsack", player, guide);

    function clearDraft(message, tone = "") {
      run = null;
      player.clear();
      course.clear();
      course.setNotice(message, tone);
      course.setExample('<p class="muted">当前物品和容量待应用。</p>');
      step.textContent = "等待已应用的物品与容量。";
      delete step.dataset.frameKind;
      find("bag-sample").textContent = "当前草稿";
      for (const button of root.querySelectorAll("[data-bag-example]")) button.setAttribute("aria-pressed", "false");
      for (const id of ["bag-phase", "bag-weight", "bag-value", "bag-upper", "bag-best", "bag-feasible",
        "bag-order", "bag-tree-caption", "bag-verification"]) find(id).textContent = "";
      find("bag-weight-label").textContent = "当前重量";
      find("bag-value-label").textContent = "当前价值";
      find("bag-verification").hidden = find("bag-estimate").hidden = find("lab-teaching").hidden = true;
      find("bag-tree").setAttribute("aria-label", "等待新数据");
      playback.codeLines(find("bag-code"), code, () => false);
      tree.clear();
    }

    function markEdited() {
      clearDraft("物品或容量已编辑，请应用后再演示。");
      status();
    }

    function loadExample(id) {
      const selected = presets[id];
      draft = selected.items.map(([weight, value]) => ({ weight: String(weight), value: String(value) }));
      capacityInput.value = String(selected.capacity);
      renderEditor();
      apply(draft, capacityInput.value, id);
      status();
    }
    countInput.addEventListener("change", () => {
      const old = readEditor();
      draft = Array.from({ length: Number(countInput.value) }, (_, i) => old[i] ?? { weight: "1", value: "0" });
      renderEditor();
      markEdited();
    });
    find("bag-form").addEventListener("input", event => {
      if (event.target !== countInput) markEdited();
    });
    find("bag-form").addEventListener("submit", event => {
      event.preventDefault();
      try {
        draft = readEditor();
        apply(draft, capacityInput.value, "");
        status();
        find("lab-playback").scrollIntoView({ block: "start" });
      } catch (error) {
        clearDraft(error.message, "invalid");
        status(error.message, true);
      }
    });
    for (const button of root.querySelectorAll("[data-bag-example]")) {
      button.addEventListener("click", () => {
        loadExample(button.dataset.bagExample);
        find("lab-playback").scrollIntoView({ block: "start" });
      });
    }
    loadExample("starter");
    return () => {
      player.dispose();
      tree.dispose();
    };
  }

  globalThis.ReviewKnapsackLab = { mount };
}());
