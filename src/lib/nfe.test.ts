import { describe, expect, it } from "vitest";
import { lerNfe, numeroDaNota, parcelasDaNota } from "./nfe";

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><NFe><infNFe Id="NFe35261212345678000199550010000123451000123456" versao="4.00">
<ide><natOp>Venda de mercadoria</natOp><serie>1</serie><nNF>12345</nNF><dhEmi>2026-12-01T10:00:00-03:00</dhEmi></ide>
<emit><CNPJ>12345678000199</CNPJ><xNome>Madeireira Exemplo LTDA</xNome><xFant>Madeiras Ex</xFant><enderEmit><xMun>Curitiba</xMun><UF>PR</UF><fone>4133334444</fone></enderEmit></emit>
<dest><CNPJ>99888777000166</CNPJ><xNome>TCH Experiencia</xNome></dest>
<det nItem="1"><prod><xProd>Deck ipe</xProd><qCom>10.0000</qCom><uCom>M2</uCom><vProd>4000.00</vProd></prod></det>
<det nItem="2"><prod><xProd>Parafusos</xProd><qCom>2</qCom><uCom>CX</uCom><vProd>150.50</vProd></prod></det>
<total><ICMSTot><vNF>4150.50</vNF></ICMSTot></total>
<cobr><dup><nDup>001</nDup><dVenc>2026-12-31</dVenc><vDup>2075.25</vDup></dup><dup><nDup>002</nDup><dVenc>2027-01-30</dVenc><vDup>2075.25</vDup></dup></cobr>
</infNFe></NFe><protNFe><infProt><chNFe>35261212345678000199550010000123451000123456</chNFe></infProt></protNFe></nfeProc>`;

describe("leitura de NF-e", () => {
  it("lê emitente, número, total, itens e duplicatas", () => {
    const n = lerNfe(XML);
    expect(n.chave).toHaveLength(44);
    expect(numeroDaNota(n)).toBe("12345 / série 1");
    expect(n.emissao).toBe("2026-12-01");
    expect(n.emitente).toMatchObject({ nome: "Madeireira Exemplo LTDA", documento: "12345678000199", cidade: "Curitiba", uf: "PR" });
    expect(n.total).toBe(415050);
    expect(n.itens).toHaveLength(2);
    expect(parcelasDaNota(n).map((d) => [d.vencimento, d.valor])).toEqual([["2026-12-31", 207525], ["2027-01-30", 207525]]);
  });
  it("sem cobrança vira uma parcela na emissão; recusa arquivo que não é NF-e", () => {
    const n = lerNfe(XML.replace(/<cobr>[\s\S]*<\/cobr>/, ""));
    expect(parcelasDaNota(n)).toEqual([{ numero: "001", vencimento: "2026-12-01", valor: 415050 }]);
    expect(() => lerNfe("<html></html>")).toThrow(/NF-e/);
  });
});
