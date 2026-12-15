import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { timerKey } from "../src/pomodoro.js";

const focusDone = "专注结束，休息一下吧";
const breakDone = "短休结束，可以开始专注了";
const url = pathToFileURL("dist/index.html").href;

export async function testPomodoro(browser) {
  for (const width of [1366, 390]) {
    const p = await browser.newPage({
      viewport: { width, height: width === 390 ? 844 : 900 },
      isMobile: width === 390,
      hasTouch: width === 390,
    });
    p.setDefaultTimeout(3000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e)));
    p.on("console", (msg) => {
      if (["warning", "error"].includes(msg.type())) errors.push(msg.text());
    });
    try {
      await p.context().setOffline(true);
      await p.clock.install({ time: new Date(2026, 11, 15, 9) });
      await p.clock.pauseAt(new Date(2026, 11, 15, 9, 1));
      await p.addInitScript(() => {
        window.completions = [];
        window.addEventListener("dailo:pomodoro-complete", (e) =>
          window.completions.push(e.detail),
        );
      });
      await p.goto(url);
      const button = (name) => p.getByRole("button", { name, exact: true });
      const click = (name) => button(name).click();
      const radio = (name) => p.getByRole("radio", { name, exact: true });
      const entry = p.getByTitle("番茄钟");
      const open = () => (width === 390 ? entry.tap() : entry.click());
      const close = () => p.keyboard.press("Escape");
      const see = (text) => p.getByText(text, { exact: true }).waitFor();
      const time = async (value) => {
        await p.getByRole("timer").getByText(value, { exact: true }).waitFor();
      };
      const advance = (ms) => p.clock.fastForward(ms);
      const events = async (...phases) =>
        assert.deepEqual(await p.evaluate(() => window.completions), phases);
      const data = () => p.evaluate(() => localStorage.getItem("dailo-v1"));
      const record = () =>
        p.evaluate((key) => JSON.parse(localStorage.getItem(key)), timerKey);
      const fits = async () => {
        assert.ok(
          await p.evaluate(
            () =>
              document.body.scrollWidth <= innerWidth &&
              [...document.querySelectorAll(".bar button, dialog[open]")].every(
                (el) => {
                  const r = el.getBoundingClientRect();
                  return (
                    r.width > 0 &&
                    r.left >= 0 &&
                    r.right <= innerWidth &&
                    r.bottom <= innerHeight
                  );
                },
              ),
          ),
        );
      };

      // AC1: empty planner, all three views, no automatic start.
      await click("清除示例");
      if (width === 390) await click("切换主题");
      const initial = await data();
      assert.deepEqual(JSON.parse(initial), { tasks: [], blocks: [] });
      for (const view of ["日视图", "周视图", "月视图"]) {
        await click(view);
        await open();
        await time("25:00");
        await p.getByText("短休", { exact: true }).click();
        await time("05:00");
        await radio("专注").check();
        await advance(2000);
        await time("25:00");
        await fits();
        await close();
      }

      // AC2–3: repeated input, freeze and resume, reset across old deadlines.
      await entry.press("Enter");
      await button("开始").waitFor();
      assert.ok(
        await button("开始").evaluate((el) => el === document.activeElement),
      );
      await close();
      assert.ok(await entry.evaluate((el) => el === document.activeElement));
      await open();
      for (const [phase, full, paused, resumed] of [
        ["专注", "25:00", "24:50", "24:45"],
        ["短休", "05:00", "04:50", "04:45"],
      ]) {
        await radio(phase).check();
        await button("开始").dblclick();
        await advance(10_000);
        await time(paused);
        assert.ok(await radio("短休").isDisabled());
        await see("重置后可切换阶段");
        await click("暂停");
        await advance(60_000);
        await time(paused);
        assert.ok(await radio("专注").isDisabled());
        await click("继续");
        await advance(5000);
        await time(resumed);
        await click("重置");
        await click("开始");
        await click("暂停");
        await click("重置");
        await click("重置");
        await advance(1_600_000);
        await time(full);
        await events();
      }

      // AC4: the toolbar keeps time while navigating, each phase ends just once.
      await radio("专注").check();
      await button("开始").press("Enter");
      await close();
      await click("下一页");
      await click("周视图");
      await fits();
      await advance(1_499_999);
      await entry.filter({ hasText: "00:01" }).waitFor();
      await advance(1);
      await see(focusDone);
      await advance(600_000);
      await events("focus");
      await open();
      await time("00:00");
      await click("开始短休");
      await time("05:00");
      await advance(300_000);
      await time("00:00");
      await see(breakDone);
      await advance(1000);
      await events("focus", "break");
      await click("开始专注");
      await time("25:00");
      await see("专注 · 运行中");
      await fits();
      assert.equal(await data(), initial);
      assert.equal(
        await p.locator("html").getAttribute("data-theme"),
        width === 390 ? "dark" : "light",
      );

      // AC7: preserve deadlines, frozen milliseconds and completion across reloads.
      await advance(10_321);
      const running = await record();
      await p.reload();
      await open();
      await time("24:50");
      assert.deepEqual(await record(), running);
      await click("暂停");
      assert.equal((await record()).remainingMs, 1_489_679);
      await advance(1_500_000);
      await p.reload();
      await open();
      await time("24:50");
      await see("专注 · 已暂停");
      await click("继续");
      await advance(679);
      await time("24:49");
      await p.goto("about:blank");
      await advance(1_500_000);
      await p.goto(url);
      await see(focusDone);
      await events("focus");
      await p.reload();
      await see(focusDone);
      await open();
      await time("00:00");
      await events();
      await click("重置");
      await close();
      assert.equal(await p.getByText(focusDone).count(), 0);
      assert.equal(await data(), initial);
      if (width === 1366) {
        // AC5–6: skip callbacks during editing, then test scheduling and undo.
        await click("日视图");
        await click("新建待办");
        const title = p.getByLabel("标题", { exact: true });
        await title.fill("番茄联动测试");
        await click("保存");
        const before = await data();
        await open();
        await click("开始");
        await close();
        await p.getByText("番茄联动测试").click();
        await title.fill("未保存的草稿");
        await p.clock.setSystemTime((await record()).deadline + 2000);
        await p.evaluate(() =>
          document.dispatchEvent(new Event("visibilitychange")),
        );
        await entry.filter({ hasText: "已结束" }).waitFor({ timeout: 1000 });
        assert.equal(await title.inputValue(), "未保存的草稿");
        assert.ok(await title.evaluate((el) => el === document.activeElement));
        await close();
        await see(focusDone);
        await events("focus");
        assert.equal(await data(), before);

        await open();
        await click("开始短休");
        await close();
        await advance(299_000);
        await click("未排期 · 一键排入日程");
        await advance(1000);
        await see(breakDone);
        await events("focus", "break");
        assert.equal(JSON.parse(await data()).blocks.length, 1);
        await click("撤销");
        assert.equal(await data(), before);
        await see(breakDone);
        await open();
        await radio("专注").check();
        await time("25:00");
        await click("开始");
        await click("暂停");
        await close();
        for (const w of [
          320, 375, 391, 601, 861, 1001, 1151, 1200, 1281, 1366,
        ]) {
          await p.setViewportSize({ width: w, height: 900 });
          await fits();
        }

        // AC8: corrupt data and unavailable storage are distinct failures.
        await p.evaluate((key) => localStorage.setItem(key, "{"), timerKey);
        await p.reload();
        await open();
        await see("计时记录异常，已重置");
        await time("25:00");
        await click("开始");
        assert.equal((await record()).status, "running");
        assert.equal(await data(), before);

        // Deny access to the storage object itself, then restore it in the same document.
        await p.addInitScript(() => {
          const descriptor = Object.getOwnPropertyDescriptor(
            window,
            "localStorage",
          );
          window.restoreStorage = () =>
            Object.defineProperty(window, "localStorage", descriptor);
          Object.defineProperty(window, "localStorage", {
            configurable: true,
            get() {
              throw new DOMException("Denied", "SecurityError");
            },
          });
        });
        await p.reload();
        await open();
        const warning = "无法保存计时，刷新后可能丢失";
        await see(warning);
        await click("开始");
        await advance(10_000);
        await time("24:50");
        await see(warning);
        await p.evaluate(() => {
          window.restoreStorage();
        });
        await click("暂停");
        assert.equal((await record()).remainingMs, 1_490_000);
        assert.equal(await p.getByText(warning).count(), 0);
        assert.equal(await data(), before);
      }
      assert.deepEqual(errors, []);
      console.info(`Pomodoro offline ${width}px passed`);
    } finally {
      await p.close();
    }
  }
}
