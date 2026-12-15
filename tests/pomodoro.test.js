import test from "node:test";
import assert from "node:assert/strict";
import { remaining, transition, parseTimer } from "../src/pomodoro.js";

const start = 1_800_000_000_000;
for (const [phase, full, other] of [
  ["focus", 1_500_000, "break"],
  ["break", 300_000, "focus"],
]) {
  const idle = { phase, status: "idle" };
  const running = transition(idle, "start", start);
  const due = start + full;
  test(
    phase + " uses the deadline and keeps fractional seconds when paused",
    () => {
      assert.equal(remaining(idle, start), full);
      assert.equal(running.deadline, due);
      assert.equal(remaining(running, start - 1), full);
      assert.equal(remaining(running, due + 1), 0);
      assert.equal(transition(running, "start", start + 1), running);
      assert.equal(transition(running, other, start + 1), running);
      const paused = transition(running, "pause", start + 10_345);
      assert.equal(remaining(paused, due + 1), full - 10_345);
      assert.equal(transition(paused, "pause", due), paused);
      assert.equal(transition(paused, other, due), paused);
      const resumed = transition(paused, "resume", start + 70_345);
      assert.equal(resumed.deadline, due + 60_000);
      assert.equal(transition(resumed, "resume", due), resumed);
      assert.equal(remaining(resumed, due + 59_999), 1);
    },
  );

  test(phase + " expires once, even when pausing at the deadline", () => {
    const finished = transition(running, "pause", due);
    assert.deepEqual(finished, { phase, status: "finished" });
    assert.equal(transition(finished, "tick", due + 60_000), finished);
    assert.equal(transition(finished, "start", due + 60_000), finished);
    assert.deepEqual(transition(finished, other, due), {
      phase: other,
      status: "idle",
    });
    const next = transition(finished, "next", due + 60_000);
    assert.equal(next.phase, other);
    assert.equal(
      next.deadline,
      due + 60_000 + (other === "break" ? 300_000 : 1_500_000),
    );
    assert.equal(transition(next, "next", due + 60_000), next);
  });

  test(
    phase + " reset cancels every state and ignores superseded ticks",
    () => {
      for (const round of [
        idle,
        running,
        transition(running, "pause", start + 1),
        transition(running, "tick", due),
      ]) {
        const reset = transition(round, "reset", start + 10);
        assert.deepEqual(reset, idle);
        assert.equal(transition(reset, "tick", due), reset);
        const restarted = transition(reset, "start", start + 100);
        assert.equal(transition(restarted, "tick", due), restarted);
        assert.equal(remaining(restarted, due), 100);
      }
    },
  );
}

test("malformed or inconsistent records fall back to focus", () => {
  assert.deepEqual(parseTimer(null, start), {
    round: { phase: "focus", status: "idle" },
  });
  for (const invalid of [
    null,
    {},
    { phase: ["focus"], status: "idle" },
    { phase: "other", status: "idle" },
    { phase: "focus", status: "none" },
    { phase: "break", status: "idle", deadline: 1 },
    { phase: "focus", status: "running", deadline: "1" },
    { phase: "break", status: "running", deadline: start + 400_000 },
    ...[0, -1, 1.5, 300_001].map((remainingMs) => ({
      phase: "break",
      status: "paused",
      remainingMs,
    })),
  ]) {
    assert.deepEqual(parseTimer(JSON.stringify(invalid), start), {
      round: { phase: "focus", status: "idle" },
      warning: "计时记录异常，已重置",
    });
  }
});
