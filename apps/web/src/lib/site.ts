import {
  Building2,
  Home,
  LayoutGrid,
  Landmark,
  Lightbulb,
  MapPin,
  MessagesSquare,
  Receipt,
  ShoppingCart,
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

/**
 * Menu principal: poucas portas, com palavras do dia a dia. O resto fica no mapa completo
 * (`/menu`), que também abre pelo botão "Menu" do celular.
 */
export const MAIN_NAV: NavItem[] = [
  { href: "/", label: "Início", icon: Home },
  { href: "/politica", label: "Quem governa", icon: Landmark },
  { href: "/transparencia", label: "Dinheiro público", icon: Wallet },
  { href: "/impostos", label: "Impostos", icon: Receipt },
  { href: "/meu-bairro", label: "Meu bairro", icon: MapPin },
  { href: "/participacao", label: "Participe", icon: MessagesSquare },
];

/** Menu inferior no celular: 5 alvos grandes; "Menu" leva ao mapa completo. */
export const MOBILE_NAV: NavItem[] = [
  { href: "/", label: "Início", icon: Home },
  { href: "/transparencia", label: "Dinheiro", icon: Wallet },
  { href: "/participacao", label: "Opinar", icon: MessagesSquare },
  { href: "/meu-bairro", label: "Bairro", icon: MapPin },
  { href: "/menu", label: "Menu", icon: LayoutGrid },
];

export const SHORTCUTS: (NavItem & { description: string })[] = [
  {
    href: "/participacao",
    label: "Dar minha opinião",
    icon: MessagesSquare,
    description: "Diga o que você acha da cidade, em poucas linhas",
  },
  {
    href: "/transparencia/despesas",
    label: "Onde o dinheiro é gasto",
    icon: Wallet,
    description: "Quanto a Prefeitura já gastou e com o quê",
  },
  {
    href: "/vereadores",
    label: "Vereadores",
    icon: Users,
    description: "Quem são, o que propõem e como votam",
  },
  {
    href: "/prefeito",
    label: "Prefeito",
    icon: Building2,
    description: "Mandato, promessas e decisões",
  },
  {
    href: "/licitacoes",
    label: "Compras da Prefeitura",
    icon: ShoppingCart,
    description: "O que é comprado, de quem e por quanto",
  },
  {
    href: "/impostos",
    label: "Meus impostos",
    icon: Receipt,
    description: "IPTU e ISS explicados, com simulador",
  },
  {
    href: "/meu-bairro",
    label: "Problema no bairro",
    icon: MapPin,
    description: "Buraco, luz apagada, lixo: avise e acompanhe",
  },
  {
    href: "/ideias/nova",
    label: "Tenho uma ideia",
    icon: Lightbulb,
    description: "Proponha uma melhoria e junte apoios",
  },
];

export interface SiteMapGroup {
  title: string;
  description: string;
  links: { href: string; label: string; text: string }[];
}

/** Mapa completo do portal, agrupado por pergunta do cidadão. Usado em `/menu`. */
export const SITE_MAP: SiteMapGroup[] = [
  {
    title: "Participe",
    description: "Sua voz no portal",
    links: [
      { href: "/participacao", label: "O que você acha", text: "Mural de opiniões por tema" },
      { href: "/ideias", label: "Ideias para Gravataí", text: "Propostas e apoios" },
      { href: "/minha-voz", label: "Pergunte a um político", text: "Vereadores e prefeito" },
      { href: "/consultas", label: "Consultas", text: "Opine sobre projetos" },
      { href: "/meu-bairro", label: "Meu bairro", text: "Problemas da rua e do bairro" },
      {
        href: "/resgate-voluntario",
        label: "Gravataí pela Vida",
        text: "Apoie o resgate voluntário",
      },
    ],
  },
  {
    title: "Dinheiro público",
    description: "De onde vem e para onde vai",
    links: [
      { href: "/transparencia/receitas", label: "Quanto entrou", text: "Receitas da Prefeitura" },
      { href: "/transparencia/despesas", label: "Quanto foi gasto", text: "Despesas por área" },
      { href: "/licitacoes", label: "Compras", text: "Licitações e preços" },
      { href: "/contratos", label: "Contratos", text: "Quem a Prefeitura contratou" },
      { href: "/transparencia/dividas", label: "Dívidas", text: "Quanto a cidade deve" },
      { href: "/folha", label: "Folha de pagamento", text: "Do prefeito ao professor" },
      { href: "/transparencia/servidores", label: "Servidores", text: "Gasto com pessoal" },
      { href: "/obras", label: "Obras", text: "O que está sendo construído" },
    ],
  },
  {
    title: "Quem governa",
    description: "Prefeitura e Câmara",
    links: [
      { href: "/prefeito", label: "Prefeito", text: "Mandato e decisões" },
      { href: "/vereadores", label: "Vereadores", text: "Perfis e votos" },
      { href: "/projetos-de-lei", label: "Projetos de lei", text: "O que está em discussão" },
      { href: "/legislacao", label: "Leis e decretos", text: "O que já vale" },
    ],
  },
  {
    title: "Impostos",
    description: "O que sai do seu bolso",
    links: [
      { href: "/impostos/iptu", label: "IPTU", text: "Imposto da casa ou terreno" },
      {
        href: "/impostos/iptu/o-que-muda",
        label: "IPTU 2027",
        text: "O que muda com a nova planta",
      },
      {
        href: "/impostos/iptu/planta",
        label: "Planta de valores",
        text: "Preço do m² na sua rua",
      },
      { href: "/impostos/iss", label: "ISS", text: "Imposto sobre serviços" },
      { href: "/impostos/itbi", label: "ITBI", text: "Imposto na compra de imóvel" },
      { href: "/impostos/simulador", label: "Simulador", text: "Faça a conta" },
    ],
  },
  {
    title: "Comparar e entender",
    description: "Números da cidade",
    links: [
      { href: "/indicadores", label: "Indicadores", text: "A cidade em números" },
      { href: "/comparar-cidades", label: "Comparar cidades", text: "Gravataí e vizinhas" },
      { href: "/noticias", label: "Atualizações", text: "O que mudou por último" },
      { href: "/ia", label: "Pergunte ao Gravi", text: "Assistente com fontes oficiais" },
    ],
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
