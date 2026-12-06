"use client";
// Importa uma ou várias NF-e (arquivos XML) de uma vez para Contas a pagar: cada duplicata vira uma conta,
// com fornecedor, número da nota e vencimento. Notas já importadas (mesma chave) são ignoradas.
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { classeCampo } from "@/components/common";
import { agora, formatarBRL, formatarData, hoje } from "@/lib/format";
import { lerNfe, numeroDaNota, parcelasDaNota, type NotaFiscal } from "@/lib/nfe";
import { proximoCodigo, repos, useDados, useUsuarioAtual } from "@/services/repository";
import { CATEGORIAS_DESPESA, EMPRESAS, type Despesa } from "@/types/domain";

type Lida = { arquivo: string; nota?: NotaFiscal; erro?: string; repetida?: boolean };
const soDigitos = (s?: string) => (s ?? "").replace(/\D/g, "");

export function ImportarNfe({ categorias = [...CATEGORIAS_DESPESA] }: { categorias?: string[] }) {
  const { despesas, fornecedores } = useDados();
  const usuario = useUsuarioAtual();
  const entrada = useRef<HTMLInputElement>(null);
  const [lidas, setLidas] = useState<Lida[]>([]);
  const [categoria, setCategoria] = useState("Compras de produtos");
  const [empresa, setEmpresa] = useState<string>(EMPRESAS[0]);
  const [criarFornecedor, setCriarFornecedor] = useState(true);
  const [importando, setImportando] = useState(false);

  async function ler(arquivos: FileList | null) {
    if (!arquivos?.length) return;
    const chaves = new Set(despesas.map((x) => x.chaveNfe).filter(Boolean));
    const res: Lida[] = [];
    for (const f of Array.from(arquivos)) {
      if (!/\.xml$/i.test(f.name)) { res.push({ arquivo: f.name, erro: f.name.toLowerCase().endsWith(".pdf") ? "PDF da DANFE não traz os dados legíveis. Use o arquivo XML da nota." : "Não é um arquivo XML." }); continue; }
      try {
        const nota = lerNfe(await f.text());
        const repetida = chaves.has(nota.chave) || res.some((r) => r.nota?.chave === nota.chave);
        res.push({ arquivo: f.name, nota, repetida });
      } catch (e) { res.push({ arquivo: f.name, erro: (e as Error).message }); }
    }
    setLidas(res);
    if (entrada.current) entrada.current.value = "";
  }

  const validas = lidas.filter((l) => l.nota && !l.repetida);

  async function importar() {
    setImportando(true);
    try {
      let lista = [...despesas];
      const conhecidos = [...fornecedores];
      let contas = 0;
      for (const { nota } of validas) {
        const n = nota!;
        const doc = soDigitos(n.emitente.documento);
        const existente = conhecidos.find((f) => (doc && soDigitos(f.documento) === doc) || f.nome.toLowerCase() === n.emitente.nome.toLowerCase());
        const nomeFornecedor = existente?.nome ?? n.emitente.fantasia ?? n.emitente.nome;
        if (!existente && criarFornecedor) {
          conhecidos.push(await repos.fornecedores.create({
            nome: nomeFornecedor, documento: n.emitente.documento, categoria: "Outros", telefone: n.emitente.telefone,
            cidade: n.emitente.cidade, estado: n.emitente.uf, ativo: true, observacoes: `Cadastrado pela NF-e ${numeroDaNota(n)}${n.emitente.fantasia ? ` · razão social ${n.emitente.nome}` : ""}`,
          }));
        }
        const parcelas = parcelasDaNota(n);
        const resumo = n.itens.slice(0, 3).map((i) => i.descricao).join(", ") + (n.itens.length > 3 ? ` e mais ${n.itens.length - 3}` : "");
        for (const [k, p] of parcelas.entries()) {
          const nova: Omit<Despesa, "id" | "criadoEm" | "atualizadoEm"> = {
            codigo: proximoCodigo("D", lista),
            descricao: `NF ${n.numero} · ${nomeFornecedor}${parcelas.length > 1 ? ` (${k + 1}/${parcelas.length})` : ""}`,
            categoria, empresa, fornecedor: nomeFornecedor, valor: p.valor, competencia: n.emissao, vencimento: p.vencimento,
            valorPago: 0, responsavel: usuario?.nome ?? "", numeroNota: numeroDaNota(n), chaveNfe: n.chave,
            observacoes: `Importada da NF-e ${n.chave}. Itens: ${resumo}.`,
            historico: [{ em: agora(), texto: `Importada da NF-e por ${usuario?.nome ?? ""} em ${formatarData(hoje())}` }],
          };
          lista = [await repos.despesas.create(nova), ...lista];
          contas++;
        }
      }
      toast.success(`${validas.length} nota(s) importada(s), ${contas} conta(s) a pagar criada(s).`);
      setLidas([]);
    } catch (e) {
      toast.error(`A importação parou no meio: ${(e as Error).message}`);
    } finally { setImportando(false); }
  }

  const rotulo = "flex flex-col gap-1 text-[13px] text-muted-foreground";
  return (
    <>
      <input ref={entrada} type="file" accept=".xml,text/xml,application/xml,.pdf" multiple className="hidden" onChange={(e) => void ler(e.target.files)} />
      <Button variant="outline" onClick={() => entrada.current?.click()}>Importar NF-e (XML)</Button>
      {lidas.length > 0 && (
        <section className="flex basis-full flex-col gap-3 rounded-xl border bg-card p-5 text-left">
          <div className="text-sm font-medium text-title">Notas encontradas ({lidas.length} arquivo{lidas.length > 1 ? "s" : ""})</div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="text-left text-[13px] text-muted-foreground">
                <th className="py-1 font-normal">Arquivo</th><th className="font-normal">Fornecedor</th><th className="font-normal">NF</th><th className="font-normal">Emissão</th>
                <th className="font-normal">Parcelas</th><th className="text-right font-normal">Total</th><th className="pl-3 font-normal">Situação</th>
              </tr></thead>
              <tbody>
                {lidas.map((l, k) => (
                  <tr key={k} className="border-t align-top">
                    <td className="max-w-40 truncate py-2 text-muted-foreground" title={l.arquivo}>{l.arquivo}</td>
                    <td>{l.nota?.emitente.fantasia ?? l.nota?.emitente.nome ?? "—"}</td>
                    <td>{l.nota ? numeroDaNota(l.nota) : "—"}</td>
                    <td>{l.nota ? formatarData(l.nota.emissao) : "—"}</td>
                    <td className="text-[13px]">{l.nota ? parcelasDaNota(l.nota).map((p) => `${formatarData(p.vencimento)} ${formatarBRL(p.valor)}`).join(" · ") : "—"}</td>
                    <td className="text-right tabular-nums">{l.nota ? formatarBRL(l.nota.total) : "—"}</td>
                    <td className={l.erro || l.repetida ? "pl-3 text-destructive" : "pl-3 text-muted-foreground"}>{l.erro ?? (l.repetida ? "Já importada" : "Pronta")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className={rotulo}>Categoria<select className={classeCampo} value={categoria} onChange={(e) => setCategoria(e.target.value)}>{categorias.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label className={rotulo}>Empresa<select className={classeCampo} value={empresa} onChange={(e) => setEmpresa(e.target.value)}>{EMPRESAS.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" className="size-4" checked={criarFornecedor} onChange={(e) => setCriarFornecedor(e.target.checked)} />Cadastrar fornecedor novo automaticamente</label>
          </div>
          <div className="flex gap-2">
            <Button disabled={!validas.length || importando} onClick={() => void importar()}>{importando ? "Importando…" : `Importar ${validas.length} nota(s)`}</Button>
            <Button variant="ghost" onClick={() => setLidas([])}>Cancelar</Button>
          </div>
        </section>
      )}
    </>
  );
}
