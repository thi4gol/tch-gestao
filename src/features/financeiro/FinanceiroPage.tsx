"use client";
// Financeiro: tudo deriva de lib/financeiro, então a visão geral, as abas e os relatórios batem entre si.
import { ImportarNfe } from "./ImportarNfe";
import { EMPRESAS } from "@/types/domain";
import { useExclusao } from "@/services/exclusao";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Abas, Ajuda, ConfirmDialog, EmptyState, FileUploader, FiltroPeriodo, LoadingState, PageHeader, StatusBadge, Vinculo, classeCard, periodoDoPreset } from "@/components/common";
import { DataTable, acoes, type Coluna } from "@/components/data-table";
import { FormDrawer } from "@/components/form-drawer";
import { cn } from "@/lib/utils";
import { dividirParcelas, emAberto, indicadores, noPeriodo, recebidoNoPeriodo, totalItem, vendaContada, type Periodo } from "@/lib/calc";
import { contasAReceber, despesaAberta, fluxoDeCaixa, movimentos, resultadoOperacional, serieMensal, situacaoDespesa, validarPagamentoDespesa, type Movimento } from "@/lib/financeiro";
import { agora, diasEntre, formatarBRL, formatarData, hoje, inicioDoMes, mesCurto, somarDias, somarMeses, somarMesesMesmoDia, lerPrazos } from "@/lib/format";
import { pode } from "@/lib/permissoes";
import { despesaSchema, pagamentoDespesaSchema } from "@/features/schemas";
import { situacaoPagamento, useFormas, usePainelPagamento } from "@/features/pagamentos/pagamentos";
import { PainelRelatorio } from "@/features/relatorios/RelatoriosPage";
import { proximoCodigo, repos, useConfig, useDados, useUsuarioAtual } from "@/services/repository";
import { CATEGORIAS_DESPESA, type Despesa, type ItemNota } from "@/types/domain";
import { ItensNota } from "./ItensNota";

type Aba = "visao" | "receber" | "pagar" | "fluxo" | "lancamentos" | "conciliacao" | "resultados";
const ABAS: { id: Aba; label: string }[] = [
  { id: "visao", label: "Visão geral" }, { id: "receber", label: "Contas a receber" }, { id: "pagar", label: "Contas a pagar" }, { id: "fluxo", label: "Fluxo de caixa" },
  { id: "lancamentos", label: "Lançamentos" }, { id: "conciliacao", label: "Conciliação" }, { id: "resultados", label: "Resultados" },
];

function Kpi({ rotulo, valor, ajuda, tom, destaque }: { rotulo: string; valor: number; ajuda: string; tom?: "alerta"; destaque?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 bg-card p-5">
      <div className="flex items-center gap-1.5 text-sm text-muted-foreground">{destaque && <span aria-hidden className="size-1.5 rounded-full bg-primary" />}{rotulo}<Ajuda texto={ajuda} /></div>
      <div className={cn("text-[22px] leading-tight font-semibold tracking-[-0.02em] whitespace-nowrap text-title tabular-nums xl:text-[24px]", tom === "alerta" && valor > 0 && "text-destructive", valor < 0 && "text-destructive")}>{formatarBRL(valor)}</div>
    </div>
  );
}

/** Entradas e saídas em barras, saldo em linha: mesma unidade (R$), um eixo só. */
function GraficoCaixa({ serie }: { serie: { mes: string; entradas: number; saidas: number; saldo: number }[] }) {
  const W = 640, H = 220, base = 190, topo = 16;
  const max = Math.max(1, ...serie.flatMap((s) => [s.entradas, s.saidas, Math.abs(s.saldo)]));
  const y = (v: number) => base - (Math.max(0, v) / max) * (base - topo);
  const passo = W / serie.length;
  const pontos = serie.map((s, i) => `${i * passo + passo / 2},${y(s.saldo)}`).join(" ");
  const [foco, setFoco] = useState<number | null>(null);
  return (
    <figure className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-primary" />Entradas</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-bar" />Saídas</span>
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-foreground" />Saldo no fim do mês</span>
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={serie.map((s) => `${mesCurto(s.mes)}: entradas ${formatarBRL(s.entradas)}, saídas ${formatarBRL(s.saidas)}, saldo ${formatarBRL(s.saldo)}`).join("; ")}>
          {[0.25, 0.5, 0.75, 1].map((f) => <line key={f} x1={0} x2={W} y1={base - f * (base - topo)} y2={base - f * (base - topo)} className="stroke-border" strokeDasharray="3 4" />)}
          <line x1={0} x2={W} y1={base} y2={base} className="stroke-border" />
          {serie.map((s, i) => {
            const x = i * passo + passo / 2;
            return (
              <g key={s.mes} onMouseEnter={() => setFoco(i)} onMouseLeave={() => setFoco(null)}>
                <rect x={i * passo} y={0} width={passo} height={H} fill="transparent" />
                <rect x={x - 22} y={y(s.entradas)} width={20} height={base - y(s.entradas)} rx={4} className="fill-primary" />
                <rect x={x + 2} y={y(s.saidas)} width={20} height={base - y(s.saidas)} rx={4} className="fill-bar" />
                <text x={x} y={H - 8} textAnchor="middle" className={cn("fill-muted-foreground text-[12px] capitalize", foco === i && "fill-foreground font-medium")}>{mesCurto(s.mes)}</text>
              </g>
            );
          })}
          <polyline points={pontos} fill="none" className="stroke-foreground" strokeWidth={2} />
          {serie.map((s, i) => <circle key={s.mes} cx={i * passo + passo / 2} cy={y(s.saldo)} r={4} className="fill-foreground stroke-background" strokeWidth={2} />)}
        </svg>
        {foco !== null && (
          <div className="pointer-events-none absolute top-0 z-10 rounded-xl bg-foreground px-3 py-2 text-xs text-background shadow" style={{ left: `${((foco + 0.5) / serie.length) * 100}%`, transform: "translateX(-50%)" }}>
            <div className="font-medium capitalize">{mesCurto(serie[foco].mes)} {serie[foco].mes.slice(0, 4)}</div>
            <div>Entradas {formatarBRL(serie[foco].entradas)}</div>
            <div>Saídas {formatarBRL(serie[foco].saidas)}</div>
            <div>Saldo {formatarBRL(serie[foco].saldo)}</div>
          </div>
        )}
      </div>
    </figure>
  );
}

function VisaoGeral() {
  const dados = useDados();
  const cfg = useConfig();
  const [p, setP] = useState<Periodo>(() => periodoDoPreset("mes"));
  const d = hoje();
  const movs = movimentos(dados.vendas, dados.pagamentos, dados.despesas);
  const base = { saldoInicial: cfg.saldoInicial, saldoInicialEm: cfg.saldoInicialEm };
  const abertas = contasAReceber(dados.vendas, dados.pagamentos, d);
  const cx = fluxoDeCaixa(movs, abertas, dados.despesas, base, p);
  const res = resultadoOperacional(dados.vendas, dados.despesas, movs, p);
  const ind = indicadores(dados.vendas, dados.pagamentos, p, 0, d);
  const despesasPagas = movs.filter((m) => m.origem === "despesa" && noPeriodo(m.data, p)).reduce((s, m) => s + m.valor, 0);
  const futuras = dados.despesas.filter((x) => despesaAberta(x) > 0 && x.vencimento >= d).reduce((s, x) => s + despesaAberta(x), 0);
  const serie = serieMensal(movs, base, Array.from({ length: 6 }, (_, k) => somarMeses(inicioDoMes(p.ate), k - 5)));
  const limite = somarDias(d, 15);
  const aVencer = [
    ...abertas.filter((a) => a.aberto > 0 && a.pagamento.vencimento >= d && a.pagamento.vencimento <= limite).map((a) => ({ id: a.pagamento.id, data: a.pagamento.vencimento, texto: `Parcela ${a.numero} · ${a.venda.codigo}`, valor: a.aberto, entrada: true, href: `/vendas/${a.venda.id}` })),
    ...dados.despesas.filter((x) => despesaAberta(x) > 0 && x.vencimento >= d && x.vencimento <= limite).map((x) => ({ id: x.id, data: x.vencimento, texto: `${x.codigo} · ${x.descricao}`, valor: despesaAberta(x), entrada: false, href: "/financeiro?aba=pagar" })),
  ].sort((a, b) => a.data.localeCompare(b.data)).slice(0, 6);
  const contadas = dados.vendas.filter((v) => vendaContada(v) && noPeriodo(v.data, p));
  const porCat = new Map<string, number>();
  for (const i of contadas.flatMap((v) => v.itens)) porCat.set(i.categoria, (porCat.get(i.categoria) ?? 0) + totalItem(i));
  const categorias = [...porCat.entries()].sort((a, b) => b[1] - a[1]);
  const porCliente = new Map<string, number>();
  for (const v of contadas) porCliente.set(v.clienteId, (porCliente.get(v.clienteId) ?? 0) + (v.itens.reduce((s, i) => s + totalItem(i), 0) + v.frete + v.instalacao + v.acrescimos));
  const clientes = [...porCliente.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const maxCat = Math.max(1, ...categorias.map((c) => c[1]));
  const recentes = [...movs].reverse().slice(0, 8);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <FiltroPeriodo periodo={p} aoMudar={setP} />
        {cfg.saldoInicial === 0 && !cfg.saldoInicialEm && <p className="text-[13px] text-muted-foreground">Saldo inicial do caixa não configurado. <Link href="/configuracoes" className="font-medium text-link hover:underline">Configurar</Link></p>}
      </div>
      <section aria-label="Indicadores financeiros" className="grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2 xl:grid-cols-4">
        <Kpi destaque rotulo="Saldo de caixa" valor={cx.saldoFinal} ajuda="Saldo inicial + entradas efetivas − saídas efetivas até o fim do período." />
        <Kpi rotulo="Receitas recebidas" valor={recebidoNoPeriodo(dados.pagamentos, p)} ajuda="Cada recebimento pela data em que entrou, menos estornos do período. Inclui o bruto, antes das taxas." />
        <Kpi rotulo="Despesas pagas" valor={despesasPagas} ajuda="Pagamentos de contas registrados no período." />
        <Kpi rotulo="Resultado operacional" valor={res.resultado} ajuda="Competência: vendas do período − despesas da competência − taxas de pagamento. Não é o mesmo que caixa." />
        <Kpi rotulo="Vendas realizadas" valor={ind.vendasConfirmadas} ajuda="Compromissos comerciais (confirmada, produção, pronta, entregue) pela data da venda. Não é dinheiro recebido." />
        <Kpi rotulo="A receber" valor={abertas.reduce((s, a) => s + a.aberto, 0)} ajuda="Parcelas em aberto de vendas confirmadas, de qualquer vencimento." />
        <Kpi rotulo="Contas vencidas" tom="alerta" valor={abertas.filter((a) => a.diasAtraso > 0).reduce((s, a) => s + a.aberto, 0)} ajuda="Parcelas a receber com vencimento anterior a hoje e ainda em aberto." />
        <Kpi rotulo="Despesas futuras" valor={futuras} ajuda="Contas a pagar em aberto com vencimento de hoje em diante." />
      </section>

      <div className="grid gap-4 xl:grid-cols-3">
        <section className={cn(classeCard, "flex flex-col gap-3 xl:col-span-2")}>
          <h2 className="text-lg font-medium text-title">Receitas, despesas e saldo</h2>
          <GraficoCaixa serie={serie} />
        </section>
        <section className={cn(classeCard, "flex flex-col gap-3")}>
          <h2 className="text-lg font-medium text-title">Vence nos próximos 15 dias</h2>
          {aVencer.length ? (
            <ul className="flex flex-col gap-2">
              {aVencer.map((x) => (
                <li key={x.id}>
                  <Link href={x.href} className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-accent">
                    <span className="w-12 shrink-0 text-[13px] text-muted-foreground">{formatarData(x.data).slice(0, 5)}</span>
                    <span className="min-w-0 flex-1 truncate">{x.texto}</span>
                    <span className={cn("font-medium whitespace-nowrap tabular-nums", x.entrada ? "text-ok" : "text-foreground")}>{x.entrada ? "+" : "−"} {formatarBRL(x.valor)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">Nada vence nos próximos 15 dias.</p>}
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className={cn(classeCard, "flex flex-col gap-3")}>
          <h2 className="text-lg font-medium text-title">Receitas por categoria</h2>
          {categorias.length ? categorias.map(([c, v]) => (
            <div key={c} className="grid grid-cols-[minmax(0,140px)_minmax(0,1fr)_auto] items-center gap-3 text-[13px]">
              <span className="truncate text-muted-foreground">{c}</span>
              <span aria-hidden className="h-2.5 rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${(v / maxCat) * 100}%` }} /></span>
              <span className="tabular-nums">{formatarBRL(v)}</span>
            </div>
          )) : <p className="text-sm text-muted-foreground">Sem vendas no período.</p>}
        </section>
        <section className={cn(classeCard, "flex flex-col gap-3")}>
          <h2 className="text-lg font-medium text-title">Principais clientes</h2>
          {clientes.length ? (
            <ol className="flex flex-col">
              {clientes.map(([id, v], i) => (
                <li key={id} className="flex items-center gap-3 border-b py-2 text-sm last:border-0">
                  <span className="flex size-6 items-center justify-center rounded-md border bg-muted text-xs font-medium">{i + 1}</span>
                  <Link href={`/clientes/${id}`} className="min-w-0 flex-1 truncate hover:underline">{dados.clientes.find((c) => c.id === id)?.nome ?? "—"}</Link>
                  <span className="tabular-nums">{formatarBRL(v)}</span>
                </li>
              ))}
            </ol>
          ) : <p className="text-sm text-muted-foreground">Sem vendas no período.</p>}
        </section>
      </div>

      <section className={cn(classeCard, "flex flex-col gap-3")}>
        <div className="flex items-center justify-between gap-2"><h2 className="text-lg font-medium text-title">Lançamentos recentes</h2><Link href="/financeiro?aba=lancamentos" className="text-[13px] font-medium text-link hover:underline">Ver todos</Link></div>
        {recentes.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b text-left text-[13px] text-muted-foreground"><th className="py-2 pr-4 font-medium">Data</th><th className="py-2 pr-4 font-medium">Descrição</th><th className="hidden py-2 pr-4 font-medium md:table-cell">Categoria</th><th className="py-2 text-right font-medium">Valor</th></tr></thead>
              <tbody>{recentes.map((m) => (
                <tr key={m.id} className="border-b last:border-0">
                  <td className="py-2 pr-4 whitespace-nowrap">{formatarData(m.data)}</td>
                  <td className="py-2 pr-4"><Link href={m.href} className="hover:underline">{m.descricao}</Link></td>
                  <td className="hidden py-2 pr-4 text-muted-foreground md:table-cell">{m.categoria}</td>
                  <td className={cn("py-2 text-right whitespace-nowrap tabular-nums", m.tipo === "entrada" ? "text-ok" : "")}>{m.tipo === "entrada" ? "+" : "−"} {formatarBRL(m.valor)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <p className="text-sm text-muted-foreground">Nenhum movimento de caixa registrado.</p>}
      </section>
    </>
  );
}

/** Faixa de prazo para pagamento, usada na coluna e no filtro "Prazo". */
/** Prévia do parcelamento: "3x de R$ 100,00 — vencimentos 10/01, 10/02, 10/03". */
function resumoParcelas(total: number | undefined, parcelas: number | undefined, vencimento: string | undefined): string | null {
  const n = Math.floor(parcelas ?? 1);
  if (!total || n < 2 || n > 120) return null;
  const v = dividirParcelas(total, n);
  const datas = vencimento ? Array.from({ length: Math.min(n, 4) }, (_, i) => formatarData(somarMesesMesmoDia(vencimento, i)).slice(0, 5)).join(", ") + (n > 4 ? "…" : "") : "";
  const valor = v[0] === v[n - 1] ? `${n}x de ${formatarBRL(v[0])}` : `${n}x de ${formatarBRL(v[n - 1])} (as primeiras com ${formatarBRL(v[0])} pelo arredondamento)`;
  return `${valor}${datas ? ` · vencimentos ${datas}` : ""}. Serão criadas ${n} contas.`;
}

/** Prévia do prazo: "3 boletos de R$ 333,33 · vencem 17/12, 24/12, 31/12". */
function resumoPrazos(total: number | undefined, prazos: string | undefined, base: string | undefined): string | null {
  const dias = lerPrazos(prazos);
  if (!dias || !base) return null;
  const v = total ? dividirParcelas(total, dias.length) : [];
  const datas = dias.slice(0, 6).map((x) => formatarData(somarDias(base, x)).slice(0, 5)).join(", ") + (dias.length > 6 ? "…" : "");
  return `${dias.length} ${dias.length > 1 ? "boletos" : "boleto"}${v.length ? ` de ${formatarBRL(v[v.length - 1])}` : ""} · vencem ${datas} (contando da data da nota).`;
}

function faixaPrazo(vencimento: string, aberto: number, d: string): string {
  if (aberto <= 0) return "Quitada";
  const dias = diasEntre(d, vencimento);
  return dias < 0 ? "Vencida" : dias === 0 ? "Vence hoje" : dias <= 7 ? "Em até 7 dias" : dias <= 30 ? "De 8 a 30 dias" : "Mais de 30 dias";
}

function Receber({ podeRegistrar }: { podeRegistrar: boolean }) {
  const { vendas, pagamentos, clientes } = useDados();
  const router = useRouter();
  const ex = useExclusao();
  const painel = usePainelPagamento(vendas, pagamentos);
  const d = hoje();
  const contadas = new Set(vendas.filter(vendaContada).map((v) => v.id));
  const numeros = new Map(contasAReceber(vendas, pagamentos, d).map((a) => [a.pagamento.id, a]));
  const linhas = pagamentos.filter((p) => contadas.has(p.vendaId)).map((p) => {
    const v = vendas.find((x) => x.id === p.vendaId)!;
    const a = numeros.get(p.id);
    return { ...p, codigo: v.codigo, cliente: clientes.find((c) => c.id === v.clienteId)?.nome ?? "", numero: a?.numero ?? "—", prazo: faixaPrazo(p.vencimento, emAberto(p), d), aberto: emAberto(p), atraso: a?.diasAtraso ?? 0, situacao: situacaoPagamento(p, d) };
  }).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  type Linha = (typeof linhas)[number];
  const colunas: Coluna<Linha>[] = [
    { accessorKey: "vencimento", header: "Vencimento", cell: ({ row }) => formatarData(row.original.vencimento), meta: { filtro: "data" } },
    { accessorKey: "prazo", header: "Prazo", meta: { filtro: "opcoes", secundaria: true } },
    { accessorKey: "codigo", header: "Venda", cell: ({ row }) => <Vinculo href={`/vendas/${row.original.vendaId}`}>{row.original.codigo}</Vinculo> },
    { accessorKey: "cliente", header: "Cliente", meta: { media: true } },
    { accessorKey: "numero", header: "Parcela", meta: { secundaria: true } },
    { id: "nf", header: "NF", accessorFn: (l) => l.numeroNota ?? "", cell: ({ row }) => row.original.numeroNota ?? "—", meta: { secundaria: true } },
    { id: "boleto", header: "Boleto", accessorFn: (l) => l.numeroBoleto ?? "", cell: ({ row }) => row.original.numeroBoleto ?? "—", meta: { larga: true } },
    { accessorKey: "forma", header: "Forma", meta: { larga: true, filtro: "opcoes" } },
    { accessorKey: "valor", header: "Original", cell: ({ row }) => formatarBRL(row.original.valor + (row.original.juros ?? 0) - (row.original.desconto ?? 0)), meta: { direita: true, secundaria: true, filtro: "valor" } },
    { accessorKey: "valorRecebido", header: "Recebido", cell: ({ row }) => formatarBRL(row.original.estornado ? 0 : row.original.valorRecebido), meta: { direita: true, secundaria: true, filtro: "valor" } },
    { accessorKey: "aberto", header: "Em aberto", cell: ({ row }) => formatarBRL(row.original.aberto), meta: { direita: true, filtro: "valor" } },
    { accessorKey: "atraso", header: "Atraso", cell: ({ row }) => (row.original.atraso ? `${row.original.atraso} d` : "—"), meta: { direita: true, larga: true, filtro: false } },
    { id: "situacao", header: "Situação", accessorFn: (l) => l.situacao.texto, cell: ({ row }) => <StatusBadge texto={row.original.situacao.texto} tom={row.original.situacao.tom} />, meta: { filtro: "opcoes" } },
    acoes<Linha>((l) => {
      const p = pagamentos.find((x) => x.id === l.id)!;
      return [
        ...(podeRegistrar && emAberto(p) > 0 ? [{ rotulo: "Registrar recebimento", aoClicar: () => painel.receber(p) }] : []),
        { rotulo: "Detalhes, juros e histórico", aoClicar: () => painel.abrir(p) },
        ...(p.valorRecebido > 0 ? [{ rotulo: "Recibo", aoClicar: () => router.push(`/documentos/visualizar?tipo=recibo&id=${p.id}`) }] : []),
        ...(podeRegistrar && p.valorRecebido > 0 && !p.estornado ? [{ rotulo: "Registrar estorno", perigo: true, aoClicar: () => painel.estornar(p) }] : []),
        ...(podeRegistrar ? [{ rotulo: "Excluir parcela", perigo: true, aoClicar: () => ex.pedir("pagamentos", p.id, formatarBRL(p.valor)) }] : []),
      ];
    }),
  ];
  return (
    <>
      <DataTable
        colunas={colunas} dados={linhas} tamanho={15} filtrosColuna busca={(l) => `${l.codigo} ${l.cliente} ${l.forma} ${l.numeroNota ?? ""} ${l.numeroBoleto ?? ""}`}
        filtros={[{ rotulo: "Situação", opcoes: ["A receber", "Parcial", "Recebido", "Vencido", "Estornado"], valor: (l) => l.situacao.texto }]}
        vazio={<EmptyState titulo="Nenhuma parcela" descricao="As parcelas nascem dentro de uma venda confirmada." />}
      />
      {painel.paineis}
      {ex.dialogo}
    </>
  );
}

function Pagar({ podeRegistrar }: { podeRegistrar: boolean }) {
  const ex = useExclusao();
  const { despesas, empreitadas, fornecedores } = useDados();
  const q = useSearchParams();
  const cfg = useConfig();
  const usuario = useUsuarioAtual();
  const formas = useFormas();
  // "Lançar conta desta empreitada" chega com o vínculo pronto.
  const [editar, setEditar] = useState<Partial<Despesa> | null>(() => (q.get("empreitada") || q.get("fornecedor")
    ? { competencia: hoje(), vencimento: hoje(), responsavel: usuario?.nome ?? "", empreitadaId: q.get("empreitada") ?? undefined, fornecedor: q.get("fornecedor") ?? undefined }
    : null));
  const nomesFornecedores = fornecedores.filter((f) => f.ativo).map((f) => f.nome).sort();
  const [pagar, setPagar] = useState<Despesa | null>(null);
  const [itensNota, setItensNota] = useState<ItemNota[]>([]);
  const [cancelar, setCancelar] = useState<Despesa | null>(null);
  const d = hoje();
  const categorias = [...CATEGORIAS_DESPESA, ...cfg.categoriasDespesa.filter((c) => !(CATEGORIAS_DESPESA as readonly string[]).includes(c))];
  const linhas = [...despesas].sort((a, b) => a.vencimento.localeCompare(b.vencimento)).map((x) => ({ ...x, empresaNome: x.empresa ?? "TCH Experiência", prazo: faixaPrazo(x.vencimento, despesaAberta(x), d), aberto: despesaAberta(x), situacao: situacaoDespesa(x, d) }));
  type Linha = (typeof linhas)[number];
  const colunas: Coluna<Linha>[] = [
    { accessorKey: "vencimento", header: "Vencimento", cell: ({ row }) => formatarData(row.original.vencimento), meta: { filtro: "data" } },
    { accessorKey: "prazo", header: "Prazo", meta: { filtro: "opcoes", secundaria: true } },
    { accessorKey: "codigo", header: "Conta", meta: { secundaria: true } },
    { id: "nf", header: "NF", accessorFn: (l) => l.numeroNota ?? "", cell: ({ row }) => row.original.numeroNota ?? "—", meta: { secundaria: true } },
    { accessorKey: "descricao", header: "Descrição", cell: ({ row }) => <span className="block max-w-56 truncate font-medium">{row.original.descricao}</span> },
    { id: "fornecedor", header: "Fornecedor", accessorFn: (l) => l.fornecedor ?? "", cell: ({ row }) => row.original.fornecedor ?? "—", meta: { larga: true } },
    { id: "boleto", header: "Boleto", accessorFn: (l) => l.numeroBoleto ?? "", cell: ({ row }) => row.original.numeroBoleto ?? "—", meta: { larga: true } },
    { accessorKey: "categoria", header: "Categoria", meta: { media: true, filtro: "opcoes" } },
    { accessorKey: "empresaNome", header: "Empresa", meta: { secundaria: true, filtro: "opcoes" } },
    { accessorKey: "competencia", header: "Competência", cell: ({ row }) => formatarData(row.original.competencia), meta: { larga: true, filtro: "data" } },
    { accessorKey: "valor", header: "Valor", cell: ({ row }) => formatarBRL(row.original.valor), meta: { direita: true, filtro: "valor" } },
    { accessorKey: "aberto", header: "Em aberto", cell: ({ row }) => formatarBRL(row.original.aberto), meta: { direita: true, secundaria: true, filtro: "valor" } },
    { id: "situacao", header: "Situação", accessorFn: (l) => l.situacao.texto, cell: ({ row }) => <StatusBadge texto={row.original.situacao.texto} tom={row.original.situacao.tom} />, meta: { filtro: "opcoes" } },
    acoes<Linha>((l) => [
      ...(podeRegistrar && l.aberto > 0 ? [{ rotulo: "Registrar pagamento", aoClicar: () => setPagar(despesas.find((x) => x.id === l.id)!) }] : []),
      { rotulo: "Editar, anexos e histórico", aoClicar: () => { const c = despesas.find((x) => x.id === l.id)!; setItensNota(c.itens ?? []); setEditar(c); } },
      ...(podeRegistrar && !l.cancelada ? [{ rotulo: "Cancelar conta", perigo: true, aoClicar: () => setCancelar(despesas.find((x) => x.id === l.id)!) }] : []),
      ...(podeRegistrar ? [{ rotulo: "Excluir conta", perigo: true, aoClicar: () => ex.pedir("despesas", l.id, l.descricao) }] : []),
    ]),
  ];
  const atual = editar?.id ? despesas.find((x) => x.id === editar.id) : undefined;
  return (
    <>
      <div className="flex flex-wrap justify-end gap-2">{podeRegistrar && <ImportarNfe categorias={categorias} />}<Button disabled={!podeRegistrar} onClick={() => setEditar({ competencia: d, vencimento: d, responsavel: usuario?.nome ?? "", categoria: categorias[0] })}>Nova conta a pagar</Button></div>
      <DataTable
        colunas={colunas} dados={linhas} tamanho={15} filtrosColuna busca={(l) => `${l.codigo} ${l.descricao} ${l.fornecedor ?? ""} ${l.numeroNota ?? ""} ${l.numeroBoleto ?? ""}`}
        filtros={[{ rotulo: "Categoria", opcoes: categorias, valor: (l) => l.categoria }, { rotulo: "Situação", opcoes: ["A pagar", "Parcial", "Paga", "Vencida", "Cancelada"], valor: (l) => l.situacao.texto }]}
        vazio={<EmptyState titulo="Nenhuma conta a pagar" descricao="Registre fornecedores, fretes, aluguel, impostos e outras despesas."><Button disabled={!podeRegistrar} onClick={() => setEditar({ competencia: d, vencimento: d, responsavel: usuario?.nome ?? "", categoria: categorias[0] })}>Registrar despesa</Button></EmptyState>}
      />
      <FormDrawer
        aberto={!!editar} aoFechar={() => { setEditar(null); setItensNota([]); }} titulo={atual ? `Conta ${atual.codigo}` : "Nova conta a pagar"} schema={despesaSchema}
        preencher={(campo, v) => {
          // Fornecedor com prazo salvo: traz o prazo sozinho (se ainda não digitado).
          if (campo !== "fornecedor" || atual || (v.prazos as string | undefined)?.trim()) return null;
          const f = fornecedores.find((y) => y.nome.trim().toLowerCase() === String(v.fornecedor ?? "").trim().toLowerCase());
          return f?.prazoBoleto ? { prazos: f.prazoBoleto } : null;
        }} valores={editar ? { formaPaga: "Pix", empresa: "TCH Experiência", ...editar } : {}}
        campos={[
          { nome: "descricao", rotulo: "Descrição" },
          { nome: "valor", rotulo: atual ? "Valor" : "Valor total", tipo: "dinheiro", largura: "meia" },
          { nome: "prazos", rotulo: "Prazo do boleto (dias)", largura: "meia", quando: () => !atual, ajuda: (v) => resumoPrazos(v.valor, v.prazos, v.competencia) ?? "Opcional. Ex.: 7-14-21 ou 30/60/90. Gera um boleto para cada prazo." },
          { nome: "competencia", rotulo: "Data da nota", tipo: "data", largura: "meia", quando: (v) => !atual && !!v.prazos?.trim(), ajuda: "Os prazos contam a partir desta data." },
          { nome: "vencimento", rotulo: atual ? "Vencimento" : "Vencimento (1ª parcela)", tipo: "data", largura: "meia", quando: (v) => !!atual || !v.prazos?.trim() },
          { nome: "parcelas", rotulo: "Nº de parcelas", tipo: "numero", largura: "meia", quando: (v) => !atual && !v.prazos?.trim(), ajuda: (v) => resumoParcelas(v.valor, v.parcelas, v.vencimento) ?? "Deixe 1 (ou vazio) para conta à vista." },
          { nome: "numeroNota", rotulo: "Nº da nota fiscal", largura: "meia" },
          { nome: "numeroBoleto", rotulo: "Nº do boleto (linha digitável)", largura: "meia" },
          { nome: "categoria", rotulo: "Categoria", tipo: "select", opcoes: categorias, largura: "meia" },
          { nome: "empresa", rotulo: "Empresa", tipo: "select", opcoes: EMPRESAS, largura: "meia" },
          { nome: "jaPaga", rotulo: "Já está paga (registra o pagamento hoje)", tipo: "check", quando: (v) => !atual && !((v.parcelas ?? 1) > 1) && !v.prazos?.trim() },
          { nome: "formaPaga", rotulo: "Forma do pagamento", tipo: "select", opcoes: formas, largura: "meia", quando: (v) => !atual && !!v.jaPaga && !((v.parcelas ?? 1) > 1) && !v.prazos?.trim() },
          { nome: "fornecedor", rotulo: "Fornecedor", largura: "meia", sugestoes: nomesFornecedores, ajuda: "Escolha um fornecedor cadastrado ou digite outro." },
          { nome: "competencia", rotulo: "Competência", tipo: "data", largura: "meia", mais: true, quando: (v) => !!atual || !v.prazos?.trim(), ajuda: "Data a que a despesa pertence, para o resultado. Padrão: hoje." },
          { nome: "responsavel", rotulo: "Responsável", largura: "meia", mais: true },
          { nome: "empreitadaId", rotulo: "Empreitada", tipo: "select", largura: "meia", opcoes: { "": "Nenhuma", ...Object.fromEntries(empreitadas.map((e) => [e.id, `${e.codigo} ${e.titulo}`])) }, mais: (v) => !v.empreitadaId, ajuda: "Entra no custo realizado da empreitada." },
          { nome: "vendaId", rotulo: "Venda relacionada", tipo: "venda", largura: "meia", mais: true },
          { nome: "observacoes", rotulo: "Observações", tipo: "area", mais: true },
        ]}
        salvar={async (x) => {
          if (!podeRegistrar) throw new Error("Seu perfil não registra despesas.");
          const dados = { descricao: x.descricao, categoria: x.categoria, empresa: x.empresa || "TCH Experiência", fornecedor: x.fornecedor || undefined, valor: x.valor, competencia: x.competencia, vencimento: x.vencimento, responsavel: x.responsavel, vendaId: x.vendaId || undefined, empreitadaId: x.empreitadaId || undefined, numeroNota: x.numeroNota || undefined, numeroBoleto: x.numeroBoleto || undefined, observacoes: x.observacoes || undefined };
          const itens = itensNota.filter((i) => i.produtoId && i.quantidade > 0);
          if (itensNota.some((i) => !i.produtoId)) throw new Error("Escolha o produto de cada item da nota (ou remova a linha vazia).");
          if (atual) {
            if (x.valor < atual.valorPago) throw new Error("O valor não pode ficar menor que o já pago.");
            const mudou = [x.valor !== atual.valor && `valor ${formatarBRL(atual.valor)} → ${formatarBRL(x.valor)}`, x.vencimento !== atual.vencimento && `vencimento ${formatarData(atual.vencimento)} → ${formatarData(x.vencimento)}`].filter(Boolean).join(", ");
            await repos.despesas.update(atual.id, { ...dados, itens: itens.length ? itens : undefined, historico: [...atual.historico, { em: agora(), texto: `Editada${mudou ? `: ${mudou}` : ""} por ${usuario?.nome ?? ""}` }] });
          } else {
            const registro = { em: agora(), texto: `Registrada por ${usuario?.nome ?? ""}` };
            // Compra de balcão: conta e pagamento nascem juntos, só com a marcação explícita.
            const pago = x.jaPaga
              ? { valorPago: x.valor, pagoEm: d, forma: x.formaPaga || "Pix", historico: [registro, { em: agora(), texto: `Pago ${formatarBRL(x.valor)} (${x.formaPaga || "Pix"}) em ${formatarData(d)} por ${usuario?.nome ?? ""}` }] }
              : { valorPago: 0, historico: [registro] };
            const dias = lerPrazos(x.prazos);
            const n = dias ? dias.length : Math.max(1, Math.floor(x.parcelas ?? 1));
            // Prazo do boleto (ex.: 7-14-21): cada boleto vence N dias depois da data da nota; senão, parcelas mensais.
            const vencimentoDe = (i: number) => (dias ? somarDias(x.competencia, dias[i]) : somarMesesMesmoDia(x.vencimento, i));
            const comItens = itens.length ? { itens } : {};
            // Lembra o prazo no cadastro do fornecedor para preencher sozinho da próxima vez.
            const forn = fornecedores.find((f) => f.nome.trim().toLowerCase() === (x.fornecedor ?? "").trim().toLowerCase());
            if (dias && forn && forn.prazoBoleto !== x.prazos.trim()) void repos.fornecedores.update(forn.id, { prazoBoleto: x.prazos.trim() });
            if (n === 1) await repos.despesas.create({ ...dados, ...comItens, vencimento: vencimentoDe(0), codigo: proximoCodigo("D", despesas), ...(dias ? { valorPago: 0, historico: [registro] } : pago) });
            else {
              // Parcelado: o valor total é dividido igualmente (centavos que sobram vão nas primeiras) e cada parcela vence um mês depois da anterior.
              const valores = dividirParcelas(x.valor, n);
              const criadas: { codigo: string }[] = [...despesas];
              for (let i = 0; i < n; i++) {
                const codigo = proximoCodigo("D", criadas);
                criadas.push({ codigo });
                await repos.despesas.create({ ...dados, descricao: `${x.descricao} (${i + 1}/${n})`, valor: valores[i], vencimento: vencimentoDe(i), codigo, valorPago: 0, ...(i === 0 ? comItens : {}), historico: [{ ...registro, texto: `${registro.texto} · parcela ${i + 1} de ${n} de ${formatarBRL(x.valor)}${dias ? ` · prazo ${x.prazos.trim()}` : ""}` }] });
              }
              toast.success(`${n} parcelas criadas.`);
            }
          }
        }}
        extra={(v, definir) => (
          <div className="flex flex-col gap-3">
            <ItensNota itens={itensNota} mudar={setItensNota} valorNota={v.valor as number | undefined} usarSoma={(soma) => definir("valor", soma)} />
            {atual && <>
            <FileUploader de="despesa" deId={atual.id} categorias={["Boleto", "Nota fiscal", "Comprovante", "Contrato", "Outro"]} />
            <div className="text-sm font-medium text-title">Histórico</div>
            {atual.historico.map((h, i) => <div key={i} className="border-t py-1.5 text-sm"><span className="text-muted-foreground">{formatarData(h.em.slice(0, 10))} · </span>{h.texto}</div>)}
            </>}
          </div>
        )}
      />
      <FormDrawer
        aberto={!!pagar} aoFechar={() => setPagar(null)} titulo={`Pagar ${pagar?.codigo ?? ""}`} schema={pagamentoDespesaSchema} rotuloSalvar="Registrar pagamento"
        valores={{ valorPagamento: pagar ? despesaAberta(pagar) : 0, pagoEm: d, forma: pagar?.forma ?? "Pix", ajuste: false }}
        campos={[
          { nome: "valorPagamento", rotulo: "Valor pago", tipo: "dinheiro", largura: "meia", ajuda: pagar ? `Em aberto: ${formatarBRL(despesaAberta(pagar))}` : undefined },
          { nome: "pagoEm", rotulo: "Data do pagamento", tipo: "data", largura: "meia" },
          { nome: "forma", rotulo: "Forma", tipo: "select", opcoes: formas, largura: "meia" },
          { nome: "ajuste", rotulo: "Confirmo pagar acima do valor em aberto (multa, juros)", tipo: "check", quando: (v) => !!pagar && v.valorPagamento > despesaAberta(pagar) },
        ]}
        aviso={(v) => (pagar ? validarPagamentoDespesa(v.valorPagamento, despesaAberta(pagar), !!v.ajuste) : null)}
        salvar={async (x) => {
          const c = pagar!;
          const erro = validarPagamentoDespesa(x.valorPagamento, despesaAberta(c), !!x.ajuste);
          if (erro) throw new Error(erro);
          // Acima do aberto (multa/juros): o valor da conta sobe junto, para o resultado refletir o que saiu.
          const valorPago = c.valorPago + x.valorPagamento;
          await repos.despesas.update(c.id, {
            valorPago, valor: Math.max(c.valor, valorPago), pagoEm: x.pagoEm, forma: x.forma,
            historico: [...c.historico, { em: agora(), texto: `Pago ${formatarBRL(x.valorPagamento)} (${x.forma}) em ${formatarData(x.pagoEm)} por ${usuario?.nome ?? ""}` }],
          });
          toast.success("Pagamento registrado.");
        }}
      />
      <ConfirmDialog
        aberto={!!cancelar} titulo="Cancelar esta conta?" descricao="Ela sai de todos os totais e previsões. O que já foi pago também deixa de contar como saída; registre um estorno com o fornecedor se houver devolução." confirmar="Cancelar conta"
        aoCancelar={() => setCancelar(null)}
        aoConfirmar={() => { const c = cancelar!; void repos.despesas.update(c.id, { cancelada: true, historico: [...c.historico, { em: agora(), texto: `Cancelada por ${usuario?.nome ?? ""}` }] }); setCancelar(null); }}
      />
      {ex.dialogo}
    </>
  );
}

function Lancamentos({ conciliar, podeRegistrar }: { conciliar?: boolean; podeRegistrar: boolean }) {
  const { vendas, pagamentos, despesas } = useDados();
  const router = useRouter();
  const movs = movimentos(vendas, pagamentos, despesas).reverse();
  const alternar = async (m: Movimento, valor: boolean) => {
    if (m.ref.tipo === "despesa") {
      const x = despesas.find((y) => y.id === m.ref.id)!;
      await repos.despesas.update(x.id, { conciliado: valor, historico: [...x.historico, { em: agora(), texto: valor ? "Conciliada com o extrato" : "Conciliação desfeita" }] });
      return;
    }
    const recId = m.ref.recebimentoId;
    const p = pagamentos.find((y) => y.id === m.ref.id)!;
    await repos.pagamentos.update(p.id, { recebimentos: p.recebimentos.map((r) => (r.id === recId ? { ...r, conciliado: valor } : r)), historico: [...p.historico, { em: agora(), texto: valor ? "Recebimento conciliado com o extrato" : "Conciliação desfeita" }] });
  };
  const colunas: Coluna<Movimento>[] = [
    ...(conciliar ? [{
      id: "conc", header: "Conciliado", enableSorting: false,
      cell: ({ row }) => {
        const m = row.original;
        const pode = podeRegistrar && (m.ref.tipo === "despesa" || !!(m.ref as { recebimentoId?: string }).recebimentoId);
        return <input type="checkbox" className="size-[18px]" aria-label={`Conciliar ${m.descricao}`} disabled={!pode} checked={m.conciliado} onClick={(e) => e.stopPropagation()} onChange={(e) => void alternar(m, e.target.checked)} />;
      },
    } as Coluna<Movimento>] : []),
    { accessorKey: "data", header: "Data", cell: ({ row }) => formatarData(row.original.data) },
    { accessorKey: "descricao", header: "Descrição", cell: ({ row }) => <span className="block max-w-72 truncate">{row.original.descricao}</span> },
    { accessorKey: "categoria", header: "Categoria", meta: { media: true } },
    { id: "entrada", header: "Entrada", accessorFn: (m) => (m.tipo === "entrada" ? m.valor : 0), cell: ({ row }) => (row.original.tipo === "entrada" ? <span className="text-ok">{formatarBRL(row.original.valor)}</span> : ""), meta: { direita: true } },
    { id: "saida", header: "Saída", accessorFn: (m) => (m.tipo === "saida" ? m.valor : 0), cell: ({ row }) => (row.original.tipo === "saida" ? formatarBRL(row.original.valor) : ""), meta: { direita: true } },
    ...(!conciliar ? [{ id: "conc2", header: "Conciliação", accessorFn: (m: Movimento) => (m.conciliado ? "Conciliado" : "Pendente"), cell: ({ row }: { row: { original: Movimento } }) => <StatusBadge texto={row.original.conciliado ? "Conciliado" : "Pendente"} tom={row.original.conciliado ? "ok" : "neutro"} />, meta: { secundaria: true } } as Coluna<Movimento>] : []),
  ];
  const conc = movs.filter((m) => m.conciliado);
  const pend = movs.filter((m) => !m.conciliado);
  const liquido = (l: Movimento[]) => l.reduce((s, m) => s + (m.tipo === "entrada" ? m.valor : -m.valor), 0);
  return (
    <>
      {conciliar ? (
        <p className="text-sm text-muted-foreground">Confira cada movimento com o extrato do banco e marque-o. Conciliados: <strong className="font-medium text-foreground">{conc.length}</strong> ({formatarBRL(liquido(conc))} líquido). Pendentes: <strong className="font-medium text-foreground">{pend.length}</strong> ({formatarBRL(liquido(pend))}). Estornos são conferidos pelo pagamento de origem.</p>
      ) : (
        <p className="text-sm text-muted-foreground">Livro de caixa: só o que entrou ou saiu de fato. Entradas vêm dos recebimentos das vendas; saídas, de contas pagas, taxas e estornos. Total no livro: {formatarBRL(movs.filter((m) => m.tipo === "entrada").reduce((s, m) => s + m.valor, 0))} de entradas e {formatarBRL(movs.filter((m) => m.tipo === "saida").reduce((s, m) => s + m.valor, 0))} de saídas.</p>
      )}
      <DataTable
        colunas={colunas} dados={movs} tamanho={20} busca={(m) => `${m.descricao} ${m.categoria}`} aoAbrir={conciliar ? undefined : (m) => router.push(m.href)}
        filtros={[
          { rotulo: "Tipo", opcoes: { entrada: "Entrada", saida: "Saída" }, valor: (m) => m.tipo },
          { rotulo: "Origem", opcoes: { recebimento: "Recebimento", taxa: "Taxa", estorno: "Estorno", despesa: "Conta paga" }, valor: (m) => m.origem },
          ...(conciliar ? [{ rotulo: "Conciliação", opcoes: ["Pendente", "Conciliado"], valor: (m: Movimento) => (m.conciliado ? "Conciliado" : "Pendente") }] : []),
        ]}
        vazio={<EmptyState titulo="Nenhum movimento de caixa" descricao="Registre recebimentos nas vendas e pagamentos em Contas a pagar." />}
      />
    </>
  );
}

function Conteudo() {
  const dados = useDados();
  const usuario = useUsuarioAtual();
  const q = useSearchParams();
  const router = useRouter();
  if (!dados.pronto) return <LoadingState />;
  const aba = (ABAS.some((a) => a.id === q.get("aba")) ? q.get("aba") : "visao") as Aba;
  if (!pode(usuario, "financeiro.ver")) return <EmptyState titulo="Acesso restrito" descricao="O financeiro é visível para administradores e gestores." />;
  const podeRegistrar = pode(usuario, "financeiro.registrar");
  return (
    <>
      <PageHeader titulo="Financeiro" subtitulo="Caixa, contas a receber e a pagar e resultado. Não substitui contabilidade nem emissão fiscal." />
      <Abas ativa={aba} aoMudar={(a) => router.replace(`/financeiro?aba=${a}`)} abas={ABAS} />
      {aba === "visao" && <VisaoGeral />}
      {aba === "receber" && <Receber podeRegistrar={podeRegistrar} />}
      {aba === "pagar" && <Pagar podeRegistrar={podeRegistrar} />}
      {aba === "fluxo" && <PainelRelatorio id="fluxo" />}
      {aba === "lancamentos" && <Lancamentos podeRegistrar={podeRegistrar} />}
      {aba === "conciliacao" && <Lancamentos conciliar podeRegistrar={podeRegistrar} />}
      {aba === "resultados" && <PainelRelatorio id="gerencial" />}
    </>
  );
}

export default function FinanceiroPage() {
  return <Suspense fallback={<LoadingState />}><Conteudo /></Suspense>;
}
