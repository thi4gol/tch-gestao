"use client";
import { useExclusao } from "@/services/exclusao";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { ConfirmDialog, EmptyState, LoadingState, MoneyInput, PageHeader, StatusBadge, classeCampo } from "@/components/common";
import { DataTable, acoes, type Coluna } from "@/components/data-table";
import { cn } from "@/lib/utils";
import { totalFinal } from "@/lib/calc";
import { formatarBRL, formatarData, hoje, somarDias } from "@/lib/format";
import { propostaSchema } from "@/features/schemas";
import { proximoCodigo, repos, useConfig, useDados, useUsuarioAtual } from "@/services/repository";
import { pode } from "@/lib/permissoes";
import { useFormas } from "@/features/pagamentos/pagamentos";
import { SeletorCliente } from "@/features/clientes/ClientesPage";
import { STATUS_PROPOSTA, TIPOS_VENDA, type Proposta, type StatusProposta, type TipoVenda, type Valores } from "@/types/domain";
import { ItensEditor, ValoresEditor, itemVazio } from "@/features/vendas/ItensEditor";

/** Sem preço aprovado internamente, a proposta não pode ser enviada nem aceita. */
export function podeEnviar(p: Pick<Proposta, "status">): boolean {
  return ["aprovada", "enviada", "aceita"].includes(p.status);
}

function PropostaDrawer({ aberto, aoFechar, proposta }: { aberto: boolean; aoFechar: () => void; proposta?: Proposta }) {
  const { propostas, produtos } = useDados();
  const usuario = useUsuarioAtual();
  const { condicoesPadrao } = useConfig();
  const formas = useFormas();
  const podeAprovar = pode(usuario, "propostas.aprovar") && (!proposta || proposta.status === "rascunho" || proposta.status === "aguardando");
  const inicial = () => ({
    clienteId: proposta?.clienteId ?? "", data: proposta?.data ?? hoje(), validade: proposta?.validade ?? somarDias(hoje(), 15), tipo: proposta?.tipo ?? ("produto" as TipoVenda),
    condicoes: proposta?.condicoes ?? "", prazos: proposta?.prazos ?? "", observacoes: proposta?.observacoes ?? "", responsavel: proposta?.responsavel ?? usuario?.nome ?? "",
    formaPagamento: proposta?.formaPagamento ?? "", parcelas: proposta?.parcelas ? String(proposta.parcelas) : "", prazoEntrega: proposta?.prazoEntrega ?? "",
    localEntrega: proposta?.localEntrega ?? "", garantia: proposta?.garantia ?? "",
    apresentacao: proposta?.apresentacao ?? "", ficha: proposta?.ficha ?? "", foto: proposta?.foto ?? "",
  });
  const [fotos, setFotos] = useState<string[]>(proposta?.fotos ?? []);
  const [semGaleria, setSemGaleria] = useState(!!proposta?.semGaleria);
  const fotosCatalogo = produtos.filter((x) => x.imagem);
  const [entrada, setEntrada] = useState(proposta?.entrada ?? 0);
  const [f, setF] = useState(inicial);
  const [valores, setValores] = useState<Valores>(() => ({ itens: proposta?.itens ?? [itemVazio()], acrescimos: proposta?.acrescimos ?? 0, frete: proposta?.frete ?? 0, instalacao: proposta?.instalacao ?? 0 }));
  const [erros, setErros] = useState<Record<string, string>>({});
  const [sujo, setSujo] = useState(false);
  const [sair, setSair] = useState(false);
  const rotulo = "flex min-w-0 flex-col gap-1 text-[13px] text-muted-foreground";
  const campo = (k: keyof ReturnType<typeof inicial>) => ({
    value: f[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => { setSujo(true); setF({ ...f, [k]: e.target.value }); },
  });

  async function salvar(aprovar = false) {
    const r = propostaSchema.safeParse({ ...f, itens: valores.itens });
    if (!r.success) {
      const e: Record<string, string> = {};
      for (const i of r.error.issues) { const [a, b, c] = i.path; e[a === "itens" && b !== undefined ? `${String(b)}.${String(c)}` : String(a)] = i.message; }
      setErros(e);
      return;
    }
    const parcelas = Number(f.parcelas);
    const dados = { ...f, ...valores, fotos: fotos.length ? fotos : undefined, semGaleria: semGaleria || undefined, entrada: entrada || undefined, parcelas: Number.isInteger(parcelas) && parcelas > 0 ? parcelas : undefined };
    if (proposta) await repos.propostas.update(proposta.id, aprovar ? { ...dados, status: "aprovada" } : dados);
    else await repos.propostas.create({ ...dados, codigo: proximoCodigo("P", propostas), status: aprovar ? "aprovada" : "rascunho" });
    toast.success(aprovar ? "Proposta salva e aprovada: já pode ser impressa e enviada." : "Proposta salva.");
    setSujo(false);
    aoFechar();
  }

  return (
    <>
      <Sheet open={aberto} onOpenChange={(o) => { if (!o && !sair) { if (sujo) setSair(true); else aoFechar(); } }}>
        <SheetContent className="w-full gap-0 overflow-y-auto p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-4xl">
          <SheetTitle className="sticky top-0 z-10 border-b bg-popover px-6 py-4 text-base font-medium text-title">{proposta ? `Editar ${proposta.codigo}` : "Nova proposta"}</SheetTitle>
          <div className="flex flex-col gap-5 px-6 py-5">
            <div className="grid gap-3 sm:grid-cols-4">
              <div className={cn(rotulo, "sm:col-span-2")}>Cliente
                <SeletorCliente valor={f.clienteId} invalido={!!erros.clienteId} aoMudar={(id) => { setSujo(true); setF((x) => ({ ...x, clienteId: id })); }} />
                {erros.clienteId && <span role="alert" className="text-xs text-destructive">{erros.clienteId}</span>}
              </div>
              <label className={rotulo}>Data<input type="date" className={classeCampo} {...campo("data")} /></label>
              <label className={rotulo}>Validade<input type="date" className={classeCampo} {...campo("validade")} />{erros.validade && <span role="alert" className="text-xs text-destructive">{erros.validade}</span>}</label>
            </div>
            <ItensEditor itens={valores.itens} erros={erros} mostrarCusto={false} aoMudar={(i) => { setSujo(true); setValores({ ...valores, itens: i }); }} />
            <ValoresEditor valores={valores} aoMudar={(p) => { setSujo(true); setValores({ ...valores, ...p }); }} />
            <div className="grid gap-3 sm:grid-cols-3">
              <label className={rotulo}>Forma de pagamento
                <select className={classeCampo} {...campo("formaPagamento")}>
                  <option value="">A combinar</option>
                  {f.formaPagamento && !formas.includes(f.formaPagamento) && <option>{f.formaPagamento}</option>}
                  {formas.map((x) => <option key={x}>{x}</option>)}
                </select>
              </label>
              <label className={rotulo}>Entrada<MoneyInput value={entrada} onChange={(v) => { setSujo(true); setEntrada(v); }} /></label>
              <label className={rotulo}>Parcelas<input type="number" min="1" step="1" className={classeCampo} {...campo("parcelas")} /></label>
            </div>
            <details open={!!proposta || undefined} className="text-sm">
              <summary className="flex min-h-9 cursor-pointer items-center text-[13px] font-medium text-muted-foreground hover:text-foreground">Condições, prazos e observações</summary>
              <div className="grid gap-3 pt-3 sm:grid-cols-2">
                <label className={rotulo}>Prazo estimado de entrega<input className={classeCampo} {...campo("prazoEntrega")} /></label>
                <label className={rotulo}>Local de entrega ou instalação<input className={classeCampo} {...campo("localEntrega")} /></label>
                <label className={rotulo}>Garantia aplicável<input className={classeCampo} placeholder="Somente o que a empresa oferece de fato" {...campo("garantia")} /></label>
                <label className={rotulo}>Tipo<select className={classeCampo} {...campo("tipo")}>{Object.entries(TIPOS_VENDA).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
                <label className={rotulo}>Responsável<input className={classeCampo} {...campo("responsavel")} /></label>
                {f.prazos && <label className={rotulo}>Prazos (registro anterior)<textarea rows={2} className={cn(classeCampo, "py-2")} {...campo("prazos")} /></label>}
                <label className={cn(rotulo, "sm:col-span-2")}>Condições adicionais<textarea rows={2} className={cn(classeCampo, "py-2")} {...campo("condicoes")} />
                  <span className="text-xs">{condicoesPadrao ? "As condições padrão de Configurações já entram no documento; escreva aqui só o que for específico." : "Sem condições padrão em Configurações: o documento mostra apenas o que estiver aqui."}</span>
                </label>
                <label className={cn(rotulo, "sm:col-span-2")}>Texto da capa (modelo TCH)<textarea rows={2} className={cn(classeCampo, "py-2")} placeholder="Vazio = gerado pelos itens. Ex.: Sauna rústica a vapor de 3 lugares e deck de 10 m², tudo em ipê…" {...campo("apresentacao")} /></label>
                <label className={rotulo}>Ficha técnica da página do projeto<textarea rows={4} className={cn(classeCampo, "py-2")} placeholder={"Uma linha por item, ex.:" + String.fromCharCode(10) + "Tipo: Vapor" + String.fromCharCode(10) + "Capacidade: 3 lugares"} {...campo("ficha")} /></label>
                <label className={rotulo}>Foto do projeto (endereço da imagem)<input className={classeCampo} placeholder="Vazio = foto do produto ou do catálogo" {...campo("foto")} /></label>
                <div className={cn(rotulo, "sm:col-span-2")}>
                  <span>Fotos dos produtos (página extra da proposta)</span>
                  <span className="text-xs">As fotos dos itens já entram sozinhas. Clique nas fotos do catálogo abaixo para incluir mais, ou cole o endereço de outra imagem.</span>
                  <label className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" className="size-4" checked={semGaleria} onChange={(e) => { setSujo(true); setSemGaleria(e.target.checked); }} />Não incluir a página de fotos</label>
                  {!semGaleria && <>
                    <div className="flex max-h-56 flex-wrap gap-2 overflow-y-auto rounded-lg border p-2">
                      {fotosCatalogo.map((x) => {
                        const on = fotos.includes(x.imagem!);
                        return (
                          <button key={x.id} type="button" title={x.nome} aria-pressed={on} onClick={() => { setSujo(true); setFotos(on ? fotos.filter((u) => u !== x.imagem) : [...fotos, x.imagem!]); }}
                            className={cn("relative size-16 overflow-hidden rounded-md border-2", on ? "border-primary" : "border-transparent opacity-70 hover:opacity-100")}>
                            {/* eslint-disable-next-line @next/next/no-img-element -- miniatura do catálogo */}
                            <img src={x.imagem} alt={x.nome} className="size-full object-cover" />
                            {on && <span className="absolute right-0.5 top-0.5 rounded-full bg-primary px-1 text-[10px] text-primary-foreground">✓</span>}
                          </button>
                        );
                      })}
                    </div>
                    <input className={classeCampo} placeholder="Colar endereço de outra foto e apertar Enter" onKeyDown={(e) => { const v = e.currentTarget.value.trim(); if (e.key === "Enter" && v) { e.preventDefault(); setSujo(true); setFotos([...fotos, v]); e.currentTarget.value = ""; } }} />
                    {fotos.length > 0 && <span className="text-xs">{fotos.length} foto(s) extra(s) escolhida(s). <button type="button" className="underline" onClick={() => { setSujo(true); setFotos([]); }}>Limpar</button></span>}
                  </>}
                </div>
                <label className={cn(rotulo, "sm:col-span-2")}>Observações<textarea rows={2} className={cn(classeCampo, "py-2")} {...campo("observacoes")} /></label>
              </div>
            </details>
          </div>
          <div className="sticky bottom-0 mt-auto flex justify-end gap-2 border-t bg-popover px-6 py-3">
            <Button variant="ghost" onClick={() => (sujo ? setSair(true) : aoFechar())}>Cancelar</Button>
            {podeAprovar && <Button variant="outline" onClick={() => salvar(true)}>Salvar e aprovar</Button>}
            <Button onClick={() => salvar()}>Salvar proposta</Button>
          </div>
        </SheetContent>
      </Sheet>
      <ConfirmDialog aberto={sair} titulo="Descartar alterações?" confirmar="Descartar" aoCancelar={() => setSair(false)} aoConfirmar={() => { setSair(false); setSujo(false); aoFechar(); }} />
    </>
  );
}

const PROXIMOS: Partial<Record<StatusProposta, { rotulo: string; para: StatusProposta }[]>> = {
  rascunho: [{ rotulo: "Enviar para aprovação de preço", para: "aguardando" }],
  aguardando: [{ rotulo: "Aprovar internamente", para: "aprovada" }, { rotulo: "Devolver a rascunho", para: "rascunho" }],
  aprovada: [{ rotulo: "Marcar como enviada", para: "enviada" }],
  enviada: [{ rotulo: "Marcar como aceita", para: "aceita" }, { rotulo: "Marcar como recusada", para: "recusada" }],
};

export default function PropostasPage() {
  const { pronto, propostas, clientes } = useDados();
  const usuario = useUsuarioAtual();
  const podeAprovar = pode(usuario, "propostas.aprovar");
  const router = useRouter();
  const ex = useExclusao();
  const [editar, setEditar] = useState<Proposta | "nova" | null>(null);
  const [chave, setChave] = useState(0);
  if (!pronto) return <LoadingState />;
  const d = hoje();
  const nomeCliente = (id: string) => clientes.find((c) => c.id === id)?.nome ?? "—";
  const linhas = propostas.map((p) => ({ ...p, cliente: nomeCliente(p.clienteId), total: totalFinal(p), situacao: (p.validade < d && !["aceita", "recusada"].includes(p.status) ? "vencida" : p.status) as StatusProposta }));
  type Linha = (typeof linhas)[number];

  const colunas: Coluna<Linha>[] = [
    { accessorKey: "codigo", header: "Proposta", cell: ({ row }) => <span className="font-medium">{row.original.codigo}</span> },
    { accessorKey: "cliente", header: "Cliente" },
    { accessorKey: "data", header: "Data", cell: ({ row }) => formatarData(row.original.data), meta: { secundaria: true } },
    { accessorKey: "validade", header: "Validade", cell: ({ row }) => formatarData(row.original.validade) },
    { accessorKey: "total", header: "Total", cell: ({ row }) => formatarBRL(row.original.total), meta: { direita: true } },
    { accessorKey: "situacao", header: "Situação", cell: ({ row }) => <StatusBadge texto={STATUS_PROPOSTA[row.original.situacao]} tom={row.original.situacao === "aceita" ? "ok" : row.original.situacao === "vencida" ? "alerta" : "neutro"} /> },
    acoes<Linha>((p) => [
      { rotulo: "Editar", aoClicar: () => { setChave((c) => c + 1); setEditar(propostas.find((x) => x.id === p.id) ?? null); } },
      // Aprovar preço é só para admin e gestor; quem aprova pode pular a etapa "aguardando".
      ...[...(p.status === "rascunho" && podeAprovar ? [{ rotulo: "Aprovar internamente", para: "aprovada" as StatusProposta }] : []), ...(PROXIMOS[p.status] ?? []).filter((a) => a.para !== "aprovada" || podeAprovar)]
        .map((a) => ({ rotulo: a.rotulo, aoClicar: () => void repos.propostas.update(p.id, { status: a.para }) })),
      { rotulo: "Gerar proposta no modelo TCH", aoClicar: () => router.push(`/proposta?id=${p.id}`) },
      { rotulo: podeEnviar(p) ? "Visualizar, imprimir ou PDF" : "Prévia interna do documento", aoClicar: () => router.push(`/documentos/visualizar?tipo=proposta&id=${p.id}`) },
      ...(p.status === "aceita" && !p.vendaId ? [{ rotulo: "Converter em venda", aoClicar: () => router.push(`/vendas/nova?proposta=${p.id}`) }] : []),
      ...(p.vendaId ? [{ rotulo: "Abrir venda", aoClicar: () => router.push(`/vendas/${p.vendaId}`) }] : []),
      { rotulo: "Excluir proposta", perigo: true, aoClicar: () => ex.pedir("propostas", p.id, p.codigo) },
    ]),
  ];

  return (
    <>
      <PageHeader titulo="Propostas" subtitulo="Impressão e PDF ficam bloqueados até o preço ser aprovado internamente.">
        <Button onClick={() => { setChave((c) => c + 1); setEditar("nova"); }}>Nova proposta</Button>
      </PageHeader>
      <DataTable
        colunas={colunas} dados={linhas}
        busca={(p) => `${p.codigo} ${p.cliente}`}
        filtros={[{ rotulo: "Situação", opcoes: STATUS_PROPOSTA, valor: (p) => p.situacao }]}
        vazio={<EmptyState titulo="Nenhuma proposta" descricao="Propostas aceitas viram venda sem redigitar os dados."><Button onClick={() => { setChave((c) => c + 1); setEditar("nova"); }}>Criar proposta</Button></EmptyState>}
      />
      {editar && <PropostaDrawer key={chave} aberto aoFechar={() => setEditar(null)} proposta={editar === "nova" ? undefined : editar} />}
      {ex.dialogo}
    </>
  );
}
