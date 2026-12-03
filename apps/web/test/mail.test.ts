import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { emailVerificationRequired, mailMode, resetPasswordMail } = await import("../src/lib/mail");

describe("e-mail transacional", () => {
  it("escolhe o modo pela configuração", () => {
    expect(mailMode({ SMTP_HOST: "smtp.x", NODE_ENV: "production" })).toBe("smtp");
    expect(mailMode({ MAIL_OUTBOX_DIR: "/tmp/x", NODE_ENV: "production" })).toBe("arquivo");
    expect(mailMode({ NODE_ENV: "development" })).toBe("log");
    expect(mailMode({ NODE_ENV: "production" })).toBe("desligado");
  });

  it("confirmação de e-mail só é exigida com SMTP real", () => {
    expect(emailVerificationRequired({ SMTP_HOST: "smtp.x" })).toBe(true);
    expect(emailVerificationRequired({ SMTP_HOST: "smtp.x", EMAIL_VERIFICATION: "off" })).toBe(
      false,
    );
    expect(emailVerificationRequired({ MAIL_OUTBOX_DIR: "/tmp/x" })).toBe(false);
    expect(emailVerificationRequired({ NODE_ENV: "production" })).toBe(false);
  });

  it("e-mail de troca de senha traz o link e o prazo", () => {
    const m = resetPasswordMail("a@b.c", "https://gravatai360.com.br/api/auth/reset-password/abc");
    expect(m.text).toContain("https://gravatai360.com.br/api/auth/reset-password/abc");
    expect(m.text).toContain("1 hora");
    expect(m.text).toContain("Ninguém do Gravataí360 pede sua senha");
  });
});
