"use client";
// Foto do item do catálogo: o arquivo é reduzido no navegador (máx. 800 px, JPEG) para caber
// nos dados sem pesar, e segue junto para vendas e propostas.
import { ImageIcon, Upload, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { classeCampo } from "@/components/common";

const LADO_MAX = 800;

export async function reduzirImagem(arquivo: File): Promise<string> {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const escala = Math.min(1, LADO_MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(img.naturalWidth * escala), height: Math.round(img.naturalHeight * escala) });
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff"; // PNG com transparência fica com fundo branco no JPEG
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function MiniaturaProduto({ src, nome }: { src?: string; nome: string }) {
  return (
    <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted">
      {/* eslint-disable-next-line @next/next/no-img-element -- foto local ou externa do cadastro */}
      {src ? <img src={src} alt={nome} className="size-full object-cover" /> : <ImageIcon className="size-5 text-muted-foreground" strokeWidth={1.5} />}
    </span>
  );
}

export function FotoProduto({ valor, aoMudar }: { valor?: string; aoMudar: (v: string | undefined) => void }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState(valor && !valor.startsWith("data:") ? valor : "");
  const escolher = async (f?: File) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) { toast.error("Escolha um arquivo de imagem."); return; }
    try { aoMudar(await reduzirImagem(f)); setLink(""); } catch { toast.error("Não foi possível ler esta imagem."); }
  };
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[13px] text-muted-foreground">Foto do produto</span>
      <div className="flex items-center gap-4">
        <div
          className="flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed bg-muted"
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void escolher(e.dataTransfer.files[0]); }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- prévia da foto escolhida */}
          {valor ? <img src={valor} alt="Foto do produto" className="size-full object-cover" /> : <ImageIcon className="size-7 text-muted-foreground" strokeWidth={1.25} />}
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => entrada.current?.click()}><Upload className="size-4" />{valor ? "Trocar foto" : "Enviar foto"}</Button>
            {valor && <Button type="button" variant="ghost" onClick={() => { aoMudar(undefined); setLink(""); }}><X className="size-4" />Remover</Button>}
          </div>
          <span className="text-xs text-muted-foreground">JPG ou PNG. Também dá para arrastar a imagem para o quadro.</span>
        </div>
        <input ref={entrada} type="file" accept="image/*" hidden onChange={(e) => { void escolher(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      <label className="flex flex-col gap-1 text-[13px] text-muted-foreground">Ou cole o endereço de uma imagem na internet
        <input type="url" className={classeCampo} placeholder="https://…" value={link} onChange={(e) => { setLink(e.target.value); aoMudar(e.target.value.trim() || undefined); }} />
      </label>
    </div>
  );
}
