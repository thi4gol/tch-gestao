"use client";
import { registrarServiceWorker } from "@/features/notificacoes/AtivarNotificacoes";
import { alertasDoSistema, alertasPara } from "@/lib/alertas";
import { podeVer } from "@/lib/permissoes";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  Bell, BookOpen, BriefcaseBusiness, CalendarDays, FolderOpen, Plus, ChartColumn, Clapperboard, FileText, Gauge, HardHat, Landmark, Boxes, ListChecks, LogOut, Menu, Moon, PanelLeft, Search, Settings, ShoppingBag, Sun, Truck, Users, type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { emAberto, pagamentoVencido } from "@/lib/calc";
import { formatarBRL, formatarData, hoje, somarDias } from "@/lib/format";
import { useDados, useUsuarioAtual } from "@/services/repository";
import { PAPEIS } from "@/types/domain";

const GRUPOS: { titulo: string; itens: { href: string; label: string; icon: LucideIcon }[] }[] = [
  { titulo: "Principal", itens: [{ href: "/dashboard", label: "Visão Geral", icon: Gauge }, { href: "/gestao", label: "Painel do Gestor", icon: BriefcaseBusiness }, { href: "/agenda", label: "Agenda", icon: CalendarDays }] },
  { titulo: "Comercial", itens: [{ href: "/vendas", label: "Vendas", icon: ShoppingBag }, { href: "/clientes", label: "Clientes", icon: Users }, { href: "/propostas", label: "Propostas", icon: FileText }, { href: "/vendedores", label: "Vendedores", icon: BriefcaseBusiness }, { href: "/catalogo", label: "Catálogo", icon: BookOpen }] },
  { titulo: "Operações", itens: [{ href: "/empreitadas", label: "Empreitadas e Serviços", icon: HardHat }, { href: "/estoque", label: "Estoque", icon: Boxes }, { href: "/tarefas", label: "Tarefas", icon: ListChecks }] },
  { titulo: "Marketing", itens: [{ href: "/marketing/calendario", label: "Calendário Editorial", icon: CalendarDays }, { href: "/marketing/conteudos", label: "Conteúdos", icon: Clapperboard }] },
  { titulo: "Gestão", itens: [{ href: "/fornecedores", label: "Fornecedores", icon: Truck }, { href: "/financeiro", label: "Financeiro", icon: Landmark }, { href: "/relatorios", label: "Relatórios", icon: ChartColumn }, { href: "/documentos", label: "Documentos", icon: FolderOpen }] },
];

const RECOLHIDA = "tch-sidebar-recolhida";

/** Símbolo metálico da TCH Experience: render digital aprovado para fundo escuro, como a lateral nos dois temas. */
function Marca({ compacta }: { compacta?: boolean }) {
  // Logo sem fundo: letras grafite no tema claro, off-white no escuro.
  const t = compacta ? 34 : 40;
  const logo = (
    <span className="shrink-0">
      <Image src="/tch-logo-claro.png" alt="TCH Experiência" width={t} height={Math.round(t * 0.89)} className="dark:hidden" priority />
      <Image src="/tch-logo.png" alt="TCH Experiência" width={t} height={Math.round(t * 0.89)} className="hidden dark:block" priority />
    </span>
  );
  return compacta ? logo : (
    <span className="flex items-center gap-2.5">
      {logo}
      <span className="leading-tight"><span className="block text-sm font-semibold text-title">TCH Experiência</span><span className="block text-xs text-muted-foreground">Gestão</span></span>
    </span>
  );
}

function ThemeToggle({ recolhida, className }: { recolhida?: boolean; className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const montado = useSyncExternalStore(() => () => {}, () => true, () => false);
  const escuro = montado && resolvedTheme === "dark";
  const rotulo = escuro ? "Tema claro" : "Tema escuro";
  const Icone = escuro ? Sun : Moon;
  return (
    <button type="button" onClick={() => setTheme(escuro ? "light" : "dark")} aria-label={rotulo} title={rotulo} className={className}>
      <Icone className="size-[18px] shrink-0" strokeWidth={1.5} />
      {!recolhida && <span>{rotulo}</span>}
    </button>
  );
}

function Navegacao({ recolhida, aoNavegar }: { recolhida: boolean; aoNavegar?: () => void }) {
  const pathname = usePathname();
  // Minimalista: sem caixa nem títulos de grupo; grupos separados só por espaço, ativo em verde suave.
  const linha = cn("flex min-h-9 w-full items-center gap-3 rounded-md whitespace-nowrap text-left text-sm text-muted-foreground hover:bg-accent hover:text-foreground", recolhida ? "justify-center px-0" : "px-2.5");
  const ativoCls = "bg-card font-medium text-title ring-1 ring-border [&_svg]:text-primary";
  const icone = "flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground";
  const emConfig = pathname.startsWith("/configuracoes");
  const usuario = useUsuarioAtual();
  const grupos = GRUPOS.map((g) => ({ ...g, itens: g.itens.filter((i) => podeVer(usuario, i.href)) })).filter((g) => g.itens.length);
  return (
    <nav aria-label="Principal" className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-2 [scrollbar-width:none]">
        {grupos.map((g) => (
          <div key={g.titulo} role="group" aria-label={g.titulo} className="flex flex-col gap-0.5">
            {g.itens.map((i) => {
              const ativo = pathname === i.href || pathname.startsWith(`${i.href}/`);
              return (
                <Link
                  key={i.href} href={i.href} onClick={aoNavegar} aria-current={ativo ? "page" : undefined} title={i.label}
                  className={cn(linha, ativo && ativoCls)}
                >
                  <i.icon className="size-[18px] shrink-0" strokeWidth={1.5} />
                  {!recolhida && <span className="truncate">{i.label}</span>}
                </Link>
              );
            })}
          </div>
        ))}
      </div>
      <div className={cn("flex gap-1 px-3 py-4", recolhida ? "flex-col items-center" : "items-center")}>
        <ThemeToggle recolhida className={icone} />
        <Link href="/configuracoes" onClick={aoNavegar} aria-label="Configurações" title="Configurações" aria-current={emConfig ? "page" : undefined} className={cn(icone, emConfig && ativoCls)}>
          <Settings className="size-[18px]" strokeWidth={1.5} />
        </Link>
        <Link href="/sair" aria-label="Sair" title="Sair" onClick={aoNavegar} className={icone}>
          <LogOut className="size-[18px]" strokeWidth={1.5} />
        </Link>
      </div>
    </nav>
  );
}

function useAlertas() {
  const dados = useDados();
  const eu = useUsuarioAtual();
  const { pagamentos, vendas, compromissos, tarefas, empreitadas, publicacoes, despesas, demandas, propostas, produtos, estoque } = dados;
  return useMemo(() => {
    const todos = alertasDoSistema({ pagamentos, vendas, compromissos, tarefas, empreitadas, publicacoes, despesas, demandas, propostas, produtos, estoque }, hoje());
    return eu ? alertasPara(todos, eu) : todos;
  }, [pagamentos, vendas, compromissos, tarefas, empreitadas, publicacoes, despesas, demandas, propostas, produtos, estoque, eu]);
}

function BuscaGlobal({ aberta, aoFechar }: { aberta: boolean; aoFechar: () => void }) {
  const dados = useDados();
  const router = useRouter();
  const [q, setQ] = useState("");
  const grupos = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    const bate = (...c: (string | undefined)[]) => c.some((x) => x?.toLowerCase().includes(t));
    const nomeCliente = (id?: string) => dados.clientes.find((c) => c.id === id)?.nome;
    return [
      { titulo: "Clientes", itens: dados.clientes.filter((c) => bate(c.nome, c.telefone, c.cidade)).map((c) => ({ id: c.id, texto: c.nome, href: `/clientes/${c.id}` })) },
      { titulo: "Vendas", itens: dados.vendas.filter((v) => bate(v.codigo, nomeCliente(v.clienteId))).map((v) => ({ id: v.id, texto: `${v.codigo} · ${nomeCliente(v.clienteId)}`, href: `/vendas/${v.id}` })) },
      { titulo: "Propostas", itens: dados.propostas.filter((p) => bate(p.codigo, nomeCliente(p.clienteId))).map((p) => ({ id: p.id, texto: `${p.codigo} · ${nomeCliente(p.clienteId)}`, href: "/propostas" })) },
      { titulo: "Empreitadas", itens: dados.empreitadas.filter((e) => bate(e.codigo, e.titulo, nomeCliente(e.clienteId))).map((e) => ({ id: e.id, texto: `${e.codigo} · ${e.titulo}`, href: `/empreitadas/${e.id}` })) },
      { titulo: "Fornecedores", itens: (dados.fornecedores ?? []).filter((f) => bate(f.nome, f.categoria, f.cidade)).map((f) => ({ id: f.id, texto: `${f.nome} · ${f.categoria}`, href: "/fornecedores" })) },
      { titulo: "Compromissos", itens: dados.compromissos.filter((c) => bate(c.titulo, c.local)).map((c) => ({ id: c.id, texto: `${c.titulo} · ${formatarData(c.data)}`, href: "/agenda" })) },
      { titulo: "Conteúdos", itens: dados.publicacoes.filter((p) => bate(p.titulo, p.tema)).map((p) => ({ id: p.id, texto: p.titulo, href: "/marketing/conteudos" })) },
    ].filter((g) => g.itens.length);
  }, [q, dados]);
  const fechar = () => { setQ(""); aoFechar(); };
  return (
    <Dialog open={aberta} onOpenChange={(o) => !o && fechar()}>
      <DialogContent className="top-[12%] max-w-xl translate-y-0 gap-0 p-0 sm:max-w-xl">
        <DialogTitle className="sr-only">Busca global</DialogTitle>
        <div className="flex items-center gap-2 border-b px-4 pr-12">
          <Search className="size-4 text-muted-foreground" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Clientes, vendas, propostas, empreitadas, compromissos, conteúdos" aria-label="Buscar" className="h-12 w-full bg-transparent text-sm outline-none" />
        </div>
        <div className="max-h-96 overflow-y-auto p-2">
          {q && !grupos.length && <p className="p-4 text-sm text-muted-foreground">Nada encontrado para “{q}”.</p>}
          {!q && <p className="p-4 text-sm text-muted-foreground">Digite para buscar em todos os módulos.</p>}
          {grupos.map((g) => (
            <div key={g.titulo} className="mb-2">
              <div className="px-2 py-1 text-xs text-muted-foreground">{g.titulo}</div>
              {g.itens.map((i) => (
                <button key={i.id} type="button" onClick={() => { router.push(i.href); fechar(); }} className="block min-h-10 w-full rounded-lg px-2 py-2 text-left text-sm hover:bg-muted">{i.texto}</button>
              ))}
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Topbar({ abrirMenu }: { abrirMenu: () => void }) {
  const pathname = usePathname();
  const { demonstracao } = useDados();
  const alertas = useAlertas();
  const [busca, setBusca] = useState(false);
  useEffect(registrarServiceWorker, []);
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setBusca(true); }
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, []);
  const eu = useUsuarioAtual();
  const secao = GRUPOS.find((g) => g.itens.some((i) => pathname.startsWith(i.href)));
  const item = secao?.itens.find((i) => pathname.startsWith(i.href));
  const redondo = "size-9 rounded-lg border bg-card hover:bg-accent";
  return (
    <header className="no-print sticky top-0 z-20 flex min-h-14 items-center gap-2 border-b bg-background/95 px-4 py-2.5 backdrop-blur sm:gap-2.5 lg:px-8">
      <Button variant="ghost" size="icon" className={cn(redondo, "md:hidden")} onClick={abrirMenu} aria-label="Abrir menu"><Menu /></Button>
      <div className="min-w-0 flex-1 truncate text-sm">
        <span className="hidden text-muted-foreground sm:inline">{secao?.titulo ?? "Gestão"} / </span>
        <span className="font-medium text-title">{item?.label ?? "Configurações"}</span>
      </div>
      {demonstracao && <Link href="/configuracoes" className="hidden rounded-full bg-secondary px-3 py-1 text-xs font-medium whitespace-nowrap text-secondary-foreground hover:bg-secondary/70 sm:inline">Demonstração<span className="hidden lg:inline"> · dados fictícios</span></Link>}
      <button type="button" onClick={() => setBusca(true)} aria-label="Busca global (Ctrl+K)" className="flex size-9 shrink-0 items-center justify-center gap-2 rounded-lg border bg-card text-sm text-muted-foreground hover:text-foreground lg:w-60 lg:justify-start lg:px-3">
        <Search className="size-4 shrink-0" /><span className="hidden flex-1 text-left lg:inline">Buscar</span><kbd className="hidden text-xs lg:inline">Ctrl K</kbd>
      </button>
      <Link href="/vendas/nova" aria-label="Nova venda" title="Nova venda" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground hover:bg-primary-hover"><Plus className="size-5" /></Link>
      <Popover>
        <PopoverTrigger render={<Button variant="ghost" size="icon" aria-label={`Alertas internos: ${alertas.length}`} className={cn(redondo, "relative")} />}>
          <Bell />
          {alertas.length > 0 && <span aria-hidden className="absolute -top-0.5 -right-0.5 min-w-5 rounded-full bg-destructive px-1 text-[11px] leading-5 font-semibold text-white">{alertas.length}</span>}
        </PopoverTrigger>
        <PopoverContent align="end" className="w-96 max-w-[calc(100vw-2rem)] gap-0 rounded-2xl p-0">
          <div className="border-b px-4 py-3 text-sm font-medium text-title">Alertas internos</div>
          <div className="max-h-96 overflow-y-auto">
            {!alertas.length && <p className="p-4 text-sm text-muted-foreground">Nenhum alerta no momento.</p>}
            {alertas.map((a, i) => (
              <Link key={i} href={a.href} className="flex gap-3 border-b px-4 py-2.5 text-sm last:border-0 hover:bg-muted">
                <span aria-hidden className={cn("mt-1.5 size-2 shrink-0 rounded-full", a.critico ? "bg-destructive" : "bg-primary")} />
                <span className="min-w-0">
                  <span className={cn("block font-medium", a.critico && "text-destructive")}>{a.texto}</span>
                  <span className="text-xs text-muted-foreground">{a.detalhe}</span>
                </span>
              </Link>
            ))}
          </div>
        </PopoverContent>
      </Popover>
      <div className="hidden items-center gap-2 sm:flex" title={eu ? `${eu.nome} · ${eu.email}` : "Usuário atual"}>
        <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-secondary-foreground">{eu?.nome[0] ?? "U"}</span>
        <span className="hidden leading-tight xl:block">
          <span className="block text-sm font-medium">{eu?.nome ?? "Usuário"}</span>
          <span className="block text-xs text-muted-foreground">{eu ? PAPEIS[eu.papel] : ""}</span>
        </span>
      </div>
      <BuscaGlobal aberta={busca} aoFechar={() => setBusca(false)} />
    </header>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [recolhida, setRecolhida] = useState(false);
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- preferência só existe no navegador
      setRecolhida(localStorage.getItem(RECOLHIDA) === "1");
    } catch { /* sem armazenamento: fica expandida */ }
  }, []);
  const alternar = () => {
    setRecolhida((r) => {
      try { localStorage.setItem(RECOLHIDA, r ? "0" : "1"); } catch { /* preferência só nesta sessão */ }
      return !r;
    });
  };
  return (
    <div className="flex min-h-screen print:block">
      <aside className={cn("no-print sticky top-0 hidden h-screen shrink-0 flex-col border-r border-side-line bg-side md:flex", recolhida ? "w-16" : "w-56")}>
        <div className={cn("flex min-h-16 items-center", recolhida ? "flex-col justify-center gap-2 pt-3" : "justify-between pt-3 pr-2 pb-2 pl-5")}>
          <Marca compacta={recolhida} />
          <button type="button" onClick={alternar} aria-label={recolhida ? "Expandir menu" : "Recolher menu"} aria-expanded={!recolhida} className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
            <PanelLeft className="size-[18px]" strokeWidth={1.5} />
          </button>
        </div>
        <Navegacao recolhida={recolhida} />
      </aside>
      <Sheet open={menu} onOpenChange={setMenu}>
        <SheetContent side="left" className="flex w-72 flex-col gap-0 bg-side p-0">
          <SheetTitle className="px-5 pt-5"><Marca /></SheetTitle>
          <Navegacao recolhida={false} aoNavegar={() => setMenu(false)} />
        </SheetContent>
      </Sheet>
      <div className="flex min-w-0 flex-1 flex-col print:block">
        <Topbar abrirMenu={() => setMenu(true)} />
        <main className="mx-auto flex w-full max-w-[1440px] min-w-0 flex-1 flex-col gap-6 px-4 pt-6 pb-10 lg:px-8 print:block print:p-0">{children}</main>
      </div>
    </div>
  );
}
