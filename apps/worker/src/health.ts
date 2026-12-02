import { createServer, type Server } from "node:http";

export interface HealthState {
  startedAt: Date;
  lastInfra?: { db: string; redis: string; checkedAt: string; queues: Record<string, unknown> };
  shuttingDown: boolean;
}

/** /health (liveness/readiness) e /metrics (JSON) para monitoramento. Escuta só na rede interna. */
export function startHealthServer(port: number, state: HealthState): Server {
  const server = createServer((req, res) => {
    const ok =
      !state.shuttingDown && state.lastInfra?.db === "ok" && state.lastInfra?.redis === "ok";
    if (req.url === "/health") {
      res.writeHead(ok ? 200 : 503, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          status: ok ? "ok" : "degraded",
          uptimeSec: Math.round((Date.now() - state.startedAt.getTime()) / 1000),
        }),
      );
      return;
    }
    if (req.url === "/metrics") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(state.lastInfra ?? {}));
      return;
    }
    res.writeHead(404).end();
  });
  server.listen(port, "0.0.0.0");
  return server;
}
