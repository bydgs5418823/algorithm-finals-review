(function () {
  "use strict";

  const data = globalThis.ReviewPastPapers;
  const work = globalThis.ReviewPaperWork;
  const model = globalThis.ReviewModel;
  const guides = globalThis.ReviewPaperTeaching;
  const math = globalThis.ReviewMath;
  const { escape } = globalThis.ReviewLabPlayer;
  const label = item => ["", "一", "二", "三", "四"][item.section] + "·" + item.number;
  const related = id => data.questions.filter(row => row.topics.includes(id));
  const paperLink = item => "#papers/" + item.id;
  const assessment = { new: "未自评", review: "不会", partial: "还需练习", mastered: "已掌握" };
  const tags = item => item.types.map(type => `<span class="badge">${data.types[type]}</span>`).join("");
  const paperName = (item, db) => item.paper ? db.paperById[item.paper].title + " " + label(item) : "同类型变式";

  const orderFocus = [
    ["基本操作、增长阶和递推", "K01-03", ["K02-02","K01-05","K04-01"]],
    ["最小生成树、最短路和背包", "K05-06", ["K05-07","K05-08","K05-05","K05-03"]],
    ["动态规划的状态、边界和回推", "K06-03", ["K06-02","K06-01","K06-05"]],
    ["回溯树上如何试探和剪枝", "K07-01", ["K07-03","K07-04","K07-07","K07-09"]]
  ];

  function create({ db, store, root, header, go, render, storageLabel, labLink }) {
    let kind = "";
    let shown = null;
    const questionTopics = item => item.topics.map(id => db.topicById[id]);
    const link = (id, title) => `<a href="${model.studyHref(id)}">${escape(title ?? db.topicById[id].title)}</a>`;
    const sourceLine = item => item.paper ? `${paperName(item, db)} · ${item.points} 分` : "同类型变式";
    const mistakes = () => [...data.questions, ...data.variants].filter(row => ["review", "partial"].includes(store.get("papers", row.id).level));

    function card(item) {
      const status = store.get("papers", item.id).level;
      return `<section class="panel paper-list-item"><div class="paper-row-heading">
        <h3><a href="${paperLink(item)}">${escape(item.title)}</a></h3>
        <span>${escape(sourceLine(item))}</span></div>
        <p>${escape(item.stem)}</p>
        <div class="paper-tags">${tags(item)}${status !== "new" ? `<span class="badge badge-accent">${assessment[status]}</span>` : ""}</div>
      </section>`;
    }

    function controls(route) {
      return `<div class="paper-filters">
        <label>试卷<select id="paper-year"><option value="">全部试卷</option>
          ${data.papers.map(paper => `<option value="${paper.id}" ${route.paper?.id === paper.id ? "selected" : ""}>${escape(paper.title)}</option>`).join("")}</select></label>
        <label>知识点<select id="paper-topic"><option value="">全部知识点</option>
          ${db.topics.filter(topic => related(topic.id).length).map(topic => `<option value="${topic.id}"
            ${route.topic?.id === topic.id ? "selected" : ""}>${escape(topic.title)}</option>`).join("")}</select></label>
        <label>题型<select id="paper-kind"><option value="">全部题型</option>
          ${Object.entries(data.types).map(([id, title]) => `<option value="${id}" ${kind === id ? "selected" : ""}>${title}</option>`).join("")}</select></label>
      </div>`;
    }

    function browse(route) {
      const list = route.filter === "variants" ? data.variants : route.filter === "mistakes" ? mistakes() :
        data.questions.filter(item => (!route.paper || item.paper === route.paper.id) && (!route.topic || item.topics.includes(route.topic.id)));
      const visible = kind ? list.filter(item => item.types.includes(kind)) : list;
      const note = route.paper?.note ? `<p class="source-warning">${escape(route.paper.note)}</p>` : "";
      const rollup = route.paper ? `<p class="muted">${route.paper.points.map((points, i) =>
        data.sections[i] + " " + (points === null ? "缺页" : points + " 分")).join(" · ")}</p>` : "";
      const showSections = Boolean(route.paper);
      return header(route.paper?.title ?? route.topic?.title ?? (route.filter === "mistakes" ? "真题错题" :
        route.filter === "variants" ? "同类型变式" : "历年真题"), "按卷面核对题号、分值和数据。作答后可展开参考解析并自评。") +
        navigation() + controls(route) + note + rollup +
        `<p class="muted">${visible.length} 道${route.filter ? "" : "可辨认真题"}${kind ? " · " + data.types[kind] : ""}</p>` +
        (visible.length ? showSections ? data.sections.map((section, i) => {
          const items = visible.filter(item => item.section === i + 1);
          return items.length ? `<section class="paper-section"><h2>${section}</h2>${items.map(card).join("")}</section>` : "";
        }).join("") : `<div class="paper-question-list">${visible.map(card).join("")}</div>` :
          `<p class="panel paper">这里暂时没有符合条件的题。可以切换题型${route.filter === "mistakes" ? "，或先做一道题并标记为不会" : ""}。</p>`) +
        (route.topic ? variantsFor(route.topic.id) : "");
    }

    function navigation() {
      return `<nav class="paper-links" aria-label="真题专项导航">
        <a class="button" href="#papers">历年真题</a><a class="button" href="#papers/index">考点频次</a>
        <a class="button" href="#papers/variants">同类型变式</a><a class="button" href="#papers/mistakes">真题错题 ${mistakes().length}</a>
      </nav>`;
    }

    function variantsFor(id) {
      const items = data.variants.filter(item => item.topics.includes(id));
      return items.length ? `<section class="paper-section"><h2>同类型变式</h2>${items.map(card).join("")}</section>` : "";
    }

    function index() {
      const counts = db.topics.map(topic => {
        const rows = related(topic.id);
        return { topic, rows, occurrences: new Set(rows.map(row => row.paper)).size };
      }).filter(entry => entry.occurrences).sort((a, b) => b.occurrences - a.occurrences || b.rows.length - a.rows.length);
      return header("历年考点索引", "共有 4 套独立试卷。每个知识点按不同试卷计次，一题可以关联多个知识点。") + navigation() +
        `<section class="panel paper"><h2>怎样安排练习</h2><p>先按老师指定范围学习。历年题重在帮你判断应练哪种写法，四套样本的频次不能预测今年考什么。22 级卷末页缺失，频次取可辨认的下界。</p>
          <ul><li>4 套可辨认的填空均为 20 分，算法理解题均为 45 分。</li>
            <li>动态规划均有可辨认长题。2021—2022 卷资源分配 20 分，2022—2023 卷有多段图 10 分及背包整题 20 分，2023—2024 卷货郎担 20 分，22 级卷货郎担和资源分配各 15 分。</li>
            <li>4 套均可见最小生成树内容。3 套完整卷的末题考回溯，分别是三着色、哈密尔顿回路和五皇后；22 级卷可见填空，末题未知。</li>
            <li>快速排序仍是老师指定的星标重点。可辨认卷面未见独立快排题。</li></ul>
          <h3>试卷与复本</h3><ul>${data.papers.map(paper => `<li><a href="#papers/${paper.id}">${escape(paper.title)}</a> ·
            ${escape(paper.sources.join("；"))}${paper.note ? "。 " + escape(paper.note) : ""}</li>`).join("")}</ul>
        </section>` + work.table("教材知识点与真题的对应", ["知识点", "涉及试卷", "题号、分值与题型"], counts.map(({ topic, rows, occurrences }) => [
          topic.id, occurrences + "/4", { title: topic.title, id: topic.id, rows }
        ]), value => typeof value === "string" ? escape(value) :
          `<a href="#papers/topic/${value.id}">${escape(value.title)}</a><ul class="paper-index-items">${value.rows.map(row =>
            `<li><a href="${paperLink(row)}">${escape(sourceLine(row))}</a> · ${row.types.map(t => data.types[t]).join("、")}</li>`).join("")}</ul>`);
    }

    function question(item) {
      const entry = store.get("papers", item.id);
      const example = data.cases[item.case];
      const source = item.paper ? `${sourceLine(item)} · ${item.pages}` : "同类型变式 · 源自可辨认卷面的考查方法";
      const others = item.paper ? data.questions.filter(row => row.paper === item.paper) : data.variants;
      const position = others.indexOf(item);
      const match = data.variants.filter(row => row.variantOf === item.id);
      const main = questionTopics(item)[0];
      const formula = item.types.includes("formula") ? guides[main.id]?.formula : "";
      const module = item.relatedCase ? "multistage" : example?.kind;
      const hasPreset = Object.hasOwn(model.LAB_TOPICS, module);
      const experiment = hasPreset ? `<a href="#lab/${module}/paper/${item.id}">用本题数据逐步演示</a>` : labLink(main);
      const assigned = db.exercises.filter(question => question.related.includes(main.id)).slice(0, 3);
      return header(item.title, source) +
        `<nav class="paper-links" aria-label="相关练习">
          <a href="${item.paper ? "#papers/" + item.paper : "#papers/variants"}">${item.paper ? "返回本卷" : "返回变式列表"}</a>
          ${item.variantOf ? `<a href="#papers/${item.variantOf}">查看对应真题</a>` : ""}
          ${others[position - 1] ? `<a href="${paperLink(others[position - 1])}">上一题</a>` : ""}
          ${others[position + 1] ? `<a href="${paperLink(others[position + 1])}">下一题</a>` : ""}
        </nav>
        <section class="panel paper paper-task" data-paper-task="${item.id}">
          <div class="paper-tags">${tags(item)}</div>
          <h2>题目</h2><p>${escape(item.stem)}</p>${item.supplement ? `<p class="muted">${escape(item.supplement)}</p>` : ""}
          ${item.note ? `<p class="source-warning">${escape(item.note)}</p>` : ""}${work.input(example)}
          ${item.blankCode ? `<pre><code>${escape(item.blankCode)}</code></pre>` : ""}
          <label for="paper-draft"><strong>我的作答</strong></label>
          <textarea id="paper-draft" rows="5" maxlength="6000" placeholder="写下推导、表格、伪代码或搜索路径">${escape(entry.draft)}</textarea>
          <details class="paper-solution" ${shown === item.id ? "open" : ""} data-paper-solution="${item.id}">
            <summary>查看参考解析</summary><div class="paper-solution-body">
            <ol>${item.steps.map(step => `<li>${escape(step)}</li>`).join("")}</ol>
            ${formula ? math.display(formula) : ""}
            ${item.code ? `<pre><code>${escape(item.code)}</code></pre>` : ""}
            <div id="paper-case-answer">${example ? work.answer(example, item) : ""}</div>
            <div class="paper-tags" aria-label="自评">
              ${Object.entries(assessment).filter(([key]) => key !== "new").map(([key, title]) =>
                `<button type="button" class="button button-small" data-paper-level="${key}" aria-pressed="${entry.level === key}">${title}</button>`).join("")}
            </div></div>
          </details>
          <h3>回学与巩固</h3><div class="paper-links">${questionTopics(item).map(topic => link(topic.id)).join("")}
            ${experiment}<a href="#practice/${main.id}">基础练习</a>
            ${assigned.map(row => `<a href="#exercises/${row.id}">指定习题 ${escape(row.title)}</a>`).join("")}
            ${match.map(row => `<a href="${paperLink(row)}">${escape(row.title)}（变式）</a>`).join("")}</div>
        </section>`;
    }

    function teaching(topic) {
      const rows = related(topic.id);
      const practice = data.variants.filter(row => row.topics.includes(topic.id));
      const guide = guides[topic.id];
      if (!rows.length && !guide && !practice.length) return "";
      const count = new Set(rows.map(row => row.paper)).size;
      const forms = [...new Set(rows.flatMap(row => row.types))].map(type => data.types[type]).join("、");
      return `<details class="topic-paper-guide" ${topic.featured ? "open" : ""}><summary>考试怎么写${count ? ` · 涉及 ${count} 套历年卷` : ""}</summary>
        ${guide ? `<p>${escape(guide.lead)}</p><p><strong>跟算一步</strong> ${escape(guide.example)}</p>
          ${guide.formula ? math.display(guide.formula) : ""}
          <p><strong>卷面顺序</strong> ${escape(guide.writing)}</p><p><strong>检查</strong> ${escape(guide.check)}</p>` : ""}
        ${rows.length ? `<p class="muted">可辨认题型 ${escape(forms)}</p><ul class="paper-index-items">${rows.map(row =>
          `<li><a href="${paperLink(row)}">${escape(sourceLine(row) + " · " + row.title)}</a></li>`).join("")}</ul>` : ""}
        <div class="paper-links">${practice.map(row => `<a href="${paperLink(row)}">${escape(row.title)}（变式）</a>`).join("")}
          ${rows.length ? `<a href="#papers/topic/${topic.id}">按知识点练真题</a>` : ""}</div>
      </details>`;
    }

    function click(button, route) {
      if (route.view !== "papers" || !route.question) return false;
      const { question: item } = route;
      if (button.dataset.paperLevel) {
        store.updatePaper(item.id, "level", button.dataset.paperLevel);
        for (const rating of root.querySelectorAll("[data-paper-level]")) {
          rating.setAttribute("aria-pressed", String(rating === button));
        }
        shown = item.id;
        storageLabel();
        return true;
      }
      if (button.dataset.paperCell !== undefined) {
        const example = data.cases[item.case];
        const dataRun = work.run(example);
        const answer = root.querySelector("#paper-case-answer");
        const result = answer.querySelector("p:last-child");
        answer.innerHTML = work.allocationTable(dataRun, null, button.dataset.paperCell.split("/").map(Number)) + result.outerHTML;
        answer.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
        return true;
      }
      return false;
    }

    return {
      page: route => route.question ? question(route.question) : route.filter === "index" ? index() : browse(route), teaching, click,
      input(field, route) {
        if (!route.question || field.id !== "paper-draft") return false;
        store.updatePaper(route.question.id, "draft", field.value);
        storageLabel();
        return true;
      },
      change(field, route) {
        if (field.id === "paper-year" || field.id === "paper-topic") {
          const year = field.id === "paper-year" ? field.value : route.paper?.id;
          const topic = field.id === "paper-topic" ? field.value : route.topic?.id;
          go("#papers" + (year ? "/" + year : topic ? "/topic" : "") + (topic ? "/" + topic : ""));
          return true;
        }
        if (field.id !== "paper-kind") return false;
        kind = field.value;
        render();
        root.querySelector("#paper-kind").focus({ preventScroll: true });
        return true;
      },
      focusList() {
        return `<section class="panel paper-focus"><div class="section-heading"><div><h2>按真题练书面作答</h2>
          <p class="muted">先学本课，再练状态表、逐步选边、递推和搜索树。</p></div>
          <a class="button" href="#papers/index">看题号与分值</a></div>
          <ul>${orderFocus.map(([title, primary, ids]) => `<li><a href="${model.studyHref(primary, "crash")}">${title}</a>
            <span>${ids.map(id => link(id)).join(" · ")}</span></li>`).join("")}</ul></section>`;
      }
    };
  }

  globalThis.ReviewPaperPages = { create, related };
}());
