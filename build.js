import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const js = (
  await build({
    entryPoints: ["src/app.jsx"],
    bundle: true,
    minify: true,
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  })
).outputFiles[0].text;
mkdirSync("dist", { recursive: true });
writeFileSync(
  "dist/index.html",
  `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Dailo · 待办日程表</title><style>${readFileSync("src/style.css")}</style></head><body style="margin:0"><div id="root"></div><script>${js.replaceAll(/<\/script/gi, "<\\/script")}</script></body></html>`,
);
