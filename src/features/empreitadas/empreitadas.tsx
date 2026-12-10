"use client";
import { useExclusao } from "@/services/exclusao";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Campos, EmptyState, FileUploader, LinkBotao, LoadingState, MetricStrip, PageHeader, Secao, StatusBadge, Vinculo, classeCampo, novoId } from "@/components/common";
import { DataTable, acoes, type Coluna } from "@/components/data-table";
import { FormDrawer, type Campo, type Valores } from "@/components/form-drawer";
import { cn } from "@/lib/utils";
import { custoTotal, custosRealizados, datasReais, valorDeServicos } from "@/lib/calc";
import { formatarBRL, formatarData, hoje } from "@/lib/format";
import { empreitadaSchema, limpar } from "@/features/schemas";
import { proximoCodigo, repos, useDados, useUsuarioAtual, type NovoRegistro } from "@/services/repository";
import { CHECKLIST_EMPREITADA, STATUS_EMPREITADA, type Empreitada, type StatusEmpreitada } from "@/types/domain";

const CAMPOS: Campo[] = [
  { nome: "vendaId", rotulo: "Venda vinculada", tipo: "venda", largura: "meia", ajuda: "Traz cliente, valor, local e datas da venda." },
  { nome: "clienteId", rotulo: "Cliente", tipo: "cliente", largura: "meia" },
  { nome: "titulo", rotulo: "Título" },
  { nome: "categoria", rotulo: "Categoria do serviço", tipo: "select", opcoes: ["Fabricação", "Montagem", "Instalação", "Reforma", "Outro"], largura: "meia" },
  { nome: "valorContratado", rotulo: "Valor contratado", tipo: "dinheiro", largura: "meia" },
  { nome: "descricao", rotulo: "Detalhamento do serviço", tipo: "area", ajuda: "O que será feito, etapas, medidas, materiais e acabamento. Aparece em destaque na ficha da empreitada." },
  { nome: "inicioPrevisto", rotulo: "Início previsto", tipo: "data", largura: "meia" },
  { nome: "horaInicio", rotulo: "Horário de início", tipo: "hora", largura: "meia" },
  { nome: "status", rotulo: "Situação", tipo: "select", opcoes: STATUS_EMPREITADA, largura: "meia", mais: true, ajuda: "Em andamento e Concluída registram as datas reais." },
  { nome: "responsavel", rotulo: "Responsável", largura: "meia", mais: true },
  { tipo: "secao", rotulo: "Local", mais: true },
  { nome: "cep", rotulo: "CEP", tipo: "cep", largura: "meia", mais: true, ajuda: "Preenche endereço, cidade e estado." },
  { nome: "endereco", rotulo: "Endereço e número", largura: "meia", mais: true },
  { nome: "cidade", rotulo: "Cidade", largura: "meia", mais: true },
  { nome: "estado", rotulo: "Estado", largura: "meia", mais: true },
  { nome: "referencia", rotulo: "Referências", largura: "meia", mais: true },
  { nome: "linkMapa", rotulo: "Link de localização", tipo: "url", largura: "meia", mais: true, ajuda: "Opcional: sem link, o mapa usa o endereço." },
  { tipo: "secao", rotulo: "Planejamento", mais: true },
  { nome: "fimPrevisto", rotulo: "Conclusão prevista", tipo: "data", largura: "meia", mais: true },
  { nome: "horaFim", rotulo: "Horário de término", tipo: "hora", largura: "meia", mais: true },
  { nome: "observacoesAgenda", rotulo: "Observações de agendamento", tipo: "area", mais: true },
  { tipo: "secao", rotulo: "Execução", mais: true },
  { nome: "inicioReal", rotulo: "Início real", tipo: "data", largura: "meia", mais: true },
  { nome: "fimReal", rotulo: "Conclusão real", tipo: "data", largura: "meia", mais: true },
  { nome: "empreiteiro", rotulo: "Empreiteiro", largura: "meia", mais: true },
  { nome: "equipe", rotulo: "Equipe", largura: "meia", mais: true },
  { tipo: "secao", rotulo: "Custos previstos", mais: true },
  { nome: "prevMao", rotulo: "Mão de obra", tipo: "dinheiro", largura: "meia", mais: true },
  { nome: "prevMat", rotulo: "Materiais", tipo: "dinheiro", largura: "meia", mais: true },
  { nome: "prevDesl", rotulo: "Frete/deslocamento", tipo: "dinheiro", largura: "meia", mais: true },
  { nome: "prevOut", rotulo: "Outras despesas", tipo: "dinheiro", largura: "meia", mais: true },
  { tipo: "secao", rotulo: "Custos realizados fora do financeiro", mais: true },
  { nome: "realMao", rotulo: "Mão de obra", tipo: "dinheiro", largura: "meia", mais: true, ajuda: "Somados às contas a pagar vinculadas a esta empreitada. Lance aqui só o que não passou pelo financeiro." },
  { nome: "realMat", rotulo: "Materiais", tipo: "dinheiro", largura: "meia", mais: true },
  { nome: "realDesl", rotulo: "Frete/deslocamento", tipo: "dinheiro", largura: "meia", mais: true },
  { nome: "realOut", rotulo: "Outras despesas", tipo: "dinheiro", largura: "meia", mais: true },
  { tipo: "secao", rotulo: "Acompanhamento", mais: true },
  { nome: "proximasAcoes", rotulo: "Próximas ações", tipo: "area", mais: true },
];

const paraForm = (e: Empreitada | undefined, responsavel: string): Valores => e
  ? { ...e, prevMao: e.previsto.maoDeObra, prevMat: e.previsto.materiais, prevDesl: e.previsto.deslocamento, prevOut: e.previsto.outras, realMao: e.realizado.maoDeObra, realMat: e.realizado.materiais, realDesl: e.realizado.deslocamento, realOut: e.realizado.outras }
  : { titulo: "", clienteId: "", categoria: "Instalação", status: "planejada", responsavel, valorContratado: 0, prevMao: 0, prevMat: 0, prevDesl: 0, prevOut: 0, realMao: 0, realMat: 0, realDesl: 0, realOut: 0 };

function EmpreitadaDrawer({ aberto, aoFechar, empreitada, aoCriar }: { aberto: boolean; aoFechar: () => void; empreitada?: Empreitada; aoCriar?: (e: Empreitada) => void }) {
  const { empreitadas, vendas, clientes } = useDados();
  const usuario = useUsuarioAtual();
  // Escolher a venda completa cliente, título, valor de serviços, local e datas combinadas.
  const preencher = (campo: string, v: Valores): Valores | null => {
    const venda = campo === "vendaId" ? vendas.find((x) => x.id === v.vendaId) : undefined;
    if (!venda) return null;
    const cli = clientes.find((c) => c.id === venda.clienteId);
    const ex = venda.execucao ?? {};
    return {
      clienteId: venda.clienteId,
      titulo: v.titulo || ex.tipoServico || `Serviço da venda ${venda.codigo}`,
      valorContratado: v.valorContratado || valorDeServicos(venda),
      endereco: v.endereco || ex.endereco || (cli && [cli.rua, cli.numero, cli.bairro].filter(Boolean).join(", ")) || undefined,
      cidade: v.cidade || cli?.cidade, estado: v.estado || cli?.estado, cep: v.cep || cli?.cep,
      inicioPrevisto: v.inicioPrevisto || ex.data, horaInicio: v.horaInicio || ex.horario,
      descricao: v.descricao || ex.descricao, equipe: v.equipe || ex.equipe,
    };
  };
  return (
    <FormDrawer
      aberto={aberto} aoFechar={aoFechar} titulo={empreitada ? `Editar ${empreitada.codigo}` : "Nova empreitada"} schema={empreitadaSchema} campos={CAMPOS} valores={paraForm(empreitada, usuario?.nome ?? "")} preencher={preencher}
      salvar={async (bruto) => {
        const { prevMao, prevMat, prevDesl, prevOut, realMao, realMat, realDesl, realOut, ...v } = limpar(bruto);
        const dados = { ...v, ...datasReais(v.status, v, hoje()), previsto: { maoDeObra: prevMao, materiais: prevMat, deslocamento: prevDesl, outras: prevOut }, realizado: { maoDeObra: realMao, materiais: realMat, deslocamento: realDesl, outras: realOut } };
        if (empreitada) await repos.empreitadas.update(empreitada.id, dados as Partial<Empreitada>);
        else {
          const nova = await repos.empreitadas.create({ ...dados, codigo: proximoCodigo("E", empreitadas), dias: [], checklist: {}, pendencias: [] } as unknown as NovoRegistro<Empreitada>);
          aoCriar?.(nova);
        }
      }}
    />
  );
}

const atrasada = (e: Empreitada, d: string) => !!e.fimPrevisto && e.fimPrevisto < d && e.status !== "concluida" && e.status !== "cancelada";

export default function EmpreitadasPage() {
  const { pronto, empreitadas, clientes } = useDados();
  const router = useRouter();
  const ex = useExclusao();
  const [editar, setEditar] = useState<Empreitada | "nova" | null>(null);
  if (!pronto) return <LoadingState />;
  const d = hoje();
  const linhas = empreitadas.map((e) => ({ ...e, cliente: clientes.find((c) => c.id === e.clienteId)?.nome ?? "—", custo: custoTotal(e.previsto), atrasada: atrasada(e, d) }));
  type Linha = (typeof linhas)[number];
  const colunas: Coluna<Linha>[] = [
    { accessorKey: "codigo", header: "Código", cell: ({ row }) => <span className="font-medium">{row.original.codigo}</span> },
    { accessorKey: "cliente", header: "Cliente" },
    { accessorKey: "titulo", header: "Serviço", meta: { secundaria: true } },
    { accessorKey: "cidade", header: "Local", meta: { secundaria: true } },
    { accessorKey: "inicioPrevisto", header: "Previsão", cell: ({ row }) => formatarData(row.original.inicioPrevisto) },
    { accessorKey: "responsavel", header: "Responsável", meta: { secundaria: true } },
    { accessorKey: "status", header: "Situação", cell: ({ row }) => <StatusBadge texto={row.original.atrasada ? `${STATUS_EMPREITADA[row.original.status]}, atrasada` : STATUS_EMPREITADA[row.original.status]} tom={row.original.atrasada ? "alerta" : row.original.status === "concluida" ? "ok" : "neutro"} /> },
    { accessorKey: "valorContratado", header: "Contratado", cell: ({ row }) => formatarBRL(row.original.valorContratado), meta: { direita: true } },
    { accessorKey: "custo", header: "Custo estimado", cell: ({ row }) => formatarBRL(row.original.custo), meta: { direita: true, secundaria: true } },
    acoes<Linha>((e) => [
      { rotulo: "Abrir", aoClicar: () => router.push(`/empreitadas/${e.id}`) },
      { rotulo: "Editar", aoClicar: () => setEditar(empreitadas.find((x) => x.id === e.id) ?? null) },
      { rotulo: "Excluir", perigo: true, aoClicar: () => ex.pedir("empreitadas", e.id, e.codigo) },
    ]),
  ];
  return (
    <>
      <PageHeader titulo="Empreitadas e Serviços"><Button onClick={() => setEditar("nova")}>Nova empreitada</Button></PageHeader>
      <DataTable
        colunas={colunas} dados={linhas} aoAbrir={(e) => router.push(`/empreitadas/${e.id}`)}
        busca={(e) => `${e.codigo} ${e.titulo} ${e.cliente} ${e.cidade ?? ""}`}
        filtros={[{ rotulo: "Situação", opcoes: STATUS_EMPREITADA, valor: (e) => e.status }]}
        vazio={<EmptyState titulo="Nenhuma empreitada" descricao="Acompanhe datas, equipe, custos e margem de cada serviço."><Button onClick={() => setEditar("nova")}>Criar empreitada</Button></EmptyState>}
      />
      <EmpreitadaDrawer aberto={editar !== null} aoFechar={() => setEditar(null)} empreitada={editar && editar !== "nova" ? editar : undefined} aoCriar={(e) => router.push(`/empreitadas/${e.id}`)} />
      {ex.dialogo}
    </>
  );
}

export function EmpreitadaDetalhe() {
  const { id } = useParams<{ id: string }>();
  const { pronto, empreitadas, clientes, vendas, atividades, despesas } = useDados();
  const [editar, setEditar] = useState(false);
  const [dia, setDia] = useState({ data: hoje(), horas: "8", nota: "" });
  const [pendencia, setPendencia] = useState("");
  if (!pronto) return <LoadingState />;
  const e = empreitadas.find((x) => x.id === id);
  if (!e) return <EmptyState titulo="Empreitada não encontrada"><LinkBotao href="/empreitadas" variant="outline">Voltar</LinkBotao></EmptyState>;
  const cliente = clientes.find((c) => c.id === e.clienteId);
  const venda = vendas.find((v) => v.id === e.vendaId);
  const prev = custoTotal(e.previsto);
  const realizado = custosRealizados(e, despesas);
  const real = custoTotal(realizado);
  const contas = despesas.filter((x) => x.empreitadaId === e.id && !x.cancelada);
  const custosLinhas: [string, keyof Empreitada["previsto"]][] = [["Mão de obra", "maoDeObra"], ["Materiais", "materiais"], ["Frete/deslocamento", "deslocamento"], ["Outras despesas", "outras"]];
  const atualizar = (p: Partial<Empreitada>) => void repos.empreitadas.update(e.id, p);
  const historico = atividades.filter((a) => a.href === `/empreitadas/${e.id}`).slice(0, 8);

  return (
    <>
      <PageHeader titulo={e.titulo} subtitulo={<>{e.codigo} · <Vinculo href={cliente && `/clientes/${cliente.id}`}>{cliente?.nome ?? "—"}</Vinculo>{venda && <> · <Vinculo href={`/vendas/${venda.id}`}>{venda.codigo}</Vinculo></>}</>}>
        <label className="flex flex-col gap-1 text-[13px] text-muted-foreground">Situação
          <select className={classeCampo} value={e.status} onChange={(ev) => atualizar({ status: ev.target.value as StatusEmpreitada, ...datasReais(ev.target.value, e, hoje()) })}>
            {Object.entries(STATUS_EMPREITADA).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <LinkBotao href={`/agenda?novo=1&cliente=${e.clienteId}&empreitada=${e.id}${e.vendaId ? `&venda=${e.vendaId}` : ""}`} variant="outline" className="self-end">Agendar</LinkBotao>
        <Button variant="outline" className="self-end" onClick={() => setEditar(true)}>Editar</Button>
      </PageHeader>
      <MetricStrip itens={[
        { rotulo: "Valor contratado", valor: formatarBRL(e.valorContratado) },
        { rotulo: "Custo previsto", valor: formatarBRL(prev), nota: `Margem estimada ${formatarBRL(e.valorContratado - prev)}` },
        { rotulo: "Custo realizado", valor: formatarBRL(real), nota: `Margem até agora ${formatarBRL(e.valorContratado - real)}` },
        { rotulo: "Dias trabalhados", valor: String(e.dias.length) },
      ]} />
      <div className="grid gap-x-12 gap-y-8 xl:grid-cols-2">
        <Secao titulo="Detalhamento do serviço" className="xl:col-span-2">
          {e.descricao ? <p className="text-sm whitespace-pre-line">{e.descricao}</p> : <p className="text-sm text-muted-foreground">Ainda não detalhado. Use Editar para descrever o que será feito.</p>}
        </Secao>
        <Secao titulo="Informações gerais">
          <Campos linhas={[["Categoria", e.categoria], ["Local", [e.endereco, e.cidade, e.estado].filter(Boolean).join(", ")], ["Referências", e.referencia], ["Responsável", e.responsavel], ["Empreiteiro", e.empreiteiro], ["Equipe", e.equipe], ["Próximas ações", e.proximasAcoes]]} />
          {e.linkMapa && <a href={e.linkMapa} target="_blank" rel="noreferrer" className="text-sm font-medium text-title underline-offset-2 hover:underline">Abrir localização</a>}
        </Secao>
        <Secao titulo="Custos: previsto e realizado">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-strong text-left text-[13px] text-muted-foreground"><th className="py-2 font-normal">Custo</th><th className="py-2 text-right font-normal">Previsto</th><th className="py-2 text-right font-normal">Realizado</th></tr></thead>
            <tbody>
              {custosLinhas.map(([l, k]) => <tr key={k} className="border-b"><td className="py-2">{l}</td><td className="py-2 text-right">{formatarBRL(e.previsto[k])}</td><td className="py-2 text-right">{formatarBRL(realizado[k])}</td></tr>)}
              <tr className="font-medium"><td className="py-2">Total</td><td className="py-2 text-right">{formatarBRL(prev)}</td><td className="py-2 text-right">{formatarBRL(real)}</td></tr>
            </tbody>
          </table>
          <p className="text-[13px] text-muted-foreground">O realizado soma as contas a pagar vinculadas{custoTotal(e.realizado) > 0 ? ` e ${formatarBRL(custoTotal(e.realizado))} lançados à mão` : ""}.</p>
          {contas.map((x) => <div key={x.id} className="flex justify-between gap-3 border-t py-1.5 text-sm"><span>{x.codigo} · {x.descricao} <span className="text-muted-foreground">({x.categoria})</span></span><span>{formatarBRL(x.valor)}</span></div>)}
          <LinkBotao href={`/financeiro?aba=pagar&empreitada=${e.id}`} variant="outline" className="self-start">Lançar conta desta empreitada</LinkBotao>
        </Secao>
        <Secao titulo="Cronograma">
          <Campos linhas={[["Previsto", `${formatarData(e.inicioPrevisto)} a ${formatarData(e.fimPrevisto)}`], ["Horário", e.horaInicio ? `${e.horaInicio} às ${e.horaFim ?? ""}` : undefined], ["Real", `${formatarData(e.inicioReal)} a ${formatarData(e.fimReal)}`]]} />
          {e.dias.map((x) => (
            <div key={x.id} className="flex items-center justify-between gap-3 border-t py-1.5 text-sm">
              <span>{formatarData(x.data)}{x.horas ? ` · ${x.horas} h` : ""}{x.nota ? ` · ${x.nota}` : ""}</span>
              <Button variant="ghost" onClick={() => atualizar({ dias: e.dias.filter((y) => y.id !== x.id) })}>Remover</Button>
            </div>
          ))}
          <form className="flex flex-wrap items-end gap-2 border-t pt-3" onSubmit={(ev) => { ev.preventDefault(); atualizar({ dias: [...e.dias, { id: novoId(), data: dia.data, horas: Number(dia.horas) || undefined, nota: dia.nota || undefined }].sort((a, b) => a.data.localeCompare(b.data)) }); setDia({ ...dia, nota: "" }); }}>
            <label className="flex flex-col gap-1 text-[13px] text-muted-foreground">Dia de trabalho<input type="date" required className={classeCampo} value={dia.data} onChange={(ev) => setDia({ ...dia, data: ev.target.value })} /></label>
            <label className="flex w-20 flex-col gap-1 text-[13px] text-muted-foreground">Horas<input type="number" min="0" className={classeCampo} value={dia.horas} onChange={(ev) => setDia({ ...dia, horas: ev.target.value })} /></label>
            <label className="flex min-w-32 flex-1 flex-col gap-1 text-[13px] text-muted-foreground">Nota<input className={classeCampo} value={dia.nota} onChange={(ev) => setDia({ ...dia, nota: ev.target.value })} /></label>
            <Button type="submit" variant="outline">Registrar dia</Button>
          </form>
        </Secao>
        <Secao titulo="Checklist de conclusão">
          {(Object.entries(CHECKLIST_EMPREITADA) as [keyof typeof CHECKLIST_EMPREITADA, string][]).map(([k, l]) => (
            <label key={k} className="flex min-h-10 items-center gap-2 border-t text-sm">
              <input type="checkbox" className="size-4" checked={!!e.checklist[k]} onChange={(ev) => atualizar({ checklist: { ...e.checklist, [k]: ev.target.checked } })} />{l}
            </label>
          ))}
        </Secao>
        <Secao titulo="Pendências">
          {e.pendencias.map((p) => (
            <label key={p.id} className="flex min-h-10 items-center gap-2 border-t text-sm">
              <input type="checkbox" className="size-4" checked={p.resolvida} onChange={(ev) => atualizar({ pendencias: e.pendencias.map((x) => (x.id === p.id ? { ...x, resolvida: ev.target.checked } : x)) })} />
              <span className={cn(p.resolvida && "text-muted-foreground line-through")}>{p.texto}</span>
            </label>
          ))}
          <form className="flex gap-2 border-t pt-3" onSubmit={(ev) => { ev.preventDefault(); if (!pendencia.trim()) return; atualizar({ pendencias: [...e.pendencias, { id: novoId(), texto: pendencia.trim(), resolvida: false }] }); setPendencia(""); }}>
            <input aria-label="Nova pendência" placeholder="Nova pendência, mesmo após a conclusão" className={classeCampo} value={pendencia} onChange={(ev) => setPendencia(ev.target.value)} />
            <Button type="submit" variant="outline">Adicionar</Button>
          </form>
        </Secao>
        <Secao titulo="Fotos e documentos">
          <FileUploader de="empreitada" deId={e.id} categorias={["Foto antes", "Foto durante", "Foto depois", "Documento", "Checklist", "Comprovante de despesa"]} />
        </Secao>
        <Secao titulo="Histórico">
          {historico.length ? historico.map((a) => <div key={a.id} className="border-t py-1.5 text-sm"><span className="text-muted-foreground">{formatarData(a.criadoEm)} · </span>{a.texto}</div>) : <p className="text-sm text-muted-foreground">Sem movimentações registradas.</p>}
        </Secao>
      </div>
      <EmpreitadaDrawer aberto={editar} aoFechar={() => setEditar(false)} empreitada={e} />
    </>
  );
}
