(function () {
  "use strict";

  const node = typeof module === "object" && module.exports;
  const { basics } = node ? require("../content/crash-practice.js") : globalThis.ReviewCrashPractice;
  const variants = node ? require("../content/crash-variants.js") : globalThis.ReviewCrashVariants;
  const templates = node ? require("../content/crash-templates.js") : globalThis.ReviewCrashTemplates;
  const oldLessons = node ? require("../content/teaching-data.js") : globalThis.ReviewTeachingData;
  const newLessons = node ? require("../content/crash-lessons.js") : globalThis.ReviewCrashLessons;

  const group = (title, topics) => ({ title, topics: topics.split(" ") });
  const units = [
    group("算法与增长速度", "K01-01 K02-02 K01-02 K01-03 K01-04 K01-05"),
    group("数组中的排序与检索", "K02-01 K02-04 K02-05 K02-03 K03-01"),
    group("从递归出口到快排", "K04-01 K04-09 K04-02 K04-03 K04-04 K04-07 K04-08 K04-10"),
    group("用贪婪走图与装包", "K05-01 K05-02 K05-03 K05-04 K05-05 K05-06 K05-08"),
    group("四星货郎担与动态规划", "K06-01 K06-02 K06-03 K06-04 K06-05 K06-06"),
    group("回溯与剪枝", "K07-01 K07-09 K07-02 K07-03 K07-04 K07-05 K07-06 K07-07 K07-08 K07-10"),
    group("生成函数、汉诺塔与斐波那契", "K02-06 K02-07 K02-08 K02-09 K02-10 K02-11"),
    group("堆、基数和图的其余方法", "K03-02 K03-03 K03-04 K03-05 K05-07 K05-09"),
    group("递推和递归的其余题型", "K02-12 K02-13 K02-14 K02-15 K02-16 K02-17 K04-05 K04-06"),
    group("随机算法分类", "K09-01 K09-02")
  ];
  const order = units.flatMap(unit => unit.topics);
  const lessons = { ...oldLessons, ...newLessons };
  const typeLabels = { choice: "理解与判断", number: "计算与推演", self: "书面自评" };
  const tierLabels = { starter: "入门理解题", variant: "同类型变式题" };

  function materialize(topic, prefix, questions) {
    return questions.map((question, i) => {
      const id = "SC-" + topic + "-" + prefix + (i + 1);
      const tier = prefix === "B" ? "starter" : "variant";
      const short = tier === "starter" || topic === "K01-01";
      const difficulty = short ? "基础" : question.kind === "self" ? "中等" : "中等偏易";
      let options = question.options;
      if (options) {
        let hash = 0;
        for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
        const pivot = hash % options.length;
        options = [...options.slice(pivot), ...options.slice(0, pivot)];
      }
      return { ...question, id, topic, tier, difficulty, short, options };
    });
  }

  function make(db) {
    const byTopic = {};
    const original = {};
    const priority = new Set(db.topics.filter(topic => topic.starred || topic.featured).map(topic => topic.id));
    for (const item of db.exercises) {
      for (const id of item.related) {
        (original[id] ??= []).push(item);
        if (item.chapter !== 1 && item.kind !== "概念与步骤") priority.add(id);
      }
    }
    for (const topic of db.topics) {
      const id = topic.id;
      byTopic[id] = [
        ...materialize(id, "B", basics[id] ? [basics[id]] : []),
        ...materialize(id, "V", variants[id] ?? []),
        ...materialize(id, "P", templates[id] ?? [])
      ];
    }
    const questions = Object.values(byTopic).flat();
    return { questions, byTopic, byId: Object.fromEntries(questions.map(question => [question.id, question])), original, priority };
  }

  const estimate = topic => topic.featured ? 10 : topic.starred || topic.chapter === 6 ? 7 :
    /^K02-(?:0[6-9]|1[2-6])$/.test(topic.id) ? 6 : 4;
  const next = studied => order.find(id => !studied.has(id)) ?? null;

  const api = { make, units, order, lessons, estimate, next, typeLabels, tierLabels };
  if (node) module.exports = api;
  else globalThis.ReviewCrashBank = api;
}());
