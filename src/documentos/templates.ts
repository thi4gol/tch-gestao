// Templates: transformam registros em documentos. Só usam o que está cadastrado; campo vazio não aparece.
import { nomeArquivoProposta } from "@/features/propostas/propostaCalculo";
import { textoCelula } from "./modelo";
import { descontoTotal, emAberto, resumoFinanceiro, subtotal, totalFinal, totalItem, valorRecebido } from "@/lib/calc";
import { formatarBRL, formatarData, formatarDataHora, agora, hoje } from "@/lib/format";
import type { Dados } from "@/services/repository";
import { STATUS_FINANCEIRO, STATUS_VENDA, type Cliente, type Config, type ItemValor, type Pagamento, type Proposta, type Valores, type Venda } from "@/types/domain";
import { empresaDe, type Bloco, type Celula, type Documento } from "./modelo";

export const AVISO_DEMO = "Dados de demonstração: não representam clientes nem valores reais.";

export interface Opcoes {
  imagens: boolean;
  detalhe: "completo" | "resumido";
  descontos: boolean;
  condicoes: boolean;
  assinatura: boolean;
}
export const OPCOES_PADRAO: Opcoes = { imagens: true, detalhe: "completo", descontos: true, condicoes: true, assinatura: true };

const preenchidos = (itens: [string, string | undefined | false][]): [string, string][] => itens.filter((x): x is [string, string] => !!x[1]);

export function enderecoCliente(c?: Cliente): string | undefined {
  if (!c) return undefined;
  const rua = [c.rua, c.numero, c.complemento].filter(Boolean).join(", ");
  const cidade = [c.cidade, c.estado].filter(Boolean).join("/");
  return [rua, c.bairro, cidade, c.cep && `CEP ${c.cep}`].filter(Boolean).join(" · ") || undefined;
}

function blocoCliente(c: Cliente | undefined, entrega?: string): Bloco[] {
  if (!c) return [];
  const contato = [c.telefone, c.whatsapp && c.whatsapp !== c.telefone && `WhatsApp ${c.whatsapp}`, c.email].filter(Boolean).join(" · ");
  return [
    { tipo: "titulo", texto: "Cliente" },
    { tipo: "pares", itens: preenchidos([[c.pessoa === "juridica" ? "Razão social" : "Nome", c.nome], ["Contato", contato], ["Endereço", enderecoCliente(c)], ["Entrega ou instalação", entrega]]) },
  ];
}

const servico = (i: ItemValor) => i.categoria === "Serviços";

function celulaItem(i: ItemValor, o: Opcoes): Celula {
  const extra = [i.codigo && `Ref. ${i.codigo}`, ...(o.detalhe === "completo" ? [i.detalhes, i.especificacoes, i.acabamento && `Acabamento: ${i.acabamento}`] : [])].filter(Boolean);
  return { texto: i.descricao, sub: extra.join("\n") || undefined };
}

/** ProductTable: produtos com quantidade, unitário, desconto e subtotal. */
function tabelaItens(itens: ItemValor[], o: Opcoes, rotulo: string): Bloco {
  const comDesconto = o.descontos && itens.some((i) => i.desconto > 0);
  return {
    tipo: "tabela",
    colunas: comDesconto
      ? [{ rotulo, largura: 0.43 }, { rotulo: "Qtd.", largura: 0.1, direita: true }, { rotulo: "Unitário", largura: 0.16, direita: true }, { rotulo: "Desconto", largura: 0.13, direita: true }, { rotulo: "Subtotal", largura: 0.18, direita: true }]
      : [{ rotulo, largura: 0.5 }, { rotulo: "Qtd.", largura: 0.12, direita: true }, { rotulo: "Unitário", largura: 0.19, direita: true }, { rotulo: "Subtotal", largura: 0.19, direita: true }],
    linhas: itens.map((i) => [
      celulaItem(i, o), `${String(i.quantidade).replace(".", ",")} ${i.unidade}`, formatarBRL(i.valorUnitario),
      // Sem a coluna de desconto, a linha mostra o bruto e o desconto aparece só no resumo: as contas fecham nos dois casos.
      ...(comDesconto ? [i.desconto ? `- ${formatarBRL(i.desconto)}` : "—"] : []), formatarBRL(comDesconto ? totalItem(i) : totalItem(i) + i.desconto),
    ]),
    imagens: o.imagens ? itens.map((i) => i.imagem) : undefined,
  };
}

/** FinancialSummary de qualquer conjunto de valores. */
function resumoValores(v: Valores, rotuloTotal: string): Bloco {
  const servicosBruto = subtotal(v.itens.filter(servico));
  const produtosBruto = subtotal(v.itens.filter((i) => !servico(i)));
  const linhas = [
    { rotulo: "Subtotal dos produtos", valor: formatarBRL(produtosBruto) },
    ...(descontoTotal(v.itens) ? [{ rotulo: "Descontos", valor: `- ${formatarBRL(descontoTotal(v.itens))}` }] : []),
    ...(v.frete ? [{ rotulo: "Frete", valor: formatarBRL(v.frete) }] : []),
    ...(v.instalacao || servicosBruto ? [{ rotulo: "Serviços e instalação", valor: formatarBRL(v.instalacao + servicosBruto) }] : []),
    ...(v.acrescimos ? [{ rotulo: "Taxas ou acréscimos", valor: formatarBRL(v.acrescimos) }] : []),
    { rotulo: rotuloTotal, valor: formatarBRL(totalFinal(v)), destaque: true },
  ];
  return { tipo: "resumo", linhas };
}

/** Serviços: itens da categoria Serviços mais frete e instalação. */
function tabelaServicos(v: Valores, o: Opcoes): Bloco[] {
  const itens = v.itens.filter(servico);
  const linhas: (string | Celula)[][] = [
    ...itens.map((i) => [celulaItem(i, o), formatarBRL(totalItem(i))]),
    ...(v.frete ? [["Frete", formatarBRL(v.frete)]] : []),
    ...(v.instalacao ? [["Montagem e instalação", formatarBRL(v.instalacao)]] : []),
  ];
  if (!linhas.length) return [];
  return [{ tipo: "titulo", texto: "Serviços" }, { tipo: "tabela", colunas: [{ rotulo: "Serviço", largura: 0.78 }, { rotulo: "Valor", largura: 0.22, direita: true }], linhas }];
}

export function documentoProposta(p: Proposta, dados: Dados, cfg: Config, o: Opcoes, demo: boolean, previaInterna: boolean): Documento {
  const cliente = dados.clientes.find((c) => c.id === p.clienteId);
  const produtos = p.itens.filter((i) => !servico(i));
  const condicoes = preenchidos([
    ["Forma de pagamento", p.formaPagamento], ["Entrada", p.entrada ? formatarBRL(p.entrada) : undefined],
    ["Parcelas", p.parcelas && p.parcelas > 1 && (!p.formaPagamento || /cart[aã]o|cr[eé]dito/i.test(p.formaPagamento)) ? `Em até ${p.parcelas}x no cartão, com juros` : p.parcelas ? `${p.parcelas}x de ${formatarBRL(Math.round((totalFinal(p) - (p.entrada ?? 0)) / p.parcelas))} (aprox.)` : undefined],
    ["Prazo estimado de entrega", p.prazoEntrega || p.prazos], ["Local de entrega", p.localEntrega], ["Garantia", p.garantia],
  ]);
  const textoCondicoes = [p.condicoes, cfg.condicoesPadrao].filter(Boolean).join("\n\n");
  return {
    tipo: "proposta", titulo: "Proposta comercial", numero: p.codigo,
    meta: [["Emissão", formatarData(p.data)], ["Validade", formatarData(p.validade)], ["Responsável", p.responsavel]],
    empresa: empresaDe(cfg), nomeArquivo: nomeArquivoProposta(cliente?.nome),
    aviso: previaInterna ? "Prévia interna: o preço ainda não foi aprovado. Não envie ao cliente." : demo ? AVISO_DEMO : undefined,
    blocos: [
      ...blocoCliente(cliente, p.localEntrega),
      ...(produtos.length ? [{ tipo: "titulo", texto: "Produtos" } as Bloco, tabelaItens(produtos, o, "Produto")] : []),
      ...tabelaServicos(p, o),
      { tipo: "titulo", texto: "Resumo comercial" },
      resumoValores(p, "Total da proposta"),
      ...(o.condicoes && (condicoes.length || textoCondicoes) ? [
        { tipo: "titulo", texto: "Condições" } as Bloco,
        ...(condicoes.length ? [{ tipo: "pares", itens: condicoes } as Bloco] : []),
        ...(textoCondicoes ? [{ tipo: "texto", texto: textoCondicoes } as Bloco] : []),
      ] : []),
      ...(p.observacoes ? [{ tipo: "titulo", texto: "Observações" } as Bloco, { tipo: "texto", texto: p.observacoes } as Bloco] : []),
      ...(o.assinatura ? [{ tipo: "assinatura", nomes: [cfg.empresaNome || "TCH Experience", cliente?.nome ?? "Cliente"] } as Bloco] : []),
    ],
  };
}

function tabelaPagamentos(v: Venda, pagamentos: Pagamento[]): Bloco {
  const dela = pagamentos.filter((p) => p.vendaId === v.id).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  return {
    tipo: "tabela",
    colunas: [{ rotulo: "Parcela", largura: 0.12 }, { rotulo: "Vencimento", largura: 0.17 }, { rotulo: "Forma", largura: 0.2 }, { rotulo: "Previsto", largura: 0.17, direita: true }, { rotulo: "Recebido", largura: 0.17, direita: true }, { rotulo: "Em aberto", largura: 0.17, direita: true }],
    linhas: dela.map((p, i) => [`${i + 1}/${dela.length}`, formatarData(p.vencimento), p.estornado ? `${p.forma} (estornado)` : p.forma, formatarBRL(p.valor), formatarBRL(valorRecebido(p)), formatarBRL(emAberto(p))]),
    total: ["Total", "", "", formatarBRL(dela.filter((p) => !p.estornado).reduce((s, p) => s + p.valor, 0)), formatarBRL(dela.reduce((s, p) => s + valorRecebido(p), 0)), formatarBRL(dela.reduce((s, p) => s + emAberto(p), 0))],
  };
}

export function documentoResumoVenda(v: Venda, dados: Dados, cfg: Config, o: Opcoes, demo: boolean): Documento {
  const d = hoje();
  const r = resumoFinanceiro(v, dados.pagamentos, d);
  const cliente = dados.clientes.find((c) => c.id === v.clienteId);
  return {
    tipo: "resumo_venda", titulo: "Resumo de venda", numero: v.codigo,
    meta: [["Data da venda", formatarData(v.data)], ["Situação", STATUS_VENDA[v.status]], ["Responsável", v.responsavel]],
    empresa: empresaDe(cfg), nomeArquivo: `resumo-${v.codigo}`, aviso: demo ? AVISO_DEMO : undefined,
    blocos: [
      ...blocoCliente(cliente, v.execucao?.endereco),
      { tipo: "titulo", texto: "Itens" }, tabelaItens(v.itens, o, "Produto ou serviço"),
      resumoValores(v, "Total da venda"),
      { tipo: "titulo", texto: "Pagamentos" }, tabelaPagamentos(v, dados.pagamentos),
      { tipo: "indicadores", itens: [{ rotulo: "Contratado", valor: formatarBRL(r.contratado) }, { rotulo: "Recebido", valor: formatarBRL(r.recebido) }, { rotulo: "Saldo", valor: formatarBRL(r.saldo) }, { rotulo: "Situação financeira", valor: STATUS_FINANCEIRO[r.status] }] },
      ...(v.observacoes ? [{ tipo: "titulo", texto: "Observações" } as Bloco, { tipo: "texto", texto: v.observacoes } as Bloco] : []),
    ],
  };
}

export function documentoEntrega(v: Venda, dados: Dados, cfg: Config, o: Opcoes, demo: boolean): Documento {
  const cliente = dados.clientes.find((c) => c.id === v.clienteId);
  const e = v.execucao ?? {};
  return {
    tipo: "entrega", titulo: "Ordem de entrega", numero: v.codigo,
    meta: preenchidos([["Emissão", formatarData(hoje())], ["Data prevista", e.data && formatarData(e.data)], ["Horário", e.horario], ["Responsável", e.responsavel || v.responsavel]]),
    empresa: empresaDe(cfg), nomeArquivo: `entrega-${v.codigo}`, aviso: demo ? AVISO_DEMO : undefined,
    blocos: [
      ...blocoCliente(cliente, e.endereco || enderecoCliente(cliente)),
      { tipo: "titulo", texto: "Itens a entregar" },
      {
        tipo: "tabela", colunas: [{ rotulo: "Produto ou serviço", largura: 0.62 }, { rotulo: "Qtd.", largura: 0.18, direita: true }, { rotulo: "Conferido", largura: 0.2 }],
        linhas: v.itens.map((i) => [celulaItem(i, o), `${String(i.quantidade).replace(".", ",")} ${i.unidade}`, "( )"]), imagens: o.imagens ? v.itens.map((i) => i.imagem) : undefined,
      },
      ...(preenchidos([["Equipe", e.equipe], ["Materiais", e.materiais], ["Instruções", e.descricao], ["Observações", e.observacoes]]).length
        ? [{ tipo: "titulo", texto: "Execução" } as Bloco, { tipo: "pares", itens: preenchidos([["Equipe", e.equipe], ["Materiais", e.materiais], ["Instruções", e.descricao], ["Observações", e.observacoes]]) } as Bloco] : []),
      { tipo: "assinatura", nomes: ["Entregue por", "Recebido por (nome e data)"] },
    ],
  };
}

export function documentoRecibo(p: Pagamento, dados: Dados, cfg: Config, demo: boolean): Documento {
  const v = dados.vendas.find((x) => x.id === p.vendaId);
  const cliente = dados.clientes.find((c) => c.id === v?.clienteId);
  const parcelas = dados.pagamentos.filter((x) => x.vendaId === p.vendaId).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const numero = `${v?.codigo ?? "—"}-${parcelas.findIndex((x) => x.id === p.id) + 1}`;
  const liquido = p.recebimentos.reduce((s, r) => s + r.valor - r.taxa, 0);
  return {
    tipo: "recibo", titulo: "Recibo", numero: `R ${numero}`,
    meta: [["Emissão", formatarDataHora(agora())], ["Venda", v?.codigo ?? "—"], ["Parcela", `${parcelas.findIndex((x) => x.id === p.id) + 1}/${parcelas.length}`]],
    empresa: empresaDe(cfg), nomeArquivo: `recibo-${numero}`,
    aviso: p.estornado ? "Pagamento estornado: este recibo não tem validade." : demo ? AVISO_DEMO : undefined,
    blocos: [
      { tipo: "texto", texto: `Recebemos de ${cliente?.nome ?? "cliente"} a importância de ${formatarBRL(p.valorRecebido)}, referente à parcela ${parcelas.findIndex((x) => x.id === p.id) + 1}/${parcelas.length} da venda ${v?.codigo ?? ""}.` },
      ...blocoCliente(cliente),
      { tipo: "titulo", texto: "Recebimentos" },
      {
        tipo: "tabela",
        colunas: [{ rotulo: "Data", largura: 0.2 }, { rotulo: "Forma", largura: 0.3 }, { rotulo: "Valor", largura: 0.25, direita: true }, { rotulo: "Taxa", largura: 0.25, direita: true }],
        linhas: p.recebimentos.map((r) => [formatarData(r.em), r.forma ?? p.forma, formatarBRL(r.valor), r.taxa ? formatarBRL(r.taxa) : "—"]),
        total: ["Total", "", formatarBRL(p.valorRecebido), formatarBRL(p.recebimentos.reduce((s, r) => s + r.taxa, 0))],
      },
      { tipo: "pares", itens: preenchidos([["Valor da parcela", formatarBRL(p.valor)], ["Em aberto nesta parcela", formatarBRL(emAberto(p))], ["Líquido após taxas (controle interno)", liquido !== p.valorRecebido ? formatarBRL(liquido) : undefined]]), colunas: 3 },
      { tipo: "assinatura", nomes: [cfg.empresaNome || "TCH Experience"] },
    ],
  };
}

export interface DadosRelatorio {
  titulo: string;
  periodo: string;
  filtros: [string, string][];
  resumo: { rotulo: string; valor: string }[];
  blocos: { titulo: string; colunas: string[]; linhas: string[][]; direita?: number[]; total?: string[] }[];
  observacoes?: string;
}

/** Relatórios financeiros e de vendas: ReportFiltersSummary, ReportTotals e as tabelas. */
export function documentoRelatorio(r: DadosRelatorio, cfg: Config, demo: boolean, _por: string): Documento {
  return {
    tipo: "relatorio", titulo: r.titulo,
    // Relatórios saem sem a linha de metadados (período, gerado em, por): o título já diz o que é.
    meta: [],
    empresa: empresaDe(cfg), nomeArquivo: `relatorio-${r.titulo.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-")}`,
    aviso: demo ? AVISO_DEMO : undefined,
    paisagem: r.blocos.some((b) => b.colunas.length > 7),
    blocos: [
      ...(r.filtros.length ? [{ tipo: "pares", itens: r.filtros, colunas: 3 } as Bloco] : []),
      ...(r.resumo.length ? [{ tipo: "indicadores", itens: r.resumo } as Bloco] : []),
      ...r.blocos.flatMap((b): Bloco[] => {
        // Largura de cada coluna pelo texto mais longo dela (cabeçalho incluído), dentro de limites: nada espremido nem sobrando.
        const pesos = b.colunas.map((c, i) => {
          const maior = Math.max(...[...b.linhas.map((l) => textoCelula(l[i] ?? "")), ...(b.total ? [b.total[i] ?? ""] : [])].map((t) => String(t).length), Math.min(c.length, 12));
          // Valores (alinhados à direita) nunca quebram: largura exata do maior valor. Texto quebra a partir de ~24 letras.
          return (b.direita?.includes(i) ? maior : Math.min(16, maior)) + (i === 0 ? 5 : 3);
        });
        const soma = pesos.reduce((a, x) => a + x, 0);
        return [
          { tipo: "titulo", texto: b.titulo },
          { tipo: "tabela", colunas: b.colunas.map((c, i) => ({ rotulo: c, largura: pesos[i] / soma, direita: b.direita?.includes(i) })), linhas: b.linhas.length ? b.linhas : [["Sem registros no período", ...b.colunas.slice(1).map(() => "")]], total: b.total, compacta: b.colunas.length > 8 },
        ];
      }),
      ...(r.observacoes ? [{ tipo: "titulo", texto: "Observações gerenciais" } as Bloco, { tipo: "texto", texto: r.observacoes } as Bloco] : []),
    ],
  };
}
