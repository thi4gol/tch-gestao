"use client";
// Formulário declarativo em painel lateral: os módulos descrevem campos e schema; validação,
// máscaras, campos condicionais e aviso de alterações não salvas ficam aqui.
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { Controller, useForm, type FieldValues } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { mascaraCep, mascaraDocumento, mascaraTelefone } from "@/lib/format";
import { useDados } from "@/services/repository";
import { ConfirmDialog, MoneyInput, classeCampo } from "./common";

export type Valores = FieldValues;

export interface Campo {
  nome?: string;
  rotulo: string;
  tipo?: "secao" | "texto" | "email" | "url" | "tel" | "cep" | "documento" | "dinheiro" | "numero" | "data" | "hora" | "select" | "area" | "check" | "cliente" | "venda" | "multi";
  opcoes?: readonly string[] | Record<string, string>;
  largura?: "meia" | "inteira";
  quando?: (v: Valores) => boolean;
  /** Campo raro: fica recolhido em "Mais detalhes" (abre sozinho se tiver erro). */
  mais?: boolean | ((v: Valores) => boolean);
  /** Lista de sugestões para campo de texto (o usuário ainda pode digitar outro valor). */
  sugestoes?: string[];
  /** Texto de apoio abaixo do campo; pode depender dos valores do formulário. */
  ajuda?: string | ((v: Valores) => string | null | undefined);
}

const MASCARAS: Record<string, (v: string) => string> = { tel: mascaraTelefone, cep: mascaraCep, documento: mascaraDocumento };

function normalizar(opcoes: Campo["opcoes"]): [string, string][] {
  if (!opcoes) return [];
  return Array.isArray(opcoes) ? opcoes.map((o) => [o, o]) : Object.entries(opcoes);
}

export function FormDrawer({ aberto, aoFechar, titulo, schema, campos, valores, salvar, rotuloSalvar = "Salvar", aviso, extra, preencher }: {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  schema: z.ZodType<Valores, Valores>;
  campos: Campo[];
  valores: Valores;
  salvar: (dados: Valores) => Promise<void> | void;
  rotuloSalvar?: string;
  aviso?: (v: Valores) => string | null;
  /** Conteúdo extra abaixo dos campos; como função, recebe os valores atuais e como alterar um campo. */
  extra?: React.ReactNode | ((v: Valores, definir: (campo: string, valor: unknown) => void) => React.ReactNode);
  /** Ao mudar um campo, devolve outros campos a completar (ex.: escolher a venda traz cliente e endereço). */
  preencher?: (campo: string, v: Valores) => Valores | null;
}) {
  const { clientes, vendas } = useDados();
  const form = useForm<Valores>({ resolver: zodResolver(schema), defaultValues: valores });
  const [confirmar, setConfirmar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const { register, handleSubmit, reset, watch, control, setValue, getValues, formState: { errors, isDirty } } = form;

  useEffect(() => {
    if (aberto) reset(valores);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao abrir, para não descartar o que está sendo digitado
  }, [aberto]);

  useEffect(() => {
    const existe = (n: string) => campos.some((c) => c.nome === n);
    const ceps = campos.filter((c) => c.tipo === "cep").map((c) => c.nome);
    const aplicar = (p: Valores, soVazios: boolean) => {
      for (const [k, x] of Object.entries(p)) if (x !== undefined && existe(k) && (!soVazios || !getValues(k))) setValue(k, x, { shouldDirty: true });
    };
    const sub = watch((v, { name }) => {
      if (!name) return;
      const p = preencher?.(name, v);
      if (p) aplicar(p, false);
      const cep = ceps.includes(name) ? String(v[name] ?? "").replace(/\D/g, "") : "";
      if (cep.length !== 8) return;
      // CEP completo: ViaCEP preenche só o que estiver vazio; sem rede, segue manual.
      fetch(`https://viacep.com.br/ws/${cep}/json/`).then((r) => r.json()).then((j) => {
        if (j.erro) return;
        aplicar(existe("rua")
          ? { rua: j.logradouro, bairro: j.bairro, cidade: j.localidade, estado: j.uf }
          : { endereco: [j.logradouro, j.bairro].filter(Boolean).join(", "), cidade: j.localidade, estado: j.uf }, true);
      }).catch(() => {});
    });
    return () => sub.unsubscribe();
  }, [watch, preencher, campos, getValues, setValue]);

  const atual = watch();
  const tentarFechar = () => (isDirty ? setConfirmar(true) : aoFechar());
  const textoAviso = aviso?.(atual);

  const enviar = handleSubmit(async (dados) => {
    if (enviando) return;
    setEnviando(true);
    try {
      await salvar(dados);
      toast.success("Salvo.");
      aoFechar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setEnviando(false);
    }
  });

  return (
    <>
      <Sheet open={aberto} onOpenChange={(o) => { if (!o && !confirmar) tentarFechar(); }}>
        <SheetContent className="w-full gap-0 overflow-y-auto p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
          <SheetTitle className="sticky top-0 z-10 border-b bg-popover px-6 py-4 text-base font-medium text-title">{titulo}</SheetTitle>
          <form onSubmit={enviar} noValidate className="flex flex-1 flex-col">
            <div className="grid grid-cols-1 gap-4 px-6 py-5 sm:grid-cols-2">
              {(() => {
              const ehMais = (c: Campo) => (typeof c.mais === "function" ? c.mais(atual) : !!c.mais);
              const visiveis = campos.map((c, i) => [c, i] as const).filter(([c]) => !c.quando || c.quando(atual));
              const recolhidos = visiveis.filter(([c]) => ehMais(c));
              const renderizar = ([c, i]: readonly [Campo, number]) => {
                if (c.tipo === "secao") return <div key={i} className="mt-2 border-t border-strong pt-3 text-sm font-medium text-title first:mt-0 sm:col-span-2">{c.rotulo}</div>;
                const nome = c.nome as string;
                const erro = errors[nome]?.message as string | undefined;
                const id = `campo-${nome}`;
                const meia = c.largura === "meia";
                const comum = { id, "aria-invalid": erro ? true : undefined, "aria-describedby": erro ? `${id}-erro` : undefined };
                let controle: React.ReactNode;
                switch (c.tipo) {
                  case "dinheiro":
                    controle = <Controller control={control} name={nome} render={({ field }) => <MoneyInput id={id} value={field.value} onChange={field.onChange} invalido={!!erro} />} />;
                    break;
                  case "select":
                    controle = (
                      <select {...comum} {...register(nome)} className={classeCampo}>
                        {normalizar(c.opcoes).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                    );
                    break;
                  case "cliente":
                  case "venda": {
                    const lista = c.tipo === "cliente"
                      ? clientes.filter((x) => !x.arquivado).map((x) => [x.id, x.nome])
                      : vendas.filter((x) => x.status !== "cancelada").map((x) => [x.id, x.codigo]);
                    controle = (
                      <select {...comum} {...register(nome)} className={classeCampo}>
                        <option value="">Nenhum</option>
                        {lista.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                    );
                    break;
                  }
                  case "multi":
                    // Várias escolhas (ex.: responsáveis, dias da semana): guarda uma lista.
                    controle = <Controller control={control} name={nome} render={({ field }) => {
                      const sel: string[] = field.value ?? [];
                      return (
                        <div id={id} role="group" aria-label={c.rotulo} className="flex flex-wrap gap-1.5">
                          {normalizar(c.opcoes).map(([v, l]) => {
                            const on = sel.includes(v);
                            return <button key={v} type="button" aria-pressed={on} onClick={() => field.onChange(on ? sel.filter((x) => x !== v) : [...sel, v])}
                              className={cn("min-h-8 rounded-full border px-3 text-[13px]", on ? "border-primary bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:text-foreground")}>{l}</button>;
                          })}
                        </div>
                      );
                    }} />;
                    break;
                  case "area":
                    controle = <textarea {...comum} {...register(nome)} rows={3} className={cn(classeCampo, "py-2")} />;
                    break;
                  case "check":
                    return (
                      <label key={i} className="flex min-h-10 items-center gap-2 text-sm sm:col-span-2">
                        <input type="checkbox" {...register(nome)} className="size-4" />{c.rotulo}
                      </label>
                    );
                  case "tel":
                  case "cep":
                  case "documento": {
                    const m = MASCARAS[c.tipo];
                    controle = <Controller control={control} name={nome} render={({ field }) => <input {...comum} name={field.name} inputMode="numeric" className={classeCampo} value={field.value ?? ""} onBlur={field.onBlur} onChange={(e) => field.onChange(m(e.target.value))} />} />;
                    break;
                  }
                  default: {
                    const tipos = { email: "email", url: "url", numero: "number", data: "date", hora: "time" } as const;
                    const tipo = tipos[c.tipo as keyof typeof tipos] ?? "text";
                    controle = <input {...comum} type={tipo} list={c.sugestoes ? `${id}-sugestoes` : undefined} step={tipo === "number" ? "any" : undefined} {...register(nome, tipo === "number" ? { setValueAs: (v) => (v === "" || v === undefined ? undefined : Number(v)) } : undefined)} className={classeCampo} />;
                  }
                }
                return (
                  <div key={i} className={cn("flex min-w-0 flex-col gap-1", !meia && "sm:col-span-2")}>
                    <label htmlFor={id} className="text-[13px] text-muted-foreground">{c.rotulo}</label>
                    {controle}
                    {c.sugestoes && <datalist id={`${id}-sugestoes`}>{c.sugestoes.map((x) => <option key={x} value={x} />)}</datalist>}
                    {(() => { const t = typeof c.ajuda === "function" ? c.ajuda(atual) : c.ajuda; return t ? <p className="text-xs text-muted-foreground">{t}</p> : null; })()}
                    {erro && <p id={`${id}-erro`} role="alert" className="text-xs text-destructive">{erro}</p>}
                  </div>
                );
              };
              return (
                <>
                  {visiveis.filter(([c]) => !ehMais(c)).map(renderizar)}
                  {recolhidos.some(([c]) => c.tipo !== "secao") && (
                    <details open={!!valores.id || recolhidos.some(([c]) => c.nome && errors[c.nome]) || undefined} className="group text-sm sm:col-span-2">
                      <summary className="flex min-h-9 cursor-pointer items-center text-[13px] font-medium text-muted-foreground hover:text-foreground">Mais detalhes</summary>
                      <div className="grid grid-cols-1 gap-4 pt-3 sm:grid-cols-2">{recolhidos.map(renderizar)}</div>
                    </details>
                  )}
                </>
              );
              })()}
              {textoAviso && <p role="status" className="border-t-2 border-destructive pt-2 text-sm sm:col-span-2"><strong className="font-medium text-destructive">Atenção: </strong>{textoAviso}</p>}
              {extra && <div className="sm:col-span-2">{typeof extra === "function" ? extra(atual, (campo, valor) => setValue(campo, valor, { shouldDirty: true, shouldValidate: true })) : extra}</div>}
            </div>
            <div className="sticky bottom-0 mt-auto flex justify-end gap-2 border-t bg-popover px-6 py-3">
              <Button type="button" variant="ghost" onClick={tentarFechar}>Cancelar</Button>
              <Button type="submit" disabled={enviando}>{rotuloSalvar}</Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>
      <ConfirmDialog
        aberto={confirmar} titulo="Descartar alterações?" descricao="O que você digitou neste formulário será perdido." confirmar="Descartar"
        aoCancelar={() => setConfirmar(false)} aoConfirmar={() => { setConfirmar(false); aoFechar(); }}
      />
    </>
  );
}
