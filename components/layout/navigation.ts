import {
  IconCalendario,
  IconCartoes,
  IconDashboard,
  IconDespesas,
  IconDividas,
  IconFinanciamentos,
  IconImportacao,
  IconInteligencia,
  IconMetas,
  IconPossoGastar,
  IconReceitas,
  IconRelatorios,
  IconSimulador,
  IconWhatsapp,
} from "@/components/ui/icons";

export type NavItem = {
  label: string;
  href: string;
  icon: typeof IconDashboard;
  disponivel: boolean;
};

export const NAV_ITEMS: NavItem[] = [
  { label: "Início", href: "/dashboard", icon: IconDashboard, disponivel: true },
  { label: "Organização financeira", href: "/organizacao-financeira", icon: IconMetas, disponivel: true },
  { label: "Receitas", href: "/receitas", icon: IconReceitas, disponivel: true },
  { label: "Despesas", href: "/despesas", icon: IconDespesas, disponivel: true },
  { label: "Despesas fixas", href: "/despesas-fixas", icon: IconDespesas, disponivel: true },
  { label: "Calendário de vencimentos", href: "/calendario", icon: IconCalendario, disponivel: true },
  { label: "Cartões", href: "/cartoes", icon: IconCartoes, disponivel: true },
  { label: "Dívidas", href: "/dividas", icon: IconDividas, disponivel: true },
  { label: "Simulador de quitação", href: "/simulador", icon: IconSimulador, disponivel: true },
  { label: "Posso gastar?", href: "/posso-gastar", icon: IconPossoGastar, disponivel: true },
  { label: "Financiamentos", href: "/financiamentos", icon: IconFinanciamentos, disponivel: true },
  { label: "Metas", href: "/metas", icon: IconMetas, disponivel: true },
  { label: "Relatórios", href: "/relatorios", icon: IconRelatorios, disponivel: true },
  { label: "Inteligência", href: "/inteligencia", icon: IconInteligencia, disponivel: true },
  { label: "Importação", href: "/importacao", icon: IconImportacao, disponivel: true },
  { label: "WhatsApp", href: "/whatsapp", icon: IconWhatsapp, disponivel: true },
];

export const NAV_GROUPS = [
  { label: "Dia a dia", paths: ["/dashboard", "/calendario", "/receitas", "/despesas", "/despesas-fixas", "/cartoes"] },
  { label: "Planejamento", paths: ["/organizacao-financeira", "/metas", "/dividas", "/simulador", "/posso-gastar", "/financiamentos"] },
  { label: "Análises e ferramentas", paths: ["/relatorios", "/inteligencia", "/importacao", "/whatsapp"] },
];
