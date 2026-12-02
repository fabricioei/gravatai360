import { Badge, type BadgeProps } from "@g360/ui";
import { INTEGRATION_HEALTH, type IntegrationHealth } from "@g360/shared";

const TONE: Record<IntegrationHealth, BadgeProps["tone"]> = {
  HEALTHY: "success",
  DEGRADED: "warning",
  FAILING: "danger",
  PAUSED: "neutral",
  NOT_CONFIGURED: "neutral",
  MANUAL_ONLY: "info",
};

export function SourceHealthBadge({ health }: { health: IntegrationHealth }) {
  return <Badge tone={TONE[health]}>{INTEGRATION_HEALTH[health]}</Badge>;
}
