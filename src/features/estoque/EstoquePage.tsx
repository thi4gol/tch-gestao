"use client";
// Estoque: quantidade de cada produto controlado. Entradas e ajustes são lançados aqui; as vendas dão baixa sozinhas.
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, EmptyState, LoadingState, MetricStrip, PageHeader, StatusBadge } from "@/components/common";
import { DataTable, acoes, type Coluna } from "@/components/data-table";
import { FormDrawer } from "@/components/form-drawer";
import { extratoDoProduto, saldosEstoque, type SaldoEstoque } from "@/lib/estoque";
import { formatarBRL, formatarData, hoje } from "@/lib/format";
import { repos, useDados, useUsuarioAtual } from "@/services/repository";
import type { MovimentoEstoque, ProdutoServico } from "@/types/domain";

const qtd = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const numero = (msg: string) => z.number({ error: msg });

const adicionarSchema = z.object({ produtoId: z.string().min(1, "Escolha o produto."), inicial: numero("Informe a quantidade atual.").min(0, "Não pode ser negativa."), minimo: z.number().min(0).optional() });
const movimentoSchema = z.object({ quantidade: numero("Informe a quantidade.").positive("Informe uma quantidade maior que zero."), data: z.string().min(1, "Informe a data."), motivo: z.string().optional() });
const ajusteSchema = z.object({ contado: numero("Informe a quantidade contada.").min(0, "Não pode ser negativa."), motivo: z.string().optional() });
const minimoSchema = z.object({ minimo: z.number().min(0, "Não pode ser negativo.").optional() });

type Acao = { tipo: "entrada" | "saida" | "ajuste" | "minimo" | "historico"; s: SaldoEstoque };

export default function EstoquePage() {
  const { pronto, produtos, estoque, vendas, despesas } = useDados();
  const usuario = useUsuarioAtual();
  const [adicionar, setAdicionar] = useState(false);
  const [acao, setAcao] = useState<Acao | null>(null);
  const [remover, setRemover] = useState<ProdutoServico | null>(null);
  if (!pronto) return <LoadingState />;

  const saldos = saldosEstoque(produtos, estoque, vendas, despesas);
  const linhas = saldos.map((s) => ({
    id: s.produto.id, s, nome: s.produto.nome, codigo: s.produto.codigo ?? "", categoria: s.produto.categoria, unidade: s.produto.unidade,
    saldo: s.saldo, minimo: s.produto.estoqueMinimo ?? null, vendido: s.vendido, valor: Math.max(0, s.saldo) * (s.produto.custoReferencia ?? 0),
    situacao: s.saldo <= 0 ? "Sem estoque" : s.baixo ? "Estoque baixo" : "OK",
  })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  type Linha = (typeof linhas)[number];
  const fora = produtos.filter((p) => !p.controlaEstoque).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const quem = usuario?.nome ?? "";

  const lancar = (p: ProdutoServico, tipo: MovimentoEstoque["tipo"], quantidade: number, data: string, motivo?: string) =>
    repos.estoque.create({ produtoId: p.id, tipo, quantidade, data, motivo: motivo || undefined, responsavel: quem });

  const colunas: Coluna<Linha>[] = [
    { accessorKey: "nome", header: "Produto", cell: ({ row }) => <span className="font-medium">{row.original.nome}</span> },
    { accessorKey: "codigo", header: "Código", cell: ({ row }) => row.original.codigo || "—", meta: { secundaria: true } },
    { accessorKey: "categoria", header: "Categoria", meta: { filtro: "opcoes", larga: true } },
    { accessorKey: "saldo", header: "Em estoque", cell: ({ row }) => <span className="font-medium tabular-nums">{qtd(row.original.saldo)} {row.original.unidade}</span>, meta: { direita: true, filtro: false } },
    { accessorKey: "minimo", header: "Mínimo", cell: ({ row }) => (row.original.minimo != null ? qtd(row.original.minimo) : "—"), meta: { direita: true, secundaria: true, filtro: false } },
    { accessorKey: "vendido", header: "Vendido", cell: ({ row }) => qtd(row.original.vendido), meta: { direita: true, larga: true, filtro: false } },
    { accessorKey: "valor", header: "Valor em custo", cell: ({ row }) => (row.original.valor ? formatarBRL(row.original.valor) : "—"), meta: { direita: true, larga: true, filtro: false } },
    { accessorKey: "situacao", header: "Situação", cell: ({ row }) => <StatusBadge texto={row.original.situacao} tom={row.original.situacao === "OK" ? "ok" : "alerta"} />, meta: { filtro: "opcoes" } },
    acoes<Linha>((l) => [
      { rotulo: "Registrar entrada", aoClicar: () => setAcao({ tipo: "entrada", s: l.s }) },
      { rotulo: "Registrar saída (perda, uso interno)", aoClicar: () => setAcao({ tipo: "saida", s: l.s }) },
      { rotulo: "Ajustar pela contagem", aoClicar: () => setAcao({ tipo: "ajuste", s: l.s }) },
      { rotulo: "Estoque mínimo", aoClicar: () => setAcao({ tipo: "minimo", s: l.s }) },
      { rotulo: "Histórico", aoClicar: () => setAcao({ tipo: "historico", s: l.s }) },
      { rotulo: "Parar de controlar", perigo: true, aoClicar: () => setRemover(l.s.produto) },
    ]),
  ];

  const p = acao?.s.produto;
  const historico = p ? extratoDoProduto(p, estoque, vendas, despesas) : [];

  return (
    <>
      <PageHeader titulo="Estoque" subtitulo="Quantidade de cada produto. As vendas confirmadas dão baixa automaticamente; cancelar ou editar a venda devolve ao estoque.">
        <Button onClick={() => setAdicionar(true)} disabled={!fora.length}>Adicionar produto ao estoque</Button>
      </PageHeader>
      <MetricStrip itens={[
        { rotulo: "Produtos controlados", valor: String(linhas.length) },
        { rotulo: "Estoque baixo", valor: String(linhas.filter((l) => l.situacao === "Estoque baixo").length), nota: "No mínimo ou abaixo" },
        { rotulo: "Sem estoque", valor: String(linhas.filter((l) => l.situacao === "Sem estoque").length) },
        { rotulo: "Valor em estoque", valor: formatarBRL(linhas.reduce((s, l) => s + l.valor, 0)), nota: "Pelo custo de referência do catálogo" },
      ]} />
      <DataTable
        colunas={colunas} dados={linhas} tamanho={25} filtrosColuna aoAbrir={(l) => setAcao({ tipo: "historico", s: l.s })}
        busca={(l) => `${l.nome} ${l.codigo} ${l.categoria}`}
        filtros={[{ rotulo: "Situação", opcoes: ["OK", "Estoque baixo", "Sem estoque"], valor: (l) => l.situacao }]}
        vazio={<EmptyState titulo="Nenhum produto no estoque ainda" descricao="Escolha os produtos do catálogo que têm estoque físico e informe a quantidade atual."><Button onClick={() => setAdicionar(true)} disabled={!fora.length}>Adicionar produto ao estoque</Button></EmptyState>}
      />

      <FormDrawer
        aberto={adicionar} aoFechar={() => setAdicionar(false)} titulo="Adicionar produto ao estoque" schema={adicionarSchema} valores={{ inicial: 0 }} rotuloSalvar="Adicionar"
        campos={[
          { nome: "produtoId", rotulo: "Produto do catálogo", tipo: "select", opcoes: { "": "Escolha…", ...Object.fromEntries(fora.map((x) => [x.id, `${x.nome}${x.codigo ? ` (${x.codigo})` : ""}`])) } },
          { nome: "inicial", rotulo: "Quantidade atual em estoque", tipo: "numero", largura: "meia" },
          { nome: "minimo", rotulo: "Estoque mínimo (opcional)", tipo: "numero", largura: "meia", ajuda: "Abaixo disso aparece o aviso de repor." },
        ]}
        salvar={async (x) => {
          const prod = produtos.find((y) => y.id === x.produtoId)!;
          await repos.produtos.update(prod.id, { controlaEstoque: true, estoqueMinimo: x.minimo });
          // Vendas já confirmadas desse produto também contam; a quantidade informada é o que há hoje na prateleira.
          const vendidoAntes = saldosEstoque([{ ...prod, controlaEstoque: true }], estoque, vendas, despesas)[0];
          const diferenca = x.inicial - vendidoAntes.saldo;
          if (diferenca !== 0) await lancar(prod, "ajuste", diferenca, hoje(), "Contagem inicial");
          toast.success(`${prod.nome} agora tem estoque controlado.`);
        }}
      />

      <FormDrawer
        aberto={acao?.tipo === "entrada" || acao?.tipo === "saida"} aoFechar={() => setAcao(null)}
        titulo={`${acao?.tipo === "entrada" ? "Entrada" : "Saída"}: ${p?.nome ?? ""}`} schema={movimentoSchema} valores={{ data: hoje() }}
        rotuloSalvar={acao?.tipo === "entrada" ? "Registrar entrada" : "Registrar saída"}
        campos={[
          { nome: "quantidade", rotulo: `Quantidade (${p?.unidade ?? ""})`, tipo: "numero", largura: "meia", ajuda: acao ? `Em estoque agora: ${qtd(acao.s.saldo)}` : undefined },
          { nome: "data", rotulo: "Data", tipo: "data", largura: "meia" },
          { nome: "motivo", rotulo: acao?.tipo === "entrada" ? "Origem (fornecedor, NF, compra…)" : "Motivo (perda, avaria, uso interno…)" },
        ]}
        salvar={async (x) => { await lancar(p!, acao!.tipo as "entrada" | "saida", x.quantidade, x.data, x.motivo); toast.success("Estoque atualizado."); }}
      />

      <FormDrawer
        aberto={acao?.tipo === "ajuste"} aoFechar={() => setAcao(null)} titulo={`Ajustar pela contagem: ${p?.nome ?? ""}`} schema={ajusteSchema}
        valores={{ contado: acao?.s.saldo ?? 0 }} rotuloSalvar="Ajustar"
        campos={[
          { nome: "contado", rotulo: `Quantidade contada (${p?.unidade ?? ""})`, tipo: "numero", ajuda: (v) => (acao ? `O sistema tem ${qtd(acao.s.saldo)}.${typeof v.contado === "number" && v.contado !== acao.s.saldo ? ` Diferença: ${v.contado > acao.s.saldo ? "+" : ""}${qtd(v.contado - acao.s.saldo)}.` : ""}` : null) },
          { nome: "motivo", rotulo: "Observação" },
        ]}
        salvar={async (x) => {
          const dif = x.contado - acao!.s.saldo;
          if (dif === 0) return void toast.info("A contagem bate com o sistema.");
          await lancar(p!, "ajuste", dif, hoje(), x.motivo || "Ajuste de inventário");
          toast.success("Estoque ajustado.");
        }}
      />

      <FormDrawer
        aberto={acao?.tipo === "minimo"} aoFechar={() => setAcao(null)} titulo={`Estoque mínimo: ${p?.nome ?? ""}`} schema={minimoSchema} valores={{ minimo: p?.estoqueMinimo }}
        campos={[{ nome: "minimo", rotulo: "Avisar quando chegar a", tipo: "numero", ajuda: "Deixe vazio para não avisar." }]}
        salvar={async (x) => { await repos.produtos.update(p!.id, { estoqueMinimo: x.minimo }); }}
      />

      <FormDrawer
        aberto={acao?.tipo === "historico"} aoFechar={() => setAcao(null)} titulo={`Histórico: ${p?.nome ?? ""}`} schema={z.object({})} valores={{}} campos={[]} rotuloSalvar="Fechar" salvar={async () => {}}
        extra={acao?.tipo === "historico" && (
          <div className="flex flex-col text-sm">
            <div className="pb-2 text-muted-foreground">Em estoque: <strong className="text-title">{qtd(acao.s.saldo)} {p?.unidade}</strong> · entradas {qtd(acao.s.entradas + acao.s.comprado)} · vendido {qtd(acao.s.vendido)}</div>
            {historico.length === 0 && <div className="text-muted-foreground">Sem movimentos.</div>}
            {historico.map((h, i) => (
              <div key={i} className="flex items-center justify-between gap-3 border-t py-2">
                <div className="min-w-0"><span className="text-muted-foreground">{formatarData(h.data)} · </span>{h.vendaId ? <a className="text-primary hover:underline" href={`/vendas/${h.vendaId}`}>{h.texto}</a> : h.texto}{h.detalhe && <span className="text-muted-foreground"> · {h.detalhe}</span>}</div>
                <div className="flex items-center gap-2">
                  <span className={h.quantidade < 0 ? "tabular-nums text-destructive" : "tabular-nums"}>{h.quantidade > 0 ? "+" : ""}{qtd(h.quantidade)}</span>
                  {h.movimentoId && <button type="button" className="text-xs text-muted-foreground hover:text-destructive" onClick={() => void repos.estoque.remove(h.movimentoId!).then(() => toast.success("Movimento excluído."))}>excluir</button>}
                </div>
              </div>
            ))}
          </div>
        )}
      />

      <ConfirmDialog
        aberto={!!remover} titulo={`Parar de controlar o estoque de ${remover?.nome ?? ""}?`}
        descricao="O produto sai da aba Estoque e deixa de ter baixa nas vendas. O histórico de entradas fica guardado e volta se você adicioná-lo de novo."
        confirmar="Parar de controlar" aoCancelar={() => setRemover(null)}
        aoConfirmar={() => { const x = remover!; setRemover(null); void repos.produtos.update(x.id, { controlaEstoque: false }); }}
      />
    </>
  );
}
