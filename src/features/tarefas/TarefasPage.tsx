"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Abas, ConfirmDialog, EmptyState, LoadingState, PageHeader, Vinculo, classeCampo } from "@/components/common";
import { FormDrawer, type Campo } from "@/components/form-drawer";
import { cn } from "@/lib/utils";
import { formatarData, hoje } from "@/lib/format";
import { limpar, tarefaSchema } from "@/features/schemas";
import { repos, useDados, useUsuarioAtual, type NovoRegistro } from "@/services/repository";
import { DIAS_SEMANA, REPETICOES, descreverRepeticao, proximaData, responsaveisDe } from "@/lib/tarefas";
import { AREAS_TAREFA, PRIORIDADES, STATUS_TAREFA, type Tarefa } from "@/types/domain";

const CAMPOS: Campo[] = [
  { nome: "titulo", rotulo: "Título" },
  { nome: "descricao", rotulo: "Descrição", tipo: "area" },
  { nome: "area", rotulo: "Área", tipo: "select", opcoes: AREAS_TAREFA, largura: "meia" },
  { nome: "prioridade", rotulo: "Prioridade", tipo: "select", opcoes: PRIORIDADES, largura: "meia" },
  { nome: "status", rotulo: "Situação", tipo: "select", opcoes: STATUS_TAREFA, largura: "meia" },
  { nome: "data", rotulo: "Data prevista (primeira vez)", tipo: "data", largura: "meia" },
  { nome: "hora", rotulo: "Horário", tipo: "hora", largura: "meia" },
  { nome: "repeticao", rotulo: "Repetir", tipo: "select", opcoes: REPETICOES, largura: "meia" },
  { nome: "repetirAte", rotulo: "Repetir até (opcional)", tipo: "data", largura: "meia", quando: (v) => !!v.repeticao && v.repeticao !== "unica" },
  { nome: "diasSemana", rotulo: "Em quais dias", tipo: "multi", opcoes: DIAS_SEMANA, quando: (v) => v.repeticao === "semanal" },
  { nome: "clienteId", rotulo: "Cliente relacionado", tipo: "cliente", largura: "meia" },
  { nome: "vendaId", rotulo: "Venda relacionada", tipo: "venda", largura: "meia" },
];

type Visao = "minhas" | "hoje" | "proximas" | "atrasadas" | "concluidas";
const abertas = (t: Tarefa) => t.status === "pendente" || t.status === "andamento";
const PESO = { urgente: 0, alta: 1, media: 2, baixa: 3 };

export default function TarefasPage() {
  const { pronto, tarefas, clientes, vendas, empreitadas, publicacoes, usuarios } = useDados();
  const usuario = useUsuarioAtual();
  const [visao, setVisao] = useState<Visao>("minhas");
  const [area, setArea] = useState("");
  const [editar, setEditar] = useState<Partial<Tarefa> | null>(null);
  const [excluir, setExcluir] = useState<Tarefa | null>(null);
  if (!pronto) return <LoadingState />;
  const d = hoje();
  const FILTROS: Record<Visao, (t: Tarefa) => boolean> = {
    minhas: (t) => abertas(t) && responsaveisDe(t).includes(usuario?.nome ?? ""),
    hoje: (t) => abertas(t) && t.data === d,
    proximas: (t) => abertas(t) && !!t.data && t.data > d,
    atrasadas: (t) => abertas(t) && !!t.data && t.data < d,
    concluidas: (t) => t.status === "concluida",
  };
  const contar = (v: Visao) => tarefas.filter(FILTROS[v]).length;
  const lista = tarefas.filter((t) => FILTROS[visao](t) && (!area || t.area === area))
    .sort((a, b) => (a.data ?? "9").localeCompare(b.data ?? "9") || PESO[a.prioridade] - PESO[b.prioridade]);
  const novo = () => setEditar({ titulo: "", area: "Comercial", prioridade: "media", responsaveis: usuario?.nome ? [usuario.nome] : [], repeticao: "unica", status: "pendente" });
  // Tarefa que repete: ao concluir, ela pula para a próxima data e continua pendente.
  const concluir = async (t: Tarefa, feito: boolean) => {
    const prox = feito ? proximaData(t, d) : undefined;
    if (prox) { await repos.tarefas.update(t.id, { data: prox, status: "pendente" }); toast.success(`Feito! Próxima vez: ${formatarData(prox)}.`); }
    else await repos.tarefas.update(t.id, { status: feito ? "concluida" : "pendente" });
  };
  const pessoas = [...new Set([...usuarios.filter((u) => u.ativo).map((u) => u.nome), ...tarefas.flatMap(responsaveisDe)])].sort();
  const vinculo = (t: Tarefa) => {
    if (t.empreitadaId) { const e = empreitadas.find((x) => x.id === t.empreitadaId); return e && { href: `/empreitadas/${e.id}`, texto: e.codigo }; }
    if (t.vendaId) { const v = vendas.find((x) => x.id === t.vendaId); return v && { href: `/vendas/${v.id}`, texto: v.codigo }; }
    if (t.publicacaoId) { const p = publicacoes.find((x) => x.id === t.publicacaoId); return p && { href: "/marketing/calendario", texto: p.titulo }; }
    if (t.clienteId) { const c = clientes.find((x) => x.id === t.clienteId); return c && { href: `/clientes/${c.id}`, texto: c.nome }; }
    return undefined;
  };

  return (
    <>
      <PageHeader titulo="Tarefas"><Button onClick={novo}>Nova tarefa</Button></PageHeader>
      <Abas ativa={visao} aoMudar={setVisao} abas={[
        { id: "minhas", label: "Minhas tarefas", n: contar("minhas") }, { id: "hoje", label: "Hoje", n: contar("hoje") }, { id: "proximas", label: "Próximas", n: contar("proximas") },
        { id: "atrasadas", label: "Atrasadas", n: contar("atrasadas") }, { id: "concluidas", label: "Concluídas", n: contar("concluidas") },
      ]} />
      <label className="flex w-56 flex-col gap-1 text-[13px] text-muted-foreground">Área
        <select className={classeCampo} value={area} onChange={(e) => setArea(e.target.value)}>
          <option value="">Todas</option>{AREAS_TAREFA.map((a) => <option key={a}>{a}</option>)}
        </select>
      </label>
      {lista.length === 0 ? (
        <EmptyState titulo={tarefas.length ? "Nenhuma tarefa nesta visualização" : "Nenhuma tarefa"} descricao="Crie atividades por área, prazo e responsável."><Button onClick={novo}>Criar tarefa</Button></EmptyState>
      ) : (
        <div className="flex flex-col rounded-xl bg-card px-5 py-1 border">
          {lista.map((t) => {
            const atrasada = abertas(t) && !!t.data && t.data < d;
            const v = vinculo(t);
            return (
              <div key={t.id} className="grid min-h-14 grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-3 border-b py-2 last:border-0 md:grid-cols-[28px_minmax(0,1fr)_110px_80px_110px_110px_auto]">
                <input
                  type="checkbox" className="size-[18px]" aria-label={`Concluir ${t.titulo}`} checked={t.status === "concluida"}
                  onChange={(e) => void concluir(t, e.target.checked)}
                />
                <div className="min-w-0">
                  <button type="button" onClick={() => setEditar(t)} className={cn("block min-h-6 text-left text-sm font-medium hover:underline", t.status === "concluida" && "text-muted-foreground line-through")}>{t.titulo}</button>
                  <div className="truncate text-[13px] text-muted-foreground">{v ? <Vinculo href={v.href}>{v.texto}</Vinculo> : "Sem vínculo"}{descreverRepeticao(t) && <span> · Repete: {descreverRepeticao(t)}</span>}<span className="md:hidden"> · {t.area} · {PRIORIDADES[t.prioridade]}</span></div>
                </div>
                <span className="hidden text-[13px] text-muted-foreground md:block">{t.area}</span>
                <span className={cn("hidden text-[13px] md:block", t.prioridade === "urgente" ? "font-medium" : "text-muted-foreground")}>{PRIORIDADES[t.prioridade]}</span>
                <span className={cn("text-right text-[13px] md:text-left", atrasada ? "font-medium text-destructive" : "text-muted-foreground")}>{atrasada ? "Atrasada " : ""}{formatarData(t.data)}{t.hora ? ` ${t.hora}` : ""}</span>
                <span className="hidden text-[13px] text-muted-foreground md:block">{responsaveisDe(t).join(", ")}</span>
                <Button variant="ghost" className="hidden md:inline-flex" onClick={() => setExcluir(t)}>Excluir</Button>
              </div>
            );
          })}
        </div>
      )}
      <FormDrawer
        aberto={!!editar} aoFechar={() => setEditar(null)} titulo={editar?.id ? "Editar tarefa" : "Nova tarefa"} schema={tarefaSchema} campos={[
          ...CAMPOS.slice(0, 4),
          { nome: "responsaveis", rotulo: "Responsáveis (um ou mais)", tipo: "multi", opcoes: pessoas },
          ...CAMPOS.slice(4),
          { nome: "empreitadaId", rotulo: "Empreitada relacionada", tipo: "select", largura: "meia", opcoes: { "": "Nenhuma", ...Object.fromEntries(empreitadas.map((e) => [e.id, e.codigo])) } },
          { nome: "publicacaoId", rotulo: "Conteúdo relacionado", tipo: "select", largura: "meia", opcoes: { "": "Nenhum", ...Object.fromEntries(publicacoes.map((p) => [p.id, p.titulo])) } },
        ]} valores={editar ? { ...editar, responsaveis: responsaveisDe(editar as Tarefa), repeticao: editar.repeticao ?? "unica" } : {}}
        salvar={async (x) => {
          const dados = { ...limpar(x), responsavel: (x.responsaveis as string[]).join(", ") } as unknown as NovoRegistro<Tarefa>;
          if (editar?.id) await repos.tarefas.update(editar.id, dados);
          else await repos.tarefas.create(dados);
        }}
      />
      <ConfirmDialog aberto={!!excluir} titulo="Excluir esta tarefa?" descricao={excluir?.titulo} confirmar="Excluir" aoCancelar={() => setExcluir(null)} aoConfirmar={() => { void repos.tarefas.remove(excluir!.id); setExcluir(null); }} />
    </>
  );
}
