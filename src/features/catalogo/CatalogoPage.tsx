"use client";
// Catálogo de produtos e serviços. Cada categoria funciona como um catálogo (Banheiras e spas, Saunas…):
// criar uma categoria nova = criar um catálogo novo. Os itens daqui preenchem vendas e propostas.
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Abas, ConfirmDialog, EmptyState, LoadingState, PageHeader, StatusBadge, classeCampo } from "@/components/common";
import { DataTable, acoes, type Coluna } from "@/components/data-table";
import { FormDrawer } from "@/components/form-drawer";
import { salvarConfig } from "@/features/configuracoes/ConfiguracoesPage";
import { produtoSchema } from "@/features/schemas";
import { formatarBRL } from "@/lib/format";
import { CATALOGO_TCH, CATEGORIAS_TCH, CONDICOES_TCH } from "@/services/catalogo";
import { repos, useConfig, useDados, type NovoRegistro } from "@/services/repository";
import type { Config, ProdutoServico } from "@/types/domain";
import { FotoProduto, MiniaturaProduto } from "./FotoProduto";

/** Condição da inauguração: 5% no Pix à vista ou 12x sem juros. */
const pix = (c: number) => Math.round(c * 0.95);
const parcela = (c: number) => Math.round(c / 12);

/** Opções do item em texto: uma por linha, "Nome: 697" (sem preço = a consultar). */
const opcoesParaTexto = (o?: ProdutoServico["opcoes"]) => (o ?? []).map((x) => (x.preco ? `${x.nome}: ${(x.preco / 100).toLocaleString("pt-BR")}` : x.nome)).join("\n");
function textoParaOpcoes(t?: string): ProdutoServico["opcoes"] {
  const l = (t ?? "").split("\n").map((x) => x.trim()).filter(Boolean).map((x) => {
    const m = x.match(/^(.*?)(?::\s*(?:R\$\s*)?([\d.,]+))?$/);
    const preco = m?.[2] ? Math.round(Number(m[2].replace(/\./g, "").replace(",", ".")) * 100) : 0;
    return { nome: (m?.[1] ?? x).trim(), preco: Number.isFinite(preco) ? preco : 0 };
  });
  return l.length ? l : undefined;
}

function ListaChips({ titulo, ajuda, itens, aoMudar }: { titulo: string; ajuda: string; itens: string[]; aoMudar: (l: string[]) => void }) {
  const [valor, setValor] = useState("");
  return (
    <div className="flex flex-col gap-2">
      <div className="text-sm font-medium text-title">{titulo}</div>
      <p className="text-[13px] text-muted-foreground">{ajuda}</p>
      <div className="flex flex-wrap gap-2">
        {itens.map((c) => <button key={c} type="button" title={`Remover ${c}`} className="min-h-8 rounded-full border px-3 text-[13px] hover:bg-muted" onClick={() => aoMudar(itens.filter((x) => x !== c))}>{c} ×</button>)}
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = valor.trim(); if (v && !itens.includes(v)) aoMudar([...itens, v]); setValor(""); }}>
        <input aria-label={`Adicionar em ${titulo}`} className={classeCampo} value={valor} onChange={(e) => setValor(e.target.value)} />
        <Button variant="outline" type="submit">Adicionar</Button>
      </form>
    </div>
  );
}

export default function CatalogoPage() {
  const { pronto, produtos } = useDados();
  const config = useConfig();
  const [categoria, setCategoria] = useState("todos");
  const [editar, setEditar] = useState<Partial<ProdutoServico> | null>(null);
  const [excluir, setExcluir] = useState<ProdutoServico | null>(null);
  const [organizar, setOrganizar] = useState(false);
  // A foto fica fora do formulário declarativo: tem seletor próprio e entra no salvar.
  const [foto, setFoto] = useState<string | undefined>();
  const abrir = (p: Partial<ProdutoServico> | null) => { setFoto(p?.imagem); setEditar(p && { ...p, opcoesTexto: opcoesParaTexto(p.opcoes) } as Partial<ProdutoServico>); };
  if (!pronto) return <LoadingState />;

  // Categorias usadas por itens mas removidas da lista continuam aparecendo, para nada sumir.
  const categorias = [...new Set([...config.categorias, ...produtos.map((p) => p.categoria)])];
  const lista = categoria === "todos" ? produtos : produtos.filter((p) => p.categoria === categoria);
  const novo = () => abrir({ nome: "", categoria: categoria === "todos" ? categorias[0] : categoria, unidade: config.unidades[0], precoReferencia: 0, precoAprovado: false });

  /** Inclui itens do catálogo oficial que faltam (pelo nome) e completa código/especificação vazios. Não apaga nem muda preço. */
  const carregarCatalogo = async () => {
    const porNome = new Map(produtos.map((p) => [p.nome.toLowerCase(), p]));
    let novos = 0, completados = 0;
    for (const item of CATALOGO_TCH) {
      const atual = porNome.get(item.nome.toLowerCase());
      if (!atual) { await repos.produtos.create(item); novos++; continue; }
      const faltando: Partial<ProdutoServico> = {};
      if (!atual.codigo && item.codigo) faltando.codigo = item.codigo;
      if (!atual.descricao && item.descricao) faltando.descricao = item.descricao;
      if (!atual.imagem && item.imagem) faltando.imagem = item.imagem;
      if (Object.keys(faltando).length) { await repos.produtos.update(atual.id, faltando); completados++; }
    }
    const parte: Partial<Config> = {};
    const faltam = CATEGORIAS_TCH.filter((c) => !config.categorias.includes(c));
    if (faltam.length) parte.categorias = [...config.categorias, ...faltam];
    if (!config.condicoesPadrao?.trim()) parte.condicoesPadrao = CONDICOES_TCH;
    if (Object.keys(parte).length) await salvarConfig(config, parte);
    toast.success(novos || completados ? `${novos} itens incluídos, ${completados} completados.` : "O catálogo TCH já está completo.");
  };

  const colunas: Coluna<ProdutoServico>[] = [
    {
      accessorKey: "nome", header: "Produto ou serviço",
      cell: ({ row: { original: p } }) => (
        <button type="button" className="flex items-center gap-3 text-left" onClick={() => abrir(p)}>
          <MiniaturaProduto src={p.imagem} nome={p.nome} />
          <span className="min-w-0">
          <span className="block font-medium whitespace-normal hover:underline">{p.nome}</span>
          <span className="block max-w-xl text-[13px] whitespace-normal text-muted-foreground">{[p.codigo, p.descricao].filter(Boolean).join(" · ") || p.categoria}</span>
          {p.opcoes?.length ? <span className="block max-w-xl text-[13px] whitespace-normal text-muted-foreground">Opções: {p.opcoes.map((o) => `${o.nome} ${o.preco ? formatarBRL(o.preco) : "a consultar"}`).join(" · ")}</span> : null}
          </span>
        </button>
      ),
    },
    { accessorKey: "categoria", header: "Catálogo", meta: { secundaria: true } },
    { accessorKey: "precoReferencia", header: "Tabela", cell: ({ row }) => (row.original.precoReferencia ? formatarBRL(row.original.precoReferencia) : "Sob consulta"), meta: { direita: true } },
    { id: "pix", header: "Pix (−5%)", cell: ({ row }) => (row.original.precoReferencia ? formatarBRL(pix(row.original.precoReferencia)) : "—"), meta: { direita: true, secundaria: true } },
    { id: "parcela", header: "12x", cell: ({ row }) => (row.original.precoReferencia ? formatarBRL(parcela(row.original.precoReferencia)) : "—"), meta: { direita: true, secundaria: true } },
    { accessorKey: "precoAprovado", header: "Preço", cell: ({ row }) => <StatusBadge texto={row.original.precoAprovado ? "Aprovado" : "Confirmar"} tom={row.original.precoAprovado ? "ok" : "neutro"} /> },
    acoes<ProdutoServico>((p) => [
      { rotulo: "Editar", aoClicar: () => abrir(p) },
      { rotulo: "Duplicar", aoClicar: () => { const { id: _i, criadoEm: _c, atualizadoEm: _a, ...resto } = p; abrir({ ...resto, nome: `${p.nome} (cópia)` }); } },
      { rotulo: "Excluir", perigo: true, aoClicar: () => setExcluir(p) },
    ]),
  ];

  return (
    <>
      <PageHeader titulo="Catálogo" subtitulo="Produtos, serviços e preços usados em vendas e propostas. Cada categoria é um catálogo.">
        <Button variant="outline" onClick={() => setOrganizar(!organizar)}>{organizar ? "Fechar organização" : "Catálogos e unidades"}</Button>
        <Button onClick={novo}>Novo item</Button>
      </PageHeader>
      {organizar && (
        <section className="grid gap-6 rounded-xl border bg-card p-5 lg:grid-cols-2">
          <ListaChips titulo="Catálogos (categorias)" ajuda="Adicione uma categoria para criar um catálogo novo. Remover não apaga os itens." itens={config.categorias} aoMudar={(categorias) => void salvarConfig(config, { categorias })} />
          <ListaChips titulo="Unidades de medida" ajuda="Usadas nos itens e nas vendas (un, m², serviço…)." itens={config.unidades} aoMudar={(unidades) => void salvarConfig(config, { unidades })} />
          <div className="flex flex-wrap items-center gap-3 lg:col-span-2">
            <Button variant="outline" onClick={() => void carregarCatalogo()}>Carregar catálogo oficial TCH</Button>
            <span className="text-[13px] text-muted-foreground">Inclui os itens oficiais que faltam e completa códigos e especificações vazios. Não altera preços nem apaga nada.</span>
          </div>
        </section>
      )}
      <Abas ativa={categoria} aoMudar={setCategoria} abas={[
        { id: "todos", label: "Todos", n: produtos.length },
        ...categorias.map((c) => ({ id: c, label: c, n: produtos.filter((p) => p.categoria === c).length })),
      ]} />
      <DataTable
        colunas={colunas} dados={lista} busca={(p) => `${p.nome} ${p.codigo ?? ""} ${p.descricao ?? ""} ${p.categoria}`}
        vazio={<EmptyState titulo="Nenhum item neste catálogo" descricao="Cadastre um item ou carregue o catálogo oficial TCH."><div className="flex gap-2"><Button onClick={novo}>Novo item</Button><Button variant="outline" onClick={() => void carregarCatalogo()}>Carregar catálogo TCH</Button></div></EmptyState>}
      />
      <FormDrawer
        aberto={!!editar} aoFechar={() => setEditar(null)} titulo={editar?.id ? "Editar item" : "Novo item"} schema={produtoSchema} valores={editar ?? {}}
        campos={[
          { nome: "nome", rotulo: "Nome" },
          { nome: "categoria", rotulo: "Catálogo", tipo: "select", opcoes: categorias, largura: "meia" },
          { nome: "codigo", rotulo: "Código / SKU", largura: "meia" },
          { nome: "descricao", rotulo: "Especificações", tipo: "area", ajuda: "Medidas, capacidade, itens inclusos. Vai junto para a venda e a proposta." },
          { nome: "precoReferencia", rotulo: "Preço de tabela", tipo: "dinheiro", largura: "meia", ajuda: "Pix e 12x são calculados a partir dele. Zero = sob consulta." },
          { nome: "unidade", rotulo: "Unidade", tipo: "select", opcoes: config.unidades, largura: "meia" },
          { nome: "custoReferencia", rotulo: "Custo de referência", tipo: "dinheiro", largura: "meia", ajuda: "Para calcular a margem da venda." },
          { nome: "opcoesTexto", rotulo: "Opções com preço próprio (madeiras, variações)", tipo: "area", ajuda: "Uma por linha, no formato Nome: preço. Ex.: Ipê comercial: 697. Sem preço = a consultar. Na venda e na proposta, a opção escolhida ajusta o valor." },
          { nome: "precoAprovado", rotulo: "Preço aprovado (pode ofertar)", tipo: "check" },
        ]}
        extra={<FotoProduto key={editar?.id ?? "novo"} valor={foto} aoMudar={setFoto} />}
        salvar={async (x) => {
          const { opcoesTexto, ...resto } = x as typeof x & { opcoesTexto?: string };
          const dados = { ...resto, opcoes: textoParaOpcoes(opcoesTexto), precoAprovado: !!x.precoAprovado, codigo: x.codigo || undefined, descricao: x.descricao || undefined, imagem: foto } as unknown as NovoRegistro<ProdutoServico>;
          if (editar?.id) await repos.produtos.update(editar.id, dados);
          else await repos.produtos.create(dados);
          toast.success("Item salvo no catálogo.");
        }}
      />
      <ConfirmDialog aberto={!!excluir} titulo="Excluir este item do catálogo?" descricao={`${excluir?.nome}. Vendas e propostas já feitas não mudam.`} confirmar="Excluir" aoCancelar={() => setExcluir(null)} aoConfirmar={() => { void repos.produtos.remove(excluir!.id); setExcluir(null); }} />
    </>
  );
}
