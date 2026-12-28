// Schemas Zod de todos os formulários: os mesmos servirão para validar no servidor.
import { z } from "zod";
import { documentoValido, lerPrazos } from "@/lib/format";

const obrigatorio = (rotulo: string) => z.string().trim().min(1, `Informe ${rotulo}.`);
const data = (rotulo: string) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, `Informe ${rotulo}.`);
const hora = z.string().regex(/^\d{2}:\d{2}$/, "Informe o horário.");
export const centavos = z.number({ error: "Informe um valor." }).int().min(0, "O valor não pode ser negativo.");
const emailOpcional = z.union([z.literal(""), z.email("E-mail inválido.")]).optional();

export const clienteSchema = z.object({
  pessoa: z.enum(["fisica", "juridica"]),
  nome: obrigatorio("o nome"),
  fantasia: z.string().optional(),
  documento: z.string().optional().refine((v) => !v || documentoValido(v), "CPF ou CNPJ inválido."),
  email: emailOpcional,
  telefone: z.string().optional(),
  whatsapp: z.string().optional(),
  cep: z.string().optional(),
  rua: z.string().optional(),
  numero: z.string().optional(),
  complemento: z.string().optional(),
  bairro: z.string().optional(),
  cidade: z.string().optional(),
  estado: z.string().optional(),
  referencia: z.string().optional(),
  origem: z.string().optional(),
  publicacaoId: z.string().optional(),
  tipo: z.string(),
  observacoes: z.string().optional(),
});

export const itemSchema = z.object({
  id: z.string(),
  categoria: obrigatorio("a categoria"),
  descricao: obrigatorio("o produto ou serviço"),
  detalhes: z.string().optional(),
  quantidade: z.number({ error: "Informe a quantidade." }).positive("A quantidade deve ser maior que zero."),
  unidade: z.string().min(1),
  valorUnitario: centavos,
  desconto: centavos,
  custoEstimado: centavos.optional(),
}).refine((i) => i.desconto <= Math.round(i.quantidade * i.valorUnitario), { message: "O desconto supera o valor do item.", path: ["desconto"] });

export const pagamentoSchema = z.object({
  forma: obrigatorio("a forma de pagamento"),
  valor: centavos.refine((v) => v > 0, "Informe um valor maior que zero."),
  vencimento: data("o vencimento"),
  juros: centavos.optional(),
  desconto: centavos.optional(),
  numeroNota: z.string().optional(),
  numeroBoleto: z.string().optional(),
  observacoes: z.string().optional(),
}).refine((p) => (p.desconto ?? 0) <= p.valor + (p.juros ?? 0), { message: "O desconto supera o valor da parcela.", path: ["desconto"] });

export const recebimentoSchema = z.object({
  valorRecebimento: centavos.refine((v) => v > 0, "Informe um valor maior que zero."),
  recebidoEm: data("a data do recebimento"),
  forma: obrigatorio("a forma de pagamento"),
  taxa: centavos.optional(),
  liquidacao: z.string().optional(),
  ajuste: z.boolean().optional(),
  observacoes: z.string().optional(),
}).refine((r) => (r.taxa ?? 0) <= r.valorRecebimento, { message: "A taxa não pode superar o valor recebido.", path: ["taxa"] })
  .refine((r) => !r.liquidacao || r.liquidacao >= r.recebidoEm, { message: "A liquidação não pode ser antes do recebimento.", path: ["liquidacao"] });

export const despesaSchema = z.object({
  descricao: obrigatorio("a descrição"),
  categoria: obrigatorio("a categoria"),
  empresa: z.string().optional(),
  fornecedor: z.string().optional(),
  valor: centavos.refine((v) => v > 0, "Informe um valor maior que zero."),
  competencia: data("a competência"),
  vencimento: data("o vencimento"),
  responsavel: obrigatorio("o responsável"),
  vendaId: z.string().optional(),
  empreitadaId: z.string().optional(),
  numeroNota: z.string().optional(),
  numeroBoleto: z.string().optional(),
  observacoes: z.string().optional(),
  parcelas: z.number().int("Use um número inteiro de parcelas.").min(1, "Mínimo 1 parcela.").max(120, "Máximo 120 parcelas.").optional(),
  prazos: z.string().optional().refine((v) => !v?.trim() || lerPrazos(v) !== null, "Escreva os dias em ordem crescente, ex.: 7-14-21 ou 30/60/90."),
  jaPaga: z.boolean().optional(),
  formaPaga: z.string().optional(),
});

export const pagamentoDespesaSchema = z.object({
  valorPagamento: centavos.refine((v) => v > 0, "Informe um valor maior que zero."),
  pagoEm: data("a data do pagamento"),
  forma: obrigatorio("a forma de pagamento"),
  ajuste: z.boolean().optional(),
});

/** Venda de balcão: um item, uma forma; o recebimento só entra com a marcação explícita. */
export const vendaRapidaSchema = z.object({
  tipo: z.string().optional(),
  clienteId: obrigatorio("o cliente"),
  descricao: obrigatorio("o produto ou serviço"),
  quantidade: z.number({ error: "Informe a quantidade." }).positive("A quantidade deve ser maior que zero."),
  valor: centavos.refine((v) => v > 0, "Informe um valor maior que zero."),
  forma: obrigatorio("a forma de pagamento"),
  recebidoAgora: z.boolean().optional(),
  taxa: centavos.optional(),
});

/** Rascunho aceita lacunas; confirmar exige cliente, data e ao menos um item válido. */
export const vendaConfirmacaoSchema = z.object({
  clienteId: obrigatorio("o cliente"),
  data: data("a data da venda"),
  itens: z.array(itemSchema).min(1, "Adicione ao menos um item."),
});

export const propostaSchema = z.object({
  clienteId: obrigatorio("o cliente"),
  data: data("a data"),
  validade: data("a validade"),
  tipo: z.string(),
  itens: z.array(itemSchema).min(1, "Adicione ao menos um item."),
}).refine((p) => p.validade >= p.data, { message: "A validade não pode ser anterior à data.", path: ["validade"] });

export const empreitadaSchema = z.object({
  titulo: obrigatorio("o título"),
  clienteId: obrigatorio("o cliente"),
  vendaId: z.string().optional(),
  categoria: obrigatorio("a categoria"),
  descricao: z.string().optional(),
  cep: z.string().optional(),
  endereco: z.string().optional(),
  cidade: z.string().optional(),
  estado: z.string().optional(),
  referencia: z.string().optional(),
  linkMapa: z.union([z.literal(""), z.url("Link inválido.")]).optional(),
  inicioPrevisto: z.string().optional(),
  fimPrevisto: z.string().optional(),
  horaInicio: z.string().optional(),
  horaFim: z.string().optional(),
  observacoesAgenda: z.string().optional(),
  inicioReal: z.string().optional(),
  fimReal: z.string().optional(),
  responsavel: obrigatorio("o responsável"),
  empreiteiro: z.string().optional(),
  equipe: z.string().optional(),
  valorContratado: centavos,
  prevMao: centavos, prevMat: centavos, prevDesl: centavos, prevOut: centavos,
  realMao: centavos, realMat: centavos, realDesl: centavos, realOut: centavos,
  status: z.string(),
  proximasAcoes: z.string().optional(),
}).refine((e) => !e.inicioPrevisto || !e.fimPrevisto || e.fimPrevisto >= e.inicioPrevisto, { message: "A conclusão não pode ser anterior ao início.", path: ["fimPrevisto"] });

/** Título e término podem ficar em branco: a Agenda completa com tipo · cliente e 1 hora. */
export const compromissoSchema = z.object({
  titulo: z.string().optional(),
  tipo: z.string(),
  clienteId: z.string().optional(),
  vendaId: z.string().optional(),
  empreitadaId: z.string().optional(),
  tarefaId: z.string().optional(),
  data: data("a data"),
  inicio: hora,
  fim: z.union([z.literal(""), hora]).optional(),
  local: z.string().optional(),
  endereco: z.string().optional(),
  responsavel: obrigatorio("o responsável"),
  descricao: z.string().optional(),
  observacoes: z.string().optional(),
  status: z.string(),
  resultado: z.string().optional(),
}).refine((c) => !c.fim || c.fim > c.inicio, { message: "O término deve ser depois do início.", path: ["fim"] })
  .refine((c) => c.status !== "concluido" || !!c.resultado?.trim(), { message: "Registre o resultado para concluir.", path: ["resultado"] });

const contagem = z.number().int().min(0, "Use um número positivo.").optional();

export const publicacaoSchema = z.object({
  titulo: obrigatorio("o título"),
  tema: z.string().optional(),
  objetivo: z.string().optional(),
  rede: z.string(),
  formato: z.string(),
  categoria: z.string(),
  data: data("a data"),
  hora,
  legenda: z.string().optional(),
  cta: z.string().optional(),
  hashtags: z.string().optional(),
  responsavel: obrigatorio("o responsável"),
  status: z.string(),
  observacoes: z.string().optional(),
  url: z.union([z.literal(""), z.url("Link inválido.")]).optional(),
  visualizacoes: contagem, alcance: contagem, curtidas: contagem, comentarios: contagem, compartilhamentos: contagem, salvamentos: contagem, visitasPerfil: contagem, seguidoresGanhos: contagem, cliquesLink: contagem, conversas: contagem, duracaoSegundos: contagem, tempoMedioSegundos: contagem,
  publicoLocal: z.string().optional(),
});

export const tarefaSchema = z.object({
  titulo: obrigatorio("o título"),
  descricao: z.string().optional(),
  area: z.string(),
  prioridade: z.string(),
  responsaveis: z.array(z.string()).min(1, "Escolha ao menos um responsável."),
  repeticao: z.string().optional(),
  diasSemana: z.array(z.string()).optional(),
  repetirAte: z.string().optional(),
  data: z.string().optional(),
  hora: z.string().optional(),
  status: z.string(),
  clienteId: z.string().optional(),
  vendaId: z.string().optional(),
  empreitadaId: z.string().optional(),
  publicacaoId: z.string().optional(),
});

export const demandaSchema = z.object({
  titulo: obrigatorio("o que precisa ser feito"),
  descricao: z.string().optional(),
  solicitante: obrigatorio("quem pediu"),
  recebidaEm: obrigatorio("a data do pedido"),
  area: z.string(),
  responsavel: obrigatorio("o responsável"),
  prioridade: z.string(),
  prazo: z.string().optional(),
  status: z.string(),
  retorno: z.string().optional(),
  retornoDado: z.boolean().optional(),
  vendaId: z.string().optional(),
  clienteId: z.string().optional(),
});

export const usuarioSchema = z.object({
  nome: obrigatorio("o nome"),
  email: z.email("E-mail inválido."),
  papel: z.string(),
  ativo: z.boolean().optional(),
});

export const produtoSchema = z.object({
  nome: obrigatorio("o nome"),
  codigo: z.string().optional(),
  descricao: z.string().optional(),
  categoria: obrigatorio("a categoria"),
  unidade: z.string().min(1),
  precoReferencia: centavos,
  custoReferencia: centavos.optional(),
  precoAprovado: z.boolean().optional(),
  opcoesTexto: z.string().optional(),
});

export const empresaSchema = z.object({
  empresaNome: obrigatorio("o nome"),
  empresaEndereco: z.string().optional(),
  empresaTelefone: z.string().optional(),
  empresaEmail: emailOpcional,
  empresaInfo: z.string().optional(),
  empresaCnpj: z.string().optional().refine((v) => !v || documentoValido(v), "CNPJ inválido."),
  empresaSite: z.string().optional(),
  empresaWhatsapp: z.string().optional(),
  condicoesPadrao: z.string().optional(),
  juros12xPct: z.number().min(0).max(100).optional(),
  metaMensal: centavos,
  metaPublicacoes: z.number().int().min(0),
  limiteAnexoMb: z.number().min(1, "Mínimo de 1 MB."),
});

/** Campos vazios de select e data viram undefined em vez de string vazia. */
export function limpar<T extends Record<string, unknown>>(v: T): T {
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === "" ? undefined : x])) as T;
}
