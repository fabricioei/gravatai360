import { z } from "zod";

/** Validações server-side reutilizáveis. Nunca confie apenas na validação do navegador. */

export const displayNameSchema = z
  .string()
  .trim()
  .min(2, "Informe ao menos 2 caracteres.")
  .max(60, "Use no máximo 60 caracteres.")
  .regex(/^[\p{L}\p{N} .'-]+$/u, "Use apenas letras, números, espaços e . ' -");

export const emailSchema = z.email("Informe um e-mail válido.").max(254);

export const passwordSchema = z
  .string()
  .min(10, "A senha precisa ter ao menos 10 caracteres.")
  .max(128, "A senha pode ter no máximo 128 caracteres.");

export const signUpSchema = z.object({
  name: displayNameSchema,
  email: emailSchema,
  password: passwordSchema,
  acceptTerms: z.literal(true, { error: "É preciso aceitar os termos de uso." }),
});

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Informe a senha.").max(128),
});

export const searchQuerySchema = z.object({
  q: z.string().trim().min(2).max(200),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(20),
});

export const feedFilterSchema = z.object({
  type: z
    .enum([
      "LAW",
      "BILL",
      "VOTE",
      "PROCUREMENT",
      "PUBLIC_WORK",
      "TAX_CHANGE",
      "RESPONSE",
      "CONSULTATION",
    ])
    .optional(),
  topic: z.string().max(40).optional(),
  neighborhood: z.string().max(80).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});
export type FeedFilter = z.infer<typeof feedFilterSchema>;
