(function () {
  "use strict";

  const container = document.querySelector("#content");
  if (!globalThis.ReviewData || !globalThis.ReviewModel) {
    container.innerHTML = '<div class="panel empty"><h1>资料尚未构建</h1><p>请按 README 运行 scripts/build.ps1，然后重新打开本页。</p></div>';
    return;
  }

  const model = globalThis.ReviewModel;
  const db = model.catalog(globalThis.ReviewData);
  const curriculum = globalThis.ReviewCrashBank;
  const lessons = curriculum.lessons;
  const chapterOrder = db.chapters.flatMap(chapter => chapter.topics);
  const math = globalThis.ReviewMath;
  const repairs = globalThis.ReviewTeachingRepairs;
  const context = (group, id) => repairs.render(repairs[group], id, db, math);
  const offlineEdition = location.protocol === "file:";
  let storage = null;
  try { storage = localStorage; } catch { /* private storage can be disabled */ }
  const store = model.makeStore(db, storage);
  const index = model.searchIndex(db);
  const queryInput = document.querySelector("#site-query");
  const notice = document.querySelector("#notice");
  const importInput = document.querySelector("#import-file");
  const menuButton = document.querySelector("#menu-toggle");
  const views = {
    crash: "开始速成", practice: "速成练习题库",
    study: "学习中心", exercises: "指定习题", papers: "历年真题", stars: "星标专项", lab: "算法可视化",
    review: "智能复习", exam: "模拟考试", stats: "学习统计", ref: "复习资料",
    records: "学习记录", search: "搜索", missing: "页面未找到"
  };
  const labs = {
    tsp: {
      title: "四星货郎担", subtitle: "集合动态规划 · 教材 §6.1.2", action: "打开货郎担实验",
      mount: (element, topic, sample) => globalThis.ReviewLab.mount(element, db.tsp, sample)
    },
    quicksort: {
      title: "快速排序", subtitle: "平衡与单边划分 · 教材算法 4.11 / 4.12", action: "打开快速排序演示",
      mount: (element, topic) => globalThis.ReviewQuickLab.mount(element, topic)
    },
    knapsack: {
      title: "0/1 背包", subtitle: "深度优先回溯与限界剪枝 · 教材算法 7.4", action: "打开 0/1 背包演示",
      mount: element => globalThis.ReviewKnapsackLab.mount(element)
    }
  };
  for (const kind of Object.keys(globalThis.ReviewStudyLabSteps)) {
    const { name, source, prerequisites } = globalThis.ReviewLabCurriculum[kind];
    labs[kind] = { title: name, subtitle: source, action: "打开" + name + "实验", prerequisites,
      mount: (element, topic, sample) => globalThis.ReviewStudyLab.mount(element, kind, sample) };
  }
  const numbers = ["①", "②", "③", "④"];
  const state = { onlyUnmastered: false, chapterFilter: 0, searchType: "all", revealed: false, hints: false, lessonMode: "plain" };
  let route;
  let activeItem;
  let stopLab;
  let toastTimer;

  const escape = value => String(value ?? "").replace(/[&<>"']/g, char => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]
  ));
  const getLevel = (group, id) => store.get(group, id).level;
  const studyHref = model.studyHref;
  const labHref = (lab, from, mode) => from ? "#lab/" + lab + "/" + from + (mode === "crash" ? "/crash" : "") :
    lab === "tsp" ? "#lab" : "#lab/" + lab;
  const exerciseHref = (id, mistakes = false) => (mistakes ? "#exercises/mistakes/" : "#exercises/") + id;
  const chapterLabel = number => "第 " + number + " 章";
  const badge = (label, type = "") => `<span class="badge ${type}">${escape(label)}</span>`;

  function go(hash) {
    if (location.hash === hash) openRoute();
    else location.hash = hash;
  }

  function showToast(message) {
    clearTimeout(toastTimer);
    notice.textContent = message;
    notice.hidden = false;
    toastTimer = setTimeout(() => { notice.hidden = true; }, 3900);
  }

  function setMenu(open) {
    document.body.classList.toggle("menu-open", open);
    menuButton.setAttribute("aria-expanded", String(open));
    menuButton.setAttribute("aria-label", open ? "关闭主导航" : "打开主导航");
  }

  function storageLabel() {
    const status = store.storageStatus();
    const label = document.querySelector("#local-status");
    label.classList.toggle("storage-error", !status.persistent || status.loadError);
    label.lastElementChild.textContent = status.loadError ? "本地记录读取异常" :
      status.persistent ? (offlineEdition ? "离线 · 本地保存" : "网页 · 本地保存") : "暂存于当前页面";
  }

  function levelBadge(group, id) {
    const level = getLevel(group, id);
    const tone = { new: "", review: "badge-warn", partial: "badge-warn", studied: "badge-accent", mastered: "badge-success" }[level];
    return badge(model.STATUS[group][level], tone);
  }

  function badgesForTopic(topic) {
    if (topic.featured) return badge("★★★★ 四星重点", "badge-warn");
    return topic.starred ? badge("★ 星标", "badge-accent") : "";
  }

  function header(title, sub = "", actions = "") {
    return `<header class="page-header"><div><h1 tabindex="-1" id="page-title">${escape(title)}</h1>${
      sub ? `<p class="muted">${escape(sub)}</p>` : ""
    }</div>${actions}</header>`;
  }

  function empty(title, message, link = "", label = "") {
    return `<section class="panel empty"><h2>${escape(title)}</h2><p>${escape(message)}</p>${
      link ? `<a href="${link}" class="button">${escape(label)}</a>` : ""
    }</section>`;
  }

  function countStatus(group, items, predicate) {
    return items.reduce((n, item) => n + Number(predicate(getLevel(group, item.id))), 0);
  }

  function metric(label, value, suffix, href, tone) {
    return `<a href="${href}" class="panel metric ${tone}">
      <span class="metric-mark" aria-hidden="true"></span><span class="metric-body">
      <span class="metric-label">${escape(label)}</span>
      <strong>${value}${suffix === "" ? "" : `<small> / ${suffix}</small>`}</strong></span>
    </a>`;
  }

  function progressBar(value, max, label) {
    return `<progress value="${value}" max="${max}" aria-label="${escape(label)}">${value} / ${max}</progress>`;
  }

  function overview() {
    const completed = store.studiedTopics();
    const marked = countStatus("topics", db.topics, level => level !== "new");
    const mastered = countStatus("topics", db.topics, level => level === "mastered");
    const stars = countStatus("stars", db.stars, level => level === "mastered");
    const assessed = countStatus("exercises", db.exercises, level => level !== "new");
    const latest = store.lastTopic("chapter");
    const next = model.resumeStudy(chapterOrder, completed, latest) ?? latest ?? chapterOrder[0];
    return `<section class="study-hero">
      <div class="hero-copy">
        <p class="hero-tag">期末复习 · 第 1–7 章和第 9 章</p>
        <h1 tabindex="-1" id="page-title">算法分析与设计</h1>
        <div class="hero-actions">
          <a class="button button-light" id="chapter-start" href="${studyHref(next)}">${latest ? "继续学习" : "开始学习"}</a>
          <a class="button button-hero-outline" href="#lab">四星货郎担实验</a>
        </div>
      </div>
      <div class="hero-progress">
        <span>已完成学习</span>
        <strong>${completed.size}<small> / ${db.topics.length}</small></strong>
        ${progressBar(completed.size, db.topics.length, "已完成知识点")}
        <p class="crash-hero-count">已掌握 ${mastered}</p>
      </div>
    </section>
    <div class="metrics">
      ${metric("已标记知识点", marked, db.topics.length, studyHref(next), "tone-purple")}
      ${metric("已掌握星标", stars, db.stars.length, "#stars", "tone-gold")}
      ${metric("已自评作答单元", assessed, db.exercises.length, "#exercises", "tone-green")}
    </div>
    <section class="chapter-section" aria-labelledby="chapter-heading">
      <div class="section-heading"><div><h2 id="chapter-heading">按章节学习</h2>
      <p class="muted">${db.chapters.length} 章 · ${db.topics.length} 条知识点</p></div>
      <a class="button" href="#ref/quick">复习速查</a></div>
      <div class="chapter-grid">${db.chapters.map(chapter => {
        const items = chapter.topics.map(id => db.topicById[id]);
        const learned = items.filter(item => completed.has(item.id)).length;
        const fluent = countStatus("topics", items, level => level === "mastered");
        const starred = items.filter(item => item.starred).length;
        const tag = items.some(item => item.featured) ? badge("★★★★", "badge-warn") :
          (starred ? badge("★ " + starred, "badge-accent") : "");
        return `<a class="panel chapter-card" href="${studyHref(chapter.id)}">
          <div class="chapter-meta"><span>${chapterLabel(chapter.number)}</span>${tag}</div>
          <h3>${escape(chapter.title)}</h3>
          <div class="chapter-bottom"><small>${learned} / ${items.length} 已完成 · ${fluent} 已掌握</small>${
            progressBar(learned, items.length, chapter.title + "的已完成知识点")
          }</div></a>`;
      }).join("")}</div>
    </section>`;
  }

  function selectChapter(id, selected, all = false) {
    return `<label for="${id}" class="field-label">章节</label><select id="${id}">
      ${all ? `<option value="0" ${selected === 0 ? "selected" : ""}>全部章节</option>` : ""}
      ${db.chapters.filter(chapter => !all || chapter.exercises.length).map(chapter => `<option value="${chapter.number}"
        ${chapter.number === selected ? "selected" : ""}>${chapterLabel(chapter.number)} · ${escape(chapter.title)}</option>`).join("")}
    </select>`;
  }

  function railItem(id, label, active, level, href, mark = "") {
    return `<a class="rail-item" href="${href}" ${active ? 'aria-current="page"' : ""}>
      <span><small>${escape(id)}${mark ? ` <span class="rail-star">${mark}</span>` : ""}</small><strong>${escape(label)}</strong></span>
      <span class="level-dot level-${level}" aria-label="${escape(level)}" aria-hidden="true"></span></a>`;
  }

  function rating(group, id, title) {
    const selected = getLevel(group, id);
    return `<div class="rating" aria-label="${escape(title)}">
      <span>${escape(title)}</span>
      <div class="rating-buttons">${Object.entries(model.STATUS[group]).filter(([level]) => level !== "new").map(
        ([level, label]) => `<button type="button" class="button button-small" data-rating="${group}" data-level="${level}"
          aria-pressed="${String(level === selected)}">${label}</button>`
      ).join("")}</div></div>`;
  }

  function warning(ids) {
    if (!ids.length) return "";
    return `<aside class="source-warning"><strong>资料待核验</strong><span>${ids.map(id => {
      const issue = db.issueById[id];
      return `<a href="${issue.href}">${id} · ${escape(issue.title)}</a>`;
    }).join(" · ")}</span></aside>`;
  }

  function labLink(topic, compact = false, mode) {
    return model.labsForTopic(topic.id).map(name => `<a href="${labHref(name, mode || labs[name].prerequisites ? topic.id : "", mode)}"
      ${compact ? `class="crash-lab-link" aria-label="${escape(labs[name].action)}"` : ""}>${compact ? "可视化" : labs[name].action}</a>`).join("");
  }

  function lessonText(text) {
    return text.split(/\\\((.+?)\\\)/g).map((part, i) => i % 2 ? math.inline(part) : escape(part)).join("");
  }

  function topicArticle(topic) {
    const lesson = lessons[topic.id];
    if (!lesson) return `<article class="markdown topic-content">${topic.html}</article>`;
    const mode = state.lessonMode;
    const modes = [["plain", "通俗理解"], ["exam", "考试标准"]];
    const buttons = modes.map(([id, label]) => `<button type="button" class="button button-small" data-lesson-mode="${id}"
      aria-controls="topic-reading" aria-pressed="${mode === id}">${label}</button>`).join("");
    const sources = topic.html.match(/<p><strong>出处。<\/strong>[\s\S]*?<\/p>/)?.[0] ?? "";
    const goal = lesson.goal || topic.skill.replace(/。联系 .+$/, "。");
    const plain = `<h3>学这个有什么用</h3><p>${lessonText(lesson.problem)}</p>
      <p class="crash-goal"><strong>本课目标</strong> · ${lessonText(goal)}</p>
      <h3>用大白话说</h3><p>${lessonText(lesson.why)}</p>
      ${context("plain", topic.id)}
      <h3>跟着小例子走</h3><ol>${lesson.example.map(step => `<li>${lessonText(step)}</li>`).join("")}</ol>
      ${lesson.formula ? `<details class="lesson-symbols"><summary>公式和符号</summary>
        ${math.display(lesson.formula)}
        <dl>${lesson.symbols.map(([term, meaning]) => `<div><dt>${math.inline(term)}</dt><dd>${lessonText(meaning)}</dd></div>`).join("")}</dl>
      </details>` : ""}
      <p class="lesson-memory"><strong>一句话记忆</strong> ${lessonText(lesson.memory)}</p><div class="lesson-sources">${sources}</div>`;
    const exam = context("formal", topic.id) + topic.html + `<section class="lesson-written"><h3>书面答案示范</h3><p>${lessonText(lesson.exam)}</p></section>`;
    return `<div class="lesson-modes" role="group" aria-label="讲解模式">${buttons}</div>
      <article class="markdown topic-content" id="topic-reading" data-lesson="${mode}" aria-label="${mode === "plain" ? "通俗理解" : "考试标准"}">
        ${mode === "plain" ? plain : exam}
      </article>${mode === "plain" ? crashPages.lessonExercise(topic) : ""}`;
  }

  function flowFor(topic) {
    const mode = route.studyMode;
    const fast = mode === "crash";
    const step = model.studyStep(fast ? curriculum.order : chapterOrder, topic.id);
    const next = db.topicById[step.next];
    const overviewHref = fast ? "#crash" : "#study";
    return { fast, step, next, overviewHref, nextHref: next ? studyHref(next.id, mode) : fast ? "#crash/summary" : overviewHref };
  }

  function lessonActions(topic, completed, flow) {
    const { fast, step, next, overviewHref, nextHref } = flow;
    const current = fast ? store.crash().lessons[topic.id] : null;
    const pending = current?.decision === "pending";
    const advancing = fast ? Boolean(current && !pending) : completed.has(topic.id);
    const onward = next ? (fast ? "继续速成：下一课" : "继续下一知识点") + "《" + escape(next.title) + "》" :
      fast ? "查看速成总结" : "返回章节总览";
    const previous = db.topicById[step.previous];
    const level = getLevel("topics", topic.id);
    let primary = "";
    if (route.reviewing) primary = '<a class="button button-primary" href="#review">返回复习队列</a>';
    else if (advancing) primary = `<a class="button button-primary" id="${fast ? "crash-next" : "study-next"}" href="${nextHref}">${onward}</a>`;
    else if (!pending) {
      primary = fast ? '<button type="button" class="button button-primary" id="crash-complete" data-crash-lesson="complete">完成本课并巩固</button>' :
        '<button type="button" class="button button-primary" id="chapter-complete" data-chapter-complete>完成本课</button>';
    }
    return `<section class="lesson-actions" id="lesson-actions" aria-labelledby="crash-finish-heading">
      <h2 id="crash-finish-heading" tabindex="-1">${pending ? "学完巩固" : route.reviewing ? "本次复习" : "接着学习"}</h2>
      ${fast && !current ? '<p class="muted">完成本课后，从已学内容抽一道短题。</p>' : ""}
      ${crashPages.consolidation(topic, current, completed)}
      ${next && !route.reviewing ? `<p class="lesson-next-preview" id="lesson-next-preview">
        ${advancing ? "" : (fast ? "下一课" : "下一知识点") + " · " + escape(next.title) + " · "}
        ${fast ? "第 " + (step.number + 1) + " / " + step.total + " 课 · " : ""}
        ${chapterLabel(next.chapter)}</p>` : ""}
      ${primary ? '<div class="lesson-primary">' + primary + '</div>' : ""}
      <nav class="lesson-secondary" aria-label="其他学习操作">
        ${pending ? '<button type="button" class="lesson-link" data-crash-lesson="skip">跳过巩固并继续</button>' : ""}
        ${previous ? `<a id="lesson-previous" href="${studyHref(previous.id, route.studyMode)}"${fast ? ' aria-label="上一课 ' + escape(previous.title) + '"' : ""}>${fast ? "上一课" : "上一知识点"}</a>` : ""}
        ${next && !advancing && !pending && !route.reviewing ? `<a id="lesson-skip" href="${nextHref}">${fast ? "直接进入下一课" : "直接看下一知识点"}</a>` : ""}
        ${lessons[topic.id] ? `<button type="button" class="lesson-link" data-lesson-mode="${state.lessonMode === "exam" ? "plain" : "exam"}">${state.lessonMode === "exam" ? "返回通俗理解" : "查看考试标准版"}</button>` : ""}
        ${!next && advancing && !fast ? "" : `<a href="${overviewHref}">${fast ? "返回学习路线" : "返回章节总览"}</a>`}
      </nav>
      <details class="lesson-management" id="lesson-management" ${route.reviewing ? "open" : ""}>
        <summary>学习记录与更多操作</summary>
        <p class="muted">${completed.has(topic.id) ? "已完成学习" : "正在学习"}${level === "review" || level === "mastered" ?
          " · " + model.STATUS.topics[level] : ""}</p>
        ${rating("topics", topic.id, route.reviewing ? "复习自评" : "学习自评")}
        ${learningPages.reviewTools("topics", topic.id, route.reviewing, false)}
        ${crashPages.hasVariants(topic.id) ? `<p><a href="#practice/${topic.id}">做本课变式</a></p>` : ""}
      </details>
    </section>`;
  }

  function studyReader() {
    const chapter = route.chapter || db.chapterByNumber[route.item.chapter];
    const topic = route.item || db.topicById[chapter.topics[0]];
    activeItem = topic;
    const flow = flowFor(topic);
    const { fast, step } = flow;
    const completed = store.studiedTopics();
    const unit = fast ? curriculum.units.find(entry => entry.topics.includes(topic.id)) : null;
    const ordered = unit?.topics ?? chapter.topics;
    const level = getLevel("topics", topic.id);
    const progress = fast ? completed.size : chapter.topics.filter(id => completed.has(id)).length;
    const total = fast ? step.total : chapter.topics.length;
    return `<div class="reader-layout study-reader" data-study-mode="${route.studyMode}">
      <aside class="panel section-rail" aria-label="知识点导航">
        <div class="rail-top">${fast ? '<span class="rail-caption">' + escape(unit.title) + '</span>' :
          selectChapter("study-chapter", chapter.number)}</div>
        <nav class="rail-list">${ordered.map(id => {
          const item = db.topicById[id];
          const level = getLevel("topics", id);
          return railItem(id, item.title, id === topic.id, level === "new" && completed.has(id) ? "studied" : level,
            studyHref(id, route.studyMode),
            item.featured ? "★★★★" : item.starred ? "★" : "");
        }).join("")}</nav>
      </aside>
      <section class="panel paper">
        <div class="paper-heading">
          <nav class="study-trail eyebrow" aria-label="当前位置">
            <a href="${flow.overviewHref}">${fast ? "速成路线" : "学习中心"}</a><span aria-hidden="true">&gt;</span>
            <span>${fast ? "第 " + step.number + " / " + step.total + " 课" : chapterLabel(chapter.number)}</span><span aria-hidden="true">&gt;</span>
            <span aria-current="page">${escape(topic.title)}</span>
          </nav>
          <h1 tabindex="-1" id="page-title">${escape(topic.title)}</h1>
          <p class="study-location muted">${chapterLabel(chapter.number)} · ${escape(chapter.title)} · ${escape(topic.id)}
            · 预计 ${curriculum.estimate(topic)} 分钟</p>
          <div class="paper-meta">${badgesForTopic(topic)}${badge(completed.has(topic.id) ? "已完成学习" : "正在学习", completed.has(topic.id) ? "badge-success" : "badge-accent")}${
            ["review", "mastered"].includes(level) ? levelBadge("topics", topic.id) : ""}${
            topic.starred ? `<a href="#stars/${topic.id}">做填空训练</a>` : ""
          }${labLink(topic, false, route.studyMode)}</div>
          <div class="study-progress">
            <span id="lesson-progress">${fast ? "路线" : "本章"}已完成 ${progress} / ${total}</span>
            ${progressBar(progress, total, fast ? "速成路线进度" : "本章学习进度")}
            <a id="study-mode-switch" href="${studyHref(topic.id, fast ? "chapter" : "crash")}">${fast ? "切换到章节顺序" : "切换到速成路线"}</a>
          </div>
        </div>
        ${warning(topic.issues)}
        ${topicArticle(topic)}
        ${paperPages.teaching(topic)}
        ${lessonActions(topic, completed, flow)}
      </section>
    </div>`;
  }

  function practice() {
    const mistakes = model.mistakeList(db, store);
    const isMistakes = route.mistakeMode;
    const items = (isMistakes ? mistakes : db.exercises).filter(item => !state.chapterFilter || item.chapter === state.chapterFilter);
    activeItem = route.item || items[0] || null;
    const tabs = `<div class="tab-links" aria-label="习题列表类型">
      <a href="#exercises" class="tab-link" aria-current="${isMistakes ? "false" : "page"}">全部习题 <span>${db.exercises.length}</span></a>
      <a href="#exercises/mistakes" class="tab-link" aria-current="${isMistakes ? "page" : "false"}">错题本 <span>${mistakes.length}</span></a>
    </div>`;
    const sidebar = `<aside class="panel section-rail" aria-label="习题导航">
      <div class="rail-top">${selectChapter("exercise-chapter", state.chapterFilter, true)}</div>
      <nav class="rail-list">${items.map(item => railItem(item.id, item.title, item.id === activeItem?.id,
        getLevel("exercises", item.id), exerciseHref(item.id, isMistakes))).join("")}</nav>
      ${items.length ? "" : '<p class="rail-empty">当前章节暂无错题。</p>'}
    </aside>`;
    const body = activeItem ? exercisePaper(activeItem, items, isMistakes) :
      empty("错题本是空的", "自评为「不会」或「部分掌握」的题会出现在这里。", "#exercises", "查看指定习题");
    return header(isMistakes ? "错题本" : "指定习题",
      isMistakes ? mistakes.length + " 个作答单元待复练" :
        new Set(db.exercises.map(item => item.parent)).size + " 道指定大题 · " + db.exercises.length + " 个作答单元") +
      tabs + `<div class="reader-layout">${sidebar}${body}</div>`;
  }

  function relatedTopics(ids) {
    if (!ids.length) return "";
    const links = ids.map(id => `<a href="${studyHref(id)}">${escape(db.topicById[id].title)}</a>`).join(" · ");
    return `<div class="paper-foot"><span>相关知识点</span> ${links}</div>`;
  }

  function exercisePaper(item, items, mistakes) {
    const place = items.indexOf(item);
    const following = place >= 0 ? items[place + 1] : null;
    return `<section class="panel paper exercise-paper">
      <header class="paper-heading">
        <div class="eyebrow">${chapterLabel(item.chapter)} · ${item.id}</div>
        <h2>${escape(item.title)}</h2>
        <div class="paper-meta">${badge(item.kind)}${badge(item.difficulty)}${levelBadge("exercises", item.id)}</div>
      </header>
      <div class="exercise-source"><span>教材</span> ${item.sourceHtml}<span>· ${escape(item.scope)}</span></div>
      ${warning(item.issues)}
      ${learningPages.reviewTools("exercises", item.id, route.reviewing)}
      <article class="markdown question-body">${item.questionHtml}</article>
      <div class="draft-block">
        <label for="exercise-draft">我的作答</label>
        <textarea id="exercise-draft" rows="5" placeholder="写下思路、中间计算和答案"></textarea>
      </div>
      <div class="exercise-actions">
        <button type="button" class="button button-primary" id="reveal-exercise" aria-controls="exercise-solution"
          aria-expanded="${state.revealed}">${state.revealed ? "收起解析" : "查看解析"}</button>
        ${rating("exercises", item.id, route.reviewing ? "复习自评" : "自评")}
      </div>
      <div id="exercise-solution" ${state.revealed ? "" : "hidden"}>${state.revealed ? solutionBody(item) : ""}</div>
      ${relatedTopics(item.related)}
      ${following ? `<div class="paper-pagination"><a class="button" href="${exerciseHref(following.id, mistakes)}">下一作答单元</a></div>` : ""}
    </section>`;
  }

  const solutionBody = item => `<section class="answer-body"><h3>详细解析</h3><article class="markdown">${context("solution", item.id)}${item.solutionHtml}</article></section>`;

  function stars() {
    const pool = model.availableStars(db, store, state.onlyUnmastered);
    activeItem = route.item || pool[0] || null;
    const sidebar = `<aside class="panel section-rail" aria-label="星标训练导航">
      <div class="rail-top rail-caption">${pool.length} 套可练习</div>
      <nav class="rail-list">${pool.map(item => railItem(item.id, db.topicById[item.id].title,
        item.id === activeItem?.id, getLevel("stars", item.id), "#stars/" + item.id, "★")).join("")}</nav>
    </aside>`;
    const controls = `<div class="training-tools">
      <label class="check-label"><input type="checkbox" id="only-unmastered" ${state.onlyUnmastered ? "checked" : ""}>只练未熟练</label>
      <button type="button" class="button" id="random-star" ${pool.length ? "" : "disabled"}>随机一练</button>
    </div>`;
    return header("星标专项", "依据讲义生成自测 · " + db.stars.length + " 个星标考点", controls) +
      `<div class="reader-layout">${sidebar}${activeItem ? starPaper(activeItem) :
        empty("练习已全部掌握", "取消「只练未熟练」即可复做任何一套。")}</div>`;
  }

  function starPaper(item) {
    const topic = db.topicById[item.id];
    const attempt = store.get("stars", item.id);
    return `<section class="panel paper star-paper">
      <header class="paper-heading"><div class="eyebrow">${chapterLabel(topic.chapter)} · ${item.id}</div>
        <h2>${escape(topic.title)}</h2>
        <div class="paper-meta">${badgesForTopic(topic)}${levelBadge("stars", item.id)}
          <a href="${studyHref(item.id)}">回看讲义</a>${labLink(topic)}
        </div>
      </header>
      ${warning(topic.issues)}
      ${learningPages.reviewTools("stars", item.id, route.reviewing)}
      ${starFields(item, attempt)}
      <div class="exercise-actions">
        <button type="button" class="button" id="star-hints" aria-controls="hint-body" aria-expanded="${state.hints}">${state.hints ? "收起提示" : "显示提示"}</button>
        <button type="button" class="button button-primary" id="reveal-star" aria-controls="star-solution"
          aria-expanded="${state.revealed}">${state.revealed ? "收起参考答案" : "揭晓参考答案"}</button>
        ${rating("stars", item.id, route.reviewing ? "复习自评" : "自评")}
      </div>
      <div id="hint-body" ${state.hints ? "" : "hidden"}>${state.hints ? hintBody(item) : ""}</div>
      <div id="star-solution" ${state.revealed ? "" : "hidden"}>${state.revealed ? starSolution(item) : ""}</div>
    </section>`;
  }

  function starFields(item, attempt, { prefix = "fill", reasoningId = "star-reasoning", readOnly = false } = {}) {
    const code = item.segments.map((segment, i) => escape(segment) + (
      i < item.blanks.length ? `<mark class="code-blank">${numbers[i]} ____</mark>` : ""
    )).join("");
    const locked = readOnly ? "readonly" : "";
    return `${context("star", item.id)}<pre class="training-code" tabindex="0"><code>${code}</code></pre>
      <div class="fill-grid">${item.blanks.map((_, i) => `<label for="${prefix}-${i}">填空 ${numbers[i]}
        <input id="${prefix}-${i}" data-blank="${i}" value="${escape(attempt.blanks[i])}" autocomplete="off" spellcheck="false" ${locked}>
      </label>`).join("")}</div>
      <div class="draft-block"><label for="${reasoningId}">复杂度与推导</label>
        ${item.questionHtml}
        <textarea id="${reasoningId}" rows="4" placeholder="写下推导过程" ${locked}>
${escape(attempt.reasoning)}</textarea>
      </div>`;
  }

  function hintBody(item) {
    return `<aside class="hint-body"><h3>提示</h3><ol>${item.blanks.map(blank => `<li>${blank.hintHtml}</li>`).join("")}</ol>
      ${item.hintHtml}</aside>`;
  }

  function starSolution(item) {
    return `<section class="answer-body"><h3>参考答案</h3><p class="muted">依据讲义伪代码和推导。自评时也可接受等价写法。</p>
      <ol class="fill-answers">${item.blanks.map(blank => `<li><code>${escape(blank.answer)}</code></li>`).join("")}</ol>
      <article class="markdown">${context("starSolution", item.id)}${item.explanationHtml}</article></section>`;
  }

  function searchPage() {
    const hits = model.search(index, route.query);
    const seen = hits.filter(hit => state.searchType === "all" || hit.type === state.searchType);
    const filters = [["all", "全部"], ["topic", "讲义"], ["exercise", "指定习题"]];
    return header("搜索", route.query ? "“" + route.query + "” · " + seen.length + " 条结果" : "输入关键词、公式或原始题号。") +
      (route.query ? `<div class="search-filters" aria-label="搜索类型">${filters.map(([type, label]) => `<button type="button" class="button button-small"
        data-search-type="${type}" aria-pressed="${state.searchType === type}">${label}</button>`).join("")}</div>` : "") +
      (seen.length ? `<div class="results">${seen.map(hit => `<a class="panel search-result" href="${hit.href}">
        <span class="eyebrow">${hit.type === "topic" ? "讲义" : "指定习题"} · ${chapterLabel(hit.chapter)} · ${hit.id}</span>
        <h2>${escape(hit.title)}</h2><p>${escape(hit.snippet)}</p></a>`).join("")}</div>` :
        empty(route.query ? "未找到相关内容" : "搜索讲义与题目",
          route.query ? "可试试缩短关键词，或使用 K、E 开头的资料编号。" : "例如「生成函数」「Dijkstra」或「E03-09-2」。"));
  }

  function reference() {
    const order = ["quick", "checks", "index", "scope", "slides", "assignments", "plan", "pending"];
    return `<div class="reader-layout">
      <aside class="panel section-rail" aria-label="资料导航"><div class="rail-top rail-caption">复习资料</div>
        <nav class="rail-list">${order.map(id => `<a class="rail-item reference-item" href="#ref/${id}"
          ${id === route.item.id ? 'aria-current="page"' : ""}>${escape(db.referenceById[id].title)}</a>`).join("")}</nav></aside>
      <section class="panel paper reference-paper"><div class="paper-heading"><h1 tabindex="-1" id="page-title">${escape(route.item.title)}</h1></div>
        ${offlineEdition ? "" : '<p class="muted">网页保留教材页码与课件张数作为出处。</p>'}
        ${route.item.id === "plan" ? '<p class="crash-goal">下方为此前的复习计划。本次考试为 2026 年 12 月 2 日，当前建议见 <a href="#crash">速成路线</a>。</p>' : ""}
        <article class="markdown">${repairs.reference(route.item, math)}</article></section>
    </div>`;
  }

  function records() {
    const reviews = db.topics.filter(item => getLevel("topics", item.id) === "review");
    const mistakes = model.mistakeList(db, store);
    const status = store.storageStatus();
    return header("学习记录", "学习状态、作答草稿和自评使用当前浏览器的本地存储。") +
      `<section class="panel record-toolbar"><div><h2>备份与恢复</h2>
        <p class="muted">支持导入第 1、2、3 版备份，合并讲义、练习、复习和模拟考试记录。冲突草稿可在本页查看。</p>
        ${offlineEdition ? "" : '<p class="muted">网页和离线版各自保存进度。可以从离线版导出学习记录，再在此导入。</p>'}</div>
        <div class="record-actions"><button type="button" class="button" id="import-records">导入并合并</button>
        <button type="button" class="button button-primary" id="export-records">导出学习记录</button></div>
        ${!status.persistent || status.loadError ? '<div class="source-warning">当前本地存储有异常。可导出当前页面的记录并在可保存的浏览器中导入。</div>' : ""}
      </section>
      <div class="record-grid">
        <section class="panel records-list"><h2>待复习知识点 <small>${reviews.length}</small></h2>
        ${reviews.map(item => `<a href="${studyHref(item.id)}"><span>${item.id}</span>${escape(item.title)}</a>`).join("") ||
          '<p class="muted">在讲义中标记「待复习」后即可在这里打开。</p>'}</section>
        <section class="panel records-list"><h2>错题本 <small>${mistakes.length}</small></h2>
        ${mistakes.map(item => `<a href="${exerciseHref(item.id, true)}"><span>${item.id}</span>${escape(item.title)}</a>`).join("") ||
          '<p class="muted">自评为「不会」或「部分掌握」的题会自动加入。</p>'}
        <a href="#papers/mistakes">打开真题错题</a></section>
      </div>` + learningPages.archives();
  }

  function lab() {
    const item = labs[route.lab];
    const topic = db.topicById[model.LAB_TOPICS[route.lab]];
    const returnTopic = route.from || topic.id;
    const options = Object.entries(labs).map(([key, lab]) => `<a href="${labHref(key)}" class="tab-link"
      ${key === route.lab ? 'aria-current="page"' : ""}>${lab.title}</a>`).join("");
    const path = item.prerequisites?.length ? `<nav class="lab-study-path" aria-label="本实验关联课程">
      <span>前置知识 ${item.prerequisites.map(id => `<a href="${studyHref(id)}">${escape(db.topicById[id].title)}</a>`).join(" · ")}</span>
      <a href="#practice/${topic.id}">练习本算法</a><a href="#crash">返回速成路线</a></nav>` : "";
    const returnHref = route.paperQuestion ? "#papers/" + route.paperQuestion.id :
      route.returnStudy?.href || studyHref(returnTopic, route.studyMode);
    return `<nav class="tab-links lab-tabs" aria-label="选择算法实验">${options}</nav>` +
      header(item.title, item.subtitle, `<a class="button" id="lab-return-topic"
        href="${escape(returnHref)}">${route.paperQuestion ? "回到原题" : route.from ? "回到原课" : "回看讲义"}</a>`) +
      path + warning([...new Set(topic.issues.concat(db.topicById[returnTopic].issues))]) + '<div id="lab"></div>';
  }

  function openSourceLinksInNewTab(root) {
    for (const link of root.querySelectorAll('a[href^="../"], a[href^="file:"]')) {
      link.target = "_blank";
      link.rel = "noopener";
    }
  }

  function render() {
    const openManagement = container.querySelector("#lesson-management[open]") ? activeItem : null;
    activeItem = null;
    const page = {
      crash: route.summary ? crashPages.summary : () => crashPages.home() + paperPages.focusList(), practice: () => crashPages.bankPage(route),
      study: () => route.chapter || route.item ? studyReader() : overview(),
      exercises: practice, papers: () => paperPages.page(route), stars, search: searchPage, ref: reference, records, lab,
      review: () => learningPages.reviewPage(route), exam: () => learningPages.examPage(route), stats: learningPages.statsPage,
      missing: () => header("页面未找到") + empty("链接无法定位", "请从章节入口重新选择。", "#study", "返回学习中心")
    };
    stopLab?.();
    stopLab = null;
    container.innerHTML = page[route.view]();
    if (openManagement && route.view === "study" && openManagement === activeItem) {
      container.querySelector("#lesson-management").open = true;
    }
    const draft = container.querySelector("#exercise-draft");
    if (draft) draft.value = store.get("exercises", activeItem.id).draft;
    if (route.view === "exam") learningPages.syncSetup();
    if (route.view === "lab") {
      stopLab = labs[route.lab].mount(container.querySelector("#lab"), db.topicById[model.LAB_TOPICS[route.lab]], route.sample);
    }
    globalThis.ReviewMath.render(container);
    openSourceLinksInNewTab(container);
    const fast = route.view === "study" && route.studyMode === "crash";
    for (const nav of document.querySelectorAll("[data-nav]")) {
      if (nav.dataset.nav === (fast ? "crash" : route.view)) nav.setAttribute("aria-current", "page");
      else nav.removeAttribute("aria-current");
    }
    const breadcrumb = document.querySelector("#breadcrumb");
    breadcrumb.textContent = fast ? "速成路线" : views[route.view] + (
      route.view === "study" && activeItem ? " / " + chapterLabel(activeItem.chapter) : ""
    );
    document.title = views[route.view] + " · 算法复习器";
    storageLabel();
  }

  function openRoute() {
    store.sync();
    const next = model.parseRoute(location.hash, db);
    const topic = next.view === "study" ? next.item || db.topicById[next.chapter?.topics[0]] : null;
    const returning = route?.view === "lab" && topic?.id === route.from && next.studyMode === (route.studyMode ?? "chapter") ?
      route.returnStudy : null;
    if (next.view === "lab" && next.from && route?.view === "study" &&
        activeItem?.id === next.from && route.studyMode === (next.studyMode ?? "chapter")) {
      next.returnStudy = { href: route.href, mode: state.lessonMode, scroll: window.scrollY };
    }
    if (topic && (route?.view !== "study" || topic !== activeItem)) {
      state.lessonMode = returning?.mode ?? "plain";
    }
    if (topic) store.visit(topic.id, next.studyMode);
    if (next.view === "exercises") {
      if (next.chapter) state.chapterFilter = next.chapter.number;
      else if (!next.item) state.chapterFilter = 0;
      else if (state.chapterFilter && next.item.chapter !== state.chapterFilter) state.chapterFilter = next.item.chapter;
    }
    if (next.view === "search") queryInput.value = next.query;
    state.revealed = Boolean(next.reveal);
    state.hints = false;
    route = { ...next, href: location.hash };
    setMenu(false);
    render();
    window.scrollTo(0, returning?.scroll ?? 0);
    if (topic && !returning && window.matchMedia("(max-width: 635px)").matches) {
      container.querySelector(".study-reader .paper-heading").scrollIntoView({ block: "start" });
    }
    const anchor = route.anchor ? document.getElementById(route.anchor) : null;
    if (anchor && container.contains(anchor)) {
      anchor.scrollIntoView({ block: "start" });
    } else {
      document.querySelector("#page-title")?.focus({ preventScroll: true });
    }
  }

  function toggleDisclosure(button, target, show, content, openLabel, closeLabel) {
    const section = document.querySelector(target);
    section.innerHTML = show ? content() : "";
    if (show) {
      globalThis.ReviewMath.render(section);
      openSourceLinksInNewTab(section);
    }
    section.hidden = !show;
    button.setAttribute("aria-expanded", String(show));
    button.textContent = show ? closeLabel : openLabel;
  }

  function exportRecords() {
    const blob = new Blob([store.exportJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "算法复习记录-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("已生成学习记录备份。");
  }

  const learningPages = globalThis.ReviewLearningPages.create({
    db, store, status: model.STATUS, root: container, escape, header, empty, badge, metric, progressBar, warning,
    starFields, starSolution, solutionBody, relatedTopics, go, render, showToast, storageLabel
  });
  const crashPages = globalThis.ReviewCrashPages.create({
    db, store, root: container, escape, rich: lessonText, header, badge, warning, render, storageLabel, labLink
  });
  const paperPages = globalThis.ReviewPaperPages.create({ db, store, root: container, header, go, render, storageLabel, labLink });

  function tickExams() {
    const running = Object.values(store.learning().exams).some(exam => exam.submittedAt === null);
    if (!running) return;
    const wasOpen = route.view === "exam" && route.id && store.getExam(route.id)?.submittedAt === null;
    const expired = store.sync();
    if (route.view === "exam" && (expired || (wasOpen && store.getExam(route.id).submittedAt !== null))) render();
    learningPages.updateClock(route);
  }

  container.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    if (learningPages.click(button, route) || paperPages.click(button, route)) return;
    if (crashPages.click(button)) return;
    if (route.view === "study" && button.dataset.crashLesson) {
      if (button.dataset.crashLesson === "skip") {
        store.skipLessonReview(activeItem.id);
        go(flowFor(activeItem).nextHref);
      } else {
        crashPages.complete(activeItem.id);
        render();
        container.querySelector("#crash-finish-heading")?.focus();
      }
    } else if (route.view === "study" && button.hasAttribute("data-chapter-complete")) {
      store.completeTopic(activeItem.id);
      render();
      container.querySelector("#study-next")?.focus();
    } else if (button.dataset.lessonMode && route.view === "study") {
      const fromEnd = Boolean(button.closest(".lesson-secondary"));
      state.lessonMode = button.dataset.lessonMode;
      render();
      if (fromEnd) container.querySelector(".lesson-modes")?.scrollIntoView({ block: "start" });
      container.querySelector('.lesson-modes [data-lesson-mode="' + state.lessonMode + '"]')?.focus({ preventScroll: true });
    } else if (button.dataset.rating && activeItem) {
      store.update(button.dataset.rating, activeItem.id, { level: button.dataset.level }, route.reviewing ? "review" : "practice");
      // Keep the same question visible when a mastery rating removes it from a filter.
      if (!route.item && route.view === "exercises") route = { ...route, item: activeItem };
      if (!route.item && route.view === "stars") route = { ...route, item: activeItem };
      render();
      container.querySelector(`[data-rating="${button.dataset.rating}"][data-level="${button.dataset.level}"]`)?.focus({ preventScroll: true });
      showToast(route.reviewing ? "已记录本次复习。" : "已更新自评或学习状态。");
    } else if (button.id === "reveal-exercise") {
      state.revealed = !state.revealed;
      toggleDisclosure(button, "#exercise-solution", state.revealed, () => solutionBody(activeItem), "查看解析", "收起解析");
    } else if (button.id === "reveal-star") {
      state.revealed = !state.revealed;
      toggleDisclosure(button, "#star-solution", state.revealed, () => starSolution(activeItem), "揭晓参考答案", "收起参考答案");
    } else if (button.id === "star-hints") {
      state.hints = !state.hints;
      toggleDisclosure(button, "#hint-body", state.hints, () => hintBody(activeItem), "显示提示", "收起提示");
    } else if (button.id === "random-star") {
      const selected = model.pickStar(model.availableStars(db, store, state.onlyUnmastered), activeItem?.id);
      if (selected) go("#stars/" + selected.id);
    } else if (button.dataset.searchType) {
      state.searchType = button.dataset.searchType;
      render();
      container.querySelector(`[data-search-type="${state.searchType}"]`)?.focus({ preventScroll: true });
    } else if (button.id === "export-records") {
      exportRecords();
    } else if (button.id === "import-records") {
      importInput.click();
    }
  });

  container.addEventListener("change", event => {
    const field = event.target;
    if (route.view === "papers" && paperPages.change(field, route)) return;
    if (field.id === "exam-chapter" || field.name === "exam-type") {
      learningPages.syncSetup();
    } else if (field.id === "study-chapter") {
      go(studyHref(db.chapterByNumber[Number(field.value)].id));
    } else if (field.id === "crash-bank-topic") {
      go("#practice/" + field.value);
    } else if (field.id === "exercise-chapter") {
      const number = Number(field.value);
      const root = route.mistakeMode ? "#exercises/mistakes" : "#exercises";
      go(number ? root + "/" + db.chapterByNumber[number].id : root);
    } else if (field.id === "only-unmastered") {
      state.onlyUnmastered = field.checked;
      const pool = model.availableStars(db, store, state.onlyUnmastered);
      if (!pool.some(item => item.id === activeItem?.id)) go(pool[0] ? "#stars/" + pool[0].id : "#stars");
      else {
        render();
        document.querySelector("#only-unmastered").focus();
      }
    }
  });

  container.addEventListener("input", event => {
    const field = event.target;
    if (learningPages.input(field, route) || crashPages.input(field) || paperPages.input(field, route)) return;
    if (!activeItem) return;
    if (field.id === "exercise-draft") {
      store.update("exercises", activeItem.id, { draft: field.value });
    } else if (field.id === "star-reasoning") {
      store.update("stars", activeItem.id, { reasoning: field.value });
    } else if (field.dataset.blank !== undefined) {
      const blanks = [...container.querySelectorAll("[data-blank]")].map(input => input.value);
      store.update("stars", activeItem.id, { blanks });
    } else {
      return;
    }
    storageLabel();
  });

  container.addEventListener("submit", event => {
    if (!crashPages.submit(event)) learningPages.submit(event);
  });

  importInput.addEventListener("change", async () => {
    const file = importInput.files[0];
    if (!file) return;
    try {
      const result = store.importJson(await file.text());
      render();
      showToast("已合并 " + (result.merged + result.additional) + " 条记录。" +
        (result.skipped ? " 跳过 " + result.skipped + " 个未知编号。" : "") +
        (result.saved ? "" : " 当前浏览器无法持久保存。"));
    } catch (error) {
      showToast("导入失败：" + error.message);
    } finally {
      importInput.value = "";
    }
  });

  document.querySelector("#search-form").addEventListener("submit", event => {
    event.preventDefault();
    state.searchType = "all";
    const text = queryInput.value.trim();
    go(text ? "#search/" + encodeURIComponent(text) : "#search");
  });
  document.addEventListener("keydown", event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      queryInput.focus();
      queryInput.select();
    }
    if (event.key === "Escape" && document.body.classList.contains("menu-open")) {
      setMenu(false);
      menuButton.focus();
    }
  });
  menuButton.addEventListener("click", () => {
    const open = menuButton.getAttribute("aria-expanded") === "false";
    setMenu(open);
    if (open) (document.querySelector(".site-sidebar [aria-current=page]") || document.querySelector(".site-nav a")).focus();
  });
  document.addEventListener("click", event => {
    if (document.body.classList.contains("menu-open") && !event.target.closest("#site-sidebar,#menu-toggle")) setMenu(false);
  });
  document.querySelector("#skip").addEventListener("click", () => container.focus());
  window.addEventListener("hashchange", openRoute);
  openRoute();
  setInterval(tickExams, 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tickExams(); });
}());
