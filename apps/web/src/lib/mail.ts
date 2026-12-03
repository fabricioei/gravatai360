import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer, { type Transporter } from "nodemailer";

/**
 * E-mail transacional (confirmação de cadastro, troca de senha).
 * - smtp: SMTP_HOST configurado (produção).
 * - arquivo: MAIL_OUTBOX_DIR (testes automáticos; cada e-mail vira um .json na pasta).
 * - log: desenvolvimento sem SMTP (o link aparece no terminal).
 * - desligado: produção sem SMTP. Recuperar senha e confirmar e-mail ficam indisponíveis.
 */
export type MailMode = "smtp" | "arquivo" | "log" | "desligado";

export function mailMode(env: Record<string, string | undefined> = process.env): MailMode {
  if (env.SMTP_HOST?.trim()) return "smtp";
  if (env.MAIL_OUTBOX_DIR?.trim()) return "arquivo";
  if (env.NODE_ENV !== "production") return "log";
  return "desligado";
}

export const mailEnabled = () => mailMode() !== "desligado";

/** Confirmação de e-mail obrigatória só com SMTP real; EMAIL_VERIFICATION=off desliga de propósito. */
export function emailVerificationRequired(env: Record<string, string | undefined> = process.env) {
  return mailMode(env) === "smtp" && env.EMAIL_VERIFICATION !== "off";
}

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

let transporter: Transporter | null = null;
function smtp() {
  const port = Number(process.env.SMTP_PORT ?? 587);
  transporter ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: port !== 465 && port !== 25,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
      : undefined,
  });
  return transporter;
}

export async function sendMail(mail: Mail) {
  // Contas excluídas usam um endereço .invalid: nunca há para onde mandar.
  if (mail.to.endsWith(".invalid") && mailMode() === "smtp") return;
  const mode = mailMode();
  if (mode === "smtp") {
    await smtp().sendMail({
      from: process.env.SMTP_FROM || "Gravataí360 <nao-responda@gravatai360.com.br>",
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
    });
  } else if (mode === "arquivo") {
    const dir = path.resolve(process.env.MAIL_OUTBOX_DIR!);
    await mkdir(dir, { recursive: true });
    const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`;
    await writeFile(path.join(dir, name), JSON.stringify(mail));
  } else if (mode === "log") {
    console.warn(`[e-mail para ${mail.to}] ${mail.subject}\n${mail.text}`);
  }
}

const SIGNATURE =
  "\n\n—\nGravataí360 · plataforma independente de transparência de Gravataí/RS.\n" +
  "Se você não pediu isto, ignore esta mensagem. Ninguém do Gravataí360 pede sua senha.";

export function resetPasswordMail(to: string, url: string): Mail {
  return {
    to,
    subject: "Troque sua senha do Gravataí360",
    text:
      `Recebemos um pedido para trocar a senha da sua conta.\n\n` +
      `Para criar uma nova senha, abra o link abaixo. Ele vale por 1 hora e só pode ser usado uma vez:\n\n${url}` +
      SIGNATURE,
  };
}

export function verifyEmailMail(to: string, url: string): Mail {
  return {
    to,
    subject: "Confirme seu e-mail no Gravataí360",
    text:
      `Falta só confirmar que este e-mail é seu.\n\nAbra o link abaixo para ativar sua conta:\n\n${url}` +
      SIGNATURE,
  };
}
