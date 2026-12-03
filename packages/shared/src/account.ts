/** Nome mostrado no lugar do autor quando a conta foi excluída (contribuições públicas ficam anônimas). */
export const DELETED_USER_NAME = "Conta excluída";

/** E-mail que substitui o original na exclusão: domínio reservado (.invalid), nunca entrega nada. */
export function deletedUserEmail(userId: string) {
  return `excluida-${userId}@conta-excluida.invalid`;
}

/** Palavra que a pessoa digita para confirmar a exclusão da conta. */
export const DELETE_ACCOUNT_CONFIRMATION = "EXCLUIR";

/** Prazos de guarda aplicados pelo agente de infraestrutura (dias). Publicados em /privacidade. */
export const RETENTION_DAYS = {
  /** Perguntas ao Gravi. */
  aiQueries: 90,
  /** Registros de segurança (tentativas de login, acessos negados), com IP só em hash. */
  securityEvents: 180,
  /** Avisos do site já lidos. */
  readNotifications: 180,
  /** Sessões e códigos de verificação: apagados assim que vencem. */
  expiredSessions: 0,
} as const;
