(function () {
  "use strict";

  const learning = globalThis.ReviewLearning;
  const chapterName = number => "第 " + number + " 章";
  const scopeName = chapter => chapter ? chapterName(chapter) : "全范围";
  const sourceNames = { practice: "日常自评", review: "队列复习", exam: "模拟考试" };
  const formatTime = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" });
  const examHref = (id, index = 0) => "#exam/" + id + "/" + (index + 1);

  function create(ui) {
    const { db, store, status, root, escape, header, empty, badge, progressBar, warning,
      starFields, starSolution, solutionBody, relatedTopics, go, render, showToast, storageLabel } = ui;
    let historyLimit = 30;

    function reviewTools(group, id, reviewing, showReturn = true) {
      const key = learning.keyFor(group, id);
      const choice = store.learning().choices[key]?.mode;
      const action = choice === "pin" || (reviewing && choice !== "removed") ? "removed" : "pin";
      return `<div class="review-tools">
        <button type="button" class="button button-small" data-queue-key="${key}" data-queue-mode="${action}">${action === "pin" ? "加入今日复习" : "移出复习队列"}</button>
        ${reviewing && showReturn ? '<a href="#review">返回复习队列</a><span class="muted">在下方自评即可记录本次复习。</span>' : ""}
      </div>`;
    }

    function reviewRow(task, upcoming = false) {
      const reasons = [status[task.group][task.level]];
      if (task.pinned) reasons.push("手动加入");
      if (task.featured) reasons.push("四星重点");
      else if (task.starred) reasons.push("星标");
      if (task.association) reasons.push("关联错题 " + task.association);
      if (task.failures) reasons.push("最近自评中 " + task.failures + " 次待巩固");
      return `<li class="learning-row" data-review-task="${task.key}"><div>
        <span class="eyebrow">${chapterName(task.chapter)} · ${task.kind} · ${task.id}</span>
        <h3><a href="${task.href}/review">${escape(task.title)}</a></h3>
        <p class="muted">${escape(reasons.join(" · "))}${upcoming ? " · 预计 " + task.due : ""}</p>
      </div><div class="record-actions">
        <a class="button button-small" href="${task.href}/review">复习</a>
        <button type="button" class="button button-small" data-queue-mode="removed" data-queue-key="${task.key}" aria-label="移出 ${escape(task.title)}">移出</button>
      </div></li>`;
    }

    function rules() {
      return `<details class="panel learning-panel learning-rules"><summary>复习排序与间隔</summary>
        <p>手动加入的排在前面。其余按自评状态排序，星标、关联错题、最近三次自评中的薄弱记录和逾期天数会提高优先级。</p>
        <p>日常或模拟自评为「不会」「部分掌握」的条目当天到期。通过队列复习后，待复习或不会隔 1 天，部分掌握隔 2 天，已学习隔 3 天，已掌握隔 7 天，连续两次掌握隔 14 天。</p>
        <p>每日目标按本地日期统计，同一条目每天计一次。在讲义、习题或星标页可手动加入。移出的条目可手动恢复，新的薄弱自评也会将它恢复到推荐。</p>
      </details>`;
    }

    function reviewPage(route) {
      const queue = learning.recommend(db, store);
      const { due, later, removed, completed, goal, events } = queue;
      const tabs = [["queue", "今日队列", "#review"], ["history", "复习历史", "#review/history"],
        ["removed", "已移出", "#review/removed"]];
      const links = tabs.map(([id, label, href]) => `<a href="${href}" class="tab-link" ${id === route.tab ? 'aria-current="page"' : ""}>${label}</a>`).join("");
      const start = due[0] ? `<a class="button button-primary" href="${due[0].href}/review">复习第一项</a>` : "";
      const heading = header("智能复习", "按自评与复习间隔安排，打开条目后在原页自评。", route.tab === "queue" ? start : "") +
        '<nav class="tab-links learning-tabs" aria-label="复习队列分类">' + links + "</nav>";
      if (route.tab === "removed") {
        return heading + (removed.length ? `<section class="panel learning-panel"><h2>已移出的条目</h2>
          <ul class="learning-list">${removed.map(task => `<li class="learning-row"><div>
            <span class="eyebrow">${task.kind} · ${task.id}</span><h3><a href="${task.href}">${escape(task.title)}</a></h3>
          </div><button type="button" class="button button-small" data-queue-mode="pin" data-queue-key="${task.key}">恢复到今日</button></li>`).join("")}</ul></section>` :
          empty("暂无已移出的条目", "从复习队列移出的内容可以在这里恢复。", "#review", "回到今日队列"));
      }
      if (route.tab === "history") {
        return heading + (events.length ? `<section class="panel learning-panel"><h2>自评与复习记录</h2>
          <div class="table-scroll" tabindex="0"><table><thead><tr><th>时间</th><th>条目</th><th>来源</th><th>自评</th></tr></thead>
          <tbody>${events.slice(0, historyLimit).map(event => {
            const task = db.taskByKey[event.key];
            return `<tr><td>${formatTime.format(event.at)}</td><td><a href="${task.href}">${escape(task.title)}</a>
              <small>${task.kind} · ${task.id}</small></td><td>${sourceNames[event.source]}</td><td>${status[task.group][event.level]}</td></tr>`;
          }).join("")}</tbody></table></div>
          ${events.length > historyLimit ? '<button type="button" class="button" id="more-review-history">显示更多</button>' : ""}
          </section>` : empty("暂无复习记录", "开始复习并完成自评后，这里会显示时间和结果。", "#review", "回到今日队列"));
      }
      return heading + `<section class="panel learning-panel review-overview">
          <div class="section-heading"><div><h2>今日目标</h2><p class="muted">${due.length} 项待复习</p></div>
          <strong id="review-goal-progress">${completed.size} / ${goal}</strong></div>
          ${progressBar(Math.min(completed.size, goal), goal, "今日复习完成量")}
          <form id="review-goal" class="learning-form"><label for="review-goal-count">每日目标（项）</label>
            <input type="number" id="review-goal-count" min="1" max="${learning.MAX_GOAL}" value="${goal}" required>
            <button type="submit" class="button button-small">保存目标</button></form>
        </section>` +
        (due.length ? `<section class="panel learning-panel"><h2>今日待复习 <small>${due.length}</small></h2>
          <ul class="learning-list">${due.map(task => reviewRow(task)).join("")}</ul></section>` :
          empty("今日暂无到期条目", "可以查看之后的安排，或从讲义、习题及星标页加入今日复习。", "#study", "打开学习中心")) +
        (later.length ? `<details class="panel learning-panel"><summary>之后复习 · ${later.length} 项</summary>
          <ul class="learning-list">${later.map(task => reviewRow(task, true)).join("")}</ul></details>` : "") + rules();
    }

    function examSetup() {
      const sessions = Object.entries(store.learning().exams).sort((a, b) => b[1].startedAt - a[1].startedAt);
      const open = sessions.filter(([, exam]) => exam.submittedAt === null);
      const submitted = sessions.filter(([, exam]) => exam.submittedAt !== null);
      const options = db.chapters.map(chapter => `<option value="${chapter.number}">${chapterName(chapter.number)} · ${escape(chapter.title)}</option>`).join("");
      return header("模拟考试", "按复习资料抽题。自评分仅用于本次练习和查找薄弱点。") +
        (open.length ? `<section class="panel learning-panel"><h2>进行中的考试</h2>
          <ul class="learning-list">${open.map(([id, exam]) => sessionRow(id, exam)).join("")}</ul></section>` :
          `<form id="exam-setup" class="panel learning-panel"><h2>抽题设置</h2>
            <div class="exam-setup-grid">
              <label>范围<select id="exam-chapter"><option value="0">全部章节</option>${options}</select></label>
              <fieldset><legend>题目来源</legend>
                <label class="check-label"><input type="checkbox" name="exam-type" value="exercises" checked>指定习题</label>
                <label class="check-label"><input type="checkbox" name="exam-type" value="stars" checked>星标填空</label>
              </fieldset>
              <label>题量（作答单元）<input type="number" id="exam-count" required min="1" max="${learning.examPool(db, 0, learning.EXAM_TYPES).length}" value="6"></label>
              <label>限时（分钟，0 为不限时）<input type="number" id="exam-minutes" required min="0" max="${learning.MAX_MINUTES}" value="30"></label>
            </div><div class="learning-form">
              <button type="submit" class="button button-primary" id="start-exam">开始考试</button>
              <span id="exam-pool" class="muted" aria-live="polite"></span>
            </div>
          </form>`) +
        `<section class="panel learning-panel"><h2>交卷记录</h2>
          ${submitted.length ? '<ul class="learning-list">' + submitted.map(([id, exam]) => sessionRow(id, exam)).join("") + "</ul>" :
            '<p class="muted">交卷后可以从这里查看草稿、参考解析和自评。</p>'}</section>`;
    }

    function sessionRow(id, exam) {
      const summary = learning.examSummary(db, exam);
      const submitted = exam.submittedAt !== null;
      const result = submitted ? " · 自评 " + summary.graded + "/" + summary.total + " 题" : "";
      return `<li class="learning-row"><div><div class="eyebrow">${formatTime.format(exam.startedAt)}</div>
        <h3>${scopeName(exam.chapter)} · ${summary.total} 题</h3>
        <p class="muted">已作答 ${summary.answered}/${summary.total}${result}</p></div>
        <a class="button button-small" href="${examHref(id)}">${submitted ? "查看结果" : "继续作答"}</a></li>`;
    }

    function scoreText(summary) {
      return summary.graded ? summary.points + " / " + summary.graded * 2 : "待自评";
    }

    function resultSummary(id, exam, summary) {
      return `<section class="panel learning-panel" id="exam-results">
        <h2>本次结果</h2><p class="muted">${exam.submission === "time" ? "到时自动交卷" : "已交卷"} · ${formatTime.format(exam.submittedAt)}</p>
        <div class="learning-results-line">
          <strong>自评分 <span id="exam-score">${scoreText(summary)}</span></strong>
          <span>已自评 ${summary.graded} / ${summary.total} 题</span><span>已作答 ${summary.answered} / ${summary.total} 题</span>
        </div>
        <p class="muted">每题由你自评 0–2 分，满分只统计已自评题；0 分与 1 分题会进入复习队列。</p>
        <div class="table-scroll" tabindex="0"><table><thead><tr><th>章节</th><th>已作答 / 抽题</th><th>已自评</th><th>自评分</th><th>待巩固</th></tr></thead>
          <tbody>${summary.chapters.map(chapter => `<tr><th scope="row">${chapterName(chapter.chapter)}</th>
            <td>${chapter.answered} / ${chapter.total}</td><td>${chapter.graded}</td><td>${scoreText(chapter)}</td><td>${chapter.weak}</td></tr>`).join("")}</tbody>
        </table></div>
        ${summary.weakItems.length ? `<div class="exam-weak"><h3>待巩固的题目</h3><ul>${summary.weakItems.map(({ task, index, points }) =>
          `<li><a href="${examHref(id, index)}">${index + 1}. ${escape(task.title)}</a> · ${task.kind} · ${points} 分</li>`).join("")}</ul></div>` : ""}
      </section>`;
    }

    function currentQuestion(route) {
      const exam = store.getExam(route.id);
      if (!exam) return null;
      const index = Math.min(route.itemIndex, exam.items.length - 1);
      return { exam, index, key: exam.items[index] };
    }

    function examPage(route) {
      if (!route.id) return examSetup();
      const current = currentQuestion(route);
      if (!current) return header("模拟考试") + empty("本地没有这份试卷", "可以从考试首页打开本地记录。", "#exam", "查看本地考试");
      const { exam, index, key } = current;
      const task = db.taskByKey[key];
      const closed = exam.submittedAt !== null;
      const summary = learning.examSummary(db, exam);
      const answer = learning.answerFor(exam, key);
      const item = task.item;
      const issues = task.group === "stars" ? db.topicById[task.id].issues : item.issues;
      const rail = `<aside class="panel section-rail" aria-label="试题导航"><div class="rail-top rail-caption" id="exam-progress">已作答 ${summary.answered} / ${summary.total}</div>
        <nav class="rail-list">${exam.items.map((itemKey, i) => {
          const entry = db.taskByKey[itemKey];
          const answered = learning.hasAnswer(learning.answerFor(exam, itemKey));
          const score = exam.scores[itemKey]?.points;
          return `<a class="rail-item" href="${examHref(route.id, i)}" data-exam-nav="${i}" ${i === index ? 'aria-current="page"' : ""}>
            <span><small>${i + 1} · ${entry.kind} · ${chapterName(entry.chapter)}</small><strong>${escape(entry.title)}</strong></span>
            <small class="exam-item-state">${score !== undefined ? score + " 分" : answered ? "已答" : "未答"}</small></a>`;
        }).join("")}</nav></aside>`;
      const next = index + 1 < exam.items.length ? '<a class="button" href="' + examHref(route.id, index + 1) + '">下一题</a>' : "";
      const previous = index ? '<a class="button" href="' + examHref(route.id, index - 1) + '">上一题</a>' : "";
      const paper = `<section class="panel paper">
        <header class="paper-heading"><div class="eyebrow">第 ${index + 1} 题 / ${exam.items.length} · ${chapterName(task.chapter)} · ${task.id}</div>
        <h2>${escape(task.title)}</h2><div class="paper-meta">${badge(task.kind)}</div></header>
        ${closed ? warning(issues) : issues.length ? '<p class="source-warning">这道题的原始资料有待核验说明，交卷后可查看。</p>' : ""}
        ${task.group === "stars" ? starFields(item, { blanks: answer.blanks, reasoning: answer.text },
          { prefix: "exam-fill", reasoningId: "exam-answer", readOnly: closed }) :
          `<article class="markdown question-body">${item.questionHtml}</article>
          <div class="draft-block"><label for="exam-answer">我的作答</label>
          <textarea id="exam-answer" rows="6" ${closed ? "readonly" : ""}>
${escape(answer.text)}</textarea></div>`}
        ${closed ? `<div class="rating" aria-label="本题自评"><span>本题自评</span><div class="rating-buttons">
          ${learning.SCORE_LEVELS.map((level, points) => `<button type="button" class="button button-small" data-exam-score="${points}"
            aria-pressed="${exam.scores[key]?.points === points}">${points} · ${status[task.group][level]}</button>`).join("")}
          </div></div>${task.group === "stars" ? starSolution(item) : solutionBody(item)}
          ${relatedTopics(task.group === "stars" ? [task.id] : item.related)}` :
          '<p class="muted exam-save-status" id="exam-save-status">草稿随输入保存。离开或刷新后可继续作答。</p>'}
        <div class="paper-pagination">${previous}${next}
        ${closed ? '<a class="button" href="#review">查看复习队列</a>' : '<button type="button" class="button button-primary" id="prepare-exam-submit" aria-expanded="false" aria-controls="exam-submit-confirm">交卷</button>'}</div>
        ${closed ? "" : `<section id="exam-submit-confirm" class="hint-body" hidden>
          <h3>确认交卷</h3><p id="exam-unanswered">还有 ${summary.total - summary.answered} 题未作答。交卷后可查看解析和自评。</p>
          <div class="learning-form"><button class="button button-primary" type="button" id="confirm-exam-submit">确认交卷</button>
          <button type="button" class="button" id="cancel-exam-submit">继续作答</button></div></section>`}
        </section>`;
      const timer = exam.deadline === null ? "不限时" : "剩余 " + timeLeft(exam.deadline - Date.now());
      return header(closed ? "考试结果" : "模拟考试", scopeName(exam.chapter) + " · " + summary.total + " 道作答单元",
        closed ? '<a class="button" href="#exam">回到考试首页</a>' : '<strong id="exam-clock" class="exam-clock" role="timer">' + timer + "</strong>") +
        (closed ? resultSummary(route.id, exam, summary) : "") + '<div class="reader-layout">' + rail + paper + "</div>";
    }

    function timeLeft(milliseconds) {
      const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
      return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
    }

    function statsPage() {
      const { rows, week, queue, mistakes } = learning.statistics(db, store);
      const span = (count, total) => total ? count + " / " + total : "—";
      return header("学习统计", "统计来自当前浏览器保存的学习与自评记录。") +
        `<div class="metrics learning-metrics">${ui.metric("今日待复习", queue.due.length, "", "#review", "tone-purple")}
          ${ui.metric("今日已完成", queue.completed.size, queue.goal, "#review/history", "tone-green")}
          ${ui.metric("当前错题", mistakes, db.exercises.length, "#exercises/mistakes", "tone-gold")}</div>
        <section class="panel learning-panel"><h2>各章进度</h2>
          <div class="table-scroll" tabindex="0"><table><thead><tr><th>章节</th><th>已完成学习</th><th>已掌握知识点</th>
            <th>已掌握习题</th><th>部分 / 不会</th><th>已自评星标</th><th>已掌握星标</th><th>今日待复习</th></tr></thead>
            <tbody>${rows.map(({ chapter, learned, mastered, exercises, stars, due }) => `<tr><th scope="row">
                <a href="#study/${chapter.id}">${chapterName(chapter.number)}</a></th>
              <td>${span(learned, chapter.topics.length)}</td><td>${span(mastered, chapter.topics.length)}</td>
              <td>${span(exercises.mastered, exercises.total)}</td><td>${exercises.total ? exercises.partial + " / " + exercises.review : "—"}</td>
              <td>${span(stars.completed, stars.total)}</td><td>${span(stars.mastered, stars.total)}</td><td>${due}</td></tr>`).join("")}</tbody>
          </table></div>
        </section>
        <section class="panel learning-panel"><h2>最近 7 天复习与错题变化</h2>
          <p class="muted">按实际自评记录统计。旧备份已有的错题计入当前总数，历史从首次记录自评开始。</p>
          <div class="table-scroll" tabindex="0"><table><thead><tr><th>日期</th><th>完成复习条目</th><th>新标错题</th><th>错题转为掌握</th></tr></thead>
          <tbody>${week.map(day => `<tr><th scope="row">${day.day}</th><td>${day.reviewed.size}</td><td>${day.newWrong}</td><td>${day.masteredWrong}</td></tr>`).join("")}</tbody></table></div>
        </section>`;
    }

    function archives() {
      const entries = store.learning().archives;
      if (!entries.length) return "";
      return `<details class="panel learning-panel"><summary>导入保留的草稿副本 · ${entries.length} 份</summary>
        <div class="archive-list">${entries.map(entry => {
          const task = db.taskByKey[entry.key];
          const value = entry.field === "exam" ? [...entry.value.blanks, entry.value.text].join("\n") :
            Array.isArray(entry.value) ? entry.value.join("\n") : entry.value;
          const field = { exam: "模拟作答", draft: "习题草稿", blanks: "填空", reasoning: "推导" }[entry.field];
          return `<details><summary>${escape(task.title)} · ${field} · ${formatTime.format(entry.at || entry.score?.at || 0)}${entry.score ? " · " + entry.score.points + " 分" : ""}</summary>
            <pre class="training-code" tabindex="0"><code>${escape(value)}</code></pre></details>`;
        }).join("")}</div></details>`;
    }

    function readExamSetup(form) {
      return { chapter: Number(form.querySelector("#exam-chapter").value),
        types: [...form.querySelectorAll("[name=exam-type]:checked")].map(input => input.value),
        count: Number(form.querySelector("#exam-count").value), minutes: Number(form.querySelector("#exam-minutes").value) };
    }

    function syncSetup() {
      const form = root.querySelector("#exam-setup");
      if (!form) return;
      const { chapter, types } = readExamSetup(form);
      const total = learning.examPool(db, chapter, types).length;
      const count = form.querySelector("#exam-count");
      count.max = Math.max(1, total);
      if (total && Number(count.value) > total) count.value = total;
      form.querySelector("#start-exam").disabled = total === 0;
      form.querySelector("#exam-pool").textContent = total ? "当前范围可抽 " + total + " 题" : "当前范围没有可抽取的题目";
    }

    function updateClock(route) {
      const clock = root.querySelector("#exam-clock");
      if (!clock) return;
      const exam = store.getExam(route.id);
      if (exam && exam.deadline !== null) clock.textContent = "剩余 " + timeLeft(exam.deadline - Date.now());
    }

    function click(button, route) {
      if (button.dataset.queueMode) {
        const { queueKey, queueMode } = button.dataset;
        store.chooseReview(queueKey, queueMode);
        render();
        const replacement = [...root.querySelectorAll("[data-queue-key]")].find(control => control.dataset.queueKey === queueKey);
        (replacement || root.querySelector("#page-title"))?.focus({ preventScroll: true });
        showToast(queueMode === "pin" ? "已加入今日复习。" : "已移出复习队列。");
      } else if (button.id === "more-review-history") {
        historyLimit += 30;
        render();
      } else if (button.id === "prepare-exam-submit" || button.id === "cancel-exam-submit") {
        const open = button.id === "prepare-exam-submit";
        root.querySelector("#exam-submit-confirm").hidden = !open;
        root.querySelector("#prepare-exam-submit").setAttribute("aria-expanded", String(open));
        root.querySelector(open ? "#confirm-exam-submit" : "#prepare-exam-submit").focus();
      } else if (button.id === "confirm-exam-submit") {
        store.submitExam(route.id);
        render();
        window.scrollTo(0, 0);
        root.querySelector("#page-title").focus({ preventScroll: true });
      } else if (button.dataset.examScore !== undefined) {
        const points = Number(button.dataset.examScore);
        const question = currentQuestion(route);
        if (!question || !store.gradeExam(route.id, question.key, points)) return true;
        render();
        root.querySelector('[data-exam-score="' + points + '"]')?.focus({ preventScroll: true });
        showToast(points < 2 ? "已保存自评，题目已进入复习队列。" : "已保存自评。");
      } else return false;
      return true;
    }

    function input(field, route) {
      if (route.view !== "exam" || (field.id !== "exam-answer" && field.dataset.blank === undefined)) return false;
      const current = currentQuestion(route);
      if (!current) return true;
      const { index, key } = current;
      const patch = field.id === "exam-answer" ? { text: field.value } :
        { blanks: [...root.querySelectorAll("[data-blank]")].map(input => input.value) };
      if (!store.saveExamAnswer(route.id, key, patch)) {
        render();
        return true;
      }
      const exam = store.getExam(route.id);
      const summary = learning.examSummary(db, exam);
      root.querySelector("#exam-progress").textContent = "已作答 " + summary.answered + " / " + summary.total;
      root.querySelector('[data-exam-nav="' + index + '"] .exam-item-state').textContent =
        learning.hasAnswer(learning.answerFor(exam, key)) ? "已答" : "未答";
      root.querySelector("#exam-unanswered").textContent =
        "还有 " + (summary.total - summary.answered) + " 题未作答。交卷后可查看解析和自评。";
      root.querySelector("#exam-save-status").textContent = store.storageStatus().persistent && !store.storageStatus().loadError ?
        "草稿已保存于本机。" : "草稿暂存于当前页面。可以到学习记录导出备份。";
      storageLabel();
      return true;
    }

    function submit(event) {
      if (!["review-goal", "exam-setup"].includes(event.target.id)) return;
      event.preventDefault();
      try {
        if (event.target.id === "review-goal") {
          store.setGoal(Number(root.querySelector("#review-goal-count").value));
          render();
          root.querySelector("#review-goal-count").focus({ preventScroll: true });
          showToast("已保存每日复习目标。");
        } else {
          const id = store.startExam(readExamSetup(event.target));
          go(examHref(id));
        }
      } catch (error) {
        showToast(error.message);
      }
    }

    return { reviewTools, reviewPage, examPage, statsPage, archives, syncSetup, updateClock, click, input, submit };
  }

  globalThis.ReviewLearningPages = { create };
}());
