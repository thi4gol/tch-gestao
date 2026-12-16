"use client";
// Fornecedores: cadastro de quem fornece materiais e serviços, com o total pago e o que está em aberto nas contas a pagar.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Abas, ConfirmDialog, EmptyState, LoadingState, MetricStrip, PageHeader, StatusBadge } from "@/components/common";
import { DataTable, acoes, type Coluna } from "@/components/data-table";
import { FormDrawer } from "@/components/form-drawer";
import { limpar } from "@/features/schemas";
import { despesaAberta } from "@/lib/financeiro";
import { formatarBRL, hoje, lerPrazos } from "@/lib/format";
import { pode } from "@/lib/permissoes";
import { repos, useDados, useUsuarioAtual } from "@/services/repository";
import { CATEGORIAS_FORNECEDOR, type Fornecedor } from "@/types/domain";

const fornecedorSchema = z.object({
  nome: z.string().trim().min(1, "Informe o nome."),
  documento: z.string().optional(),
  categoria: z.string().min(1, "Escolha a categoria."),
  contato: z.string().optional(),
  telefone: z.string().optional(),
  email: z.union([z.literal(""), z.string().email("E-mail inválido.")]).optional(),
  site: z.string().optional(),
  cidade: z.string().optional(),
  estado: z.string().optional(),
  endereco: z.string().optional(),
  pix: z.string().optional(),
  dadosBancarios: z.string().optional(),
  prazoEntrega: z.string().optional(),
  condicoes: z.string().optional(),
  prazoBoleto: z.string().optional().refine((v) => !v?.trim() || lerPrazos(v) !== null, "Escreva os dias em ordem crescente, ex.: 7-14-21."),
  ativo: z.boolean().optional(),
  observacoes: z.string().optional(),
});

const digitos = (s?: string) => (s ?? "").replace(/\D/g, "");
const linkWhats = (tel?: string) => {
  const d = digitos(tel);
  if (!d) return null;
  return `https://wa.me/${d.startsWith("55") && d.length > 11 ? d : `55${d}`}`;
};
const norm = (s?: string) => (s ?? "").trim().toLowerCase();

export default function FornecedoresPage() {
  const { pronto, fornecedores, despesas } = useDados();
  const usuario = useUsuarioAtual();
  const router = useRouter();
  const [situacao, setSituacao] = useState<"ativos" | "inativos" | "todos">("ativos");
  const [editar, setEditar] = useState<Fornecedor | "novo" | null>(null);
  const [excluir, setExcluir] = useState<Fornecedor | null>(null);
  if (!pronto) return <LoadingState />;

  const ano = hoje().slice(0, 4);
  const linhas = fornecedores.map((f) => {
    const contas = despesas.filter((d) => !d.cancelada && norm(d.fornecedor) === norm(f.nome));
    return {
      id: f.id, f, nome: f.nome, categoria: f.categoria, contato: f.contato ?? "", telefone: f.telefone ?? "",
      local: [f.cidade, f.estado].filter(Boolean).join("/"), situacao: f.ativo ? "Ativo" : "Inativo",
      pago: contas.reduce((s, d) => s + d.valorPago, 0),
      pagoAno: contas.filter((d) => (d.pagoEm ?? d.competencia ?? "").startsWith(ano)).reduce((s, d) => s + d.valorPago, 0),
      aberto: contas.reduce((s, d) => s + despesaAberta(d), 0),
    };
  }).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  type Linha = (typeof linhas)[number];
  const visiveis = linhas.filter((l) => situacao === "todos" || (situacao === "ativos") === l.f.ativo);

  const alternar = (f: Fornecedor) => void repos.fornecedores.update(f.id, { ativo: !f.ativo }).then(() => toast.success(f.ativo ? "Fornecedor inativado." : "Fornecedor reativado."));
  const pedirExclusao = (f: Fornecedor) => {
    if (!pode(usuario, "registros.excluir")) return void toast.error("Você não tem permissão para excluir registros.");
    setExcluir(f);
  };

  const colunas: Coluna<Linha>[] = [
    { accessorKey: "nome", header: "Nome", cell: ({ row }) => <span className="font-medium">{row.original.nome}</span> },
    { accessorKey: "categoria", header: "Categoria", meta: { filtro: "opcoes" } },
    { id: "documento", header: "CPF/CNPJ", accessorFn: (l) => l.f.documento ?? "", cell: ({ row }) => row.original.f.documento || "—", meta: { larga: true } },
    { id: "email", header: "E-mail", accessorFn: (l) => l.f.email ?? "", cell: ({ row }) => row.original.f.email || "—", meta: { larga: true } },
    { accessorKey: "contato", header: "Contato", cell: ({ row }) => row.original.contato || "—", meta: { secundaria: true } },
    {
      accessorKey: "telefone", header: "Telefone", cell: ({ row }) => {
        const link = linkWhats(row.original.telefone);
        return row.original.telefone ? (
          <span className="whitespace-nowrap">{row.original.telefone}{link && <> · <a href={link} target="_blank" rel="noopener noreferrer" className="text-primary underline-offset-2 hover:underline" onClick={(e) => e.stopPropagation()}>WhatsApp</a></>}</span>
        ) : "—";
      },
    },
    { accessorKey: "local", header: "Cidade/UF", cell: ({ row }) => row.original.local || "—", meta: { secundaria: true } },
    { accessorKey: "situacao", header: "Situação", meta: { filtro: "opcoes" }, cell: ({ row }) => <StatusBadge texto={row.original.situacao} tom={row.original.f.ativo ? "ok" : "neutro"} /> },
    { accessorKey: "pago", header: "Total pago", cell: ({ row }) => formatarBRL(row.original.pago), meta: { direita: true, filtro: "valor" } },
    { accessorKey: "aberto", header: "Em aberto", cell: ({ row }) => (row.original.aberto ? formatarBRL(row.original.aberto) : "—"), meta: { direita: true, filtro: "valor" } },
    acoes<Linha>((l) => [
      { rotulo: "Editar", aoClicar: () => setEditar(l.f) },
      { rotulo: "Lançar conta a pagar", aoClicar: () => router.push(`/financeiro?aba=pagar&fornecedor=${encodeURIComponent(l.nome)}`) },
      { rotulo: l.f.ativo ? "Inativar" : "Reativar", aoClicar: () => alternar(l.f) },
      { rotulo: "Excluir", perigo: true, aoClicar: () => pedirExclusao(l.f) },
    ]),
  ];

  const atualId = editar && editar !== "novo" ? editar.id : undefined;

  return (
    <>
      <PageHeader titulo="Fornecedores" subtitulo="Quem fornece materiais e serviços, quanto já foi pago e o que está em aberto.">
        <Button onClick={() => setEditar("novo")}>Novo fornecedor</Button>
      </PageHeader>
      <MetricStrip itens={[
        { rotulo: "Fornecedores ativos", valor: String(linhas.filter((l) => l.f.ativo).length), nota: `${linhas.length} cadastrados` },
        { rotulo: `Pago em ${ano}`, valor: formatarBRL(linhas.reduce((s, l) => s + l.pagoAno, 0)) },
        { rotulo: "Em aberto", valor: formatarBRL(linhas.reduce((s, l) => s + l.aberto, 0)), nota: "Contas a pagar dos fornecedores" },
      ]} />
      <Abas ativa={situacao} aoMudar={setSituacao} abas={[
        { id: "ativos", label: "Ativos", n: linhas.filter((l) => l.f.ativo).length },
        { id: "inativos", label: "Inativos", n: linhas.filter((l) => !l.f.ativo).length },
        { id: "todos", label: "Todos", n: linhas.length },
      ]} />
      <DataTable
        colunas={colunas} dados={visiveis} tamanho={20} filtrosColuna aoAbrir={(l) => setEditar(l.f)}
        busca={(l) => `${l.nome} ${l.categoria} ${l.f.cidade ?? ""} ${l.f.documento ?? ""} ${digitos(l.f.documento)}`}
        filtros={[{ rotulo: "Categoria", opcoes: Object.fromEntries(CATEGORIAS_FORNECEDOR.map((c) => [c, c])), valor: (l) => l.categoria }]}
        vazio={<EmptyState titulo="Nenhum fornecedor por aqui" descricao="Cadastre madeireiras, fabricantes, transportadoras e prestadores de serviço."><Button onClick={() => setEditar("novo")}>Novo fornecedor</Button></EmptyState>}
      />

      <FormDrawer
        aberto={!!editar} aoFechar={() => setEditar(null)} titulo={editar === "novo" ? "Novo fornecedor" : "Editar fornecedor"} schema={fornecedorSchema}
        valores={editar && editar !== "novo" ? { ...editar } : { categoria: CATEGORIAS_FORNECEDOR[0], ativo: true }}
        campos={[
          { nome: "nome", rotulo: "Nome" },
          { nome: "documento", rotulo: "CPF ou CNPJ", tipo: "documento", largura: "meia" },
          { nome: "categoria", rotulo: "Categoria", tipo: "select", opcoes: CATEGORIAS_FORNECEDOR, largura: "meia" },
          { nome: "contato", rotulo: "Pessoa de contato", largura: "meia" },
          { nome: "telefone", rotulo: "Telefone", tipo: "tel", largura: "meia" },
          { nome: "email", rotulo: "E-mail", tipo: "email", largura: "meia" },
          { nome: "site", rotulo: "Site", tipo: "url", largura: "meia", mais: true },
          { nome: "cidade", rotulo: "Cidade", largura: "meia" },
          { nome: "estado", rotulo: "UF", largura: "meia" },
          { nome: "endereco", rotulo: "Endereço", mais: true },
          { nome: "pix", rotulo: "Chave Pix", largura: "meia" },
          { nome: "prazoEntrega", rotulo: "Prazo de entrega", largura: "meia" },
          { nome: "dadosBancarios", rotulo: "Dados bancários", tipo: "area", mais: true },
          { nome: "prazoBoleto", rotulo: "Prazo padrão dos boletos (dias)", largura: "meia", ajuda: "Ex.: 7-14-21. Preenche sozinho a conta a pagar deste fornecedor." },
          { nome: "condicoes", rotulo: "Condições de pagamento", tipo: "area", mais: true },
          { nome: "ativo", rotulo: "Ativo", tipo: "check" },
          { nome: "observacoes", rotulo: "Observações", tipo: "area", mais: true },
        ]}
        aviso={(v) => {
          const nome = norm(v.nome as string | undefined);
          const doc = digitos(v.documento as string | undefined);
          const outro = fornecedores.find((f) => f.id !== atualId && ((nome && norm(f.nome) === nome) || (doc && digitos(f.documento) === doc)));
          return outro ? `Já existe um fornecedor com este ${nome && norm(outro.nome) === nome ? "nome" : "documento"}: ${outro.nome}.` : null;
        }}
        salvar={async (x) => {
          const v = limpar(x);
          const dados = { ...v, nome: x.nome.trim(), categoria: x.categoria, ativo: x.ativo !== false };
          if (editar && editar !== "novo") await repos.fornecedores.update(editar.id, dados);
          else await repos.fornecedores.create(dados);
        }}
      />

      <ConfirmDialog
        aberto={!!excluir} titulo={`Excluir ${excluir?.nome ?? "fornecedor"}?`}
        descricao="O cadastro será removido. As contas a pagar já lançadas continuam no financeiro com o nome do fornecedor."
        confirmar="Excluir" aoCancelar={() => setExcluir(null)}
        aoConfirmar={() => {
          const f = excluir;
          setExcluir(null);
          if (f) void repos.fornecedores.remove(f.id).then(() => toast.success("Fornecedor excluído.")).catch(() => toast.error("Não foi possível excluir o fornecedor."));
        }}
      />
    </>
  );
}
