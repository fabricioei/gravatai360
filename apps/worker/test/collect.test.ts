import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@g360/database";
import {
  RUN_LOCK_STALE_MS,
  closeOrphanRuns,
  runCollection,
  startRun,
  useWorkerRunner,
} from "../src/processors/collect";

// Fonte, município e tarefa isolados. A API do PNCP é simulada com respostas no formato do manual.
const IBGE = "9999903";
let jobId = "";
let sourceId = "";

const page = (valor: number) => ({
  data: [
    {
      numeroControlePNCP: "TESTE-WORKER-1",
      modalidadeId: 6,
      modalidadeNome: "Pregão - Eletrônico",
      objetoCompra: "Objeto fictício do teste do worker",
      valorTotalEstimado: valor,
      dataPublicacaoPncp: "2026-03-02T10:00:00",
      orgaoEntidade: { cnpj: "00000000000272", razaosocial: "ÓRGÃO TESTE" },
      unidadeOrgao: { codigoIbge: Number(IBGE), nomeUnidade: "Unidade Teste" },
    },
  ],
  totalPaginas: 1,
  paginasRestantes: 0,
});

function stubPncp(valor: number) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(page(valor)), { status: 200 })),
  );
}

beforeAll(async () => {
  await prisma.municipality.upsert({
    where: { slug: "teste-worker" },
    update: {},
    create: { ibgeCode: IBGE, name: "Município Teste Worker", slug: "teste-worker", state: "RS" },
  });
  const s = await prisma.publicSource.upsert({
    where: { slug: "teste-worker-pncp" },
    update: {},
    create: {
      slug: "teste-worker-pncp",
      name: "PNCP (teste)",
      publisher: "Teste",
      kind: "API",
      baseUrl: "https://example.invalid/",
    },
  });
  sourceId = s.id;
  await prisma.procurement.deleteMany({ where: { sourceId } });
  await prisma.sourceDocument.deleteMany({ where: { sourceId } });
  await prisma.collectionJob.deleteMany({ where: { sourceId } });
  const j = await prisma.collectionJob.create({
    data: {
      sourceId,
      agent: "licitacoes",
      name: "teste-contratacoes",
      intervalSeconds: 3600,
      enabled: false,
      config: {
        collector: "pncp.contratacoes",
        ibgeCode: IBGE,
        startDate: "2026-03-01",
        windowDays: 400,
        modalidades: [6],
      },
    },
  });
  jobId = j.id;
});
afterEach(() => vi.unstubAllGlobals());
afterAll(async () => {
  await prisma.collectionJob.deleteMany({ where: { sourceId } });
  await prisma.$disconnect();
});

describe("execução de coleta", () => {
  it("tarefa desligada não roda pelo agendamento", async () => {
    expect((await runCollection(jobId)).skipped).toBe(true);
  });

  it("simulação consulta a fonte e não grava nada", async () => {
    stubPncp(100);
    const s = await runCollection(jobId, { dryRun: true, ignoreDisabled: true });
    expect(s.seen).toBe(1);
    expect(s.sample?.[0]?.externalId).toBe("contratacao:TESTE-WORKER-1");
    expect(await prisma.sourceDocument.count({ where: { sourceId } })).toBe(0);
    expect(await prisma.collectionRun.count({ where: { jobId } })).toBe(0);
  });

  it("grava documento e licitação, é idempotente e versiona mudança", async () => {
    stubPncp(100);
    const first = await runCollection(jobId, { ignoreDisabled: true });
    expect(first).toMatchObject({ created: 1, projected: { created: 1 } });
    const again = await runCollection(jobId, { ignoreDisabled: true });
    expect(again).toMatchObject({ created: 0, unchanged: 1, projected: { unchanged: 1 } });
    stubPncp(120);
    const changed = await runCollection(jobId, { ignoreDisabled: true });
    expect(changed).toMatchObject({ updated: 1, projected: { updated: 1 } });

    const p = await prisma.procurement.findFirstOrThrow({ where: { sourceId } });
    expect(Number(p.estimatedValue)).toBe(120);
    expect(p.version).toBe(2);
    const doc = await prisma.sourceDocument.findFirstOrThrow({ where: { sourceId } });
    expect(doc.currentVersion).toBe(2);
    const runs = await prisma.collectionRun.findMany({ where: { jobId } });
    expect(runs.every((r) => r.status === "SUCCEEDED")).toBe(true);
    const job = await prisma.collectionJob.findUniqueOrThrow({ where: { id: jobId } });
    expect((job.config as { cursor?: string }).cursor).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const src = await prisma.publicSource.findUniqueOrThrow({ where: { id: sourceId } });
    expect(src.health).toBe("HEALTHY");
  });

  it("falha da fonte marca execução e saúde da fonte", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("indisponível", { status: 500 })),
    );
    const waits: number[] = [];
    await expect(
      runCollection(jobId, {
        ignoreDisabled: true,
        sleep: async (ms) => {
          waits.push(ms);
        },
      }),
    ).rejects.toThrow(/HTTP 500/);
    // Falha transitória: tentou de novo com espera crescente antes de desistir.
    expect(waits).toEqual([5_000, 20_000, 60_000]);
    const last = await prisma.collectionRun.findFirstOrThrow({
      where: { jobId },
      orderBy: { createdAt: "desc" },
      include: { logs: true },
    });
    expect(last.status).toBe("FAILED");
    expect(last.logs[0]?.level).toBe("error");
    const src = await prisma.publicSource.findUniqueOrThrow({ where: { id: sourceId } });
    expect(src.health).toBe("DEGRADED");
    // "Próxima" não fica no passado depois de uma falha.
    const job = await prisma.collectionJob.findUniqueOrThrow({ where: { id: jobId } });
    expect(job.nextRunAt!.getTime()).toBeGreaterThan(Date.now());
  });

  it("fonte cai no meio: grava o que veio, marca parcial e guarda o ponto de retomada", async () => {
    const before = await prisma.collectionJob.findUniqueOrThrow({ where: { id: jobId } });
    await prisma.collectionJob.update({
      where: { id: jobId },
      data: {
        config: {
          collector: "pncp.contratacoes",
          ibgeCode: IBGE,
          startDate: "2026-01-01",
          windowDays: 10,
          overlapDays: 15,
          modalidades: [6],
          // Este teste é sobre o histórico; sem a passada dos dias recentes, que usa a data de hoje.
          recentDays: 0,
        },
      },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (u: string) => {
        const ini = new URL(String(u)).searchParams.get("dataInicial");
        if (ini !== "20260101") throw new TypeError("terminated");
        return new Response(JSON.stringify(page(40)), { status: 200 });
      }),
    );
    try {
      const r = await runCollection(jobId, { ignoreDisabled: true, sleep: async () => {} });
      expect(r.seen).toBe(1);
      expect(r.issues[0]).toMatch(/Coleta parcial do PNCP/);
      const last = await prisma.collectionRun.findFirstOrThrow({
        where: { jobId },
        orderBy: { createdAt: "desc" },
      });
      expect(last.status).toBe("PARTIAL");
      const job = await prisma.collectionJob.findUniqueOrThrow({ where: { id: jobId } });
      // Concluiu até 10/01; cursor = 10/01 + 15 dias de sobreposição.
      expect((job.config as { cursor?: string }).cursor).toBe("2026-01-25");
    } finally {
      await prisma.collectionJob.update({
        where: { id: jobId },
        data: { config: before.config ?? {} },
      });
    }
  });

  it("não abre segunda execução enquanto a primeira está em andamento", async () => {
    stubPncp(10);
    const running = await prisma.collectionRun.create({
      data: { jobId, status: "RUNNING", attempt: 1, startedAt: new Date() },
    });
    try {
      const r = await runCollection(jobId, { ignoreDisabled: true });
      expect(r.skipped).toBe(true);
      expect(r.issues[0]).toMatch(/em andamento/);
      expect(await prisma.collectionRun.count({ where: { jobId, status: "RUNNING" } })).toBe(1);
    } finally {
      await prisma.collectionRun.update({
        where: { id: running.id },
        data: { status: "FAILED", finishedAt: new Date() },
      });
    }
  });

  it("execução manual durante a agendada é recusada, sem erro de chave única", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let started!: () => void;
    const inFlight = new Promise<void>((r) => (started = r));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        started();
        await gate;
        return new Response(JSON.stringify(page(20)), { status: 200 });
      }),
    );
    const first = runCollection(jobId, { ignoreDisabled: true });
    await inFlight;
    const second = await runCollection(jobId, { ignoreDisabled: true });
    expect(second.skipped).toBe(true);
    release();
    const a = await first;
    expect(a.skipped).toBeUndefined();
    expect(a.seen).toBe(1);
  });

  it("aberturas simultâneas: a trava deixa passar só uma", async () => {
    const runs = await Promise.all([1, 2, 3, 4].map(() => startRun(jobId, 1)));
    const opened = runs.filter((r) => r !== null);
    expect(opened).toHaveLength(1);
    await prisma.collectionRun.update({
      where: { id: opened[0]!.id },
      data: { status: "FAILED", finishedAt: new Date() },
    });
  });

  it("execução abandonada (worker caiu) não trava a tarefa para sempre", async () => {
    stubPncp(30);
    const stale = await prisma.collectionRun.create({
      data: {
        jobId,
        status: "RUNNING",
        attempt: 1,
        startedAt: new Date(Date.now() - RUN_LOCK_STALE_MS - 60_000),
      },
    });
    const r = await runCollection(jobId, { ignoreDisabled: true });
    expect(r.skipped).toBeUndefined();
    await prisma.collectionRun.update({
      where: { id: stale.id },
      data: { status: "FAILED", finishedAt: new Date() },
    });
  });

  it("worker reiniciado fecha as execuções que o anterior deixou abertas, e só elas", async () => {
    const mk = (runner: string | null) =>
      prisma.collectionRun.create({
        data: { jobId, status: "RUNNING", attempt: 1, startedAt: new Date(), runner },
      });
    const old = await mk("worker:anterior");
    const cli = await mk("cli:outro-conteiner:42");
    const legacy = await mk(null);
    const me = useWorkerRunner();
    const mine = await mk(me);
    try {
      expect(await closeOrphanRuns()).toBe(1);
      const status = async (id: string) =>
        (await prisma.collectionRun.findUniqueOrThrow({ where: { id } })).status;
      expect(await status(old.id)).toBe("FAILED");
      expect(
        (await prisma.collectionRun.findUniqueOrThrow({ where: { id: old.id } })).error,
      ).toMatch(/worker reiniciou/);
      expect(await status(cli.id)).toBe("RUNNING");
      expect(await status(legacy.id)).toBe("RUNNING");
      expect(await status(mine.id)).toBe("RUNNING");
    } finally {
      await prisma.collectionRun.updateMany({
        where: { id: { in: [cli.id, legacy.id, mine.id] } },
        data: { status: "FAILED", finishedAt: new Date() },
      });
    }
  });
});
