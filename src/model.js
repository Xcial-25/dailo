export const pad = (n) => String(n).padStart(2, "0");
export const dateKey = (d) =>
  [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
export const dateOf = (s) => new Date(s + "T12:00:00");
export function add(s, n) {
  const d = dateOf(s);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}
export const weekday = (s) => (dateOf(s).getDay() + 6) % 7;
export const week = (s) =>
  Array.from({ length: 7 }, (_, i) => add(s, i - weekday(s)));
export const clock = (n) => pad(Math.floor(n / 60)) + ":" + pad(n % 60);
export const duration = (n) =>
  (n >= 60 ? Math.floor(n / 60) + " 小时 " : "") +
  (n % 60 || !n ? (n % 60) + " 分钟" : "");
export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2);
export const emptyTask = (date) => ({
  id: uid(),
  date,
  title: "",
  note: "",
  tag: "",
  priority: 1,
  estimate: 60,
  due: "",
  days: [],
  skip: [],
  done: false,
});
export const occurs = (t, d) =>
  d === t.date ||
  (d > t.date && t.days.includes(weekday(d)) && !t.skip.includes(d));
export function instance(t, d) {
  if (t.date === d) return t;
  return {
    ...t,
    hidden: false,
    date: d,
    id: t.id + "@" + d,
    done: false,
    due: t.due
      ? add(d, Math.round((dateOf(t.due) - dateOf(t.date)) / 86400000))
      : "",
    days: [],
    skip: [],
    parent: t.id,
  };
}
export function taskById(db, id) {
  const [base, d] = id.split("@"),
    t = db.tasks.find((t) => t.id === base);
  if (!t) return;
  if (id === base) return t;
  if (
    id === base + "@" + d &&
    /^\d{4}-\d\d-\d\d$/.test(d) &&
    d > t.date &&
    dateKey(dateOf(d)) === d &&
    occurs(t, d)
  )
    return instance(t, d);
}
export function dayTasks(db, d) {
  const items = db.tasks
    .filter((t) => occurs(t, d) && (!t.hidden || d !== t.date))
    .map((t) => instance(t, d));
  for (const b of db.blocks)
    if (b.date === d && b.task && !items.some((t) => t.id === b.task))
      items.push(taskById(db, b.task));
  return items;
}
// Detach an edited occurrence while keeping the rest of the series intact.
export function putTask(db, item, remove = false) {
  let { parent, ...t } = item;
  let tasks = db.tasks.slice(),
    blocks = db.blocks;
  if (parent) {
    const day = item.id.split("@")[1];
    tasks = tasks.map((x) =>
      x.id === parent ? { ...x, skip: [...x.skip, day] } : x,
    );
    t.id = uid();
    blocks = remove
      ? blocks.filter((b) => b.task !== item.id)
      : blocks.map((b) => (b.task === item.id ? { ...b, task: t.id } : b));
  }
  const pos = tasks.findIndex((x) => x.id === t.id);
  if (remove) tasks = tasks.filter((x) => x.id !== t.id);
  else if (pos < 0) tasks.unshift(t);
  else tasks[pos] = t;
  return {
    tasks,
    blocks: blocks.filter((b) => !b.task || taskById({ tasks }, b.task)),
  };
}
export function pending(db, today) {
  const list = [];
  for (const t of db.tasks) {
    if (t.date >= today) continue;
    if (!t.done) list.push(t);
    if (t.days.length)
      for (let d = add(t.date, 1); d < today; d = add(d, 1))
        if (occurs(t, d)) list.push(instance(t, d));
  }
  return list.filter(
    (t) => !db.blocks.some((b) => b.task === t.id && b.date >= today),
  );
}
export function migrate(db, list, today) {
  for (const t of list) {
    if (t.days.length) {
      const copy = { ...t, id: uid(), date: today, days: [], skip: [] };
      db = {
        tasks: [
          copy,
          ...db.tasks.map((x) =>
            x.id === t.id ? { ...x, hidden: true, done: true } : x,
          ),
        ],
        blocks: db.blocks.map((b) =>
          b.task === t.id ? { ...b, task: copy.id } : b,
        ),
      };
    } else db = putTask(db, { ...t, date: today });
  }
  return db;
}
export function freeSlot(blocks, start, len) {
  for (const from of [start, 0]) {
    let time = from;
    for (const b of blocks.slice().sort((a, b) => a.start - b.start)) {
      if (time + len <= b.start) break;
      time = Math.max(time, b.end);
    }
    if (time + len <= 1440) return time;
  }
  return null;
}
// Connected groups share a column count. Touching intervals can reuse a lane.
export function layout(blocks) {
  const result = [];
  let group = [],
    ends = [],
    until = 0;
  for (const b of blocks
    .slice()
    .sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (b.start >= until) {
      group = [];
      ends = [];
    }
    let lane = ends.findIndex((e) => e <= b.start);
    if (lane < 0) lane = ends.length;
    ends[lane] = b.end;
    until = Math.max(until, b.end);
    const box = { ...b, lane };
    group.push(box);
    result.push(box);
    for (const x of group) x.count = ends.length;
  }
  return result;
}
export function sample(d) {
  const items = [
    ["梳理产品需求文档", "工作", 90, 2, d, 540, 0],
    ["准备周会分享材料", "工作", 60, 2, add(d, -1), null, 1],
    ["阅读《设计心理学》", "学习", 45, 1, "", null, 2],
    ["去超市采购食材", "生活", 30, 0, d, null, 3],
    ["整理竞品调研报告", "工作", 90, 1, add(d, 1), 810, 1],
    ["户外慢跑 5 公里", "运动", 45, 0, "", 1050, 3],
    ["晨间阅读", "学习", 45, 1, "", 450, 2],
    ["处理邮件和消息", "工作", 30, 1, "", 495, 0],
  ];
  const tasks = items.map(([title, tag, estimate, priority, due], i) => ({
    ...emptyTask(d),
    title,
    tag,
    estimate,
    priority,
    due,
    done: i >= 6,
    demo: true,
  }));
  const blocks = tasks.flatMap((t, i) =>
    items[i][5] === null
      ? []
      : [
          {
            id: uid(),
            task: t.id,
            date: d,
            start: items[i][5],
            end: items[i][5] + t.estimate,
            color: items[i][6],
            demo: true,
          },
        ],
  );
  for (const [title, start, end, color] of [
    ["团队例会", 660, 720, 1],
    ["午餐与休息", 735, 795, 3],
    ["设计方案评审", 870, 960, 2],
  ]) {
    blocks.push({ id: uid(), date: d, title, start, end, color, demo: true });
  }
  return { tasks, blocks };
}
export function validate(db) {
  const str = (x) => typeof x === "string",
    id = (x) => str(x) && /^[a-z0-9]+$/.test(x);
  const day = (x) =>
    str(x) &&
    /^\d{4}-\d\d-\d\d$/.test(x) &&
    dateKey(dateOf(x)) === x &&
    x >= "1900-01-01" &&
    x <= "9999-12-31";
  const num = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;
  const ids = new Set();
  function check(ok) {
    if (!ok) throw Error("数据格式无效");
  }
  check(Array.isArray(db.tasks) && Array.isArray(db.blocks));
  for (const x of [...db.tasks, ...db.blocks]) {
    check(
      id(x.id) &&
        !ids.has(x.id) &&
        day(x.date) &&
        (x.demo === undefined || typeof x.demo === "boolean"),
    );
    ids.add(x.id);
  }
  for (const t of db.tasks)
    check(
      t.start === undefined &&
        (t.hidden === undefined || typeof t.hidden === "boolean") &&
        str(t.title) &&
        t.title.trim() &&
        str(t.note) &&
        str(t.tag) &&
        num(t.priority, 2) &&
        num(t.estimate, 1440) &&
        t.estimate >= 15 &&
        (t.due === "" || day(t.due)) &&
        typeof t.done === "boolean" &&
        !t.parent &&
        Array.isArray(t.days) &&
        t.days.every((x) => num(x, 6)) &&
        Array.isArray(t.skip) &&
        t.skip.every(day),
    );
  for (const b of db.blocks)
    check(
      num(b.start, 1425) &&
        num(b.end, 1440) &&
        b.end - b.start >= 15 &&
        num(b.color, 4) &&
        (b.task
          ? str(b.task) && taskById(db, b.task)
          : str(b.title) && b.title.trim()),
    );
  return { tasks: db.tasks, blocks: db.blocks };
}
