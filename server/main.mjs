import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { openStore, RequestError } from "./store.mjs";
import { interpret } from "./intake.mjs";

const site = resolve(dirname(fileURLToPath(import.meta.url)), "../site");
const contentTypes = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json",
  ".woff": "font/woff", ".jpg": "image/jpeg", ".txt": "text/plain; charset=utf-8",
};

function json(response, status, data, headers = {}) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers });
  response.end(JSON.stringify(data));
}

async function readJson(request, limit = 32_768) {
  if (request.headers["content-type"]?.split(";")[0] !== "application/json" ||
      request.headers["x-compass-request"] !== "1" ||
      request.headers["sec-fetch-site"] === "cross-site") {
    throw new RequestError(403, "الطلب غير مسموح.");
  }
  if (Number(request.headers["content-length"]) > limit) throw new RequestError(413, "الطلب أكبر من الحجم المسموح.");
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) throw new RequestError(413, "الطلب أكبر من الحجم المسموح.");
    chunks.push(chunk);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks));
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error();
    return data;
  } catch {
    throw new RequestError(400, "بيانات الطلب غير صالحة.");
  }
}

function fields(input, names, maxLength = 3000) {
  return Object.fromEntries(names.filter(name => typeof input?.[name] === "string" || typeof input?.[name] === "number")
    .map(name => [name, String(input[name]).slice(0, maxLength)]));
}

const declarationFields = ["product", "origin", "code", "direction", "value", "freight", "insurance", "quantity", "port", "reference", "documentName"];

export function startServer({ dbPath, host = "127.0.0.1", port = 4173, secureCookie = false } = {}) {
  const store = openStore(dbPath || process.env.COMPASS_DB || "compass.sqlite");
  const attempts = new Map();
  const cookie = (value, age) => `compass_session=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${secureCookie ? "; Secure" : ""}`;

  async function api(request, response, path) {
    const token = request.headers.cookie?.match(/(?:^|;\s*)compass_session=([a-f0-9]{64})(?:;|$)/)?.[1];
    const actor = store.account(token);
    if (request.method === "GET" && path === "/api/session") return json(response, 200, { actor });
    if (request.method === "POST" && path === "/api/login") {
      const input = await readJson(request);
      const ip = request.socket.remoteAddress;
      const now = Date.now();
      for (const [address, state] of attempts) if (state.until <= now) attempts.delete(address);
      const attempt = attempts.get(ip) ?? { count: 0, until: now + 5 * 60_000 };
      if (attempt.count >= 12) throw new RequestError(429, "حاول تسجيل الدخول مرة أخرى بعد بضع دقائق.");
      const session = store.authenticate(input.username, input.password);
      if (!session) {
        attempt.count++;
        attempts.set(ip, attempt);
        throw new RequestError(401, "اسم الحساب أو كلمة المرور غير صحيحة.");
      }
      attempts.delete(ip);
      store.logout(token);
      return json(response, 200, { actor: store.account(session) }, { "Set-Cookie": cookie(session, 28_800) });
    }
    if (request.method === "POST" && path === "/api/logout") {
      await readJson(request);
      store.logout(token);
      return json(response, 200, { actor: null }, { "Set-Cookie": cookie("", 0) });
    }
    if (!actor) throw new RequestError(401, "سجّل الدخول أولًا.");
    if (request.method === "GET" && path === "/api/declarations") {
      return json(response, 200, { rows: store.list(actor) });
    }
    if (request.method === "POST" && path === "/api/intake") {
      if (actor.role !== "trader") throw new RequestError(403, "التحليل متاح لحسابات المتعاملين.");
      const input = await readJson(request, 6_710_000);
      return json(response, 200, await interpret(input));
    }
    if (request.method === "POST" && path === "/api/declarations") {
      const input = await readJson(request);
      return json(response, 201, { row: store.create(actor, fields(input, declarationFields)) });
    }
    const match = path.match(/^\/api\/declarations\/([a-zA-Z0-9-]+)\/actions$/);
    if (request.method === "POST" && match) {
      const input = await readJson(request);
      const detail = fields(input, ["note", "manualTotal"], 500);
      detail.input = fields(input.input, ["product", "documentName"]);
      return json(response, 200, { row: store.act(actor, match[1], input.action, detail) });
    }
    throw new RequestError(404, "المسار غير موجود.");
  }

  const server = createServer(async (request, response) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("Content-Security-Policy", "default-src 'self'; img-src 'self' blob:; style-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    try {
      const path = new URL(request.url, "http://localhost").pathname;
      if (path.startsWith("/api/")) return await api(request, response, path);
      if (!["GET", "HEAD"].includes(request.method)) throw new RequestError(405, "الطريقة غير متاحة.");
      const relative = path.replace(/^\/(?:site\/)?/, "");
      const file = resolve(site, relative || "index.html");
      const type = contentTypes[extname(file)];
      if (!file.startsWith(site + sep) || !type) throw new RequestError(404, "الملف غير موجود.");
      const body = await readFile(file).catch(() => { throw new RequestError(404, "الملف غير موجود."); });
      response.writeHead(200, { "Content-Type": type });
      const content = extname(file) === ".html"
        ? body.toString().replace('<html ', '<html data-mode="pilot" ')
        : body;
      response.end(request.method === "HEAD" ? undefined : content);
    } catch (error) {
      if (error instanceof RequestError) return json(response, error.status, { error: error.message });
      if (!error.code && error instanceof Error && /[\u0600-\u06ff]/.test(error.message)) {
        return json(response, 422, { error: error.message });
      }
      console.error(error);
      return json(response, 500, { error: "تعذّر تنفيذ الطلب." });
    }
  });
  server.on("close", () => store.close());
  return server.listen(port, host);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const server = startServer({
    host: process.env.COMPASS_HOST || "127.0.0.1",
    port: Number(process.env.COMPASS_PORT || 4173),
    secureCookie: process.env.COMPASS_SECURE_COOKIE === "1",
  });
  server.on("listening", () => console.log(`Customs Compass listening on ${server.address().address}:${server.address().port}`));
}
