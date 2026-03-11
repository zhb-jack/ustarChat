import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const port = Number(process.env.PORT || 18080);
const logPath = process.env.LOG_PATH || path.join(__dirname, "custom_platform_callback_log.jsonl");

function writeLog(record) {
  fs.appendFileSync(logPath, `${JSON.stringify(record)}\n`, "utf8");
}

function readRecentLogs(limit = 10) {
  if (!fs.existsSync(logPath)) {
    return [];
  }

  const lines = fs
    .readFileSync(logPath, "utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .slice(-Math.max(1, limit));

  return lines.map((line) => {
    try {
      return JSON.parse(line);
    } catch {
      return { raw: line };
    }
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

  if (req.method === "GET" && url.pathname === "/health") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ ok: true, port, logPath }));
    return;
  }

  if (req.method === "GET" && url.pathname === "/logs/latest") {
    const limit = Number(url.searchParams.get("limit") || 5);
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ ok: true, count: limit, items: readRecentLogs(limit) }));
    return;
  }

  if (req.method === "POST" && url.pathname === "/webhook/callback") {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      let body;

      try {
        body = raw ? JSON.parse(raw) : null;
      } catch {
        body = { raw };
      }

      const record = {
        received_at: new Date().toISOString(),
        method: req.method,
        path: url.pathname,
        query: Object.fromEntries(url.searchParams.entries()),
        headers: req.headers,
        body,
      };

      writeLog(record);

      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: true, message: "Callback received", logPath }));
    });
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify({ ok: false, message: "Not found" }));
});

server.listen(port, "0.0.0.0", () => {
  console.log(`[callback-receiver] listening on http://127.0.0.1:${port}`);
  console.log(`[callback-receiver] POST http://127.0.0.1:${port}/webhook/callback`);
  console.log(`[callback-receiver] GET http://127.0.0.1:${port}/logs/latest?limit=5`);
  console.log(`[callback-receiver] log file: ${logPath}`);
});
