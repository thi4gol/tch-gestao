"use client";
// Nova venda e edição em três etapas. Os pagamentos só nascem como previstos:
// informar forma ou parcela nunca registra recebimento sozinho.
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Campos, ConfirmDialog, EmptyState, FileUploader, LoadingState, MoneyInput, PageHeader, classeCampo, classeCard } from "@/components/common";
import { cn } from "@/lib/utils";
import { cartaoDeCredito, dividirParcelas, parcelasDeCondicao, totalFinal, valorDeServicos } from "@/lib/calc";
import { agora, formatarBRL, formatarData, hoje, somarDias } from "@/lib/format";
import { vendaConfirmacaoSchema } from "@/features/schemas";
import { novoId, proximoCodigo, repos, useDados, useUsuarioAtual } from "@/services/repository";
import { STATUS_VENDA, TIPOS_VENDA, type ExecucaoVenda, type FormaPagamento, type StatusVenda, type TipoVenda, type Venda } from "@/types/domain";
import { SeletorCliente } from "@/features/clientes/ClientesPage";
import { useFormas } from "@/features/pagamentos/pagamentos";
import { ItensEditor, ValoresEditor, itemVazio } from "./ItensEditor";

const ETAPAS = ["Cliente e itens", "Pagamento", "Revisar e confirmar"];
interface Parcela { id: string; forma: FormaPagamento; valor: number; vencimento: string; observacoes?: string }
const rotulo = "flex min-w-0 flex-col gap-1 text-[13px] text-muted-foreground";
const resumo = "flex min-h-9 cursor-pointer items-center text-[13px] font-medium text-muted-foreground hover:text-foreground";

function Formulario() {
  const dados = useDados();
  const usuario = useUsuarioAtual();
  const formas = useFormas();
  const router = useRouter();
  const params = useParams<{ id?: string }>();
  const busca = useSearchParams();
  const existente = dados.vendas.find((v) => v.id === params.id);
  const proposta = dados.propostas.find((p) => p.id === busca.get("proposta"));
  const base = existente ?? proposta;
  const [rascunhoId] = useState(novoId);

  const [etapa, setEtapa] = useState(0);
  const [clienteId, setClienteId] = useState(base?.clienteId ?? busca.get("cliente") ?? "");
  const [tipo, setTipo] = useState<TipoVenda>(base?.tipo ?? "produto");
  const [data, setData] = useState(existente?.data ?? hoje());
  const [status, setStatus] = useState<StatusVenda>(existente?.status ?? "confirmada");
  const [responsavel, setResponsavel] = useState(base?.responsavel ?? usuario?.nome ?? "");
  const [observacoes, setObservacoes] = useState(base?.observacoes ?? "");
  const [valores, setValores] = useState({
    itens: base?.itens ?? [itemVazio()], acrescimos: base?.acrescimos ?? 0, frete: base?.frete ?? 0, instalacao: base?.instalacao ?? 0,
  });
  // Da proposta aceita vêm a forma, a entrada e as parcelas combinadas, além do local e do prazo.
  const formaProposta = proposta?.formaPagamento && formas.includes(proposta.formaPagamento) ? proposta.formaPagamento : "Pix";
  const [forma, setForma] = useState<FormaPagamento>(formaProposta);
  const [parcelas, setParcelas] = useState<Parcela[]>(() => (proposta && !existente && (proposta.formaPagamento || proposta.entrada || proposta.parcelas)
    ? parcelasDeCondicao(totalFinal(proposta), proposta, hoje()).map((p) => ({ id: novoId(), forma: formaProposta, ...p }))
    : []));
  const [execucao, setExecucao] = useState<ExecucaoVenda>(existente?.execucao ?? (proposta ? { endereco: proposta.localEntrega, prazo: proposta.prazoEntrega } : {}));
  const [criarEmpreitada, setCriarEmpreitada] = useState(!existente && base?.tipo === "empreitada");
  const [erros, setErros] = useState<Record<string, string>>({});
  const [sujo, setSujo] = useState(false);
  const [sair, setSair] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const idVenda = existente?.id ?? rascunhoId;
  const temExecucao = tipo !== "produto";
  const total = totalFinal(valores);
  const cliente = dados.clientes.find((c) => c.id === clienteId);
  const usados = useMemo(() => dados.pagamentos.filter((p) => p.vendaId === existente?.id).reduce((s, p) => s + p.valor, 0), [dados.pagamentos, existente?.id]);
  const previsto = usados + parcelas.reduce((s, p) => s + p.valor, 0);
  const atual = ETAPAS[etapa];

  useEffect(() => {
    if (!sujo) return;
    const aviso = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [sujo]);

  useEffect(() => {
    if (cliente && !execucao.endereco) {
      const end = [cliente.rua, cliente.numero, cliente.bairro, cliente.cidade, cliente.estado].filter(Boolean).join(", ");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- preenche o local de execução ao escolher o cliente
      if (end) setExecucao((x) => ({ ...x, endereco: end }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clienteId]);

  const marca = <A extends unknown[]>(f: (...a: A) => void) => (...a: A) => { setSujo(true); f(...a); };

  function validar(): boolean {
    const r = vendaConfirmacaoSchema.safeParse({ clienteId, data, itens: valores.itens });
    if (r.success) { setErros({}); return true; }
    const e: Record<string, string> = {};
    for (const i of r.error.issues) {
      const [a, b, c] = i.path;
      e[a === "itens" && b !== undefined ? `${String(b)}.${String(c)}` : String(a)] = i.message;
    }
    setErros(e);
    return false;
  }

  function gerarParcelas(n: number) {
    const restante = Math.max(0, total - usados);
    if (cartaoDeCredito(forma)) {
      // O cliente parcela com a operadora; a TCH recebe o total, então não há cobrança mensal.
      setParcelas([{ id: novoId(), forma, valor: restante, vencimento: hoje(), observacoes: n > 1 ? `Cartão de crédito em ${n}x (parcelado pela operadora)` : undefined }]);
      setSujo(true);
      return;
    }
    const vals = dividirParcelas(restante, n);
    setParcelas(vals.map((valor, i) => ({ id: novoId(), forma, valor, vencimento: somarDias(hoje(), 30 * i) })));
    setSujo(true);
  }

  async function salvar(destino: StatusVenda) {
    if (enviando) return;
    if (destino !== "rascunho" && !validar()) {
      toast.error("Corrija os campos destacados antes de confirmar.");
      setEtapa(0);
      return;
    }
    if (destino === "rascunho" && !clienteId) { setErros({ clienteId: "Selecione o cliente." }); setEtapa(0); return; }
    if (previsto > total && destino !== "rascunho") { toast.error("As parcelas previstas superam o total da venda."); setEtapa(1); return; }
    setEnviando(true);
    const campos = { clienteId, tipo, data, status: destino, responsavel, observacoes: observacoes || undefined, execucao: temExecucao ? execucao : undefined, propostaId: proposta?.id, ...valores };
    const venda: Venda = existente
      ? await repos.vendas.update(existente.id, campos)
      : await repos.vendas.create({ ...campos, codigo: proximoCodigo("V", dados.vendas) });
    const m = agora();
    for (const p of parcelas) {
      await repos.pagamentos.create({ vendaId: venda.id, forma: p.forma, valor: p.valor, vencimento: p.vencimento, valorRecebido: 0, recebimentos: [], observacoes: p.observacoes, historico: [{ em: m, texto: "Parcela prevista registrada" }] });
    }
    // Anexos enviados antes de a venda existir migram para o id definitivo.
    if (!existente) for (const a of dados.anexos.filter((x) => x.de === "venda" && x.deId === rascunhoId)) await repos.anexos.update(a.id, { deId: venda.id });
    if (temExecucao && criarEmpreitada && !dados.empreitadas.some((e) => e.vendaId === venda.id)) {
      const vazio = { maoDeObra: 0, materiais: 0, deslocamento: 0, outras: 0 };
      await repos.empreitadas.create({
        codigo: proximoCodigo("E", dados.empreitadas), titulo: execucao.tipoServico || `Serviço da venda ${venda.codigo}`, clienteId, vendaId: venda.id, categoria: execucao.tipoServico || "Instalação",
        descricao: execucao.descricao, endereco: execucao.endereco, cidade: cliente?.cidade, estado: cliente?.estado, cep: cliente?.cep,
        inicioPrevisto: execucao.data, horaInicio: execucao.horario, responsavel: execucao.responsavel || responsavel, equipe: execucao.equipe,
        valorContratado: valorDeServicos(valores),
        previsto: { ...vazio }, realizado: { ...vazio }, dias: [], status: "planejada", checklist: {}, pendencias: [], proximasAcoes: execucao.observacoes,
      });
    }
    if (proposta) await repos.propostas.update(proposta.id, { vendaId: venda.id });
    setSujo(false);
    toast.success(destino === "rascunho" ? "Rascunho salvo." : `Venda ${venda.codigo} salva.`);
    router.push(`/vendas/${venda.id}`);
  }

  const campoExec = (k: keyof ExecucaoVenda, l: string, t = "text", largo = false) => (
    <label className={cn(rotulo, largo && "sm:col-span-2")}>{l}
      <input type={t} className={classeCampo} value={execucao[k] ?? ""} onChange={marca((e: React.ChangeEvent<HTMLInputElement>) => setExecucao({ ...execucao, [k]: e.target.value }))} />
    </label>
  );

  return (
    <>
      <PageHeader titulo={existente ? `Editar ${existente.codigo}` : "Nova venda"} subtitulo={proposta ? `A partir da proposta ${proposta.codigo}` : undefined}>
        <Button variant="ghost" onClick={() => (sujo ? setSair(true) : router.back())}>Cancelar</Button>
        <Button variant="outline" disabled={enviando} onClick={() => salvar("rascunho")}>Salvar rascunho</Button>
      </PageHeader>

      <ol className="flex flex-wrap gap-1 text-sm">
        {ETAPAS.map((e, i) => (
          <li key={e}>
            <button type="button" aria-current={i === etapa ? "step" : undefined} onClick={() => setEtapa(i)} className={cn("flex min-h-9 items-center gap-2 rounded-lg pr-3 pl-1.5", i === etapa ? "bg-card font-medium text-title ring-1 ring-border" : "text-muted-foreground hover:bg-accent hover:text-foreground")}>
              <span aria-hidden className={cn("flex size-6 items-center justify-center rounded-md text-xs font-semibold", i === etapa ? "bg-primary text-primary-foreground" : i < etapa ? "bg-secondary text-secondary-foreground" : "bg-muted")}>{i + 1}</span>
              {e}
            </button>
          </li>
        ))}
      </ol>

      <div className={cn(classeCard, "flex max-w-5xl flex-col gap-5 p-6")}>
        {atual === "Cliente e itens" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className={rotulo}>Cliente
                <SeletorCliente valor={clienteId} invalido={!!erros.clienteId} aoMudar={marca((id: string) => setClienteId(id))} />
                {erros.clienteId && <span role="alert" className="text-xs text-destructive">{erros.clienteId}</span>}
              </div>
              <fieldset className="flex min-w-0 flex-col gap-1">
                <legend className="mb-1 text-[13px] text-muted-foreground">Tipo de venda</legend>
                <div className="flex flex-wrap gap-1">
                  {(Object.entries(TIPOS_VENDA) as [TipoVenda, string][]).map(([k, l]) => (
                    <label key={k} className={cn("flex min-h-9 cursor-pointer items-center rounded-lg border px-3 text-sm", tipo === k ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}>
                      <input type="radio" name="tipo" className="sr-only" checked={tipo === k} onChange={marca(() => { setTipo(k); setCriarEmpreitada(k === "empreitada"); })} />{l}
                    </label>
                  ))}
                </div>
              </fieldset>
              {cliente && <div className="sm:col-span-2"><Campos linhas={[["Telefone", cliente.telefone], ["Endereço", [cliente.rua, cliente.numero, cliente.bairro, cliente.cidade, cliente.estado].filter(Boolean).join(", ")]]} /></div>}
              <details open={!!erros.data || undefined} className="text-sm sm:col-span-2">
                <summary className={resumo}>Data da venda e responsável</summary>
                <div className="grid gap-4 pt-3 sm:grid-cols-2">
                  <label className={rotulo}>Data da venda
                    <input type="date" className={classeCampo} value={data} aria-invalid={!!erros.data || undefined} onChange={marca((e: React.ChangeEvent<HTMLInputElement>) => setData(e.target.value))} />
                    {erros.data && <span role="alert" className="text-xs text-destructive">{erros.data}</span>}
                  </label>
                  <label className={rotulo}>Responsável
                    <input className={classeCampo} value={responsavel} onChange={marca((e: React.ChangeEvent<HTMLInputElement>) => setResponsavel(e.target.value))} />
                  </label>
                </div>
              </details>
            </div>
            <ItensEditor itens={valores.itens} erros={erros} aoMudar={marca((i) => setValores({ ...valores, itens: i }))} />
            <ValoresEditor valores={valores} aoMudar={marca((p) => setValores({ ...valores, ...p }))} />
          </>
        )}

        {atual === "Pagamento" && (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">
              Escolha a forma e a condição: as parcelas previstas são geradas e continuam editáveis. Elas não contam como recebidas; o recebimento entra depois, na página da venda.
            </p>
            <div className="flex flex-wrap items-end gap-3">
              <label className={cn(rotulo, "w-44")}>Forma
                <select className={classeCampo} value={forma} onChange={(e) => setForma(e.target.value)}>{formas.map((f) => <option key={f}>{f}</option>)}</select>
              </label>
              {[1, 2, 3, 6, 10].map((n) => <Button key={n} type="button" variant="outline" onClick={() => gerarParcelas(n)}>{n === 1 ? "À vista" : `${n}x`}</Button>)}
              <Button type="button" variant="ghost" onClick={marca(() => setParcelas([...parcelas, { id: novoId(), forma, valor: Math.max(0, total - previsto), vencimento: hoje() }]))}>Adicionar pagamento</Button>
            </div>
            {parcelas.map((p, n) => {
              const mudar = marca((parte: Partial<Parcela>) => setParcelas(parcelas.map((x) => (x.id === p.id ? { ...x, ...parte } : x))));
              return (
                <fieldset key={p.id} className="grid grid-cols-2 gap-3 border-t pt-3 lg:grid-cols-[1fr_1fr_1fr_2fr_auto]">
                  <legend className="sr-only">Pagamento {n + 1}</legend>
                  <label className={rotulo}>Forma
                    <select className={classeCampo} value={p.forma} onChange={(e) => mudar({ forma: e.target.value })}>{formas.map((f) => <option key={f}>{f}</option>)}</select>
                  </label>
                  <label className={rotulo}>Valor previsto<MoneyInput value={p.valor} onChange={(v) => mudar({ valor: v })} /></label>
                  <label className={rotulo}>Vencimento<input type="date" className={classeCampo} value={p.vencimento} onChange={(e) => mudar({ vencimento: e.target.value })} /></label>
                  <label className={rotulo}>Observações (opcional)<input className={classeCampo} value={p.observacoes ?? ""} onChange={(e) => mudar({ observacoes: e.target.value })} /></label>
                  <div className="flex items-end"><Button type="button" variant="ghost" size="icon" aria-label={`Remover pagamento ${n + 1}`} onClick={marca(() => setParcelas(parcelas.filter((x) => x.id !== p.id)))}><Trash2 /></Button></div>
                </fieldset>
              );
            })}
            <Campos linhas={[["Total da venda", formatarBRL(total)], ["Total previsto em parcelas", formatarBRL(previsto)], ["Sem previsão", formatarBRL(Math.max(0, total - previsto))]]} />
            {previsto > total && <p role="alert" className="text-sm text-destructive">As parcelas previstas superam o total da venda.</p>}
          </div>
        )}

        {atual === "Revisar e confirmar" && (
          <>
            <div className="grid gap-6 lg:grid-cols-2">
              <Campos linhas={[
                ["Cliente", cliente?.nome], ["Tipo", TIPOS_VENDA[tipo]], ["Data", formatarData(data)], ["Responsável", responsavel],
                ["Itens", valores.itens.map((i) => i.descricao || "Item sem nome").join(", ")],
                ["Total final", formatarBRL(total)], ["Parcelas novas", String(parcelas.length)],
              ]} />
              <div className="flex flex-col gap-3">
                <label className={rotulo}>Situação ao registrar
                  <select className={classeCampo} value={status} onChange={marca((e: React.ChangeEvent<HTMLSelectElement>) => setStatus(e.target.value as StatusVenda))}>
                    {(Object.entries(STATUS_VENDA) as [StatusVenda, string][]).filter(([k]) => k !== "rascunho" && k !== "cancelada").map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                </label>
                <label className={rotulo}>Observações
                  <textarea rows={3} className={cn(classeCampo, "py-2")} value={observacoes} onChange={marca((e: React.ChangeEvent<HTMLTextAreaElement>) => setObservacoes(e.target.value))} />
                </label>
                {status === "negociacao" && <p className="text-[13px] text-muted-foreground">Em negociação não entra nos totais de vendas.</p>}
                {previsto < total && <p role="status" className="text-[13px] text-muted-foreground">{formatarBRL(total - previsto)} sem previsão de pagamento. Você pode registrar depois, na página da venda.</p>}
              </div>
            </div>

            {temExecucao && (
              <div className="grid gap-4 border-t pt-4 sm:grid-cols-2">
                <label className="flex min-h-10 items-center gap-2 text-sm font-medium text-title sm:col-span-2">
                  <input type="checkbox" className="size-4" checked={criarEmpreitada} onChange={(e) => setCriarEmpreitada(e.target.checked)} />Tem instalação ou serviço: criar a empreitada vinculada
                </label>
                {campoExec("data", "Data prevista", "date")}
                {campoExec("horario", "Horário previsto", "time")}
                {campoExec("endereco", "Local de execução", "text", true)}
                <details className="text-sm sm:col-span-2">
                  <summary className={resumo}>Mais detalhes da execução</summary>
                  <div className="grid gap-4 pt-3 sm:grid-cols-2">
                    {campoExec("tipoServico", "Tipo de serviço")}
                    {campoExec("responsavel", "Responsável")}
                    {campoExec("prazo", "Prazo estimado")}
                    {campoExec("equipe", "Equipe")}
                    {campoExec("descricao", "Descrição do trabalho", "text", true)}
                    {campoExec("materiais", "Materiais necessários", "text", true)}
                    {campoExec("observacoes", "Observações", "text", true)}
                  </div>
                </details>
              </div>
            )}

            <details className="border-t pt-3 text-sm">
              <summary className={resumo}>Anexos (opcional)</summary>
              <div className="pt-3"><FileUploader de="venda" deId={idVenda} /></div>
            </details>
          </>
        )}

        <div className="flex justify-between gap-2 border-t pt-4">
          <Button type="button" variant="ghost" disabled={etapa === 0} onClick={() => setEtapa(etapa - 1)}>Voltar</Button>
          {etapa < ETAPAS.length - 1
            ? <Button type="button" onClick={() => setEtapa(etapa + 1)}>Continuar</Button>
            : <Button type="button" disabled={enviando} onClick={() => salvar(status)}>Registrar venda</Button>}
        </div>
      </div>

      <ConfirmDialog aberto={sair} titulo="Descartar esta venda?" descricao="O que você preencheu será perdido. Para guardar, use Salvar rascunho." confirmar="Descartar" aoCancelar={() => setSair(false)} aoConfirmar={() => { setSujo(false); router.back(); }} />
    </>
  );
}

export default function VendaForm() {
  const { pronto, vendas } = useDados();
  const { id } = useParams<{ id?: string }>();
  if (!pronto) return <LoadingState />;
  if (id && !vendas.some((v) => v.id === id)) return <EmptyState titulo="Venda não encontrada" />;
  return <Suspense fallback={<LoadingState />}><Formulario key={id ?? "nova"} /></Suspense>;
}
