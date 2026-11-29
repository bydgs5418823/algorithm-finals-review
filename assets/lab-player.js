(function () {
  "use strict";

  const speeds = { slow: 2000, normal: 950, fast: 275 };
  const escape = value => String(value).replace(/[&<>"']/g, char => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]
  ));

  function controls(editorLabel) {
    return `<div class="panel lab-playback" id="lab-playback">
      <div class="playback-row">
        <div class="playback-buttons" aria-label="推演控制">
          <button type="button" class="button button-small" id="lab-prev">上一帧</button>
          <button type="button" class="button button-small" id="lab-next">下一帧</button>
          <button type="button" class="button button-small button-primary" id="lab-play">自动播放</button>
          <button type="button" class="button button-small" id="lab-pause">暂停</button>
          <button type="button" class="button button-small" id="lab-reset">重置</button>
          <button type="button" class="button button-small" id="lab-last">跳到结果</button>
        </div>
        <div class="playback-settings">
          <label class="compact-field" for="lab-speed">速度
            <select id="lab-speed"><option value="slow">慢速</option><option value="normal" selected>标准</option><option value="fast">快速</option></select>
          </label>
          <label class="check-label" id="lab-question-settings" hidden><input id="lab-pause-questions" type="checkbox" checked>遇到预测题暂停</label>
          <button type="button" class="button button-small" id="lab-jump-question" hidden>查看预测题</button>
          <button type="button" class="button button-small" id="lab-edit">${escape(editorLabel)}</button>
        </div>
      </div>
      <div class="frame-control">
        <label for="lab-range" id="lab-frame">第 1 帧</label>
        <input type="range" id="lab-range" min="0" max="0" value="0">
      </div>
    </div>`;
  }

  function mount(root, onFrame, onReset) {
    const find = id => root.querySelector("#lab-" + id);
    const previous = find("prev");
    const next = find("next");
    const playButton = find("play");
    const pauseButton = find("pause");
    const resetButton = find("reset");
    const lastButton = find("last");
    const range = find("range");
    const frameLabel = find("frame");
    const speed = find("speed");
    const live = find("step");
    const events = new AbortController();
    let index = 0;
    let length = 0;
    let timer = null;

    function update() {
      previous.disabled = index === 0;
      next.disabled = index >= length - 1;
      playButton.disabled = timer !== null || length < 2;
      pauseButton.disabled = timer === null;
      resetButton.disabled = lastButton.disabled = length === 0;
      range.disabled = length < 2;
      range.max = String(Math.max(0, length - 1));
      range.value = String(index);
      frameLabel.textContent = length ? "第 " + (index + 1) + " / " + length + " 帧" : "等待可用数据";
      range.setAttribute("aria-valuetext", frameLabel.textContent);
      live.setAttribute("aria-live", timer === null ? "polite" : "off");
    }

    function stop() {
      clearInterval(timer);
      timer = null;
    }

    function show(target) {
      index = Math.max(0, Math.min(length - 1, target));
      if (index === length - 1) stop();
      update();
      if (length) onFrame(index);
    }

    function seek(target) {
      stop();
      show(target);
    }

    function pause() {
      stop();
      update();
    }

    function reset() {
      onReset?.();
      seek(0);
    }

    function play() {
      if (timer !== null || length < 2) return;
      if (index === length - 1) reset();
      timer = setInterval(() => show(index + 1), speeds[speed.value]);
      update();
    }

    function on(element, event, callback) {
      element.addEventListener(event, callback, { signal: events.signal });
    }

    on(previous, "click", () => seek(index - 1));
    on(next, "click", () => seek(index + 1));
    on(resetButton, "click", reset);
    on(lastButton, "click", () => seek(length - 1));
    on(playButton, "click", play);
    on(pauseButton, "click", pause);
    on(range, "input", () => seek(Number(range.value)));
    on(speed, "change", () => {
      if (timer !== null) {
        stop();
        play();
      }
    });
    on(find("edit"), "click", () => {
      const editor = find("editor");
      const advanced = editor.closest("details");
      if (advanced) advanced.open = true;
      editor.scrollIntoView({ block: "start" });
      editor.focus({ preventScroll: true });
    });
    on(find("jump-question"), "click", () => {
      pause();
      const question = find("prediction");
      question.scrollIntoView({ block: "center" });
      find("prediction-worked").focus({ preventScroll: true });
    });

    return {
      load(count) {
        length = count;
        reset();
      },
      clear() {
        length = 0;
        reset();
      },
      seek,
      pause,
      jumpToResult() { seek(length - 1); },
      dispose() {
        stop();
        events.abort();
      }
    };
  }

  const codeViews = new WeakMap();

  function scrollActiveCode(element) {
    const current = codeViews.get(element)?.current[0];
    if (!current || !element.getClientRects().length) return;
    const line = current.getBoundingClientRect();
    const viewport = element.getBoundingClientRect();
    if (line.top < viewport.top) element.scrollTop += line.top - viewport.top - 6;
    else if (line.bottom > viewport.bottom) element.scrollTop += line.bottom - viewport.bottom + 6;
  }

  function codeLines(element, lines, active) {
    let view = codeViews.get(element);
    if (!view) element.closest("details")?.addEventListener("toggle", () => scrollActiveCode(element));
    if (view?.lines !== lines) {
      element.innerHTML = lines.map((line, index) => `<span class="code-line"><span class="line-number"
        aria-hidden="true">${index + 1}</span><code>${escape(line)}</code></span>`).join("");
      view = { lines, children: [...element.children], current: [] };
      codeViews.set(element, view);
    }
    const next = view.children.filter((_, index) => active(lines[index], index));
    if (next.length === view.current.length && next.every((row, index) => row === view.current[index])) return;
    for (const row of view.current) row.classList.remove("code-active");
    for (const row of next) row.classList.add("code-active");
    view.current = next;
    if (element.closest("details")?.open !== false) scrollActiveCode(element);
  }

  globalThis.ReviewLabPlayer = { escape, controls, mount, codeLines };
}());
