(function () {
  "use strict";

  const SCORE_LEVELS = ["review", "partial", "mastered"];
  const QUEUE_MODES = ["pin", "removed", "auto"];
  const SOURCES = ["practice", "review", "exam"];
  const EXAM_TYPES = ["exercises", "stars"];
  const MAX_MINUTES = 240;
  const MAX_GOAL = 121;
  const DAY = 86_400_000;
  const WEIGHT = { review: 60, partial: 45, new: 25, studied: 18, mastered: 5 };
  const INTERVAL = { review: 1, partial: 2, studied: 3, mastered: 7 };
  const kinds = { topics: "知识点", exercises: "指定习题", stars: "星标填空" };
  const paths = { topics: "study", exercises: "exercises", stars: "stars" };
  const weak = level => level === "review" || level === "partial";
  const record = value => value && typeof value === "object" && !Array.isArray(value);
  const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
  const time = value => Number.isSafeInteger(value) && value >= 0 && value <= 8_640_000_000_000_000;
  const keyFor = (group, id) => group + ":" + id;
  const own = (data, key) => Object.hasOwn(data, key) ? data[key] : undefined;
  const validId = id => typeof id === "string" && /^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.test(id);

  function newId() {
    return globalThis.crypto.randomUUID?.() ??
      Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
  }

  function dayKey(at) {
    const date = new Date(at);
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((value, i) =>
      String(value).padStart(i ? 2 : 4, "0")).join("-");
  }

  const dayNumber = key => Date.parse(key + "T00:00:00Z") / DAY;
  const dayFromNumber = number => new Date(number * DAY).toISOString().slice(0, 10);

  function validDay(value) {
    return typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value) &&
      Number.isInteger(dayNumber(value)) && dayFromNumber(dayNumber(value)) === value;
  }

  function tasksFor(db) {
    return Object.entries(kinds).flatMap(([group, kind]) => db[group].map(item => {
      const topic = group === "stars" ? db.topicById[item.id] : item;
      return {
        key: keyFor(group, item.id), id: item.id, group, kind, item,
        title: topic.title, chapter: topic.chapter, starred: Boolean(topic.starred), featured: Boolean(topic.featured),
        href: "#" + paths[group] + "/" + item.id
      };
    }));
  }

  function blank() {
    return { goal: { count: 5, at: 0 }, choices: {}, events: {}, exams: {}, archives: [] };
  }

  function setChoice(data, key, mode, now) {
    data.choices[key] = { mode, at: Math.max(now, (data.choices[key]?.at ?? 0) + 1) };
  }

  function addEvent(data, key, previous, level, source, now, revision) {
    data.events[newId()] = { key, previous, level, source, at: now, day: dayKey(now), revision };
    const choice = data.choices[key]?.mode;
    if ((source === "review" && choice === "pin") || (weak(level) && choice === "removed")) {
      setChoice(data, key, "auto", now);
    }
  }

  function history(data) {
    return Object.entries(data.events).map(([id, event]) => ({ id, ...event })).sort((a, b) =>
      b.at - a.at || b.revision - a.revision || b.id.localeCompare(a.id));
  }

  function recommend(db, store, now = Date.now()) {
    const data = store.learning();
    const todayKey = dayKey(now);
    const today = dayNumber(todayKey);
    const events = history(data);
    const byKey = Map.groupBy(events, event => event.key);
    const related = new Map();
    for (const exercise of db.exercises) {
      if (!weak(store.get("exercises", exercise.id).level)) continue;
      for (const id of exercise.related) if (!related.has(id)) related.set(id, exercise.id);
    }
    const available = [];
    const removed = [];
    for (const task of db.tasks) {
      const entry = store.get(task.group, task.id);
      const { level } = entry;
      const choice = data.choices[task.key]?.mode;
      if (choice === "removed") {
        removed.push(task);
        continue;
      }
      const association = task.group === "topics" && level !== "mastered" ? related.get(task.id) : null;
      const firstPriority = task.group === "stars" || task.featured;
      if (level === "new" && choice !== "pin" && !association && !firstPriority) continue;
      const recent = byKey.get(task.key) ?? [];
      const last = recent[0];
      const matching = last?.level === level && last.revision === entry.ratingAt ? last : null;
      let interval = INTERVAL[level] ?? 0;
      if (weak(level) && matching?.source !== "review") interval = 0;
      if (level === "mastered" && matching && recent[1]?.level === "mastered") interval = 14;
      const from = matching?.day ?? (entry.ratingAt ? dayKey(entry.ratingAt) : todayKey);
      const dueDay = choice === "pin" ? today : dayNumber(from) + interval;
      const failures = recent.slice(0, 3).filter(event => weak(event.level)).length;
      const priority = WEIGHT[level] + (choice === "pin" ? 1000 : 0) + (task.starred ? 8 : 0) +
        (task.featured ? 10 : 0) + (association ? 8 : 0) + failures * 6 +
        Math.min(14, Math.max(0, today - dueDay));
      available.push({ ...task, level, dueDay, due: dayFromNumber(dueDay), priority, failures, association,
        pinned: choice === "pin", last });
    }
    const due = available.filter(task => task.dueDay <= today).sort((a, b) =>
      b.priority - a.priority || a.dueDay - b.dueDay || a.key.localeCompare(b.key));
    const later = available.filter(task => task.dueDay > today).sort((a, b) =>
      a.dueDay - b.dueDay || b.priority - a.priority || a.key.localeCompare(b.key));
    const completed = new Set(events.filter(event => event.day === todayKey && event.source === "review").map(event => event.key));
    return { due, later, removed, events, completed, goal: data.goal.count };
  }

  function examPool(db, chapter, types) {
    return db.tasks.filter(task => EXAM_TYPES.includes(task.group) && types.includes(task.group) &&
      (chapter === 0 || task.chapter === chapter));
  }

  function makeExam(db, config, now, random = Math.random) {
    const { chapter, types, count, minutes } = config;
    if ((chapter !== 0 && !Object.hasOwn(db.chapterByNumber, chapter)) || !validTypes(types) ||
        !integer(minutes, 0, MAX_MINUTES)) throw new Error("请检查考试范围、题源或限时设置。");
    const pool = examPool(db, chapter, types);
    if (!integer(count, 1, pool.length)) throw new Error("题量须在当前题库范围内。");
    for (let i = 0; i < count; i++) {
      const j = i + Math.floor(random() * (pool.length - i));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return {
      chapter, types: types.slice(), items: pool.slice(0, count).map(task => task.key), startedAt: now,
      minutes, deadline: minutes ? now + minutes * 60_000 : null, submittedAt: null, submission: null,
      answers: {}, scores: {}
    };
  }

  function validTypes(types) {
    return Array.isArray(types) && types.length > 0 && types.every(type => EXAM_TYPES.includes(type)) &&
      new Set(types).size === types.length;
  }

  function finishExpired(data, now) {
    let changed = 0;
    for (const exam of Object.values(data.exams)) {
      if (exam.submittedAt === null && exam.deadline !== null && now >= exam.deadline) {
        exam.submittedAt = exam.deadline;
        exam.submission = "time";
        changed++;
      }
    }
    return changed;
  }

  const answerFor = (exam, key) => exam.answers[key] ?? { text: "", blanks: [], at: 0 };
  const hasAnswer = answer => Boolean(answer.text.trim() || answer.blanks.some(value => value.trim()));
  const scoreLevel = score => SCORE_LEVELS[score];

  function examSummary(db, exam) {
    const chapters = {};
    let answered = 0;
    let graded = 0;
    let points = 0;
    const weakItems = [];
    for (const [index, key] of exam.items.entries()) {
      const task = db.taskByKey[key];
      const row = chapters[task.chapter] ??= { chapter: task.chapter, total: 0, answered: 0, graded: 0, points: 0, weak: 0 };
      row.total++;
      if (hasAnswer(answerFor(exam, key))) {
        row.answered++;
        answered++;
      }
      const rating = exam.scores[key];
      if (!rating) continue;
      row.graded++;
      graded++;
      row.points += rating.points;
      points += rating.points;
      if (rating.points < 2) {
        row.weak++;
        weakItems.push({ task, index, points: rating.points });
      }
    }
    return { total: exam.items.length, answered, graded, points, chapters: Object.values(chapters), weakItems };
  }

  function statistics(db, store, now = Date.now()) {
    const queue = recommend(db, store, now);
    const completed = store.studiedTopics();
    const rows = db.chapters.map(chapter => ({
      chapter, learned: 0, mastered: 0, exercises: { total: 0, mastered: 0, partial: 0, review: 0 },
      stars: { total: 0, completed: 0, mastered: 0 }, due: 0
    }));
    const byChapter = Object.fromEntries(rows.map(row => [row.chapter.number, row]));
    for (const task of db.tasks) {
      const row = byChapter[task.chapter];
      const level = store.get(task.group, task.id).level;
      if (task.group === "topics") {
        row.learned += Number(completed.has(task.id));
        row.mastered += Number(level === "mastered");
      } else if (task.group === "exercises") {
        row.exercises.total++;
        if (level !== "new") row.exercises[level]++;
      } else {
        row.stars.total++;
        row.stars.completed += Number(level !== "new");
        row.stars.mastered += Number(level === "mastered");
      }
    }
    for (const task of queue.due) byChapter[task.chapter].due++;
    const today = dayNumber(dayKey(now));
    const week = Array.from({ length: 7 }, (_, i) => ({
      day: dayFromNumber(today - i), reviewed: new Set(), newWrong: 0, masteredWrong: 0
    }));
    const days = Object.fromEntries(week.map(day => [day.day, day]));
    for (const event of queue.events) {
      const row = days[event.day];
      if (!row) continue;
      if (event.source === "review") row.reviewed.add(event.key);
      if (db.taskByKey[event.key].group === "exercises") {
        row.newWrong += Number(!weak(event.previous) && weak(event.level));
        row.masteredWrong += Number(weak(event.previous) && event.level === "mastered");
      }
    }
    return { rows, week, queue, mistakes: rows.reduce((n, row) => n + row.exercises.review + row.exercises.partial, 0) };
  }

  function validBlanks(values, task) {
    return Array.isArray(values) && values.length <= (task.group === "stars" ? task.item.blanks.length : 0) &&
      values.every(value => typeof value === "string");
  }

  function cleanExamAnswer(input, task) {
    if (!record(input) || typeof input.text !== "string" || !validBlanks(input.blanks, task) || !time(input.at)) {
      throw new Error("模拟考试草稿无效：" + task.id);
    }
    return { text: input.text, blanks: input.blanks.slice(), at: input.at };
  }

  function cleanScore(input, key) {
    if (!record(input) || !integer(input.points, 0, 2) || !time(input.at)) {
      throw new Error("模拟考试自评分无效：" + key);
    }
    return { points: input.points, at: input.at };
  }

  function cleanExam(input, id, db) {
    if (!validId(id) || !record(input) || !validTypes(input.types) ||
        !(input.chapter === 0 || (Number.isInteger(input.chapter) && Object.hasOwn(db.chapterByNumber, input.chapter))) ||
        !time(input.startedAt) || !integer(input.minutes, 0, MAX_MINUTES) ||
        input.deadline !== (input.minutes ? input.startedAt + input.minutes * 60_000 : null) ||
        !Array.isArray(input.items) || !input.items.length || new Set(input.items).size !== input.items.length ||
        !record(input.answers) || !record(input.scores)) throw new Error("模拟考试数据无效：" + id);
    const pool = new Set(examPool(db, input.chapter, input.types).map(task => task.key));
    if (!input.items.every(key => pool.has(key))) throw new Error("模拟考试包含范围外或未知的题目：" + id);
    const items = new Set(input.items);
    const closed = input.submittedAt !== null;
    if ((!closed && (input.submission !== null || Object.keys(input.scores).length)) ||
        (closed && (!time(input.submittedAt) || input.submittedAt < input.startedAt ||
          (!["manual", "time"].includes(input.submission)) ||
          (input.submission === "time" && input.submittedAt !== input.deadline) ||
          (input.submission === "manual" && input.deadline !== null && input.submittedAt >= input.deadline)))) {
      throw new Error("模拟考试提交时间无效：" + id);
    }
    const answers = {};
    const scores = {};
    for (const [key, answer] of Object.entries(input.answers)) {
      if (!items.has(key)) throw new Error("模拟考试作答编号不匹配：" + key);
      answers[key] = cleanExamAnswer(answer, db.taskByKey[key]);
    }
    for (const [key, score] of Object.entries(input.scores)) {
      if (!items.has(key)) throw new Error("模拟考试评分编号不匹配：" + key);
      scores[key] = cleanScore(score, key);
    }
    return {
      chapter: input.chapter, types: input.types.slice(), items: input.items.slice(), startedAt: input.startedAt,
      minutes: input.minutes, deadline: input.deadline, submittedAt: input.submittedAt, submission: input.submission, answers, scores
    };
  }

  function archive(data, item) {
    const signature = archiveKey(item);
    if (data.archives.some(entry => archiveKey(entry) === signature)) return false;
    data.archives.push(item);
    return true;
  }

  const archiveKey = item => JSON.stringify([item.key, item.field, item.at, item.exam, item.value, item.score ?? null]);

  function clean(raw, db, status) {
    if (!record(raw) || !record(raw.goal) || !integer(raw.goal.count, 1, MAX_GOAL) || !time(raw.goal.at) ||
        !record(raw.choices) || !record(raw.events) || !record(raw.exams) || !Array.isArray(raw.archives)) {
      throw new Error("新版学习记录缺少有效的复习或模拟考试数据。");
    }
    const data = blank();
    data.goal = { count: raw.goal.count, at: raw.goal.at };
    let skipped = 0;
    for (const [key, entry] of Object.entries(raw.choices)) {
      if (!own(db.taskByKey, key)) { skipped++; continue; }
      if (!record(entry) || !QUEUE_MODES.includes(entry.mode) || !time(entry.at)) throw new Error("复习队列记录无效：" + key);
      data.choices[key] = { mode: entry.mode, at: entry.at };
    }
    for (const [id, event] of Object.entries(raw.events)) {
      const task = record(event) && own(db.taskByKey, event.key);
      if (record(event) && typeof event.key === "string" && !task) { skipped++; continue; }
      if (!validId(id) || !task || !Object.hasOwn(status[task.group], event.previous) ||
          event.level === "new" || !Object.hasOwn(status[task.group], event.level) ||
          !SOURCES.includes(event.source) || !time(event.at) || !time(event.revision) || !validDay(event.day)) {
        throw new Error("复习历史记录无效。");
      }
      data.events[id] = { key: event.key, previous: event.previous, level: event.level, source: event.source,
        at: event.at, day: event.day, revision: event.revision };
    }
    for (const [id, exam] of Object.entries(raw.exams)) data.exams[id] = cleanExam(exam, id, db);
    for (const entry of raw.archives) {
      const task = record(entry) && own(db.taskByKey, entry.key);
      if (record(entry) && typeof entry.key === "string" && !task) { skipped++; continue; }
      if (!task || !time(entry.at)) throw new Error("草稿副本无效。");
      const item = { key: entry.key, field: entry.field, at: entry.at, exam: null };
      if (entry.field === "exam" && EXAM_TYPES.includes(task.group) && validId(entry.exam)) {
        item.exam = entry.exam;
        item.value = cleanExamAnswer(entry.value, task);
        if (entry.score != null) item.score = cleanScore(entry.score, entry.key);
      } else if (entry.field === "blanks" && task.group === "stars" && validBlanks(entry.value, task)) {
        item.value = entry.value.slice();
      } else if (((entry.field === "draft" && task.group === "exercises") ||
          (entry.field === "reasoning" && task.group === "stars")) && typeof entry.value === "string") {
        item.value = entry.value;
      } else {
        throw new Error("草稿副本内容无效。");
      }
      archive(data, item);
    }
    return { data, skipped };
  }

  const sameAnswer = (a, b) => a.text === b.text && JSON.stringify(a.blanks) === JSON.stringify(b.blanks);

  function mergeExam(data, id, incoming, keepArchives) {
    const current = data.exams[id];
    if (!current) {
      data.exams[id] = incoming;
      return 1;
    }
    // A submission freezes that copy of the answers. Prefer the first submission.
    const useIncoming = incoming.submittedAt !== null &&
      (current.submittedAt === null || incoming.submittedAt < current.submittedAt);
    const kept = useIncoming ? incoming : current;
    const other = useIncoming ? current : incoming;
    let changes = Number(useIncoming);
    const closed = kept.submittedAt !== null;
    for (const key of kept.items) {
      const a = answerFor(kept, key);
      const b = answerFor(other, key);
      const rating = other.scores[key];
      const preferOther = !closed && a.at < b.at;
      if (keepArchives && !sameAnswer(a, b)) {
        const alternate = preferOther ? a : b;
        if (hasAnswer(alternate) || rating) {
          const variant = { key, field: "exam", at: alternate.at, exam: id, value: alternate };
          if (rating) variant.score = rating;
          changes += Number(archive(data, variant));
        }
      }
      if (preferOther) {
        kept.answers[key] = b;
        changes++;
      }
      if (closed && sameAnswer(a, b) && rating && (!kept.scores[key] || kept.scores[key].at < rating.at)) {
        kept.scores[key] = rating;
        changes++;
      }
    }
    data.exams[id] = kept;
    return changes;
  }

  function checkExamMatches(data, incoming) {
    for (const [id, exam] of Object.entries(incoming.exams)) {
      const current = data.exams[id];
      if (current && (current.startedAt !== exam.startedAt || current.deadline !== exam.deadline ||
          current.chapter !== exam.chapter || current.types.join() !== exam.types.join() || current.items.join() !== exam.items.join())) {
        throw new Error("备份含有同编号但题目不同的模拟考试：" + id);
      }
    }
  }

  function merge(data, incoming, keepArchives = false) {
    let changes = 0;
    if (data.goal.at < incoming.goal.at) {
      data.goal = incoming.goal;
      changes++;
    }
    for (const [key, entry] of Object.entries(incoming.choices)) {
      if (!data.choices[key] || data.choices[key].at < entry.at) {
        data.choices[key] = entry;
        changes++;
      }
    }
    for (const [id, entry] of Object.entries(incoming.events)) {
      if (!data.events[id]) {
        data.events[id] = entry;
        changes++;
      }
    }
    for (const [id, exam] of Object.entries(incoming.exams)) changes += mergeExam(data, id, exam, keepArchives);
    for (const entry of incoming.archives) changes += Number(archive(data, entry));
    return changes;
  }

  const api = {
    SCORE_LEVELS, QUEUE_MODES, SOURCES, EXAM_TYPES, MAX_MINUTES, MAX_GOAL,
    weak, integer, time, keyFor, newId, dayKey, validId, blank, tasksFor, setChoice, addEvent, recommend,
    examPool, makeExam, finishExpired, answerFor, hasAnswer, scoreLevel, examSummary, statistics,
    cleanExamAnswer, archive, clean, merge, checkExamMatches
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else globalThis.ReviewLearning = api;
}());
