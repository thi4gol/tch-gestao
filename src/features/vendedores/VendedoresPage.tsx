"use client";
// Vendedores: quem vendeu, por qual empresa (TCH Experiência ou Cabana TCH) e a comissão de cada venda, paga ou a pagar.
import { useExclusao } from "@/services/exclusao";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Abas, EmptyState, LoadingState, MetricStrip, PageHeader, StatusBadge, classeCampo, classeCard, periodoDoPreset, type PresetPeriodo } from "@/components/common";
import { DataTable, acoes, type Coluna } from "@/components/data-table";
import { FormDrawer } from "@/components/form-drawer";
import { totalFinal, vendaContada } from "@/lib/calc";
import { formatarBRL, formatarData, hoje } from "@/lib/format";
import { cn } from "@/lib/utils";
import { repos, useDados } from "@/services/repository";
import { EMPRESAS, type Venda, type Vendedor } from "@/types/domain";

const vendedorSchema = z.object({
  nome: z.string().trim().min(1, "Informe o nome."),
  empresa: z.string().min(1, "Escolha a empresa."),
  comissaoPct: z.coerce.number().min(0, "Use 0 ou mais.").max(100, "No máximo 100%."),
  telefone: z.string().optional(),
  ativo: z.boolean().optional(),
  observacoes: z.string().optional(),
});

const comissaoSchema = z.object({
  vendedorId: z.string().optional(),
  empresa: z.string().min(1, "Escolha a empresa."),
  valor: z.number().int().min(0),
  paga: z.boolean().optional(),
  pagaEm: z.string().optional(),
  observacoes: z.string().optional(),
});

/** Comissão sugerida: percentual padrão do vendedor sobre o total da venda. */
export const comissaoSugerida = (v: Pick<Venda, "itens" | "acrescimos" | "frete" | "instalacao">, vend?: Pick<Vendedor, "comissaoBps">) =>
  vend ? Math.round((totalFinal(v) * vend.comissaoBps) / 10000) : 0;

const pct = (bps: number) => `${(bps / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;

const situacaoDa = (v: Venda) => (!v.vendedorId ? "Sem vendedor" : !v.comissao?.valor ? "Sem comissão" : v.comissao.paga ? "Paga" : "A pagar");

const rotuloFiltro = "flex flex-col gap-1 text-[13px] text-muted-foreground";
const SEM_VENDEDOR = "sem";
const SITUACOES = ["A pagar", "Paga", "Sem vendedor", "Sem comissão"] as const;
const PERIODOS: Record<"todos" | PresetPeriodo, string> = {
  todos: "Todo o período", hoje: "Hoje", semana: "Esta semana", "7d": "Últimos 7 dias", mes: "Este mês", anterior: "Mês anterior", trimestre: "Este trimestre", ano: "Este ano", custom: "Personalizado",
};
const FILTROS_VAZIOS = { vendedor: "", situacao: "", periodo: "todos" as keyof typeof PERIODOS, de: "", ate: "" };

export default function VendedoresPage() {
  const { pronto, vendas, vendedores, clientes } = useDados();
  const router = useRouter();
  const ex = useExclusao();
  const [empresa, setEmpresa] = useState<string>("todas");
  const [aba, setAba] = useState<"comissoes" | "vendedores">("comissoes");
  const [filtros, setFiltros] = useState(FILTROS_VAZIOS);
  const [editarVendedor, setEditarVendedor] = useState<Vendedor | "novo" | null>(null);
  const [editarComissao, setEditarComissao] = useState<Venda | null>(null);
  if (!pronto) return <LoadingState />;

  const nomeVendedor = (id?: string) => vendedores.find((x) => x.id === id)?.nome;
  const daEmpresa = (e?: string) => empresa === "todas" || (e ?? "TCH Experiência") === empresa;
  // Filtros valem para os cartões, a lista de comissões e os totais por vendedor.
  const noPeriodo = (v: Venda) => (!filtros.de || v.data.slice(0, 10) >= filtros.de) && (!filtros.ate || v.data.slice(0, 10) <= filtros.ate);
  const doVendedor = (id?: string) => !filtros.vendedor || (filtros.vendedor === SEM_VENDEDOR ? !id : id === filtros.vendedor);
  const vendasValidas = vendas.filter((v) => vendaContada(v) && daEmpresa(v.empresa) && noPeriodo(v) && doVendedor(v.vendedorId));
  const filtrando = !!(filtros.vendedor || filtros.situacao || filtros.periodo !== "todos");
  const mudarPeriodo = (p: keyof typeof PERIODOS) =>
    setFiltros({ ...filtros, periodo: p, ...(p === "todos" ? { de: "", ate: "" } : p === "custom" ? {} : periodoDoPreset(p)) });
  const mudarEmpresa = (e: string) => {
    setEmpresa(e);
    // O vendedor escolhido pode não ser da nova empresa: nesse caso o filtro dele sai.
    const x = vendedores.find((y) => y.id === filtros.vendedor);
    if (x && e !== "todas" && x.empresa !== e) setFiltros({ ...filtros, vendedor: "" });
  };

  const linhas = vendasValidas.map((v) => ({
    id: v.id, v, codigo: v.codigo, data: v.data, cliente: clientes.find((c) => c.id === v.clienteId)?.nome ?? "—",
    total: totalFinal(v), empresa: v.empresa ?? "TCH Experiência", vendedor: nomeVendedor(v.vendedorId) ?? "—",
    comissao: v.comissao?.valor ?? 0, situacao: situacaoDa(v),
  })).filter((l) => !filtros.situacao || l.situacao === filtros.situacao).sort((a, b) => b.data.localeCompare(a.data));
  type Linha = (typeof linhas)[number];

  const somaComissao = (f: (l: Linha) => boolean) => linhas.filter(f).reduce((s, l) => s + l.comissao, 0);
  const pagar = (v: Venda) => void repos.vendas.update(v.id, { comissao: { ...v.comissao!, paga: true, pagaEm: hoje() } }).then(() => toast.success("Comissão marcada como paga."));

  const colunasComissao: Coluna<Linha>[] = [
    { accessorKey: "codigo", header: "Venda", cell: ({ row }) => <span className="font-medium">{row.original.codigo}</span> },
    { accessorKey: "data", header: "Data", cell: ({ row }) => formatarData(row.original.data), meta: { secundaria: true, filtro: "data" } },
    { accessorKey: "cliente", header: "Cliente" },
    { accessorKey: "empresa", header: "Empresa", meta: { filtro: "opcoes" } },
    { accessorKey: "vendedor", header: "Vendedor", meta: { filtro: "opcoes" } },
    { accessorKey: "total", header: "Total da venda", cell: ({ row }) => formatarBRL(row.original.total), meta: { direita: true, filtro: "valor" } },
    { accessorKey: "comissao", header: "Comissão", cell: ({ row }) => (row.original.comissao ? formatarBRL(row.original.comissao) : "—"), meta: { direita: true, filtro: "valor" } },
    { accessorKey: "situacao", header: "Situação", cell: ({ row }) => <StatusBadge texto={row.original.situacao === "Paga" && row.original.v.comissao?.pagaEm ? `Paga em ${formatarData(row.original.v.comissao.pagaEm)}` : row.original.situacao} tom={row.original.situacao === "Paga" ? "ok" : row.original.situacao === "A pagar" ? "alerta" : "neutro"} />, meta: { filtro: "opcoes" } },
    acoes<Linha>((l) => [
      { rotulo: "Informar vendedor e comissão", aoClicar: () => setEditarComissao(l.v) },
      ...(l.situacao === "A pagar" ? [{ rotulo: "Marcar comissão como paga", aoClicar: () => pagar(l.v) }] : []),
      { rotulo: "Abrir venda", aoClicar: () => router.push(`/vendas/${l.id}`) },
    ]),
  ];

  const porVendedor = vendedores.filter((x) => daEmpresa(x.empresa) && doVendedor(x.id)).map((x) => {
    const dele = vendas.filter((v) => vendaContada(v) && v.vendedorId === x.id && noPeriodo(v) && (!filtros.situacao || situacaoDa(v) === filtros.situacao));
    return {
      id: x.id, x, nome: x.nome, empresa: x.empresa, pct: x.comissaoBps, vendas: dele.length, vendido: dele.reduce((s, v) => s + totalFinal(v), 0),
      paga: dele.reduce((s, v) => s + (v.comissao?.paga ? v.comissao.valor : 0), 0), aPagar: dele.reduce((s, v) => s + (v.comissao && !v.comissao.paga ? v.comissao.valor : 0), 0),
    };
  });
  type LinhaV = (typeof porVendedor)[number];
  const colunasVendedor: Coluna<LinhaV>[] = [
    { accessorKey: "nome", header: "Vendedor", cell: ({ row }) => <span className="font-medium">{row.original.nome}{!row.original.x.ativo && <span className="text-muted-foreground"> (inativo)</span>}</span> },
    { accessorKey: "empresa", header: "Empresa", meta: { filtro: "opcoes" } },
    { accessorKey: "pct", header: "Comissão padrão", cell: ({ row }) => pct(row.original.pct), meta: { direita: true, filtro: false } },
    { accessorKey: "vendas", header: "Vendas", meta: { direita: true } },
    { accessorKey: "vendido", header: "Total vendido", cell: ({ row }) => formatarBRL(row.original.vendido), meta: { direita: true, filtro: "valor" } },
    { accessorKey: "paga", header: "Comissão paga", cell: ({ row }) => formatarBRL(row.original.paga), meta: { direita: true, filtro: "valor" } },
    { accessorKey: "aPagar", header: "A pagar", cell: ({ row }) => formatarBRL(row.original.aPagar), meta: { direita: true, filtro: "valor" } },
    acoes<LinhaV>((l) => [
      { rotulo: "Editar", aoClicar: () => setEditarVendedor(l.x) },
      { rotulo: l.x.ativo ? "Inativar" : "Reativar", aoClicar: () => void repos.vendedores.update(l.id, { ativo: !l.x.ativo }) },
      { rotulo: "Excluir vendedor", perigo: true, aoClicar: () => ex.pedir("vendedores", l.id, l.x.nome) },
    ]),
  ];

  const ativos = vendedores.filter((x) => x.ativo || x.id === editarComissao?.vendedorId);
  const opcoesVendedor = Object.fromEntries([["", "Sem vendedor"], ...ativos.map((x) => [x.id, `${x.nome} · ${x.empresa} · ${pct(x.comissaoBps)}`])]);

  const semResultado = <EmptyState titulo="Sem resultados para estes filtros" descricao="Ajuste ou limpe os filtros acima." />;

  return (
    <>
      <PageHeader titulo="Vendedores" subtitulo="Quem vendeu, por qual empresa e a comissão de cada venda.">
        <Button onClick={() => setEditarVendedor("novo")}>Novo vendedor</Button>
      </PageHeader>
      <Abas ativa={empresa} aoMudar={mudarEmpresa} abas={[{ id: "todas", label: "Todas as empresas" }, ...EMPRESAS.map((e) => ({ id: e, label: e }))]} />
      <section aria-label="Filtros" className={cn(classeCard, "flex flex-wrap items-end gap-3")}>
        <div role="group" aria-label="Vendedor" className={cn(rotuloFiltro, "w-full")}>Vendedor
          <div className="flex flex-wrap gap-2">
            {[{ id: "", nome: "Todos" }, ...vendedores.filter((x) => daEmpresa(x.empresa)).sort((a, b) => a.nome.localeCompare(b.nome)).map((x) => ({ id: x.id, nome: x.ativo ? x.nome : `${x.nome} (inativo)` })), { id: SEM_VENDEDOR, nome: "Sem vendedor" }].map((x) => (
              <Button key={x.id} type="button" variant={filtros.vendedor === x.id ? "default" : "outline"} aria-pressed={filtros.vendedor === x.id} onClick={() => setFiltros({ ...filtros, vendedor: x.id })}>{x.nome}</Button>
            ))}
          </div>
        </div>
        <label className={cn(rotuloFiltro, "min-w-40 flex-1")}>Situação da comissão
          <select className={classeCampo} value={filtros.situacao} onChange={(e) => setFiltros({ ...filtros, situacao: e.target.value })}>
            <option value="">Todas</option>
            {SITUACOES.map((x) => <option key={x}>{x}</option>)}
          </select>
        </label>
        <label className={cn(rotuloFiltro, "min-w-40 flex-1")}>Período da venda
          <select className={classeCampo} value={filtros.periodo} onChange={(e) => mudarPeriodo(e.target.value as keyof typeof PERIODOS)}>
            {Object.entries(PERIODOS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        {filtros.periodo === "custom" && (
          <>
            <label className={rotuloFiltro}>De
              <input type="date" className={classeCampo} value={filtros.de} onChange={(e) => setFiltros({ ...filtros, de: e.target.value })} />
            </label>
            <label className={rotuloFiltro}>Até
              <input type="date" className={classeCampo} value={filtros.ate} onChange={(e) => setFiltros({ ...filtros, ate: e.target.value })} />
            </label>
          </>
        )}
        {filtrando && <Button type="button" variant="ghost" onClick={() => setFiltros(FILTROS_VAZIOS)}>Limpar filtros</Button>}
      </section>
      <MetricStrip itens={[
        { rotulo: "Vendido", valor: formatarBRL(linhas.reduce((s, l) => s + l.total, 0)), nota: `${linhas.length} vendas` },
        { rotulo: "Comissões a pagar", valor: formatarBRL(somaComissao((l) => l.situacao === "A pagar")), nota: `${linhas.filter((l) => l.situacao === "A pagar").length} vendas` },
        { rotulo: "Comissões pagas", valor: formatarBRL(somaComissao((l) => l.situacao === "Paga")) },
        { rotulo: "Vendas sem vendedor", valor: String(linhas.filter((l) => l.situacao === "Sem vendedor").length), nota: "Informe para calcular a comissão" },
      ]} />
      <Abas ativa={aba} aoMudar={setAba} abas={[{ id: "comissoes", label: "Comissões por venda", n: linhas.length }, { id: "vendedores", label: "Vendedores", n: porVendedor.length }]} />
      {aba === "comissoes" ? (
        <DataTable
          colunas={colunasComissao} dados={linhas} tamanho={20} filtrosColuna aoAbrir={(l) => setEditarComissao(l.v)}
          busca={(l) => `${l.codigo} ${l.cliente} ${l.vendedor} ${l.empresa}`}
          vazio={filtrando ? semResultado : <EmptyState titulo="Nenhuma venda confirmada" descricao="As vendas confirmadas aparecem aqui para informar vendedor e comissão." />}
        />
      ) : (
        <DataTable
          colunas={colunasVendedor} dados={porVendedor} filtrosColuna aoAbrir={(l) => setEditarVendedor(l.x)} busca={(l) => `${l.nome} ${l.empresa}`}
          vazio={filtrando ? semResultado : <EmptyState titulo="Nenhum vendedor cadastrado" descricao="Cadastre os vendedores da TCH Experiência e da Cabana TCH."><Button onClick={() => setEditarVendedor("novo")}>Novo vendedor</Button></EmptyState>}
        />
      )}

      <FormDrawer
        aberto={!!editarVendedor} aoFechar={() => setEditarVendedor(null)} titulo={editarVendedor === "novo" ? "Novo vendedor" : "Editar vendedor"} schema={vendedorSchema}
        valores={editarVendedor && editarVendedor !== "novo" ? { ...editarVendedor, comissaoPct: editarVendedor.comissaoBps / 100 } : { empresa: EMPRESAS[0], comissaoPct: 5, ativo: true }}
        campos={[
          { nome: "nome", rotulo: "Nome" },
          { nome: "empresa", rotulo: "Empresa", tipo: "select", opcoes: EMPRESAS, largura: "meia" },
          { nome: "comissaoPct", rotulo: "Comissão padrão (%)", tipo: "numero", largura: "meia", ajuda: "Sugerida ao informar a comissão de uma venda. Pode ser ajustada venda a venda." },
          { nome: "telefone", rotulo: "Telefone", tipo: "tel", largura: "meia" },
          { nome: "ativo", rotulo: "Ativo", tipo: "check" },
          { nome: "observacoes", rotulo: "Observações", tipo: "area", mais: true },
        ]}
        salvar={async (x) => {
          const dados = { nome: x.nome, empresa: x.empresa, comissaoBps: Math.round(Number(x.comissaoPct) * 100), telefone: x.telefone || undefined, ativo: x.ativo !== false, observacoes: x.observacoes || undefined };
          if (editarVendedor && editarVendedor !== "novo") await repos.vendedores.update(editarVendedor.id, dados);
          else await repos.vendedores.create(dados);
          toast.success("Vendedor salvo.");
        }}
      />

      <FormDrawer
        aberto={!!editarComissao} aoFechar={() => setEditarComissao(null)} titulo={`Vendedor e comissão: ${editarComissao?.codigo ?? ""}`} schema={comissaoSchema}
        valores={editarComissao ? {
          vendedorId: editarComissao.vendedorId ?? "", empresa: editarComissao.empresa ?? "TCH Experiência", valor: editarComissao.comissao?.valor ?? 0,
          paga: editarComissao.comissao?.paga ?? false, pagaEm: editarComissao.comissao?.pagaEm ?? hoje(), observacoes: editarComissao.comissao?.observacoes ?? "",
        } : {}}
        campos={[
          { nome: "vendedorId", rotulo: "Vendedor", tipo: "select", opcoes: opcoesVendedor },
          { nome: "empresa", rotulo: "Empresa da venda", tipo: "select", opcoes: EMPRESAS, largura: "meia" },
          { nome: "valor", rotulo: "Comissão", tipo: "dinheiro", largura: "meia", ajuda: editarComissao ? `Total da venda: ${formatarBRL(totalFinal(editarComissao))}. Ao escolher o vendedor, o valor é sugerido pelo percentual dele.` : undefined },
          { nome: "paga", rotulo: "Comissão já paga ao vendedor", tipo: "check" },
          { nome: "pagaEm", rotulo: "Paga em", tipo: "data", largura: "meia", quando: (v) => !!v.paga },
          { nome: "observacoes", rotulo: "Observações", tipo: "area", mais: true },
        ]}
        preencher={(campo, v) => {
          if (campo !== "vendedorId" || !editarComissao) return null;
          const vend = vendedores.find((x) => x.id === v.vendedorId);
          return vend ? { valor: comissaoSugerida(editarComissao, vend), empresa: vend.empresa } : null;
        }}
        salvar={async (x) => {
          await repos.vendas.update(editarComissao!.id, {
            vendedorId: x.vendedorId || undefined, empresa: x.empresa,
            ...(x.vendedorId ? { responsavel: nomeVendedor(x.vendedorId) ?? editarComissao!.responsavel } : {}),
            comissao: x.valor ? { valor: x.valor, paga: !!x.paga, pagaEm: x.paga ? x.pagaEm || hoje() : undefined, observacoes: x.observacoes || undefined } : undefined,
          });
          toast.success("Venda atualizada.");
        }}
      />
      {ex.dialogo}
    </>
  );
}
