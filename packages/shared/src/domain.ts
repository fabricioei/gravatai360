/** Enumerações de domínio compartilhadas (rótulos em pt-BR). Espelham os enums do Prisma. */

export const EDITORIAL_STATUS = {
  IMPORTED: "Importado",
  VALIDATING: "Em validação",
  VALIDATED: "Validado",
  AWAITING_REVIEW: "Aguardando revisão humana",
  PUBLISHED: "Publicado",
  CORRECTED: "Corrigido",
  ARCHIVED: "Arquivado",
} as const;
export type EditorialStatus = keyof typeof EDITORIAL_STATUS;

export const COMMITMENT_STATUS = {
  ANNOUNCED: "Anunciado",
  PLANNING: "Em planejamento",
  CONTRACTED: "Contratado",
  IN_PROGRESS: "Em execução",
  COMPLETED: "Concluído",
  SUSPENDED: "Suspenso",
  CANCELLED: "Cancelado",
  INSUFFICIENT_INFO: "Sem informação suficiente",
} as const;
export type CommitmentStatus = keyof typeof COMMITMENT_STATUS;

export const VOTE_CHOICE = {
  YES: "Favorável",
  NO: "Contrário",
  ABSTENTION: "Abstenção",
  ABSENT: "Ausente",
  IMPEDED: "Impedido",
  UNAVAILABLE: "Informação indisponível",
} as const;
export type VoteChoice = keyof typeof VOTE_CHOICE;

export const QUESTION_STATUS = {
  CREATED: "Questionamento criado",
  MODERATION: "Em validação e moderação",
  FORWARDING_AUTHORIZED: "Encaminhamento autorizado",
  DELIVERED: "Entrega registrada",
  AWAITING_RESPONSE: "Aguardando resposta",
  ANSWERED: "Resposta recebida",
  PUBLISHED: "Publicação autorizada",
  FOLLOW_UP: "Em acompanhamento",
  REJECTED: "Não aprovado na moderação",
} as const;
export type QuestionStatus = keyof typeof QUESTION_STATUS;

export const IDEA_STATUS = {
  DISCUSSION: "Em discussão",
  COLLECTING_SUPPORT: "Recebendo apoios",
  UNDER_REVIEW: "Em análise",
  FORWARDED: "Encaminhada",
  ANSWERED: "Respondida",
  CONVERTED: "Convertida em proposta formal",
  ARCHIVED: "Arquivada",
} as const;
export type IdeaStatus = keyof typeof IDEA_STATUS;

export const CONSULTATION_OPTION = {
  FAVOR: "Sou a favor",
  AGAINST: "Sou contra",
  FAVOR_WITH_CHANGES: "Sou a favor com alterações",
  NEED_INFO: "Ainda preciso de informações",
} as const;
export type ConsultationOption = keyof typeof CONSULTATION_OPTION;

export const REPORT_CATEGORY = {
  POTHOLE: "Buraco",
  LIGHTING: "Falta de iluminação",
  FLOODING: "Alagamento",
  WASTE: "Descarte irregular de lixo",
  SIGNAGE: "Problema de sinalização",
  ACCESSIBILITY: "Problema de acessibilidade",
  OTHER: "Outra necessidade urbana",
} as const;
export type ReportCategory = keyof typeof REPORT_CATEGORY;

export const INTEGRATION_HEALTH = {
  HEALTHY: "Operando",
  DEGRADED: "Instável",
  FAILING: "Com falhas",
  PAUSED: "Pausada",
  NOT_CONFIGURED: "Não configurada",
  MANUAL_ONLY: "Somente importação manual",
} as const;
export type IntegrationHealth = keyof typeof INTEGRATION_HEALTH;
