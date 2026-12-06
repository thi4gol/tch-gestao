// Leitura do XML da NF-e (o arquivo que acompanha a DANFE). Tudo roda no navegador.

export interface Duplicata { numero: string; vencimento: string; valor: number }
export interface NotaFiscal {
  chave: string;
  numero: string;
  serie: string;
  emissao: string;
  emitente: { nome: string; fantasia?: string; documento: string; cidade?: string; uf?: string; telefone?: string };
  destinatario: { nome: string; documento: string };
  total: number;
  itens: { descricao: string; quantidade: number; unidade: string; valor: number }[];
  duplicatas: Duplicata[];
  natureza?: string;
}

/** "1234.56" (formato do XML) → centavos. */
const centavos = (v?: string | null) => (v ? Math.round(Number(v) * 100) : 0);

export function lerNfe(xml: string): NotaFiscal {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.getElementsByTagName("parsererror").length) throw new Error("O arquivo não é um XML válido.");
  const um = (pai: Document | Element, tag: string) => pai.getElementsByTagNameNS("*", tag)[0] ?? pai.getElementsByTagName(tag)[0];
  const todos = (pai: Document | Element, tag: string) => {
    const l = pai.getElementsByTagNameNS("*", tag);
    return Array.from(l.length ? l : pai.getElementsByTagName(tag));
  };
  const txt = (pai: Document | Element | undefined, tag: string) => (pai ? um(pai, tag)?.textContent?.trim() ?? "" : "");

  const inf = um(doc, "infNFe");
  if (!inf) throw new Error("Não encontrei uma NF-e neste arquivo. Use o XML da nota (não o PDF da DANFE).");
  const ide = um(inf, "ide");
  const emit = um(inf, "emit");
  const dest = um(inf, "dest");
  const chave = txt(doc, "chNFe") || (inf.getAttribute("Id") ?? "").replace(/^NFe/, "");
  const emissao = (txt(ide, "dhEmi") || txt(ide, "dEmi")).slice(0, 10);
  const total = centavos(txt(um(inf, "ICMSTot"), "vNF"));
  const duplicatas = todos(inf, "dup").map((d, k) => ({
    numero: txt(d, "nDup") || String(k + 1).padStart(3, "0"),
    vencimento: txt(d, "dVenc") || emissao,
    valor: centavos(txt(d, "vDup")),
  }));
  return {
    chave, emissao, total, duplicatas,
    numero: txt(ide, "nNF"),
    serie: txt(ide, "serie"),
    natureza: txt(ide, "natOp") || undefined,
    emitente: {
      nome: txt(emit, "xNome"), fantasia: txt(emit, "xFant") || undefined, documento: txt(emit, "CNPJ") || txt(emit, "CPF"),
      cidade: txt(emit, "xMun") || undefined, uf: txt(emit, "UF") || undefined, telefone: txt(emit, "fone") || undefined,
    },
    destinatario: { nome: txt(dest, "xNome"), documento: txt(dest, "CNPJ") || txt(dest, "CPF") },
    itens: todos(inf, "det").map((d) => {
      const p = um(d, "prod");
      return { descricao: txt(p, "xProd"), quantidade: Number(txt(p, "qCom") || 0), unidade: txt(p, "uCom"), valor: centavos(txt(p, "vProd")) };
    }),
  };
}

/** Parcelas da nota: as duplicatas, ou uma só (total na data de emissão) quando a nota não tem cobrança. */
export const parcelasDaNota = (n: NotaFiscal): Duplicata[] =>
  n.duplicatas.length ? n.duplicatas : [{ numero: "001", vencimento: n.emissao, valor: n.total }];

/** "12345 / série 1" para mostrar e gravar. */
export const numeroDaNota = (n: Pick<NotaFiscal, "numero" | "serie">) => (n.serie && n.serie !== "0" ? `${n.numero} / série ${n.serie}` : n.numero);
