"use client";
// Renderizador HTML: mede cada bloco em A4 real e distribui em páginas, repetindo o cabeçalho
// das tabelas, sem cortar linhas e sem deixar título sozinho no fim da página.
// A mesma paginação vale para a prévia e para a impressão (cada página é uma folha).
import { useLayoutEffect, useRef, useState } from "react";
import { LOGO, MARCA, type Bloco, type Celula, type Coluna, type Documento } from "./modelo";

const MM = 96 / 25.4;
/** A4 em pé; relatórios largos (muitas colunas) saem deitados. */
const folha = (doc: Documento) => (doc.paisagem ? { largura: 297, altura: 210, lateral: 14, topo: 12, base: 10 } : { largura: 210, altura: 297, lateral: 16, topo: 14, base: 12 });

type Unidade =
  | { tipo: "bloco"; bloco: Bloco }
  | { tipo: "linha"; tabela: number; linha: number; total?: boolean };

function unidades(doc: Documento): Unidade[] {
  return doc.blocos.flatMap((b, t): Unidade[] => {
    if (b.tipo !== "tabela") return [{ tipo: "bloco", bloco: b }];
    return [...b.linhas.map((_, linha) => ({ tipo: "linha" as const, tabela: t, linha })), ...(b.total ? [{ tipo: "linha" as const, tabela: t, linha: -1, total: true }] : [])];
  });
}

// ——— Componentes do documento (recebem dados estruturados) ———

export function CompanyIdentity({ compacta }: { compacta?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element -- SVG oficial, igual na tela e na impressão
  return <img src={LOGO} alt="TCH Experiência" style={{ height: compacta ? "7mm" : "11mm", width: "auto" }} />;
}

export function DocumentMetadata({ doc }: { doc: Documento }) {
  return (
    <dl className="flex flex-wrap gap-x-[6mm] gap-y-[1mm] text-[8.5pt]">
      {doc.meta.map(([k, v]) => <div key={k}><dt className="inline" style={{ color: MARCA.grafite }}>{k} </dt><dd className="inline font-semibold" style={{ color: MARCA.preto }}>{v}</dd></div>)}
    </dl>
  );
}

export function DocumentHeader({ doc, pagina }: { doc: Documento; pagina: number }) {
  if (pagina > 0) {
    return (
      <header className="flex items-center justify-between pb-[3mm]" style={{ borderBottom: `0.5pt solid ${MARCA.linha}` }}>
        <CompanyIdentity compacta />
        <span className="text-[8pt]" style={{ color: MARCA.grafite }}>{doc.titulo}{doc.numero ? ` ${doc.numero}` : ""} · continuação</span>
      </header>
    );
  }
  return (
    <header className="flex flex-col gap-[4mm] pb-[5mm]" style={{ borderBottom: `0.6pt solid ${MARCA.linha}` }}>
      <div className="flex items-center justify-between gap-[6mm]">
        <div className="flex items-center gap-[3mm]">
          <CompanyIdentity />
          <div className="leading-tight">
            <div className="text-[7pt] font-bold tracking-[0.16em] uppercase" style={{ color: MARCA.champagne }}>{doc.empresa.nome}</div>
            <div className="text-[8pt]" style={{ color: MARCA.grafite }}>{doc.titulo}</div>
          </div>
        </div>
        {doc.numero && <div className="text-[11pt] font-bold" style={{ color: MARCA.floresta }}>{doc.numero}</div>}
      </div>
      <h1 className="text-[20pt] leading-tight font-bold tracking-[-0.01em]" style={{ color: MARCA.preto }}>{doc.numero ? `${doc.titulo} ${doc.numero}` : doc.titulo}</h1>
      {doc.meta.length > 0 && <DocumentMetadata doc={doc} />}
      {doc.aviso && <div className="rounded-[1.5mm] px-[3.5mm] py-[2mm] text-[8pt] font-semibold" style={{ background: "#FDECEA", color: MARCA.alerta }}>{doc.aviso}</div>}
    </header>
  );
}

export function DocumentFooter({ doc, pagina, total }: { doc: Documento; pagina: number; total: number }) {
  return (
    <footer className="flex items-end justify-between gap-[6mm] pt-[3mm] text-[7pt]" style={{ borderTop: `0.5pt solid ${MARCA.linha}`, color: MARCA.grafite }}>
      <div>
        <div className="text-[7.5pt] font-semibold" style={{ color: MARCA.preto }}>{doc.empresa.nome}</div>
        {doc.empresa.linhas.map((l) => <div key={l}>{l}</div>)}
      </div>
      <div className="shrink-0 whitespace-nowrap tabular-nums">{pagina + 1} / {total}</div>
    </footer>
  );
}

function Titulo({ texto }: { texto: string }) {
  return <h2 className="mt-[2mm] mb-[3mm] pb-[1.5mm] text-[8pt] font-bold tracking-[0.1em] uppercase" style={{ color: MARCA.grafite, borderBottom: `0.5pt solid ${MARCA.linha}` }}>{texto}</h2>;
}

/** ClientInformation, PaymentTerms e ReportFiltersSummary usam esta grade de rótulo e valor. */
function Pares({ itens, colunas = 2 }: { itens: [string, string][]; colunas?: 2 | 3 }) {
  return (
    <dl className="grid gap-x-[6mm] gap-y-[3mm] pb-[5mm]" style={{ gridTemplateColumns: `repeat(${colunas}, minmax(0, 1fr))` }}>
      {itens.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-[7.5pt]" style={{ color: MARCA.grafite }}>{k}</dt>
          <dd className="text-[9.5pt] whitespace-pre-line" style={{ color: MARCA.preto }}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function CelulaConteudo({ c, imagem }: { c: string | Celula; imagem?: string }) {
  const corpo = typeof c === "string" ? c : (
    <>
      <span className="block">{c.texto}</span>
      {c.sub && <span className="mt-[0.5mm] block text-[7.5pt] whitespace-pre-line" style={{ color: MARCA.grafite }}>{c.sub}</span>}
    </>
  );
  if (!imagem) return <>{corpo}</>;
  return (
    <span className="flex items-start gap-[3mm]">
      {/* eslint-disable-next-line @next/next/no-img-element -- imagem informada no cadastro do item */}
      <img src={imagem} alt="" style={{ width: "14mm", height: "14mm", objectFit: "cover", borderRadius: "1.5mm" }} />
      <span className="min-w-0">{corpo}</span>
    </span>
  );
}

/** ProductTable e as tabelas de relatório: um trecho da tabela, com cabeçalho repetido em cada página. */
function TabelaParte({ bloco, linhas, total, cabecalho = true, rodapeEspaco = true }: { bloco: Extract<Bloco, { tipo: "tabela" }>; linhas: number[]; total?: boolean; cabecalho?: boolean; rodapeEspaco?: boolean }) {
  const alinhar = (c: Coluna): "right" | "left" => (c.direita ? "right" : "left");
  return (
    <table className={bloco.compacta ? "w-full text-[7.5pt]" : "w-full text-[8.5pt]"} style={{ tableLayout: "fixed", borderCollapse: "collapse", marginBottom: rodapeEspaco ? "6mm" : 0 }}>
      <colgroup>{bloco.colunas.map((c) => <col key={c.rotulo} style={{ width: `${c.largura * 100}%` }} />)}</colgroup>
      {cabecalho && (
        <thead>
          <tr style={{ background: MARCA.offwhite }}>
            {bloco.colunas.map((c, j) => <th key={c.rotulo} className="px-[2.5mm] py-[2.2mm] text-[7.5pt] font-normal" style={{ textAlign: alinhar(c), color: MARCA.grafite, borderTopLeftRadius: j === 0 ? "1.5mm" : 0, borderBottomLeftRadius: j === 0 ? "1.5mm" : 0, borderTopRightRadius: j === bloco.colunas.length - 1 ? "1.5mm" : 0, borderBottomRightRadius: j === bloco.colunas.length - 1 ? "1.5mm" : 0 }}>{c.rotulo}</th>)}
          </tr>
        </thead>
      )}
      <tbody>
        {linhas.map((i) => (
          <tr key={i} style={{ borderBottom: `0.4pt solid ${MARCA.linha}` }}>
            {bloco.linhas[i].map((c, j) => (
              <td key={j} className="px-[2mm] py-[2.4mm] align-middle tabular-nums" style={{ textAlign: alinhar(bloco.colunas[j]), color: MARCA.preto, whiteSpace: bloco.colunas[j]?.direita ? "nowrap" : undefined }}>
                <CelulaConteudo c={c} imagem={j === 0 ? bloco.imagens?.[i] : undefined} />
              </td>
            ))}
          </tr>
        ))}
        {total && bloco.total && (
          <tr style={{ borderTop: `1pt solid ${MARCA.floresta}` }}>
            {bloco.total.map((c, j) => <td key={j} className="px-[2mm] py-[2.4mm] font-bold tabular-nums" style={{ textAlign: alinhar(bloco.colunas[j]), color: MARCA.floresta, whiteSpace: "nowrap" }}>{c}</td>)}
          </tr>
        )}
      </tbody>
    </table>
  );
}

/** FinancialSummary: alinhado à direita, total em destaque. */
function Resumo({ linhas }: { linhas: Extract<Bloco, { tipo: "resumo" }>["linhas"] }) {
  return (
    <div className="flex justify-end pb-[6mm]">
      <dl className="w-[88mm] text-[9pt]">
        {linhas.map((l) => (
          <div key={l.rotulo} className="flex justify-between gap-[4mm] px-[4mm] py-[1.8mm]" style={l.destaque ? { background: MARCA.floresta, color: "#fff", marginTop: "2mm", borderRadius: "2mm", paddingTop: "3mm", paddingBottom: "3mm" } : { borderBottom: `0.5pt solid ${MARCA.linha}`, color: MARCA.grafite }}>
            <dt className={l.destaque ? "self-center text-[8.5pt]" : ""}>{l.rotulo}</dt>
            <dd className={l.destaque ? "text-[13pt] font-bold tabular-nums" : "tabular-nums"} style={l.destaque ? undefined : { color: MARCA.preto }}>{l.valor}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** ReportTotals: poucos números grandes. */
function Indicadores({ itens }: { itens: { rotulo: string; valor: string }[] }) {
  return (
    <div className="grid gap-[4mm] pb-[6mm]" style={{ gridTemplateColumns: `repeat(${Math.min(4, itens.length)}, minmax(0, 1fr))` }}>
      {itens.map((i) => (
        <div key={i.rotulo} className="flex flex-col gap-[1.5mm] px-[4mm] py-[3.5mm]" style={{ border: `0.6pt solid ${MARCA.linha}`, borderRadius: "2mm" }}>
          <div className="text-[7.5pt]" style={{ color: MARCA.grafite }}>{i.rotulo}</div>
          <div className="text-[14pt] leading-tight font-bold tracking-[-0.01em] tabular-nums" style={{ color: MARCA.preto }}>{i.valor}</div>
        </div>
      ))}
    </div>
  );
}

export function SignatureArea({ nomes }: { nomes: string[] }) {
  return (
    <div className="grid gap-[10mm] pt-[14mm] pb-[4mm]" style={{ gridTemplateColumns: `repeat(${nomes.length}, minmax(0, 1fr))` }}>
      {nomes.map((n) => (
        <div key={n} className="pt-[2mm] text-center text-[8.5pt]" style={{ borderTop: `0.6pt solid ${MARCA.grafite}`, color: MARCA.grafite }}>{n}</div>
      ))}
    </div>
  );
}

function BlocoHtml({ bloco }: { bloco: Bloco }) {
  switch (bloco.tipo) {
    case "titulo": return <Titulo texto={bloco.texto} />;
    case "pares": return <Pares itens={bloco.itens} colunas={bloco.colunas} />;
    case "resumo": return <Resumo linhas={bloco.linhas} />;
    case "indicadores": return <Indicadores itens={bloco.itens} />;
    case "texto": return <p className="pb-[4mm] text-[9pt] leading-relaxed whitespace-pre-line" style={{ color: MARCA.grafite }}>{bloco.texto}</p>;
    case "assinatura": return <SignatureArea nomes={bloco.nomes} />;
    case "tabela": return <TabelaParte bloco={bloco} linhas={bloco.linhas.map((_, i) => i)} total />;
  }
}

function Folha({ doc, pagina, total, children }: { doc: Documento; pagina: number; total: number; children?: React.ReactNode }) {
  const PAGINA = folha(doc);
  return (
    <section
      id={`doc-pagina-${pagina}`} className="doc-folha flex flex-col bg-white font-sans"
      style={{ width: `${PAGINA.largura}mm`, height: `${PAGINA.altura}mm`, padding: `${PAGINA.topo}mm ${PAGINA.lateral}mm ${PAGINA.base}mm`, color: MARCA.preto }}
    >
      <DocumentHeader doc={doc} pagina={pagina} />
      <div className="doc-corpo min-h-0 flex-1 overflow-hidden pt-[5mm]">{children}</div>
      <DocumentFooter doc={doc} pagina={pagina} total={total} />
    </section>
  );
}

/** Renderiza as unidades de uma página agrupando linhas consecutivas da mesma tabela. */
function ConteudoPagina({ doc, itens }: { doc: Documento; itens: Unidade[] }) {
  const grupos: { chave: string; u: Unidade[] }[] = [];
  for (const u of itens) {
    const ultimo = grupos.at(-1);
    if (u.tipo === "linha" && ultimo && ultimo.u[0].tipo === "linha" && ultimo.u[0].tabela === u.tabela) ultimo.u.push(u);
    else grupos.push({ chave: u.tipo === "linha" ? `t${u.tabela}-${u.linha}` : `b${grupos.length}`, u: [u] });
  }
  return grupos.map((g) => {
    const p = g.u[0];
    if (p.tipo === "bloco") return <BlocoHtml key={g.chave} bloco={p.bloco} />;
    const bloco = doc.blocos[p.tabela] as Extract<Bloco, { tipo: "tabela" }>;
    const linhas = g.u.flatMap((x) => (x.tipo === "linha" && !x.total ? [x.linha] : []));
    return <TabelaParte key={g.chave} bloco={bloco} linhas={linhas} total={g.u.some((x) => x.tipo === "linha" && x.total)} />;
  });
}

/** Mede tudo fora da tela e devolve as páginas. Recalcula quando o documento muda. */
export function DocumentoPaginado({ doc, zoom = 1, aoPaginar }: { doc: Documento; zoom?: number; aoPaginar?: (n: number) => void }) {
  const medidor = useRef<HTMLDivElement>(null);
  const [paginas, setPaginas] = useState<Unidade[][] | null>(null);
  const us = unidades(doc);
  const PAGINA = folha(doc);

  useLayoutEffect(() => {
    let vivo = true;
    const medir = () => {
      const raiz = medidor.current;
      if (!raiz || !vivo) return;
      const alt = (sel: string) => (raiz.querySelector(sel) as HTMLElement | null)?.getBoundingClientRect().height ?? 0;
      const corpo = (p: number) => PAGINA.altura * MM - (PAGINA.topo + PAGINA.base) * MM - alt(p === 0 ? "[data-cab='0']" : "[data-cab='1']") - alt("[data-rodape]") - 9 * MM;
      const h = us.map((_, i) => alt(`[data-u='${i}']`));
      const cab = (t: number) => alt(`[data-th='${t}']`);
      const abertaNa = (pg: Unidade[], t: number) => { const u = pg.at(-1); return !!u && u.tipo === "linha" && u.tabela === t; };
      const custo = (pg: Unidade[], i: number) => { const u = us[i]; return h[i] + (u.tipo === "linha" && !abertaNa(pg, u.tabela) ? cab(u.tabela) : 0); };

      const result: Unidade[][] = [];
      let atual: Unidade[] = [];
      let usado = 0;
      us.forEach((u, i) => {
        let precisa = custo(atual, i);
        // Título nunca fica sozinho no pé da página: vai junto com o que vem depois.
        if (u.tipo === "bloco" && u.bloco.tipo === "titulo" && i + 1 < us.length) precisa += custo([...atual, u], i + 1);
        if (usado + precisa > corpo(result.length) && atual.length) {
          result.push(atual);
          atual = [];
          usado = 0;
        }
        usado += custo(atual, i);
        atual.push(u);
      });
      result.push(atual);
      setPaginas(result);
      aoPaginar?.(result.length);
    };
    // Fontes e imagens mudam as alturas: mede depois que carregam.
    const imagens = [...(medidor.current?.querySelectorAll("img") ?? [])].map((img) => (img.complete ? Promise.resolve() : new Promise((r) => { img.onload = img.onerror = r; })));
    void Promise.all([document.fonts.ready, ...imagens]).then(medir);
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- o documento inteiro é a dependência
  }, [JSON.stringify(doc)]);

  const total = paginas?.length ?? 1;
  return (
    <>
      {doc.paisagem && <style>{"@page { size: A4 landscape; margin: 0 }"}</style>}
      <div ref={medidor} aria-hidden className="pointer-events-none invisible fixed top-0 -left-[10000px] font-sans" style={{ width: `${(PAGINA.largura - PAGINA.lateral * 2)}mm` }}>
        <div data-cab="0"><DocumentHeader doc={doc} pagina={0} /></div>
        <div data-cab="1"><DocumentHeader doc={doc} pagina={1} /></div>
        <div data-rodape><DocumentFooter doc={doc} pagina={0} total={9} /></div>
        {us.map((u, i) => {
          if (u.tipo === "bloco") return <div key={i} data-u={i} className="flow-root"><BlocoHtml bloco={u.bloco} /></div>;
          const bloco = doc.blocos[u.tabela] as Extract<Bloco, { tipo: "tabela" }>;
          return (
            <div key={i}>
              {u.linha === 0 && <div data-th={u.tabela}><TabelaParte bloco={bloco} linhas={[]} rodapeEspaco={false} /></div>}
              <div data-u={i} className="flow-root"><TabelaParte bloco={bloco} linhas={u.total ? [] : [u.linha]} total={u.total} cabecalho={false} rodapeEspaco={!!u.total || u.linha === bloco.linhas.length - 1} /></div>
            </div>
          );
        })}
      </div>
      <div className="doc-paginas mx-auto flex w-fit flex-col gap-6" style={{ zoom }}>
        {paginas ? paginas.map((itens, i) => (
          <Folha key={i} doc={doc} pagina={i} total={total}><ConteudoPagina doc={doc} itens={itens} /></Folha>
        )) : <Folha doc={doc} pagina={0} total={1} />}
      </div>
    </>
  );
}

