(function () {
  "use strict";

  const algorithms = globalThis.ReviewStudyAlgorithms;
  const definitions = globalThis.ReviewStudyLabSteps;
  const curriculum = globalThis.ReviewLabCurriculum;
  const playerUi = globalThis.ReviewLabPlayer;
  const guideUi = globalThis.ReviewLabGuide;
  const courseUi = globalThis.ReviewLabCourse;
  const paperLab = globalThis.ReviewPaperLab;
  const { escape } = playerUi;
  const mark = (active, dependency) => active ? ' class="state-active" aria-current="step"' : dependency ? ' class="state-dependency"' : "";
  const distance = value => value === Infinity ? "∞" : value;
  const list = parts => "[" + parts.join(", ") + "]";

  function tokens(text) {
    return text.trim() ? text.trim().split(/[\s,，]+/).map(token => {
      if (!/^-?\d+$/.test(token)) throw new Error("输入应为整数，请检查格式。");
      return Number(token);
    }) : [];
  }

  function lines(input, first, other) {
    const [head, ...body] = input.trim().split(/\r?\n/).filter(line => line.trim());
    const fields = tokens(head ?? "");
    const rows = body.map(tokens);
    if (fields.length !== first || rows.some(row => row.length !== other)) throw new Error("每行的数字个数不对，请按输入格式填写。");
    return [fields, rows];
  }

  const solve = {
    merge: input => algorithms.merge(tokens(input)),
    dijkstra(input) {
      const [[n, start], edges] = lines(input, 2, 3);
      return algorithms.shortest(n, start, edges.map(([from, to, weight]) => ({ from, to, weight })));
    },
    bagdp(input) {
      const [[capacity], items] = lines(input, 1, 2);
      return algorithms.backpack(items.map(([weight, value]) => ({ weight, value })), capacity);
    },
    queens(input) {
      const [[n], rest] = lines(input, 1, 0);
      if (rest.length) throw new Error("请只输入一个棋盘边长。");
      return algorithms.queens(n);
    }
  };

  function table(label, headings, rows, tableClass = "") {
    return `<div class="table-scroll course-matrix" tabindex="0"><table class="${tableClass}"><caption>${label}</caption>
      <thead><tr>${headings.map(title => `<th scope="col">${title}</th>`).join("")}</tr></thead>
      <tbody>${rows.join("")}</tbody></table></div>`;
  }

  const inputView = {
    merge: run => `<p>初始序列 ${list(run.frames[0].array.map(item => item.value))}。</p>`,
    dijkstra: run => `<p>顶点 0～${run.n - 1}，从 ${run.start} 出发。以下是全部有向边，其余方向没有路。</p>` +
      (run.edges.length ? table("单向道路", ["出发点", "到达点", "费用"], run.edges.map(({ from, to, weight }) =>
        `<tr><th scope="row">${from}</th><td>${to}</td><td>${weight}</td></tr>`)) : "<p>本图没有道路。</p>"),
    bagdp: run => `<p>背包容量 ${run.capacity}。${run.items.length || "没有"}件可选物品。</p>` +
      (run.items.length ? table("各件物品只能取一次", ["物品", "重量", "价值"], run.items.map(({ weight, value }, i) =>
        `<tr><th scope="row">${i + 1}</th><td>${weight}</td><td>${value}</td></tr>`)) : ""),
    queens: run => `<p>棋盘 ${run.n}×${run.n}。每行放 1 枚，从第 1 行第 1 列开始。</p>`
  };

  function graph(run, frame) {
    const nodes = run.n === 4 ? [[42, 106], [170, 34], [170, 178], [298, 106]] : Array.from({ length: run.n }, (_, i) => {
      const angle = 2 * Math.PI * i / run.n - Math.PI / 2;
      return run.n === 1 ? [170, 106] : [170 + 113 * Math.cos(angle), 106 + 75 * Math.sin(angle)];
    });
    const edges = run.edges.map(edge => {
      const { from, to, weight } = edge;
      const [ax, ay] = nodes[from];
      const [bx, by] = nodes[to];
      const length = Math.hypot(bx - ax, by - ay);
      const x = (bx - ax) / length;
      const y = (by - ay) / length;
      const hot = frame.edge?.from === from && frame.edge.to === to;
      const row = `data-from="${from}" data-to="${to}"`;
      return `<g ${row} class="${hot ? "is-edge-active" : ""}"><title>${from} 到 ${to}，费用 ${weight}</title>
        <line x1="${ax + 16*x - 5*y}" y1="${ay + 16*y + 5*x}" x2="${bx - 19*x - 5*y}" y2="${by - 19*y + 5*x}"
          marker-end="url(#study-arrow)"/>${hot || run.edges.length < 9 ?
          `<text x="${(ax + bx)/2 - 13*y}" y="${(ay + by)/2 + 13*x}">${weight}</text>` : ""}</g>`;
    }).join("");
    return `<svg class="study-graph" viewBox="0 0 340 212" role="img" aria-label="有向道路图，距离和前驱在下表">
      <defs><marker id="study-arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z"/></marker></defs>
      ${edges}${nodes.map(([x, y], v) => `<g class="${frame.vertex === v ? "is-vertex-active" : frame.settled[v] ? "is-vertex-settled" : ""}">
        <circle cx="${x}" cy="${y}" r="15"/><text x="${x}" y="${y + 4}">${v}</text></g>`).join("")}</svg>`;
  }

  const work = {
    merge(run, frame) {
      const cells = frame.array.map(({ value, origin }, i) => {
        const candidate = i === frame.i || i === frame.j;
        const isLeft = frame.kind === "split" && i >= frame.low && i <= frame.mid;
        const description = i === frame.i ? "左队头" : i === frame.j ? "右队头" : `原下标 ${origin}`;
        return `<li${mark(candidate, isLeft)}><small>下标 ${i}</small><strong>${value}</strong><small>${description}</small></li>`;
      }).join("");
      return `${frame.low !== undefined ? `<p>本层区间 [${frame.low}, ${frame.high}] · 深度 ${frame.depth}</p>` : ""}
        ${cells ? `<ol class="study-array" aria-label="当前数组">${cells}</ol>` : "<p>当前数组为空。</p>"}
        ${frame.buffer ? `<p>合并缓冲区 ${list(frame.buffer.map(item => item.value))}</p>` : ""}
        <p class="muted">累计元素比较 ${frame.comparisons} 次。卡片的原下标用于检查相等项的先后。</p>`;
    },
    dijkstra(run, frame) {
      const paths = frame.kind === "done";
      return graph(run, frame) + table("暂定距离、已确定集合与前驱", ["顶点", "距离", "状态", "前驱", ...(paths ? ["路线"] : [])],
        frame.d.map((value, v) => `<tr${mark(frame.vertex === v, frame.edge?.to === v)}><th scope="row">${v}</th>
          <td>${distance(value)}</td><td>${frame.settled[v] ? "已确定" : paths ? "不可达" : "待确定"}</td><td>${frame.p[v] ?? "—"}</td>
          ${paths ? `<td>${run.paths[v].join(" → ") || "—"}</td>` : ""}</tr>`));
    },
    bagdp(run, frame, selected) {
      const headings = ["前几件 ＼ 容量", ...run.table[0].map((_, j) => j)];
      const rows = run.table.map((row, i) => `<tr><th scope="row">${i}</th>${row.map((value, j) => {
        const shown = i === 0 || j === 0 || (i - 1) * run.capacity + j <= frame.written;
        const [r, c] = selected ?? [frame.i, frame.j];
        const active = r === i && c === j;
        const dependency = r === i + 1 && (c === j || (selected ? c - run.items[i].weight : frame.rest) === j);
        return `<td${mark(active, dependency)}>${shown ? `<button type="button" class="paper-cell" data-paper-cell="${i}/${j}"
          aria-pressed="${active}" aria-label="前 ${i} 件、容量 ${j}，价值 ${value}">${value}</button>` : "—"}</td>`;
      }).join("")}</tr>`);
      const note = selected ? (() => {
        const [i, j] = selected;
        if (!i || !j) return "前零件或零容量，最大价值 0。";
        const { weight, value } = run.items[i - 1];
        const skip = `不装：查第 ${i - 1} 行容量 ${j}，得 ${run.table[i - 1][j]}。`;
        const take = j < weight ? `重量 ${weight} 超过容量，装的候选无效。` :
          `装：查第 ${i - 1} 行容量 ${j - weight} 的 ${run.table[i - 1][j - weight]}，再加价值 ${value}。`;
        return skip + take + `取较大，得到 ${run.table[i][j]}。`;
      })() : "点已填入的格子，查看两种选择如何计算。";
      return `<p>容量 ${run.capacity}。${frame.i !== undefined ? `第 ${frame.i} 件重量 ${run.items[frame.i - 1].weight}，价值 ${run.items[frame.i - 1].value}。` : ""}
        ${frame.chosen ? `已回推选择 ${frame.chosen.join("、") || "无"}。` : ""}</p>` + table("价值表 optp[i][j]", headings, rows) +
        `<p class="paper-calculation" aria-live="polite">${escape(note)}</p>`;
    },
    queens(run, frame, selected, index) {
      const numbers = Array.from({ length: run.n }, (_, i) => i + 1);
      const rows = numbers.map(row => `<tr><th scope="row">${row}</th>${numbers.map(col => {
        const queen = frame.columns[row - 1] === col;
        const current = frame.row === row && frame.col === col;
        const undo = frame.kind === "backtrack" && frame.previous === col && frame.row - 1 === row;
        const conflict = frame.conflict === row && queen;
        const label = `${row} 行 ${col} 列${queen ? "，皇后" : ""}${current ? "，当前候选" : ""}${conflict ? "，发生冲突" : ""}${undo ? "，刚撤销" : ""}`;
        const style = current ? "state-active" : undo ? "state-dependency" : "";
        return `<td aria-label="${label}" class="${style}${conflict || (current && frame.conflict) ? " is-conflict" : ""}">${queen ? "♛" : current ? "?" : undo ? "↶" : "·"}</td>`;
      }).join("")}</tr>`);
      const branches = run.frames.slice(Math.max(0, index - 7), index + 1).filter(row => row.kind === "try" || row.kind === "backtrack");
      return table("棋盘（行 / 列），♛ 已放，? 试放，↶ 撤销", ["行 ＼ 列", ...numbers], rows, "queen-board") +
        `<p>当前列号前缀 ${list(frame.columns)}。累计检查 ${frame.attempts} 格。</p>` +
        (branches.length ? globalThis.ReviewPaperWork.table("最近展开的搜索分支", ["前缀", "候选", "处理"],
          branches.map(row => [list(row.columns), row.kind === "backtrack" ? "撤销列 " + row.previous : "试列 " + row.col,
            row.kind === "backtrack" ? "回退" : row.rule || "保留"])) : "");
    }
  };

  function mount(root, kind, preset) {
    const config = definitions[kind];
    const lesson = curriculum[kind];
    const extra = Object.hasOwn(paperLab.specs, kind);
    const prepare = extra ? (text, example) => paperLab.solve(kind, text, example) : solve[kind];
    const initial = prepare(lesson.sample);
    const initialInput = preset ? paperLab.serialize(preset) : lesson.sample;
    const showInput = extra ? result => paperLab.input(result.sample) : inputView[kind];
    const workbench = `${playerUi.controls("编辑输入")}<div class="lab-grid lab-primary">
      <section class="panel lab-panel"><div class="lab-panel-heading"><h2>${config.board}</h2></div><div id="lab-board"></div></section>
      <section class="panel lab-panel"><h2>当前步骤</h2><div id="lab-step"></div>${guideUi.markup()}
        <p id="lab-verification" class="verification" hidden></p></section></div>
      <details class="panel lab-advanced lab-code-panel"><summary>查看本步伪代码</summary><pre id="lab-code" class="lab-code" tabindex="0"></pre></details>`;
    const advanced = `<section class="panel lab-panel" id="lab-editor" tabindex="-1"><form id="lab-form">
      <label for="lab-custom"><strong>${lesson.field}</strong></label><p class="muted" id="lab-format">${lesson.format}</p>
      <textarea id="lab-custom" rows="${extra || kind === "dijkstra" || kind === "bagdp" ? 5 : 2}" aria-describedby="lab-format"
        autocomplete="off" spellcheck="false" maxlength="${extra || kind === "dijkstra" ? 1200 : 360}">${escape(initialInput)}</textarea>
      <div class="lab-course-actions"><button class="button button-primary" type="submit" id="lab-apply">校验并演示</button>
        <button class="button" type="button" id="lab-example">恢复入门例</button></div></form></section>`;
    const first = preset ? prepare(initialInput, preset) : initial;
    const relabel = preset && kind === "dijkstra" ? "<p>卷面按 1 起算，演示使用教材的 0 起算。演示的顶点 j 对应卷面 j+1。</p>" : "";
    const problem = relabel + (extra || preset || kind === "dijkstra" || kind === "bagdp" ? showInput(first) : "");
    root.innerHTML = courseUi.markup(kind, workbench, advanced, problem);

    const find = id => root.querySelector("#lab-" + id);
    let run = null;
    const player = playerUi.mount(root, render, () => guide.reset());
    const guide = guideUi.mount(root, kind, player.pause);
    const course = courseUi.mount(root, kind, player, guide);
    const field = find("custom");

    function renderBoard(index, selected) {
      find("board").innerHTML = extra ? paperLab.board(kind, run, index, selected) : work[kind](run, run.frames[index], selected, index);
    }

    function render(index) {
      const frame = run.frames[index];
      const step = config.steps(run, index);
      find("step").dataset.frameKind = frame.kind;
      find("step").innerHTML = `<p class="step-state">${escape(step.title)}</p><p>${escape(step.text)}</p>`;
      renderBoard(index);
      playerUi.codeLines(find("code"), config.code, (_, line) => step.lines.includes(line));
      const verification = find("verification");
      verification.hidden = frame.kind !== "done";
      verification.classList.toggle("verified", run.verified);
      verification.classList.toggle("invalid", !run.verified);
      verification.textContent = frame.kind === "done" ? (run.verified ? "独立校验通过。" : "独立校验不一致，请核对结果。") : "";
      guide.update(run, index);
      course.update(run, index);
    }

    function invalidate() {
      run = null;
      player.clear();
      course.clear();
      course.setNotice("输入已变化，校验并应用后从第一步开始。");
      course.setExample('<p class="muted">校验新输入后开始演示。</p>');
      delete find("step").dataset.frameKind;
      find("step").textContent = "等待有效输入。";
      find("board").replaceChildren();
      find("teaching").hidden = true;
      find("verification").hidden = true;
      find("verification").textContent = "";
      playerUi.codeLines(find("code"), config.code, () => false);
    }

    function load(next, sample, paper = false) {
      run = next;
      course.setExample(`<p class="muted">${paper ? "来自当前习题的卷面或变式数据。" : sample ?
        "入门例 · " + lesson.source + "（以辅助小例演示）" : "当前自定义输入 · 上方解说使用固定入门例。"}</p>` + showInput(run));
      course.setNotice(!run.verified ? "独立校验未通过。" : kind === "queens" && !run.solution ?
        `当前 ${run.n}×${run.n} 棋盘不存在合法布局，可在演示中查看哪些候选被排除。` : "", !run.verified ? "invalid" : "");
      find("teaching").hidden = false;
      player.load(run.frames.length);
      course.ready();
    }

    find("board").addEventListener("click", event => {
      const button = event.target.closest("[data-paper-cell]");
      if (!button || !run) return;
      player.pause();
      renderBoard(Number(find("range").value), button.dataset.paperCell.split("/").map(Number));
      find("board").querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
    field.addEventListener("input", invalidate);
    find("form").addEventListener("submit", event => {
      event.preventDefault();
      invalidate();
      try {
        const next = prepare(field.value);
        load(next, field.value.trim() === lesson.sample);
        course.show(4);
      } catch (error) {
        course.setNotice(error.message, "invalid");
        field.focus();
      }
    });
    find("example").addEventListener("click", () => {
      field.value = lesson.sample;
      invalidate();
      load(initial, true);
      course.show(3);
    });
    load(first, !preset, Boolean(preset));
    return player.dispose;
  }

  globalThis.ReviewStudyLab = { mount };
}());
