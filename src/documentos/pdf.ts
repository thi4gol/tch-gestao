// Renderizador PDF (arquivo vetorial, texto selecionável) do mesmo modelo usado na prévia.
// Visual igual ao do sistema: sans-serif, títulos de seção em caixa alta discreta, cartões com borda fina,
// tabelas com cabeçalho em fundo suave e total em verde. jsPDF cuida da paginação das tabelas.
import { LOGO, LOGO_PROPORCAO, MARCA, type Bloco, type Documento } from "./modelo";

type RGB = [number, number, number];
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const C = {
  verde: rgb(MARCA.floresta), dourado: rgb(MARCA.champagne), suave: rgb(MARCA.offwhite), texto: rgb(MARCA.preto),
  cinza: rgb(MARCA.grafite), linha: rgb(MARCA.linha), alerta: rgb(MARCA.alerta), branco: [255, 255, 255] as RGB,
};
// As fontes padrão do PDF usam Latin-1: troca o que ficaria em branco.
const latin = (t: string) => t.replace(/[−–—]/g, "-").replace(/→/g, ">").replace(/[“”]/g, '"').replace(/ /g, " ");

async function imagemPng(src: string, largura: number, altura: number): Promise<string | null> {
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = src;
    await img.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: largura, height: altura });
    const ctx = canvas.getContext("2d")!;
    // Corte central, como object-fit: cover.
    const escala = Math.max(largura / img.naturalWidth, altura / img.naturalHeight);
    const w = img.naturalWidth * escala;
    const h = img.naturalHeight * escala;
    ctx.drawImage(img, (largura - w) / 2, (altura - h) / 2, w, h);
    return canvas.toDataURL("image/png");
  } catch {
    return null; // imagem externa sem permissão de leitura: o documento segue sem ela
  }
}

/** Gera o PDF do modelo. imprimir=true abre o mesmo PDF numa aba com a janela de impressão, em vez de baixar. */
export async function gerarPdf(doc: Documento, imprimir = false): Promise<void> {
  // A aba é aberta já no clique (antes do await) para o navegador não bloquear o pop-up.
  const aba = imprimir ? window.open("", "_blank") : null;
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: doc.paisagem ? "landscape" : "portrait" });
  const W = doc.paisagem ? 297 : 210, H = doc.paisagem ? 210 : 297;
  const L = doc.paisagem ? 14 : 16, R = W - L, TOPO = doc.paisagem ? 12 : 15, BASE = H - (doc.paisagem ? 18 : 22), larguraUtil = R - L;
  const logo = await imagemPng(LOGO, 420, Math.round(420 / LOGO_PROPORCAO));
  const imagens = new Map<string, string | null>();
  for (const b of doc.blocos) if (b.tipo === "tabela") for (const src of b.imagens ?? []) if (src && !imagens.has(src)) imagens.set(src, await imagemPng(src, 160, 160));

  const fonte = (estilo: "normal" | "bold", tamanho: number, cor: RGB) => pdf.setFont("helvetica", estilo).setFontSize(tamanho).setTextColor(...cor);

  const cabecalho = (primeira: boolean): number => {
    if (!primeira) {
      if (logo) pdf.addImage(logo, "PNG", L, TOPO - 1, 7 * LOGO_PROPORCAO, 7, "logo", "FAST");
      fonte("normal", 8, C.cinza).text(latin(`${doc.titulo}${doc.numero ? ` ${doc.numero}` : ""} · continuação`), R, TOPO + 3.5, { align: "right" });
      pdf.setDrawColor(...C.linha).setLineWidth(0.2).line(L, TOPO + 9, R, TOPO + 9);
      return TOPO + 15;
    }
    // Linha 1: logo + nome da empresa | número do documento
    if (logo) pdf.addImage(logo, "PNG", L, TOPO - 2, 11 * LOGO_PROPORCAO, 11, "logo", "FAST");
    const xNome = L + (logo ? 11 * LOGO_PROPORCAO + 3 : 0);
    pdf.setCharSpace(0.5);
    fonte("bold", 7, C.dourado).text(latin(doc.empresa.nome.toUpperCase()), xNome, TOPO + 2.5);
    pdf.setCharSpace(0);
    fonte("normal", 8, C.cinza).text(latin(doc.titulo), xNome, TOPO + 7);
    if (doc.numero) fonte("bold", 11, C.verde).text(latin(doc.numero), R, TOPO + 2.5, { align: "right" });
    // Título grande
    let y = TOPO + 20;
    fonte("bold", 20, C.texto).text(latin(doc.numero ? `${doc.titulo} ${doc.numero}` : doc.titulo), L, y);
    // Metadados como linha de pares discretos
    if (doc.meta.length) {
      y += 7;
      let x = L;
      for (const [k, v] of doc.meta) {
        const rot = latin(`${k} `), val = latin(v);
        fonte("normal", 8.5, C.cinza).text(rot, x, y);
        const wr = pdf.getTextWidth(rot);
        fonte("bold", 8.5, C.texto).text(val, x + wr, y);
        x += wr + pdf.getTextWidth(val) + 7;
        if (x > R - 30) { x = L; y += 4.6; }
      }
    }
    y += 5;
    pdf.setDrawColor(...C.linha).setLineWidth(0.25).line(L, y, R, y);
    y += 7;
    if (doc.aviso) {
      pdf.setFillColor(253, 236, 234).roundedRect(L, y - 1, larguraUtil, 8, 1.5, 1.5, "F");
      fonte("bold", 8, C.alerta).text(latin(doc.aviso), L + 3.5, y + 4);
      y += 12;
    }
    return y;
  };

  let y = cabecalho(true);
  const novaPagina = () => { pdf.addPage(); y = cabecalho(false); };
  const garantir = (altura: number) => { if (y + altura > BASE) novaPagina(); };

  const desenhar = (b: Bloco, proximo?: Bloco) => {
    if (b.tipo === "titulo") {
      // Título só começa se houver espaço para ele e para o começo do bloco seguinte.
      garantir(proximo?.tipo === "tabela" ? 28 : 20);
      y += 2;
      pdf.setCharSpace(0.4);
      fonte("bold", 8, C.cinza).text(latin(b.texto.toUpperCase()), L, y + 3);
      pdf.setCharSpace(0);
      pdf.setDrawColor(...C.linha).setLineWidth(0.2).line(L, y + 5.5, R, y + 5.5);
      y += 9;
      return;
    }
    if (b.tipo === "pares") {
      const cols = b.colunas ?? 2;
      const w = larguraUtil / cols;
      for (let i = 0; i < b.itens.length; i += cols) {
        const linha = b.itens.slice(i, i + cols);
        const alturas = linha.map(([, v]) => pdf.setFontSize(9.5).splitTextToSize(latin(v), w - 5).length);
        const h = 5 + Math.max(...alturas) * 4.3;
        garantir(h);
        linha.forEach(([k, v], j) => {
          fonte("normal", 7.5, C.cinza).text(latin(k), L + j * w, y + 2.5);
          fonte("normal", 9.5, C.texto).text(pdf.splitTextToSize(latin(v), w - 5), L + j * w, y + 7);
        });
        y += h + 2.5;
      }
      y += 2;
      return;
    }
    if (b.tipo === "texto") {
      fonte("normal", 9, C.cinza);
      for (const linha of pdf.splitTextToSize(latin(b.texto), larguraUtil)) { garantir(4.6); pdf.text(linha, L, y + 3.5); y += 4.6; }
      y += 4;
      return;
    }
    if (b.tipo === "indicadores") {
      const n = Math.min(4, b.itens.length);
      const gap = 4;
      const w = (larguraUtil - (n - 1) * gap) / n;
      for (let i = 0; i < b.itens.length; i += n) {
        garantir(21);
        b.itens.slice(i, i + n).forEach((it, j) => {
          const x = L + j * (w + gap);
          pdf.setDrawColor(...C.linha).setLineWidth(0.25).roundedRect(x, y, w, 19, 2, 2, "S");
          fonte("normal", 7.5, C.cinza).text(latin(it.rotulo), x + 4, y + 6);
          const valor = latin(it.valor);
          let tam = 15;
          while (tam > 9 && pdf.setFontSize(tam).getTextWidth(valor) > w - 8) tam -= 0.5;
          fonte("bold", tam, C.texto).text(valor, x + 4, y + 14);
        });
        y += 19 + gap;
      }
      y += 3;
      return;
    }
    if (b.tipo === "resumo") {
      const w = 88, x = R - w;
      garantir(b.linhas.length * 7.5 + 6);
      for (const l of b.linhas) {
        if (l.destaque) {
          y += 2;
          pdf.setFillColor(...C.verde).roundedRect(x, y, w, 11, 2, 2, "F");
          fonte("normal", 8.5, C.branco).text(latin(l.rotulo), x + 4, y + 7);
          fonte("bold", 13, C.branco).text(latin(l.valor), R - 4, y + 7.3, { align: "right" });
          y += 11;
        } else {
          fonte("normal", 9, C.cinza).text(latin(l.rotulo), x + 4, y + 4.8);
          fonte("normal", 9, C.texto).text(latin(l.valor), R - 4, y + 4.8, { align: "right" });
          pdf.setDrawColor(...C.linha).setLineWidth(0.2).line(x, y + 7, R, y + 7);
          y += 7;
        }
      }
      y += 6;
      return;
    }
    if (b.tipo === "assinatura") {
      garantir(26);
      y += 18;
      const w = (larguraUtil - (b.nomes.length - 1) * 12) / b.nomes.length;
      b.nomes.forEach((n, j) => {
        const x = L + j * (w + 12);
        pdf.setDrawColor(...C.cinza).setLineWidth(0.25).line(x, y, x + w, y);
        fonte("normal", 8.5, C.cinza).text(latin(n), x + w / 2, y + 4.8, { align: "center" });
      });
      y += 10;
      return;
    }
    // Tabela
    const comImagem = !!b.imagens?.some((s) => s && imagens.get(s));
    autoTable(pdf, {
      startY: y, margin: { left: L, right: W - R, top: TOPO + 15, bottom: H - BASE },
      head: [b.colunas.map((c) => latin(c.rotulo))],
      body: b.linhas.map((l) => l.map((c) => latin(typeof c === "string" ? c : [c.texto, c.sub].filter(Boolean).join("\n")))),
      foot: b.total ? [b.total.map(latin)] : undefined,
      showHead: "everyPage", showFoot: "lastPage", rowPageBreak: "avoid", theme: "plain",
      styles: { font: "helvetica", fontSize: b.compacta ? 7.5 : 8.5, cellPadding: { top: 2.6, bottom: 2.6, left: 2.5, right: 2.5 }, textColor: C.texto, lineColor: C.linha, overflow: "linebreak", valign: "middle" },
      headStyles: { fontSize: b.compacta ? 6.8 : 7.5, textColor: C.cinza, fontStyle: "normal", fillColor: C.suave, cellPadding: { top: 2.4, bottom: 2.4, left: 2.5, right: 2.5 } },
      bodyStyles: { lineWidth: { bottom: 0.2 } },
      footStyles: { textColor: C.verde, fontStyle: "bold", lineWidth: { top: 0.4 }, lineColor: C.verde },
      columnStyles: Object.fromEntries(b.colunas.map((c, i) => [i, { cellWidth: c.largura * larguraUtil, halign: c.direita ? "right" : "left", ...(i === 0 && comImagem ? { minCellHeight: 17 } : {}) }])),
      didParseCell: (d) => {
        if (d.section !== "body" && b.colunas[d.column.index]?.direita) d.cell.styles.halign = "right";
        if (comImagem && d.section === "body" && d.column.index === 0) d.cell.styles.cellPadding = { top: 2.5, bottom: 2.5, left: 19, right: 2.5 };
      },
      didDrawCell: (d) => {
        if (!comImagem || d.section !== "body" || d.column.index !== 0) return;
        const src = b.imagens?.[d.row.index];
        const png = src && imagens.get(src);
        if (png) pdf.addImage(png, "PNG", d.cell.x + 2, d.cell.y + 1.5, 14, 14);
      },
      willDrawPage: (d) => { if (d.pageNumber > 1) cabecalho(false); },
    });
    y = (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;
  };

  doc.blocos.forEach((b, i) => desenhar(b, doc.blocos[i + 1]));

  // Rodapé e numeração em todas as páginas, depois de saber o total.
  const total = pdf.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    pdf.setPage(p);
    pdf.setDrawColor(...C.linha).setLineWidth(0.2).line(L, BASE + 3, R, BASE + 3);
    fonte("bold", 7.5, C.texto).text(latin(doc.empresa.nome), L, BASE + 7.5);
    fonte("normal", 7, C.cinza);
    doc.empresa.linhas.forEach((l, i) => pdf.text(latin(l), L, BASE + 11 + i * 3.3));
    pdf.text(`${p} / ${total}`, R, BASE + 7.5, { align: "right" });
  }
  if (!imprimir) { pdf.save(`${doc.nomeArquivo}.pdf`); return; }
  pdf.autoPrint();
  const url = URL.createObjectURL(pdf.output("blob"));
  if (aba) aba.location.href = url; else window.open(url, "_blank");
}
