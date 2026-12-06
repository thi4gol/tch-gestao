// Modelo único de documento: os templates montam dados estruturados e dois renderizadores
// (HTML paginado para prévia/impressão e jsPDF para o arquivo) desenham o mesmo conteúdo.
// Nada aqui depende do tema da interface nem de capturas de tela.
import type { Config, TipoDocumento } from "@/types/domain";

export interface Coluna {
  rotulo: string;
  direita?: boolean;
  /** Fração da largura útil (as colunas somam 1). */
  largura: number;
}

export interface Celula {
  texto: string;
  /** Linha secundária menor (especificações, acabamento, código). */
  sub?: string;
}

export type Bloco =
  | { tipo: "titulo"; texto: string }
  | { tipo: "pares"; itens: [string, string][]; colunas?: 2 | 3 }
  | { tipo: "tabela"; colunas: Coluna[]; linhas: (string | Celula)[][]; imagens?: (string | undefined)[]; total?: string[]; compacta?: boolean }
  | { tipo: "resumo"; linhas: { rotulo: string; valor: string; destaque?: boolean }[] }
  | { tipo: "indicadores"; itens: { rotulo: string; valor: string }[] }
  | { tipo: "texto"; texto: string }
  | { tipo: "assinatura"; nomes: string[] };

export interface Empresa {
  nome: string;
  /** Só o que está cadastrado em Configurações: nada é inventado. */
  linhas: string[];
}

export interface Documento {
  tipo: TipoDocumento;
  titulo: string;
  numero?: string;
  /** Metadados no cabeçalho: emissão, validade, período… */
  meta: [string, string][];
  empresa: Empresa;
  blocos: Bloco[];
  nomeArquivo: string;
  /** Faixa de aviso (ex.: dados de demonstração). */
  aviso?: string;
  /** A4 deitado, para tabelas largas. */
  paisagem?: boolean;
}

export function empresaDe(c: Config): Empresa {
  const contato = [c.empresaTelefone && `Tel. ${c.empresaTelefone}`, c.empresaWhatsapp && `WhatsApp ${c.empresaWhatsapp}`, c.empresaEmail, c.empresaSite].filter(Boolean).join("  ·  ");
  return {
    nome: c.empresaNome || "TCH Experience",
    linhas: [c.empresaCnpj && `CNPJ ${c.empresaCnpj}`, c.empresaEndereco, contato].filter((x): x is string => !!x),
  };
}

export const textoCelula = (c: string | Celula) => (typeof c === "string" ? c : c.texto);

/** Cores fixas dos documentos: as mesmas da interface (tema claro), iguais na prévia, na impressão e no PDF. */
export const MARCA = {
  /** Verde da marca: destaques, total, títulos de seção. */
  floresta: "#18382D",
  /** Dourado discreto: só no nome da empresa no cabeçalho. */
  champagne: "#9C8358",
  /** Fundo suave de cabeçalho de tabela e cartões. */
  offwhite: "#F4F5F3",
  /** Texto principal. */
  preto: "#171918",
  /** Texto secundário. */
  grafite: "#6B706C",
  /** Linhas e bordas. */
  linha: "#E4E7E3",
  /** Alertas (atrasos, valores vencidos). */
  alerta: "#B42318",
} as const;

export const LOGO = "/tch-logo-claro.png";
/** Proporção do arquivo oficial (980,47 × 526,72). */
export const LOGO_PROPORCAO = 400 / 357;
