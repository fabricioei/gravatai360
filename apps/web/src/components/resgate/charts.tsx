"use client";
import { useId, useState } from "react";
import { formatDay } from "@g360/shared";

const nf = new Intl.NumberFormat("pt-BR");
const BLUE = "#0a2a66";

/** Total acumulado de assinaturas confirmadas por dia (uma série, sem legenda; o título a nomeia). */
export function SignaturesOverTime({
  rows,
}: {
  rows: { day: string; count: number; total: number }[];
}) {
  const [hover, setHover] = useState<number | null>(null);
  const titleId = useId();
  if (rows.length < 2)
    return (
      <p className="text-sm text-muted-foreground">
        O gráfico aparece quando houver assinaturas confirmadas em pelo menos dois dias.
      </p>
    );
  const W = 720;
  const H = 240;
  const pad = { l: 8, r: 8, t: 16, b: 28 };
  const max = Math.max(...rows.map((r) => r.total), 1);
  const x = (i: number) => pad.l + (i * (W - pad.l - pad.r)) / (rows.length - 1);
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  const line = rows.map((r, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(r.total).toFixed(1)}`);
  const area = `${line.join("")}L${x(rows.length - 1)},${H - pad.b}L${x(0)},${H - pad.b}Z`;
  const day = (d: string) =>
    formatDay(new Date(`${d}T12:00:00Z`), { day: "2-digit", month: "short" });
  const h = hover === null ? null : rows[hover]!;
  return (
    <figure className="space-y-3">
      <figcaption id={titleId} className="text-sm font-medium">
        Assinaturas confirmadas, total acumulado por dia
      </figcaption>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full touch-none"
          role="img"
          aria-labelledby={titleId}
          onPointerLeave={() => setHover(null)}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const px = ((e.clientX - r.left) / r.width) * W;
            const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (rows.length - 1));
            setHover(Math.min(Math.max(i, 0), rows.length - 1));
          }}
        >
          <line
            x1={pad.l}
            x2={W - pad.r}
            y1={H - pad.b}
            y2={H - pad.b}
            stroke="currentColor"
            className="text-border"
          />
          <path d={area} fill={BLUE} opacity={0.08} />
          <path
            d={line.join("")}
            fill="none"
            stroke={BLUE}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <text x={pad.l} y={H - 8} className="fill-muted-foreground text-[11px]">
            {day(rows[0]!.day)}
          </text>
          <text
            x={W - pad.r}
            y={H - 8}
            textAnchor="end"
            className="fill-muted-foreground text-[11px]"
          >
            {day(rows[rows.length - 1]!.day)}
          </text>
          {h && hover !== null && (
            <g>
              <line
                x1={x(hover)}
                x2={x(hover)}
                y1={pad.t}
                y2={H - pad.b}
                stroke="currentColor"
                className="text-muted-foreground"
                strokeDasharray="3 3"
              />
              <circle
                cx={x(hover)}
                cy={y(h.total)}
                r={5}
                fill={BLUE}
                stroke="white"
                strokeWidth={2}
              />
            </g>
          )}
        </svg>
        {h && hover !== null && (
          <div
            className="pointer-events-none absolute top-0 rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-sm"
            style={{
              left: `${(x(hover) / W) * 100}%`,
              transform: `translateX(${hover > rows.length / 2 ? "-105%" : "5%"})`,
            }}
          >
            <p className="font-medium">{day(h.day)}</p>
            <p>Total: {nf.format(h.total)}</p>
            <p className="text-muted-foreground">No dia: {nf.format(h.count)}</p>
          </div>
        )}
      </div>
      <p className="text-sm">
        Total até agora:{" "}
        <strong className="tabular-nums">{nf.format(rows[rows.length - 1]!.total)}</strong>
      </p>
      <details className="text-sm">
        <summary className="cursor-pointer font-medium underline">Ver em tabela</summary>
        <table className="data-plain mt-3 w-full">
          <thead>
            <tr>
              <th scope="col" className="text-left">
                Dia
              </th>
              <th scope="col" className="text-right">
                No dia
              </th>
              <th scope="col" className="text-right">
                Acumulado
              </th>
            </tr>
          </thead>
          <tbody>
            {rows
              .filter((r) => r.count > 0)
              .map((r) => (
                <tr key={r.day}>
                  <td>{day(r.day)}</td>
                  <td className="text-right tabular-nums">{nf.format(r.count)}</td>
                  <td className="text-right tabular-nums">{nf.format(r.total)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
