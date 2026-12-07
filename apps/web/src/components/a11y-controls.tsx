"use client";
import { useEffect, useState } from "react";
import { AArrowDown, AArrowUp, Moon, Sun } from "lucide-react";
import { Button } from "@g360/ui";

const SCALES = [100, 112, 125, 140, 150];

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* armazenamento indisponível: preferências valem só nesta visita */
  }
}

/** Controles de acessibilidade: tamanho da letra e modo escuro. */
export function A11yControls() {
  const [scale, setScale] = useState(100);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    // Sincroniza com o estado aplicado pelo script inicial (evita flash).
    const s = Number(read("g360:font-scale") ?? 100);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setScale(SCALES.includes(s) ? s : 100);
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  function applyScale(next: number) {
    setScale(next);
    document.documentElement.style.setProperty("--font-scale", String(next / 100));
    // Letra ampliada: o cabeçalho troca o menu em linha pelo botão "Menu completo" (ver globals.css).
    document.documentElement.toggleAttribute("data-font-large", next >= 125);
    write("g360:font-scale", String(next));
  }
  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    document.documentElement.style.colorScheme = next ? "dark" : "light";
    write("g360:theme", next ? "dark" : "light");
  }
  const idx = SCALES.indexOf(scale);

  return (
    <div className="flex items-center gap-1" role="group" aria-label="Acessibilidade">
      <Button
        variant="ghost"
        size="icon"
        onClick={() => applyScale(SCALES[Math.max(0, idx - 1)]!)}
        disabled={idx <= 0}
        aria-label="Diminuir tamanho das letras"
      >
        <AArrowDown />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => applyScale(SCALES[Math.min(SCALES.length - 1, idx + 1)]!)}
        disabled={idx >= SCALES.length - 1}
        aria-label={`Aumentar tamanho das letras (atual: ${scale}%)`}
      >
        <AArrowUp />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        onClick={toggleTheme}
        aria-label={dark ? "Ativar modo claro" : "Ativar modo escuro"}
        aria-pressed={dark}
      >
        {dark ? <Sun /> : <Moon />}
      </Button>
    </div>
  );
}

/** Script executado antes da pintura para aplicar tema e escala salvos. */
export const THEME_INIT_SCRIPT = `(function(){try{var d=document.documentElement;var t=localStorage.getItem('g360:theme');if(t==='dark'){d.classList.add('dark');d.style.colorScheme='dark';}var s=Number(localStorage.getItem('g360:font-scale'));if([112,125,140,150].indexOf(s)>-1){d.style.setProperty('--font-scale',String(s/100));if(s>=125)d.setAttribute('data-font-large','');}}catch(e){}try{var m=document.documentElement;if(!matchMedia('(prefers-reduced-motion: reduce)').matches){m.classList.add('motion');setTimeout(function(){if(!m.classList.contains('motion-ready'))m.classList.remove('motion');},2500);}}catch(e){}})();`;
