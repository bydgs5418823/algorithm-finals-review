(function () {
  "use strict";

  const LIMIT = 16;

  function parse(text) {
    let input = text.normalize("NFKC").trim();
    if (input.startsWith("[") && input.endsWith("]")) {
      input = input.slice(1, -1).trim();
      if (!input) return [];
    }
    if (!input) throw new Error("请输入数组，空数组可写成 []。");
    const parts = input.split(/(?:\s*,\s*|\s+)/);
    if (parts.length > LIMIT) throw new RangeError("一次可演示至多 " + LIMIT + " 个数字。");
    const result = parts.map(Number);
    if (parts.some((part, index) => !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(part) || !Number.isFinite(result[index]))) {
      throw new Error("请输入有限数字，用逗号或空格隔开。");
    }
    return result;
  }

  function trace(input) {
    if (!Array.isArray(input) || input.length > LIMIT || !Array.from(input).every(Number.isFinite)) {
      throw new TypeError("数组应包含 0 至 " + LIMIT + " 个有限数字。");
    }
    const array = input.slice();
    const stack = [];
    const partitions = [];
    const frames = [];
    const fixed = new Set();
    let comparisons = 0;
    let swaps = 0;
    let swapCalls = 0;
    let depth = 0;

    function record(kind, fields = {}) {
      frames.push({
        kind, array: array.slice(), stack: stack.slice(), fixed: [...fixed],
        comparisons, swaps, swapCalls, depth, partitionCount: partitions.length, ...fields
      });
    }

    function swap(a, b) {
      swapCalls++;
      if (a !== b) swaps++;
      [array[a], array[b]] = [array[b], array[a]];
    }

    // Algorithms 4.11 and 4.12 of the textbook. Frames record the actual
    // operation order, including calls on empty or single-element intervals.
    function split(low, high) {
      const x = array[low];
      let i = low;
      record("pivot", { scan: { x, i, k: low + 1, boundary: low, scanned: low } });
      for (let k = low + 1; k <= high; k++) {
        const value = array[k];
        const accepted = value <= x;
        comparisons++;
        record("compare", {
          scan: { x, i, k, boundary: i, scanned: accepted ? k - 1 : k }, value, accepted
        });
        if (accepted) {
          const from = i++;
          record("advance", {
            scan: { x, i, k, boundary: i === k ? i : from, scanned: i === k ? k : k - 1 }, from
          });
          if (i !== k) {
            swap(i, k);
            record("swap", { scan: { x, i, k, boundary: i, scanned: k }, exchanged: [i, k] });
          }
        }
      }
      swap(low, i);
      fixed.add(i);
      record("pivot-swap", { x, pivot: i, exchanged: [low, i] });
      return i;
    }

    function sort(low, high) {
      const call = { low, high, depth: stack.length + 1 };
      stack.push(call);
      depth = Math.max(depth, call.depth);
      record("call", { call });
      if (low < high) {
        const pivot = split(low, high);
        const partition = { ...call, pivot, x: array[pivot], array: array.slice(), left: pivot - low, right: high - pivot };
        partitions.push(partition);
        record("partition", { partition });
        record("left", { partition });
        sort(low, pivot - 1);
        record("right", { partition });
        sort(pivot + 1, high);
      } else {
        if (low === high) fixed.add(low);
        record("base", { call });
      }
      stack.pop();
      record("return", { call });
    }

    record("initial");
    sort(0, array.length - 1);
    record("done");
    return { array, frames, partitions, comparisons, swaps, swapCalls, depth };
  }

  const api = { LIMIT, parse, trace };
  if (typeof module === "object" && module.exports) module.exports = api;
  else globalThis.ReviewQuickSort = api;
}());
