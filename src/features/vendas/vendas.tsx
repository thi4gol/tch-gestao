"use client";
import { useExclusao } from "@/services/exclusao";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PagamentosAba, useAlertaPagamentos } from "./PagamentosAba";
import { Abas, Campos, ConfirmDialog, EmptyState, FileUploader, LinkBotao, LoadingState, MetricStrip, PageHeader, Secao, StatusBadge, Vinculo, classeCampo } from "@/components/common";
import { DataTable, acoes, type Coluna } from "@/components/data-table";
import { comRecebimento, emAberto, indicadores, resumoFinanceiro, taxaPadrao, totalFinal, totalItem, valorRecebido, vendaContada } from "@/lib/calc";
import { FormDrawer, type Valores } from "@/components/form-drawer";
import { vendaRapidaSchema } from "@/features/schemas";
import { pode } from "@/lib/permissoes";
import { agora, formatarBRL, formatarData, hoje, inicioDoMes, fimDoMes } from "@/lib/format";
import { novoId, proximoCodigo, repos, useConfig, useDados, useUsuarioAtual } from "@/services/repository";
import { EMPRESAS, STATUS_EMPREITADA, STATUS_FINANCEIRO, STATUS_VENDA, TIPOS_VENDA, type StatusVenda, type TipoVenda, type Venda } from "@/types/domain";
import { situacaoPagamento, useFormas, usePainelPagamento } from "@/features/pagamentos/pagamentos";
import { ResumoValores } from "./ItensEditor";
import { exportarCsv } from "@/features/relatorios/exportar";

const tomVenda = (s: StatusVenda) => (s === "cancelada" ? "neutro" : vendaContada({ status: s }) ? "ok" : "neutro");

/** Venda de balcão em um passo: cria a venda confirmada e a parcela; recebe só se marcado. */
function VendaRapida({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const { vendas, produtos } = useDados();
  const cfg = useConfig();
  const usuario = useUsuarioAtual();
  const formas = useFormas();
  const router = useRouter();
  const podeReceber = pode(usuario, "financeiro.registrar");
  const preencher = (campo: string, v: Valores): Valores | null => {
    const prod = produtos.find((p) => p.nome === v.descricao);
    if (campo === "descricao") return prod && !v.valor ? { valor: prod.precoReferencia } : null;
    if (campo !== "forma" && campo !== "valor" && campo !== "quantidade") return null;
    const t = taxaPadrao(Math.round((v.quantidade || 0) * (v.valor || 0)), String(v.forma ?? ""), cfg.taxasForma);
    return t === null ? null : { taxa: t };
  };
  return (
    <FormDrawer
      aberto={aberto} aoFechar={aoFechar} titulo="Venda rápida" schema={vendaRapidaSchema} rotuloSalvar="Registrar venda" preencher={preencher}
      valores={{ clienteId: "", tipo: "produto", descricao: "", quantidade: 1, valor: 0, forma: "Pix", recebidoAgora: false, taxa: 0 }}
      campos={[
        { nome: "clienteId", rotulo: "Cliente", tipo: "cliente" },
        { nome: "tipo", rotulo: "Tipo de venda", tipo: "select", opcoes: TIPOS_VENDA },
        { nome: "descricao", rotulo: "Produto ou serviço", sugestoes: produtos.map((p) => p.nome), ajuda: "Do catálogo, o preço vem sozinho." },
        { nome: "quantidade", rotulo: "Quantidade", tipo: "numero", largura: "meia" },
        { nome: "valor", rotulo: "Valor unitário", tipo: "dinheiro", largura: "meia" },
        { nome: "forma", rotulo: "Forma de pagamento", tipo: "select", opcoes: formas, largura: "meia" },
        { nome: "recebidoAgora", rotulo: "Já recebi o valor agora (registra o recebimento e libera o recibo)", tipo: "check", quando: () => podeReceber },
        { nome: "taxa", rotulo: "Taxa da operadora", tipo: "dinheiro", largura: "meia", quando: (v) => podeReceber && !!v.recebidoAgora },
      ]}
      salvar={async (x) => {
        const prod = produtos.find((p) => p.nome === x.descricao);
        const item = { id: novoId(), categoria: prod?.categoria ?? cfg.categorias[0], descricao: x.descricao, quantidade: x.quantidade, unidade: prod?.unidade ?? cfg.unidades[0], valorUnitario: x.valor, desconto: 0, custoEstimado: prod?.custoReferencia };
        const valores = { itens: [item], acrescimos: 0, frete: 0, instalacao: 0 };
        const total = totalFinal(valores);
        const taxa = x.recebidoAgora ? (x.taxa ?? 0) : 0;
        if (taxa > total) throw new Error("A taxa não pode superar o valor da venda.");
        const venda = await repos.vendas.create({ ...valores, codigo: proximoCodigo("V", vendas), clienteId: x.clienteId, tipo: (x.tipo as TipoVenda) || "produto", data: hoje(), status: "confirmada", responsavel: usuario?.nome ?? "" });
        const m = agora();
        const parcela = await repos.pagamentos.create({ vendaId: venda.id, forma: x.forma, valor: total, vencimento: hoje(), valorRecebido: 0, recebimentos: [], historico: [{ em: m, texto: "Parcela prevista registrada (venda rápida)" }] });
        if (x.recebidoAgora && podeReceber) {
          await repos.pagamentos.update(parcela.id, {
            ...comRecebimento(parcela, { id: novoId(), valor: total, em: hoje(), taxa, forma: x.forma }),
            historico: [...parcela.historico, { em: m, texto: `Recebido ${formatarBRL(total)} (${x.forma}) em ${formatarData(hoje())}${taxa ? `, taxa ${formatarBRL(taxa)}` : ""} na venda rápida` }],
          });
        }
        router.push(`/vendas/${venda.id}`);
      }}
    />
  );
}

export default function VendasPage() {
  const { pronto, vendas, pagamentos, clientes, demonstracao, vendedores } = useDados();
  const { metaMensal } = useConfig();
  const router = useRouter();
  const ex = useExclusao();
  const [cancelar, setCancelar] = useState<Venda | null>(null);
  const [rapida, setRapida] = useState(false);
  const [aba, setAba] = useState<"vendas" | "pagamentos">(() => (typeof window !== "undefined" && new URLSearchParams(location.search).get("aba") === "pagamentos" ? "pagamentos" : "vendas"));
  const alerta = useAlertaPagamentos();
  if (!pronto) return <LoadingState />;
  const d = hoje();
  const ind = indicadores(vendas, pagamentos, { de: inicioDoMes(d), ate: fimDoMes(d) }, metaMensal, d);

  // Empresa da venda pelo vendedor: quem trabalha na Cabana TCH conta como venda da Cabana TCH.
  const vendedorDe = (v: Venda) => vendedores.find((x) => x.id === v.vendedorId);
  const linhas = vendas.map((v) => {
    const r = resumoFinanceiro(v, pagamentos, d);
    const vend = vendedorDe(v);
    return { v, ...r, vendedor: vend?.nome ?? "—", empresaVendedor: vend?.empresa ?? v.empresa ?? "TCH Experiência", id: v.id, codigo: v.codigo, data: v.data, cliente: clientes.find((c) => c.id === v.clienteId)?.nome ?? "—", itensTexto: v.itens.map((i) => i.descricao).join(", "), status: v.status, financeiro: r.status };
  });
  type Linha = (typeof linhas)[number];
  const colunas: Coluna<Linha>[] = [
    { accessorKey: "codigo", header: "Venda", cell: ({ row }) => <span className="font-medium">{row.original.codigo}</span> },
    { accessorKey: "data", header: "Data", cell: ({ row }) => formatarData(row.original.data), meta: { media: true } },
    { accessorKey: "cliente", header: "Cliente" },
    { id: "tipo", header: "Tipo", accessorFn: (l) => TIPOS_VENDA[l.v.tipo], meta: { larga: true } },
    { accessorKey: "vendedor", header: "Vendedor", meta: { secundaria: true } },
    { accessorKey: "empresaVendedor", header: "Empresa", meta: { larga: true } },
    { accessorKey: "itensTexto", header: "Produtos/serviços", cell: ({ row }) => <span className="block max-w-48 truncate">{row.original.itensTexto}</span>, meta: { larga: true } },
    { accessorKey: "contratado", header: "Total", cell: ({ row }) => formatarBRL(row.original.contratado), meta: { direita: true } },
    { accessorKey: "recebido", header: "Recebido", cell: ({ row }) => formatarBRL(row.original.recebido), meta: { direita: true, secundaria: true } },
    { accessorKey: "saldo", header: "Saldo", cell: ({ row }) => formatarBRL(row.original.saldo), meta: { direita: true, secundaria: true } },
    { accessorKey: "status", header: "Situação", cell: ({ row }) => <StatusBadge texto={STATUS_VENDA[row.original.status]} tom={tomVenda(row.original.status)} /> },
    { accessorKey: "financeiro", header: "Financeiro", cell: ({ row }) => <StatusBadge texto={STATUS_FINANCEIRO[row.original.financeiro]} tom={row.original.financeiro === "vencido" ? "alerta" : row.original.financeiro === "pago" ? "ok" : "neutro"} />, meta: { secundaria: true } },
    { id: "responsavel", header: "Responsável", accessorFn: (l) => l.v.responsavel, meta: { larga: true } },
    acoes<Linha>((l) => [
      { rotulo: "Ver detalhes e anexos", aoClicar: () => router.push(`/vendas/${l.id}`) },
      { rotulo: "Editar", aoClicar: () => router.push(`/vendas/${l.id}/editar`) },
      { rotulo: "Excluir venda", perigo: true, aoClicar: () => ex.pedir("vendas", l.id, l.v.codigo) },
      ...(l.status !== "cancelada" ? [{ rotulo: "Cancelar venda", perigo: true, aoClicar: () => setCancelar(l.v) }] : []),
    ]),
  ];

  return (
    <>
      <PageHeader titulo="Vendas">
        <Button variant="outline" onClick={() => exportarCsv("vendas", ["Venda", "Data", "Cliente", "Total", "Recebido", "Saldo", "Situação", "Financeiro"], linhas.map((l) => [l.codigo, formatarData(l.data), l.cliente, formatarBRL(l.contratado), formatarBRL(l.recebido), formatarBRL(l.saldo), STATUS_VENDA[l.status], STATUS_FINANCEIRO[l.financeiro]]), demonstracao)}>Exportar CSV</Button>
        <Button variant="outline" onClick={() => setRapida(true)}>Venda rápida</Button>
        <LinkBotao href="/vendas/nova">Nova venda</LinkBotao>
      </PageHeader>
      <VendaRapida aberto={rapida} aoFechar={() => setRapida(false)} />
      {(alerta.atrasados > 0 || alerta.hoje > 0 || alerta.breve > 0) && (
        <button type="button" onClick={() => setAba("pagamentos")} className={`flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border px-4 py-3 text-left text-sm ${alerta.atrasados ? "border-destructive/40 bg-destructive/10 text-destructive" : "bg-muted"}`}>
          <span className="font-medium">Pagamentos que pedem atenção:</span>
          {alerta.atrasados > 0 && <span>{alerta.atrasados} em atraso ({formatarBRL(alerta.valorAtrasado)})</span>}
          {alerta.hoje > 0 && <span>{alerta.hoje} vencem hoje</span>}
          {alerta.breve > 0 && <span>{alerta.breve} vencem nos próximos dias</span>}
          <span className="ml-auto underline">Ver e avisar clientes</span>
        </button>
      )}
      <Abas ativa={aba} aoMudar={setAba} abas={[{ id: "vendas", label: "Vendas", n: vendas.length }, { id: "pagamentos", label: "Pagamentos", n: alerta.atrasados + alerta.hoje || undefined }]} />
      {aba === "pagamentos" ? <PagamentosAba /> : <>
      <MetricStrip itens={[
        { rotulo: "Confirmadas no mês", valor: formatarBRL(ind.vendasConfirmadas), nota: `${ind.quantidade} vendas` },
        { rotulo: "Ticket médio", valor: ind.ticketMedio === null ? "—" : formatarBRL(ind.ticketMedio) },
        { rotulo: "Saldo a receber", valor: formatarBRL(ind.saldoReceber) },
        { rotulo: "Em negociação", valor: String(vendas.filter((v) => v.status === "negociacao").length), nota: "Fora dos totais" },
      ]} />
      <DataTable
        colunas={colunas} dados={linhas} aoAbrir={(l) => router.push(`/vendas/${l.id}`)} tamanho={15}
        busca={(l) => `${l.codigo} ${l.cliente} ${l.itensTexto} ${l.vendedor}`}
        filtros={[
          { rotulo: "Situação", opcoes: STATUS_VENDA, valor: (l) => l.status },
          { rotulo: "Financeiro", opcoes: STATUS_FINANCEIRO, valor: (l) => l.financeiro },
          { rotulo: "Tipo", opcoes: TIPOS_VENDA, valor: (l) => l.v.tipo },
          { rotulo: "Empresa (pelo vendedor)", opcoes: EMPRESAS, valor: (l) => l.empresaVendedor },
          { rotulo: "Vendedor", opcoes: Object.fromEntries(vendedores.map((x) => [x.nome, `${x.nome} · ${x.empresa}`])), valor: (l) => l.vendedor },
        ]}
        vazio={<EmptyState titulo="Nenhuma venda registrada" descricao="Registre a primeira venda para acompanhar valores e pagamentos."><LinkBotao href="/vendas/nova">Registrar venda</LinkBotao></EmptyState>}
      />
      </>}
      <ConfirmDialog
        aberto={!!cancelar} titulo={`Cancelar ${cancelar?.codigo}?`} descricao="A venda sai dos totais, mas continua no histórico." confirmar="Cancelar venda"
        aoCancelar={() => setCancelar(null)} aoConfirmar={() => { void repos.vendas.update(cancelar!.id, { status: "cancelada" }); toast.success("Venda cancelada."); setCancelar(null); }}
      />
      {ex.dialogo}
    </>
  );
}

export function VendaDetalhe() {
  const { id } = useParams<{ id: string }>();
  const { pronto, vendas, pagamentos, clientes, empreitadas, compromissos, tarefas } = useDados();
  const painel = usePainelPagamento(vendas, pagamentos);
  if (!pronto) return <LoadingState />;
  const v = vendas.find((x) => x.id === id);
  if (!v) return <EmptyState titulo="Venda não encontrada" descricao="O registro pode ter sido removido."><LinkBotao href="/vendas" variant="outline">Voltar para vendas</LinkBotao></EmptyState>;
  const d = hoje();
  const r = resumoFinanceiro(v, pagamentos, d);
  const cliente = clientes.find((c) => c.id === v.clienteId);
  const deles = pagamentos.filter((p) => p.vendaId === id).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const obras = empreitadas.filter((e) => e.vendaId === id);
  const visitas = compromissos.filter((c) => c.vendaId === id);
  const atividades = tarefas.filter((t) => t.vendaId === id);

  return (
    <>
      <PageHeader titulo={v.codigo} subtitulo={<Vinculo href={cliente && `/clientes/${cliente.id}`}>{cliente?.nome ?? "Cliente removido"}</Vinculo>}>
        <label className="flex flex-col gap-1 text-[13px] text-muted-foreground">Situação do pedido
          <select className={classeCampo} value={v.status} onChange={(e) => void repos.vendas.update(v.id, { status: e.target.value as StatusVenda })}>
            {Object.entries(STATUS_VENDA).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <LinkBotao href={`/documentos/visualizar?tipo=resumo_venda&id=${v.id}`} variant="outline" className="self-end">Resumo para impressão</LinkBotao>
        {vendaContada(v) && <LinkBotao href={`/documentos/visualizar?tipo=entrega&id=${v.id}`} variant="outline" className="self-end">Ordem de entrega</LinkBotao>}
        <LinkBotao href={`/agenda?novo=1&cliente=${v.clienteId}&venda=${v.id}`} variant="outline" className="self-end">Agendar</LinkBotao>
        <LinkBotao href={`/vendas/${v.id}/editar`} variant="outline" className="self-end">Editar</LinkBotao>
      </PageHeader>
      <MetricStrip itens={[
        { rotulo: "Total contratado", valor: formatarBRL(r.contratado) },
        { rotulo: "Recebido", valor: formatarBRL(r.recebido) },
        { rotulo: "Saldo em aberto", valor: formatarBRL(r.saldo), nota: r.credito > 0 ? `Crédito: ${formatarBRL(r.credito)}` : undefined },
        { rotulo: "Vencido", valor: formatarBRL(r.vencido), nota: STATUS_FINANCEIRO[r.status] },
      ]} />
      {!vendaContada(v) && <p className="text-sm text-muted-foreground">{STATUS_VENDA[v.status]}: esta venda não entra nos totais.</p>}
      <div className="grid gap-x-12 gap-y-8 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col gap-8">
          <Secao titulo="Itens">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left text-[13px] text-muted-foreground"><th className="py-2 pr-4 font-normal">Item</th><th className="py-2 pr-4 font-normal">Categoria</th><th className="py-2 pr-4 text-right font-normal">Qtd.</th><th className="py-2 pr-4 text-right font-normal">Unitário</th><th className="py-2 text-right font-normal">Total</th></tr></thead>
                <tbody>{v.itens.map((i) => <tr key={i.id} className="border-b"><td className="py-2.5 pr-4 font-medium">{i.descricao}{i.detalhes && <span className="block font-normal text-muted-foreground">{i.detalhes}</span>}</td><td className="py-2.5 pr-4">{i.categoria}</td><td className="py-2.5 pr-4 text-right whitespace-nowrap">{i.quantidade} {i.unidade}</td><td className="py-2.5 pr-4 text-right whitespace-nowrap">{formatarBRL(i.valorUnitario)}</td><td className="py-2.5 text-right whitespace-nowrap">{formatarBRL(totalItem(i))}</td></tr>)}</tbody>
              </table>
            </div>
          </Secao>
          <Secao titulo="Pagamentos" acao={<Button variant="outline" onClick={() => painel.novaParcela(v)}>Novo pagamento</Button>}>
            {!deles.length && <EmptyState titulo="Nenhum pagamento previsto" descricao="Adicione entrada, parcelas e saldo. Cada um pode ter seu comprovante." />}
            {deles.map((p) => {
              const s = situacaoPagamento(p, d);
              return (
                <div key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t py-2.5 text-sm">
                  <span className="w-24 text-muted-foreground">{formatarData(p.vencimento)}</span>
                  <span className="min-w-28 font-medium">{p.forma}</span>
                  <span className="min-w-28">{formatarBRL(p.valor)}</span>
                  <span className="min-w-36 text-muted-foreground">Recebido {formatarBRL(valorRecebido(p))}</span>
                  <StatusBadge texto={s.texto} tom={s.tom} />
                  <span className="ml-auto flex gap-1">
                    {emAberto(p) > 0 && <Button variant="outline" onClick={() => painel.receber(p)}>Receber</Button>}
                    <Button variant="ghost" onClick={() => painel.abrir(p)}>Detalhes</Button>
                    {p.valorRecebido > 0 && !p.estornado && <LinkBotao href={`/documentos/visualizar?tipo=recibo&id=${p.id}`} variant="ghost">Recibo</LinkBotao>}
                    {p.valorRecebido > 0 && !p.estornado && <Button variant="ghost" onClick={() => painel.estornar(p)}>Estornar</Button>}
                  </span>
                </div>
              );
            })}
          </Secao>
          <Secao titulo="Anexos da venda"><FileUploader de="venda" deId={v.id} /></Secao>
        </div>
        <div className="flex min-w-0 flex-col gap-8">
          <Secao titulo="Valores"><ResumoValores valores={v} /></Secao>
          <Secao titulo="Dados">
            <Campos linhas={[["Tipo", TIPOS_VENDA[v.tipo]], ["Data", formatarData(v.data)], ["Responsável", v.responsavel], ["Observações", v.observacoes]]} />
          </Secao>
          {v.execucao && <Secao titulo="Execução"><Campos linhas={[["Serviço", v.execucao.tipoServico], ["Local", v.execucao.endereco], ["Data", formatarData(v.execucao.data)], ["Equipe", v.execucao.equipe]]} /></Secao>}
          <Secao titulo="Relacionados">
            {obras.map((e) => <div key={e.id} className="flex justify-between border-t py-2 text-sm"><Vinculo href={`/empreitadas/${e.id}`}>{e.codigo} · {e.titulo}</Vinculo><span>{STATUS_EMPREITADA[e.status]}</span></div>)}
            {visitas.map((c) => <div key={c.id} className="flex justify-between border-t py-2 text-sm"><Vinculo href="/agenda">{c.titulo}</Vinculo><span>{formatarData(c.data)}</span></div>)}
            {atividades.map((t) => <div key={t.id} className="flex justify-between border-t py-2 text-sm"><Vinculo href="/tarefas">{t.titulo}</Vinculo><span>{formatarData(t.data)}</span></div>)}
            {!obras.length && !visitas.length && !atividades.length && <p className="text-sm text-muted-foreground">Nenhum registro relacionado.</p>}
          </Secao>
        </div>
      </div>
      {painel.paineis}
    </>
  );
}
