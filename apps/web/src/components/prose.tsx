import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { ProseLayout } from "@/components/page-layout";

const text = (n: ReactNode): string =>
  typeof n === "string" || typeof n === "number"
    ? String(n)
    : Array.isArray(n)
      ? n.map(text).join("")
      : isValidElement<{ children?: ReactNode }>(n)
        ? text(n.props.children)
        : "";

const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/**
 * Texto corrido das páginas institucionais. Os `<h2>` de primeiro nível ganham âncora e formam o
 * índice "Nesta página", que fica à esquerda em telas largas.
 */
export function Prose({ children }: { children: ReactNode }) {
  const toc: { id: string; label: string }[] = [];
  const body = Children.map(children, (c) => {
    if (isValidElement<{ id?: string; children?: ReactNode }>(c) && c.type === "h2") {
      const label = text(c.props.children).trim();
      const id = c.props.id ?? (slug(label) || `secao-${toc.length + 1}`);
      toc.push({ id, label });
      return cloneElement(c as ReactElement<{ id?: string }>, { id });
    }
    return c;
  });
  return <ProseLayout toc={toc}>{body}</ProseLayout>;
}
