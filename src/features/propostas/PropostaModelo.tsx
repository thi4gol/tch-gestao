"use client";
// Proposta comercial no modelo oficial da TCH (capa escura, página do projeto com foto e resumo do investimento).
// Três páginas A4: o navegador imprime ou salva em PDF exatamente o que aparece aqui.
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { Montserrat, Playfair_Display } from "next/font/google";
import { EmptyState, LoadingState } from "@/components/common";
import { totalFinal, totalItem } from "@/lib/calc";
import { diasEntre, formatarBRL } from "@/lib/format";
import { useConfig, useDados } from "@/services/repository";
import { CONDICAO_ESPECIAL, condicoesProposta, nomeArquivoProposta, tituloProjeto } from "./propostaCalculo";
import type { Cliente, ItemValor, Proposta } from "@/types/domain";

const serif = Playfair_Display({ subsets: ["latin"], weight: ["400", "500"], style: ["normal", "italic"], variable: "--pm-serif" });
const sans = Montserrat({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--pm-sans" });


/** Foto padrão por catálogo enquanto o produto não tem foto própria. Novas fotos entram em public/proposta/. */
const FOTO_PADRAO: Record<string, string> = { Saunas: "/proposta/sauna.jpg" };

const qtd = (i: ItemValor) => (i.unidade === "un" ? String(i.quantidade) : `${String(i.quantidade).replace(".", ",")} ${i.unidade}`);
const minusculaInicial = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

/** Número no formato do modelo: 2026-1203-1 (data + ordem da proposta no dia). */
function numero(p: Proposta, todas: Proposta[]): string {
  const doDia = todas.filter((x) => x.data === p.data).sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
  const [a, m, d] = p.data.split("-");
  return `${a}-${m}${d}-${Math.max(1, doDia.findIndex((x) => x.id === p.id) + 1)}`;
}

function endereco(c?: Cliente): string[] {
  if (!c) return [];
  const l1 = [c.rua && `${c.rua}${c.numero ? `, ${c.numero}` : ""}`, c.complemento].filter(Boolean).join(" · ");
  const l2 = [c.bairro, c.cidade && `${c.cidade}${c.estado ? `/${c.estado}` : ""}`, c.cep && `CEP ${c.cep}`].filter(Boolean).join(" · ");
  return [l1, l2].filter(Boolean);
}

// Cores e medidas tiradas do PDF-modelo (página A4 = 596 × 842 pt, margem lateral 48 pt).
const COR = {
  fundo: "#0f0f0f", creme: "#faf9f5", branco: "#faf9f6", rotuloOuro: "#e9d39c", italico: "#e2c98e", cinza: "#a39e95", claro: "#d9d4ca",
  marrom: "#7a5f33", texto: "#101010", suave: "#4a463f", linhaEscura: "#3a342b", linhaClara: "#dbd4c3", caixaBorda: "#c8bea7", caixaFundo: "#f1ece2", borda50: "#795e33",
};
const SERIF = "var(--pm-serif)";
type Estilo = React.CSSProperties;
/** Posição absoluta em pontos, como no PDF. */
const em = (left: number, top: number, extra: Estilo = {}): Estilo => ({ position: "absolute", left: `${left}pt`, top: `${top}pt`, ...extra });
const pt = (n: number) => `${n}pt`;

function Rotulo({ children, cor, tam = 8.2, estilo }: { children: React.ReactNode; cor: string; tam?: number; estilo?: Estilo }) {
  return <div style={{ fontSize: pt(tam), letterSpacing: "0.32em", textTransform: "uppercase", color: cor, fontWeight: 600, lineHeight: 1.2, whiteSpace: "nowrap", ...estilo }}>{children}</div>;
}

/** Logo horizontal oficial (símbolo + TCH | Experiência). Proporção 1200 × 214. */
const LOGO_PROP = 1200 / 214;
function Marca({ x, y, h, claro }: { x: number; y: number; h: number; claro: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={claro ? "/proposta/logo-horizontal-claro.png" : "/proposta/logo-horizontal-escuro.png"} alt="TCH Experiência" style={em(x, y, { height: pt(h), width: pt(h * LOGO_PROP) })} />;
}

function Rodape({ n, pagina, total = 3, escuro }: { n: string; pagina: number; total?: number; escuro?: boolean }) {
  return (
    <>
      <Rotulo cor={escuro ? COR.cinza : "#6b665e"} tam={7.5} estilo={em(48, 806, { fontWeight: 400 })}>TCH Experiência · Proposta nº {n}</Rotulo>
      <Rotulo cor={escuro ? COR.rotuloOuro : COR.marrom} tam={7.5} estilo={em(512, 807)}>{String(pagina).padStart(2, "0")} / {String(total).padStart(2, "0")}</Rotulo>
    </>
  );
}

/** As 14 linhas onduladas da capa: cinza no alto, douradas embaixo (y 244 a 416 pt no modelo).
 *  Vão como imagem: o gerador de PDF (html2canvas) não desenha o <svg> direto na página. Resolução 3x para sair nítida. */
const ONDAS = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1788" height="570" viewBox="0 0 596 200" preserveAspectRatio="none"><defs><linearGradient id="ouro" x1="0" x2="1"><stop offset="0" stop-color="#8a6a3a"/><stop offset=".5" stop-color="#e2c98e"/><stop offset="1" stop-color="#8a6a3a"/></linearGradient></defs>${
    Array.from({ length: 14 }, (_, i) => `<path fill="none" stroke-width="0.7" stroke="${i >= 8 ? "url(#ouro)" : "#4a4a4a"}" stroke-opacity="${(i >= 8 ? 0.45 + (i - 8) * 0.09 : 0.35 + i * 0.05).toFixed(2)}" d="M0 ${20 + i * 10} C 140 ${-6 + i * 10}, 330 ${(86 + i * 8.6).toFixed(1)}, 596 ${(8 + i * 10.4).toFixed(1)}"/>`).join("")
  }</svg>`)}`;
function Ondas() {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={ONDAS} alt="" style={em(0, 236, { width: pt(596), height: pt(190), maxWidth: "none" })} />;
}

/** Página de um produto. Com foto: imagem cheia, cortada sem distorcer. Sem foto: só o título e a ficha, no meio da página. */
function PaginaProduto({ src, nome, rotulo, ficha, n, pagina, total, estilo }: { src?: string; nome: [string, string]; rotulo: string; ficha: string[][]; n: string; pagina: number; total: number; estilo: Estilo }) {
  // Endereço de foto que não abre conta como produto sem foto.
  const [quebrada, setQuebrada] = useState<string>();
  const foto = src && src !== quebrada ? src : undefined;
  const [titulo, subtitulo] = nome;
  const tam = foto ? 34.5 : 43.5;
  const tituloEl = (
    <>{titulo}{subtitulo && <><br /><em style={{ color: COR.italico, fontSize: pt(subtitulo.length > 22 ? tam * 0.75 : tam) }}>{subtitulo}</em></>}</>
  );
  const linhas = ficha.map(([k, v]) => (
    <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: pt(10), minHeight: pt(26), alignItems: "center", borderBottom: `1pt solid ${COR.linhaEscura}`, fontSize: pt(9.8) }}>
      <span style={{ color: COR.cinza }}>{k}</span><span style={{ color: COR.branco, textAlign: "right" }}>{v}</span>
    </div>
  ));
  return (
    <section data-pagina className="shadow-xl print:shadow-none" style={estilo}>
      {foto ? (
        <>
          {/* Fundo em vez de <img object-fit>: o gerador de PDF (html2canvas) ignora object-fit e esticava a foto. */}
          <div style={em(0, 0, { width: pt(596), height: pt(693), backgroundImage: `url("${foto.replace(/["\\\n]/g, encodeURIComponent)}")`, backgroundSize: "cover", backgroundPosition: "center", backgroundRepeat: "no-repeat" })} />
          {/* eslint-disable-next-line @next/next/no-img-element -- só para saber se a foto abre */}
          <img src={foto} alt="" hidden onError={() => setQuebrada(foto)} data-html2canvas-ignore />
          <div style={em(0, 0, { width: pt(596), height: pt(693), background: "linear-gradient(180deg, rgba(15,15,15,.25) 0%, rgba(15,15,15,0) 12%, rgba(15,15,15,0) 62%, rgba(15,15,15,.75) 82%, #0f0f0f 100%)" })} />
          <Rotulo cor={COR.claro} tam={7.1} estilo={em(0, 39, { left: "auto", right: pt(48) })}>Imagem ilustrativa</Rotulo>
          <Rotulo cor={COR.rotuloOuro} estilo={em(48, 615)}>{rotulo}</Rotulo>
          <h2 style={em(48, 632, { width: pt(280), fontFamily: SERIF, fontSize: pt(tam), lineHeight: 0.86, color: COR.branco, fontWeight: 400, margin: 0 })}>{tituloEl}</h2>
          {ficha.length > 0 && <div style={em(338, 600, { width: pt(210), borderTop: `1pt solid ${COR.creme}` })}>{linhas}</div>}
        </>
      ) : (
        <div style={em(48, 300, { width: pt(500) })}>
          <div style={{ width: pt(54), height: pt(2), background: COR.italico, marginBottom: pt(18) }} />
          <Rotulo cor={COR.rotuloOuro}>{rotulo}</Rotulo>
          <h2 style={{ fontFamily: SERIF, fontSize: pt(tam), lineHeight: 1.08, color: COR.branco, fontWeight: 400, margin: `${pt(12)} 0 0` }}>{tituloEl}</h2>
          {ficha.length > 0 && <div style={{ marginTop: pt(30), borderTop: `1pt solid ${COR.creme}` }}>{linhas}</div>}
        </div>
      )}
      <Marca x={48} y={30} h={22} claro />
      <Rodape n={n} pagina={pagina} total={total} escuro />
    </section>
  );
}

function Documento({ p }: { p: Proposta }) {
  const { propostas, clientes, produtos } = useDados();
  const { juros12xPct } = useConfig();
  const cliente = clientes.find((c) => c.id === p.clienteId);
  const n = numero(p, propostas);
  const total = totalFinal(p);
  const c = condicoesProposta(total, juros12xPct);
  const itens = p.itens.filter((i) => i.descricao);
  const principal = [...itens].sort((a, b) => totalItem(b) - totalItem(a))[0];
  const [titulo, subtitulo] = tituloProjeto(principal?.descricao ?? "Projeto TCH");
  const produto = produtos.find((x) => (principal?.codigo && x.codigo === principal.codigo) || x.nome === principal?.descricao);
  const foto = p.foto || principal?.imagem || produto?.imagem || FOTO_PADRAO[principal?.categoria ?? ""];
  const apresentacao = p.apresentacao?.trim()
    || `${itens.map((i, k) => (k ? minusculaInicial(i.descricao) : i.descricao)).join(" e ")}, pensados para o seu espaço.`;
  const ficha = (p.ficha?.trim() ? p.ficha.split("\n").map((l) => l.split(/:\s*/)) : itens.slice(0, 5).map((i) => [i.descricao, qtd(i)]))
    .filter(([k, v]) => k && v).map(([k, ...v]) => [k.trim(), v.join(": ").trim()]);
  const local = p.localEntrega?.trim() ? p.localEntrega.split(/\n/) : endereco(cliente);
  const validade = Math.max(0, diasEntre(p.data, p.validade));
  const [dA, dM, dD] = p.data.split("-");
  // Fotos dos produtos: a de cada item (ou do catálogo) + as extras escolhidas, sem repetir a foto da página 2.
  const fotoDoItem = (i: ItemValor) => i.imagem || produtos.find((x) => (i.codigo && x.codigo === i.codigo) || x.nome === i.descricao)?.imagem;
  // Uma página de foto cheia por produto, no mesmo estilo da página 2 (que já mostra o item principal).
  type PaginaProd = { src?: string; nome: string; ficha: [string, string][] };
  const doCatalogo = (i: ItemValor) => produtos.find((x) => (i.codigo && x.codigo === i.codigo) || x.nome === i.descricao);
  const fichaItem = (i: ItemValor): [string, string][] => {
    const linhas: [string, string][] = [["Quantidade", qtd(i)]];
    if (i.acabamento) linhas.push(["Acabamento", i.acabamento]);
    for (const l of (i.especificacoes || doCatalogo(i)?.descricao || "").split(/\n|;/)) {
      const [k, ...v] = l.split(/:\s*/);
      if (k?.trim() && v.join(":").trim() && linhas.length < 5) linhas.push([k.trim(), v.join(": ").trim()]);
    }
    return linhas;
  };
  const galeria: PaginaProd[] = p.semGaleria ? [] : [
    ...itens.filter((i) => i !== principal).map((i) => ({ src: fotoDoItem(i), nome: i.descricao, ficha: fichaItem(i) })),
    ...(p.fotos ?? []).filter((src) => src !== foto && !itens.some((i) => fotoDoItem(i) === src))
      .map((src) => ({ src, nome: produtos.find((x) => x.imagem === src)?.nome ?? "Imagem ilustrativa", ficha: [] as [string, string][] })),
  ];
  const paginasFotos = galeria;
  const totalPaginas = 3 + paginasFotos.length;
  const pagina = (fundo: string): Estilo => ({ position: "relative", width: pt(596), height: pt(842), overflow: "hidden", background: fundo, breakAfter: "page" });

  // Página 3: a tabela cresce com os itens e empurra os quadros de pagamento.
  const alturaItem = (i: ItemValor) => 47 + (i.detalhes && i.detalhes.length > 70 ? 11 : 0);
  const fimTabela = 131 + itens.reduce((s, i) => s + alturaItem(i), 0) + (p.frete || p.instalacao || p.acrescimos ? 24 : 0);
  const y0 = Math.max(252, fimTabela + 15);
  const especial = (p.formaPagamento ?? "").startsWith(CONDICAO_ESPECIAL);
  // Sem a condição especial, o bloco de validade sobe para o lugar dela.
  const y1 = y0 + (especial ? 279 : 169);

  return (
    <div className={`${serif.variable} ${sans.variable} flex flex-col items-center gap-8 bg-neutral-300 py-8 print:block print:bg-white print:p-0`} style={{ fontFamily: "var(--pm-sans)" }}>
      <style>{"@page { size: A4; margin: 0 } @media print { html, body { margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; background: #fff } section[data-pagina] { width: 210mm !important; height: 296.5mm !important; margin: 0 !important; } section[data-pagina]:last-of-type { break-after: auto !important; } }"}</style>

      {/* 01 · Capa */}
      <section data-pagina className="shadow-xl print:shadow-none" style={pagina(COR.fundo)}>
        <Marca x={48} y={42} h={28} claro />
        <div style={em(0, 44, { right: pt(48), left: "auto", textAlign: "right" })}>
          <Rotulo cor={COR.rotuloOuro}>Proposta comercial</Rotulo>
          <Rotulo cor={COR.cinza} estilo={{ marginTop: pt(5), letterSpacing: "0.2em", fontWeight: 400 }}>Nº {n} · {`${dD}/${dM}/${dA}`}</Rotulo>
        </div>
        <div style={em(0, 112, { width: pt(596), height: pt(1.4), background: "linear-gradient(90deg, transparent 4%, #7a5f33 20%, #e9d39c 50%, #7a5f33 80%, transparent 96%)" })} />
        <Ondas />
        <div style={em(48, 480, { width: pt(54), height: pt(2), background: COR.italico })} />
        <h1 style={em(48, 497, { fontFamily: SERIF, fontSize: pt(43.5), lineHeight: 1.08, color: COR.branco, fontWeight: 400, margin: 0 })}>
          O prazer de desacelerar<br /><em style={{ color: COR.italico }}>no conforto de casa</em>
        </h1>
        <p style={em(48, 603, { width: pt(500), fontSize: pt(12), lineHeight: 1.6, color: COR.claro, margin: 0 })}>{apresentacao}</p>
        <div style={em(48, 742, { width: pt(500), height: pt(1), background: COR.linhaEscura })} />
        <Rotulo cor={COR.rotuloOuro} estilo={em(48, 758)}>Preparada para</Rotulo>
        <div style={em(48, 776, { fontFamily: SERIF, fontSize: pt(22.5), color: COR.branco })}>{cliente?.nome ?? "—"}</div>
      </section>

      {/* 02 · O projeto */}
      <PaginaProduto src={foto} nome={[titulo, subtitulo]} rotulo="O projeto" ficha={ficha} n={n} pagina={2} total={totalPaginas} estilo={pagina(COR.fundo)} />

      {/* Demais produtos: uma página para cada um */}
      {paginasFotos.map((g, k) => (
        <PaginaProduto key={k} src={g.src} nome={tituloProjeto(g.nome)} rotulo="Também no projeto" ficha={g.ficha} n={n} pagina={3 + k} total={totalPaginas} estilo={pagina(COR.fundo)} />
      ))}

      {/* 03 · Investimento */}
      <section data-pagina className="shadow-xl print:shadow-none" style={pagina(COR.creme)}>
        <Rotulo cor={COR.marrom} estilo={em(48, 33)}>03 · Investimento</Rotulo>
        <h2 style={em(48, 46, { fontFamily: SERIF, fontSize: pt(33), color: COR.texto, fontWeight: 400, margin: 0, lineHeight: 1.1 })}>
          Resumo <em style={{ color: COR.marrom }}>da proposta</em>
        </h2>
        <Marca x={548 - 22 * LOGO_PROP} y={36} h={22} claro={false} />
        <div style={em(48, 105, { width: pt(500), height: pt(1), background: COR.fundo })} />
        <Rotulo cor={COR.suave} tam={7.5} estilo={em(48, 114)}>Item</Rotulo>
        <Rotulo cor={COR.suave} tam={7.5} estilo={em(395, 114)}>Qtd</Rotulo>
        <Rotulo cor={COR.suave} tam={7.5} estilo={em(0, 114, { left: "auto", right: pt(48), letterSpacing: "0.32em", marginRight: "-0.32em" })}>Valor</Rotulo>
        <div style={em(48, 130, { width: pt(500) })}>
          {itens.map((i) => (
            <div key={i.id} style={{ display: "grid", gridTemplateColumns: `${pt(320)} ${pt(60)} 1fr`, alignItems: "center", minHeight: pt(alturaItem(i)), borderTop: `1pt solid ${COR.linhaClara}`, padding: `${pt(9)} 0` }}>
              <div>
                <div style={{ fontFamily: SERIF, fontSize: pt(13.5), color: COR.texto, lineHeight: 1.25 }}>{i.descricao}</div>
                {(i.detalhes || i.unidade !== "un") && (
                  <div style={{ fontSize: pt(9), color: COR.suave, lineHeight: 1.25, marginTop: pt(2) }}>
                    {[i.detalhes, i.unidade !== "un" && `${formatarBRL(i.valorUnitario)}/${i.unidade}`].filter(Boolean).join(" · ")}
                  </div>
                )}
              </div>
              <div style={{ textAlign: "center", fontSize: pt(10.5), color: COR.texto }}>{qtd(i)}</div>
              <div style={{ textAlign: "right", fontSize: pt(11.2), fontWeight: 600, color: COR.texto }}>{totalItem(i) ? formatarBRL(totalItem(i)) : "Cortesia"}</div>
            </div>
          ))}
          {(p.frete > 0 || p.instalacao > 0 || p.acrescimos > 0) && (
            <div style={{ display: "flex", justifyContent: "flex-end", gap: pt(18), borderTop: `1pt solid ${COR.linhaClara}`, padding: `${pt(6)} 0`, fontSize: pt(9), color: COR.suave }}>
              {p.frete > 0 && <span>Frete {formatarBRL(p.frete)}</span>}
              {p.instalacao > 0 && <span>Instalação {formatarBRL(p.instalacao)}</span>}
              {p.acrescimos > 0 && <span>Acréscimos {formatarBRL(p.acrescimos)}</span>}
            </div>
          )}
          <div style={{ borderTop: `1pt solid ${COR.linhaClara}` }} />
        </div>

        {/* À vista */}
        <div style={em(48, y0, { width: pt(500), height: pt(83), background: COR.fundo, borderTop: `3pt solid ${COR.italico}` })}>
          <Rotulo cor={COR.rotuloOuro} estilo={em(22, 25)}>Investimento à vista</Rotulo>
          <div style={em(22, 43, { fontSize: pt(9.4), color: COR.claro })}>Já com 5% de desconto · pagamento único</div>
          <div style={em(0, 16, { left: "auto", right: pt(22), fontFamily: SERIF, fontSize: pt(37.5), color: COR.italico, whiteSpace: "nowrap" })}>{formatarBRL(c.avista)}</div>
        </div>
        {/* 12x */}
        <div style={em(48, y0 + 93, { width: pt(499), height: pt(59), background: "#fff", border: `0.75pt solid ${COR.caixaBorda}`, borderRadius: pt(3) })}>
          <Rotulo cor={COR.marrom} tam={7.9} estilo={em(22, 17)}>Ou em até 12x com juros</Rotulo>
          <div style={em(22, 31, { fontSize: pt(9), color: COR.suave })}>No cartão de crédito · {c.doze ? `total a prazo ${formatarBRL(c.doze.total)}` : "valor da parcela conforme simulação"}</div>
          <div style={em(0, 13, { left: "auto", right: pt(22), fontFamily: SERIF, fontSize: pt(25.5), color: COR.texto, whiteSpace: "nowrap" })}>{c.doze ? `12x ${formatarBRL(c.doze.parcela)}` : "até 12x"}</div>
        </div>
        {/* 50% + 50%: só quando a forma de pagamento da proposta é a condição especial */}
        {especial && <div style={em(48, y0 + 162, { width: pt(499), height: pt(100), background: COR.caixaFundo, border: `0.75pt solid ${COR.borda50}`, borderRadius: pt(3) })}>
          <Rotulo cor={COR.marrom} tam={7.9} estilo={em(22, 14)}>Condição especial · 50% + 50%</Rotulo>
          {[[22, "Entrada para iniciar a obra", formatarBRL(c.entrada), "50% do valor total"], [256, "Na entrega, em até 12x com juros", c.saldo ? `12x ${formatarBRL(c.saldo.parcela)}` : formatarBRL(c.saldoBase), c.saldo ? `No cartão de crédito · total a prazo ${formatarBRL(c.saldo.total)}` : "No cartão de crédito · mais os juros do parcelamento"]].map(([x, a, b, d]) => (
            <div key={String(x)} style={em(Number(x), 33)}>
              <div style={{ fontSize: pt(8.6), color: COR.suave }}>{a}</div>
              <div style={{ fontFamily: SERIF, fontSize: pt(21), color: COR.texto, marginTop: pt(2), whiteSpace: "nowrap" }}>{b}</div>
              <div style={{ fontSize: pt(8.2), color: COR.suave, marginTop: pt(2) }}>{d}</div>
            </div>
          ))}
        </div>}

        <div style={em(48, y1, { width: pt(172), height: pt(1), background: COR.fundo })} />
        <div style={em(238, y1, { width: pt(310), height: pt(1), background: COR.fundo })} />
        <Rotulo cor={COR.marrom} tam={7.5} estilo={em(48, y1 + 11)}>Validade da proposta</Rotulo>
        <div style={em(48, y1 + 24, { fontSize: pt(10.5), color: COR.texto })}>{validade} {validade === 1 ? "dia" : "dias"}</div>
        <Rotulo cor={COR.marrom} tam={7.5} estilo={em(238, y1 + 11)}>Local da obra</Rotulo>
        <div style={em(238, y1 + 24, { width: pt(310), fontSize: pt(10.5), lineHeight: 1.45, color: COR.texto })}>{local.length ? local.map((l) => <div key={l}>{l}</div>) : "A confirmar"}</div>
        {(p.condicoes || p.observacoes) && (
          <div style={em(48, y1 + 64, { width: pt(500), fontSize: pt(8.2), lineHeight: 1.5, color: COR.suave })}>{[p.condicoes, p.observacoes].filter(Boolean).join(" · ")}</div>
        )}
        <div style={em(48, y1 + 101, { width: pt(232), height: pt(0.8), background: COR.fundo })} />
        <div style={em(316, y1 + 101, { width: pt(232), height: pt(0.8), background: COR.fundo })} />
        <div style={em(48, y1 + 108, { fontSize: pt(8.2), color: COR.suave, letterSpacing: "0.08em" })}>ACEITE DO CLIENTE — {cliente?.nome ?? ""}</div>
        <div style={em(316, y1 + 108, { fontSize: pt(8.2), color: COR.suave, letterSpacing: "0.08em" })}>TCH EXPERIÊNCIA</div>
        <Rodape n={n} pagina={totalPaginas} total={totalPaginas} />
      </section>
    </div>
  );
}

/** Gera o PDF a partir das páginas da tela (cada página vira uma imagem A4), sem passar pela impressão do navegador. */
async function baixarPdf(nomeArquivo: string) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
  const paginas = Array.from(document.querySelectorAll<HTMLElement>("section[data-pagina]"));
  if (!paginas.length) throw new Error("Nenhuma página para gerar.");
  await document.fonts.ready;
  const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4", compress: true });
  for (const [k, el] of paginas.entries()) {
    const canvas = await html2canvas(el, {
      scale: 2, useCORS: true, backgroundColor: "#ffffff", logging: false,
      // O html2canvas não entende as cores oklch do tema: no clone, troca por cores simples.
      onclone: (doc) => {
        const st = doc.createElement("style");
        st.textContent = "html,body{color:#101010!important;background:#fff!important} *{border-color:transparent;outline-color:transparent;text-decoration-color:currentColor;box-shadow:none!important;caret-color:auto}";
        doc.head.appendChild(st);
      },
    });
    if (k > 0) pdf.addPage("a4", "portrait");
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 595.28, 841.89, undefined, "FAST");
  }
  pdf.save(nomeArquivo);
}

function Conteudo() {
  const q = useSearchParams();
  const { pronto, propostas, clientes } = useDados();
  const [gerando, setGerando] = useState(false);
  if (!pronto) return <LoadingState />;
  const p = propostas.find((x) => x.id === q.get("id"));
  if (!p) return <EmptyState titulo="Proposta não encontrada" descricao="Abra a proposta pela lista de Propostas." />;
  const nomeArquivo = nomeArquivoProposta(clientes.find((c) => c.id === p.clienteId)?.nome);
  // O título da aba vira o nome sugerido em "Salvar como PDF".
  const imprimir = () => {
    const anterior = document.title;
    document.title = nomeArquivo;
    window.print();
    document.title = anterior;
  };
  return (
    <>
      <div className="fixed right-4 top-4 z-10 flex gap-2 print:hidden">
        <button type="button" className="rounded-md border bg-white px-4 py-2 text-sm shadow" onClick={() => history.back()}>Voltar</button>
        <button type="button" className="rounded-md border bg-white px-4 py-2 text-sm shadow" onClick={imprimir}>Imprimir</button>
        <button
          type="button" disabled={gerando} className="rounded-md bg-black px-4 py-2 text-sm text-white shadow disabled:opacity-60"
          onClick={() => {
            setGerando(true);
            void baixarPdf(`${nomeArquivo}.pdf`)
              .then(() => toast.success("PDF baixado."), (e: Error) => toast.error(`Não foi possível gerar o PDF: ${e.message}`))
              .finally(() => setGerando(false));
          }}
        >{gerando ? "Gerando PDF…" : "Baixar PDF"}</button>
      </div>
      <Documento p={p} />
    </>
  );
}

export default function PropostaModelo() {
  return <Suspense fallback={<LoadingState />}><Conteudo /></Suspense>;
}
