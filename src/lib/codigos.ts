// Códigos sequenciais (V-0001, P-0001…): nunca repetidos, mesmo com duas pessoas lançando ao mesmo tempo.

export function proximoCodigo(prefixo: string, existentes: { codigo: string }[]): string {
  const maior = existentes.reduce((m, e) => Math.max(m, Number(e.codigo.split("-")[1]) || 0), 0);
  return `${prefixo}-${String(maior + 1).padStart(4, "0")}`;
}

export type ErroBanco = { code?: string; message: string };

/** O banco recusou porque o código já existe (índices de supabase/codigos-unicos.sql). */
export const codigoRepetido = (e: ErroBanco | null) => e?.code === "23505" && e.message.includes("_codigo_unico");

/** Grava e, se o código já foi usado por outra pessoa, tenta o próximo livre. Devolve o registro com o código que valeu. */
export async function gravarComCodigo<T>(item: T, inserir: (item: T) => PromiseLike<{ error: ErroBanco | null }>, usados: () => PromiseLike<{ codigo: string }[]>): Promise<{ item: T; error: ErroBanco | null }> {
  let atual = item;
  let { error } = await inserir(atual);
  for (let i = 0; i < 8 && codigoRepetido(error); i++) {
    const codigo = (atual as { codigo: string }).codigo;
    // Inclui o código recusado: garante avanço mesmo que a lista do banco não o mostre.
    atual = { ...atual, codigo: proximoCodigo(codigo.split("-")[0], [...(await usados()), { codigo }]) };
    ({ error } = await inserir(atual));
  }
  return { item: atual, error };
}
