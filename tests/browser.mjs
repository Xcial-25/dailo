import { testPomodoro } from "./pomodoro.browser.mjs";
import { timerKey } from "../src/pomodoro.js";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    (await (await import("@sparticuz/chromium")).default.executablePath()),
  args: ["--no-sandbox", "--disable-gpu"],
});
const p = await browser.newPage({ viewport: { width: 1366, height: 900 } });
p.setDefaultTimeout(2500);
const errors = [];
p.on("pageerror", (e) => errors.push(String(e)));
await p.clock.setFixedTime(new Date(2026, 11, 15, 9, 12));
const get = (s) => p.locator(s);
const click = (text) => p.getByText(text, { exact: true }).first().click();
const data = () =>
  p.evaluate(() => JSON.parse(localStorage.getItem("dailo-v1")));
const drag = async (a, b) => {
  await p.mouse.move(a.x, a.y);
  await p.mouse.down();
  await p.mouse.move(b.x, b.y, { steps: 12 });
  await p.mouse.up();
};
try {
  await p.goto(pathToFileURL("dist/index.html").href);
  await click("清除示例");
  await p.keyboard.press("n");
  await get('[aria-label="标题"]').fill("联动测试");
  await get("textarea").fill("搜索备注");
  await click("保存");
  await get("aside article .icon").click();
  assert.equal((await data()).blocks[0].start, 555);
  const row = await get(".name").boundingBox(),
    col = await get(".column").boundingBox();
  await drag(
    { x: row.x + 20, y: row.y + 8 },
    { x: col.x + 100, y: col.y + 585 * 1.4 },
  );
  assert.equal(await get(".block").count(), 2);
  let [a, b] = await get(".block").evaluateAll((els) =>
    els.map((e) => e.getBoundingClientRect()),
  );
  assert.ok(a.right <= b.left);
  await get(".block .box").first().click();
  assert.equal(await get(".done").count(), 3);
  await get(".row .box").click();
  assert.equal(await get(".done").count(), 0);
  await drag(
    { x: a.x + 30, y: a.y + a.height - 2 },
    { x: a.x + 30, y: a.y + a.height + 20 },
  );
  assert.equal((await data()).blocks.find((x) => x.start === 555).end, 630);
  await drag({ x: a.x + 30, y: a.y + 2 }, { x: a.x + 30, y: a.y - 20 });
  assert.equal((await data()).blocks.find((x) => x.end === 630).start, 540);
  await click("周视图");
  const r = await get(".block").first().boundingBox(),
    next = await get(".column").nth(2).boundingBox();
  await drag({ x: r.x + 10, y: r.y + 30 }, { x: next.x + 10, y: r.y + 30 });
  assert.ok((await data()).blocks.some((x) => x.date === "2026-12-16"));
  console.log("split, overlap, resize, move and sync passed");
  await click("月视图");
  await get(".month .today").click();
  await get(".column").click({ position: { x: 90, y: 1000 } });
  await get('[placeholder="日程标题"]').fill("独立日程");
  await click("保存");
  await get('[title="切换主题"]').click();
  await p.reload();
  assert.equal(await get(".block").count(), 2);
  assert.equal(await get("html").getAttribute("data-theme"), "dark");
  await p.getByTitle("番茄钟").click();
  await click("开始");
  await p.keyboard.press("Escape");
  const timerRecord = () =>
    p.evaluate((key) => localStorage.getItem(key), timerKey);
  const running = await timerRecord();
  assert.equal(JSON.parse(running).status, "running");
  await p.keyboard.press("Control+k");
  await get("[type=search]").fill("搜索备注");
  await get(".results button").click();
  await get('[aria-label="标题"]').fill("改名");
  await click("保存");
  assert.equal((await data()).tasks[0].title, "改名");
  await get('[title="设置与备份"]').click();
  const download = p.waitForEvent("download");
  await click("导出 JSON");
  const file = await (await download).path();
  assert.deepEqual(JSON.parse(await readFile(file, "utf8")), await data());
  await p.keyboard.press("Escape");
  p.on("dialog", (dialog) => dialog.accept());
  await click("改名");
  await get('[title="删除待办"]').click();
  assert.equal((await data()).blocks.length, 1);
  await get('[title="设置与备份"]').click();
  await get("[type=file]").setInputFiles(file);
  await get("dialog").waitFor({ state: "detached" });
  assert.equal((await data()).blocks.length, 3);
  assert.equal(await timerRecord(), running);
  console.log(
    "calendar, independent event, search, edit, delete, backup and reload passed",
  );
  await p.setViewportSize({ width: 390, height: 844 });
  await click("新建待办");
  await get('[aria-label="标题"]').fill("移动端测试");
  await get("select").last().selectOption("工作日");
  await click("保存");
  await p.keyboard.press("ArrowRight");
  await get("aside").getByText("移动端测试").waitFor();
  await p.keyboard.press("t");
  await get('[title="筛选"]').click();
  await get("dialog").getByText("未排期", { exact: true }).click();
  await click("应用");
  assert.equal(await get(".row").count(), 1);
  assert.equal(await p.evaluate(() => document.body.scrollWidth), 390);
  assert.deepEqual(errors, []);
  console.log(
    "mobile creation, weekday recurrence, shortcuts and filter passed",
  );
  await p.keyboard.press("ArrowLeft");
  await click("新建待办");
  await get('[aria-label="标题"]').fill("顺延测试");
  await get("select").first().selectOption("2");
  await click("保存");
  await get("aside footer button").first().click();
  assert.equal(
    (await data()).tasks.find((x) => x.title === "顺延测试").date,
    "2026-12-15",
  );
  await get('[title="排序"]').click();
  await get("dialog button").getByText("优先级", { exact: true }).click();
  await click("应用");
  assert.equal(await get(".row .name span").first().textContent(), "顺延测试");
  assert.deepEqual(errors, []);
  console.log("history carry and priority sorting passed");
  await testPomodoro(browser);
} finally {
  console.log(errors);
  await browser.close();
}
