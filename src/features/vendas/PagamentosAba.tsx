"use client";
// Aba "Pagamentos" de Vendas: todas as parcelas, quem já pagou, quem não pagou e o aviso pronto no WhatsApp.
import { useExclusao } from "@/services/exclusao";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Abas, EmptyState, MetricStrip, StatusBadge, classeCampo } from "@/components/common";
import { DataTable, acoes, type Coluna } from "@/components/data-table";
import { salvarConfig } from "@/features/configuracoes/ConfiguracoesPage";
import { usePainelPagamento } from "@/features/pagamentos/pagamentos";
import { emAberto } from "@/lib/calc";
import { ETAPAS, MENSAGENS_PADRAO, etapa, linkWhatsapp, mensagemCobranca, type Etapa } from "@/lib/cobranca";
import { diasEntre, formatarBRL, formatarData, hoje } from "@/lib/format";
import { useConfig, useDados } from "@/services/repository";

type Filtro = "pendentes" | "atrasado" | "hoje" | "breve" | "pago" | "todos";
const TOM: Record<Etapa, "ok" | "alerta" | "neutro"> = { pago: "ok", atrasado: "alerta", hoje: "alerta", breve: "neutro", aberto: "neutro", estornado: "neutro" };

/** Aviso do topo de Vendas: quantos pagamentos pedem atenção hoje. */
export function useAlertaPagamentos() {
  const { pagamentos } = useDados();
  const { diasLembrete } = useConfig();
  const d = hoje();
  const conta = (e: Etapa) => pagamentos.filter((p) => etapa(p, d, diasLembrete) === e);
  const atrasados = conta("atrasado"), hojeL = conta("hoje"), breve = conta("breve");
  return { atrasados: atrasados.length, valorAtrasado: atrasados.reduce((s, p) => s + emAberto(p), 0), hoje: hojeL.length, breve: breve.length };
}

function Mensagens({ aoFechar }: { aoFechar: () => void }) {
  const config = useConfig();
  const [m, setM] = useState({
    mensagemLembrete: config.mensagemLembrete || MENSAGENS_PADRAO.mensagemLembrete,
    mensagemHoje: config.mensagemHoje || MENSAGENS_PADRAO.mensagemHoje,
    mensagemAtraso: config.mensagemAtraso || MENSAGENS_PADRAO.mensagemAtraso,
    diasLembrete: String(config.diasLembrete ?? 3),
  });
  const campo = (k: keyof typeof MENSAGENS_PADRAO, rotulo: string) => (
    <label className="flex flex-col gap-1 text-[13px] text-muted-foreground">{rotulo}
      <textarea rows={4} className={`${classeCampo} py-2`} value={m[k]} onChange={(e) => setM({ ...m, [k]: e.target.value })} />
    </label>
  );
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
      <div className="text-sm font-medium text-title">Mensagens de cobrança</div>
      <p className="text-[13px] text-muted-foreground">
        Use os campos entre chaves: {"{cliente}"} (primeiro nome), {"{valor}"}, {"{vencimento}"}, {"{dias}"}, {"{venda}"}, {"{forma}"} e {"{pix}"}.
      </p>
      <label className="flex w-60 flex-col gap-1 text-[13px] text-muted-foreground">Avisar quantos dias antes do vencimento
        <input type="number" min="1" max="30" className={classeCampo} value={m.diasLembrete} onChange={(e) => setM({ ...m, diasLembrete: e.target.value })} />
      </label>
      <div className="grid gap-4 lg:grid-cols-3">
        {campo("mensagemLembrete", "Perto do vencimento")}
        {campo("mensagemHoje", "No dia do vencimento")}
        {campo("mensagemAtraso", "Em atraso")}
      </div>
      <div className="flex gap-2">
        <Button onClick={() => { void salvarConfig(config, { ...m, diasLembrete: Math.min(30, Math.max(1, Number(m.diasLembrete) || 3)) }); aoFechar(); }}>Salvar mensagens</Button>
        <Button variant="outline" onClick={() => setM({ ...MENSAGENS_PADRAO, diasLembrete: "3" })}>Voltar aos textos padrão</Button>
        <Button variant="ghost" onClick={aoFechar}>Fechar</Button>
      </div>
    </section>
  );
}

export function PagamentosAba() {
  const { vendas, pagamentos, clientes } = useDados();
  const config = useConfig();
  const router = useRouter();
  const ex = useExclusao();
  const painel = usePainelPagamento(vendas, pagamentos);
  const [filtro, setFiltro] = useState<Filtro>("pendentes");
  const [editarMsgs, setEditarMsgs] = useState(false);
  const d = hoje();

  const linhas = pagamentos
    .filter((p) => vendas.find((v) => v.id === p.vendaId)?.status !== "cancelada")
    .map((p) => {
      const venda = vendas.find((v) => v.id === p.vendaId);
      const cliente = clientes.find((c) => c.id === venda?.clienteId);
      const e = etapa(p, d, config.diasLembrete);
      const falta = diasEntre(d, p.vencimento);
      const prazo = e === "atrasado" ? `${-falta} ${falta === -1 ? "dia" : "dias"} de atraso` : e === "hoje" ? "Hoje" : e === "pago" ? `Pago em ${formatarData(p.recebidoEm)}` : e === "estornado" ? "—" : `Em ${falta} ${falta === 1 ? "dia" : "dias"}`;
      return { id: p.id, p, venda, cliente, etapa: e, prazo, nomeCliente: cliente?.nome ?? "—", codigo: venda?.codigo ?? "—", vencimento: p.vencimento, valor: p.valor, aberto: emAberto(p), mensagem: mensagemCobranca(p, venda, cliente, config, d) };
    })
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  type Linha = (typeof linhas)[number];

  const soma = (l: Linha[]) => formatarBRL(l.reduce((s, x) => s + x.aberto, 0));
  const de = (e: Etapa) => linhas.filter((l) => l.etapa === e);
  const pendentes = linhas.filter((l) => ["atrasado", "hoje", "breve", "aberto"].includes(l.etapa));
  const visiveis = filtro === "todos" ? linhas : filtro === "pendentes" ? pendentes : de(filtro);

  const avisar = (l: Linha) => { if (l.mensagem) window.open(linkWhatsapp(l.cliente, l.mensagem), "_blank"); };
  const copiar = async (l: Linha) => { if (!l.mensagem) return; await navigator.clipboard.writeText(l.mensagem); toast.success("Mensagem copiada."); };

  const colunas: Coluna<Linha>[] = [
    { accessorKey: "vencimento", header: "Vencimento", cell: ({ row }) => formatarData(row.original.vencimento) },
    { accessorKey: "nomeCliente", header: "Cliente", cell: ({ row }) => <span className="font-medium">{row.original.nomeCliente}</span> },
    { accessorKey: "codigo", header: "Venda", meta: { secundaria: true } },
    { id: "forma", header: "Forma", accessorFn: (l) => l.p.forma, meta: { secundaria: true } },
    { accessorKey: "valor", header: "Valor", cell: ({ row }) => formatarBRL(row.original.valor), meta: { direita: true } },
    { accessorKey: "aberto", header: "Em aberto", cell: ({ row }) => (row.original.aberto ? formatarBRL(row.original.aberto) : "—"), meta: { direita: true } },
    { accessorKey: "etapa", header: "Situação", cell: ({ row }) => <StatusBadge texto={ETAPAS[row.original.etapa]} tom={TOM[row.original.etapa]} /> },
    { accessorKey: "prazo", header: "Prazo", meta: { secundaria: true } },
    {
      id: "avisar", header: "", cell: ({ row }) => row.original.mensagem && (
        <Button size="sm" variant={row.original.etapa === "aberto" ? "outline" : "default"} onClick={(e) => { e.stopPropagation(); avisar(row.original); }}>Avisar no WhatsApp</Button>
      ),
    },
    acoes<Linha>((l) => [
      ...(l.aberto > 0 ? [{ rotulo: "Registrar pagamento", aoClicar: () => painel.receber(l.p) }] : []),
      ...(l.mensagem ? [{ rotulo: "Copiar mensagem", aoClicar: () => void copiar(l) }] : []),
      { rotulo: "Editar parcela e histórico", aoClicar: () => painel.abrir(l.p) },
      ...(l.venda ? [{ rotulo: "Abrir venda", aoClicar: () => router.push(`/vendas/${l.venda!.id}`) }] : []),
      { rotulo: "Excluir parcela", perigo: true, aoClicar: () => ex.pedir("pagamentos", l.id, `${l.codigo} · ${formatarBRL(l.valor)}`) },
    ]),
  ];

  return (
    <>
      <MetricStrip itens={[
        { rotulo: "Atrasados", valor: soma(de("atrasado")), nota: `${de("atrasado").length} parcelas` },
        { rotulo: "Vencem hoje", valor: soma(de("hoje")), nota: `${de("hoje").length} parcelas` },
        { rotulo: `Próximos ${config.diasLembrete ?? 3} dias`, valor: soma(de("breve")), nota: `${de("breve").length} parcelas` },
        { rotulo: "A receber no total", valor: soma(pendentes), nota: `${pendentes.length} parcelas` },
      ]} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Abas ativa={filtro} aoMudar={setFiltro} abas={[
          { id: "pendentes", label: "Não pagos", n: pendentes.length },
          { id: "atrasado", label: "Atrasados", n: de("atrasado").length },
          { id: "hoje", label: "Vencem hoje", n: de("hoje").length },
          { id: "breve", label: "Vencem em breve", n: de("breve").length },
          { id: "pago", label: "Pagos", n: de("pago").length },
          { id: "todos", label: "Todos", n: linhas.length },
        ]} />
        <Button variant="outline" onClick={() => setEditarMsgs(!editarMsgs)}>Mensagens de cobrança</Button>
      </div>
      {editarMsgs && <Mensagens aoFechar={() => setEditarMsgs(false)} />}
      <DataTable
        colunas={colunas} dados={visiveis} tamanho={20} aoAbrir={(l) => painel.abrir(l.p)}
        busca={(l) => `${l.nomeCliente} ${l.codigo} ${l.p.forma}`}
        vazio={<EmptyState titulo={filtro === "pendentes" ? "Nenhum pagamento em aberto" : "Nada nesta lista"} descricao="As parcelas são criadas em cada venda, em Pagamentos." />}
      />
      {painel.paineis}
      {ex.dialogo}
    </>
  );
}
