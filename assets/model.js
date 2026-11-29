(function () {
  "use strict";

  const node = typeof module === "object" && module.exports;
  const learning = node ? require("./learning.js") : globalThis.ReviewLearning;
  const crash = node ? require("./crash-core.js") : globalThis.ReviewCrashCore;
  const past = node ? require("../content/past-papers.js") : globalThis.ReviewPastPapers;
  const LEGACY_STORAGE_KEY = "algorithm-review.progress.v1";
  const PREVIOUS_STORAGE_KEY = "algorithm-review.progress.v2";
  const STORAGE_KEY = "algorithm-review.progress.v3";
  const FORMAT = "algorithm-review-progress";
  const LAB_TOPICS = { tsp: "K06-01", quicksort: "K04-10", knapsack: "K07-09",
    merge: "K04-08", dijkstra: "K05-05", bagdp: "K06-05", queens: "K07-03",
    prim: "K05-08", kruskal: "K05-07", huffman: "K05-09", allocation: "K06-03",
    multistage: "K06-02", coloring: "K07-04", hamilton: "K07-07", extrema: "K04-07" };
  const RELATED_LAB_TOPICS = { dijkstra: ["K05-04"], bagdp: ["K06-06"], allocation: ["K06-04"],
    coloring: ["K07-05", "K07-06"], hamilton: ["K07-08"], merge: ["K02-03", "K04-09"] };
  const labsForTopic = id => Object.keys(LAB_TOPICS).filter(key => LAB_TOPICS[key] === id || RELATED_LAB_TOPICS[key]?.includes(id));
  const studyModes = ["chapter", "crash"];
  const studyHref = (id, mode) => "#study/" + id + (mode === "crash" ? "/crash" : "");
  const STATUS = {
    topics: { new: "未标记", studied: "已学习", review: "待复习", mastered: "已掌握" },
    exercises: { new: "未自评", review: "不会", partial: "部分掌握", mastered: "已掌握" },
    stars: { new: "未自评", review: "不会", partial: "部分掌握", mastered: "已掌握" }
  };
  const groups = Object.keys(STATUS);
  const draftFields = { topics: [], exercises: ["draft"], stars: ["blanks", "reasoning"], papers: ["draft"] };
  const paperLevels = ["new", "review", "partial", "mastered"];
  const isRecord = obj => obj && typeof obj === "object" && !Array.isArray(obj);

  function catalog(data) {
    const index = list => Object.fromEntries(list.map(item => [item.id, item]));
    const db = {
      ...data,
      chapterById: index(data.chapters),
      chapterByNumber: Object.fromEntries(data.chapters.map(chapter => [chapter.number, chapter])),
      topicById: index(data.topics),
      exerciseById: index(data.exercises),
      starById: index(data.stars),
      referenceById: index(data.references),
      issueById: index(data.issues),
      paperById: index(past.papers),
      paperQuestionById: index([...past.questions, ...past.variants])
    };
    db.tasks = learning.tasksFor(db);
    db.taskByKey = Object.fromEntries(db.tasks.map(task => [task.key, task]));
    return db;
  }

  function parseRoute(hash, db) {
    let parts;
    try {
      parts = hash.replace(/^#/, "").split("/").map(decodeURIComponent);
    } catch {
      return { view: "missing" };
    }
    const [view, id, tail, last] = parts;
    if ((!view || view === "crash") && !id) {
      return { view: "crash" };
    } else if (view === "crash" && id === "summary" && !tail) {
      return { view, summary: true };
    } else if (view === "study") {
      if (!id) return { view: "study" };
      if (Object.hasOwn(db.chapterById, id) && !tail) return { view, chapter: db.chapterById[id], studyMode: "chapter" };
      if (Object.hasOwn(db.topicById, id) && !last && (!tail || ["review", "crash"].includes(tail))) {
        return { view, item: db.topicById[id], reviewing: tail === "review", studyMode: tail === "crash" ? "crash" : "chapter" };
      }
    } else if (view === "practice") {
      if (!id) return { view };
      if (Object.hasOwn(db.topicById, id) && !last && (!tail || crash.questionTopic(tail) === id)) {
        return { view, item: db.topicById[id], questionId: tail };
      }
    } else if (view === "exercises") {
      const mistakeMode = id === "mistakes";
      const selection = mistakeMode ? tail : id;
      const reveal = (mistakeMode ? last : tail) === "solution";
      if (!selection) return { view, mistakeMode };
      if (Object.hasOwn(db.chapterById, selection)) {
        return { view, mistakeMode, chapter: db.chapterById[selection] };
      }
      if (Object.hasOwn(db.exerciseById, selection)) {
        return { view, mistakeMode, item: db.exerciseById[selection], reveal, reviewing: !mistakeMode && tail === "review" };
      }
    } else if (view === "papers" && !last) {
      if (!tail && (!id || ["mistakes", "variants", "index"].includes(id))) return { view, filter: id };
      if (!tail && Object.hasOwn(db.paperById, id)) return { view, paper: db.paperById[id] };
      if (Object.hasOwn(db.paperById, id) && Object.hasOwn(db.topicById, tail)) return { view, paper: db.paperById[id], topic: db.topicById[tail] };
      if (!tail && Object.hasOwn(db.paperQuestionById, id)) return { view, question: db.paperQuestionById[id] };
      if (id === "topic" && Object.hasOwn(db.topicById, tail)) return { view, topic: db.topicById[tail] };
    } else if (view === "stars") {
      if (!id) return { view };
      if (Object.hasOwn(db.starById, id)) return { view, item: db.starById[id], reviewing: tail === "review" };
    } else if (view === "review") {
      if (!tail && (!id || ["history", "removed"].includes(id))) return { view, tab: id || "queue" };
    } else if (view === "exam") {
      if (!id) return { view };
      if (learning.validId(id) && !last && (!tail || /^[1-9]\d{0,2}$/.test(tail))) {
        return { view, id, itemIndex: tail ? Number(tail) - 1 : 0 };
      }
    } else if (view === "stats") {
      if (!id) return { view };
    } else if (view === "ref") {
      const name = id || "quick";
      if (Object.hasOwn(db.referenceById, name)) return { view, item: db.referenceById[name], anchor: tail };
    } else if (view === "lab") {
      const lab = id || "tsp";
      if (tail === "paper" && Object.hasOwn(LAB_TOPICS, lab) && Object.hasOwn(db.paperQuestionById, last)) {
        const question = db.paperQuestionById[last];
        const example = past.cases[question.case || question.relatedCase];
        const kind = question.relatedCase ? "multistage" : example?.kind;
        if (lab === kind) {
          return { view, lab, paperQuestion: question, sample: { ...example, kind } };
        }
      }
      if ((!last || last === "crash") && Object.hasOwn(LAB_TOPICS, lab)) {
        if (!tail && !last) return { view, lab };
        if (db.topicById[tail] && labsForTopic(tail).includes(lab)) {
          return { view, lab, from: tail, ...(last ? { studyMode: last } : {}) };
        }
      }
    } else if (view === "records") {
      return { view };
    } else if (view === "search") {
      return { view, query: id || "" };
    }
    return { view: "missing" };
  }

  function studyStep(order, id) {
    const at = order.indexOf(id);
    if (at === -1) return null;
    return { number: at + 1, total: order.length, previous: order[at - 1] ?? null, next: order[at + 1] ?? null };
  }

  function resumeStudy(order, completed, last, pending = false) {
    const at = order.indexOf(last);
    if (at !== -1 && (pending || !completed.has(last))) return last;
    return order.slice(at + 1).find(id => !completed.has(id)) ?? order.find(id => !completed.has(id)) ?? null;
  }

  function normalized(text) {
    return String(text).normalize("NFKC").toLowerCase().replace(/[−–—]/g, "-");
  }

  function searchIndex(db) {
    const topicEntries = db.topics.map(item => ({
      id: item.id, title: item.title, text: item.text, chapter: item.chapter,
      type: "topic", href: "#study/" + item.id, keywords: item.indexTitle + " " + item.skill
    }));
    const exerciseEntries = db.exercises.map(item => ({
      id: item.id, title: item.title, text: item.questionText, chapter: item.chapter,
      type: "exercise", href: "#exercises/" + item.id, keywords: item.kind + " " + item.difficulty
    }));
    return [...topicEntries, ...exerciseEntries].map(entry => {
      const titleKey = normalized(entry.id + " " + entry.title);
      const chapterTitle = db.chapterByNumber[entry.chapter].title;
      const metadata = "第" + entry.chapter + "章 " + chapterTitle + " " + entry.keywords;
      const fullText = normalized(entry.text);
      return { ...entry, titleKey, fullText, searchable: titleKey + " " + normalized(metadata) + " " + fullText };
    });
  }

  function search(index, query) {
    const cleaned = normalized(query).trim();
    if (!cleaned) return [];
    const terms = [...new Set(cleaned.split(/\s+/))];
    const found = [];
    for (const entry of index) {
      if (!terms.every(term => entry.searchable.includes(term))) continue;
      const score = (normalized(entry.id) === cleaned ? 100 : 0) +
        terms.reduce((sum, term) => sum + (entry.titleKey.includes(term) ? 8 : 1), 0);
      const position = terms.map(term => entry.fullText.indexOf(term)).find(i => i >= 0) ?? 0;
      const start = Math.max(0, position - 24);
      const excerpt = entry.text.slice(start, start + 106);
      const snippet = (start ? "…" : "") + excerpt + (start + excerpt.length < entry.text.length ? "…" : "");
      found.push({ ...entry, score, snippet });
    }
    return found.sort((a, b) => b.score - a.score);
  }

  function blankProgress() {
    return { format: FORMAT, version: 3, topics: {}, exercises: {}, stars: {}, lastTopic: null,
      study: { visits: {}, positions: {} }, learning: learning.blank(), crash: crash.blank(), papers: {} };
  }

  function defaultEntry(group) {
    const base = { level: "new", updatedAt: 0, ratingAt: 0 };
    if (group === "exercises" || group === "papers") return { ...base, draft: "", draftAt: 0 };
    if (group === "stars") return { ...base, blanks: [], blanksAt: 0, reasoning: "", reasoningAt: 0 };
    return base;
  }

  const validTime = learning.time;
  const hasDraft = value => typeof value === "string" ? value.length > 0 : value.some(text => text.length > 0);

  function cleanEntry(group, entry, name, db) {
    if (!isRecord(entry) || !(group === "papers" ? paperLevels.includes(entry.level) : Object.hasOwn(STATUS[group], entry.level)) ||
        !validTime(entry.updatedAt)) {
      throw new Error("记录状态无效：" + name);
    }
    const clean = {
      level: entry.level, updatedAt: entry.updatedAt,
      ratingAt: entry.ratingAt ?? (entry.level === "new" ? 0 : entry.updatedAt)
    };
    if (group === "topics") {
      const completedAt = entry.completedAt ?? (["studied", "mastered"].includes(clean.level) ? clean.ratingAt : 0);
      if (!validTime(completedAt) || completedAt > clean.updatedAt) throw new Error("完成时间无效：" + name);
      if (completedAt) clean.completedAt = completedAt;
    }
    if (group === "exercises" || group === "papers") {
      if (typeof entry.draft !== "string" || (group === "papers" && entry.draft.length > 6000)) throw new Error("作答内容无效：" + name);
      clean.draft = entry.draft;
    }
    if (group === "stars") {
      const count = db.starById[name].blanks.length;
      if (typeof entry.reasoning !== "string" || !Array.isArray(entry.blanks) ||
          entry.blanks.length > count || !entry.blanks.every(blank => typeof blank === "string")) {
        throw new Error("星标作答无效：" + name);
      }
      clean.blanks = entry.blanks.slice();
      clean.reasoning = entry.reasoning;
    }
    for (const field of draftFields[group]) {
      clean[field + "At"] = entry[field + "At"] ?? (hasDraft(clean[field]) ? entry.updatedAt : 0);
    }
    if (!["ratingAt", ...draftFields[group].map(field => field + "At")].every(field =>
      validTime(clean[field]) && clean[field] <= clean.updatedAt)) throw new Error("记录时间无效：" + name);
    return clean;
  }

  function validateProgress(raw, db) {
    const input = JSON.parse(raw);
    if (!isRecord(input) || input.format !== FORMAT || ![1, 2, 3].includes(input.version)) {
      throw new Error("请选择本复习器导出的第 1、2 或 3 版 JSON 学习记录。");
    }
    const data = blankProgress();
    const lookup = { topics: db.topicById, exercises: db.exerciseById, stars: db.starById };
    let skipped = 0;
    for (const group of groups) {
      if (!isRecord(input[group])) throw new Error("学习记录缺少分类：" + group);
      for (const [id, entry] of Object.entries(input[group])) {
        if (!Object.hasOwn(lookup[group], id)) {
          skipped++;
          continue;
        }
        data[group][id] = cleanEntry(group, entry, id, db);
      }
    }
    if (input.lastTopic !== null) {
      if (!isRecord(input.lastTopic) || typeof input.lastTopic.id !== "string" || !validTime(input.lastTopic.updatedAt)) {
        throw new Error("上次学习位置无效。");
      }
      if (Object.hasOwn(db.topicById, input.lastTopic.id)) {
        data.lastTopic = { id: input.lastTopic.id, updatedAt: input.lastTopic.updatedAt };
      } else {
        skipped++;
      }
    }
    if (input.version === 3 && input.study !== undefined) {
      const { visits, positions } = isRecord(input.study) ? input.study : {};
      if (!isRecord(visits) || !isRecord(positions)) throw new Error("学习位置格式无效。");
      for (const [id, at] of Object.entries(visits)) {
        if (!Object.hasOwn(db.topicById, id)) { skipped++; continue; }
        if (!validTime(at)) throw new Error("知识点打开时间无效：" + id);
        data.study.visits[id] = at;
      }
      for (const mode of studyModes) {
        if (!Object.hasOwn(positions, mode)) continue;
        const position = positions[mode];
        if (!isRecord(position) || typeof position.id !== "string" || !validTime(position.updatedAt)) {
          throw new Error("路线位置无效。");
        }
        if (!Object.hasOwn(db.topicById, position.id)) { skipped++; continue; }
        data.study.positions[mode] = { id: position.id, updatedAt: position.updatedAt };
        data.study.visits[position.id] = Math.max(data.study.visits[position.id] ?? 0, position.updatedAt);
      }
    } else if (data.lastTopic) {
      data.study.positions.chapter = data.lastTopic;
      data.study.visits[data.lastTopic.id] = data.lastTopic.updatedAt;
    }
    if (input.version >= 2) {
      const advanced = learning.clean(input.learning, db, STATUS);
      data.learning = advanced.data;
      skipped += advanced.skipped;
    }
    if (input.version === 3) {
      const course = crash.clean(input.crash, db);
      data.crash = course.data;
      skipped += course.skipped;
      if (input.papers !== undefined) {
        if (!isRecord(input.papers)) throw new Error("真题作答记录格式无效。");
        for (const [id, entry] of Object.entries(input.papers)) {
          if (!Object.hasOwn(db.paperQuestionById, id)) { skipped++; continue; }
          data.papers[id] = cleanEntry("papers", entry, id, db);
        }
      }
    }
    return { data, skipped };
  }

  function makeStore(db, storage, clock = Date.now) {
    let data = blankProgress();
    let persistent = Boolean(storage);
    const unreadable = new Set();
    const lastRaw = new Map();
    refreshStored();

    function mergeEntry(group, id, old, entry, keepArchives) {
      const next = { ...old };
      if (old.ratingAt < entry.ratingAt) {
        next.level = entry.level;
        next.ratingAt = entry.ratingAt;
      }
      if (entry.completedAt) next.completedAt = Math.min(old.completedAt ?? entry.completedAt, entry.completedAt);
      for (const field of draftFields[group]) {
        const revision = field + "At";
        const newer = old[revision] < entry[revision] || (old[revision] === entry[revision] &&
          !hasDraft(old[field]) && hasDraft(entry[field]));
        if (keepArchives && JSON.stringify(old[field]) !== JSON.stringify(entry[field])) {
          const alternate = newer ? old : entry;
          if (hasDraft(alternate[field])) {
            learning.archive(data.learning, {
              key: learning.keyFor(group, id), field, value: alternate[field], at: alternate[revision], exam: null
            });
          }
        }
        if (newer) {
          next[field] = entry[field];
          next[revision] = entry[revision];
        }
      }
      next.updatedAt = Math.max(old.updatedAt, entry.updatedAt);
      return next;
    }

    function mergeLatest(incoming, keepArchives = false) {
      learning.checkExamMatches(data.learning, incoming.learning);
      const archiveCount = data.learning.archives.length;
      let merged = 0;
      for (const group of [...groups, "papers"]) {
        for (const [id, entry] of Object.entries(incoming[group])) {
          const old = data[group][id];
          const next = old ? mergeEntry(group, id, old, entry, keepArchives && group !== "papers") : entry;
          if (!old || Object.keys(next).some(field => next[field] !== old[field])) {
            data[group][id] = next;
            merged++;
          }
        }
      }
      const last = incoming.lastTopic;
      if (last && (!data.lastTopic || data.lastTopic.updatedAt < last.updatedAt)) data.lastTopic = last;
      for (const [id, at] of Object.entries(incoming.study.visits)) {
        data.study.visits[id] = Math.max(data.study.visits[id] ?? 0, at);
      }
      for (const [mode, position] of Object.entries(incoming.study.positions)) {
        const previous = data.study.positions[mode];
        const newer = !previous || position.updatedAt > previous.updatedAt ||
          (position.updatedAt === previous.updatedAt && position.id < previous.id);
        if (newer) data.study.positions[mode] = position;
      }
      const archived = data.learning.archives.length - archiveCount;
      return { merged, additional: learning.merge(data.learning, incoming.learning, keepArchives) +
        crash.merge(data.crash, incoming.crash) + archived };
    }

    function refreshStored() {
      for (const key of [STORAGE_KEY, PREVIOUS_STORAGE_KEY, LEGACY_STORAGE_KEY]) {
        try {
          const raw = storage?.getItem(key);
          if (raw && raw !== lastRaw.get(key)) mergeLatest(validateProgress(raw, db).data, key !== STORAGE_KEY);
          lastRaw.set(key, raw);
          unreadable.delete(key);
        } catch {
          unreadable.add(key);
        }
      }
    }

    function persist() {
      if (unreadable.has(STORAGE_KEY) || !storage) return false;
      try {
        const raw = JSON.stringify(data);
        storage.setItem(STORAGE_KEY, raw);
        lastRaw.set(STORAGE_KEY, raw);
        persistent = true;
      } catch {
        persistent = false;
      }
      return persistent;
    }

    function get(group, id) {
      return Object.hasOwn(data[group], id) ? data[group][id] : defaultEntry(group);
    }

    function applyUpdate(group, id, patch, source, now) {
      const key = learning.keyFor(group, id);
      if (!Object.hasOwn(db.taskByKey, key) || !learning.SOURCES.includes(source)) throw new Error("记录编号或来源无效。");
      const previous = get(group, id);
      const updatedAt = Math.max(now, previous.updatedAt + 1);
      const draft = { ...previous, ...patch, updatedAt };
      for (const field of draftFields[group]) if (Object.hasOwn(patch, field)) draft[field + "At"] = updatedAt;
      if (Object.hasOwn(patch, "level")) draft.ratingAt = updatedAt;
      if (group === "topics" && !draft.completedAt && ["studied", "mastered"].includes(draft.level)) draft.completedAt = updatedAt;
      const clean = cleanEntry(group, draft, id, db);
      data[group][id] = clean;
      if (Object.hasOwn(patch, "level") && clean.level !== "new") {
        learning.addEvent(data.learning, key, previous.level, clean.level, source, now, clean.ratingAt);
      }
    }

    function update(group, id, patch, source = "practice") {
      refreshStored();
      applyUpdate(group, id, patch, source, clock());
      return persist();
    }

    function updatePaper(id, field, value) {
      if (!Object.hasOwn(db.paperQuestionById, id) || !["draft", "level"].includes(field)) throw new Error("真题记录无效。");
      refreshStored();
      const previous = get("papers", id);
      if (previous[field] === value) return persistent;
      const updatedAt = Math.max(clock(), previous.updatedAt + 1);
      const revision = field === "draft" ? "draftAt" : "ratingAt";
      data.papers[id] = cleanEntry("papers", { ...previous, [field]: value, [revision]: updatedAt, updatedAt }, id, db);
      return persist();
    }

    function visit(id, mode = "chapter") {
      if (!Object.hasOwn(db.topicById, id) || !studyModes.includes(mode)) return persistent;
      refreshStored();
      if (id === data.study.positions[mode]?.id && id === data.lastTopic?.id) return persistent;
      const updatedAt = Math.max(clock(), (data.lastTopic?.updatedAt ?? 0) + 1,
        (data.study.positions[mode]?.updatedAt ?? 0) + 1, (data.study.visits[id] ?? 0) + 1);
      data.lastTopic = { id, updatedAt };
      data.study.positions[mode] = data.lastTopic;
      data.study.visits[id] = updatedAt;
      return persist();
    }

    function completeTopic(id) {
      refreshStored();
      if (!Object.hasOwn(db.topicById, id)) throw new Error("无法定位知识点。");
      if (crash.studiedTopics(db, data).has(id)) return persistent;
      const entry = get("topics", id);
      const now = clock();
      if (entry.level === "new") {
        applyUpdate("topics", id, { level: "studied" }, "practice", now);
      } else {
        const completedAt = Math.max(now, entry.updatedAt + 1);
        data.topics[id] = { ...entry, completedAt, updatedAt: completedAt };
      }
      return persist();
    }

    function completeLesson(id, questions, random) {
      refreshStored();
      if (!Object.hasOwn(db.topicById, id)) throw new Error("无法定位速成知识点。");
      if (data.crash.lessons[id]) return data.crash.lessons[id];
      const now = clock();
      const at = Math.max(1, now, ...Object.values(data.crash.lessons).map(row => row.at + 1));
      const question = crash.chooseReview(db, data, questions, id, now, random);
      const row = { at, question, decision: question ? "pending" : "skipped", finishedAt: question ? 0 : at };
      data.crash.lessons[id] = row;
      if (get("topics", id).level === "new") applyUpdate("topics", id, { level: "studied" }, "practice", now);
      persist();
      return row;
    }

    function recordPractice(question, outcome, lessonId = null) {
      refreshStored();
      if (!crash.hasQuestionTopic(db, question) || !crash.OUTCOMES.includes(outcome)) {
        throw new Error("速成练习记录无效。");
      }
      const row = lessonId === null ? null : data.crash.lessons[lessonId];
      if (lessonId !== null && (!row || row.question !== question || row.decision !== "pending" ||
          !crash.studiedTopics(db, data).has(crash.questionTopic(question)))) return false;
      const at = Math.max(1, clock(), (data.crash.results[question]?.at ?? 0) + 1, row?.at ?? 0);
      data.crash.results[question] = { at, outcome };
      if (row && outcome === "correct") data.crash.lessons[lessonId] = { ...row, decision: "correct", finishedAt: at };
      persist();
      return true;
    }

    function skipLessonReview(id) {
      refreshStored();
      const row = data.crash.lessons[id];
      if (row?.decision !== "pending") return false;
      data.crash.lessons[id] = { ...row, decision: "skipped", finishedAt: Math.max(clock(), row.at) };
      persist();
      return true;
    }

    function savePracticeDraft(key, answer) {
      if (!crash.validDraftKey(db, key) || typeof answer !== "string" || answer.length > 4000) {
        throw new Error("速成练习草稿无效。");
      }
      refreshStored();
      const old = data.crash.drafts[key];
      if ((old?.answer ?? "") === answer) return persistent;
      data.crash.drafts[key] = { answer, at: Math.max(1, clock(), (old?.at ?? 0) + 1) };
      return persist();
    }

    function importJson(raw) {
      const incoming = validateProgress(raw, db);
      refreshStored();
      const result = mergeLatest(incoming.data, true);
      learning.finishExpired(data.learning, clock());
      const saved = persist();
      return { ...result, skipped: incoming.skipped, saved };
    }

    function chooseReview(key, mode) {
      if (!Object.hasOwn(db.taskByKey, key) || !learning.QUEUE_MODES.includes(mode)) throw new Error("复习条目无效。");
      refreshStored();
      learning.setChoice(data.learning, key, mode, clock());
      return persist();
    }

    function setGoal(count) {
      if (!learning.integer(count, 1, learning.MAX_GOAL)) throw new Error("每日目标超出范围。");
      refreshStored();
      data.learning.goal = { count, at: Math.max(clock(), data.learning.goal.at + 1) };
      return persist();
    }

    function getExam(id) {
      return Object.hasOwn(data.learning.exams, id) ? data.learning.exams[id] : undefined;
    }

    function sync(now = clock()) {
      refreshStored();
      const expired = learning.finishExpired(data.learning, now);
      if (expired) persist();
      return expired;
    }

    function startExam(config, random) {
      sync();
      if (Object.values(data.learning.exams).some(exam => exam.submittedAt === null)) {
        throw new Error("已有进行中的模拟考试，请完成后再开新卷。");
      }
      const exam = learning.makeExam(db, config, clock(), random);
      const id = learning.newId();
      data.learning.exams[id] = exam;
      persist();
      return id;
    }

    function saveExamAnswer(id, key, patch) {
      const now = clock();
      sync(now);
      const exam = getExam(id);
      if (!exam?.items.includes(key) || exam.submittedAt !== null) return false;
      const previous = learning.answerFor(exam, key);
      exam.answers[key] = learning.cleanExamAnswer({ ...previous, ...patch, at: Math.max(now, previous.at + 1) },
        db.taskByKey[key]);
      persist();
      return true;
    }

    function submitExam(id) {
      sync();
      const exam = getExam(id);
      if (!exam || exam.submittedAt !== null) return false;
      const now = clock();
      if (exam.deadline !== null && now >= exam.deadline) learning.finishExpired(data.learning, now);
      else {
        exam.submittedAt = Math.max(now, exam.startedAt);
        exam.submission = "manual";
      }
      persist();
      return true;
    }

    function gradeExam(id, key, points) {
      sync();
      const exam = getExam(id);
      if (!exam?.items.includes(key) || exam.submittedAt === null || !learning.integer(points, 0, 2)) {
        throw new Error("交卷后才能对当前题目自评。");
      }
      if (exam.scores[key]?.points === points) return false;
      const now = clock();
      const task = db.taskByKey[key];
      applyUpdate(task.group, task.id, { level: learning.scoreLevel(points) }, "exam", now);
      exam.scores[key] = { points, at: Math.max(now, exam.submittedAt, (exam.scores[key]?.at ?? 0) + 1) };
      persist();
      return true;
    }

    return {
      get, update, updatePaper, visit, importJson, sync, chooseReview, setGoal, getExam, startExam, saveExamAnswer, submitExam, gradeExam,
      completeTopic, completeLesson, recordPractice, skipLessonReview, savePracticeDraft,
      learning: () => data.learning,
      crash: () => data.crash,
      studiedTopics: () => crash.studiedTopics(db, data),
      lastTopic: mode => (mode ? data.study.positions[mode] : data.lastTopic)?.id ?? null,
      hasVisited: id => Object.hasOwn(data.study.visits, id),
      practiceDraft: key => data.crash.drafts[key]?.answer ?? "",
      exportJson() {
        refreshStored();
        return JSON.stringify(data, null, 2);
      },
      storageStatus: () => ({ persistent, loadError: unreadable.size > 0 })
    };
  }

  function mistakeList(db, store) {
    return db.exercises.filter(item => ["review", "partial"].includes(store.get("exercises", item.id).level));
  }

  function availableStars(db, store, unmasteredOnly) {
    return unmasteredOnly ? db.stars.filter(item => store.get("stars", item.id).level !== "mastered") : db.stars;
  }

  function pickStar(list, current, random = Math.random) {
    const choices = list.length > 1 ? list.filter(item => item.id !== current) : list;
    return choices.length ? choices[Math.floor(random() * choices.length)] : null;
  }

  const api = { STATUS, STORAGE_KEY, PREVIOUS_STORAGE_KEY, LEGACY_STORAGE_KEY, LAB_TOPICS, labsForTopic, catalog, parseRoute,
    studyHref, studyStep, resumeStudy, searchIndex, search, makeStore, mistakeList, availableStars, pickStar };
  if (typeof module === "object" && module.exports) module.exports = api;
  else globalThis.ReviewModel = api;
}());
