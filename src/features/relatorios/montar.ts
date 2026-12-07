// Relatórios como funções puras dos dados: a tela, o documento impresso, o PDF, o CSV e o XLSX
// saem do mesmo objeto, então os números são sempre os mesmos.
import { custoEstimado, custoTotal, custosRealizados, descontoTotal, noPeriodo, resumoFinanceiro, totalFinal, totalItem, vendaContada, type Periodo } from "@/lib/calc";
import { contasAReceber, despesaAberta, faixasAtraso, fluxoDeCaixa, movimentos, resultadoOperacional, serieMensal, sinal, situacaoDespesa } from "@/lib/financeiro";
import { diasEntre, formatarBRL, formatarData, inicioDoMes, mesCurto, somarDias, somarMeses } from "@/lib/format";
import type { Dados } from "@/services/repository";
import { CATEGORIAS_EDITORIAIS, FORMATOS, STATUS_COMPROMISSO, STATUS_EMPREITADA, STATUS_PUBLICACAO, STATUS_VENDA, TIPOS_COMPROMISSO, type Config } from "@/types/domain";

export type Celula = string | number;

export interface TabelaRel {
  titulo: string;
  colunas: string[];
  /** Colunas de dinheiro guardam centavos (número): a tela formata, o XLSX exporta como número. */
  linhas: Celula[][];
  moeda?: number[];
  direita?: number[];
  total?: Celula[];
  barras?: { rotulo: string; valor: number; texto: string }[];
}

export interface Relatorio {
  titulo: string;
  resumo: { rotulo: string; valor: string; ajuda?: string }[];
  blocos: TabelaRel[];
  nota?: string;
}

export interface FiltrosRel {
  periodo: Periodo;
  categoria: string;
  responsavel: string;
  clienteId: string;
  forma: string;
}

export const RELATORIOS = [
  { id: "vendas", nome: "Vendas", grupo: "Comercial" },
  { id: "produtos", nome: "Produtos e categorias", grupo: "Comercial" },
  { id: "clientes", nome: "Clientes", grupo: "Comercial" },
  { id: "vendedores", nome: "Comissões por vendedor", grupo: "Comercial" },
  { id: "rentabilidade", nome: "Rentabilidade", grupo: "Comercial" },
  { id: "receitas", nome: "Receitas", grupo: "Financeiro" },
  { id: "receber", nome: "Contas a receber", grupo: "Financeiro" },
  { id: "despesas", nome: "Despesas", grupo: "Financeiro" },
  { id: "pagar", nome: "Contas a pagar", grupo: "Financeiro" },
  { id: "fluxo", nome: "Fluxo de caixa", grupo: "Financeiro" },
  { id: "inadimplencia", nome: "Inadimplência", grupo: "Financeiro" },
  { id: "gerencial", nome: "Relatório gerencial", grupo: "Financeiro" },
  { id: "empreitadas", nome: "Empreitadas", grupo: "Operação" },
  { id: "visitas", nome: "Visitas", grupo: "Operação" },
  { id: "marketing", nome: "Marketing", grupo: "Operação" },
] as const;
export type IdRelatorio = (typeof RELATORIOS)[number]["id"];

const soma = <T,>(l: T[], f: (x: T) => number) => l.reduce((s, x) => s + f(x), 0);

function agrupar<T>(itens: T[], chave: (t: T) => string, valor: (t: T) => number): [string, number][] {
  const m = new Map<string, number>();
  for (const i of itens) m.set(chave(i), (m.get(chave(i)) ?? 0) + valor(i));
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}
const barrasMoeda = (g: [string, number][]) => g.map(([rotulo, valor]) => ({ rotulo, valor, texto: formatarBRL(valor) }));
const pct = (parte: number, todo: number) => (todo ? `${((parte / todo) * 100).toFixed(1).replace(".", ",")}%` : "—");
const variacao = (atual: number, antes: number) => (antes ? `${atual >= antes ? "+" : ""}${(((atual - antes) / Math.abs(antes)) * 100).toFixed(1).replace(".", ",")}%` : "—");

export function periodoAnterior(p: Periodo): Periodo {
  const dias = diasEntre(p.de, p.ate) + 1;
  return { de: somarDias(p.de, -dias), ate: somarDias(p.de, -1) };
}

export function montarRelatorio(id: IdRelatorio, dados: Dados, cfg: Config, f: FiltrosRel, dia: string): Relatorio {
  const { periodo: p } = f;
  const nomeRel = RELATORIOS.find((r) => r.id === id)!.nome;
  const titulo = nomeRel.startsWith("Relatório") ? nomeRel : `Relatório de ${nomeRel.toLowerCase()}`;
  const nome = (cid?: string) => dados.clientes.find((c) => c.id === cid)?.nome ?? "—";
  const codigo = (vid?: string) => dados.vendas.find((v) => v.id === vid)?.codigo ?? "—";
  const passa = (r: { responsavel?: string; clienteId?: string }) => (!f.responsavel || r.responsavel === f.responsavel) && (!f.clienteId || r.clienteId === f.clienteId);
  const vendas = dados.vendas.filter((v) => passa(v) && (!f.categoria || v.itens.some((i) => i.categoria === f.categoria)));
  const contadas = vendas.filter(vendaContada);
  const doPeriodo = contadas.filter((v) => noPeriodo(v.data, p));
  const idsFiltrados = new Set(vendas.map((v) => v.id));
  const pagamentos = dados.pagamentos.filter((x) => idsFiltrados.has(x.vendaId));
  const movs = movimentos(dados.vendas, dados.pagamentos, dados.despesas);
  const base = { saldoInicial: cfg.saldoInicial, saldoInicialEm: cfg.saldoInicialEm };
  const formasDe = (vid: string) => [...new Set(dados.pagamentos.filter((x) => x.vendaId === vid).map((x) => x.forma))].join(", ") || "—";
  const itensFiltrados = (v: (typeof vendas)[number]) => v.itens.filter((i) => !f.categoria || i.categoria === f.categoria);

  if (id === "vendas") {
    const linhas = doPeriodo.map((v) => {
      const r = resumoFinanceiro(v, dados.pagamentos, dia);
      return [v.codigo, formatarData(v.data), nome(v.clienteId), v.responsavel, v.empresa ?? "TCH Experiência", [...new Set(v.itens.map((i) => i.categoria))].join(", "), totalFinal(v), descontoTotal(v.itens), r.recebido, r.saldo, STATUS_VENDA[v.status], formasDe(v.id)] as Celula[];
    }).filter((l) => !f.forma || String(l[11]).includes(f.forma));
    const canceladas = vendas.filter((v) => v.status === "cancelada" && noPeriodo(v.data, p));
    const totalLiq = soma(linhas, (l) => l[6] as number);
    return {
      titulo,
      resumo: [
        { rotulo: "Valor líquido vendido", valor: formatarBRL(totalLiq), ajuda: "Vendas confirmadas, em produção, prontas ou entregues, pela data da venda, já com descontos." },
        { rotulo: "Vendas", valor: String(linhas.length) },
        { rotulo: "Ticket médio", valor: linhas.length ? formatarBRL(Math.round(totalLiq / linhas.length)) : "—" },
        { rotulo: "Saldo pendente", valor: formatarBRL(soma(linhas, (l) => l[9] as number)) },
      ],
      blocos: [
        {
          titulo: "Vendas do período", colunas: ["Venda", "Data", "Cliente", "Vendedor", "Empresa", "Categorias", "Valor", "Desconto", "Recebido", "Saldo", "Situação", "Pagamento"],
          linhas, moeda: [6, 7, 8, 9], total: ["Total", "", "", "", "", "", totalLiq, soma(linhas, (l) => l[7] as number), soma(linhas, (l) => l[8] as number), soma(linhas, (l) => l[9] as number), "", ""],
        },
        { titulo: "Canceladas no período (fora dos totais)", colunas: ["Venda", "Data", "Cliente", "Valor"], linhas: canceladas.map((v) => [v.codigo, formatarData(v.data), nome(v.clienteId), totalFinal(v)]), moeda: [3] },
      ],
    };
  }

  if (id === "produtos") {
    const itens = doPeriodo.flatMap(itensFiltrados);
    const porCat = agrupar(itens, (i) => i.categoria, totalItem);
    const porProd = new Map<string, { q: number; v: number; c: string }>();
    for (const i of itens) { const a = porProd.get(i.descricao) ?? { q: 0, v: 0, c: i.categoria }; porProd.set(i.descricao, { q: a.q + i.quantidade, v: a.v + totalItem(i), c: i.categoria }); }
    const total = soma(itens, totalItem);
    return {
      titulo,
      resumo: [{ rotulo: "Vendido em itens", valor: formatarBRL(total) }, { rotulo: "Categorias", valor: String(porCat.length) }, { rotulo: "Produtos diferentes", valor: String(porProd.size) }],
      blocos: [
        { titulo: "Por categoria", colunas: ["Categoria", "Valor", "Participação"], linhas: porCat.map(([c, v]) => [c, v, pct(v, total)]), moeda: [1], direita: [2], barras: barrasMoeda(porCat), total: ["Total", total, "100%"] },
        { titulo: "Por produto ou serviço", colunas: ["Produto", "Categoria", "Quantidade", "Valor"], linhas: [...porProd.entries()].sort((a, b) => b[1].v - a[1].v).map(([n, x]) => [n, x.c, String(x.q).replace(".", ","), x.v]), moeda: [3], direita: [2] },
      ],
    };
  }

  if (id === "clientes") {
    const porCliente = new Map<string, { n: number; total: number; recebido: number; saldo: number }>();
    for (const v of doPeriodo) {
      const r = resumoFinanceiro(v, dados.pagamentos, dia);
      const a = porCliente.get(v.clienteId) ?? { n: 0, total: 0, recebido: 0, saldo: 0 };
      porCliente.set(v.clienteId, { n: a.n + 1, total: a.total + r.contratado, recebido: a.recebido + r.recebido, saldo: a.saldo + r.saldo });
    }
    const linhas = [...porCliente.entries()].sort((a, b) => b[1].total - a[1].total).map(([c, x]) => [nome(c), String(x.n), x.total, x.recebido, x.saldo] as Celula[]);
    return {
      titulo,
      resumo: [{ rotulo: "Clientes com compra", valor: String(linhas.length) }, { rotulo: "Total vendido", valor: formatarBRL(soma(linhas, (l) => l[2] as number)) }],
      blocos: [{ titulo: "Clientes", colunas: ["Cliente", "Vendas", "Total", "Recebido", "Saldo"], linhas, moeda: [2, 3, 4], direita: [1], barras: barrasMoeda(linhas.map((l) => [String(l[0]), l[2] as number])), total: ["Total", String(soma(linhas, (l) => Number(l[1]))), soma(linhas, (l) => l[2] as number), soma(linhas, (l) => l[3] as number), soma(linhas, (l) => l[4] as number)] }],
    };
  }

  if (id === "vendedores") {
    // Comissão real de cada venda (Vendedores › Comissões), pela data da venda.
    const vendedor = (vid?: string) => dados.vendedores.find((x) => x.id === vid);
    const porVend = new Map<string, { nome: string; empresa: string; n: number; total: number; comissao: number; paga: number }>();
    for (const v of doPeriodo) {
      const x = vendedor(v.vendedorId);
      const k = x?.id ?? "";
      const a = porVend.get(k) ?? { nome: x?.nome ?? "Sem vendedor", empresa: x?.empresa ?? "—", n: 0, total: 0, comissao: 0, paga: 0 };
      const c = v.comissao?.valor ?? 0;
      porVend.set(k, { ...a, n: a.n + 1, total: a.total + totalFinal(v), comissao: a.comissao + c, paga: a.paga + (v.comissao?.paga ? c : 0) });
    }
    const linhas = [...porVend.values()].sort((a, b) => b.comissao - a.comissao || b.total - a.total)
      .map((x) => [x.nome, x.empresa, String(x.n), x.total, x.comissao, x.paga, x.comissao - x.paga] as Celula[]);
    const detalhe = [...doPeriodo].sort((a, b) => (a.data < b.data ? -1 : 1)).map((v) => {
      const c = v.comissao?.valor ?? 0;
      const total = totalFinal(v);
      const situacao = !v.vendedorId ? "Sem vendedor" : !c ? "Sem comissão" : v.comissao!.paga ? `Paga${v.comissao!.pagaEm ? ` em ${formatarData(v.comissao!.pagaEm)}` : ""}` : "A pagar";
      return [v.codigo, formatarData(v.data), nome(v.clienteId), vendedor(v.vendedorId)?.nome ?? "—", total, c, pct(c, total), situacao] as Celula[];
    });
    const tot = (i: number) => soma(linhas, (l) => l[i] as number);
    const semVendedor = doPeriodo.filter((v) => !v.vendedorId).length;
    return {
      titulo: "Relatório de comissões por vendedor",
      resumo: [
        { rotulo: "Total vendido", valor: formatarBRL(tot(3)), ajuda: "Vendas confirmadas, em produção, prontas ou entregues, pela data da venda." },
        { rotulo: "Comissões", valor: formatarBRL(tot(4)) },
        { rotulo: "Já pagas", valor: formatarBRL(tot(5)) },
        { rotulo: "A pagar", valor: formatarBRL(tot(6)) },
        { rotulo: "Vendas sem vendedor", valor: String(semVendedor) },
      ],
      blocos: [
        { titulo: "Comissões por vendedor", colunas: ["Vendedor", "Empresa", "Vendas", "Total vendido", "Comissão", "Paga", "A pagar"], linhas, moeda: [3, 4, 5, 6], direita: [2],
          barras: barrasMoeda(linhas.filter((l) => (l[4] as number) > 0).map((l) => [String(l[0]), l[4] as number])),
          total: ["Total", "", String(soma(linhas, (l) => Number(l[2]))), tot(3), tot(4), tot(5), tot(6)] },
        { titulo: "Vendas do período", colunas: ["Venda", "Data", "Cliente", "Vendedor", "Total", "Comissão", "%", "Situação"], linhas: detalhe, moeda: [4, 5], direita: [6] },
      ],
      nota: semVendedor ? `${semVendedor} venda(s) sem vendedor no período: informe em Vendedores › Comissões para entrarem no cálculo.` : "Comissão informada em cada venda, em Vendedores › Comissões.",
    };
  }

  if (id === "rentabilidade") {
    // Só entra venda com custo informado em todos os itens: margem com custo parcial seria enganosa.
    const comCusto = doPeriodo.filter((v) => v.itens.length && v.itens.every((i) => (i.custoEstimado ?? 0) > 0));
    const linhas = comCusto.map((v) => { const receita = totalFinal(v); const custo = custoEstimado(v.itens); return [v.codigo, nome(v.clienteId), receita, custo, receita - custo, pct(receita - custo, receita)] as Celula[]; });
    const obras = dados.empreitadas.filter((e) => passa(e) && custoTotal(custosRealizados(e, dados.despesas)) > 0 && (noPeriodo(e.inicioReal, p) || noPeriodo(e.fimReal, p) || noPeriodo(e.inicioPrevisto, p)));
    const receita = soma(linhas, (l) => l[2] as number);
    const custo = soma(linhas, (l) => l[3] as number);
    return {
      titulo,
      resumo: [{ rotulo: "Vendas com custo informado", valor: `${comCusto.length} de ${doPeriodo.length}` }, { rotulo: "Margem bruta", valor: linhas.length ? formatarBRL(receita - custo) : "—" }, { rotulo: "Margem %", valor: pct(receita - custo, receita) }],
      blocos: [
        { titulo: "Margem por venda", colunas: ["Venda", "Cliente", "Receita líquida", "Custo estimado", "Margem", "Margem %"], linhas, moeda: [2, 3, 4], direita: [5], total: linhas.length ? ["Total", "", receita, custo, receita - custo, pct(receita - custo, receita)] : undefined },
        { titulo: "Margem por empreitada (custo realizado)", colunas: ["Empreitada", "Contratado", "Custo realizado", "Margem"], linhas: obras.map((e) => [`${e.codigo} ${e.titulo}`, e.valorContratado, custoTotal(custosRealizados(e, dados.despesas)), e.valorContratado - custoTotal(custosRealizados(e, dados.despesas))]), moeda: [1, 2, 3] },
      ],
      nota: comCusto.length < doPeriodo.length ? "Vendas sem custo estimado em todos os itens ficam fora: informe o custo em cada item para incluí-las." : undefined,
    };
  }

  if (id === "receitas") {
    const recs = pagamentos.flatMap((x) => x.recebimentos.filter((r) => noPeriodo(r.em, p) && (!f.forma || (r.forma ?? x.forma) === f.forma)).map((r) => ({ x, r })));
    const linhas = recs.sort((a, b) => a.r.em.localeCompare(b.r.em)).map(({ x, r }) => {
      const v = dados.vendas.find((y) => y.id === x.vendaId);
      return [formatarData(r.em), codigo(x.vendaId), nome(v?.clienteId), r.forma ?? x.forma, r.valor, r.taxa, r.valor - r.taxa] as Celula[];
    });
    const estornos = pagamentos.filter((x) => x.estornado && noPeriodo(x.estornadoEm, p));
    const porForma = agrupar(recs, ({ x, r }) => r.forma ?? x.forma, ({ r }) => r.valor);
    const porCat = agrupar(doPeriodo.flatMap(itensFiltrados), (i) => i.categoria, totalItem);
    const bruto = soma(linhas, (l) => l[4] as number);
    const taxas = soma(linhas, (l) => l[5] as number);
    const estornado = soma(estornos, (x) => x.valorRecebido);
    return {
      titulo,
      resumo: [
        { rotulo: "Recebido bruto", valor: formatarBRL(bruto), ajuda: "Soma de cada recebimento pela data em que entrou." },
        { rotulo: "Taxas", valor: formatarBRL(taxas) },
        { rotulo: "Estornos", valor: formatarBRL(estornado) },
        { rotulo: "Recebido líquido", valor: formatarBRL(bruto - taxas - estornado), ajuda: "Bruto menos taxas e estornos do período." },
      ],
      blocos: [
        { titulo: "Recebimentos", colunas: ["Data", "Venda", "Cliente", "Forma", "Bruto", "Taxa", "Líquido"], linhas, moeda: [4, 5, 6], total: ["Total", "", "", "", bruto, taxas, bruto - taxas] },
        { titulo: "Por forma de pagamento", colunas: ["Forma", "Bruto"], linhas: porForma, moeda: [1], barras: barrasMoeda(porForma) },
        { titulo: "Receitas por categoria (vendas do período)", colunas: ["Categoria", "Valor"], linhas: porCat, moeda: [1], barras: barrasMoeda(porCat) },
        { titulo: "Estornos", colunas: ["Data", "Venda", "Valor"], linhas: estornos.map((x) => [formatarData(x.estornadoEm), codigo(x.vendaId), x.valorRecebido]), moeda: [2] },
      ],
    };
  }

  const despesas = dados.despesas.filter((d) => !d.cancelada && (!f.categoria || d.categoria === f.categoria) && (!f.responsavel || d.responsavel === f.responsavel) && (!f.forma || d.forma === f.forma));

  if (id === "despesas") {
    const lista = despesas.filter((d) => noPeriodo(d.competencia, p));
    const porCat = agrupar(lista, (d) => d.categoria, (d) => d.valor);
    const total = soma(lista, (d) => d.valor);
    return {
      titulo,
      resumo: [
        { rotulo: "Despesas do período", valor: formatarBRL(total), ajuda: "Pela competência: o mês a que a despesa pertence, paga ou não." },
        { rotulo: "Já pagas", valor: formatarBRL(soma(lista, (d) => d.valorPago)) },
        { rotulo: "A pagar", valor: formatarBRL(soma(lista, despesaAberta)) },
      ],
      blocos: [
        { titulo: "Por categoria", colunas: ["Categoria", "Valor", "Participação"], linhas: porCat.map(([c, v]) => [c, v, pct(v, total)]), moeda: [1], direita: [2], barras: barrasMoeda(porCat), total: ["Total", total, "100%"] },
        { titulo: "Lançamentos", colunas: ["Conta", "Descrição", "Fornecedor", "Categoria", "Competência", "Valor", "Situação"], linhas: lista.map((d) => [d.codigo, d.descricao, d.fornecedor ?? "—", d.categoria, formatarData(d.competencia), d.valor, situacaoDespesa(d, dia).texto]), moeda: [5] },
      ],
    };
  }

  if (id === "pagar") {
    const lista = despesas.filter((d) => noPeriodo(d.vencimento, p)).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
    const linhas = lista.map((d) => [d.fornecedor ?? "—", d.categoria, d.descricao, formatarData(d.competencia), formatarData(d.vencimento), d.valor, situacaoDespesa(d, dia).texto, d.pagoEm ? `${formatarBRL(d.valorPago)} em ${formatarData(d.pagoEm)}` : "—"] as Celula[]);
    return {
      titulo,
      resumo: [
        { rotulo: "Vencendo no período", valor: formatarBRL(soma(lista, (d) => d.valor)) },
        { rotulo: "Pago", valor: formatarBRL(soma(lista, (d) => d.valorPago)) },
        { rotulo: "Em aberto", valor: formatarBRL(soma(lista, despesaAberta)) },
        { rotulo: "Vencidas", valor: formatarBRL(soma(lista.filter((d) => d.vencimento < dia), despesaAberta)) },
      ],
      blocos: [{ titulo: "Contas a pagar", colunas: ["Fornecedor", "Categoria", "Descrição", "Competência", "Vencimento", "Valor", "Situação", "Pagamento realizado"], linhas, moeda: [5], total: ["Total", "", "", "", "", soma(lista, (d) => d.valor), "", ""] }],
    };
  }

  const abertas = contasAReceber(dados.vendas, dados.pagamentos, dia).filter((a) => passa(a.venda) && (!f.forma || a.pagamento.forma === f.forma));

  if (id === "receber") {
    const lista = abertas.filter((a) => a.aberto > 0 && noPeriodo(a.pagamento.vencimento, p));
    const linhas = lista.map((a) => [nome(a.venda.clienteId), a.venda.codigo, a.numero, formatarData(a.pagamento.vencimento), a.original, a.recebido, a.aberto, a.diasAtraso ? String(a.diasAtraso) : "—", a.diasAtraso ? "Vencida" : a.recebido ? "Parcial" : "A receber"] as Celula[]);
    return {
      titulo,
      resumo: [
        { rotulo: "A receber no período", valor: formatarBRL(soma(lista, (a) => a.aberto)), ajuda: "Parcelas em aberto de vendas confirmadas com vencimento no período." },
        { rotulo: "Parcelas", valor: String(lista.length) },
        { rotulo: "Já vencidas", valor: formatarBRL(soma(lista.filter((a) => a.diasAtraso > 0), (a) => a.aberto)) },
      ],
      blocos: [{ titulo: "Parcelas em aberto", colunas: ["Cliente", "Venda", "Parcela", "Vencimento", "Valor original", "Recebido", "Em aberto", "Dias de atraso", "Situação"], linhas, moeda: [4, 5, 6], direita: [7], total: ["Total", "", "", "", soma(lista, (a) => a.original), soma(lista, (a) => a.recebido), soma(lista, (a) => a.aberto), "", ""] }],
    };
  }

  if (id === "inadimplencia") {
    const vencidas = abertas.filter((a) => a.aberto > 0 && a.diasAtraso > 0);
    const carteira = soma(abertas, (a) => a.aberto);
    const total = soma(vencidas, (a) => a.aberto);
    const faixas = faixasAtraso(vencidas);
    return {
      titulo,
      resumo: [
        { rotulo: "Total vencido", valor: formatarBRL(total), ajuda: "Situação na data de hoje, independente do período." },
        { rotulo: "Parcelas vencidas", valor: String(vencidas.length) },
        { rotulo: "Da carteira a receber", valor: pct(total, carteira) },
        { rotulo: "Clientes", valor: String(new Set(vencidas.map((a) => a.venda.clienteId)).size) },
      ],
      blocos: [
        { titulo: "Por faixa de atraso", colunas: ["Faixa", "Parcelas", "Valor"], linhas: faixas.map((x) => [x.rotulo, String(x.quantidade), x.valor]), moeda: [2], direita: [1], barras: barrasMoeda(faixas.map((x) => [x.rotulo, x.valor])) },
        { titulo: "Parcelas vencidas", colunas: ["Cliente", "Venda", "Parcela", "Vencimento", "Em aberto", "Dias de atraso"], linhas: vencidas.sort((a, b) => b.diasAtraso - a.diasAtraso).map((a) => [nome(a.venda.clienteId), a.venda.codigo, a.numero, formatarData(a.pagamento.vencimento), a.aberto, String(a.diasAtraso)]), moeda: [4], direita: [5] },
      ],
    };
  }

  if (id === "fluxo") {
    const cx = fluxoDeCaixa(movs, abertas, despesas, base, p);
    let saldo = cx.saldoInicial;
    const doPer = movs.filter((m) => noPeriodo(m.data, p) && (!base.saldoInicialEm || m.data >= base.saldoInicialEm));
    const linhas = doPer.map((m) => { saldo += sinal(m); return [formatarData(m.data), m.descricao, m.categoria, m.tipo === "entrada" ? m.valor : "", m.tipo === "saida" ? m.valor : "", saldo] as Celula[]; });
    const previstos = [
      ...abertas.filter((a) => a.aberto > 0 && noPeriodo(a.pagamento.vencimento, p)).map((a) => ({ data: a.pagamento.vencimento, l: [`Parcela ${a.numero} · ${a.venda.codigo}`, "Entrada prevista", a.aberto] })),
      ...despesas.filter((d) => despesaAberta(d) > 0 && noPeriodo(d.vencimento, p)).map((d) => ({ data: d.vencimento, l: [`${d.codigo} · ${d.descricao}`, "Saída prevista", despesaAberta(d)] })),
    ].sort((a, b) => a.data.localeCompare(b.data)).map((x) => [formatarData(x.data), ...x.l] as Celula[]);
    return {
      titulo,
      resumo: [
        { rotulo: "Saldo inicial", valor: formatarBRL(cx.saldoInicial) },
        { rotulo: "Entradas confirmadas", valor: formatarBRL(cx.entradas) },
        { rotulo: "Saídas confirmadas", valor: formatarBRL(cx.saidas) },
        { rotulo: "Saldo final", valor: formatarBRL(cx.saldoFinal), ajuda: "Saldo inicial + entradas − saídas efetivas." },
        { rotulo: "Entradas previstas", valor: formatarBRL(cx.entradasPrevistas) },
        { rotulo: "Saídas previstas", valor: formatarBRL(cx.saidasPrevistas) },
        { rotulo: "Projeção (estimativa)", valor: formatarBRL(cx.projecao), ajuda: "Estimativa: saldo final + o que vence no período e ainda não foi pago ou recebido. Não é saldo confirmado." },
      ],
      blocos: [
        { titulo: "Movimentos confirmados", colunas: ["Data", "Descrição", "Categoria", "Entrada", "Saída", "Saldo"], linhas, moeda: [3, 4, 5], total: ["Total", "", "", cx.entradas, cx.saidas, cx.saldoFinal] },
        { titulo: "Previstos no período (estimativa)", colunas: ["Vencimento", "Descrição", "Tipo", "Valor"], linhas: previstos, moeda: [3] },
      ],
      nota: cfg.saldoInicial === 0 && !cfg.saldoInicialEm ? "Saldo inicial não configurado: o caixa parte de zero. Defina em Configurações > Financeiro." : undefined,
    };
  }

  if (id === "gerencial") {
    const res = resultadoOperacional(contadas, despesas, movs, p);
    const ant = periodoAnterior(p);
    const resAnt = resultadoOperacional(contadas, despesas, movs, ant);
    const cx = fluxoDeCaixa(movs, abertas, despesas, base, p);
    const cxAnt = fluxoDeCaixa(movs, abertas, despesas, base, ant);
    const meses = Array.from({ length: 6 }, (_, k) => somarMeses(inicioDoMes(p.ate), k - 5));
    const serie = serieMensal(movs, base, meses);
    const vencido = soma(abertas.filter((a) => a.diasAtraso > 0), (a) => a.aberto);
    return {
      titulo,
      resumo: [
        { rotulo: "Vendas (líquido)", valor: formatarBRL(res.receitaLiquida) },
        { rotulo: "Entradas de caixa", valor: formatarBRL(cx.entradas) },
        { rotulo: "Saídas de caixa", valor: formatarBRL(cx.saidas) },
        { rotulo: "Saldo de caixa", valor: formatarBRL(cx.saldoFinal) },
        { rotulo: "Resultado operacional", valor: formatarBRL(res.resultado), ajuda: "Competência: vendas do período − despesas da competência − taxas. Não é caixa." },
        { rotulo: "A receber", valor: formatarBRL(soma(abertas, (a) => a.aberto)) },
        { rotulo: "Vencido", valor: formatarBRL(vencido) },
        { rotulo: "Despesas a pagar", valor: formatarBRL(soma(despesas, despesaAberta)) },
      ],
      blocos: [
        {
          titulo: "Comparação com o período anterior", colunas: ["Indicador", "Período", "Anterior", "Variação"],
          linhas: [
            ["Vendas (líquido)", res.receitaLiquida, resAnt.receitaLiquida, variacao(res.receitaLiquida, resAnt.receitaLiquida)],
            ["Entradas de caixa", cx.entradas, cxAnt.entradas, variacao(cx.entradas, cxAnt.entradas)],
            ["Despesas (competência)", res.despesas, resAnt.despesas, variacao(res.despesas, resAnt.despesas)],
            ["Resultado operacional", res.resultado, resAnt.resultado, variacao(res.resultado, resAnt.resultado)],
          ],
          moeda: [1, 2], direita: [3],
        },
        { titulo: "Evolução mensal do caixa", colunas: ["Mês", "Entradas", "Saídas", "Saldo no fim do mês"], linhas: serie.map((s) => [`${mesCurto(s.mes)}/${s.mes.slice(0, 4)}`, s.entradas, s.saidas, s.saldo]), moeda: [1, 2, 3] },
        { titulo: "Resultado operacional", colunas: ["Linha", "Valor"], linhas: [["Receita bruta", res.receitaBruta], ["(−) Descontos", res.descontos], ["(=) Receita líquida", res.receitaLiquida], ["(−) Despesas", res.despesas], ["(−) Taxas de pagamento", res.taxas], ["(=) Resultado", res.resultado]], moeda: [1] },
        { titulo: "Vendas por categoria", colunas: ["Categoria", "Valor"], linhas: agrupar(doPeriodo.flatMap(itensFiltrados), (i) => i.categoria, totalItem), moeda: [1] },
        { titulo: "Despesas por categoria", colunas: ["Categoria", "Valor"], linhas: res.despesasPorCategoria, moeda: [1] },
        { titulo: "Inadimplência por faixa", colunas: ["Faixa", "Parcelas", "Valor"], linhas: faixasAtraso(abertas).map((x) => [x.rotulo, String(x.quantidade), x.valor]), moeda: [2], direita: [1] },
      ],
    };
  }

  if (id === "empreitadas") {
    const obras = dados.empreitadas.filter((e) => passa(e) && (noPeriodo(e.inicioPrevisto, p) || noPeriodo(e.fimReal, p) || noPeriodo(e.inicioReal, p)));
    const atrasadas = obras.filter((e) => e.fimPrevisto && e.fimPrevisto < dia && e.status !== "concluida" && e.status !== "cancelada");
    return {
      titulo,
      resumo: [
        { rotulo: "Concluídas", valor: String(obras.filter((e) => e.status === "concluida").length) },
        { rotulo: "Pendentes", valor: String(obras.filter((e) => e.status !== "concluida" && e.status !== "cancelada").length) },
        { rotulo: "Atrasadas", valor: String(atrasadas.length) },
        { rotulo: "Receita contratada", valor: formatarBRL(soma(obras, (e) => e.valorContratado)) },
      ],
      blocos: [{
        titulo: "Receita, custos e margem por empreitada", colunas: ["Empreitada", "Situação", "Receita", "Custo previsto", "Custo realizado", "Margem estimada", "Dias"],
        linhas: obras.map((e) => [`${e.codigo} ${e.titulo}`, STATUS_EMPREITADA[e.status], e.valorContratado, custoTotal(e.previsto), custoTotal(custosRealizados(e, dados.despesas)), e.valorContratado - custoTotal(e.previsto), String(e.dias.length)]),
        moeda: [2, 3, 4, 5], direita: [6],
      }],
    };
  }

  if (id === "visitas") {
    const lista = dados.compromissos.filter((c) => passa(c) && noPeriodo(c.data, p));
    const conta = (s: string) => lista.filter((c) => c.status === s).length;
    return {
      titulo,
      resumo: [{ rotulo: "No período", valor: String(lista.length) }, { rotulo: "Agendadas", valor: String(conta("agendado")) }, { rotulo: "Realizadas", valor: String(conta("concluido")) }, { rotulo: "Canceladas", valor: String(conta("cancelado")) }],
      blocos: [
        { titulo: "Visitas", colunas: ["Data", "Compromisso", "Tipo", "Cliente", "Responsável", "Situação"], linhas: lista.map((c) => [formatarData(c.data), c.titulo, TIPOS_COMPROMISSO[c.tipo], nome(c.clienteId), c.responsavel, STATUS_COMPROMISSO[c.status]]) },
        { titulo: "Por responsável", colunas: ["Responsável", "Visitas"], linhas: agrupar(lista, (c) => c.responsavel, () => 1).map(([c, v]) => [c, String(v)]), direita: [1] },
      ],
    };
  }

  const pubs = dados.publicacoes.filter((x) => passa(x) && noPeriodo(x.data, p));
  const publicadas = pubs.filter((x) => x.status === "publicado").sort((a, b) => `${a.data}${a.hora}`.localeCompare(`${b.data}${b.hora}`));
  // Frequência só sobre o tempo já decorrido: um mês em andamento não dilui as semanas que ainda não chegaram.
  const fim = p.ate < dia ? p.ate : dia;
  const semanas = Math.max(1, (diasEntre(p.de, fim) + 1) / 7);
  const interacoes = (x: (typeof pubs)[number]) => (x.curtidas ?? 0) + (x.comentarios ?? 0) + (x.salvamentos ?? 0) + (x.compartilhamentos ?? 0);
  const comAlcance = publicadas.filter((x) => (x.alcance ?? 0) > 0);
  const alcanceTotal = soma(comAlcance, (x) => x.alcance ?? 0);
  const contatos = (id: string) => dados.tarefas.filter((t) => t.publicacaoId === id).length;
  // Funil: clientes ligados ao post, e as propostas e vendas desses clientes.
  const funil = (id: string) => {
    const clientes = new Set(dados.clientes.filter((c) => c.publicacaoId === id).map((c) => c.id));
    const vendas = dados.vendas.filter((v) => clientes.has(v.clienteId) && vendaContada(v));
    return { leads: clientes.size, propostas: dados.propostas.filter((x) => clientes.has(x.clienteId)).length, vendas: vendas.length, valor: soma(vendas, totalFinal) };
  };
  const funis = publicadas.map((x) => ({ x, ...funil(x.id) }));
  const videos = publicadas.filter((x) => x.duracaoSegundos && x.tempoMedioSegundos);
  const locais = publicadas.filter((x) => x.publicoLocal?.trim());
  const porCat = CATEGORIAS_EDITORIAIS.map((c) => [c, pubs.filter((x) => x.categoria === c).length] as [string, number]).filter(([, v]) => v);
  const porFor = FORMATOS.map((f) => {
    const l = publicadas.filter((x) => x.formato === f);
    const r = l.filter((x) => (x.alcance ?? 0) > 0);
    return [f, l.length, r.length ? Math.round(soma(r, (x) => x.alcance ?? 0) / r.length) : "—", pct(soma(r, interacoes), soma(r, (x) => x.alcance ?? 0)), soma(l, (x) => x.salvamentos ?? 0)] as Celula[];
  }).filter((l) => (l[1] as number) > 0);
  return {
    titulo,
    resumo: [
      { rotulo: "Publicadas", valor: `${publicadas.length} de ${pubs.filter((x) => x.status !== "cancelado").length} planejadas` },
      { rotulo: "Frequência", valor: `${(publicadas.length / semanas).toFixed(1).replace(".", ",")} por semana` },
      { rotulo: "Alcance registrado", valor: alcanceTotal.toLocaleString("pt-BR") },
      { rotulo: "Engajamento médio", valor: pct(soma(comAlcance, interacoes), alcanceTotal) },
      { rotulo: "Seguidores ganhos", valor: soma(publicadas, (x) => x.seguidoresGanhos ?? 0).toLocaleString("pt-BR") },
      { rotulo: "Clientes vindos dos posts", valor: String(soma(funis, (f) => f.leads)) },
      { rotulo: "Vendido a esses clientes", valor: formatarBRL(soma(funis, (f) => f.valor)) },
    ],
    blocos: [
      {
        titulo: "Resultados por publicação",
        colunas: ["Conteúdo", "Formato", "Data", "Visualizações", "Alcance", "Engajamento", "Seguidores", "Contatos"],
        linhas: publicadas.map((x) => [x.titulo, x.formato, formatarData(x.data), x.visualizacoes ?? "—", x.alcance ?? "—", x.alcance ? pct(interacoes(x), x.alcance) : "—", x.seguidoresGanhos ?? "—", contatos(x.id)]),
        direita: [3, 4, 5, 6, 7],
      },
      {
        titulo: "Interações por publicação",
        colunas: ["Conteúdo", "Curtidas", "Comentários", "Salvamentos", "Compartilhamentos"],
        linhas: publicadas.map((x) => [x.titulo, x.curtidas ?? "—", x.comentarios ?? "—", x.salvamentos ?? "—", x.compartilhamentos ?? "—"]),
        direita: [1, 2, 3, 4],
      },
      {
        titulo: "Funil por publicação",
        colunas: ["Conteúdo", "Visitas ao perfil", "Cliques no link", "Conversas", "Clientes", "Propostas", "Vendas", "Valor vendido"],
        linhas: funis.map((f) => [f.x.titulo, f.x.visitasPerfil ?? "—", f.x.cliquesLink ?? "—", f.x.conversas ?? "—", f.leads, f.propostas, f.vendas, f.valor]),
        moeda: [7], direita: [1, 2, 3, 4, 5, 6],
        total: ["Total", soma(funis, (f) => f.x.visitasPerfil ?? 0), soma(funis, (f) => f.x.cliquesLink ?? 0), soma(funis, (f) => f.x.conversas ?? 0), soma(funis, (f) => f.leads), soma(funis, (f) => f.propostas), soma(funis, (f) => f.vendas), soma(funis, (f) => f.valor)],
      },
      ...(videos.length ? [{
        titulo: "Retenção dos vídeos",
        colunas: ["Conteúdo", "Duração", "Tempo médio assistido", "Retenção"],
        linhas: videos.map((x) => [x.titulo, `${x.duracaoSegundos} s`, `${x.tempoMedioSegundos} s`, pct(x.tempoMedioSegundos!, x.duracaoSegundos!)]),
        direita: [1, 2, 3],
      } as TabelaRel] : []),
      ...(locais.length ? [{ titulo: "Público por localização", colunas: ["Conteúdo", "Principais localizações"], linhas: locais.map((x) => [x.titulo, x.publicoLocal!]) } as TabelaRel] : []),
      { titulo: "Média por formato", colunas: ["Formato", "Publicados", "Alcance médio", "Engajamento", "Salvamentos"], linhas: porFor, direita: [1, 2, 3, 4] },
      { titulo: "Por categoria", colunas: ["Categoria", "Conteúdos"], linhas: porCat.map(([c, v]) => [c, v]), direita: [1] },
    ],
    nota: "Engajamento = curtidas + comentários + salvamentos + compartilhamentos, dividido pelo alcance. Contatos = tarefas abertas a partir da publicação. Clientes = cadastrados com \"Veio de qual publicação\"; propostas e vendas são desses clientes. Conversas são registradas à mão na publicação. Números conforme a última leitura dos Insights.",
  };
}

/** Dinheiro em reais; demais números com separador de milhar (14.711). */
export const celulaTexto = (c: Celula, moeda: boolean) => (typeof c === "number" ? (moeda ? formatarBRL(c) : c.toLocaleString("pt-BR")) : String(c));

/** Restringe a tabela principal às colunas escolhidas (a primeira coluna sempre fica). */
export function comColunas(b: TabelaRel, visiveis?: string[]): TabelaRel {
  if (!visiveis) return b;
  const idx = b.colunas.map((c, i) => (i === 0 || visiveis.includes(c) ? i : -1)).filter((i) => i >= 0);
  const mapa = (l: number[] | undefined) => l?.flatMap((i) => (idx.includes(i) ? [idx.indexOf(i)] : []));
  return { ...b, colunas: idx.map((i) => b.colunas[i]), linhas: b.linhas.map((l) => idx.map((i) => l[i])), total: b.total && idx.map((i) => b.total![i]), moeda: mapa(b.moeda), direita: mapa(b.direita) };
}

