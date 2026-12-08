// Permissões: cada papel tem um padrão, e quem gerencia acessos pode ajustar tela por tela e ação
// por ação para cada usuário (Configurações › Usuários › Permissões). Administrador vê e faz tudo.
import type { PAPEIS, Usuario } from "@/types/domain";

type Papel = keyof typeof PAPEIS;
export type Acao =
  | "financeiro.ver" | "financeiro.registrar" | "relatorios.exportar" | "documentos.gerar"
  | "propostas.aprovar" | "registros.excluir" | "acessos.gerenciar";

export const ACOES: Record<Acao, string> = {
  "financeiro.registrar": "Registrar recebimentos, pagamentos e contas",
  "financeiro.ver": "Ver valores do financeiro",
  "propostas.aprovar": "Aprovar preço de propostas",
  "registros.excluir": "Excluir lançamentos (vendas, clientes, contas…)",
  "relatorios.exportar": "Imprimir e exportar relatórios",
  "documentos.gerar": "Gerar documentos (recibos, ordens, propostas)",
  "acessos.gerenciar": "Gerenciar usuários e permissões",
};

const REGRAS: Record<Acao, Papel[]> = {
  "financeiro.ver": ["admin", "gestor"],
  "financeiro.registrar": ["admin", "gestor"],
  "relatorios.exportar": ["admin", "gestor"],
  "documentos.gerar": ["admin", "gestor", "operacional"],
  "propostas.aprovar": ["admin", "gestor"],
  "registros.excluir": ["admin", "gestor"],
  "acessos.gerenciar": ["admin"],
};

/** Telas do menu que podem ser liberadas ou bloqueadas por usuário. */
export const TELAS: { href: string; label: string; grupo: string }[] = [
  { href: "/dashboard", label: "Visão Geral", grupo: "Principal" },
  { href: "/gestao", label: "Painel do Gestor", grupo: "Principal" },
  { href: "/agenda", label: "Agenda", grupo: "Principal" },
  { href: "/vendas", label: "Vendas", grupo: "Comercial" },
  { href: "/clientes", label: "Clientes", grupo: "Comercial" },
  { href: "/propostas", label: "Propostas", grupo: "Comercial" },
  { href: "/vendedores", label: "Vendedores", grupo: "Comercial" },
  { href: "/catalogo", label: "Catálogo", grupo: "Comercial" },
  { href: "/empreitadas", label: "Empreitadas e Serviços", grupo: "Operações" },
  { href: "/estoque", label: "Estoque", grupo: "Operações" },
  { href: "/tarefas", label: "Tarefas", grupo: "Operações" },
  { href: "/marketing/calendario", label: "Calendário Editorial", grupo: "Marketing" },
  { href: "/marketing/conteudos", label: "Conteúdos", grupo: "Marketing" },
  { href: "/fornecedores", label: "Fornecedores", grupo: "Gestão" },
  { href: "/financeiro", label: "Financeiro", grupo: "Gestão" },
  { href: "/relatorios", label: "Relatórios", grupo: "Gestão" },
  { href: "/documentos", label: "Documentos", grupo: "Gestão" },
];

type Quem = Pick<Usuario, "papel" | "permissoes"> | Papel | undefined | null;
const papelDe = (u: Quem) => (typeof u === "string" ? u : u?.papel);

export const acoesPadrao = (papel: Papel): Acao[] => (Object.keys(REGRAS) as Acao[]).filter((a) => REGRAS[a].includes(papel));
export const telasPadrao = (papel: Papel): string[] =>
  TELAS.map((t) => t.href).filter((h) => !["operacional", "leitura"].includes(papel) || !["/financeiro", "/gestao", "/vendedores", "/fornecedores"].includes(h));

export function pode(u: Quem, acao: Acao): boolean {
  const papel = papelDe(u);
  if (!papel) return false;
  if (papel === "admin") return true;
  const proprias = typeof u === "object" ? u?.permissoes?.acoes : undefined;
  return proprias ? proprias.includes(acao) : REGRAS[acao].includes(papel);
}

/** A pessoa pode abrir esta rota? Rotas fora da lista (configurações, proposta impressa…) seguem liberadas. */
export function podeVer(u: Quem, caminho: string): boolean {
  const papel = papelDe(u);
  if (!papel) return false;
  if (papel === "admin") return true;
  const tela = TELAS.find((t) => caminho === t.href || caminho.startsWith(`${t.href}/`));
  if (!tela) return true;
  const proprias = typeof u === "object" ? u?.permissoes?.telas : undefined;
  return (proprias ?? telasPadrao(papel)).includes(tela.href);
}
