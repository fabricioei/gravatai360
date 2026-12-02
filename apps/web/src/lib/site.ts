import {
  Building2,
  ChartNoAxesCombined,
  Gavel,
  Home,
  Landmark,
  Lightbulb,
  MapPin,
  MessagesSquare,
  Receipt,
  ShoppingCart,
  User,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export const SITE = {
  name: "Gravataí360",
  slogan: "Sua cidade. Seu dinheiro. Sua voz.",
  concept: "A cidadania não termina nas eleições.",
  description:
    "Plataforma independente e apartidária para acompanhar a gestão pública de Gravataí/RS, entender as decisões e participar.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  municipalitySlug: "gravatai",
} as const;

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const MAIN_NAV: NavItem[] = [
  { href: "/", label: "Início", icon: Home },
  { href: "/politica", label: "Política", icon: Landmark },
  { href: "/impostos", label: "Impostos", icon: Receipt },
  { href: "/transparencia", label: "Transparência", icon: Wallet },
  { href: "/participacao", label: "Participação", icon: MessagesSquare },
  { href: "/meu-bairro", label: "Meu bairro", icon: MapPin },
  { href: "/indicadores", label: "Indicadores", icon: ChartNoAxesCombined },
];

/** Menu inferior no celular (5 itens, conforme especificação). */
export const MOBILE_NAV: NavItem[] = [
  { href: "/", label: "Início", icon: Home },
  { href: "/transparencia", label: "Dados", icon: ChartNoAxesCombined },
  { href: "/participacao", label: "Participar", icon: MessagesSquare },
  { href: "/meu-bairro", label: "Cidade", icon: MapPin },
  { href: "/perfil", label: "Perfil", icon: User },
];

export const SHORTCUTS: (NavItem & { description: string })[] = [
  {
    href: "/prefeito",
    label: "Prefeito",
    icon: Building2,
    description: "Mandato, compromissos e decisões",
  },
  {
    href: "/vereadores",
    label: "Vereadores",
    icon: Users,
    description: "Perfis, projetos e votos",
  },
  {
    href: "/impostos",
    label: "Impostos",
    icon: Receipt,
    description: "IPTU, ISS e mudanças tributárias",
  },
  {
    href: "/projetos-de-lei",
    label: "Projetos de lei",
    icon: Gavel,
    description: "Tramitação e explicações simples",
  },
  {
    href: "/licitacoes",
    label: "Licitações",
    icon: ShoppingCart,
    description: "Editais, contratos e fornecedores",
  },
  {
    href: "/transparencia/despesas",
    label: "Gastos públicos",
    icon: Wallet,
    description: "Empenhado, liquidado e pago",
  },
  {
    href: "/meu-bairro",
    label: "Meu bairro",
    icon: MapPin,
    description: "Obras, serviços e demandas",
  },
  {
    href: "/ideias/nova",
    label: "Minha ideia",
    icon: Lightbulb,
    description: "Proponha melhorias para a cidade",
  },
];

export const SEARCH_SUGGESTIONS = [
  "Quanto a Prefeitura arrecadou?",
  "Quanto custa manter a Câmara?",
  "Como meu vereador votou?",
  "Quanto vou pagar de IPTU?",
  "Quais obras estão acontecendo no meu bairro?",
];

export const FOOTER_LINKS: { href: string; label: string }[] = [
  { href: "/sobre", label: "Sobre" },
  { href: "/metodologia", label: "Metodologia" },
  { href: "/fontes", label: "Fontes de dados" },
  { href: "/status", label: "Status das integrações" },
  { href: "/correcoes", label: "Solicitar correção" },
  { href: "/privacidade", label: "Privacidade" },
  { href: "/termos", label: "Termos de uso" },
];

/** Indicadores financeiros da página inicial. Valores vêm exclusivamente da tabela `indicators`. */
export const HOME_INDICATORS: { key: string; label: string }[] = [
  { key: "revenue.forecast", label: "Receita prevista" },
  { key: "revenue.collected", label: "Receita arrecadada" },
  { key: "expense.committed", label: "Despesas empenhadas" },
  { key: "expense.liquidated", label: "Despesas liquidadas" },
  { key: "expense.paid", label: "Despesas pagas" },
  { key: "debt.consolidated", label: "Dívida municipal" },
  { key: "tax.iptu.collected", label: "Arrecadação de IPTU" },
  { key: "tax.iss.collected", label: "Arrecadação de ISS" },
  { key: "investment.paid", label: "Investimentos públicos" },
];
