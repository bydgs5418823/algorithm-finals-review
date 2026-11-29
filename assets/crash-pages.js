(function () {
  "use strict";

  const curriculum = globalThis.ReviewCrashBank;
  const core = globalThis.ReviewCrashCore;
  const math = globalThis.ReviewMath;
  const model = globalThis.ReviewModel;
  const study = model.studyHref;
  const course = id => study(id, "crash");
  const practice = (id, question) => "#practice/" + id + (question ? "/" + question : "");

  function create({ db, store, root, escape, rich, header, badge, warning, render, storageLabel, labLink }) {
    const bank = curriculum.make(db);
    const sessions = new Map();

    function progress(id, learned, active) {
      if (store.get("topics", id).level === "mastered") return ["已掌握", "badge-success"];
      if (store.crash().lessons[id]?.decision === "pending") return ["待巩固", "badge-accent"];
      if (learned.has(id)) return ["已完成学习", "badge-success"];
      if (active === id) return ["正在学习", "badge-accent"];
      if (store.hasVisited(id)) return ["已进入", ""];
      return ["尚未进入", ""];
    }

    function home() {
      const learned = store.studiedTopics();
      const last = store.lastTopic("crash");
      const pending = store.crash().lessons[last]?.decision === "pending";
      const next = model.resumeStudy(curriculum.order, learned, last, pending);
      const target = db.topicById[next];
      const active = last && !learned.has(last) ? last : null;
      const entered = curriculum.order.filter(id => id !== active && !learned.has(id) && store.hasVisited(id)).length;
      const total = curriculum.order.length;
      const remaining = total - learned.size - entered - Number(Boolean(active));
      return `<section class="study-hero crash-hero">
        <div class="hero-copy">
          <p class="hero-tag">算法分析与设计 · <time datetime="2026-12-02">2026 年 12 月 2 日考试</time></p>
          <h1 tabindex="-1" id="page-title">期末速成</h1>
          <p>${target ? "第 " + model.studyStep(curriculum.order, next).number + " / " + total + " 课 · " +
            escape(target.title) + " · 预计 " + curriculum.estimate(target) + " 分钟" :
            "速成路线已完成。可以回顾薄弱点，再做老师指定的题目。"}</p>
          <div class="hero-actions">
            <a class="button button-light" id="crash-start" href="${target ? course(next) : "#crash/summary"}">
              ${!target ? "查看速成总结" : !last && next === curriculum.order[0] ? "开始第一课" : "继续学习"}</a>
            <a class="button button-hero-outline" href="#study">完整章节与讲义</a>
            <a class="button button-hero-outline" href="#papers">历年真题</a>
          </div>
        </div>
        <aside class="hero-progress" aria-label="速成学习进度">
          <span>已完成学习</span><strong>${learned.size}<small> / ${total}</small></strong>
          <progress value="${learned.size}" max="${total}" aria-label="速成路线已完成课程"></progress>
          <p class="crash-hero-count">正在学习 ${active ? 1 : 0} · 已进入 ${entered} · 尚未进入 ${remaining}</p>
        </aside>
      </section>
      <section class="crash-roadmap" aria-labelledby="crash-roadmap-title">
        <div class="section-heading"><div><h2 id="crash-roadmap-title">学习路线</h2>
        <p class="muted">先打基础，再练分治、图算法、动态规划和回溯的卷面过程。星标仍按老师要求学习。时长为估计，已学习的课会在推荐中跳过。</p></div>
        <a class="button" href="#practice">速成练习题库</a></div>
        ${curriculum.units.map(unit => {
          const done = unit.topics.filter(id => learned.has(id)).length;
          const minutes = unit.topics.reduce((sum, id) => sum + curriculum.estimate(db.topicById[id]), 0);
          return `<details class="panel crash-unit" ${unit.topics.includes(next) ? "open" : ""}>
            <summary><strong>${escape(unit.title)}</strong><span>${done}/${unit.topics.length} 已学 · 约 ${minutes} 分钟</span></summary>
            <ol>${unit.topics.map(id => {
              const item = db.topicById[id];
              const [label, tone] = progress(id, learned, active);
              const experiment = labLink(item, true, "crash");
              return `<li${experiment ? ' class="crash-has-lab"' : ""}><a href="${course(id)}" class="${id === next ? "crash-next-topic" : ""}">
                <span>${escape(item.title)}${item.featured ? " ★★★★" : item.starred ? " ★" : ""}</span>
                <small>约 ${curriculum.estimate(item)} 分钟</small>${badge(label, tone)}
              </a>${experiment}</li>`;
            }).join("")}</ol>
          </details>`;
        }).join("")}
      </section>`;
    }

    function summary() {
      const learned = store.studiedTopics();
      const remaining = curriculum.order.filter(id => !learned.has(id));
      const pending = curriculum.order.filter(id => store.crash().lessons[id]?.decision === "pending");
      const mastered = curriculum.order.filter(id => store.get("topics", id).level === "mastered").length;
      const target = db.topicById[remaining[0] || pending[0]];
      const title = remaining.length ? "速成路线进度" : "速成路线已完成";
      return header(title, "已完成学习 " + learned.size + " / " + curriculum.order.length + " 课 · 已掌握 " + mastered) +
        `<section class="panel paper" id="crash-summary"><h2>接下来</h2>
          <p>${remaining.length ? "还有 " + remaining.length + " 课未完成。可以从最早跳过的一课接上。" :
            "按指定题练书面作答，再复习自己标记的薄弱点。"}</p>
          ${pending.length ? '<p class="muted">尚有 ' + pending.length + ' 道本课巩固题，可回到对应课程继续。</p>' : ""}
          <div class="crash-actions"><a class="button button-primary" id="crash-summary-next"
            href="${target ? course(target.id) : "#exercises"}">${target ?
              (remaining.length ? "补学" : "继续巩固") + "《" + escape(target.title) + "》" : "去做指定习题"}</a>
            <a class="button" href="#practice">速成练习题库</a><a class="button" href="#review">智能复习</a>
            <a href="#crash">返回速成路线</a></div>
        </section>`;
    }

    const panelId = (context, owner, item) => "crash-" + context + "-" + (owner || item.id);
    function session(context, owner, item) {
      const key = panelId(context, owner, item) + "/" + item.id;
      if (!sessions.has(key)) sessions.set(key, { hints: 0, result: null, open: false, error: "" });
      return sessions.get(key);
    }

    function questionBody(item, context, owner) {
      const saved = session(context, owner, item);
      const draft = store.practiceDraft(core.draftKey(context, item.id, owner));
      const id = panelId(context, owner, item);
      const closed = context === "review" && store.crash().lessons[owner]?.decision === "correct";
      const attempt = closed && saved.result?.correct !== true ? null : saved.result;
      const rationale = saved.open || attempt;
      const locked = closed || Boolean(attempt);
      const tried = attempt?.correct === undefined ? "" : attempt.correct ?
        "这一步判断正确。" : "你的" + (item.kind === "choice" ? "选择" : "结果") + "是「" +
          escape(attempt.answer) + "」。请先核对。" + rich(item.hints[1]);
      const controls = closed && !attempt ? "" : item.kind === "choice" ? `<div class="crash-options">${item.options.map((option, i) =>
        `<label><input name="answer" type="radio" value="${i}" ${draft === String(i) ? "checked" : ""} ${locked ? "disabled" : ""}>
          <span>${rich(option)}</span></label>`).join("")}</div>` :
        item.kind === "number" ? `<label class="crash-answer"><span>你的答案</span><input type="text" name="answer"
          inputmode="text" maxlength="56" autocomplete="off" value="${escape(draft)}" ${locked ? "disabled" : ""}
          aria-describedby="${id}-format"></label><p class="muted" id="${id}-format">可填整数、小数或分数。</p>` :
        `<label class="crash-answer"><span>写出你的思路</span><textarea name="answer" rows="3"
          maxlength="4000">${escape(draft)}</textarea></label>`;
      const response = rationale ? `<div tabindex="-1" class="crash-explanation" data-quiz-feedback>
        ${attempt ? '<p class="crash-result ' + (attempt.correct ? "correct" : "wrong") + '">' + tried + "</p>" : ""}
        <p><strong>${item.kind === "self" ? "参考写法" : "参考答案"}</strong> · ${rich(item.answer)}</p>
        <ol>${item.steps.map(step => "<li>" + rich(step) + "</li>").join("")}</ol>
        <p><a href="${study(item.topic)}">回看知识点 · ${escape(db.topicById[item.topic].title)}</a></p>
        ${item.kind === "self" ? `<div class="crash-actions">
          <button type="button" class="button button-small" data-crash-quiz="understood">我能说清</button>
          <button type="button" class="button button-small" data-crash-quiz="review">还需回顾</button>
          <span class="muted" role="status">${saved.self ? saved.self === "understood" ? "已记录自评，能说清。" : "已记录自评，还需回顾。" : ""}</span>
        </div>` : ""}
      </div>` : "";
      return `<form class="crash-question" data-crash-question="${item.id}" data-quiz-context="${context}" data-quiz-owner="${owner || ""}">
        <div class="crash-quiz-meta">速成练习 · ${curriculum.typeLabels[item.kind]} · ${item.difficulty}</div>
        <fieldset><legend>${rich(item.prompt)}</legend>${controls}</fieldset>
        ${saved.hints ? '<ol class="crash-hints" tabindex="-1">' + item.hints.slice(0, saved.hints)
          .map((hint, i) => "<li><strong>提示 " + (i + 1) + "</strong> · " + rich(hint) + "</li>").join("") + "</ol>" : ""}
        ${saved.error ? '<p tabindex="-1" class="crash-result wrong" data-quiz-error>' + escape(saved.error) + "</p>" : ""}
        <div class="crash-actions">
          ${item.kind !== "self" && !closed && !attempt ? '<button type="submit" class="button' +
            (context === "entry" ? "" : " button-primary") + '">核对答案</button>' : ""}
          ${attempt && !closed || item.kind === "self" && rationale ? '<button type="button" class="button" data-crash-quiz="retry">再试一次</button>' : ""}
          ${!closed && !rationale && saved.hints < item.hints.length ?
            '<button type="button" class="button" data-crash-quiz="hint">查看提示 ' + (saved.hints + 1) + "</button>" : ""}
          ${!rationale ? '<button type="button" class="button" data-crash-quiz="solution">' +
            (item.kind === "self" ? "看参考步骤并自评" : "查看解析") + "</button>" : ""}
        </div>${response}
      </form>`;
    }

    const panel = (item, context, owner) => `<div class="crash-quiz" id="${panelId(context, owner, item)}">
      ${questionBody(item, context, owner)}</div>`;

    function lessonExercise(topic) {
      const intro = bank.byTopic[topic.id][0];
      return `<section class="crash-lesson-section" aria-labelledby="crash-entry-heading">
        <h3 id="crash-entry-heading">自己试一题</h3>
        ${panel(intro, "entry")}
      </section>`;
    }

    function consolidation(topic, current, learned) {
      if (!current) return "";
      const selected = bank.byId[current.question];
      const eligible = selected && learned.has(selected.topic);
      return `<p id="crash-review-state" class="muted">${current.decision === "correct" ? "本次巩固已完成。" :
        current.decision === "skipped" ? "已完成本课。本次巩固已跳过。" :
        eligible ? "已完成本课。回顾一题「" + escape(db.topicById[selected.topic].title) + "」。" :
          "当前找不到本次巩固题，可以跳过继续。"}</p>
        ${eligible && current.decision !== "skipped" ? panel(selected, "review", topic.id) : ""}`;
    }

    function bankPage(route) {
      const topic = route.item || db.topicById[curriculum.next(store.studiedTopics()) || curriculum.order[0]];
      const entries = bank.byTopic[topic.id];
      const item = entries.find(question => question.id === route.questionId) || entries[0];
      const originals = bank.original[topic.id] || [];
      return header("速成练习题库",
        "按知识点练理解、计算或书面作答。下方题目是辅助练习，老师指定题在原题库。", '<a class="button" href="#exercises">去指定习题</a>') +
        `<div class="reader-layout">
          <aside class="panel section-rail crash-bank-rail"><div class="rail-top">
            <label for="crash-bank-topic">选择知识点</label>
            <select id="crash-bank-topic">${curriculum.units.map(unit =>
              '<optgroup label="' + escape(unit.title) + '">' + unit.topics.map(id =>
                '<option value="' + id + '"' + (id === topic.id ? " selected" : "") + ">" + escape(db.topicById[id].title) +
                (bank.priority.has(id) ? " · 重点练习" : "") + "</option>").join("") + "</optgroup>").join("")}</select>
          </div><nav class="rail-list" aria-label="本课练习">
            ${entries.map((question, i) => '<a class="rail-item crash-bank-item" href="' + practice(topic.id, question.id) + '"' +
              (question.id === item.id ? ' aria-current="page"' : "") + '><strong>' +
              (question.tier === "starter" ? "入门题" : "变式 " + i) + "</strong><span>" +
              curriculum.typeLabels[question.kind] + "</span></a>").join("")}</nav></aside>
          <section class="panel paper crash-bank-paper">
            <p class="eyebrow">${curriculum.tierLabels[item.tier]} · ${item.id}</p>
            <h2>${escape(topic.title)}</h2>
            <p class="muted">知识点 ${topic.id} · <a href="${study(topic.id)}">查看讲解、教材与课件出处</a></p>
            ${warning(topic.issues)}
            ${panel(item, "bank")}
            ${originals.length ? `<details class="crash-originals"><summary>与本课关联的老师指定题</summary><ul>
              ${originals.map(exercise => '<li><a href="#exercises/' + exercise.id + '">' + exercise.id + " · " +
                escape(exercise.title) + "</a></li>").join("")}</ul></details>` : ""}
          </section>
        </div>`;
    }

    function quiz(form) {
      const item = bank.byId[form.dataset.crashQuestion];
      const context = form.dataset.quizContext;
      const owner = form.dataset.quizOwner || null;
      return { item, context, owner, state: session(context, owner, item), key: core.draftKey(context, item.id, owner) };
    }

    function input(field) {
      const form = field.name === "answer" && field.closest("[data-crash-question]");
      if (!form) return false;
      store.savePracticeDraft(quiz(form).key, field.value);
      storageLabel();
      return true;
    }

    function redraw(data, target) {
      const element = root.querySelector("#" + panelId(data.context, data.owner, data.item));
      if (!element) return;
      element.innerHTML = questionBody(data.item, data.context, data.owner);
      math.render(element);
      if (target) element.querySelector(target)?.focus();
      storageLabel();
    }

    function submit(event) {
      const form = event.target;
      if (!form.matches("[data-crash-question]")) return false;
      event.preventDefault();
      const data = quiz(form);
      const { item, context, owner, state } = data;
      const answer = new FormData(form).get("answer") ?? "";
      if (form.querySelector("[name=answer]:enabled")) store.savePracticeDraft(data.key, answer);
      if (item.kind === "self") {
        state.open = true;
        redraw(data, "[data-quiz-feedback]");
        return true;
      }
      const result = core.grade(item, answer);
      state.error = result.error || "";
      if (!result.error && store.recordPractice(item.id, result.correct ? "correct" : "wrong", owner)) {
        state.result = result;
        if (context === "review" && result.correct) render();
      }
      redraw(data, result.error ? "[data-quiz-error]" : "[data-quiz-feedback]");
      return true;
    }

    function click(button) {
      const control = button.dataset.crashQuiz;
      const form = control && button.closest("[data-crash-question]");
      if (!form) return false;
      const data = quiz(form);
      const { item, state } = data;
      state.error = "";
      if (control === "hint") state.hints = Math.min(item.hints.length, state.hints + 1);
      else if (control === "solution") state.open = true;
      else if (control === "retry") {
        store.savePracticeDraft(data.key, "");
        Object.assign(state, { result: null, open: false, self: null });
      } else if (item.kind === "self" && ["understood", "review"].includes(control)) {
        store.recordPractice(item.id, control);
        state.self = control;
      }
      const focus = control === "hint" ? ".crash-hints" : control === "retry" ? "[name=answer]" : "[data-quiz-feedback]";
      redraw(data, focus);
      return true;
    }

    return { home, summary, bankPage, lessonExercise, consolidation, submit, click, input,
      complete: id => store.completeLesson(id, bank.questions),
      hasVariants: id => bank.byTopic[id].length > 1 };
  }

  globalThis.ReviewCrashPages = { create };
}());
