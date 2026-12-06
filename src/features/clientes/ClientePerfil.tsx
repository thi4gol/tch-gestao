"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Abas, Campos, EmptyState, FileUploader, LinkBotao, LoadingState, MetricStrip, PageHeader, StatusBadge, Vinculo } from "@/components/common";
import { resumoFinanceiro, totalFinal, valorRecebido, vendaContada } from "@/lib/calc";
import { formatarBRL, formatarData, hoje } from "@/lib/format";
import { useDados } from "@/services/repository";
import { STATUS_COMPROMISSO, STATUS_EMPREITADA, STATUS_FINANCEIRO, STATUS_PROPOSTA, STATUS_TAREFA, STATUS_VENDA, TIPOS_COMPROMISSO } from "@/types/domain";
import { ClienteDrawer } from "./ClientesPage";

type Aba = "dados" | "vendas" | "pagamentos" | "visitas" | "empreitadas" | "propostas" | "tarefas" | "arquivos";

function Linha({ href, a, b, c, d }: { href?: string; a: React.ReactNode; b?: React.ReactNode; c?: React.ReactNode; d?: React.ReactNode }) {
  const corpo = (
    <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-x-4 gap-y-0.5 border-b py-3 text-sm sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
      <span className="font-medium">{a}</span><span className="text-muted-foreground">{b}</span><span>{c}</span><span className="text-right">{d}</span>
    </div>
  );
  return href ? <Link href={href} className="block hover:bg-muted">{corpo}</Link> : corpo;
}

export default function ClientePerfil() {
  const { id } = useParams<{ id: string }>();
  const dados = useDados();
  const [aba, setAba] = useState<Aba>("dados");
  const [editar, setEditar] = useState(false);
  if (!dados.pronto) return <LoadingState />;
  const c = dados.clientes.find((x) => x.id === id);
  if (!c) return <EmptyState titulo="Cliente não encontrado" descricao="O registro pode ter sido removido."><LinkBotao href="/clientes" variant="outline">Voltar para clientes</LinkBotao></EmptyState>;

  const d = hoje();
  const vendas = dados.vendas.filter((v) => v.clienteId === id);
  const ids = new Set(vendas.map((v) => v.id));
  const pagamentos = dados.pagamentos.filter((p) => ids.has(p.vendaId));
  const visitas = dados.compromissos.filter((x) => x.clienteId === id);
  const empreitadas = dados.empreitadas.filter((e) => e.clienteId === id);
  const propostas = dados.propostas.filter((p) => p.clienteId === id);
  const tarefas = dados.tarefas.filter((t) => t.clienteId === id || (t.vendaId && ids.has(t.vendaId)));
  const contadas = vendas.filter(vendaContada);
  const contratado = contadas.reduce((s, v) => s + totalFinal(v), 0);
  const recebido = contadas.reduce((s, v) => s + resumoFinanceiro(v, dados.pagamentos, d).recebido, 0);
  const saldo = contadas.reduce((s, v) => s + resumoFinanceiro(v, dados.pagamentos, d).saldo, 0);
  const endereco = [c.rua, c.numero, c.complemento, c.bairro, c.cidade, c.estado].filter(Boolean).join(", ");
  const vazio = (t: string) => <EmptyState titulo={t} />;

  return (
    <>
      <PageHeader titulo={c.nome} subtitulo={`${c.tipo}${c.cidade ? ` · ${c.cidade}` : ""}${c.arquivado ? " · Arquivado" : ""}`}>
        <Button variant="outline" onClick={() => setEditar(true)}>Editar</Button>
        <LinkBotao href={`/agenda?novo=1&cliente=${c.id}`} variant="outline">Agendar visita</LinkBotao>
        <LinkBotao href={`/vendas/nova?cliente=${c.id}`}>Nova venda</LinkBotao>
      </PageHeader>
      <MetricStrip itens={[
        { rotulo: "Contratado acumulado", valor: formatarBRL(contratado), nota: `${contadas.length} vendas confirmadas` },
        { rotulo: "Recebido", valor: formatarBRL(recebido) },
        { rotulo: "Saldo em aberto", valor: formatarBRL(saldo) },
        { rotulo: "Visitas", valor: String(visitas.length) },
      ]} />
      <Abas ativa={aba} aoMudar={setAba} abas={[
        { id: "dados", label: "Dados" }, { id: "vendas", label: "Vendas", n: vendas.length }, { id: "pagamentos", label: "Pagamentos", n: pagamentos.length },
        { id: "visitas", label: "Visitas", n: visitas.length }, { id: "empreitadas", label: "Empreitadas", n: empreitadas.length }, { id: "propostas", label: "Propostas", n: propostas.length },
        { id: "tarefas", label: "Tarefas", n: tarefas.length }, { id: "arquivos", label: "Arquivos" },
      ]} />
      <div className="max-w-5xl">
        {aba === "dados" && (
          <Campos linhas={[
            ["Pessoa", c.pessoa === "fisica" ? "Física" : "Jurídica"], ["Documento", c.documento], ["Telefone", c.telefone], ["WhatsApp", c.whatsapp], ["E-mail", c.email],
            ["Endereço", endereco], ["CEP", c.cep], ["Referência", c.referencia], ["Origem", c.origem], ["Observações", c.observacoes],
          ]} />
        )}
        {aba === "vendas" && (vendas.length ? vendas.map((v) => (
          <Linha key={v.id} href={`/vendas/${v.id}`} a={v.codigo} b={formatarData(v.data)} c={STATUS_VENDA[v.status]} d={formatarBRL(totalFinal(v))} />
        )) : vazio("Nenhuma venda deste cliente"))}
        {aba === "pagamentos" && (pagamentos.length ? pagamentos.map((p) => (
          <Linha key={p.id} href={`/vendas/${p.vendaId}`} a={dados.vendas.find((v) => v.id === p.vendaId)?.codigo} b={`${p.forma} · vence ${formatarData(p.vencimento)}`} c={`Recebido ${formatarBRL(valorRecebido(p))}`} d={formatarBRL(p.valor)} />
        )) : vazio("Nenhum pagamento registrado"))}
        {aba === "visitas" && (visitas.length ? visitas.map((x) => (
          <Linha key={x.id} href="/agenda" a={x.titulo} b={`${formatarData(x.data)} às ${x.inicio}`} c={TIPOS_COMPROMISSO[x.tipo]} d={STATUS_COMPROMISSO[x.status]} />
        )) : vazio("Nenhuma visita registrada"))}
        {aba === "empreitadas" && (empreitadas.length ? empreitadas.map((e) => (
          <Linha key={e.id} href={`/empreitadas/${e.id}`} a={`${e.codigo} · ${e.titulo}`} b={formatarData(e.inicioPrevisto)} c={STATUS_EMPREITADA[e.status]} d={formatarBRL(e.valorContratado)} />
        )) : vazio("Nenhuma empreitada deste cliente"))}
        {aba === "propostas" && (propostas.length ? propostas.map((p) => (
          <Linha key={p.id} href="/propostas" a={p.codigo} b={`Validade ${formatarData(p.validade)}`} c={STATUS_PROPOSTA[p.status]} d={formatarBRL(totalFinal(p))} />
        )) : vazio("Nenhuma proposta deste cliente"))}
        {aba === "tarefas" && (tarefas.length ? tarefas.map((t) => (
          <Linha key={t.id} href="/tarefas" a={t.titulo} b={formatarData(t.data)} c={t.area} d={STATUS_TAREFA[t.status]} />
        )) : vazio("Nenhuma tarefa relacionada"))}
        {aba === "arquivos" && <FileUploader de="cliente" deId={c.id} categorias={["Documento", "Contrato", "Outro"]} />}
      </div>
      {aba === "vendas" && vendas.length > 0 && (
        <p className="text-[13px] text-muted-foreground">
          Situação financeira da última venda: <StatusBadge texto={STATUS_FINANCEIRO[resumoFinanceiro(vendas[0], dados.pagamentos, d).status]} />. <Vinculo href="/financeiro">Abrir financeiro</Vinculo>
        </p>
      )}
      <ClienteDrawer aberto={editar} aoFechar={() => setEditar(false)} cliente={c} />
    </>
  );
}
