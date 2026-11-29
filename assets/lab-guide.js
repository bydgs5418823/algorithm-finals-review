(function () {
  "use strict";

  const model = globalThis.ReviewLabTeaching;
  const math = globalThis.ReviewMath;
  const { escape } = globalThis.ReviewLabPlayer;

  function markup() {
    return `<div class="lab-teaching" id="lab-teaching">
      <p id="lab-effect" class="muted" hidden></p>
      <section id="lab-prediction" class="lab-prediction" aria-labelledby="lab-prediction-title" hidden>
        <h3 id="lab-prediction-title">先预测一步</h3>
        <p id="lab-prediction-worked" class="course-worked" tabindex="-1"></p>
        <p id="lab-prediction-prompt"></p>
        <div id="lab-prediction-choices" class="lab-prediction-choices"></div>
        <div class="lab-prediction-choices">
          <button type="button" class="button button-small" id="lab-try-prediction">我来判断</button>
          <button type="button" class="button button-small" data-prediction-answer="-1" id="lab-skip-prediction">先跳过</button>
        </div>
        <p id="lab-prediction-feedback" tabindex="-1" role="status" hidden></p>
        <button type="button" class="button button-small" id="lab-after-prediction" hidden>查看下一帧</button>
      </section>
      <details id="lab-why" class="lab-guide-details">
        <summary>为什么这样做</summary><p></p>
      </details>
      <details id="lab-variables" class="lab-guide-details">
        <summary>符号是什么意思</summary><dl></dl>
      </details>
      <details id="lab-rule-details" class="lab-guide-details">
        <summary>对应公式</summary><div id="lab-rule" class="lab-rule"></div>
      </details>
    </div>`;
  }

  function mount(root, kind, pause) {
    const find = id => root.querySelector("#lab-" + id);
    const equation = find("rule");
    const formulaPanel = find("rule-details");
    const why = find("why").querySelector("p");
    const effect = find("effect");
    const variables = find("variables").querySelector("dl");
    const prediction = find("prediction");
    const prompt = find("prediction-prompt");
    const worked = find("prediction-worked");
    const options = find("prediction-choices");
    const tryButton = find("try-prediction");
    const skipButton = find("skip-prediction");
    const feedback = find("prediction-feedback");
    const pauseQuestions = find("pause-questions");
    const jumpQuestion = find("jump-question");
    const afterPrediction = find("after-prediction");
    const currentStep = find("step");
    currentStep.tabIndex = -1;
    let current = null;
    let plan = new Map();
    let index = 0;
    let predicting = false;
    const responses = new Map();
    const opened = new Set();

    variables.innerHTML = model.variables[kind].map(([id, tex, meaning]) => `<div data-variable="${id}">
      <dt>${math.inline(tex)}<span class="sr-only lab-variable-current" hidden>当前关注</span></dt>
      <dd>${escape(meaning)}</dd></div>`).join("");
    math.render(variables);

    function showQuestion() {
      const item = predicting ? plan.get(index) : null;
      prediction.hidden = !item;
      jumpQuestion.hidden = !item || responses.has(index);
      if (!item) return;
      prompt.textContent = item.prompt;
      worked.textContent = "相似示范。 " + item.worked;
      const selected = responses.get(index);
      const answered = selected !== undefined;
      options.hidden = !(opened.has(index) || answered);
      tryButton.hidden = !options.hidden;
      skipButton.hidden = answered;
      options.innerHTML = options.hidden ? "" : item.options.map((label, i) => {
        const state = !answered ? "" : i === item.correct ? "correct" : i === selected ? "incorrect" : "";
        return `<button type="button" class="button button-small" data-prediction-answer="${i}"
          data-result="${state}" aria-disabled="${answered}">${escape(label)}</button>`;
      }).join("");
      feedback.hidden = !answered;
      afterPrediction.hidden = !answered;
      const result = !answered ? "" : selected === -1 ? "skipped" : selected === item.correct ? "correct" : "incorrect";
      feedback.dataset.result = result;
      const lead = { correct: "判断正确。", incorrect: "你选了“" + item.options[selected] + "”。这一步应选",
        skipped: "来看这一步的判断。" }[result];
      feedback.textContent = answered ? lead + " “" + item.options[item.correct] + "”。" + item.reason : "";
    }

    tryButton.addEventListener("click", () => {
      if (!predicting || !plan.has(index)) return;
      pause();
      opened.add(index);
      showQuestion();
      options.querySelector("button")?.focus();
    });
    prediction.addEventListener("click", event => {
      const button = event.target.closest("[data-prediction-answer]");
      const item = plan?.get(index);
      if (!predicting || !button || !item || responses.has(index)) return;
      const choice = Number(button.dataset.predictionAnswer);
      if (choice >= 0 && !opened.has(index)) return;
      pause();
      responses.set(index, choice);
      showQuestion();
      feedback.focus({ preventScroll: true });
    });
    afterPrediction.addEventListener("click", () => {
      find("next").click();
      currentStep.focus();
    });

    function reset() {
      current = null;
      plan = new Map();
      responses.clear();
      opened.clear();
      prompt.textContent = worked.textContent = feedback.textContent = "";
      options.replaceChildren();
      equation.replaceChildren();
      delete equation.dataset.formula;
      delete equation.dataset.rendered;
      showQuestion();
    }

    function renderFormula() {
      if (!formulaPanel.open || equation.dataset.rendered === equation.dataset.formula) return;
      equation.dataset.rendered = equation.dataset.formula;
      equation.innerHTML = equation.dataset.formula ? math.display(equation.dataset.formula) : "";
      math.render(equation);
    }
    formulaPanel.addEventListener("toggle", renderFormula);

    function update(run, frameIndex) {
      if (run !== current) {
        reset();
        current = run;
        plan = model.plans[kind](run);
      }
      index = frameIndex;
      const step = model.steps[kind](run, index);
      equation.dataset.formula = step.formula;
      renderFormula();
      why.textContent = step.why;
      effect.textContent = model.effects[kind][run.frames[index].kind] || "";
      effect.hidden = !effect.textContent;
      for (const item of variables.children) {
        const active = step.active.includes(item.dataset.variable);
        item.classList.toggle("is-current", active);
        item.querySelector(".lab-variable-current").hidden = !active;
      }
      showQuestion();
      if (predicting && plan.has(index) && !responses.has(index) && pauseQuestions.checked) pause();
    }

    return {
      update, reset,
      setPredicting(enabled) {
        predicting = enabled;
        find("question-settings").hidden = !enabled;
        showQuestion();
      },
      hasQuestions: () => plan.size > 0,
      jumpToQuestion(seek) {
        const pending = [...plan.keys()].filter(key => !responses.has(key)).sort((a, b) => a - b);
        const target = pending.find(key => key >= index) ?? pending[0];
        if (target === undefined) return false;
        seek(target);
        return true;
      }
    };
  }

  globalThis.ReviewLabGuide = { markup, mount };
}());
