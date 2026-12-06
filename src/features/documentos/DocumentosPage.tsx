"use client";
// Central de documentos: escolhe o registro e abre a prévia. Cada documento gerado fica no histórico.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Abas, EmptyState, LinkBotao, LoadingState, PageHeader, StatusBadge } from "@/components/common";
import { DataTable, type Coluna } from "@/components/data-table";
import { totalFinal, vendaContada } from "@/lib/calc";
import { formatarBRL, formatarData, formatarDataHora } from "@/lib/format";
import { podeEnviar } from "@/features/propostas/PropostasPage";
import { useDados } from "@/services/repository";
import { STATUS_PROPOSTA, STATUS_VENDA, TIPOS_DOCUMENTO } from "@/types/domain";

type Aba = "propostas" | "recibos" | "resumos" | "entregas" | "relatorios" | "historico";
const ver = (tipo: string, id: string) => `/documentos/visualizar?tipo=${tipo}&id=${id}`;

export default function DocumentosPage() {
  const dados = useDados();
  const router = useRouter();
  const [aba, setAba] = useState<Aba>("propostas");
  if (!dados.pronto) return <LoadingState />;
  const nome = (id?: string) => dados.clientes.find((c) => c.id === id)?.nome ?? "—";

  const propostas = dados.propostas.map((p) => ({ id: p.id, codigo: p.codigo, cliente: nome(p.clienteId), data: p.data, total: totalFinal(p), status: p.status, liberada: podeEnviar(p) }));
  const colProp: Coluna<(typeof propostas)[number]>[] = [
    { accessorKey: "codigo", header: "Proposta", cell: ({ row }) => <span className="font-medium">{row.original.codigo}</span> },
    { accessorKey: "cliente", header: "Cliente" },
    { accessorKey: "data", header: "Emissão", cell: ({ row }) => formatarData(row.original.data), meta: { media: true } },
    { accessorKey: "total", header: "Total", cell: ({ row }) => formatarBRL(row.original.total), meta: { direita: true } },
    { accessorKey: "status", header: "Situação", cell: ({ row }) => <StatusBadge texto={row.original.liberada ? STATUS_PROPOSTA[row.original.status] : "Prévia interna"} tom={row.original.liberada ? "ok" : "neutro"} /> },
  ];

  const recibos = dados.pagamentos.filter((p) => p.valorRecebido > 0).map((p) => {
    const v = dados.vendas.find((x) => x.id === p.vendaId);
    return { id: p.id, venda: v?.codigo ?? "—", cliente: nome(v?.clienteId), data: p.recebidoEm ?? p.vencimento, valor: p.valorRecebido, forma: p.forma, estornado: !!p.estornado };
  }).sort((a, b) => b.data.localeCompare(a.data));
  const colRec: Coluna<(typeof recibos)[number]>[] = [
    { accessorKey: "venda", header: "Venda", cell: ({ row }) => <span className="font-medium">{row.original.venda}</span> },
    { accessorKey: "cliente", header: "Cliente" },
    { accessorKey: "data", header: "Último recebimento", cell: ({ row }) => formatarData(row.original.data) },
    { accessorKey: "forma", header: "Forma", meta: { media: true } },
    { accessorKey: "valor", header: "Recebido", cell: ({ row }) => formatarBRL(row.original.valor), meta: { direita: true } },
    { id: "s", header: "Situação", cell: ({ row }) => <StatusBadge texto={row.original.estornado ? "Estornado" : "Válido"} tom={row.original.estornado ? "alerta" : "ok"} /> },
  ];

  const vendas = dados.vendas.filter((v) => v.status !== "rascunho").map((v) => ({ id: v.id, codigo: v.codigo, cliente: nome(v.clienteId), data: v.data, total: totalFinal(v), status: v.status, contada: vendaContada(v) }));
  const colVen: Coluna<(typeof vendas)[number]>[] = [
    { accessorKey: "codigo", header: "Venda", cell: ({ row }) => <span className="font-medium">{row.original.codigo}</span> },
    { accessorKey: "cliente", header: "Cliente" },
    { accessorKey: "data", header: "Data", cell: ({ row }) => formatarData(row.original.data), meta: { media: true } },
    { accessorKey: "total", header: "Total", cell: ({ row }) => formatarBRL(row.original.total), meta: { direita: true } },
    { accessorKey: "status", header: "Situação", cell: ({ row }) => <StatusBadge texto={STATUS_VENDA[row.original.status]} tom={row.original.contada ? "ok" : "neutro"} /> },
  ];

  const historico = dados.documentos;
  const colHist: Coluna<(typeof historico)[number]>[] = [
    { accessorKey: "criadoEm", header: "Gerado em", cell: ({ row }) => formatarDataHora(row.original.criadoEm) },
    { accessorKey: "tipo", header: "Tipo", cell: ({ row }) => TIPOS_DOCUMENTO[row.original.tipo], meta: { media: true } },
    { accessorKey: "titulo", header: "Documento", cell: ({ row }) => <span className="font-medium">{row.original.titulo}</span> },
    { accessorKey: "acao", header: "Ação" },
    { accessorKey: "por", header: "Por", meta: { secundaria: true } },
  ];

  const vazio = (t: string) => <EmptyState titulo={t} />;
  return (
    <>
      <PageHeader titulo="Documentos" subtitulo="Propostas, recibos, resumos e ordens em A4, com prévia antes de imprimir ou exportar." />
      <Abas ativa={aba} aoMudar={setAba} abas={[
        { id: "propostas", label: "Propostas", n: propostas.length }, { id: "recibos", label: "Recibos", n: recibos.length }, { id: "resumos", label: "Resumos de venda" },
        { id: "entregas", label: "Ordens de entrega" }, { id: "relatorios", label: "Relatórios" }, { id: "historico", label: "Histórico", n: historico.length },
      ]} />
      {aba === "propostas" && <DataTable colunas={colProp} dados={propostas} busca={(p) => `${p.codigo} ${p.cliente}`} aoAbrir={(p) => router.push(ver("proposta", p.id))} vazio={vazio("Nenhuma proposta cadastrada")} />}
      {aba === "recibos" && <DataTable colunas={colRec} dados={recibos} busca={(r) => `${r.venda} ${r.cliente}`} aoAbrir={(r) => router.push(ver("recibo", r.id))} vazio={vazio("Nenhum recebimento registrado")} />}
      {aba === "resumos" && <DataTable colunas={colVen} dados={vendas} busca={(v) => `${v.codigo} ${v.cliente}`} aoAbrir={(v) => router.push(ver("resumo_venda", v.id))} vazio={vazio("Nenhuma venda")} />}
      {aba === "entregas" && <DataTable colunas={colVen} dados={vendas.filter((v) => v.contada)} busca={(v) => `${v.codigo} ${v.cliente}`} aoAbrir={(v) => router.push(ver("entrega", v.id))} vazio={vazio("Nenhuma venda confirmada")} />}
      {aba === "relatorios" && (
        <EmptyState titulo="Relatórios para impressão" descricao="Escolha o relatório e os filtros em Relatórios; use “Visualizar e imprimir” para abrir a prévia com os mesmos números.">
          <LinkBotao href="/relatorios">Abrir Relatórios</LinkBotao>
        </EmptyState>
      )}
      {aba === "historico" && <DataTable colunas={colHist} dados={historico} busca={(h) => `${h.titulo} ${h.por}`} aoAbrir={(h) => router.push(h.href)} vazio={vazio("Nenhum documento gerado ainda")} />}
      <p className="text-[13px] text-muted-foreground">Clique em uma linha para abrir a pré-visualização.</p>
    </>
  );
}
