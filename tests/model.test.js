import test from "node:test";
import assert from "node:assert/strict";
import {
  dayTasks,
  emptyTask,
  taskById,
  putTask,
  migrate,
  pending,
  validate,
  sample,
  freeSlot,
  layout,
  week,
  add,
} from "../src/model.js";
const mon = "2026-12-14",
  tue = add(mon, 1),
  wed = add(mon, 2);
const task = {
  ...emptyTask(mon),
  title: "复盘",
  days: [0, 1, 2, 3, 4],
  due: tue,
};
const ref = task.id + "@" + tue;
const db = {
  tasks: [task],
  blocks: [540, 630].map((start) => ({
    id: "b" + start,
    task: ref,
    date: tue,
    start,
    end: start + 30,
    color: 1,
  })),
};
test("week across year and weekend", () => {
  assert.equal(week("2027-01-01")[0], "2026-12-28");
  assert.equal(dayTasks(db, add(mon, 5)).length, 0);
  assert.equal(dayTasks(db, tue).length, 1);
  assert.equal(taskById(db, ref).due, wed);
});
test("both split blocks follow a completed occurrence, next day stays open", () => {
  const next = putTask(db, { ...taskById(db, ref), done: true });
  assert.equal(dayTasks(next, tue).length, 1);
  assert.ok(next.blocks.every((b) => taskById(next, b.task).done));
  assert.equal(dayTasks(next, wed)[0].done, false);
  assert.equal(putTask(db, taskById(db, ref), true).blocks.length, 0);
  validate(next);
});
test("carry past tasks once and keep recurring series", () => {
  const next = migrate(db, pending(db, wed), wed);
  assert.equal(dayTasks(next, wed).length, 3);
  assert.equal(pending(next, wed).length, 0);
  assert.equal(dayTasks(next, add(wed, 1)).length, 1);
  validate(next);
});
test("touching intervals reuse a lane and concurrent events never share one", () => {
  const items = layout(
    [
      [0, 60],
      [15, 45],
      [20, 40],
      [45, 80],
      [80, 120],
    ].map(([start, end]) => ({ start, end })),
  );
  assert.deepEqual(
    items.map((b) => b.count),
    [3, 3, 3, 3, 1],
  );
  assert.deepEqual(
    items.map((b) => b.lane),
    [0, 1, 2, 1, 0],
  );
  assert.equal(freeSlot(items, 30, 20), 120);
  assert.equal(freeSlot(items, 0, 1440), null);
});
test("backup roundtrip and invalid links", () => {
  const data = sample(mon);
  assert.deepEqual(validate(JSON.parse(JSON.stringify(data))), data);
  assert.throws(() => validate({ ...db, tasks: [] }));
  assert.throws(() =>
    validate({ ...db, blocks: [{ ...db.blocks[0], end: 1500 }] }),
  );
});
test("selected weekdays and independent recurrence exceptions", () => {
  const data = { tasks: [{ ...task, days: [0, 2] }], blocks: [] };
  assert.equal(dayTasks(data, tue).length, 0);
  const next = putTask(data, dayTasks(data, wed)[0], true);
  assert.equal(dayTasks(next, wed).length, 0);
  assert.equal(dayTasks(next, add(wed, 7)).length, 1);
});
test("midnight boundary and invalid occurrence references", () => {
  assert.equal(freeSlot([], 1425, 15), 1425);
  assert.equal(freeSlot([], 1430, 15), 0);
  for (const task of [
    ref + "@invalid",
    ref.slice(0, -1) + "9",
    ref.slice(0, -2) + "33",
  ]) {
    assert.throws(() =>
      validate({ ...db, blocks: [{ ...db.blocks[0], task }] }),
    );
  }
});
