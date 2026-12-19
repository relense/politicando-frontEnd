// Serves the MSW handlers over real HTTP, so `next dev` and Playwright can use them.
import { Buffer } from "node:buffer";
import { createServer } from "node:http";
import { getResponse } from "msw";
import { handlers } from "./handlers";

const PORT = Number(process.env.MOCK_API_PORT ?? 4000);
/** An API outage, for e2e/caching.spec.ts: `POST /__mock/outage { "down": true }` answers 503 to everything else until switched back. */
let down = false;
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, CORS).end();
    return;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined;

  if (req.url?.endsWith("/__mock/outage")) {
    down = (JSON.parse(body?.toString() || "{}") as { down?: unknown }).down === true;
    res.writeHead(204, CORS).end();
    return;
  }
  if (down) {
    res.writeHead(503, { ...CORS, "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: { code: "unavailable", message: "The API is down (mock outage)" } }));
    return;
  }

  const response = await getResponse(
    handlers,
    new Request(`http://localhost:${PORT}${req.url}`, {
      method: req.method,
      headers: {
        "Content-Type": req.headers["content-type"] ?? "application/json",
        // The admin's session cookie, as the real API reads it.
        ...(req.headers.cookie ? { Cookie: req.headers.cookie } : {}),
      },
      body,
    }),
  );
  if (!response) {
    res.writeHead(404, CORS).end();
    return;
  }
  const cookies = response.headers.getSetCookie();
  res.writeHead(response.status, {
    ...CORS,
    "Content-Type": response.headers.get("content-type") ?? "application/json",
    ...(cookies.length > 0 ? { "Set-Cookie": cookies } : {}),
  });
  res.end(Buffer.from(await response.arrayBuffer()));
}).listen(PORT, () => console.log(`Mock API on http://localhost:${PORT}/api/v1`));
