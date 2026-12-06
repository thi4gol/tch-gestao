"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { FileUp, Info, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { formatarBytes, somarMeses, hoje, inicioDoMes, fimDoMes, somarDias, formatarData, centavosParaTexto, lerBRL, inicioDaSemana, inicioDoTrimestre } from "@/lib/format";
import type { Periodo } from "@/lib/calc";
import { modoNuvem, novoId, repos, useConfig, useDados } from "@/services/repository";
import { BUCKET_ANEXOS, supabase } from "@/services/supabase";
import type { Anexo, AnexoDe } from "@/types/domain";

export function PageHeader({ titulo, subtitulo, children }: { titulo: string; subtitulo?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {subtitulo && <div className="text-sm text-muted-foreground">{subtitulo}</div>}
        <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.02em] text-title sm:text-[28px]">{titulo}</h1>
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </section>
  );
}

export function LinkBotao({ href, variant = "default", className, children }: { href: string; variant?: "default" | "outline" | "ghost"; className?: string; children: React.ReactNode }) {
  return <Link href={href} className={cn(buttonVariants({ variant }), className)}>{children}</Link>;
}

/** Explicação de fórmula: ícone com texto no title e acessível por leitor de tela. */
export function Ajuda({ texto }: { texto: string }) {
  return (
    <span tabIndex={0} title={texto} aria-label={texto} className="inline-flex cursor-help align-middle text-muted-foreground hover:text-foreground focus-visible:text-foreground">
      <Info className="size-3.5" />
    </span>
  );
}

export const classeCard = "rounded-xl border bg-card p-5";

/** Indicadores em cards. `destaque`: números maiores, para poucos indicadores principais. */
export function MetricStrip({ itens, destaque }: { itens: { rotulo: string; valor: string; nota?: string; href?: string; ajuda?: string }[]; destaque?: boolean }) {
  return (
    // Uma faixa só, dividida por linhas finas: menos caixas na tela.
    <section aria-label="Indicadores" className={cn("grid gap-px overflow-hidden rounded-xl border bg-border grid-cols-[repeat(auto-fit,minmax(200px,1fr))]", destaque && "sm:grid-cols-3")}>
      {itens.map((i) => (
        <div key={i.rotulo} className={cn("flex min-w-0 flex-col gap-1.5 bg-card p-5", destaque && "gap-2 p-6")}>
          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">{i.rotulo}{i.ajuda && <Ajuda texto={i.ajuda} />}</div>
          <div className={cn("text-[22px] leading-tight font-semibold tracking-[-0.02em] whitespace-nowrap text-title tabular-nums", destaque && "text-[26px] lg:text-[30px]")}>{i.valor}</div>
          {i.nota && <div className="text-xs text-muted-foreground">{i.nota}</div>}
        </div>
      ))}
    </section>
  );
}

export function EmptyState({ titulo, descricao, children }: { titulo: string; descricao?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-input bg-muted/60 p-8">
      <div>
        <p className="font-medium text-title">{titulo}</p>
        {descricao && <p className="text-sm text-muted-foreground">{descricao}</p>}
      </div>
      {children}
    </div>
  );
}

export function LoadingState() {
  return (
    <div role="status" aria-label="Carregando" className="flex flex-col gap-3">
      <Skeleton className="h-10 w-1/3" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

const CORES_STATUS: Record<string, string> = {
  ok: "bg-ok-soft text-ok",
  alerta: "bg-danger-soft text-destructive",
  neutro: "bg-muted text-muted-foreground ring-1 ring-border ring-inset",
};

export function StatusBadge({ texto, tom = "neutro" }: { texto: string; tom?: "ok" | "alerta" | "neutro" }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", CORES_STATUS[tom])}>
      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />
      {texto}
    </span>
  );
}

export function ConfirmDialog({ aberto, titulo, descricao, confirmar = "Confirmar", aoConfirmar, aoCancelar }: { aberto: boolean; titulo: string; descricao?: string; confirmar?: string; aoConfirmar: () => void; aoCancelar: () => void }) {
  return (
    <AlertDialog open={aberto} onOpenChange={(o) => !o && aoCancelar()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{titulo}</AlertDialogTitle>
          {descricao && <AlertDialogDescription>{descricao}</AlertDialogDescription>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={aoCancelar}>Voltar</AlertDialogCancel>
          <AlertDialogAction onClick={aoConfirmar}>{confirmar}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export const classeCampo = "min-h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground disabled:opacity-60";

export function MoneyInput({ value, onChange, id, invalido, ...resto }: { value: number | undefined; onChange: (v: number) => void; id?: string; invalido?: boolean } & Omit<React.ComponentProps<"input">, "value" | "onChange">) {
  const [texto, setTexto] = useState<string | null>(null);
  return (
    <input
      {...resto} id={id} inputMode="decimal" aria-invalid={invalido || undefined} className={cn(classeCampo, "text-right")}
      value={texto ?? centavosParaTexto(value ?? 0)}
      onFocus={(e) => { setTexto(centavosParaTexto(value ?? 0)); e.target.select(); }}
      onChange={(e) => { setTexto(e.target.value); onChange(lerBRL(e.target.value) ?? 0); }}
      onBlur={() => setTexto(null)}
    />
  );
}

export type PresetPeriodo = "hoje" | "semana" | "7d" | "mes" | "anterior" | "trimestre" | "ano" | "custom";

export function periodoDoPreset(p: Exclude<PresetPeriodo, "custom">): Periodo {
  const d = hoje();
  if (p === "hoje") return { de: d, ate: d };
  if (p === "semana") { const ini = inicioDaSemana(d); return { de: ini, ate: somarDias(ini, 6) }; }
  if (p === "7d") return { de: somarDias(d, -6), ate: d };
  if (p === "trimestre") { const ini = inicioDoTrimestre(d); return { de: ini, ate: fimDoMes(somarMeses(ini, 2)) }; }
  if (p === "ano") return { de: `${d.slice(0, 4)}-01-01`, ate: `${d.slice(0, 4)}-12-31` };
  if (p === "anterior") {
    const a = somarMeses(d, -1);
    return { de: a, ate: fimDoMes(a) };
  }
  return { de: inicioDoMes(d), ate: fimDoMes(d) };
}

export function FiltroPeriodo({ periodo, aoMudar }: { periodo: Periodo; aoMudar: (p: Periodo) => void }) {
  const [preset, setPreset] = useState<PresetPeriodo>("mes");
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1 text-[13px] text-muted-foreground">Período
        <select className={classeCampo} value={preset} onChange={(e) => {
          const v = e.target.value as PresetPeriodo;
          setPreset(v);
          if (v !== "custom") aoMudar(periodoDoPreset(v));
        }}>
          <option value="hoje">Hoje</option>
          <option value="semana">Esta semana</option>
          <option value="7d">Últimos 7 dias</option>
          <option value="mes">Este mês</option>
          <option value="anterior">Mês anterior</option>
          <option value="trimestre">Este trimestre</option>
          <option value="ano">Este ano</option>
          <option value="custom">Personalizado</option>
        </select>
      </label>
      {preset === "custom" && (
        <>
          <label className="flex flex-col gap-1 text-[13px] text-muted-foreground">De
            <input type="date" className={classeCampo} value={periodo.de} onChange={(e) => e.target.value && aoMudar({ ...periodo, de: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1 text-[13px] text-muted-foreground">Até
            <input type="date" className={classeCampo} value={periodo.ate} onChange={(e) => e.target.value && aoMudar({ ...periodo, ate: e.target.value })} />
          </label>
        </>
      )}
    </div>
  );
}

export const textoPeriodo = (p: Periodo) => `${formatarData(p.de)} a ${formatarData(p.ate)}`;

const TIPOS_ACEITOS = ["application/pdf", "image/png", "image/jpeg"];

/** Anexos ficam só em memória: somem ao recarregar, e a interface diz isso. */
/** Endereço para abrir o anexo: local na demonstração; link assinado de 1 hora na nuvem. */
export function useUrlAnexo(a?: Anexo): string | undefined {
  const [assinada, setAssinada] = useState<string>();
  const caminho = a?.caminho;
  useEffect(() => {
    if (!caminho || !supabase) return;
    let vivo = true;
    void supabase.storage.from(BUCKET_ANEXOS).createSignedUrl(caminho, 3600).then(({ data }) => { if (vivo) setAssinada(data?.signedUrl); });
    return () => { vivo = false; };
  }, [caminho]);
  return caminho ? assinada : a?.url;
}

function ItemAnexo({ a }: { a: Anexo }) {
  const url = useUrlAnexo(a);
  const remover = async () => {
    if (a.caminho && supabase) {
      const { error } = await supabase.storage.from(BUCKET_ANEXOS).remove([a.caminho]);
      if (error) { toast.error("Seu perfil não pode remover este arquivo."); return; }
    } else URL.revokeObjectURL(a.url);
    void repos.anexos.remove(a.id);
  };
  return (
    <div className="flex items-center gap-3 border-t py-2 text-sm">
      {url && a.mime.startsWith("image/") ? (
        // eslint-disable-next-line @next/next/no-img-element -- pré-visualização de arquivo enviado
        <img src={url} alt="" className="size-10 rounded-lg object-cover" />
      ) : url && a.mime.startsWith("video/") ? (
        <video src={url} className="size-10 rounded-lg object-cover" muted />
      ) : <span className="flex size-10 items-center justify-center rounded-lg bg-muted text-xs">{a.mime.includes("pdf") ? "PDF" : "Arq."}</span>}
      <a href={url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-medium underline-offset-2 hover:underline">{a.nome}</a>
      <span className="hidden text-muted-foreground sm:inline">{a.categoria}</span>
      <span className="text-muted-foreground">{formatarBytes(a.tamanho)}</span>
      <button type="button" aria-label={`Remover ${a.nome}`} className="flex size-10 items-center justify-center text-muted-foreground hover:text-destructive" onClick={() => void remover()}>
        <Trash2 className="size-4" />
      </button>
    </div>
  );
}

export function FileUploader({ de, deId, categorias = ["Comprovante Pix", "Comprovante de transferência", "Documento", "Contrato", "Pedido", "Outro"], aceitar = TIPOS_ACEITOS }: { de: AnexoDe; deId: string; categorias?: string[]; aceitar?: string[] }) {
  const { anexos } = useDados();
  const { limiteAnexoMb } = useConfig();
  const ref = useRef<HTMLInputElement>(null);
  const [categoria, setCategoria] = useState(categorias[0]);
  const [sobre, setSobre] = useState(false);
  const meus = anexos.filter((a) => a.de === de && a.deId === deId);

  const adicionar = (arquivos: FileList | null) => {
    for (const f of Array.from(arquivos ?? [])) {
      const aceito = aceitar.some((t) => (t.endsWith("/*") ? f.type.startsWith(t.slice(0, -1)) : f.type === t));
      if (!aceito) { toast.error(`${f.name}: formato não aceito.`); continue; }
      if (f.size > limiteAnexoMb * 1024 * 1024) { toast.error(`${f.name}: acima do limite de ${limiteAnexoMb} MB.`); continue; }
      if (supabase) void enviarNuvem(f);
      else void repos.anexos.create({ de, deId, categoria, nome: f.name, tamanho: f.size, mime: f.type, url: URL.createObjectURL(f) });
    }
  };
  const enviarNuvem = async (f: File) => {
    const caminho = `${de}/${deId}/${novoId()}-${f.name.replace(/[^\w.-]+/g, "_")}`;
    const { error } = await supabase!.storage.from(BUCKET_ANEXOS).upload(caminho, f, { contentType: f.type });
    if (error) { toast.error(`${f.name}: não foi possível enviar (${error.message}).`); return; }
    await repos.anexos.create({ de, deId, categoria, nome: f.name, tamanho: f.size, mime: f.type, url: "", caminho });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-[13px] text-muted-foreground">Categoria
          <select className={classeCampo} value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            {categorias.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <button
          type="button" onClick={() => ref.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setSobre(true); }} onDragLeave={() => setSobre(false)}
          onDrop={(e) => { e.preventDefault(); setSobre(false); adicionar(e.dataTransfer.files); }}
          className={cn("flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-dashed border-input px-4 py-3 text-sm text-muted-foreground hover:bg-muted", sobre && "bg-muted")}
        >
          <FileUp className="size-4" />Selecionar ou arrastar arquivos (até {limiteAnexoMb} MB)
        </button>
        <input ref={ref} type="file" multiple hidden accept={aceitar.join(",")} onChange={(e) => { adicionar(e.target.files); e.target.value = ""; }} />
      </div>
      {!modoNuvem && <p className="text-[13px] text-muted-foreground">Modo demonstração: o arquivo fica só nesta sessão do navegador e some ao recarregar. Não use para documentos reais.</p>}
      {meus.map((a) => <ItemAnexo key={a.id} a={a} />)}
    </div>
  );
}

export function Secao({ titulo, acao, children, className }: { titulo: string; acao?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn(classeCard, "flex min-w-0 flex-col gap-3", className)}>
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-medium text-title">{titulo}</h2>
        {acao}
      </div>
      {children}
    </section>
  );
}

export function Campos({ linhas }: { linhas: [string, React.ReactNode][] }) {
  return (
    <dl className="flex flex-col">
      {linhas.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 border-t py-2.5 text-sm first:border-t-0">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="text-right font-medium">{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Abas<T extends string>({ abas, ativa, aoMudar }: { abas: { id: T; label: string; n?: number }[]; ativa: T; aoMudar: (id: T) => void }) {
  return (
    <div role="tablist" className="flex w-fit max-w-full flex-wrap gap-0.5 rounded-lg border bg-muted p-0.5">
      {abas.map((a) => (
        <button
          key={a.id} type="button" role="tab" aria-selected={a.id === ativa} onClick={() => aoMudar(a.id)}
          className={cn("min-h-8 rounded-md px-3 text-sm", a.id === ativa ? "bg-primary font-medium text-primary-foreground" : "text-muted-foreground hover:bg-card hover:text-foreground")}
        >
          {a.label}{a.n !== undefined && ` (${a.n})`}
        </button>
      ))}
    </div>
  );
}

export function Vinculo({ href, children }: { href?: string; children: React.ReactNode }) {
  return href ? <Link href={href} className="font-medium text-link underline-offset-2 hover:underline">{children}</Link> : <>{children}</>;
}

export { novoId };
