(function () {
  "use strict";

  const engine = globalThis.ReviewTsp;
  const view = globalThis.ReviewTspView;
  const playback = globalThis.ReviewLabPlayer;
  const teaching = globalThis.ReviewLabGuide;
  const courseUi = globalThis.ReviewLabCourse;
  const math = globalThis.ReviewMath;
  const { escape } = playback;
  const city = index => String(index + 1);
  const cost = engine.costText;

  function frameLabel(kind) {
    return {
      initial: "准备", base: "空集边界", open: "开始计算", candidate: "比较候选", commit: "写入状态",
      optimum: "初始目标", trace: "回溯路线", return: "闭合回路", done: "校验结果"
    }[kind];
  }

  function distanceTable(matrix, label) {
    const header = matrix.map((_, i) => '<th scope="col">' + city(i) + "</th>").join("");
    const rows = matrix.map((row, i) => '<tr><th scope="row">' + city(i) + "</th>" +
      row.map(value => "<td>" + cost(value) + "</td>").join("") + "</tr>").join("");
    return `<div class="table-scroll course-matrix" tabindex="0"><table><caption>${escape(label)}</caption>
      <thead><tr><th scope="col">从 / 到</th>${header}</tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  function textbookWork(run) {
    const set = mask => "{" + engine.members(mask, run.costs.length).map(city).join(",") + "}";
    const name = ({ i, mask }) => "d(" + city(i) + "," + (mask ? set(mask) : "∅") + ")";
    const layers = [0, 1, 2, 3].map(layer => {
      const steps = run.frames.filter(frame => frame.state?.layer === layer && ["base", "commit"].includes(frame.kind));
      const lines = steps.map(({ state, options }) => {
        const values = options?.map(option => `${city(option.k)} 为下一站，${cost(option.edge)}+${cost(option.dependency.value)}=${cost(option.total)}`);
        return `<li>${name(state)} = ${cost(state.value)}${values ? "（" + values.join("；") + "）" : "（直接回 1）"}</li>`;
      }).join("");
      const label = ["没剩任何城市，先填回程费用", "只剩一座城，先去那一座再回家",
        "还剩两座城，比较两种下一站", "回到原题，从 1 出发比较三种下一站"][layer];
      return `<li><strong>${label}</strong><ul>${lines}</ul></li>`;
    }).join("");
    const fees = run.route.slice(1).map((next, i) => cost(run.costs[run.route[i]][next])).join("+");
    return `<details class="lab-guide-details"><summary>看四城例的完整计算</summary>
      <p>每笔候选先加去下一站的费用，再加那个小问题的答案。记住每格的最小值和下一站。</p><ol>${layers}</ol>
      <p>从最便宜的城市 ${city(run.route[1])} 开始，再读每格的下一站，最后直接回 1。最优路线为
      <strong>${run.route.map(city).join(" → ")}</strong>，核算费用 ${fees}=${cost(run.best)}。
      独立穷举了 ${run.brute.checked} 种访问顺序，${run.verified ? "结果一致" : "校验未通过"}。</p></details>`;
  }

  function mount(root, data, preset) {
    const workbench = `${playback.controls("编辑矩阵")}
      <div class="lab-grid lab-primary">
        <section class="panel lab-panel graph-panel">
          <div class="lab-panel-heading"><h2>城市与路线</h2><span class="badge badge-accent" id="lab-sample"></span></div>
          <label for="lab-graph-mode" class="compact-field lab-graph-mode">道路显示
            <select id="lab-graph-mode"><option value="related">当前相关边</option>
              <option value="all">全部已知边</option><option value="route">仅最优路线</option></select>
          </label>
          <div class="graph-stage"><canvas id="lab-graph" role="img" aria-label="城市与道路"></canvas></div>
          <div class="graph-legend">
            <span><i class="legend-gray"></i>可走的有向道路</span><span><i class="legend-purple"></i>本步考虑的边</span>
            <span><i class="legend-green"></i>回溯路线</span>
          </div>
          <p id="lab-graph-caption" class="graph-caption"></p>
        </section>
        <section class="panel lab-panel step-panel">
          <div class="lab-panel-heading"><h2>当前步骤</h2><span class="badge badge-accent" id="lab-phase"></span></div>
          <div id="lab-step" aria-live="polite"></div>
          ${teaching.markup()}
          <div id="lab-candidates"></div>
          <div id="lab-verification" hidden></div>
        </section>
      </div>
      <div class="lab-grid lab-secondary">
        <section class="panel lab-panel">
          <div class="lab-panel-heading"><h2>DP 状态表</h2>
            <label class="compact-field" for="lab-filter"><span class="sr-only">状态筛选</span>
              <select id="lab-filter"><option value="focus">当前相关状态</option>
                <option value="all">全部已算状态（分页）</option><option value="layer">当前层（分页）</option></select>
            </label>
          </div>
          <p class="muted" id="lab-table-count"></p>
          <div class="table-scroll lab-table-scroll" id="lab-table-scroll" tabindex="0">
            <table class="lab-table">
              <thead><tr><th scope="col">${math.inline("|U|")}</th><th scope="col">当前 i</th><th scope="col">未访问 U</th><th scope="col">${math.inline("d(i,U)")}</th><th scope="col">next</th></tr></thead>
              <tbody id="lab-table"></tbody>
            </table>
          </div>
          <div id="lab-table-pages" class="lab-table-pages" hidden>
            <button type="button" class="button button-small" id="lab-table-prev">上一页</button>
            <span id="lab-table-page"></span>
            <button type="button" class="button button-small" id="lab-table-next">下一页</button>
          </div>
          <p class="paper-calculation" id="lab-table-explanation" aria-live="polite"></p>
        </section>
        <details class="panel lab-panel lab-code-panel">
          <summary>对应伪代码</summary>
          <pre class="lab-code" id="lab-code" tabindex="0"></pre>
        </details>
      </div>`;
    const advanced = `<section class="lab-panel matrix-panel" id="lab-editor" tabindex="-1">
        <div class="lab-panel-heading"><h2>距离矩阵</h2><span id="matrix-origin" class="muted"></span></div>
        <p class="muted">行是出发城市，列是到达城市。输入非负数（最多三位小数）或 ∞（无边）。可使用非对称矩阵。</p>
        <div class="lab-presets tsp-presets" aria-label="已校验的示例">
          <button type="button" class="button" id="lab-example">恢复教材样例</button>
          <button type="button" class="button" data-tsp-size="6">六城示例</button>
          <button type="button" class="button" data-tsp-size="8">八城非对称示例</button>
        </div>
        <form id="lab-form">
          <div class="matrix-controls">
            <label class="compact-field" for="lab-size">城市数
              <select id="lab-size">${Array.from({ length: engine.LIMIT }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join("")}</select>
            </label>
            <label class="compact-field" for="lab-start">固定起点 <select id="lab-start"></select></label>
            <button type="submit" class="button button-primary" id="lab-apply">应用并重新计算</button>
            <button type="button" class="button" id="lab-generate">生成合法示例</button>
            <button type="button" class="button" id="lab-cancel-compute" hidden>取消计算</button>
          </div>
          <p id="lab-input-status" class="matrix-status" role="status"></p>
          <div class="table-scroll" tabindex="0"><table class="matrix-table" id="lab-matrix"></table></div>
        </form>
        <details class="lab-notes">
          <summary>教材公式与课件记号</summary>
          <p>考试范围采用教材 P175–177 的 §6.1.2。（6.1.1）的未访问集合在教材中带上划线，课件第 20 张记作 V′，界面统一记作 U。s 始终表示固定的出发与返回城市。</p>
          <div class="formula-card">
            ${math.display("d(i,\\varnothing)=c_{is}", "d(i,∅) = cᵢₛ")}
            ${math.display("d(i,U)=\\min_{k\\in U}\\bigl\\{c_{ik}+d(k,U-\\{k\\})\\bigr\\}", "d(i,U) = min(k∈U) {cᵢₖ+d(k,U−{k})}")}
          </div>
          <p>课件第 22 张展开 ${math.inline("d(4,\\{2\\})", "d(4,{2})")} 时出现 ${math.inline("d(3,\\varnothing)", "d(3,∅)")}。按教材递推应读作 ${math.inline("d(2,\\varnothing)", "d(2,∅)")}，书和课件给出的 ${math.inline("7+5=12")} 一致。实验只填初始目标依赖的状态，同层的枚举顺序可不同。</p>
          <p>教材样例取起点 1。单城采用讲义的空回路约定，费用为 0。并列最优时显示先遇到的较小编号，其他同价路线也可以成立。</p>
        </details>
      </section>`;
    const book = engine.matrixUnits(data.matrix);
    const problem = `<p>读法是从左边的行城市出发，到上方的列城市。1→2 费用是 ${cost(book[0][1])}，2→1 则是
      ${cost(book[1][0])}。比如返程只能用返程那个数。<span aria-label="无直达边">∞</span> 表示无可用直达边。</p>
      ${distanceTable(book, "教材 P176 四城例 · 单向道路费用")}
      <p>例如先送 3，再送 4、2，最后回 1。沿途依次付 ${cost(book[0][2])}、${cost(book[2][3])}、${cost(book[3][1])}、${cost(book[1][0])}，
      共 ${cost(book[0][2] + book[2][3] + book[3][1] + book[1][0])}。接下来看看能否少花钱。</p>`;
    const examProblem = preset ? globalThis.ReviewPaperWork.input(preset) : problem;
    root.innerHTML = courseUi.markup("tsp", workbench, advanced, examProblem);

    const find = id => root.querySelector("#lab-" + id);
    const canvas = find("graph");
    const ctx = canvas.getContext("2d");
    const matrixTable = find("matrix");
    let draft = (preset?.matrix ?? data.matrix).map(row => row.map(value => value === null ? "∞" : String(value)));
    let run = null;
    let previewCosts = null;
    let start = preset ? preset.start - 1 : data.start;
    let origin = preset ? "当前题的卷面或变式数据" : "教材 P176 样例";
    let frameIndex = 0;
    let page = 0;
    let queued = 0;
    let dimensions = { width: 0, height: 0 };

    function setLabel(mask) {
      return mask ? "{" + engine.members(mask, run.costs.length).map(city).join(", ") + "}" : "∅";
    }

    function stateLabel(state) {
      return "d(" + city(state.i) + ", " + setLabel(state.mask) + ")";
    }

    function stateTex(state) {
      const set = setLabel(state.mask);
      return "d(" + city(state.i) + "," + (set === "∅" ? "\\varnothing" : set.replace(/[{}]/g, "\\$&")) + ")";
    }

    function pathText(path) {
      return path.map(city).join(" → ");
    }

    function getFrame() {
      return run?.frames[frameIndex];
    }

    function describe(frame) {
      const state = frame.state;
      const label = state ? stateLabel(state) : "";
      if (frame.kind === "initial") return {
        title: "先算回家的费用",
        text: "先算「从每座城直接回到起点 " + city(run.start) + " 要花多少」。这些小答案会给后面的路线用。"
      };
      if (frame.kind === "base") return {
        title: label + " = " + cost(state.value),
        tex: stateTex(state) + "=" + (state.value === Infinity ? "\\infty" : cost(state.value)),
        text: run.costs.length === 1 ? "只有一个城市，空回路费用为 0。" :
          "U 为空，唯一剩余动作是返回起点 " + city(run.start) +
          (state.value === Infinity ? "。这条回程边不存在。" : "。本状态的值就是回程边权。")
      };
      if (frame.kind === "open") return {
        title: label,
        tex: stateTex(state),
        text: "当前在城市 " + city(state.i) + "，剩余集合 U = " + setLabel(state.mask) +
          "。依次试 U 中各个下一站，复用上一层已算的状态。"
      };
      if (frame.kind === "candidate") {
        const candidate = frame.candidate;
        return {
          title: label,
          tex: stateTex(state),
          tried: candidate.k,
          text: candidate.edge === Infinity ? "没有这条直达边，这个候选走不通。" :
            candidate.dependency.value === Infinity ?
              "这一跳费用是 " + cost(candidate.edge) + "，但后继 " + stateLabel(candidate.dependency) + " 无法完成余程，这个候选走不通。" :
              "边费 " + cost(candidate.edge) + " 加后继 " + stateLabel(candidate.dependency) + " 的 " +
              cost(candidate.dependency.value) + "，合计 " + cost(candidate.total) + "。" +
              (candidate.improved ? "刷新当前最优候选。" : "保留当前最优值。")
        };
      }
      if (frame.kind === "commit") return {
        title: label + " = " + cost(state.value),
        tex: stateTex(state) + "=" + (state.value === Infinity ? "\\infty" : cost(state.value)),
        text: state.next === null ? "候选均不可达，写入 ∞。" : "写入当前最小值，并记录 next = " + city(state.next) + "。"
      };
      if (frame.kind === "optimum") return {
        title: frame.best === Infinity ? "无可行回路" : "最优费用 " + cost(frame.best),
        text: frame.best === Infinity ? "初始状态的所有候选均不可达。" : label + " 已算出。接下来按 next 记录回溯。"
      };
      if (frame.kind === "trace") return {
        title: pathText(frame.path),
        text: "读取 " + label + " 的 next = " + city(frame.next) + "，从 U 删掉它。累计费用 " + cost(frame.sum) + "。"
      };
      if (frame.kind === "return") return {
        title: pathText(frame.path),
        text: "U 已空，加上返回起点的费用 " + cost(frame.edge) + "，路线总费 " + cost(frame.sum) + "。"
      };
      return frame.best === Infinity ? { title: "无可行回路", text: "初始状态 d(s, V−{s}) 的值为 ∞。" } :
        { title: pathText(frame.path), text: "DP 最优值 " + cost(frame.best) + "，按所选路线逐边求和为 " + cost(run.routeValue) + "。" };
    }

    function renderCandidates(frame) {
      const existing = frame.options || [];
      if (!existing.length) {
        find("candidates").innerHTML = "";
        return;
      }
      find("candidates").innerHTML = `<div class="table-scroll candidate-scroll" tabindex="0">
        <table class="candidate-table"><thead><tr><th scope="col">k</th><th scope="col">边费</th>
        <th scope="col">后继 d</th><th scope="col">合计</th></tr></thead>
        <tbody>${existing.map(item => `<tr class="${item.k === frame.next ? "candidate-best" : ""} ${item === frame.candidate ? "candidate-active" : ""}">
          <th scope="row">${city(item.k)} ${item.k === frame.next ? '<span class="sr-only">当前最优</span><span class="check-marker" aria-hidden="true">✓</span>' : ""}
          </th><td>${cost(item.edge)}</td><td title="${escape(stateLabel(item.dependency))}">${cost(item.dependency.value)}</td>
          <td><strong>${cost(item.total)}</strong></td></tr>`).join("")}</tbody></table></div>`;
    }

    function renderTable(frame, requestedPage = null) {
      const table = find("table");
      const scroll = find("table-scroll");
      const count = find("table-count");
      const pager = find("table-pages");
      find("table-explanation").textContent = frame ? "点击已写入的费用，查看依赖与候选。" : "";
      if (!frame) {
        table.replaceChildren();
        count.textContent = "等待可用数据。";
        pager.hidden = true;
        page = 0;
        return;
      }
      const scope = find("filter").value;
      const result = view.statePage(run, frame, scope, requestedPage);
      const previousPage = page;
      page = result.page;
      scroll.dataset.scope = scope;
      count.textContent = "已写入 " + frame.computed + " / " + run.rows.length + " 个状态" +
        (scope === "layer" ? " · 当前层 |U| = " + (frame.state?.layer ?? 0) : scope === "focus" ? " · 仅显示相关行" : "");
      pager.hidden = scope === "focus" || result.pages < 2;
      find("table-prev").disabled = page === 0;
      find("table-next").disabled = page === result.pages - 1;
      find("table-page").textContent = "第 " + (page + 1) + " / " + result.pages + " 页";
      table.innerHTML = result.rows.length ? result.rows.map(row => {
        const highlighted = row.key === frame.state?.key;
        const dependency = row.key === frame.candidate?.dependency.key;
        let value = cost(row.value);
        if (row.value === undefined && highlighted && frame.best !== undefined) value = cost(frame.best) + "（暂）";
        const next = row.value === undefined ? (highlighted ? frame.next : null) : row.next;
        return `<tr class="${highlighted ? "state-active" : dependency ? "state-dependency" : ""}">
          <td>${row.layer}</td><td>${city(row.i)}</td><td>${setLabel(row.mask)}</td>
          <td>${row.value === undefined ? value : `<button type="button" class="paper-cell"
            aria-label="${escape(stateLabel(row))}，费用 ${value}" data-tsp-cell="${escape(row.key)}">${value}</button>`}</td>
          <td>${next === null || next === undefined ? "—" : city(next)}</td></tr>`;
      }).join("") : '<tr><td colspan="5">从空集边界开始填表。</td></tr>';
      if (page !== previousPage || !frame.computed) scroll.scrollTop = 0;
    }

    function renderCode(frame) {
      const starts = {
        initial: ["初始化", "d[s,"], base: ["初始化", "d[s,"],
        open: ["按 |U|", "for i", "d[i, U] = ∞"], candidate: ["for k", "candidate =", "if candidate"],
        commit: ["d[i, U] = candidate", "next[i, U] ="], optimum: ["若 d[s,", "从 i = s"],
        trace: ["while U", "k = next", "记录 i"], return: ["最后返回"], done: ["最后返回", "若 d[s,"]
      }[frame.kind];
      playback.codeLines(find("code"), data.code, line => starts.some(prefix => line.trimStart().startsWith(prefix)));
    }

    function render(index) {
      frameIndex = index;
      const frame = getFrame();
      const step = describe(frame);
      const stepElement = find("step");
      stepElement.dataset.frameKind = frame.kind;
      const title = step.tex ? math.inline(step.tex, step.title) : escape(step.title);
      const candidate = step.tried === undefined ? "" : "，试去城市 " + city(step.tried);
      stepElement.innerHTML = `<div class="step-state">${title}${candidate}</div><p>${escape(step.text)}</p>`;
      math.render(stepElement);
      find("phase").textContent = frameLabel(frame.kind);
      const verification = find("verification");
      verification.hidden = frame.kind !== "done";
      if (!verification.hidden) {
        verification.className = run.verified ? "verification verified" : "verification invalid";
        verification.textContent = (run.verified ? "穷举校验通过。" : "校验不一致。") + "枚举 " + run.brute.checked + " 种顺序，" +
          run.brute.feasible + " 条可行回路。穷举最优值 " + cost(run.brute.best) + "。";
      }
      renderCandidates(frame);
      renderTable(frame);
      renderCode(frame);
      guide.update(run, index);
      course.update(run, index);
      draw();
    }

    function arrow(from, to, style, radius) {
      const deltaX = to.x - from.x;
      const deltaY = to.y - from.y;
      const length = Math.hypot(deltaX, deltaY);
      if (!length) return;
      const ux = deltaX / length;
      const uy = deltaY / length;
      const offset = style.label ? 7 : 3;
      const px = -uy * offset;
      const py = ux * offset;
      const innerRadius = Math.sqrt(radius * radius - offset * offset);
      const finishX = to.x - ux * innerRadius + px;
      const finishY = to.y - uy * innerRadius + py;
      ctx.strokeStyle = style.color;
      ctx.fillStyle = style.color;
      ctx.lineWidth = style.width;
      ctx.beginPath();
      ctx.moveTo(from.x + ux * innerRadius + px, from.y + uy * innerRadius + py);
      ctx.lineTo(finishX, finishY);
      ctx.stroke();
      const tip = style.label ? 9 : 5;
      ctx.beginPath();
      ctx.moveTo(finishX, finishY);
      ctx.lineTo(finishX - tip * ux - 3 * uy, finishY - tip * uy + 3 * ux);
      ctx.lineTo(finishX - tip * ux + 3 * uy, finishY - tip * uy - 3 * ux);
      ctx.closePath();
      ctx.fill();
      if (style.label) {
        const x = (from.x + to.x) / 2 + px * 1.8;
        const y = (from.y + to.y) / 2 + py * 1.8;
        ctx.font = "600 13px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const textWidth = ctx.measureText(style.label).width;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x - textWidth / 2 - 4, y - 8, textWidth + 8, 16);
        ctx.fillStyle = style.color;
        ctx.fillText(style.label, x, y);
      }
    }

    function draw() {
      const frame = getFrame();
      const n = draft.length;
      const state = frame?.state;
      const current = state?.i ?? start;
      const path = frame?.path || [];
      const position = path.at(-1) ?? current;
      const mode = find("graph-mode").value;
      const selected = frame?.kind === "base" && n > 1 ? start : (frame?.candidate?.k ?? frame?.next ?? null);
      const targets = path.length > 1 ? [] : state ? (state.mask ? engine.members(state.mask, n) : [start]) :
        Array.from({ length: n }, (_, i) => i);
      const edges = previewCosts ? view.graphEdges(previewCosts, mode, { current, targets, candidate: selected, path }) : [];
      const caption = find("graph-caption");
      caption.textContent = "起点 " + city(start) +
        (path.length > 1 ? " · 路线 " + pathText(path) :
          " · 当前城市 " + city(current) + (state ? " · U = " + setLabel(state.mask) : "")) +
        (!previewCosts ? "。输入待修正，图中暂只显示城市。" :
          mode !== "route" && selected !== null && previewCosts[current][selected] === Infinity ?
            "。城市 " + city(current) + "→" + city(selected) + " 无直达边。" :
            mode === "route" && !path.length ? "。开始回溯后才会画出已找回的路线。" : "");
      canvas.setAttribute("aria-label", caption.textContent + " 当前画出 " + edges.length + " 条有向道路。");
      canvas.dataset.cities = String(n);
      canvas.dataset.shownEdges = String(edges.length);
      canvas.dataset.routeEdges = String(edges.filter(edge => edge.role === "route").length);
      if (!ctx || !dimensions.width || !dimensions.height) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const { width: w, height: h } = dimensions;
      const radius = n > 6 ? 16 : 20;
      const pixelWidth = Math.round(w * ratio);
      const pixelHeight = Math.round(h * ratio);
      if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
      if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const nodes = Array.from({ length: n }, (_, index) => {
        const angle = -Math.PI / 2 + (2 * Math.PI * (index - start)) / n;
        return {
          x: w / 2 + (n === 1 ? 0 : Math.min(w * 0.32, 155) * Math.cos(angle)),
          y: h / 2 + (n === 1 ? 0 : Math.min(h * 0.33, 110) * Math.sin(angle))
        };
      });
      const colors = { road: "#b9c6df", candidate: "#573acc", route: "#0f806e" };
      for (const role of ["road", "candidate", "route"]) {
        for (const edge of edges) {
          if (edge.role === role) arrow(nodes[edge.from], nodes[edge.to],
            { color: colors[role], width: role === "road" ? 1.15 : 2.8, label: role === "road" ? "" : cost(edge.value) }, radius);
        }
      }
      for (let i = 0; i < n; i++) {
        const { x, y } = nodes[i];
        const hot = i === position;
        const visited = path.includes(i);
        const pending = Boolean(state && !visited && path.length <= 1 && state.mask & (1 << i));
        const candidate = mode !== "route" && i === selected;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fillStyle = hot ? "#5641cd" : visited ? "#def5ee" : pending ? "#eeebff" : "#ffffff";
        ctx.fill();
        ctx.strokeStyle = hot || candidate ? "#5641cd" : visited ? "#0f806e" : pending ? "#9a87ef" : "#bcc7dd";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = hot ? "#fff" : "#253352";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "700 15px Segoe UI, sans-serif";
        ctx.fillText(city(i), x, y + 1);
        if (i === start) {
          ctx.beginPath();
          ctx.arc(x, y, radius + 5, 0, Math.PI * 2);
          ctx.strokeStyle = "#8f7ee6";
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
      }
    }

    function readEditor() {
      for (const field of matrixTable.querySelectorAll("[data-from]")) {
        draft[Number(field.dataset.from)][Number(field.dataset.to)] = field.value;
      }
    }

    function renderEditor() {
      const n = draft.length;
      find("size").value = String(n);
      find("start").innerHTML = Array.from({ length: n }, (_, index) => `<option value="${index}">城市 ${city(index)}</option>`).join("");
      find("start").value = String(start);
      matrixTable.innerHTML = `<thead><tr><th scope="col">从 / 到</th>${
        draft.map((_, index) => `<th scope="col">${city(index)}</th>`).join("")
      }</tr></thead><tbody>${draft.map((row, from) => `<tr><th scope="row">${city(from)}</th>${
        row.map((value, to) => from === to ? '<td class="matrix-diagonal">∞</td>' :
          `<td><input aria-label="${city(from)} 到 ${city(to)} 的费用" inputmode="decimal" autocomplete="off"
          spellcheck="false" data-from="${from}" data-to="${to}" value="${escape(value)}"></td>`).join("")
      }</tr>`).join("")}</tbody>`;
    }

    function status(text, tone = "") {
      const message = find("input-status");
      message.classList.toggle("invalid", tone === "invalid");
      message.textContent = text;
      course.setNotice(text, tone);
    }

    function computing(active) {
      find("form").setAttribute("aria-busy", String(active));
      find("apply").disabled = active;
      find("cancel-compute").hidden = !active;
    }

    function cancelQueued() {
      if (queued) cancelAnimationFrame(queued);
      queued = 0;
      computing(false);
    }

    function invalidate() {
      cancelQueued();
      run = null;
      frameIndex = 0;
      player.clear();
      course.clear();
      course.setExample('<p class="muted">当前编辑的是草稿，校验并应用后可开始演示。</p>');
      find("sample").textContent = "当前草稿";
      root.querySelector("#matrix-origin").textContent = "尚未应用";
      const step = find("step");
      delete step.dataset.frameKind;
      step.textContent = "等待已校验的矩阵。";
      find("phase").textContent = "等待输入";
      find("verification").hidden = true;
      find("verification").textContent = "";
      find("candidates").replaceChildren();
      find("teaching").hidden = true;
      renderTable();
      playback.codeLines(find("code"), data.code, () => false);
    }

    function validateDraft(message = "") {
      try {
        previewCosts = engine.matrixUnits(draft);
        const issue = engine.inspectGraph(previewCosts, start);
        draw();
        if (!issue.possible) {
          status([message, view.noTour, view.missingReason(issue, start),
            "可以补齐实际有的道路，或选择「生成合法示例」。"].filter(Boolean).join(" "), "invalid");
          return null;
        }
        status(message);
        return previewCosts;
      } catch (error) {
        previewCosts = null;
        draw();
        status(error.message, "invalid");
        return null;
      }
    }

    function preview() {
      course.setExample(`<p><strong>本次输入</strong> · ${escape(origin)} · 起点城市 ${city(start)}。行是出发城市，列是到达城市。</p>` +
        distanceTable(run.costs, "当前距离矩阵") + (origin === "教材 P176 样例" ? textbookWork(run) : ""));
    }

    function applyMatrix(label, defer = true) {
      invalidate();
      const costs = validateDraft();
      if (!costs) return;
      const fixedStart = start;
      const compute = () => {
        queued = 0;
        try {
          const next = engine.solveUnits(costs, fixedStart);
          if (!next.verified) throw new Error("集合动态规划与穷举结果不一致。");
          if (next.best === Infinity) {
            status(view.noTour + " 各城市可与起点互通，但没有一种顺序能恰好访问每城一次并回到起点。已用集合 DP 和 " +
              next.brute.checked + " 种访问顺序交叉验证。", "invalid");
            return;
          }
          origin = label;
          run = next;
          find("sample").textContent = origin;
          root.querySelector("#matrix-origin").textContent = "已应用 · " + origin;
          find("teaching").hidden = false;
          preview();
          player.load(run.frames.length);
          course.ready();
          status(defer ? "已计算 " + run.rows.length + " 个状态并通过穷举校验。" +
            (draft.length > 4 ? " 规模较大，可拖动进度条或跳到结果。" : " 可以开始逐步演示。") : "");
        } catch (error) {
          invalidate();
          draw();
          status(error.message, "invalid");
        } finally {
          computing(false);
        }
      };
      if (defer) {
        computing(true);
        status("正在计算集合状态并校验路线…", "busy");
        // Let the status paint before this bounded local calculation.
        queued = requestAnimationFrame(() => { queued = requestAnimationFrame(compute); });
      } else compute();
    }

    function edited(message) {
      invalidate();
      validateDraft(message);
    }

    function loadGenerated(n) {
      start = start < n ? start : 0;
      draft = engine.generateExample(n);
      renderEditor();
      applyMatrix(n + " 城合法示例");
    }

    const player = playback.mount(root, render, () => guide.reset());
    const guide = teaching.mount(root, "tsp", player.pause);
    const course = courseUi.mount(root, "tsp", player, guide);
    find("filter").addEventListener("change", () => renderTable(getFrame()));
    find("table").addEventListener("click", event => {
      const button = event.target.closest("[data-tsp-cell]");
      if (!button || !run) return;
      player.pause();
      const row = run.rows.find(state => state.key === button.dataset.tspCell);
      if (!row) return;
      const update = run.frames.find(frame => frame.kind === "commit" && frame.state.key === row.key);
      find("table-explanation").textContent = stateLabel(row) + " = " + cost(row.value) + "。" + (update ?
        update.options.map(option => "先到 " + city(option.k) + "，边费 " + cost(option.edge) +
          " + " + stateLabel(option.dependency) + " 的 " + cost(option.dependency.value) +
          " = " + cost(option.total)).join("；") + "。" :
        "没有待访城市，直接返回起点 " + city(start) + "。");
    });
    find("table-prev").addEventListener("click", () => renderTable(getFrame(), page - 1));
    find("table-next").addEventListener("click", () => renderTable(getFrame(), page + 1));
    find("graph-mode").addEventListener("change", draw);
    find("size").addEventListener("change", () => {
      readEditor();
      const n = Number(find("size").value);
      const before = draft.length;
      const moved = start >= n;
      if (moved) start = 0;
      draft = view.resizeMatrix(draft, n);
      renderEditor();
      const resizeMessage = n > before ?
        "保留前 " + before + " 城的费用，新增城市的相关道路初始为 ∞（无直达边）。" :
        "保留前 " + n + " 城之间的费用。";
      edited(resizeMessage + (moved ? " 原起点已移除，现从城市 1 出发。" : "") +
        " 数据有效后请应用并重新计算。");
    });
    find("start").addEventListener("change", () => {
      readEditor();
      start = Number(find("start").value);
      edited("起点改为城市 " + city(start) + "，请应用并重新计算。");
    });
    matrixTable.addEventListener("input", () => {
      readEditor();
      edited("矩阵已编辑，请应用并重新计算。");
    });
    find("form").addEventListener("submit", event => {
      event.preventDefault();
      if (queued) return;
      readEditor();
      start = Number(find("start").value);
      applyMatrix("自定义数据");
    });
    find("example").addEventListener("click", () => {
      draft = data.matrix.map(row => row.map(String));
      start = data.start;
      renderEditor();
      applyMatrix("教材 P176 样例");
    });
    find("generate").addEventListener("click", () => loadGenerated(draft.length));
    for (const button of root.querySelectorAll("[data-tsp-size]")) {
      button.addEventListener("click", () => loadGenerated(Number(button.dataset.tspSize)));
    }
    find("cancel-compute").addEventListener("click", () => {
      edited("已取消计算，当前草稿可再次应用。");
    });

    renderEditor();
    applyMatrix(origin, false);
    const resize = new ResizeObserver(([entry]) => {
      dimensions = entry.contentRect;
      draw();
    });
    resize.observe(canvas);
    return () => {
      cancelQueued();
      player.dispose();
      resize.disconnect();
    };
  }

  globalThis.ReviewLab = { mount };
}());
