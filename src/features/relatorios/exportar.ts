// Exportações geradas no navegador, a partir das linhas já filtradas na tela.
import { centavosParaTexto } from "@/lib/format";
import type { TabelaRel } from "./montar";

const AVISO = "DADOS DE DEMONSTRAÇÃO: não representam resultados reais";

function baixar(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}

/** Excel e planilhas executam células iniciadas por = + - @: o apóstrofo neutraliza. */
export function celulaCsv(v: string): string {
  const seguro = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return `"${seguro.replace(/"/g, '""')}"`;
}

export function exportarCsv(nome: string, colunas: string[], linhas: string[][], demonstracao: boolean) {
  const corpo = [...(demonstracao ? [[AVISO]] : []), colunas, ...linhas].map((l) => l.map(celulaCsv).join(";")).join("\r\n");
  baixar(new Blob([`﻿${corpo}`], { type: "text/csv;charset=utf-8" }), `tch-gestao-${nome}.csv`);
}

export async function exportarXlsx(nome: string, colunas: string[], linhas: string[][], demonstracao: boolean) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const celula = (value: string, fontWeight?: "bold") => ({ value, type: String, fontWeight });
  const dados = [...(demonstracao ? [[celula(AVISO, "bold")]] : []), colunas.map((c) => celula(c, "bold")), ...linhas.map((l) => l.map((c) => celula(c)))];
  await writeXlsxFile(dados as never).toFile(`tch-gestao-${nome}.xlsx`);
}

/** Exporta uma tabela de relatório com os mesmos valores da tela. No XLSX, dinheiro vai como número. */
export async function exportarTabela(nome: string, t: TabelaRel, formato: "csv" | "xlsx", demonstracao: boolean) {
  const moeda = new Set(t.moeda ?? []);
  const linhas = [...t.linhas, ...(t.total ? [t.total] : [])];
  if (formato === "csv") {
    exportarCsv(nome, t.colunas, linhas.map((l) => l.map((c, i) => (typeof c === "number" && moeda.has(i) ? centavosParaTexto(c) : String(c)))), demonstracao);
    return;
  }
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const cel = (c: string | number, i: number, negrito = false) =>
    typeof c === "number" && moeda.has(i) ? { value: c / 100, type: Number, format: "#,##0.00", fontWeight: negrito ? "bold" : undefined } : { value: String(c), type: String, fontWeight: negrito ? "bold" : undefined };
  const dados = [
    ...(demonstracao ? [[{ value: AVISO, type: String, fontWeight: "bold" }]] : []),
    t.colunas.map((c) => ({ value: c, type: String, fontWeight: "bold" })),
    ...t.linhas.map((l) => l.map((c, i) => cel(c, i))),
    ...(t.total ? [t.total.map((c, i) => cel(c, i, true))] : []),
  ];
  await writeXlsxFile(dados as never).toFile(`tch-gestao-${nome}.xlsx`);
}
