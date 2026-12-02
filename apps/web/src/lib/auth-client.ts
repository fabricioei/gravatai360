"use client";
import { createAuthClient } from "better-auth/react";
import { twoFactorClient } from "better-auth/client/plugins";

// O redirecionamento para /entrar/verificacao é feito pelo formulário de login (SignInForm).
export const authClient = createAuthClient({ plugins: [twoFactorClient()] });
