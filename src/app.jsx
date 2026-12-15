import React, {
  useState,
  useCallback,
  useEffect,
  useRef,
  useMemo,
  useLayoutEffect,
} from "react";
import { createRoot } from "react-dom/client";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Plus,
  Search,
  Moon,
  Sun,
  Settings2,
  SlidersHorizontal,
  ArrowUpDown,
  GripVertical,
  Check,
  Flag,
  Clock3,
  CalendarPlus,
  CalendarCheck2,
  Repeat2,
  Trash2,
  X,
  Ellipsis,
  Download,
  Upload,
  History,
  ListChecks,
  ChartNoAxesGantt,
  Settings,
  Columns3,
  PanelTop,
  Pencil,
  Undo2,
  Timer,
  Play,
  Pause,
  RotateCcw,
  CircleCheck,
} from "lucide-react";
import {
  lengths,
  nextPhase,
  readTimer,
  remaining,
  saveTimer,
  transition,
} from "./pomodoro.js";
import {
  add,
  week,
  dateKey,
  dateOf,
  weekday,
  pad,
  clock,
  duration,
  uid,
  dayTasks,
  emptyTask,
  putTask,
  taskById,
  pending,
  migrate,
  layout,
  freeSlot,
  sample,
  validate,
} from "./model.js";

const key = "dailo-v1",
  days = "一二三四五六日".split(""),
  priorities = ["低", "中", "高"],
  views = ["日视图", "周视图", "月视图"];
const hours = Array.from({ length: 24 }, (_, i) => i);
const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
const short = (d) => +d.slice(5, 7) + "月" + Number(d.slice(8)) + "日";
const match = (t, q) =>
  [t.title, t.note, t.tag]
    .join(" ")
    .toLowerCase()
    .includes(q.trim().toLowerCase());
const colors = ["蓝", "紫", "橙", "绿", "粉"];
function color(t) {
  return (
    { __proto__: null, 工作: 0, 学习: 1, 生活: 2, 运动: 3 }[t.tag] ??
    (t.tag.charCodeAt(0) % 5 || 0)
  );
}
function Icon({ icon: I, label, cls = "", ...props }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={"icon " + cls}
      {...props}
    >
      <I />
    </button>
  );
}
function Box({ t, onClick }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={t.done}
      aria-label={(t.done ? "取消完成 " : "完成 ") + t.title}
      className={"box " + (t.done ? "checked" : "")}
      onClick={onClick}
    >
      {t.done && <Check />}
    </button>
  );
}
function Modal({ title, close, children }) {
  const ref = useRef();
  // Close before unmount so the native dialog restores focus to its opener.
  useLayoutEffect(() => {
    const el = ref.current;
    el.showModal();
    el.querySelector("[data-focus]")?.focus();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section>
        <header>
          <h2>{title}</h2>
          <Icon icon={X} label="关闭" onClick={close} />
        </header>
        {children}
      </section>
    </dialog>
  );
}
const phases = { focus: "专注", break: "短休" };
const states = {
  idle: "待机",
  running: "运行中",
  paused: "已暂停",
  finished: "已结束",
};
const notices = {
  focus: "专注结束，休息一下吧",
  break: "短休结束，可以开始专注了",
};

function usePomodoro() {
  const [timer, setTimer] = useState(readTimer);
  const current = useRef(timer.round);
  const act = useCallback((round, action) => {
    // Ignore clicks and callbacks from an earlier version of this round.
    if (current.current !== round) return;
    const next = transition(round, action, Date.now());
    if (next === round) return;
    current.current = next;
    setTimer({ round: next, warning: saveTimer(next) });
    if (next.status === "finished")
      window.dispatchEvent(
        new CustomEvent("dailo:pomodoro-complete", { detail: next.phase }),
      );
  }, []);
  return { ...timer, act };
}

function Pomodoro({ round, warning, act, visible, show, close }) {
  const { phase, status } = round;
  const locked = status === "running" || status === "paused";
  const [left, setLeft] = useState(() => remaining(round, Date.now()));
  useLayoutEffect(() => {
    if (round.status !== "running") return;
    let timeout;
    function sync() {
      clearTimeout(timeout);
      const ms = remaining(round, Date.now());
      if (!ms) return act(round, "tick");
      setLeft(ms);
      timeout = setTimeout(sync, ms % 1000 || 1000);
    }
    sync();
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pageshow", sync);
    return () => {
      clearTimeout(timeout);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pageshow", sync);
    };
  }, [round, act]);

  const ms = status === "running" ? left : remaining(round, Date.now());
  const display = clock(Math.ceil(ms / 1000));
  const [action, label] = {
    idle: ["start", "开始"],
    running: ["pause", "暂停"],
    paused: ["resume", "继续"],
    finished: ["next", "开始" + phases[nextPhase(phase)]],
  }[status];
  const Badge =
    status === "paused" ? Pause : status === "finished" ? CircleCheck : Timer;
  return (
    <>
      <button
        className={"pomodoro " + (status === "idle" ? "border" : "active")}
        aria-label={`番茄钟 · ${phases[phase]} · ${states[status]} ${display}`}
        aria-haspopup="dialog"
        title="番茄钟"
        onClick={show}
      >
        <Badge />
        {locked ? (
          <>
            <span>{status === "paused" ? states[status] : phases[phase]}</span>
            {display}
          </>
        ) : status === "finished" ? (
          "已结束"
        ) : (
          "番茄钟"
        )}
      </button>
      {visible && (
        <Modal title="番茄钟" close={close}>
          <div className="phases" role="radiogroup" aria-label="阶段">
            {Object.entries(phases).map(([id, name]) => (
              <label key={id}>
                <input
                  type="radio"
                  name="phase"
                  checked={phase === id}
                  disabled={locked}
                  onChange={() => act(round, id)}
                />
                {name}
              </label>
            ))}
          </div>
          <div
            className="dial"
            style={{ "--angle": (ms / lengths[phase]) * 360 + "deg" }}
          >
            <div>
              <span>
                {phases[phase]} · {states[status]}
              </span>
              <strong role="timer" aria-label="剩余时间">
                {display}
              </strong>
            </div>
          </div>
          <div className="timer-info" role="status">
            {status === "finished"
              ? notices[phase]
              : locked
                ? "重置后可切换阶段"
                : "每段结束后，手动开始下一段"}
          </div>
          {warning && <p className="timer-info late">{warning}</p>}
          <footer className="timer-controls">
            <button className="border" onClick={() => act(round, "reset")}>
              <RotateCcw />
              重置
            </button>
            <button
              className="primary"
              data-focus
              onKeyDown={(e) => {
                if (e.repeat && e.key === "Enter") e.preventDefault();
              }}
              onClick={(e) => {
                if (e.detail <= 1) act(round, action);
              }}
            >
              {status === "running" ? <Pause /> : <Play />}
              {label}
            </button>
          </footer>
        </Modal>
      )}
    </>
  );
}
function load(today) {
  try {
    const data = localStorage.getItem(key);
    return data ? validate(JSON.parse(data)) : sample(today);
  } catch {
    return null;
  }
}
function App() {
  const pomodoro = usePomodoro();
  const [now, setNow] = useState(new Date()),
    today = dateKey(now),
    minute = now.getHours() * 60 + now.getMinutes();
  const [date, setDate] = useState(today),
    [view, setView] = useState(0),
    [mobile, setMobile] = useState(false);
  const [dark, theme] = useState(() => {
    try {
      return localStorage.getItem("dailo-theme") === "dark";
    } catch {
      return false;
    }
  });
  const [db, setDB] = useState(() => load(today)),
    [failure, fail] = useState(!db);
  const data = db || { tasks: [], blocks: [] };
  useEffect(() => {
    if (!db) return;
    try {
      if (!localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify(db));
    } catch {
      fail(true);
    }
  }, []);
  const [modal, open] = useState(null),
    [toast, tip] = useState(null),
    timer = useRef();
  const [query, search] = useState(""),
    [filter, setFilter] = useState({
      status: "全部",
      priority: "",
      tag: "",
      order: "",
    }),
    [fold, collapse] = useState(false);
  const [drag, preview] = useState(null),
    timeline = useRef(),
    [jump, scrollTo] = useState(null);
  const past = useMemo(() => pending(data, today), [db, today]);
  const tags = [...new Set(data.tasks.map((t) => t.tag).filter(Boolean))];
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    try {
      localStorage.setItem("dailo-theme", dark ? "dark" : "light");
    } catch {}
  }, [dark]);
  function notify(msg, undo = null) {
    tip({ msg, undo });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => tip(null), 5000);
  }
  function save(next, msg) {
    setDB(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      fail(false);
    } catch {
      fail(true);
    }
    if (msg) notify(msg, data);
    else tip(null);
  }
  function go(d, v = 0) {
    scrollTo(null);
    setDate(d);
    setView(v);
    open(null);
  }
  function move(n) {
    scrollTo(null);
    if (view === 2) {
      const d = dateOf(date);
      d.setDate(1);
      d.setMonth(d.getMonth() + n);
      setDate(dateKey(d));
    } else setDate(add(date, n * (view === 1 ? 7 : 1)));
  }
  function edit(t) {
    open({ kind: "task", t });
  }
  function event(b) {
    open({ kind: "block", b });
  }
  function find() {
    search("");
    open({ kind: "find" });
  }
  function toggle(t) {
    save(putTask(data, { ...t, done: !t.done }));
  }
  useEffect(() => {
    function handle(e) {
      if (modal || e.altKey || e.isComposing) return;
      const k = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && k === "k") {
        e.preventDefault();
        find();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.target.matches("input,textarea,select"))
        return;
      if (k === "n") edit(emptyTask(date));
      else if (k === "t") go(today, view);
      else if (k === "arrowleft") move(-1);
      else if (k === "arrowright") move(1);
      else if (k === "/") find();
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  });
  const dates = view === 1 ? week(date) : [date];
  const tasks = dayTasks(data, date),
    completed = tasks.filter((t) => t.done).length;
  const blocks = (d) => data.blocks.filter((b) => b.date === d);
  const total = (d) => blocks(d).reduce((sum, b) => sum + b.end - b.start, 0);
  const planned = (t) => data.blocks.filter((b) => b.task === t.id);
  const late = (t) => !t.done && t.due && t.due < today;
  const status = (t) =>
    t.done ? "已完成" : planned(t).length ? "已排期" : "未排期";
  const shown = tasks.filter(
    (t) =>
      (filter.status === "全部" ||
        filter.status === status(t) ||
        (filter.status === "已逾期" && late(t))) &&
      (!filter.tag || filter.tag === t.tag) &&
      (filter.priority === "" || +filter.priority === t.priority),
  );
  if (filter.order)
    shown.sort((a, b) =>
      filter.order === "优先级"
        ? b.priority - a.priority
        : (a.due || "z").localeCompare(b.due || "z"),
    );
  const finished = shown.filter((t) => t.done);
  useLayoutEffect(() => {
    if (!timeline.current) return;
    const start =
      jump?.minute ??
      (dates.includes(today) && minute >= 360 && minute <= 1320
        ? clamp(minute - 80, 0, 450)
        : 450);
    timeline.current.scrollTop = Math.max(
      0,
      (jump ? start - 40 : Math.min(450, start)) * 1.4 - 10,
    );
    if (
      !jump &&
      dates.includes(today) &&
      minute <= 1320 &&
      minute > 450 + timeline.current.clientHeight / 1.4 - 20
    )
      timeline.current.scrollTop = (minute - 150) * 1.4;
  }, [view, date, jump, mobile]);
  function showBlock(b) {
    go(b.date);
    setMobile(true);
    scrollTo({ minute: b.start });
  }
  function storeBlock({ lane, count, ...b }) {
    const list = data.blocks.filter((x) => x.id !== b.id);
    save(
      { ...data, blocks: [...list, b] },
      clock(b.start) + " – " + clock(b.end) + " 已排期",
    );
  }
  function makeBlock(d, start, t) {
    const used = t ? planned(t).reduce((n, b) => n + b.end - b.start, 0) : 0;
    const len = t
      ? Math.max(15, t.estimate > used ? t.estimate - used : t.estimate)
      : 60;
    return {
      id: uid(),
      date: d,
      start,
      end: Math.min(1440, start + len),
      ...(t ? { task: t.id, color: color(t) } : { title: "", color: 0 }),
    };
  }
  function schedule(t) {
    const b = makeBlock(date, 0, t);
    const start = freeSlot(
      blocks(date),
      date === today ? Math.max(480, Math.ceil(minute / 15) * 15) : 480,
      b.end,
    );
    if (start === null) {
      event(makeBlock(date, 540, t));
      return;
    }
    b.start = start;
    b.end += start;
    storeBlock(b);
    showBlock(b);
  }
  function startDrag(e, item, mode) {
    if (
      e.button !== 0 ||
      e.target.closest("button") ||
      (e.pointerType === "touch" && mode === "new")
    )
      return;
    const x = e.clientX,
      y = e.clientY,
      offset =
        mode === "move" ? y - e.currentTarget.getBoundingClientRect().top : 0;
    const columns = [...timeline.current.querySelectorAll(".column")];
    let active = false,
      next = null,
      frame;
    const track = (mx, my) => {
      const el = timeline.current,
        r = el.getBoundingClientRect();
      const col = columns.find((c) => {
        const a = c.getBoundingClientRect();
        return mx >= a.left && mx < a.right;
      });
      next = null;
      if (col && my >= r.top - 10 && my <= r.bottom + 10) {
        const d = col.dataset.date;
        const m =
          Math.round((my - col.getBoundingClientRect().top - offset) / 21) * 15;
        const len = item.end - item.start;
        if (mode === "new") next = makeBlock(d, clamp(m, 0, 1425), item);
        if (mode === "move") {
          const start = clamp(m, 0, 1440 - len);
          next = { ...item, date: d, start, end: start + len };
        }
        if (mode === "top")
          next = { ...item, start: clamp(m, 0, item.end - 15) };
        if (mode === "bottom")
          next = { ...item, end: clamp(m, item.start + 15, 1440) };
        if (my < r.top + 30 || my > r.bottom - 30) {
          el.scrollTop += my < r.top + 30 ? -9 : 9;
          frame = requestAnimationFrame(() => track(mx, my));
        }
      }
      preview(next);
    };
    function movePointer(p) {
      if (!active && Math.hypot(p.clientX - x, p.clientY - y) < 5) return;
      active = true;
      cancelAnimationFrame(frame);
      track(p.clientX, p.clientY);
    }
    function stop(p) {
      cancelAnimationFrame(frame);
      preview(null);
      window.removeEventListener("pointermove", movePointer);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      if (active) {
        const prevent = (ev) => {
          ev.stopPropagation();
          ev.preventDefault();
        };
        window.addEventListener("click", prevent, {
          capture: true,
          once: true,
        });
        setTimeout(() => window.removeEventListener("click", prevent, true), 0);
        if (next && p.type === "pointerup") storeBlock(next);
      }
    }
    window.addEventListener("pointermove", movePointer);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }
  function row(t) {
    const plan = planned(t);
    return (
      <article
        key={t.id}
        className={"row " + (t.done ? "done" : "")}
        onPointerDown={(e) => startDrag(e, t, "new")}
        onClick={(e) => {
          if (!e.target.closest("button")) edit(t);
        }}
      >
        <GripVertical className="grip" />
        <Box t={t} onClick={() => toggle(t)} />
        <div className="info">
          <div className="name">
            <span title={t.title}>{t.title}</span>
            {(t.parent || t.days.length > 0) && <Repeat2 />}
            <Flag
              aria-label={priorities[t.priority] + "优先级"}
              className={"flag f" + t.priority}
            />
          </div>
          <div className="meta">
            {t.tag && <small className={"c" + color(t)}>{t.tag}</small>}
            <span>
              <Clock3 />
              {t.estimate} 分钟
            </span>
            {t.due && (
              <span className={late(t) ? "late" : ""}>
                <CalendarDays />
                {late(t)
                  ? "已逾期"
                  : t.due === today
                    ? "今天"
                    : t.due === add(today, 1)
                      ? "明天"
                      : short(t.due)}
              </span>
            )}
          </div>
        </div>
        {t.done ? (
          <Check className="muted" />
        ) : (
          <Icon
            cls={plan.length ? "scheduled" : ""}
            icon={plan.length ? CalendarCheck2 : CalendarPlus}
            label={
              plan.length ? "已排期 · 查看或拆分" : "未排期 · 一键排入日程"
            }
            onClick={() => (plan.length ? edit(t) : schedule(t))}
          />
        )}
      </article>
    );
  }
  function taskPanel() {
    return (
      <aside className={"panel " + (mobile ? "hide" : "")}>
        <header>
          <h2>
            <ListChecks />
            待办清单 <em>{tasks.length}</em>
          </h2>
          <button className="primary" onClick={() => edit(emptyTask(date))}>
            <Plus />
            新建待办
          </button>
        </header>
        <nav>
          {[
            "全部",
            "未排期",
            "已排期",
            ...(["已逾期", "已完成"].includes(filter.status)
              ? [filter.status]
              : []),
          ].map((s) => (
            <button
              key={s}
              className={s === filter.status ? "active" : ""}
              onClick={() => setFilter({ ...filter, status: s })}
            >
              {s}
            </button>
          ))}
          <i />
          <Icon
            icon={SlidersHorizontal}
            label="筛选"
            cls={filter.tag || filter.priority !== "" ? "active" : ""}
            onClick={() => open({ kind: "filter" })}
          />
          <Icon
            icon={ArrowUpDown}
            label="排序"
            cls={filter.order ? "active" : ""}
            onClick={() => open({ kind: "filter" })}
          />
        </nav>
        <div className="rows">
          {shown.filter((t) => !t.done).map(row)}
          {!!finished.length && (
            <>
              <button className="fold" onClick={() => collapse(!fold)}>
                {fold ? <ChevronRight /> : <ChevronDown />}已完成 ·{" "}
                {finished.length}
              </button>
              {!fold && finished.map(row)}
            </>
          )}
          {!shown.length && (
            <p className="empty">
              {tasks.length ? "暂无符合条件的待办" : "今天想做点什么？"}
              <button
                onClick={() =>
                  tasks.length
                    ? setFilter({
                        status: "全部",
                        priority: "",
                        tag: "",
                        order: "",
                      })
                    : edit(emptyTask(date))
                }
              >
                {tasks.length ? "清除筛选" : "添加待办"}
              </button>
            </p>
          )}
        </div>
        <footer>
          <button onClick={() => carry()}>
            <History />
            顺延到今天 {past.length || ""}
          </button>
          <i />
          {data.tasks.some((t) => t.demo) || data.blocks.some((b) => b.demo) ? (
            <button onClick={clearDemo}>清除示例</button>
          ) : (
            <span>拖动待办排期</span>
          )}
        </footer>
      </aside>
    );
  }
  function carry() {
    if (!past.length) {
      notify("没有需要顺延的待办");
      return;
    }
    save(migrate(data, past, today), "已顺延 " + past.length + " 条待办");
    setFilter({ status: "全部", priority: "", tag: "", order: "" });
    go(today);
    setMobile(false);
  }
  function clearDemo() {
    const tasks = data.tasks.filter((t) => !t.demo);
    save(
      {
        tasks,
        blocks: data.blocks.filter((b) =>
          b.task ? taskById({ tasks }, b.task) : !b.demo,
        ),
      },
      "示例已清除",
    );
    open(null);
  }
  function block(b) {
    const t = b.task && taskById(data, b.task),
      title = t ? t.title : b.title;
    const h = (b.end - b.start) * 1.4;
    return (
      <div
        key={b.id}
        title={title + " " + clock(b.start) + " – " + clock(b.end)}
        className={[
          "block",
          "c" + b.color,
          t?.done ? "done" : "",
          h < 55 ? "compact" : "",
          drag?.id === b.id ? "dragging" : "",
        ].join(" ")}
        style={{
          top: b.start * 1.4 + 1,
          height: h - 3,
          left: (b.lane / b.count) * 100 + "%",
          width: "calc(" + 100 / b.count + "% - 6px)",
        }}
        onPointerDown={(e) => startDrag(e, b, e.target.dataset.edge || "move")}
        onClick={(e) => {
          e.stopPropagation();
          if (!e.target.closest("button")) event(b);
        }}
      >
        {t && <Box t={t} onClick={() => toggle(t)} />}
        <div className="info">
          <strong>{title}</strong>
          <span>
            {clock(b.start)} – {clock(b.end)}
          </span>
        </div>
        {!view && (
          <Icon icon={Ellipsis} label="编辑时间块" onClick={() => event(b)} />
        )}
        <div data-edge="top" />
        <div data-edge="bottom" />
      </div>
    );
  }
  function calendar() {
    const first = date.slice(0, 8) + "01",
      start = week(first)[0];
    return (
      <div className="month">
        {days.map((d) => (
          <b key={d}>周{d}</b>
        ))}
        {Array.from({ length: 42 }, (_, i) => {
          const d = add(start, i),
            ts = dayTasks(data, d),
            n = ts.filter((t) => t.done).length;
          return (
            <button
              key={d}
              className={
                (d === date ? "selected " : "") +
                (d.slice(0, 7) !== date.slice(0, 7) ? "muted" : "")
              }
              onClick={() => go(d)}
            >
              <b className={d === today ? "today" : ""}>{Number(d.slice(8))}</b>
              {!!ts.length && (
                <>
                  <span>
                    {n}/{ts.length} <u>已完成</u>
                  </span>
                  <progress value={n} max={ts.length} />
                </>
              )}
              {!!total(d) && <small>{duration(total(d))}</small>}
            </button>
          );
        })}
      </div>
    );
  }
  function agenda() {
    return (
      <main
        className={
          "panel " +
          (view === 1
            ? "weekly "
            : view === 2
              ? "monthly "
              : mobile
                ? ""
                : "hide")
        }
      >
        <header>
          <h2>
            <ChartNoAxesGantt />
            {["日程时间轴", "本周日程", "月历概览"][view]}
          </h2>
          <div className="stats">
            <span
              style={{
                "--angle": (completed / (tasks.length || 1)) * 360 + "deg",
              }}
              className="ring"
            />
            {date === today ? "今日" : "当日"}进度{" "}
            <b>
              {completed} / {tasks.length}
            </b>
            <s />
            <Clock3 />
            已规划 <b>{duration(total(date))}</b>
          </div>
          <button
            className="border"
            onClick={() =>
              event(
                makeBlock(
                  date,
                  Math.min(
                    1425,
                    date === today ? Math.ceil(minute / 15) * 15 : 540,
                  ),
                ),
              )
            }
          >
            <Plus />
            新建日程
          </button>
        </header>
        {view === 2 ? (
          calendar()
        ) : (
          <>
            <div className="week">
              {week(date).map((d, i) => (
                <button
                  key={d}
                  className={
                    (date === d ? "selected " : "") +
                    (d === today ? "current" : "")
                  }
                  onClick={() => go(d, view)}
                >
                  周{days[i]}
                  <b>{Number(d.slice(8))}</b>
                  {view === 1 && <small>{duration(total(d))}</small>}
                </button>
              ))}
            </div>
            <div className="scroll" ref={timeline}>
              <div className="timeline">
                <div className="scale">
                  {hours.map((h) => (
                    <span
                      key={h}
                      style={{
                        top: h * 84,
                        visibility:
                          dates.includes(today) &&
                          Math.abs(h * 60 - minute) < 12
                            ? "hidden"
                            : "",
                      }}
                    >
                      {pad(h)}:00
                    </span>
                  ))}
                </div>
                {dates.map((d) => (
                  <div
                    key={d}
                    className="column"
                    data-date={d}
                    onClick={(e) =>
                      event(
                        makeBlock(
                          d,
                          clamp(
                            Math.floor(
                              (e.clientY -
                                e.currentTarget.getBoundingClientRect().top) /
                                21,
                            ) * 15,
                            0,
                            1425,
                          ),
                        ),
                      )
                    }
                  >
                    {layout([
                      ...blocks(d).filter((b) => b.id !== drag?.id),
                      ...(drag?.date === d ? [drag] : []),
                    ]).map(block)}
                    {today === d && (
                      <div className="line" style={{ top: minute * 1.4 }} />
                    )}
                  </div>
                ))}
                {dates.includes(today) && (
                  <time style={{ top: minute * 1.4 }}>{clock(minute)}</time>
                )}
              </div>
            </div>
          </>
        )}
      </main>
    );
  }
  function close() {
    open(null);
  }
  function backup() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    a.download = "Dailo-" + today + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  async function restore(file) {
    if (!file) return;
    try {
      const next = validate(JSON.parse(await file.text()));
      if (
        confirm(
          "将用备份中的 " +
            next.tasks.length +
            " 条待办记录和 " +
            next.blocks.length +
            " 个时间块替换当前数据，继续吗？",
        )
      ) {
        save(next, "已恢复备份");
        close();
      }
    } catch {
      alert("文件无法读取或数据格式有误，原数据已保留。");
    }
  }
  function overlay() {
    if (!modal || modal.kind === "pomodoro") return null;
    const { kind, t, b } = modal;
    if (t)
      return (
        <TaskForm
          key={t.id}
          series={() => edit(taskById(data, t.parent))}
          {...{ t, close, tags }}
          existing={!!taskById(data, t.id)}
          blocks={planned(t)}
          event={event}
          extra={() => event(makeBlock(date, 540, t))}
          submit={(x, remove) => {
            const next = putTask(data, x, remove);
            if (
              remove &&
              !confirm(
                x.days.length
                  ? "删除此系列及关联排期？已单独编辑的日期会保留。"
                  : "删除这条待办及关联排期？",
              )
            )
              return;
            if (
              !remove &&
              next.blocks.length < data.blocks.length &&
              !confirm("修改重复规则会移除不再匹配的排期，继续吗？")
            )
              return;
            save(next, remove ? "已删除待办" : "待办已保存");
            close();
            if (!remove) {
              if (x.date !== t.date || !taskById(data, x.id)) {
                go(x.date);
                setMobile(false);
              }
              setFilter({ status: "全部", priority: "", tag: "", order: "" });
            }
          }}
        />
      );
    if (b)
      return (
        <BlockForm
          {...{ b, close, edit }}
          t={b.task && taskById(data, b.task)}
          existing={data.blocks.some((x) => x.id === b.id)}
          submit={(x, remove) => {
            if (remove)
              save(
                { ...data, blocks: data.blocks.filter((y) => y.id !== b.id) },
                "已移除时间块",
              );
            else {
              storeBlock(x);
              setDate(x.date);
              if (view === 2) setView(0);
              setMobile(true);
              scrollTo({ minute: x.start });
            }
            close();
          }}
        />
      );
    if (kind === "filter")
      return <Filter {...{ filter, setFilter, tags, close }} />;
    if (kind === "find") {
      const results = [
        ...new Map(
          [...data.tasks, ...tasks, ...data.blocks.filter((b) => !b.task)]
            .filter((x) => match(x, query))
            .map((x) => [x.id, x]),
        ).values(),
      ];
      return (
        <Modal title="全局搜索" close={close}>
          <input
            type="search"
            placeholder="搜索待办、备注、标签或日程"
            data-focus
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <div className="results">
            {results.map((x) => (
              <button
                key={x.id}
                onClick={() => {
                  if (x.start !== undefined) showBlock(x);
                  else {
                    go(x.date);
                    setMobile(false);
                    edit(x);
                  }
                }}
              >
                {x.title}
                <i />
                {x.date}{" "}
                {x.start !== undefined
                  ? clock(x.start)
                  : x.hidden
                    ? "重复系列"
                    : status(x)}
              </button>
            ))}
            {!results.length && <p>没有找到相关内容</p>}
          </div>
        </Modal>
      );
    }
    return (
      <Modal title="设置与备份" close={close}>
        <p>
          数据自动保存在当前浏览器中。更换设备、移动网页文件或清理浏览器数据前，请先导出备份。
        </p>
        <div className="actions">
          <button className="border" onClick={backup}>
            <Download />
            导出 JSON
          </button>
          <label className="border">
            <Upload />
            导入 JSON
            <input
              hidden
              type="file"
              accept=".json"
              onChange={(e) => restore(e.target.files[0])}
            />
          </label>
        </div>
        <h3>快捷键</h3>
        {[
          ["新建待办", "N"],
          ["回到今天", "T"],
          ["前一天 / 后一天（日视图）", "← / →"],
          ["全局搜索", "Ctrl / ⌘ + K 或 /"],
        ].map(([l, k]) => (
          <p className="shortcut" key={l}>
            {l}
            <kbd>{k}</kbd>
          </p>
        ))}
        <p>
          拖动待办至时间轴排期，可多次拖入拆分。拖动时间块上下边缘改变时长，周视图可跨天移动。点击空白时段添加独立日程。
        </p>
        <p>
          顺延会把历史未完成且今天及以后没有排期的待办移到今天，保留原截止日期和历史时间块。
        </p>
        {(data.tasks.some((t) => t.demo) ||
          data.blocks.some((b) => b.demo)) && (
          <button onClick={clearDemo}>清除示例</button>
        )}
      </Modal>
    );
  }
  const d = dateOf(date);
  return (
    <>
      <div className="bar">
        <div className="brand">
          <svg width="35" height="35" viewBox="0 0 36 36">
            <rect width="36" height="36" rx="11" fill="var(--accent)" />
            <path
              d="M9 18l6 6 12-13M10 11h6"
              fill="none"
              stroke="white"
              strokeWidth="3.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Dailo
        </div>
        <div className="navigation">
          <button className="date" onClick={() => go(date, 2)}>
            {d.getFullYear()}年{d.getMonth() + 1}月
            {view !== 2 && d.getDate() + "日"}
            <ChevronDown />
          </button>
          <Icon icon={ChevronLeft} label="上一页" onClick={() => move(-1)} />
          <Icon icon={ChevronRight} label="下一页" onClick={() => move(1)} />
          <button
            className="border"
            onClick={() => {
              go(today, view);
              scrollTo({ minute });
            }}
          >
            今天
          </button>
        </div>
        <div className="views">
          {views.map((v, i) => {
            const I = [PanelTop, Columns3, CalendarDays][i];
            return (
              <button
                key={v}
                className={view === i ? "on" : ""}
                onClick={() => go(date, i)}
              >
                <I />
                {v}
              </button>
            );
          })}
        </div>
        <div className="tools">
          <Pomodoro
            {...pomodoro}
            visible={modal?.kind === "pomodoro"}
            show={() => open({ kind: "pomodoro" })}
            close={close}
          />
          <button className="search" aria-label="全局搜索" onClick={find}>
            <Search />
            <span>搜索</span>
            <kbd>{/Mac/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}</kbd>
          </button>
          <Icon
            icon={dark ? Sun : Moon}
            label="切换主题"
            onClick={() => theme(!dark)}
          />
          <Icon
            icon={Settings}
            label="设置与备份"
            onClick={() => open({ kind: "settings" })}
          />
        </div>
      </div>
      {!modal && (
        <div role="status" className="timer-notice">
          {pomodoro.round.status === "finished" &&
            notices[pomodoro.round.phase]}
        </div>
      )}
      {failure && (
        <button className="late" onClick={() => open({ kind: "settings" })}>
          本地存储不可用或数据异常，请及时导出备份
        </button>
      )}
      {view === 0 && (
        <div className="switch">
          <button
            className={!mobile ? "active" : ""}
            onClick={() => setMobile(false)}
          >
            待办清单
          </button>
          <button
            className={mobile ? "active" : ""}
            onClick={() => setMobile(true)}
          >
            日程时间轴
          </button>
        </div>
      )}
      <div className="workspace">
        {!view && taskPanel()}
        {agenda()}
      </div>
      {overlay()}
      {toast && (
        <div className="toast">
          {toast.msg}
          {toast.undo && (
            <button
              onClick={() => {
                save(toast.undo);
                tip(null);
              }}
            >
              <Undo2 />
              撤销
            </button>
          )}
        </div>
      )}
    </>
  );
}
function Filter({ filter, setFilter, tags, close }) {
  const [f, set] = useState(filter);
  return (
    <Modal title="筛选与排序" close={close}>
      {Object.entries({
        status: ["状态", "全部", "未排期", "已排期", "已完成", "已逾期"],
        priority: ["优先级", "", "2", "1", "0"],
        tag: ["标签", "", ...tags],
        order: ["排序", "", "截止日期", "优先级"],
      }).map(([key, [label, ...opts]]) => (
        <div key={key}>
          <h3>{label}</h3>
          <div className="actions">
            {opts.map((x) => (
              <button
                key={x}
                className={f[key] === x ? "picked" : "border"}
                onClick={() => set({ ...f, [key]: x })}
              >
                {!x
                  ? key === "order"
                    ? "默认"
                    : "全部"
                  : key === "priority"
                    ? priorities[x]
                    : x}
              </button>
            ))}
          </div>
        </div>
      ))}
      <footer>
        <button
          onClick={() => {
            setFilter({ status: "全部", priority: "", tag: "", order: "" });
            close();
          }}
        >
          重置
        </button>
        <i />
        <button
          className="primary"
          onClick={() => {
            setFilter(f);
            close();
          }}
        >
          应用
        </button>
      </footer>
    </Modal>
  );
}
function TaskForm({
  t,
  series,
  close,
  submit,
  tags,
  existing,
  blocks,
  event,
  extra,
}) {
  const [x, set] = useState(t),
    [repeat, setRepeat] = useState(
      t.days.length === 7
        ? "每天"
        : t.days.join() === "0,1,2,3,4"
          ? "工作日"
          : t.days.length
            ? "每周"
            : "不重复",
    );
  const dirty = x !== t;
  const field = (k) => ({
    value: x[k],
    onChange: (e) => set({ ...x, [k]: e.target.value }),
  });
  return (
    <Modal title={existing ? "编辑待办" : "新建待办"} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!x.title.trim()) return;
          let date = x.date;
          if (
            x.date &&
            x.days.length &&
            (!existing || t.date !== x.date || t.days.join() !== x.days.join())
          ) {
            for (let i = 0; i < 7 && !x.days.includes(weekday(date)); i++)
              date = add(date, 1);
          }
          submit({
            ...x,
            date,
            title: x.title.trim(),
            tag: x.tag.trim(),
            estimate: +x.estimate,
            demo: false,
          });
        }}
      >
        <input
          placeholder="要做什么？"
          aria-label="标题"
          required
          data-focus
          {...field("title")}
        />
        <textarea placeholder="添加备注…" {...field("note")} />
        <div className="grid">
          <label>
            待办日期
            <input
              type="date"
              required
              min="1900-01-01"
              max="9999-12-31"
              {...field("date")}
            />
          </label>
          <label>
            截止日期
            <input
              type="date"
              min="1900-01-01"
              max="9999-12-31"
              {...field("due")}
            />
          </label>
          <label>
            标签
            <input list="tags" placeholder="输入或选择标签" {...field("tag")} />
            <datalist id="tags">
              {tags.map((tag) => (
                <option key={tag}>{tag}</option>
              ))}
            </datalist>
          </label>
          <label>
            预计耗时（分钟）
            <input
              required
              type="number"
              min="15"
              max="1440"
              {...field("estimate")}
            />
          </label>
          <label>
            优先级
            <select
              value={x.priority}
              onChange={(e) => set({ ...x, priority: +e.target.value })}
            >
              {priorities.map((p, i) => (
                <option key={p} value={i}>
                  {p}
                </option>
              ))}
            </select>
          </label>
          <label>
            从待办日期起重复
            <select
              value={repeat}
              onChange={(e) => {
                const r = e.target.value;
                setRepeat(r);
                set({
                  ...x,
                  days:
                    r === "不重复"
                      ? []
                      : r === "每周"
                        ? [weekday(x.date)]
                        : days.map((_, i) => i).slice(0, r === "每天" ? 7 : 5),
                });
              }}
            >
              {["不重复", "每天", "工作日", "每周"].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
        </div>
        {repeat === "每周" && (
          <div className="actions">
            {days.map((d, i) => (
              <button
                type="button"
                className={x.days.includes(i) ? "picked" : "border"}
                key={d}
                onClick={() =>
                  set({
                    ...x,
                    days: x.days.includes(i)
                      ? x.days.filter((n) => n !== i)
                      : [...x.days, i],
                  })
                }
              >
                {d}
              </button>
            ))}
          </div>
        )}
        {t.hidden && <p>首日已顺延，此处管理后续重复规则。</p>}
        {t.parent && (
          <p>
            本次修改只影响这一天。
            <button type="button" className="active" onClick={series}>
              编辑重复系列
            </button>
          </p>
        )}
        {existing && (
          <>
            <h3>
              已安排 {duration(blocks.reduce((s, b) => s + b.end - b.start, 0))}
            </h3>
            {blocks.map((b) => (
              <button
                type="button"
                key={b.id}
                disabled={dirty}
                onClick={() => event(b)}
              >
                {b.date}　{clock(b.start)} – {clock(b.end)} <Pencil />
              </button>
            ))}
            <button
              type="button"
              className="active"
              disabled={dirty}
              onClick={extra}
            >
              <Plus />
              {dirty ? "请先保存修改" : "添加时间段"}
            </button>
          </>
        )}
        <footer>
          {existing && (
            <Icon
              label="删除待办"
              cls="late"
              icon={Trash2}
              onClick={() => submit(t, true)}
            />
          )}
          <i />
          <button type="button" onClick={close}>
            取消
          </button>
          <button
            className="primary"
            disabled={!x.title.trim() || (repeat === "每周" && !x.days.length)}
          >
            保存
          </button>
        </footer>
      </form>
    </Modal>
  );
}
function BlockForm({ b, t, existing, close, edit, submit }) {
  const [x, set] = useState(b);
  function time(k, label) {
    return (
      <label>
        {label}
        <input
          required
          type="time"
          disabled={x[k] === 1440}
          value={clock(x[k] % 1440)}
          onChange={(e) => set({ ...x, [k]: e.target.valueAsNumber / 60000 })}
        />
      </label>
    );
  }
  return (
    <Modal
      title={t ? "任务排期" : existing ? "编辑日程" : "新建日程"}
      close={close}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit({
            id: x.id,
            date: x.date,
            start: x.start,
            end: x.end,
            color: x.color,
            ...(t ? { task: t.id } : { title: x.title.trim() }),
          });
        }}
      >
        {t ? (
          <button type="button" onClick={() => edit(t)}>
            {t.title}
            <Pencil />
          </button>
        ) : (
          <input
            placeholder="日程标题"
            data-focus
            required
            value={x.title}
            onChange={(e) => set({ ...x, title: e.target.value })}
          />
        )}
        <label>
          日期
          <input
            type="date"
            required
            min="1900-01-01"
            max="9999-12-31"
            value={x.date}
            onChange={(e) => set({ ...x, date: e.target.value })}
          />
        </label>
        <div className="grid">
          {time("start", "开始时间")}
          {time("end", "结束时间")}
        </div>
        <label className="midnight">
          <input
            type="checkbox"
            checked={x.end === 1440}
            onChange={(e) =>
              set({
                ...x,
                end: e.target.checked ? 1440 : Math.min(x.start + 60, 1439),
              })
            }
          />
          结束于当天 24:00
        </label>
        <div className="actions">
          {colors.map((c, i) => (
            <button
              aria-label={c}
              key={i}
              type="button"
              className={"swatch c" + i}
              onClick={() => set({ ...x, color: i })}
            >
              {x.color === i && <Check />}
            </button>
          ))}
        </div>
        <p>
          {x.end - x.start >= 15
            ? duration(x.end - x.start)
            : "结束时间需比开始时间晚至少 15 分钟"}
        </p>
        <footer>
          {existing && (
            <button
              type="button"
              className="late"
              onClick={() => submit(x, true)}
            >
              <Trash2 />
              {t ? "取消排期" : "删除日程"}
            </button>
          )}
          <i />
          <button type="button" onClick={close}>
            取消
          </button>
          <button
            className="primary"
            disabled={!(x.end - x.start >= 15) || (!t && !x.title.trim())}
          >
            保存
          </button>
        </footer>
      </form>
    </Modal>
  );
}
createRoot(document.querySelector("#root")).render(<App />);
