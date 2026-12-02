import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Queue, QueueEvents, Worker } from "bullmq";
import { prisma } from "@g360/database";
import { createConnection, createQueues, DEFAULT_JOB_OPTIONS } from "../src/queues";
import { syncSchedulers } from "../src/scheduler";

const connection = createConnection();
const queues = createQueues(connection);
let sourceId: string;

beforeAll(async () => {
  await connection.flushdb();
  const s = await prisma.publicSource.upsert({
    where: { slug: "teste-filas" },
    update: {},
    create: {
      slug: "teste-filas",
      name: "Fonte filas",
      publisher: "Teste",
      kind: "MANUAL",
      baseUrl: "https://example.invalid/",
    },
  });
  sourceId = s.id;
  await prisma.collectionJob.deleteMany({ where: { sourceId } });
});

afterAll(async () => {
  await prisma.collectionJob.deleteMany({ where: { sourceId } });
  await Promise.all([...queues.values()].map((q) => q.close()));
  await connection.flushdb();
  connection.disconnect();
  await prisma.$disconnect();
});

describe("filas e agendamento persistente", () => {
  it("política padrão: retry com backoff exponencial", () => {
    expect(DEFAULT_JOB_OPTIONS.attempts).toBe(5);
    expect(DEFAULT_JOB_OPTIONS.backoff).toMatchObject({ type: "exponential" });
  });

  it("cria agendamento para tarefa ativa e remove ao pausar", async () => {
    const job = await prisma.collectionJob.create({
      data: {
        sourceId,
        agent: "legislativo",
        name: "teste.coleta",
        intervalSeconds: 1800,
        enabled: true,
      },
    });
    expect(await syncSchedulers(queues)).toBe(1);
    let s = await queues.get("legislativo")!.getJobSchedulers();
    expect(s.map((x) => x.key)).toContain(`collect:${job.id}`);
    expect(s.find((x) => x.key === `collect:${job.id}`)?.every).toBe(1_800_000);

    await prisma.collectionJob.update({ where: { id: job.id }, data: { paused: true } });
    expect(await syncSchedulers(queues)).toBe(0);
    s = await queues.get("legislativo")!.getJobSchedulers();
    expect(s.map((x) => x.key)).not.toContain(`collect:${job.id}`);
  });

  it("intervalo mínimo de 60s protege as fontes", async () => {
    const job = await prisma.collectionJob.create({
      data: {
        sourceId,
        agent: "financeiro",
        name: "teste.rapido",
        intervalSeconds: 5,
        enabled: true,
      },
    });
    await syncSchedulers(queues);
    const s = await queues.get("financeiro")!.getJobSchedulers();
    expect(s.find((x) => x.key === `collect:${job.id}`)?.every).toBe(60_000);
  });

  it("deduplica tarefas com o mesmo jobId (idempotência) e reexecuta após falha", async () => {
    const q = new Queue("teste-retry", { connection, prefix: "g360test" });
    const events = new QueueEvents("teste-retry", {
      connection: createConnection(),
      prefix: "g360test",
    });
    let calls = 0;
    const w = new Worker(
      "teste-retry",
      async () => {
        calls++;
        if (calls < 3) throw new Error("falha transitória");
        return "ok";
      },
      { connection: createConnection(), prefix: "g360test" },
    );
    const opts = { jobId: "fixo-1", attempts: 3, backoff: { type: "fixed" as const, delay: 50 } };
    const j1 = await q.add("x", {}, opts);
    const j2 = await q.add("x", {}, opts);
    expect(j2.id).toBe(j1.id);
    await j1.waitUntilFinished(events, 10_000);
    expect(calls).toBe(3);
    await w.close();
    await events.close();
    await q.obliterate({ force: true });
    await q.close();
  });
});
