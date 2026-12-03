"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

/**
 * Movimento do portal, com GSAP, em poucos gestos e sempre com propósito:
 * - [data-reveal]: o bloco sobe e aparece quando entra na tela;
 * - [data-stagger]: os filhos aparecem em sequência curta;
 * - [data-count]: o número conta do zero até o valor (o texto final é o do servidor);
 * - [data-draw]: o traço de um gráfico (medidor do placar) se desenha;
 * - [data-grow]: a barra cresce da esquerda.
 * Só transform/opacity/traço; nada bloqueia clique. Com "reduzir movimento" nada disso roda.
 */
export function Motion() {
  const pathname = usePathname();
  useEffect(() => {
    const root = document.documentElement;
    if (!root.classList.contains("motion")) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.registerPlugin(ScrollTrigger);
    const once = (trigger: Element, start = "top 90%") => ({ trigger, start, once: true });

    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((el) => {
        gsap.fromTo(
          el,
          { y: 18, autoAlpha: 0 },
          { y: 0, autoAlpha: 1, duration: 0.9, ease: "power3.out", scrollTrigger: once(el) },
        );
      });
      gsap.utils.toArray<HTMLElement>("[data-stagger]").forEach((group) => {
        gsap.fromTo(
          group.children,
          { y: 24, autoAlpha: 0 },
          {
            y: 0,
            autoAlpha: 1,
            duration: 0.9,
            ease: "power3.out",
            stagger: 0.08,
            scrollTrigger: once(group, "top 88%"),
          },
        );
      });
      gsap.utils.toArray<HTMLElement>("[data-count]").forEach((el) => {
        const end = Number(el.dataset.count);
        if (!Number.isFinite(end) || end <= 0) return;
        const final = el.textContent;
        const n = { v: 0 };
        el.textContent = "0";
        gsap.to(n, {
          v: end,
          duration: 1.2,
          ease: "power2.out",
          scrollTrigger: once(el, "top 95%"),
          onUpdate: () => {
            el.textContent = String(Math.round(n.v));
          },
          onComplete: () => {
            el.textContent = final;
          },
        });
      });
      gsap.utils.toArray<SVGPathElement>("[data-draw]").forEach((p) => {
        const len = p.getTotalLength();
        gsap.fromTo(
          p,
          { strokeDasharray: len, strokeDashoffset: len },
          {
            strokeDashoffset: 0,
            duration: 1.1,
            ease: "power3.out",
            delay: Number(p.dataset.draw) || 0,
            scrollTrigger: once(p, "top 95%"),
            clearProps: "strokeDasharray,strokeDashoffset",
          },
        );
      });
      gsap.utils.toArray<HTMLElement>("[data-grow]").forEach((el) => {
        gsap.fromTo(
          el,
          { scaleX: 0, transformOrigin: "left center" },
          { scaleX: 1, duration: 1, ease: "power3.out", scrollTrigger: once(el, "top 95%") },
        );
      });
    });
    root.classList.add("motion-ready");
    return () => ctx.revert();
  }, [pathname]);
  return null;
}
