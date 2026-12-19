// 示例工程自己的「逻辑层」测试（node:test，零依赖）
import { test } from "node:test";
import assert from "node:assert/strict";

// 假装这是你的应用逻辑：名录里自己永远排第一，其余按「在场 → 相识 → 认识」排
export function orderCards(cards, me) {
  const rank = { self: 0, present: 1, known: 2, met: 3 };
  return [...cards].sort((a, b) => (a.name === me ? -1 : 0) - (b.name === me ? -1 : 0) || (rank[a.tag] ?? 9) - (rank[b.tag] ?? 9));
}

test("名录里自己永远排第一", () => {
  const out = orderCards(
    [
      { name: "阿青", tag: "present" },
      { name: "小满", tag: "self" },
      { name: "老周", tag: "met" },
    ],
    "小满",
  );
  assert.equal(out[0].name, "小满");
});

test("其余人按 在场 → 认识 排", () => {
  const out = orderCards(
    [
      { name: "老周", tag: "met" },
      { name: "阿青", tag: "present" },
    ],
    "小满",
  );
  assert.deepEqual(out.map((c) => c.name), ["阿青", "老周"]);
});
