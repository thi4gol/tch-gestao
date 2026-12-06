"use client";
// Painel do Gestor › Empresa: os números de todas as áreas num lugar só, com filtro de período e empresa.
import Link from "next/link";
import { useState } from "react";
import { MetricStrip, classeCampo, classeCard } from "@/components/common";
import { cn } from "@/lib/utils";
import { emAberto, indicadores, noPeriodo, pagamentoVencido, totalFinal, vendaContada, type Periodo } from "@/lib/calc";
import { despesaAberta, movimentos, resultadoOperacional } from "@/lib/financeiro";
import { fimDoMes, formatarBRL, hoje, inicioDoMes, somarDias, somarMeses } from "@/lib/format";
import { responsaveisDe } from "@/lib/tarefas";
import { useConfig, useDados } from "@/services/repository";
import { EMPRESAS, STATUS_EMPREITADA, STATUS_PROPOSTA, STATUS_VENDA, TIPOS_VENDA } from "@/types/domain";

type PeriodoId = "mes" | "anterior" | "trimestre" | "ano";
const PERIODOS: Record<PeriodoId, string> = { mes: "Este mês", anterior: "Mês passado", trimestre: "Últimos 3 meses", ano: "Este ano" };
function periodoDe(id: PeriodoId, d: string): Periodo {
  if (id === "anterior") { const m = somarMeses(inicioDoMes(d), -1); return { de: m, ate: fimDoMes(m) }; }
  if (id === "trimestre") return { de: somarMeses(inicioDoMes(d), -2), ate: fimDoMes(d) };
  if (id === "ano") return { de: `${d.slice(0, 4)}-01-01`, ate: `${d.slice(0, 4)}-12-31` };
  return { de: inicioDoMes(d), ate: fimDoMes(d) };
}

function Bloco({ titulo, href, linhas, children }: { titulo: string; href?: string; linhas?: [string, string, boolean?][]; children?: React.ReactNode }) {
  return (
    <section className={cn(classeCard, "flex min-w-0 flex-col gap-2")}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-medium text-title">{titulo}</h2>
        {href && <Link href={href} className="text-sm font-medium text-link hover:underline">Abrir</Link>}
      </div>
      {linhas && (
        <ul className="flex flex-col text-sm">
          {linhas.map(([r, v, alerta]) => (
            <li key={r} className="flex justify-between gap-3 border-b py-2 last:border-0">
              <span className="text-muted-foreground">{r}</span>
              <span className={cn("font-medium tabular-nums", alerta && "text-destructive")}>{v}</span>
            </li>
          ))}
        </ul>
      )}
      {children}
    </section>
  );
}

const soma = <T,>(l: T[], f: (x: T) => number) => l.reduce((s, x) => s + f(x), 0);

export function VisaoEmpresa() {
  const dados = useDados();
  const config = useConfig();
  const d = hoje();
  const [pid, setPid] = useState<PeriodoId>("mes");
  const [empresa, setEmpresa] = useState("todas");
  const p = periodoDe(pid, d);
  const daEmpresa = (e?: string) => empresa === "todas" || (e ?? "TCH Experiência") === empresa;

  const vendas = dados.vendas.filter((v) => daEmpresa(v.empresa));
  const idsVenda = new Set(vendas.map((v) => v.id));
  const pagamentos = dados.pagamentos.filter((x) => idsVenda.has(x.vendaId));
  const ind = indicadores(vendas, pagamentos, p, config.metaMensal, d);
  const doPeriodo = vendas.filter((v) => vendaContada(v) && noPeriodo(v.data, p));

  // Financeiro
  const despesas = dados.despesas.filter((x) => daEmpresa(x.empresa));
  const movs = movimentos(vendas, pagamentos, despesas);
  const res = resultadoOperacional(vendas, despesas, movs, p);
  const vencidas = pagamentos.filter((x) => pagamentoVencido(x, d));
  const prox7 = pagamentos.filter((x) => emAberto(x) > 0 && x.vencimento >= d && x.vencimento <= somarDias(d, 7));
  const contasAbertas = despesas.filter((x) => despesaAberta(x) > 0);
  const contasVencidas = contasAbertas.filter((x) => x.vencimento < d);

  // Vendedores e comissões
  const porVendedor = dados.vendedores.map((x) => {
    const dele = doPeriodo.filter((v) => v.vendedorId === x.id);
    const todas = vendas.filter((v) => vendaContada(v) && v.vendedorId === x.id);
    return {
      x, n: dele.length, total: soma(dele, totalFinal),
      comissaoPeriodo: soma(dele, (v) => v.comissao?.valor ?? 0),
      aPagar: soma(todas.filter((v) => v.comissao && !v.comissao.paga), (v) => v.comissao!.valor),
      paga: soma(todas.filter((v) => v.comissao?.paga && noPeriodo(v.comissao.pagaEm, p)), (v) => v.comissao!.valor),
    };
  }).filter((l) => daEmpresa(l.x.empresa) || l.n || l.aPagar).sort((a, b) => b.total - a.total);
  const comissaoAPagar = soma(porVendedor, (l) => l.aPagar);
  const semVendedor = doPeriodo.filter((v) => !v.vendedorId).length;

  // Demais áreas
  const propostas = dados.propostas;
  const propAbertas = propostas.filter((x) => ["rascunho", "aguardando", "aprovada", "enviada"].includes(x.status));
  const propPeriodo = propostas.filter((x) => noPeriodo(x.data, p));
  const aceitas = propPeriodo.filter((x) => x.status === "aceita").length;
  const decididas = propPeriodo.filter((x) => ["aceita", "recusada", "vencida"].includes(x.status)).length;
  const clientesNovos = dados.clientes.filter((c) => noPeriodo(c.criadoEm.slice(0, 10), p)).length;
  const obrasAtivas = dados.empreitadas.filter((e) => !["concluida", "cancelada"].includes(e.status));
  const tarefasAbertas = dados.tarefas.filter((t) => t.status === "pendente" || t.status === "andamento");
  const tarefasAtrasadas = tarefasAbertas.filter((t) => t.data && t.data < d);
  const pubs = dados.publicacoes.filter((x) => noPeriodo(x.data, p));
  const compromissos = dados.compromissos.filter((c) => c.status === "agendado" && c.data >= d && c.data <= somarDias(d, 7));
  const demandasAbertas = dados.demandas.filter((x) => x.status !== "concluida" && x.status !== "cancelada");

  const porTipo = Object.entries(TIPOS_VENDA).map(([k, rot]) => { const l = doPeriodo.filter((v) => v.tipo === k); return [rot, l.length, soma(l, totalFinal)] as const; }).filter(([, n]) => n);
  const porEmpresa = EMPRESAS.map((e) => { const l = dados.vendas.filter((v) => vendaContada(v) && noPeriodo(v.data, p) && (v.empresa ?? "TCH Experiência") === e); return [e, l.length, soma(l, totalFinal)] as const; });
  const porSituacao = Object.entries(STATUS_VENDA).map(([k, rot]) => [rot, vendas.filter((v) => v.status === k).length] as const).filter(([, n]) => n);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex w-48 flex-col gap-1 text-[13px] text-muted-foreground">Período
          <select className={classeCampo} value={pid} onChange={(e) => setPid(e.target.value as PeriodoId)}>
            {Object.entries(PERIODOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="flex w-48 flex-col gap-1 text-[13px] text-muted-foreground">Empresa
          <select className={classeCampo} value={empresa} onChange={(e) => setEmpresa(e.target.value)}>
            <option value="todas">Todas</option>{EMPRESAS.map((e) => <option key={e}>{e}</option>)}
          </select>
        </label>
      </div>

      <MetricStrip itens={[
        { rotulo: "Vendas", valor: formatarBRL(ind.vendasConfirmadas), nota: `${ind.quantidade} vendas${ind.ticketMedio ? ` · ticket ${formatarBRL(ind.ticketMedio)}` : ""}` },
        { rotulo: "Recebido", valor: formatarBRL(ind.recebidoPeriodo), nota: `A receber: ${formatarBRL(ind.saldoReceber)}` },
        { rotulo: "Resultado", valor: formatarBRL(res.resultado), nota: `Despesas ${formatarBRL(res.despesas)}` },
        { rotulo: "Comissões a pagar", valor: formatarBRL(comissaoAPagar), nota: `${porVendedor.filter((l) => l.aPagar).length} vendedor(es)` },
      ]} />

      <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <Bloco titulo="Comercial" href="/vendas" linhas={[
          ["Meta do mês", ind.meta ? `${Math.round((ind.vendasConfirmadas * 100) / ind.meta)}% de ${formatarBRL(ind.meta)}` : "Sem meta"],
          ...porTipo.map(([r, n, v]) => [`${r}`, `${n} · ${formatarBRL(v)}`] as [string, string]),
          ...porEmpresa.map(([e, n, v]) => [`Empresa: ${e}`, `${n} · ${formatarBRL(v)}`] as [string, string]),
          ["Vendas sem vendedor", String(semVendedor), semVendedor > 0],
        ]} />
        <Bloco titulo="Contas a receber" href="/vendas?aba=pagamentos" linhas={[
          ["Em atraso", `${vencidas.length} · ${formatarBRL(soma(vencidas, emAberto))}`, vencidas.length > 0],
          ["Vencem em 7 dias", `${prox7.length} · ${formatarBRL(soma(prox7, emAberto))}`],
          ["Total a receber", formatarBRL(soma(pagamentos, emAberto))],
          ["Recebido no período", formatarBRL(ind.recebidoPeriodo)],
        ]} />
        <Bloco titulo="Financeiro" href="/financeiro" linhas={[
          ["Receita líquida", formatarBRL(res.receitaLiquida)],
          ["Descontos dados", formatarBRL(res.descontos)],
          ["Despesas", formatarBRL(res.despesas)],
          ["Taxas de cartão/operadora", formatarBRL(res.taxas)],
          ["Contas a pagar em aberto", `${contasAbertas.length} · ${formatarBRL(soma(contasAbertas, despesaAberta))}`],
          ["Contas a pagar vencidas", `${contasVencidas.length} · ${formatarBRL(soma(contasVencidas, despesaAberta))}`, contasVencidas.length > 0],
        ]} />
      </div>

      <Bloco titulo="Vendedores e comissões" href="/vendedores">
        {porVendedor.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum vendedor cadastrado.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="text-left text-[13px] text-muted-foreground">
                <th className="py-1 font-normal">Vendedor</th><th className="font-normal">Empresa</th><th className="text-right font-normal">Vendas</th>
                <th className="text-right font-normal">Total vendido</th><th className="text-right font-normal">Comissão do período</th>
                <th className="text-right font-normal">Paga no período</th><th className="text-right font-normal">A pagar (total)</th>
              </tr></thead>
              <tbody>
                {porVendedor.map((l) => (
                  <tr key={l.x.id} className="border-t">
                    <td className="py-2 font-medium">{l.x.nome}{!l.x.ativo && <span className="text-muted-foreground"> (inativo)</span>}</td>
                    <td className="text-muted-foreground">{l.x.empresa}</td>
                    <td className="text-right tabular-nums">{l.n}</td>
                    <td className="text-right tabular-nums">{formatarBRL(l.total)}</td>
                    <td className="text-right tabular-nums">{formatarBRL(l.comissaoPeriodo)}</td>
                    <td className="text-right tabular-nums">{formatarBRL(l.paga)}</td>
                    <td className={cn("text-right tabular-nums", l.aPagar > 0 && "font-medium text-destructive")}>{formatarBRL(l.aPagar)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Bloco>

      <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <Bloco titulo="Propostas" href="/propostas" linhas={[
          ["Em aberto", `${propAbertas.length} · ${formatarBRL(soma(propAbertas, totalFinal))}`],
          ["Criadas no período", String(propPeriodo.length)],
          ["Taxa de fechamento", decididas ? `${Math.round((aceitas * 100) / decididas)}% (${aceitas} de ${decididas})` : "—"],
          ...(["aguardando", "enviada"] as const).map((s) => [STATUS_PROPOSTA[s], String(propostas.filter((x) => x.status === s).length)] as [string, string]),
        ]} />
        <Bloco titulo="Clientes" href="/clientes" linhas={[
          ["Clientes ativos", String(dados.clientes.filter((c) => !c.arquivado).length)],
          ["Novos no período", String(clientesNovos)],
          ["Com saldo em aberto", String(new Set(pagamentos.filter((x) => emAberto(x) > 0).map((x) => vendas.find((v) => v.id === x.vendaId)?.clienteId)).size)],
        ]} />
        <Bloco titulo="Vendas por situação" href="/vendas" linhas={porSituacao.map(([r, n]) => [r, String(n)] as [string, string])} />
        <Bloco titulo="Obras e serviços" href="/empreitadas" linhas={[
          ["Em aberto", String(obrasAtivas.length)],
          ...Object.entries(STATUS_EMPREITADA).filter(([k]) => !["concluida", "cancelada"].includes(k)).map(([k, r]) => [r, String(obrasAtivas.filter((e) => e.status === k).length)] as [string, string]).filter(([, n]) => n !== "0"),
          ["Concluídas no período", String(dados.empreitadas.filter((e) => e.status === "concluida" && noPeriodo(e.fimReal ?? e.fimPrevisto, p)).length)],
        ]} />
        <Bloco titulo="Equipe e tarefas" href="/tarefas" linhas={[
          ["Tarefas em aberto", String(tarefasAbertas.length)],
          ["Tarefas atrasadas", String(tarefasAtrasadas.length), tarefasAtrasadas.length > 0],
          ["Demandas em aberto", String(demandasAbertas.length)],
          ["Compromissos nos próximos 7 dias", String(compromissos.length)],
          ...[...new Set(tarefasAtrasadas.flatMap(responsaveisDe))].map((n) => [`Atrasadas · ${n}`, String(tarefasAtrasadas.filter((t) => responsaveisDe(t).includes(n)).length), true] as [string, string, boolean]),
        ]} />
        <Bloco titulo="Marketing" href="/marketing/calendario" linhas={[
          ["Publicados no período", String(pubs.filter((x) => x.status === "publicado").length)],
          ["Agendados / aprovados", String(pubs.filter((x) => x.status === "agendado" || x.status === "aprovado").length)],
          ["Em produção ou revisão", String(pubs.filter((x) => x.status === "producao" || x.status === "revisao").length)],
          ["Atrasados (data passou)", String(pubs.filter((x) => x.data < d && !["publicado", "cancelado"].includes(x.status)).length), true],
        ]} />
      </div>
      <p className="text-xs text-muted-foreground">Catálogo: {dados.produtos.length} produtos e serviços cadastrados. O filtro de empresa vale para vendas, recebimentos, comissões, despesas e resultado; contas antigas sem empresa contam como TCH Experiência.</p>
    </div>
  );
}
