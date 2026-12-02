import { FEED_TYPE_LABEL } from "./feed";

/** Filtros do feed via GET (funciona sem JavaScript, compartilhável por URL). */
export function FeedFilters({
  current,
}: {
  current: { tipo?: string; assunto?: string; de?: string; ate?: string };
}) {
  const field =
    "h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  return (
    <form
      method="get"
      action="/#feed"
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto_auto]"
      aria-label="Filtrar acontecimentos"
    >
      <label className="grid gap-1 text-sm">
        <span className="font-medium">Tipo de evento</span>
        <select name="tipo" defaultValue={current.tipo ?? ""} className={field}>
          <option value="">Todos</option>
          {Object.entries(FEED_TYPE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm">
        <span className="font-medium">Assunto</span>
        <select name="assunto" defaultValue={current.assunto ?? ""} className={field}>
          <option value="">Todos</option>
          {[
            "impostos",
            "saude",
            "educacao",
            "seguranca",
            "infraestrutura",
            "orcamento",
            "mobilidade",
            "meio-ambiente",
          ].map((t) => (
            <option key={t} value={t}>
              {t.replace("-", " ")}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm">
        <span className="font-medium">De</span>
        <input type="date" name="de" defaultValue={current.de} className={field} />
      </label>
      <label className="grid gap-1 text-sm">
        <span className="font-medium">Até</span>
        <input type="date" name="ate" defaultValue={current.ate} className={field} />
      </label>
      <button
        type="submit"
        className="h-11 self-end rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
      >
        Filtrar
      </button>
    </form>
  );
}
