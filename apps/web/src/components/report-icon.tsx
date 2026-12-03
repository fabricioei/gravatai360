import {
  Accessibility,
  Building2,
  Bus,
  CircleDot,
  CircleHelp,
  Construction,
  Dog,
  Droplets,
  HeartPulse,
  Leaf,
  Lightbulb,
  Route,
  School,
  Signpost,
  TrafficCone,
  Trash2,
  Trees,
  TriangleAlert,
  Volume2,
  Waves,
  type LucideIcon,
} from "lucide-react";
import type { ReportIconName } from "@g360/shared";

/** Ícones permitidos para categorias (mesma lista de REPORT_ICONS). */
export const REPORT_ICON: Record<ReportIconName, LucideIcon> = {
  CircleDot,
  Route,
  Lightbulb,
  Droplets,
  Waves,
  Trash2,
  Accessibility,
  Bus,
  Signpost,
  Trees,
  Leaf,
  HeartPulse,
  Construction,
  CircleHelp,
  TriangleAlert,
  Dog,
  TrafficCone,
  Building2,
  School,
  Volume2,
};

/** Selo redondo com o ícone da categoria na cor configurada. */
export function CategoryIcon({
  icon,
  color,
  size = "md",
  className = "",
}: {
  icon: string;
  color: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const Icon = REPORT_ICON[icon as ReportIconName] ?? CircleHelp;
  const box = size === "sm" ? "size-8" : size === "lg" ? "size-14" : "size-11";
  const glyph = size === "sm" ? "size-4" : size === "lg" ? "size-7" : "size-5";
  return (
    <span
      aria-hidden="true"
      className={`inline-grid shrink-0 place-items-center rounded-full ${box} ${className}`}
      style={{ backgroundColor: `${color}1A`, color }}
    >
      <Icon className={glyph} strokeWidth={2} />
    </span>
  );
}
