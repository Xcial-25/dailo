export const timerKey = "dailo-pomodoro-v1";
export const lengths = { focus: 25 * 60_000, break: 5 * 60_000 };
export const nextPhase = (phase) => (phase === "focus" ? "break" : "focus");

const idle = (phase) => ({ phase, status: "idle" });
const running = (phase, deadline) => ({ phase, status: "running", deadline });

export function remaining(round, now) {
  const full = lengths[round.phase];
  switch (round.status) {
    case "running":
      return Math.max(0, Math.min(full, round.deadline - now));
    case "paused":
      return round.remainingMs;
    case "finished":
      return 0;
    case "idle":
      return full;
  }
}

// Store either an absolute deadline or the exact frozen remainder, never a tick count.
export function transition(round, action, now) {
  const { phase, status } = round;
  if (action === "reset") return idle(phase);
  if (status === "running") {
    const remainingMs = remaining(round, now);
    if (!remainingMs) return { phase, status: "finished" };
    if (action === "pause") return { phase, status: "paused", remainingMs };
  } else if (status === "paused") {
    if (action === "resume") return running(phase, now + round.remainingMs);
  } else if (Object.hasOwn(lengths, action) && action !== phase) {
    return idle(action);
  } else if (status === "idle" && action === "start") {
    return running(phase, now + lengths[phase]);
  } else if (status === "finished" && action === "next") {
    const next = nextPhase(phase);
    return running(next, now + lengths[next]);
  }
  return round;
}

function valid(round, now) {
  if (typeof round?.phase !== "string" || !Object.hasOwn(lengths, round.phase))
    return false;
  const { phase, status, deadline, remainingMs } = round;
  const fields = Object.keys(round).length;
  if (status === "running")
    return (
      fields === 3 &&
      Number.isSafeInteger(deadline) &&
      deadline > 0 &&
      deadline <= now + lengths[phase]
    );
  if (status === "paused")
    return (
      fields === 3 &&
      Number.isSafeInteger(remainingMs) &&
      remainingMs > 0 &&
      remainingMs <= lengths[phase]
    );
  return fields === 2 && (status === "idle" || status === "finished");
}

const unavailable = "无法保存计时，刷新后可能丢失";

export function readTimer() {
  try {
    return parseTimer(localStorage.getItem(timerKey), Date.now());
  } catch {
    return { round: idle("focus"), warning: unavailable };
  }
}

export function parseTimer(raw, now) {
  if (raw === null) return { round: idle("focus") };
  try {
    const round = JSON.parse(raw);
    if (valid(round, now)) return { round };
  } catch {
    // A malformed record is recoverable independently of the planner data.
  }
  return { round: idle("focus"), warning: "计时记录异常，已重置" };
}

export function saveTimer(round) {
  try {
    localStorage.setItem(timerKey, JSON.stringify(round));
  } catch {
    return unavailable;
  }
}
