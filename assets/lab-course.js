(function () {
  "use strict";

  const courses = globalThis.ReviewLabCurriculum;
  const model = globalThis.ReviewLabTeaching;
  const math = globalThis.ReviewMath;
  const { escape } = globalThis.ReviewLabPlayer;
  const labels = ["题目与任务", "算法思想", "入门示例", "逐步演示", "参与式推演", "考试总结"];

  function action(step, label, attributes = "") {
    return `<button type="button" class="button button-primary" data-course-step="${step}" ${attributes}>${label}</button>`;
  }

  function markup(kind, workbench, advanced, problem = "") {
    const item = courses[kind];
    const exam = item.exam;
    return `<div class="lab-course">
      <nav aria-label="实验学习步骤" class="lab-course-nav">
        <ol>${labels.map((label, i) => `<li><button type="button" class="button button-small" data-course-step="${i + 1}"
          ${i === 0 ? 'aria-current="step"' : ""}><span>${i + 1}</span>${label}</button></li>`).join("")}</ol>
      </nav>
      <div class="panel lab-course-panel">
        <section data-course-panel="1" aria-labelledby="lab-course-title-1">
          <h2 tabindex="-1" id="lab-course-title-1">题目与任务</h2><p class="lab-course-lead">${escape(item.story)}</p>
          <dl class="course-facts"><div><dt>已知条件</dt><dd>${escape(item.input)}</dd></div>
            <div><dt>求解目标</dt><dd>${escape(item.goal)}</dd></div>
            <div><dt>答案形式</dt><dd>${escape(item.output)}</dd></div></dl>
          ${problem}
          <div class="lab-course-actions">${action(2, "理解算法思想")}</div>
        </section>
        <section data-course-panel="2" hidden aria-labelledby="lab-course-title-2">
          <h2 tabindex="-1" id="lab-course-title-2">算法思想</h2>
          <h3>直接怎么做</h3><p>${escape(item.direct)}</p>
          <h3>可以少做什么</h3><p>${escape(item.insight)}</p><p>${escape(item.trick)}</p>
          <div class="lab-course-actions">${action(3, "看一个入门示例")}</div>
        </section>
        <section data-course-panel="3" hidden aria-labelledby="lab-course-title-3">
          <h2 tabindex="-1" id="lab-course-title-3">入门示例</h2>
          <p class="course-worked">${escape(item.worked)}</p>
          <div id="lab-example-preview"></div>
          <div class="lab-course-actions">${action(4, "开始逐步演示", 'id="lab-course-start"')}</div>
        </section>
        <section data-course-panel="4" hidden aria-labelledby="lab-course-title-4">
          <h2 tabindex="-1" id="lab-course-title-4">逐步演示</h2>
          <p>${escape(item.observation)}</p>
          <div class="lab-course-actions">${action(5, "试着预测下一步")}</div>
        </section>
        <section data-course-panel="5" hidden aria-labelledby="lab-course-title-5">
          <h2 tabindex="-1" id="lab-course-title-5">参与式推演</h2><p>${escape(item.practice)}</p>
          <div class="lab-course-actions"><button type="button" id="lab-find-question" class="button">到预测题</button></div>
          <p id="lab-questions-status" class="muted" role="status"></p>
        </section>
        <section data-course-panel="6" hidden aria-labelledby="lab-course-title-6">
          <h2 tabindex="-1" id="lab-course-title-6">考试总结</h2>
          <div id="lab-summary-pending"><p>演示到最后一帧即可查看本例结果和考试要点。</p>
            <button id="lab-show-result" class="button" type="button" disabled>跳到结果并总结</button></div>
          <div id="lab-summary" hidden>
            <h3>本例结果</h3><ol id="lab-summary-result"></ol>
            <h3>核心思想与关键式</h3><p>${escape(exam.idea)}</p>${math.display(exam.formula)}
            ${exam.code ? `<details class="lab-guide-details"><summary>核心伪代码</summary><pre><code>${escape(exam.code)}</code></pre></details>` : ""}
            <dl class="course-facts"><div><dt>关键步骤</dt><dd>${escape(exam.steps)}</dd></div>
              <div><dt>复杂度</dt><dd>${escape(exam.complexity)}</dd></div>
              <div><dt>常见易错点</dt><dd>${escape(exam.mistake)}</dd></div>
              <div><dt>书面作答</dt><dd>${escape(exam.writing)}</dd></div></dl>
            <div class="lab-course-actions">${action(4, "回到演示")}</div>
          </div>
        </section>
      </div>
      <div class="lab-course-notice" id="lab-course-notice" role="status" hidden></div>
      <div id="lab-workbench" hidden>
        ${workbench}
        <div class="lab-course-actions">${action(6, "查看考试总结", 'id="lab-to-summary" hidden')}</div>
      </div>
      <details class="panel lab-advanced" id="lab-advanced" hidden>
        <summary>高级实验与自定义输入</summary>
        <div class="lab-course-actions">${action(4, "打开逐步演示")}</div>
        ${advanced}
      </details>
    </div>`;
  }

  function mount(root, kind, player, guide) {
    const find = id => root.querySelector("#lab-" + id);
    const pages = [...root.querySelectorAll("[data-course-panel]")];
    const nav = [...root.querySelectorAll("nav.lab-course-nav [data-course-step]")];
    const summary = find("summary");
    const pending = find("summary-pending");
    const resultButton = find("show-result");
    const startButton = find("course-start");
    const toSummary = find("to-summary");
    const nextQuestion = find("find-question");
    const questionStatus = find("questions-status");

    function refreshQuestions() {
      nextQuestion.disabled = !guide.hasQuestions();
      questionStatus.textContent = nextQuestion.disabled ? "此输入没有安排预测点，可继续观察演示。" : "";
    }

    function show(step) {
      player.pause();
      for (const panel of pages) panel.hidden = Number(panel.dataset.coursePanel) !== step;
      for (const button of nav) {
        if (Number(button.dataset.courseStep) === step) button.setAttribute("aria-current", "step");
        else button.removeAttribute("aria-current");
      }
      find("workbench").hidden = step !== 4 && step !== 5;
      find("advanced").hidden = step < 3 || step === 6;
      guide.setPredicting(step === 5);
      refreshQuestions();
      const title = find("course-title-" + step);
      title.focus({ preventScroll: true });
      title.scrollIntoView({ block: "nearest" });
    }

    root.addEventListener("click", event => {
      const button = event.target.closest("[data-course-step]");
      if (button) show(Number(button.dataset.courseStep));
    });
    nextQuestion.addEventListener("click", () => {
      if (!guide.jumpToQuestion(player.seek)) questionStatus.textContent = "本轮预测已答完，可以回退重看，或重置后再试。";
      else {
        const worked = find("prediction-worked");
        worked.scrollIntoView({ block: "center" });
        worked.focus({ preventScroll: true });
      }
    });
    resultButton.addEventListener("click", player.jumpToResult);

    return {
      show,
      clear() {
        summary.hidden = true;
        pending.hidden = false;
        toSummary.hidden = true;
        find("summary-result").replaceChildren();
        resultButton.disabled = startButton.disabled = true;
        refreshQuestions();
      },
      setExample(html) {
        find("example-preview").innerHTML = html;
      },
      setNotice(message, tone = "") {
        const notice = find("course-notice");
        notice.className = "lab-course-notice" + (tone ? " " + tone : "");
        notice.textContent = message;
        notice.hidden = !message;
      },
      ready() {
        resultButton.disabled = startButton.disabled = false;
        refreshQuestions();
      },
      update(run, index) {
        if (run.frames[index].kind !== "done" || !summary.hidden) return;
        const extra = globalThis.ReviewStudyLabSteps?.[kind];
        const recap = extra ? extra.recap(run) : model.recap(kind, run);
        find("summary-result").innerHTML = recap.map(line => "<li>" + escape(line) + "</li>").join("");
        summary.hidden = false;
        pending.hidden = true;
        toSummary.hidden = false;
      }
    };
  }

  globalThis.ReviewLabCourse = { markup, mount };
}());
