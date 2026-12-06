"use client";
import { useState } from "react";
import { ConfirmDialog, FileUploader } from "@/components/common";
import { FormDrawer, type Campo, type Valores } from "@/components/form-drawer";
import { comRecebimento, emAberto, pagamentoVencido, resumoFinanceiro, taxaPadrao, validarRecebimento } from "@/lib/calc";
import { agora, formatarBRL, formatarData, formatarDataHora, hoje } from "@/lib/format";
import { pagamentoSchema, recebimentoSchema } from "@/features/schemas";
import { novoId, repos, useConfig } from "@/services/repository";
import { FORMAS_PAGAMENTO, type Pagamento, type Venda } from "@/types/domain";

/** Formas fixas mais as cadastradas em Configurações. */
export function useFormas(): string[] {
  const { formasExtras } = useConfig();
  return [...FORMAS_PAGAMENTO, ...formasExtras.filter((f) => !(FORMAS_PAGAMENTO as readonly string[]).includes(f))];
}

const camposParcela = (formas: string[], edicao: boolean): Campo[] => [
  { nome: "forma", rotulo: "Forma de pagamento", tipo: "select", opcoes: formas, largura: "meia" },
  { nome: "valor", rotulo: "Valor previsto", tipo: "dinheiro", largura: "meia" },
  { nome: "vencimento", rotulo: "Vencimento", tipo: "data", largura: "meia" },
  { nome: "numeroNota", rotulo: "Nº da nota fiscal", largura: "meia" },
  { nome: "numeroBoleto", rotulo: "Nº do boleto", largura: "meia", quando: (v) => /boleto|carn/i.test(String(v.forma ?? "")) || !!v.numeroBoleto },
  ...(edicao ? [
    { nome: "juros", rotulo: "Multa e juros", tipo: "dinheiro", largura: "meia", ajuda: "Somados ao que o cliente deve nesta parcela." },
    { nome: "desconto", rotulo: "Desconto concedido", tipo: "dinheiro", largura: "meia" },
  ] as Campo[] : []),
  { nome: "observacoes", rotulo: "Observações", tipo: "area", mais: true },
];

export function situacaoPagamento(p: Pagamento, d: string): { texto: string; tom: "ok" | "alerta" | "neutro" } {
  if (p.estornado) return { texto: "Estornado", tom: "neutro" };
  if (emAberto(p) === 0) return { texto: "Recebido", tom: "ok" };
  if (pagamentoVencido(p, d)) return { texto: "Vencido", tom: "alerta" };
  return { texto: p.valorRecebido > 0 ? "Parcial" : "A receber", tom: "neutro" };
}

/** Painéis de parcela, recebimento, comprovante, histórico e estorno, compartilhados por Venda e Financeiro. */
export function usePainelPagamento(vendas: Venda[], pagamentos: Pagamento[]) {
  const [nova, setNova] = useState<Venda | null>(null);
  const [receber, setReceber] = useState<Pagamento | null>(null);
  const [historico, setHistorico] = useState<Pagamento | null>(null);
  const [estornar, setEstornar] = useState<Pagamento | null>(null);
  const formas = useFormas();
  const { taxasForma } = useConfig();
  const d = hoje();
  // Forma ou valor mudou: a taxa segue o percentual configurado para a forma, se houver.
  const taxaAuto = (campo: string, v: Valores) => {
    if (campo !== "forma" && campo !== "valorRecebimento") return null;
    const t = taxaPadrao(v.valorRecebimento ?? 0, String(v.forma ?? ""), taxasForma);
    return t === null ? null : { taxa: t };
  };
  const vendaDe = (p: Pagamento) => vendas.find((v) => v.id === p.vendaId);
  const saldoDe = (p: Pagamento) => { const v = vendaDe(p); return v ? resumoFinanceiro(v, pagamentos, d).saldo : 0; };

  const paineis = (
    <>
      <FormDrawer
        aberto={!!nova} aoFechar={() => setNova(null)} titulo={`Novo pagamento: ${nova?.codigo ?? ""}`} schema={pagamentoSchema} campos={camposParcela(formas, false)}
        valores={{ forma: "Pix", valor: nova ? resumoFinanceiro(nova, pagamentos, d).saldo : 0, vencimento: d }}
        salvar={async (x) => { await repos.pagamentos.create({ vendaId: nova!.id, forma: x.forma, valor: x.valor, vencimento: x.vencimento, numeroNota: x.numeroNota || undefined, numeroBoleto: x.numeroBoleto || undefined, valorRecebido: 0, recebimentos: [], observacoes: x.observacoes, historico: [{ em: agora(), texto: "Parcela prevista registrada" }] }); }}
      />
      <FormDrawer
        aberto={!!receber} aoFechar={() => setReceber(null)} titulo="Registrar recebimento" schema={recebimentoSchema} rotuloSalvar="Registrar"
        campos={[
          { nome: "valorRecebimento", rotulo: "Valor recebido", tipo: "dinheiro", largura: "meia", ajuda: receber ? `Saldo da venda: ${formatarBRL(saldoDe(receber))}` : undefined },
          { nome: "recebidoEm", rotulo: "Data do recebimento", tipo: "data", largura: "meia" },
          { nome: "forma", rotulo: "Forma", tipo: "select", opcoes: formas, largura: "meia", ajuda: "Pagamento misto: registre um recebimento para cada forma." },
          { nome: "taxa", rotulo: "Taxa da operadora", tipo: "dinheiro", largura: "meia", ajuda: "Valor bruto menos a taxa é o líquido.", mais: (v) => !String(v.forma ?? "").startsWith("Cartão") },
          { nome: "liquidacao", rotulo: "Liquidação (quando o dinheiro cai)", tipo: "data", largura: "meia", quando: (v) => typeof v.forma === "string" && v.forma.startsWith("Cartão") },
          { nome: "ajuste", rotulo: "Autorizo receber acima do saldo como crédito ou ajuste", tipo: "check", quando: (v) => !!receber && v.valorRecebimento > saldoDe(receber) },
          { nome: "observacoes", rotulo: "Observações", tipo: "area", mais: true },
        ]}
        valores={{ valorRecebimento: receber ? emAberto(receber) : 0, recebidoEm: d, forma: receber?.forma ?? "Pix", taxa: (receber && taxaPadrao(emAberto(receber), receber.forma, taxasForma)) ?? 0, ajuste: false }}
        preencher={taxaAuto}
        aviso={(v) => (receber ? validarRecebimento(v.valorRecebimento, saldoDe(receber), !!v.ajuste, { existentes: receber.recebimentos, em: v.recebidoEm }) : null)}
        salvar={async (x) => {
          const p = receber!;
          const erro = validarRecebimento(x.valorRecebimento, saldoDe(p), !!x.ajuste, { existentes: p.recebimentos, em: x.recebidoEm });
          if (erro) throw new Error(erro);
          const taxa = x.taxa ?? 0;
          await repos.pagamentos.update(p.id, {
            ...comRecebimento(p, { id: novoId(), valor: x.valorRecebimento, em: x.recebidoEm, taxa, forma: x.forma, liquidacao: x.liquidacao || undefined }),
            ajuste: p.ajuste || !!x.ajuste, observacoes: x.observacoes || p.observacoes,
            historico: [...p.historico, { em: agora(), texto: `Recebido ${formatarBRL(x.valorRecebimento)} (${x.forma}) em ${formatarData(x.recebidoEm)}${taxa ? `, taxa ${formatarBRL(taxa)}` : ""}${x.ajuste ? " (com ajuste)" : ""}` }],
          });
        }}
        extra={receber && <FileUploader de="pagamento" deId={receber.id} />}
      />
      <FormDrawer
        aberto={!!historico} aoFechar={() => setHistorico(null)} titulo="Pagamento" schema={pagamentoSchema} campos={camposParcela(formas, true)}
        valores={historico ?? {}}
        salvar={async (x) => { const p = historico!; 
          const mudou = [x.valor !== p.valor && `valor ${formatarBRL(p.valor)} → ${formatarBRL(x.valor)}`, x.vencimento !== p.vencimento && `vencimento ${formatarData(p.vencimento)} → ${formatarData(x.vencimento)}`,
            (x.juros ?? 0) !== (p.juros ?? 0) && `juros ${formatarBRL(x.juros ?? 0)}`, (x.desconto ?? 0) !== (p.desconto ?? 0) && `desconto ${formatarBRL(x.desconto ?? 0)}`].filter(Boolean).join(", ");
          await repos.pagamentos.update(p.id, { forma: x.forma, valor: x.valor, vencimento: x.vencimento, juros: x.juros || undefined, desconto: x.desconto || undefined, numeroNota: x.numeroNota || undefined, numeroBoleto: x.numeroBoleto || undefined, observacoes: x.observacoes, historico: [...p.historico, { em: agora(), texto: `Parcela editada${mudou ? `: ${mudou}` : ""}` }] }); }}
        extra={historico && (
          <div className="flex flex-col gap-3">
            <FileUploader de="pagamento" deId={historico.id} />
            {historico.recebimentos.length > 0 && <div className="text-sm font-medium text-title">Recebimentos</div>}
            {historico.recebimentos.map((r) => <div key={r.id} className="flex justify-between gap-3 border-t py-1.5 text-sm"><span>{formatarData(r.em)} · {r.forma ?? historico.forma}</span><span>{formatarBRL(r.valor)}{r.taxa > 0 && <span className="text-muted-foreground"> − taxa {formatarBRL(r.taxa)} = {formatarBRL(r.valor - r.taxa)}</span>}</span></div>)}
            <div className="text-sm font-medium text-title">Histórico</div>
            {historico.historico.map((h, i) => <div key={i} className="border-t py-1.5 text-sm"><span className="text-muted-foreground">{formatarDataHora(h.em)} · </span>{h.texto}</div>)}
          </div>
        )}
      />
      <ConfirmDialog
        aberto={!!estornar} titulo="Registrar estorno?" descricao="O valor deixa de contar como recebido e a ação fica no histórico do pagamento." confirmar="Estornar"
        aoCancelar={() => setEstornar(null)}
        aoConfirmar={() => { const p = estornar!; void repos.pagamentos.update(p.id, { estornado: true, estornadoEm: hoje(), historico: [...p.historico, { em: agora(), texto: `Estornado ${formatarBRL(p.valorRecebido)}` }] }); setEstornar(null); }}
      />
    </>
  );
  return { paineis, novaParcela: setNova, receber: setReceber, abrir: setHistorico, estornar: setEstornar };
}
