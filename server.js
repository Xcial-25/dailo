import { createServer } from "node:http";
import { readFileSync } from "node:fs";
const html = readFileSync("dist/index.html");
createServer((req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(html);
}).listen(process.env.PORT || 3000);
