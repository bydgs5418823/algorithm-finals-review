(function () {
  "use strict";

  const engine = globalThis.ReviewQuickSort;
  const playback = globalThis.ReviewLabPlayer;
  const teaching = globalThis.ReviewLabGuide;
  const courseUi = globalThis.ReviewLabCourse;
  const math = globalThis.ReviewMath;
  const { escape } = playback;
  const presets = [
    { name: "相对平衡", data: [4, 1, 3, 2, 6, 5, 7] },
    { name: "极端单边", data: [1, 2, 3, 4, 5, 6, 7] },
    { name: "教材图 4.5", data: [5, 8, 4, 9, 3, 6, 7, 2] },
    { name: "三数入门", data: [3, 5, 1] }
  ];
  const codeStarts = {
    initial: ["quick_sort(A, low, high):"],
    call: ["if low < high:"], base: ["if low < high:"], return: ["quick_sort(A, low, high):"],
    pivot: ["x = A[low]"], compare: ["for k =", "if A[k] <="],
    advance: ["i += 1", "if i != k:"], swap: ["if i != k:"],
    "pivot-swap": ["swap(A[low], A[i])"], partition: ["return i", "k = split"],
    left: ["quick_sort(A, low, k - 1)"], right: ["quick_sort(A, k + 1, high)"], done: []
  };
  const labels = {
    initial: "准备", call: "进入递归", base: "递归基例", pivot: "选择枢点", compare: "键值比较",
    advance: "移动指针", swap: "交换元素", "pivot-swap": "枢点归位", partition: "完成划分",
    left: "递归左侧", right: "递归右侧", return: "返回上一层", done: "排序完成"
  };

  function interval(low, high) {
    return "[" + low + ", " + high + "]" + (low > high ? "（空）" : "");
  }

  function sequence(values) {
    return values.length ? "[" + values.join(", ") + "]" : "[]";
  }

  function describe(frame) {
    const current = frame.stack.at(-1);
    if (frame.kind === "initial") {
      return ["从原数组开始", "算法 4.12 先处理整个数组。每次用当前区间的首元素作枢点。"];
    }
    if (frame.kind === "done") return ["有序结果 " + sequence(frame.array), "所有递归调用已返回，比较和交换计数已汇总。"];
    if (frame.kind === "call") return [
      "进入 " + interval(current.low, current.high),
      "这是第 " + current.depth + " 层调用。检查 low < high，决定是否执行划分。"
    ];
    if (frame.kind === "base") return [
      "基例 " + interval(current.low, current.high),
      current.low === current.high ? "区间只有一个元素，直接返回。" : "区间为空，直接返回。"
    ];
    if (frame.kind === "return") {
      const { low, high } = frame.call;
      return ["退出 " + interval(low, high), current ? "恢复到上一层 " + interval(current.low, current.high) + "。" : "根调用已返回。"];
    }
    const scan = frame.scan;
    if (frame.kind === "pivot") return [
      "选择 x = " + scan.x,
      "x 取 A[" + current.low + "]。i 从 " + scan.i + " 开始，k 从 " + scan.k + " 向右扫描。"
    ];
    if (frame.kind === "compare") return [
      "A[" + scan.k + "] = " + frame.value + (frame.accepted ? " ≤ " : " > ") + scan.x,
      frame.accepted ? "本次比较满足 ≤x，下一步把 i 向右移一格。" : "本次比较归入 >x 区，i 保持在 " + scan.i + "，k 继续向右。"
    ];
    if (frame.kind === "advance") return [
      "i：" + frame.from + " → " + scan.i,
      "先给当前元素划出左区的位置。现在对照 i = " + scan.i + " 与 k = " + scan.k + "。"
    ];
    if (frame.kind === "swap" || frame.kind === "pivot-swap") {
      const [left, right] = frame.exchanged;
      return [
        "交换 A[" + left + "] 和 A[" + right + "]",
        frame.kind === "swap" ? "≤x 的值进入左区，腾出的较大值留在右区。"
          : left === right ? "两个下标相同。末尾调用 swap 后，枢点保留在原位。"
          : "扫描结束，把首元素换到最终位置 " + frame.pivot + "。"
      ];
    }
    const part = frame.partition;
    if (frame.kind === "partition") return [
      "划分完成，枢点下标 " + part.pivot,
      "左侧 " + part.left + " 项均 ≤ " + part.x + "，右侧 " + part.right + " 项均 > " + part.x + "。"
    ];
    const left = frame.kind === "left";
    const child = left ? interval(part.low, part.pivot - 1) : interval(part.pivot + 1, part.high);
    return [(left ? "左区间 " : "右区间 ") + child, "下一次递归排除已归位的枢点 A[" + part.pivot + "]。"];
  }

  function mount(root, topic) {
    const source = document.createElement("template");
    source.innerHTML = topic.html;
    const code = source.content.querySelector("pre code").textContent.trimEnd().split(/\r?\n/);
    const examples = presets.map(preset => ({ ...preset, result: engine.trace(preset.data) }));
    let run = null;
    let selected;
    const advanced = `<section class="lab-panel simulation-editor" id="lab-editor" tabindex="-1">
        <div class="lab-panel-heading"><h2>输入数组</h2><span id="sort-sample" class="badge badge-accent"></span></div>
        <div class="sort-editor-fields">
          <div>
            <form id="sort-form" class="sort-input">
              <label for="sort-input" class="sr-only">待排序的数字</label>
              <input id="sort-input" type="text" autocomplete="off" spellcheck="false"
                aria-describedby="sort-input-help" placeholder="例如 4, 1, 3, 2">
              <button type="submit" class="button button-primary">应用数组</button>
            </form>
            <p id="sort-input-help" class="muted simulation-help">逗号或空格分隔，最多 ${engine.LIMIT} 项。空数组写 []。</p>
            <div id="sort-status" class="matrix-status" role="status" hidden></div>
          </div>
          <div class="lab-presets" aria-label="划分对照示例">
            ${examples.map((item, index) => `<button class="lab-preset" type="button" data-example="${index}" aria-pressed="false">
              <strong>${item.name}</strong><span>${item.result.comparisons} 次比较 · 最深 ${item.result.depth} 层</span>
            </button>`).join("")}
          </div>
        </div>
      </section>`;
    const workbench = `${playback.controls("编辑数组")}
      <div class="lab-grid lab-primary">
        <section class="panel lab-panel">
          <div class="lab-panel-heading"><h2>数组与指针</h2><span id="sort-range" class="badge"></span></div>
          <ol id="sort-array" class="sort-array" aria-label="当前数组"></ol>
          <div class="graph-legend" aria-label="颜色说明">
            <span><i class="sort-key-pivot"></i>枢点</span><span><i class="sort-key-left"></i>已归入 ≤x</span>
            <span><i class="sort-key-right"></i>已归入 &gt;x</span><span><i class="sort-key-fixed"></i>已归位</span>
          </div>
          <p id="sort-pointers" class="graph-caption"></p>
        </section>
        <section class="panel lab-panel step-panel">
          <div class="lab-panel-heading"><h2>当前步骤</h2><span id="sort-phase" class="badge badge-accent"></span></div>
          <div id="lab-step" aria-live="polite"></div>
          ${teaching.markup()}
          <dl class="simulation-stats">
            <div><dt>元素比较</dt><dd id="sort-comparisons"></dd></div>
            <div><dt>异位交换</dt><dd id="sort-swaps"></dd></div>
            <div><dt>最大递归深度</dt><dd id="sort-depth"></dd></div>
          </dl>
          <p id="sort-swap-calls" class="muted simulation-caption"></p>
          <p id="sort-stack" class="graph-caption"></p>
        </section>
      </div>
      <div class="lab-grid lab-secondary">
        <section class="panel lab-panel">
          <div class="lab-panel-heading"><h2>划分记录</h2><span id="sort-part-count" class="badge"></span></div>
          <div class="table-scroll lab-table-scroll" id="sort-part-scroll" tabindex="0">
            <table class="lab-table sort-table"><thead><tr><th scope="col">层 / 区间</th><th scope="col">左侧 · 枢点 · 右侧</th>
            <th scope="col">两侧规模</th></tr></thead><tbody id="sort-parts"></tbody></table>
          </div>
        </section>
        <details class="panel lab-panel lab-code-panel">
          <summary>对应伪代码（算法 4.11 / 4.12）</summary>
          <pre class="lab-code" id="sort-code" tabindex="0"></pre>
        </details>
      </div>
      <details class="panel lab-panel lab-extra">
        <summary>划分怎样影响复杂度</summary>
        <p>长度为 m 的区间执行一次 split，固定比较 ${math.inline("m-1", "m−1")} 次。根调用记作第 1 层，深度统计包含遇到空区间或单元素时的终止调用。</p>
        <dl class="lab-complexity">
          <div><dt>两侧尽量平衡</dt><dd>${math.display("C(n)=C\\left(\\left\\lfloor\\frac{n-1}{2}\\right\\rfloor\\right)+C\\left(\\left\\lceil\\frac{n-1}{2}\\right\\rceil\\right)+n-1", "C(n) = C(⌊(n−1)/2⌋) + C(⌈(n−1)/2⌉) + n−1")}
            <p>每层总工作量最多线性，递归有 ${math.inline("\\Theta(\\log n)", "Θ(log n)")} 层。时间 ${math.inline("\\Theta(n\\log n)", "Θ(n log n)")}，递归栈 ${math.inline("\\Theta(\\log n)", "Θ(log n)")}。</p></dd></div>
          <div><dt>持续单边</dt><dd>${math.display("C(n)=C(n-1)+n-1", "C(n) = C(n−1) + n−1")}
            <p>每次只解决一个枢点，比较数累加为 ${math.inline("\\frac{n(n-1)}{2}", "n(n−1)/2")}。时间 ${math.inline("\\Theta(n^2)", "Θ(n²)")}，递归栈 ${math.inline("\\Theta(n)", "Θ(n)")}。首枢点遇到严格递增、严格递减或全相等时都会出现这条链。</p></dd></div>
        </dl>
        <p class="muted simulation-caption">教材 P114–115 的平衡分析以两段大小接近为前提。对照示例通过输入顺序让各子区间的首项得到接近平衡的划分，三组示例共用同一套 split。</p>
      </details>`;
    root.innerHTML = courseUi.markup("quicksort", workbench, advanced);

    const find = id => root.querySelector("#" + id);
    const input = find("sort-input");
    const summary = find("sort-range");
    const state = find("lab-step");
    const partScroll = find("sort-part-scroll");

    function renderArray(frame, current) {
      const scan = frame.scan;
      const part = frame.partition;
      find("sort-array").innerHTML = frame.array.length ? frame.array.map((number, index) => {
        const inside = current && index >= current.low && index <= current.high;
        let color = inside ? "cell-in-range" : "";
        if (inside && scan) {
          if (index === current.low) color = "cell-pivot";
          else if (index <= scan.boundary) color = "cell-leq";
          else if (index <= scan.scanned) color = "cell-greater";
        } else if (inside && part) {
          color = index < part.pivot ? "cell-leq" : index === part.pivot ? "cell-pivot" : "cell-greater";
        }
        if (frame.fixed.includes(index) && color !== "cell-pivot") color = "cell-fixed";
        const marks = [];
        if (scan && index === scan.i) marks.push("i");
        if (scan && index === scan.k) marks.push("k");
        if ((scan && index === current.low) || index === frame.pivot || index === part?.pivot) marks.push("x");
        const swapped = frame.exchanged?.includes(index);
        return `<li class="sort-cell ${color} ${swapped ? "cell-swapped" : ""} ${scan?.k === index ? "cell-scan" : ""}" data-index="${index}">
          <span class="sort-index">${index}</span><strong title="${escape(number)}">${escape(number)}</strong>
          <span class="sort-pointer">${marks.join(" · ")}</span></li>`;
      }).join("") : '<li class="muted">空数组 []</li>';
      find("sort-pointers").textContent = scan ? "i = " + scan.i + " · k = " + scan.k + " · x = " + scan.x :
        frame.kind === "pivot-swap" ? "枢点位置 i = " + frame.pivot :
          part ? "枢点位置 " + part.pivot + " · 左侧 " + part.left + " 项 · 右侧 " + part.right + " 项" : "";
    }

    function renderPartitions(frame) {
      find("sort-part-count").textContent = frame.partitionCount + " 次";
      find("sort-parts").innerHTML = run.partitions.slice(0, frame.partitionCount).map(part => {
        const active = part === frame.partition;
        return `<tr class="${active ? "state-active" : ""}">
          <td>第 ${part.depth} 层<br>${interval(part.low, part.high)}</td>
          <td><code>${escape(sequence(part.array.slice(part.low, part.pivot)))}</code>
            · <strong>${escape(part.x)}</strong> · <code>${escape(sequence(part.array.slice(part.pivot + 1, part.high + 1)))}</code></td>
          <td>${part.left} / ${part.right}</td></tr>`;
      }).join("") || '<tr><td colspan="3">执行完一次 split 后显示结果。</td></tr>';
      const active = partScroll.querySelector(".state-active");
      if (!frame.partitionCount) partScroll.scrollTop = 0;
      else if (active) {
        const row = active.getBoundingClientRect();
        const viewport = partScroll.getBoundingClientRect();
        if (row.bottom > viewport.bottom) partScroll.scrollTop += row.bottom - viewport.bottom;
        else if (row.top < viewport.top + 34) partScroll.scrollTop += row.top - viewport.top - 34;
      }
    }

    function render(index) {
      const frame = run.frames[index];
      const current = frame.stack.at(-1);
      const [title, description] = describe(frame);
      state.dataset.frameKind = frame.kind;
      state.innerHTML = `<div class="step-state">${escape(title)}</div><p>${escape(description)}</p>`;
      summary.textContent = current ? "第 " + current.depth + " 层 · " + interval(current.low, current.high) : "全数组";
      find("sort-phase").textContent = labels[frame.kind];
      find("sort-comparisons").textContent = frame.comparisons;
      find("sort-swaps").textContent = frame.swaps;
      find("sort-depth").textContent = frame.depth;
      find("sort-swap-calls").textContent = "swap 调用 " + frame.swapCalls + " 次，含同址的枢点归位。";
      find("sort-stack").textContent = frame.stack.length ?
        "递归栈 " + frame.stack.map(call => interval(call.low, call.high)).join(" › ") : "递归栈为空";
      renderArray(frame, current);
      renderPartitions(frame);
      playback.codeLines(find("sort-code"), code, line => codeStarts[frame.kind].some(prefix => line.trim().startsWith(prefix)));
      guide.update(run, index);
      course.update(run, index);
    }

    function setSample() {
      find("sort-sample").textContent = examples[selected]?.name || "自定义数据";
      for (const button of root.querySelectorAll("[data-example]")) {
        button.setAttribute("aria-pressed", String(Number(button.dataset.example) === selected));
      }
    }

    function showError(message = "") {
      const error = find("sort-status");
      error.textContent = message;
      error.hidden = !message;
      error.classList.toggle("invalid", Boolean(message));
      if (message) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    }

    const player = playback.mount(root, render, () => guide.reset());
    const guide = teaching.mount(root, "quicksort", player.pause);
    const course = courseUi.mount(root, "quicksort", player, guide);

    function apply(next, example) {
      const original = next.frames[0].array;
      const expected = [...original].sort((a, b) => a - b);
      if (expected.length !== next.array.length || expected.some((value, index) => value !== next.array[index])) {
        throw new Error("快排结果与独立排序校验不一致。");
      }
      course.clear();
      run = next;
      selected = example;
      setSample();
      showError();
      course.setNotice("");
      course.setExample('<p><strong>本次输入</strong> · ' + escape(examples[selected]?.name || "自定义数据") +
        ' <code>' + escape(sequence(original)) + '</code>。目标是按非降序排列。</p>');
      find("lab-teaching").hidden = false;
      player.load(run.frames.length);
      course.ready();
    }

    function clearDraft(message, tone = "") {
      run = null;
      selected = -1;
      player.clear();
      course.clear();
      course.setNotice(message, tone);
      course.setExample('<p class="muted">当前数组待应用。</p>');
      state.textContent = "等待已应用的数组。";
      delete state.dataset.frameKind;
      summary.textContent = "";
      find("sort-sample").textContent = "当前草稿";
      for (const button of root.querySelectorAll("[data-example]")) button.setAttribute("aria-pressed", "false");
      for (const id of ["sort-phase", "sort-array", "sort-pointers", "sort-parts", "sort-part-count", "sort-comparisons",
        "sort-swaps", "sort-depth", "sort-swap-calls", "sort-stack"]) find(id).textContent = "";
      find("lab-teaching").hidden = true;
      playback.codeLines(find("sort-code"), code, () => false);
    }

    find("sort-form").addEventListener("submit", event => {
      event.preventDefault();
      try {
        apply(engine.trace(engine.parse(input.value)), -1);
      } catch (error) {
        clearDraft(error.message, "invalid");
        showError(error.message);
      }
    });
    input.addEventListener("input", () => {
      clearDraft("数组已编辑，请应用后再演示。");
      showError();
    });
    function loadExample(index) {
      input.value = examples[index].data.join(", ");
      apply(examples[index].result, index);
    }
    for (const button of root.querySelectorAll("[data-example]")) {
      button.addEventListener("click", () => loadExample(Number(button.dataset.example)));
    }
    loadExample(3);
    return player.dispose;
  }

  globalThis.ReviewQuickLab = { mount };
}());
