import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins";
import { prisma } from "@g360/database";
import { hashIp, recordSecurityEvent } from "./audit";
import {
  emailVerificationRequired,
  mailEnabled,
  resetPasswordMail,
  sendMail,
  verifyEmailMail,
} from "./mail";
import { authRateLimitStore } from "./rate-limit-store";

const google =
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        },
      }
    : {};
const apple =
  process.env.APPLE_CLIENT_ID && process.env.APPLE_CLIENT_SECRET
    ? {
        apple: {
          clientId: process.env.APPLE_CLIENT_ID,
          clientSecret: process.env.APPLE_CLIENT_SECRET,
        },
      }
    : {};

export const enabledSocialProviders = Object.keys({ ...google, ...apple }) as (
  | "google"
  | "apple"
)[];

function createAuth() {
  return betterAuth({
    appName: "Gravataí360",
    baseURL: process.env.BETTER_AUTH_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    database: prismaAdapter(prisma, { provider: "postgresql" }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      // Confirmação de e-mail obrigatória quando há SMTP (lib/mail.ts).
      requireEmailVerification: emailVerificationRequired(),
      // "Esqueci minha senha": link de uso único, vale 1 hora; ao trocar, todas as sessões caem.
      sendResetPassword: mailEnabled()
        ? async ({ user, url }) => {
            await sendMail(resetPasswordMail(user.email, url));
            await recordSecurityEvent("password_reset_requested", user.id);
          }
        : undefined,
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      onPasswordReset: async ({ user }) => {
        await recordSecurityEvent("password_reset_done", user.id);
      },
    },
    emailVerification: {
      sendVerificationEmail: async ({ user, url }) => {
        await sendMail(verifyEmailMail(user.email, url));
      },
      sendOnSignUp: emailVerificationRequired(),
      sendOnSignIn: emailVerificationRequired(),
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60 * 24,
    },
    socialProviders: { ...google, ...apple },
    session: {
      expiresIn: 60 * 60 * 24 * 14,
      updateAge: 60 * 60 * 24,
      cookieCache: { enabled: true, maxAge: 60 * 5 },
    },
    advanced: {
      useSecureCookies: process.env.NODE_ENV === "production",
      database: { generateId: () => crypto.randomUUID() },
      ipAddress: { ipAddressHeaders: ["x-forwarded-for", "x-real-ip"] },
    },
    rateLimit: {
      enabled: process.env.NODE_ENV !== "test",
      window: 60,
      max: Number(process.env.AUTH_RATE_MAX_PER_MIN ?? 60),
      // Redis quando houver REDIS_URL (vale entre reinícios e instâncias); senão, memória.
      customStorage: authRateLimitStore(),
      customRules: {
        "/sign-in/email": { window: 60, max: Number(process.env.AUTH_SIGNIN_MAX_PER_MIN ?? 5) },
        "/sign-up/email": { window: 300, max: Number(process.env.AUTH_SIGNUP_MAX_PER_5MIN ?? 5) },
        "/request-password-reset": {
          window: 300,
          max: Number(process.env.AUTH_RESET_MAX_PER_5MIN ?? 3),
        },
        "/send-verification-email": { window: 300, max: 3 },
        "/two-factor/enable": {
          window: 60,
          max: Number(process.env.AUTH_TOTP_MAX_PER_MIN ?? 5),
        },
        "/two-factor/verify-totp": {
          window: 60,
          max: Number(process.env.AUTH_TOTP_MAX_PER_MIN ?? 5),
        },
      },
    },
    databaseHooks: {
      // IP da sessão só em hash, como no resto do sistema (minimização LGPD).
      session: {
        create: {
          before: async (session) => ({
            data: { ...session, ipAddress: hashIp(session.ipAddress) },
          }),
        },
      },
      user: {
        create: {
          // Todo novo cadastro recebe somente o papel CITIZEN. Papéis elevados só via painel (auditado).
          after: async (user) => {
            await prisma.userRole.upsert({
              where: { userId_roleKey: { userId: user.id, roleKey: "CITIZEN" } },
              update: {},
              create: { userId: user.id, roleKey: "CITIZEN" },
            });
            await prisma.userPreference.upsert({
              where: { userId: user.id },
              update: {},
              create: { userId: user.id },
            });
          },
        },
      },
    },
    hooks: {},
    plugins: [twoFactor({ issuer: "Gravataí360" }), nextCookies()],
    onAPIError: {
      onError: async (error) => {
        await recordSecurityEvent("auth_api_error", null, {
          message: String((error as Error)?.message ?? error),
        });
      },
    },
  });
}

type Auth = ReturnType<typeof createAuth>;
const globalForAuth = globalThis as unknown as { __g360Auth?: Auth };

/** Instância criada sob demanda (o build do Next não precisa de banco). */
export function getAuth(): Auth {
  globalForAuth.__g360Auth ??= createAuth();
  return globalForAuth.__g360Auth;
}

export type AuthSession = Auth["$Infer"]["Session"];
