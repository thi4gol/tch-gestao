"use client";
// Camada de dados com a mesma interface nos dois modos:
// - nuvem (Supabase configurado): login obrigatório, cada coleção é uma tabela, regras de acesso no banco e tempo real;
// - demonstração (sem Supabase): tudo local ao navegador.
// As telas leem um instantâneo em memória; gravações atualizam a tela na hora e desfazem se o banco recusar.
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { codigoRepetido, gravarComCodigo, proximoCodigo } from "@/lib/codigos";
import { agora } from "@/lib/format";
import { TABELAS_EVENTO, type TipoEvento } from "@/lib/eventos";
import type {
  Anexo, Atividade, Cliente, Compromisso, Config, Demanda, Despesa, DocumentoGerado, Empreitada, Entidade, ID, Pagamento, ProdutoServico, Proposta, Publicacao, Tarefa, Usuario, Venda, Vendedor, Fornecedor, MovimentoEstoque,
} from "@/types/domain";
import { criarDemonstracao, configPadrao } from "./seed";
import { modoNuvem, supabase } from "./supabase";

export { modoNuvem, proximoCodigo };

export type NovoRegistro<T extends Entidade> = Omit<T, keyof Entidade>;

export interface Repository<T extends Entidade> {
  list(): Promise<T[]>;
  get(id: ID): Promise<T | undefined>;
  create(dados: NovoRegistro<T>): Promise<T>;
  update(id: ID, alteracoes: Partial<T>): Promise<T>;
  remove(id: ID): Promise<void>;
}

export interface Dados {
  clientes: Cliente[];
  vendas: Venda[];
  pagamentos: Pagamento[];
  despesas: Despesa[];
  documentos: DocumentoGerado[];
  anexos: Anexo[];
  empreitadas: Empreitada[];
  compromissos: Compromisso[];
  publicacoes: Publicacao[];
  tarefas: Tarefa[];
  demandas: Demanda[];
  propostas: Proposta[];
  atividades: Atividade[];
  usuarios: Usuario[];
  produtos: ProdutoServico[];
  config: Config[];
  vendedores: Vendedor[];
  fornecedores: Fornecedor[];
  estoque: MovimentoEstoque[];
}

const CHAVE = "tch-gestao-demonstracao-v1";
const VAZIO: Dados = {
  clientes: [], vendas: [], pagamentos: [], despesas: [], documentos: [], anexos: [], empreitadas: [], compromissos: [], publicacoes: [],
  tarefas: [], demandas: [], propostas: [], atividades: [], usuarios: [], produtos: [], config: [], vendedores: [], fornecedores: [], estoque: [],
};
const TABELAS = Object.keys(VAZIO) as (keyof Dados)[];

/** Sessão no modo nuvem: e-mail de quem entrou e se os dados já chegaram. */
export interface Acesso { nuvem: boolean; email: string | null; carregado: boolean; erro?: string }

let estado: Dados = VAZIO;
let pronto = false;
let demonstracao = !modoNuvem;
let acesso: Acesso = { nuvem: modoNuvem, email: null, carregado: !modoNuvem };
const ouvintes = new Set<() => void>();

function persistir() {
  if (modoNuvem) return;
  try {
    // Documentos e comprovantes nunca vão para o localStorage.
    const { anexos: _anexos, ...resto } = estado;
    const seguro = { ...resto, clientes: estado.clientes.map(({ documento: _documento, ...c }) => c) };
    localStorage.setItem(CHAVE, JSON.stringify({ demonstracao, dados: seguro }));
  } catch {
    // Navegação privada ou cota cheia: segue só em memória.
  }
}

function avisar() {
  ouvintes.forEach((o) => o());
}

function emitir() {
  persistir();
  avisar();
}

/** Dados salvos por versões anteriores: completa campos novos sem perder nada do que existia. */
function normalizar(d: Dados): Dados {
  return {
    ...d,
    pagamentos: d.pagamentos.map((p) => {
      if (Array.isArray(p.recebimentos)) return p;
      // Antes só havia o total recebido e a data do último recebimento: vira um recebimento único.
      const em = p.recebidoEm ?? p.vencimento;
      return {
        ...p, recebimentos: p.valorRecebido > 0 ? [{ id: `${p.id}-r1`, valor: p.valorRecebido, em, taxa: 0 }] : [],
        estornadoEm: p.estornado ? (p.estornadoEm ?? em) : p.estornadoEm,
      };
    }),
    config: d.config.map((c) => ({ ...configPadrao(), ...c })),
  };
}

// ---------- Nuvem ----------

async function lerTabela(t: keyof Dados) {
  const linhas: unknown[] = [];
  // O Supabase entrega até 1000 linhas por vez.
  for (let de = 0; ; de += 1000) {
    const { data, error } = await supabase!.from(t).select("dados").order("criado_em", { ascending: false }).range(de, de + 999);
    // Tabela nova ainda não criada no banco (ex.: demandas antes da migração): segue vazia sem derrubar o resto.
    if (error && (error.code === "42P01" || error.code === "PGRST205")) return [];
    if (error) throw error;
    linhas.push(...data.map((r) => r.dados));
    if (data.length < 1000) return linhas;
  }
}

let canal: ReturnType<NonNullable<typeof supabase>["channel"]> | null = null;

function aplicarRemoto(t: keyof Dados, evento: string, novo: { dados?: Entidade }, antigo: { id?: ID }) {
  const lista = estado[t] as Entidade[];
  if (evento === "DELETE") {
    if (!antigo.id) return;
    estado = { ...estado, [t]: lista.filter((i) => i.id !== antigo.id) };
  } else if (novo.dados) {
    const item = novo.dados;
    estado = { ...estado, [t]: lista.some((i) => i.id === item.id) ? lista.map((i) => (i.id === item.id ? item : i)) : [item, ...lista] };
  }
  avisar();
}

function assinarTempoReal() {
  void canal?.unsubscribe();
  canal = supabase!.channel("tch-gestao");
  for (const t of TABELAS) {
    canal.on("postgres_changes", { event: "*", schema: "public", table: t }, (p) => aplicarRemoto(t, p.eventType, p.new as { dados?: Entidade }, p.old as { id?: ID }));
  }
  canal.subscribe();
}

async function carregarNuvem() {
  const { data } = await supabase!.auth.getSession();
  const email = data.session?.user.email?.toLowerCase() ?? null;
  if (!email) {
    void canal?.unsubscribe();
    estado = VAZIO;
    acesso = { nuvem: true, email: null, carregado: true };
    avisar();
    return;
  }
  acesso = { nuvem: true, email, carregado: false };
  avisar();
  try {
    const partes = await Promise.all(TABELAS.map(async (t) => [t, await lerTabela(t)] as const));
    estado = normalizar({ ...VAZIO, ...Object.fromEntries(partes) } as Dados);
    acesso = { nuvem: true, email, carregado: true };
    assinarTempoReal();
  } catch (e) {
    acesso = { nuvem: true, email, carregado: true, erro: e instanceof Error ? e.message : "Falha ao carregar os dados." };
  }
  avisar();
}

/** Erro do banco em português; recusa por regra de acesso vira aviso de permissão. */
function falha(error: { code?: string; message: string }): Error {
  const texto = error.code === "42501" || /row-level security/i.test(error.message)
    ? "Seu perfil não tem permissão para esta alteração."
    : codigoRepetido(error)
      ? "Este código já está em uso. Atualize a página e salve de novo."
      : `Não foi possível salvar: ${error.message}`;
  toast.error(texto);
  return new Error(texto);
}

// ---------- Início ----------

function iniciar() {
  if (pronto || typeof window === "undefined") return;
  pronto = true;
  if (modoNuvem) {
    void carregarNuvem();
    // Entrar, sair ou trocar de conta recarrega tudo.
    supabase!.auth.onAuthStateChange((evento, sessao) => {
      const email = sessao?.user.email?.toLowerCase() ?? null;
      if ((evento === "SIGNED_IN" || evento === "SIGNED_OUT") && email !== acesso.email) void carregarNuvem();
    });
    return;
  }
  try {
    const salvo = localStorage.getItem(CHAVE);
    if (salvo) {
      const p = JSON.parse(salvo) as { demonstracao: boolean; dados: Partial<Dados> };
      estado = normalizar({ ...VAZIO, ...p.dados });
      demonstracao = p.demonstracao;
      return;
    }
  } catch {
    // Conteúdo ilegível: recomeça da demonstração.
  }
  estado = criarDemonstracao();
  persistir();
}

export const novoId = (): ID => crypto.randomUUID();

const RASTREIO: Partial<Record<keyof Dados, (r: never) => { texto: string; href?: string }>> = {
  clientes: (c: Cliente) => ({ texto: `Cliente ${c.nome}`, href: `/clientes/${c.id}` }),
  vendas: (v: Venda) => ({ texto: `Venda ${v.codigo}`, href: `/vendas/${v.id}` }),
  empreitadas: (e: Empreitada) => ({ texto: `Empreitada ${e.codigo}`, href: `/empreitadas/${e.id}` }),
  compromissos: (c: Compromisso) => ({ texto: `Compromisso ${c.titulo}`, href: "/agenda" }),
  publicacoes: (p: Publicacao) => ({ texto: `Publicação ${p.titulo}`, href: "/marketing/calendario" }),
  propostas: (p: Proposta) => ({ texto: `Proposta ${p.codigo}`, href: "/propostas" }),
  pagamentos: (p: Pagamento) => ({ texto: "Pagamento", href: `/vendas/${p.vendaId}` }),
  despesas: (d: Despesa) => ({ texto: `Conta a pagar ${d.codigo}`, href: "/financeiro?aba=pagar" }),
  demandas: (d: Demanda) => ({ texto: `Demanda "${d.titulo}"`, href: "/gestao?aba=demandas" }),
};

function registrar<K extends keyof Dados>(nome: K, item: Dados[K][number], acao: string) {
  const rastro = RASTREIO[nome];
  if (!rastro) return;
  const { texto, href } = rastro(item as never);
  const m = agora();
  const atividade: Atividade = { id: novoId(), criadoEm: m, atualizadoEm: m, texto: `${texto} ${acao}`, href };
  estado = { ...estado, atividades: [atividade, ...estado.atividades].slice(0, 200) };
  // Histórico é complementar: se o banco recusar, a alteração principal continua valendo.
  if (supabase) void supabase.from("atividades").insert({ id: atividade.id, dados: atividade });
}

/** Pede ao servidor o push do lançamento para o resto da equipe. Falhar aqui não desfaz nada. */
function notificarEquipe(tabela: string, id: ID, evento: TipoEvento) {
  if (!supabase || !(TABELAS_EVENTO as readonly string[]).includes(tabela) || (tabela === "pagamentos" && evento === "criado")) return;
  void supabase.auth.getSession()
    .then(({ data }) => data.session && fetch("/api/notificar", { method: "PUT", headers: { Authorization: `Bearer ${data.session.access_token}`, "Content-Type": "application/json" }, body: JSON.stringify({ tabela, id, evento }) }))
    .catch(() => {});
}

function criarRepo<K extends keyof Dados>(nome: K): Repository<Dados[K][number]> {
  type T = Dados[K][number];
  const lista = () => estado[nome] as T[];
  const definir = (l: T[]) => {
    estado = { ...estado, [nome]: l };
  };
  /** Aplica na tela, grava no banco e desfaz se ele recusar. */
  async function gravar(aplicar: () => void, banco: () => PromiseLike<{ error: { code?: string; message: string } | null }>) {
    const antes = estado;
    aplicar();
    emitir();
    if (!supabase) return;
    const { error } = await banco();
    if (error) {
      estado = antes;
      avisar();
      throw falha(error);
    }
  }
  return {
    async list() {
      iniciar();
      return lista();
    },
    async get(id) {
      iniciar();
      return lista().find((i) => i.id === id);
    },
    async create(dados) {
      iniciar();
      const m = agora();
      let item = { ...dados, id: novoId(), criadoEm: m, atualizadoEm: m } as T;
      await gravar(() => definir([item, ...lista()]), async () => {
        const r = await gravarComCodigo(item, (x) => supabase!.from(nome).insert({ id: x.id, dados: x }), async () => {
          const { data } = await supabase!.from(nome).select("codigo:dados->>codigo").order("criado_em", { ascending: false }).limit(1000);
          return ((data ?? []) as unknown as { codigo: string | null }[]).map((x) => ({ codigo: x.codigo ?? "" }));
        });
        item = r.item;
        return r;
      });
      // O código pode ter mudado se outra pessoa usou o mesmo número antes; o histórico já sai com o definitivo.
      definir(lista().some((i) => i.id === item.id) ? lista().map((i) => (i.id === item.id ? item : i)) : [item, ...lista()]);
      registrar(nome, item, "registrado");
      emitir();
      notificarEquipe(nome, item.id, "criado");
      return item;
    },
    async update(id, alteracoes) {
      iniciar();
      const atual = lista().find((i) => i.id === id);
      if (!atual) throw new Error("Registro não encontrado.");
      const item = { ...atual, ...alteracoes, atualizadoEm: agora() } as T;
      await gravar(() => { definir(lista().map((i) => (i.id === id ? item : i))); registrar(nome, item, "atualizado"); }, () => supabase!.from(nome).update({ dados: item }).eq("id", id));
      // Recebimento novo numa parcela vira aviso de pagamento recebido.
      if (nome === "pagamentos" && (item as Pagamento).valorRecebido > (atual as Pagamento).valorRecebido) notificarEquipe(nome, id, "recebido");
      return item;
    },
    async remove(id) {
      iniciar();
      const atual = lista().find((i) => i.id === id);
      await gravar(() => { definir(lista().filter((i) => i.id !== id)); if (atual) registrar(nome, atual, "excluído"); }, () => supabase!.from(nome).delete().eq("id", id));
    },
  };
}

export const repos = {
  clientes: criarRepo("clientes"),
  vendas: criarRepo("vendas"),
  pagamentos: criarRepo("pagamentos"),
  despesas: criarRepo("despesas"),
  documentos: criarRepo("documentos"),
  anexos: criarRepo("anexos"),
  empreitadas: criarRepo("empreitadas"),
  compromissos: criarRepo("compromissos"),
  publicacoes: criarRepo("publicacoes"),
  tarefas: criarRepo("tarefas"),
  demandas: criarRepo("demandas"),
  propostas: criarRepo("propostas"),
  atividades: criarRepo("atividades"),
  usuarios: criarRepo("usuarios"),
  produtos: criarRepo("produtos"),
  config: criarRepo("config"),
  vendedores: criarRepo("vendedores"),
  fornecedores: criarRepo("fornecedores"),
  estoque: criarRepo("estoque"),
};

const assinar = (o: () => void) => {
  iniciar();
  ouvintes.add(o);
  return () => ouvintes.delete(o);
};

/** Instantâneo reativo de todos os dados. `pronto` só fica verdadeiro com os dados carregados. */
export function useDados(): Dados & { pronto: boolean; demonstracao: boolean } {
  const dados = useSyncExternalStore(assinar, () => { iniciar(); return estado; }, () => VAZIO);
  const hidratado = useSyncExternalStore(assinar, () => true, () => false);
  const carregado = useSyncExternalStore(assinar, () => acesso.carregado, () => false);
  return { ...dados, pronto: hidratado && carregado, demonstracao: hidratado && demonstracao };
}

/** Estado do login no modo nuvem (no modo demonstração, `nuvem` é falso). */
const ACESSO_SERVIDOR: Acesso = { nuvem: modoNuvem, email: null, carregado: false };

export function useAcesso(): Acesso {
  return useSyncExternalStore(assinar, () => acesso, () => ACESSO_SERVIDOR);
}

export function useConfig(): Config {
  const { config } = useDados();
  return config[0] ?? configPadrao();
}

export function limparDemonstracao() {
  if (modoNuvem) return;
  iniciar();
  estado = { ...VAZIO, config: [configPadrao()], usuarios: criarDemonstracao().usuarios };
  demonstracao = false;
  emitir();
}

export function carregarDemonstracao() {
  if (modoNuvem) return;
  iniciar();
  estado = criarDemonstracao();
  demonstracao = true;
  emitir();
}

/** Usuário em uso: no modo nuvem, quem entrou; na demonstração, o escolhido em Configurações. */
export function useUsuarioAtual() {
  const { usuarios } = useDados();
  const { usuarioAtualId } = useConfig();
  const { email } = useAcesso();
  if (modoNuvem) return usuarios.find((u) => u.email.toLowerCase() === email);
  return usuarios.find((u) => u.id === usuarioAtualId) ?? usuarios[0];
}

/** Encerra a sessão no modo nuvem. */
export async function sair() {
  await supabase?.auth.signOut();
}
