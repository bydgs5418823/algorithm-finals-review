(function () {
  "use strict";

  const DAY = 86_400_000;
  const OUTCOMES = ["correct", "wrong", "understood", "review"];
  const DECISIONS = ["pending", "correct", "skipped"];
  const STUDIED = ["studied", "mastered"];
  const record = value => value && typeof value === "object" && !Array.isArray(value);
  const time = value => Number.isSafeInteger(value) && value >= 0 && value <= 8_640_000_000_000_000;
  const questionTopic = id => typeof id === "string" ? /^SC-(K\d{2}-\d{2})-[BVP]\d{1,3}$/.exec(id)?.[1] : undefined;
  const hasQuestionTopic = (db, id) => Object.hasOwn(db.topicById, questionTopic(id));
  const blank = () => ({ lessons: {}, results: {}, drafts: {} });
  const draftKey = (context, question, owner) => context === "review" ?
    "review/" + owner + "/" + question : context + "/" + question;

  function validDraftKey(db, key) {
    if (typeof key !== "string") return false;
    const parts = key.split("/");
    const [context, first, second] = parts;
    if (context === "review") return parts.length === 3 && Object.hasOwn(db.topicById, first) && hasQuestionTopic(db, second);
    return parts.length === 2 && ["entry", "bank"].includes(context) && hasQuestionTopic(db, first);
  }

  function studiedTopics(db, data) {
    const ids = new Set(Object.keys(data.crash.lessons));
    for (const [id, entry] of Object.entries(data.topics)) {
      if (entry.completedAt || STUDIED.includes(entry.level)) ids.add(id);
    }
    for (const event of Object.values(data.learning.events)) {
      if (event.key.startsWith("topics:") && STUDIED.includes(event.level)) ids.add(event.key.slice(7));
    }
    return new Set([...ids].filter(id => Object.hasOwn(db.topicById, id)));
  }

  function chooseReview(db, data, questions, current, now, random = Math.random) {
    const studied = studiedTopics(db, data);
    studied.add(current);
    const prior = Object.values(data.crash.lessons).reduce((latest, row) =>
      row.question && (!latest || row.at > latest.at) ? row : latest, null);
    const pool = questions.filter(item => item.short && item.kind !== "self" &&
      item.topic === questionTopic(item.id) && studied.has(item.topic));
    const distinct = pool.filter(item => item.id !== prior?.question);
    const possible = distinct.length ? distinct : pool;
    const older = possible.filter(item => item.topic !== current);
    const fresh = possible.filter(item => item.id !== "SC-" + current + "-B1");
    const choices = older.length ? older : fresh.length ? fresh : possible;
    if (!choices.length) return null;

    const scores = choices.map(item => {
      const last = data.crash.results[item.id];
      const level = data.topics[item.topic]?.level;
      const age = last ? Math.min(4, Math.floor(Math.max(0, now - last.at) / DAY)) : 4;
      return 1 + age + (last?.outcome === "wrong" ? 4 : 0) +
        (level === "review" ? 2 : 0) + (level === "mastered" ? 0 : 1);
    });
    let draw = Math.min(1 - Number.EPSILON, Math.max(0, random())) * scores.reduce((sum, value) => sum + value, 0);
    for (const [index, score] of scores.entries()) {
      if (draw < score) return choices[index].id;
      draw -= score;
    }
    return choices.at(-1).id;
  }

  function clean(raw, db) {
    if (!record(raw) || !record(raw.lessons) || !record(raw.results)) throw new Error("速成学习记录格式无效。");
    const data = blank();
    let skipped = 0;
    for (const [id, row] of Object.entries(raw.lessons)) {
      if (!Object.hasOwn(db.topicById, id)) {
        skipped++;
        continue;
      }
      if (!record(row) || !time(row.at) || row.at === 0 || !DECISIONS.includes(row.decision) ||
          (row.question !== null && !hasQuestionTopic(db, row.question)) ||
          !time(row.finishedAt) || (row.decision === "pending" ? row.finishedAt !== 0 || row.question === null :
            row.finishedAt < row.at || (row.question === null && row.decision !== "skipped"))) {
        throw new Error("速成课记录无效：" + id);
      }
      data.lessons[id] = { at: row.at, question: row.question, decision: row.decision, finishedAt: row.finishedAt };
    }
    for (const [id, row] of Object.entries(raw.results)) {
      if (!hasQuestionTopic(db, id)) {
        skipped++;
        continue;
      }
      if (!record(row) || !time(row.at) || row.at === 0 || !OUTCOMES.includes(row.outcome)) {
        throw new Error("速成练习记录无效：" + id);
      }
      data.results[id] = { at: row.at, outcome: row.outcome };
    }
    if (raw.drafts !== undefined) {
      if (!record(raw.drafts)) throw new Error("速成练习草稿格式无效。");
      for (const [key, row] of Object.entries(raw.drafts)) {
        if (!validDraftKey(db, key)) { skipped++; continue; }
        if (!record(row) || typeof row.answer !== "string" || row.answer.length > 4000 || !time(row.at) || !row.at) {
          throw new Error("速成练习草稿无效：" + key);
        }
        data.drafts[key] = { answer: row.answer, at: row.at };
      }
    }
    return { data, skipped };
  }

  function merge(data, incoming) {
    let changes = 0;
    for (const [id, row] of Object.entries(incoming.lessons)) {
      const old = data.lessons[id];
      if (!old) {
        data.lessons[id] = row;
        changes++;
        continue;
      }
      // Keep the first assignment. Finishing that same assignment survives merging a stale copy.
      const first = row.at < old.at || (row.at === old.at && (row.question ?? "") < (old.question ?? "")) ? row : old;
      const last = row.decision !== old.decision && [row.decision, old.decision].includes("correct") ?
        (row.decision === "correct" ? row : old) : row.finishedAt > old.finishedAt ? row : old;
      const best = row.question === old.question && last.finishedAt ?
        { ...first, decision: last.decision, finishedAt: last.finishedAt } : first;
      if (best.at !== old.at || best.question !== old.question ||
          best.decision !== old.decision || best.finishedAt !== old.finishedAt) {
        data.lessons[id] = best;
        changes++;
      }
    }
    for (const [id, row] of Object.entries(incoming.results)) {
      const old = data.results[id];
      if (!old || row.at > old.at || (row.at === old.at && row.outcome > old.outcome)) {
        data.results[id] = row;
        changes++;
      }
    }
    for (const [key, row] of Object.entries(incoming.drafts)) {
      if (!data.drafts[key] || row.at > data.drafts[key].at) {
        data.drafts[key] = row;
        changes++;
      }
    }
    return changes;
  }

  function fraction(input) {
    const text = String(input).normalize("NFKC").replace(/−/g, "-").trim();
    if (text.length > 56) return null;
    const ratio = /^([+-]?\d+)\s*\/\s*([+-]?\d+)$/.exec(text);
    if (ratio) {
      const divisor = BigInt(ratio[2]);
      return divisor === 0n ? null : [BigInt(ratio[1]), divisor];
    }
    const decimal = /^([+-]?)(?:(\d+)(?:\.(\d+))?|\.(\d+))$/.exec(text);
    if (!decimal) return null;
    const tail = decimal[3] ?? decimal[4] ?? "";
    const sign = decimal[1] === "-" ? -1n : 1n;
    return [sign * BigInt((decimal[2] ?? "0") + tail), 10n ** BigInt(tail.length)];
  }

  function grade(question, answer) {
    if (question.kind === "choice") {
      const index = typeof answer === "string" && /^\d+$/.test(answer) ? Number(answer) : -1;
      if (index < 0 || index >= question.options.length) return { error: "先选一个答案。" };
      return { correct: question.options[index] === question.answer, answer: question.options[index] };
    }
    if (question.kind === "number") {
      const value = fraction(answer);
      if (!value) return { error: "请填整数、小数或分数，例如 8、0.5 或 1/2。" };
      const expected = fraction(question.answer);
      return { correct: value[0] * expected[1] === expected[0] * value[1], answer: String(answer).trim() };
    }
    return { error: "这道题按参考步骤自行核对。" };
  }

  const api = { blank, clean, merge, studiedTopics, chooseReview, grade, questionTopic, hasQuestionTopic, draftKey, validDraftKey, OUTCOMES };
  if (typeof module === "object" && module.exports) module.exports = api;
  else globalThis.ReviewCrashCore = api;
}());
