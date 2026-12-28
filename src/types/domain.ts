// Contratos das entidades. Datas são strings no fuso America/Sao_Paulo; valores são centavos inteiros.
export type ID = string;
export type Centavos = number;
/** YYYY-MM-DD */
export type Data = string;
/** YYYY-MM-DDTHH:mm */
export type DataHora = string;

export interface Entidade {
  id: ID;
  criadoEm: DataHora;
  atualizadoEm: DataHora;
}

export const TIPOS_CLIENTE = ["Consumidor", "Arquiteto", "Construtora", "Hotel", "Pousada", "Outro"] as const;

export interface Cliente extends Entidade {
  pessoa: "fisica" | "juridica";
  nome: string;
  fantasia?: string;
  /** CPF/CNPJ: nunca é persistido no navegador. */
  documento?: string;
  email?: string;
  telefone?: string;
  whatsapp?: string;
  cep?: string;
  rua?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidade?: string;
  estado?: string;
  referencia?: string;
  origem?: string;
  /** Publicação que trouxe o cliente (marketing → vendas). */
  publicacaoId?: ID;
  tipo: (typeof TIPOS_CLIENTE)[number];
  observacoes?: string;
  arquivado?: boolean;
}

export const TIPOS_VENDA = { produto: "Produto", servico: "Serviço", empreitada: "Empreitada", produto_servico: "Produto + serviço" } as const;
export type TipoVenda = keyof typeof TIPOS_VENDA;

export const STATUS_VENDA = {
  rascunho: "Rascunho",
  negociacao: "Em negociação",
  confirmada: "Confirmada",
  producao: "Em preparação/produção",
  pronta: "Pronta para entrega",
  entregue: "Entregue",
  cancelada: "Cancelada",
} as const;
export type StatusVenda = keyof typeof STATUS_VENDA;

export const STATUS_FINANCEIRO = {
  nao_pago: "Não pago",
  parcial: "Parcialmente pago",
  pago: "Pago",
  vencido: "Vencido",
  reembolsado: "Reembolsado",
} as const;
export type StatusFinanceiro = keyof typeof STATUS_FINANCEIRO;

export interface ItemValor {
  id: ID;
  categoria: string;
  descricao: string;
  detalhes?: string;
  quantidade: number;
  unidade: string;
  valorUnitario: Centavos;
  desconto: Centavos;
  custoEstimado?: Centavos;
  /** Referência comercial do produto. */
  codigo?: string;
  /** Produto do catálogo de onde o item veio: usado para dar baixa no estoque. */
  produtoId?: ID;
  especificacoes?: string;
  acabamento?: string;
  /** URL pública da imagem do produto, quando houver. */
  imagem?: string;
}

export interface Valores {
  itens: ItemValor[];
  acrescimos: Centavos;
  frete: Centavos;
  instalacao: Centavos;
}

export interface ExecucaoVenda {
  tipoServico?: string;
  endereco?: string;
  data?: Data;
  horario?: string;
  prazo?: string;
  responsavel?: string;
  equipe?: string;
  descricao?: string;
  materiais?: string;
  observacoes?: string;
}

export const EMPRESAS = ["TCH Experiência", "Cabana TCH"] as const;

/** Vendedor (interno ou parceiro) e a empresa por onde vende. */
export const CATEGORIAS_FORNECEDOR = ["Madeiras", "Banheiras e spas", "Saunas", "Móveis", "Materiais de construção", "Metais e estruturas", "Vidros", "Elétrica e iluminação", "Transporte e frete", "Serviços e mão de obra", "Marketing", "Outros"] as const;

export interface Fornecedor extends Entidade {
  nome: string;
  /** CPF ou CNPJ. */
  documento?: string;
  categoria: string;
  contato?: string;
  telefone?: string;
  email?: string;
  site?: string;
  cidade?: string;
  estado?: string;
  endereco?: string;
  pix?: string;
  dadosBancarios?: string;
  prazoEntrega?: string;
  condicoes?: string;
  ativo: boolean;
  observacoes?: string;
}

export interface Vendedor extends Entidade {
  nome: string;
  empresa: string;
  /** Comissão padrão em pontos-base (5% = 500). */
  comissaoBps: number;
  telefone?: string;
  ativo: boolean;
  observacoes?: string;
}

/** Comissão de uma venda: valor combinado e se já foi paga ao vendedor. */
export interface ComissaoVenda {
  valor: Centavos;
  paga: boolean;
  pagaEm?: Data;
  observacoes?: string;
}

export interface Venda extends Entidade, Valores {
  codigo: string;
  /** Empresa que fez a venda (TCH Experiência ou Cabana TCH). */
  empresa?: string;
  vendedorId?: ID;
  comissao?: ComissaoVenda;
  clienteId: ID;
  tipo: TipoVenda;
  data: Data;
  status: StatusVenda;
  responsavel: string;
  observacoes?: string;
  execucao?: ExecucaoVenda;
  propostaId?: ID;
}

export const FORMAS_PAGAMENTO = [
  "Pix", "Cartão de crédito", "Cartão de débito", "Crediário", "Boleto", "Dinheiro", "Transferência", "TED/DOC", "Depósito bancário",
  "Cheque", "Cheque pré-datado", "Carnê", "Link de pagamento", "Pix parcelado", "Financiamento", "Cartão de crédito (link)", "Vale-crédito da loja", "Permuta", "Condição especial (50% + 50%)", "Outros",
] as const;
/** As formas fixas mais as cadastradas em Configurações. */
export type FormaPagamento = string;

/** Cada entrada de dinheiro de uma parcela, com a própria data: é o que alimenta o caixa. */
export interface Recebimento {
  id: ID;
  /** Valor bruto recebido. */
  valor: Centavos;
  em: Data;
  /** Taxa da operadora ou banco, descontada do bruto. */
  taxa: Centavos;
  /** Data em que o líquido cai na conta, quando difere do recebimento (cartão). */
  liquidacao?: Data;
  forma?: FormaPagamento;
  conciliado?: boolean;
}

export interface Pagamento extends Entidade {
  vendaId: ID;
  forma: FormaPagamento;
  /** Valor previsto desta parcela. */
  valor: Centavos;
  vencimento: Data;
  /** Soma bruta recebida, sempre igual à soma de `recebimentos`. Só muda por ação explícita. */
  valorRecebido: Centavos;
  /** Data do último recebimento. */
  recebidoEm?: Data;
  recebimentos: Recebimento[];
  /** Multa e juros cobrados nesta parcela. */
  juros?: Centavos;
  /** Desconto concedido nesta parcela (ex.: pagamento antecipado). */
  desconto?: Centavos;
  estornado?: boolean;
  estornadoEm?: Data;
  /** Autoriza conscientemente receber acima do saldo, gerando crédito. */
  ajuste?: boolean;
  /** Número da nota fiscal desta parcela/venda. */
  numeroNota?: string;
  /** Número ou linha digitável do boleto. */
  numeroBoleto?: string;
  observacoes?: string;
  historico: { em: DataHora; texto: string }[];
}

export type AnexoDe = "venda" | "pagamento" | "empreitada" | "publicacao" | "cliente" | "despesa";

export const CATEGORIAS_DESPESA = [
  "Fornecedores", "Compras de produtos", "Fretes", "Instalações", "Comissões", "Marketing", "Aluguel", "Equipe", "Impostos", "Despesas administrativas", "Outras",
] as const;

/** Conta a pagar. Prevista até ter pagamento registrado; cancelada sai de todos os totais. */
export interface Despesa extends Entidade {
  codigo: string;
  descricao: string;
  categoria: string;
  /** Empresa que paga a conta (sem valor = TCH Experiência). */
  empresa?: string;
  fornecedor?: string;
  /** Número da nota fiscal (e série, se houver). */
  numeroNota?: string;
  /** Número ou linha digitável do boleto. */
  numeroBoleto?: string;
  /** Chave de acesso da NF-e importada (44 dígitos), para não importar duas vezes. */
  chaveNfe?: string;
  valor: Centavos;
  /** Mês/dia a que a despesa pertence (regime de competência). */
  competencia: Data;
  vencimento: Data;
  valorPago: Centavos;
  pagoEm?: Data;
  forma?: FormaPagamento;
  responsavel: string;
  vendaId?: ID;
  empreitadaId?: ID;
  cancelada?: boolean;
  conciliado?: boolean;
  observacoes?: string;
  /** Itens da nota: produtos com estoque controlado entram no estoque enquanto a conta não for cancelada/excluída. */
  itens?: ItemNota[];
  historico: { em: DataHora; texto: string }[];
}

export interface ItemNota {
  produtoId: ID;
  quantidade: number;
  valorUnitario: Centavos;
}

export const TIPOS_DOCUMENTO = {
  proposta: "Proposta comercial",
  recibo: "Recibo",
  resumo_venda: "Resumo de venda",
  entrega: "Ordem de entrega",
  relatorio: "Relatório",
} as const;
export type TipoDocumento = keyof typeof TIPOS_DOCUMENTO;

/** Registro de cada documento impresso ou exportado. */
export interface DocumentoGerado extends Entidade {
  tipo: TipoDocumento;
  titulo: string;
  refId?: ID;
  acao: "impressão" | "PDF";
  por: string;
  href: string;
}

/** Mantido apenas em memória até haver armazenamento privado. */
export interface Anexo extends Entidade {
  de: AnexoDe;
  deId: ID;
  categoria: string;
  nome: string;
  tamanho: number;
  mime: string;
  /** Endereço local (demonstração). Na nuvem fica vazio e o arquivo é lido por `caminho`. */
  url: string;
  /** Caminho do arquivo no bucket privado `anexos` (modo nuvem). */
  caminho?: string;
}

export const STATUS_EMPREITADA = {
  planejada: "Planejada",
  agendada: "Agendada",
  andamento: "Em andamento",
  pausada: "Pausada",
  material: "Aguardando material",
  concluida: "Concluída",
  cancelada: "Cancelada",
} as const;
export type StatusEmpreitada = keyof typeof STATUS_EMPREITADA;

export const CHECKLIST_EMPREITADA = {
  finalizado: "Serviço finalizado",
  materiais: "Materiais conferidos",
  pendencias: "Pendências verificadas",
  fotos: "Fotos anexadas",
  entrega: "Confirmação de entrega registrada",
} as const;

export interface CustosEmpreitada {
  maoDeObra: Centavos;
  materiais: Centavos;
  deslocamento: Centavos;
  outras: Centavos;
}

export interface Empreitada extends Entidade {
  codigo: string;
  titulo: string;
  clienteId: ID;
  vendaId?: ID;
  categoria: string;
  descricao?: string;
  cep?: string;
  endereco?: string;
  cidade?: string;
  estado?: string;
  referencia?: string;
  linkMapa?: string;
  inicioPrevisto?: Data;
  fimPrevisto?: Data;
  horaInicio?: string;
  horaFim?: string;
  observacoesAgenda?: string;
  inicioReal?: Data;
  fimReal?: Data;
  dias: { id: ID; data: Data; horas?: number; nota?: string }[];
  responsavel: string;
  empreiteiro?: string;
  equipe?: string;
  valorContratado: Centavos;
  previsto: CustosEmpreitada;
  realizado: CustosEmpreitada;
  status: StatusEmpreitada;
  checklist: Partial<Record<keyof typeof CHECKLIST_EMPREITADA, boolean>>;
  pendencias: { id: ID; texto: string; resolvida: boolean }[];
  proximasAcoes?: string;
}

export const TIPOS_COMPROMISSO = {
  visita_comercial: "Visita comercial",
  visita_tecnica: "Visita técnica",
  showroom: "Visita ao showroom",
  reuniao: "Reunião",
  interno: "Compromisso interno",
} as const;
export type TipoCompromisso = keyof typeof TIPOS_COMPROMISSO;

export const STATUS_COMPROMISSO = { agendado: "Agendado", concluido: "Concluído", cancelado: "Cancelado" } as const;
export type StatusCompromisso = keyof typeof STATUS_COMPROMISSO;

export interface Compromisso extends Entidade {
  titulo: string;
  tipo: TipoCompromisso;
  clienteId?: ID;
  vendaId?: ID;
  empreitadaId?: ID;
  tarefaId?: ID;
  data: Data;
  inicio: string;
  fim: string;
  local?: string;
  endereco?: string;
  responsavel: string;
  descricao?: string;
  observacoes?: string;
  status: StatusCompromisso;
  resultado?: string;
}

export const REDES = ["Instagram", "Facebook", "TikTok", "Outras"] as const;
export const FORMATOS = ["Reels", "Carrossel", "Imagem", "Stories", "Vídeo"] as const;
export const CATEGORIAS_EDITORIAIS = ["Institucional", "Produtos", "Bastidores", "Educativo", "Comercial", "Prova social"] as const;
export const STATUS_PUBLICACAO = {
  ideia: "Ideia",
  planejado: "Planejado",
  producao: "Em produção",
  revisao: "Em revisão",
  aprovado: "Aprovado",
  agendado: "Agendado",
  publicado: "Publicado",
  cancelado: "Cancelado",
} as const;
export type StatusPublicacao = keyof typeof STATUS_PUBLICACAO;

export interface Publicacao extends Entidade {
  titulo: string;
  tema?: string;
  objetivo?: string;
  rede: (typeof REDES)[number];
  formato: (typeof FORMATOS)[number];
  categoria: (typeof CATEGORIAS_EDITORIAIS)[number];
  data: Data;
  hora: string;
  legenda?: string;
  cta?: string;
  hashtags?: string;
  responsavel: string;
  status: StatusPublicacao;
  observacoes?: string;
  url?: string;
  visualizacoes?: number;
  alcance?: number;
  curtidas?: number;
  comentarios?: number;
  compartilhamentos?: number;
  salvamentos?: number;
  /** Visitas ao perfil vindas da publicação (Insights). */
  visitasPerfil?: number;
  /** Seguidores ganhos com a publicação (Insights). */
  seguidoresGanhos?: number;
  /** Toques em links externos (Insights). */
  cliquesLink?: number;
  /** Conversas no WhatsApp ou Direct atribuídas à publicação (contagem manual). */
  conversas?: number;
  /** Vídeo: duração e tempo médio assistido, em segundos (Insights). */
  duracaoSegundos?: number;
  tempoMedioSegundos?: number;
  /** Público por localização, como aparece nos Insights (ex.: "Teresópolis 18%, Rio de Janeiro 32%"). */
  publicoLocal?: string;
}

export const AREAS_TAREFA = ["Comercial", "Marketing", "Operações", "Administrativo"] as const;
export const PRIORIDADES = { baixa: "Baixa", media: "Média", alta: "Alta", urgente: "Urgente" } as const;
export const STATUS_TAREFA = { pendente: "Pendente", andamento: "Em andamento", concluida: "Concluída", cancelada: "Cancelada" } as const;

export interface Tarefa extends Entidade {
  titulo: string;
  descricao?: string;
  area: (typeof AREAS_TAREFA)[number];
  prioridade: keyof typeof PRIORIDADES;
  responsavel: string;
  data?: Data;
  hora?: string;
  status: keyof typeof STATUS_TAREFA;
  /** Todos os responsáveis; `responsavel` guarda os mesmos nomes separados por vírgula. */
  responsaveis?: string[];
  repeticao?: "unica" | "diaria" | "alternada" | "semanal";
  /** Dias da semana ("0" = domingo … "6" = sábado), quando repeticao = "semanal". */
  diasSemana?: string[];
  repetirAte?: Data;
  clienteId?: ID;
  vendaId?: ID;
  empreitadaId?: ID;
  publicacaoId?: ID;
}

export const STATUS_PROPOSTA = {
  rascunho: "Rascunho",
  aguardando: "Aguardando aprovação de preço",
  aprovada: "Aprovada internamente",
  enviada: "Enviada",
  aceita: "Aceita",
  recusada: "Recusada",
  vencida: "Vencida",
} as const;
export type StatusProposta = keyof typeof STATUS_PROPOSTA;

export interface Proposta extends Entidade, Valores {
  codigo: string;
  clienteId: ID;
  data: Data;
  validade: Data;
  tipo: TipoVenda;
  condicoes?: string;
  prazos?: string;
  observacoes?: string;
  responsavel: string;
  status: StatusProposta;
  vendaId?: ID;
  formaPagamento?: string;
  entrada?: Centavos;
  parcelas?: number;
  prazoEntrega?: string;
  localEntrega?: string;
  garantia?: string;
  /** Texto da capa do modelo de proposta. Vazio = gerado pelos itens. */
  apresentacao?: string;
  /** Ficha técnica da página do projeto: uma linha "Rótulo: valor" por item. */
  ficha?: string;
  /** Foto da página do projeto (URL). Vazio = foto do produto ou do catálogo. */
  foto?: string;
  /** Fotos extras da página "Fotos dos produtos" (além das fotos dos itens). */
  fotos?: string[];
  /** Não mostrar a página de fotos dos produtos. */
  semGaleria?: boolean;
}

export interface Atividade extends Entidade {
  texto: string;
  href?: string;
}

export const PAPEIS = { admin: "Administrador", gestor: "Gestor", operacional: "Operacional", leitura: "Somente leitura" } as const;

export interface Usuario extends Entidade {
  nome: string;
  email: string;
  papel: keyof typeof PAPEIS;
  ativo: boolean;
  /** Telas e ações liberadas só para esta pessoa. Sem isto, vale o padrão do papel. */
  permissoes?: { telas: string[]; acoes: import("@/lib/permissoes").Acao[] };
}

export interface ProdutoServico extends Entidade {
  nome: string;
  /** Código interno / SKU (ex.: TCH-SPA-RAV-DEAC). */
  codigo?: string;
  /** Especificações que vão para a venda/proposta: medidas, capacidade, itens inclusos. */
  descricao?: string;
  /** Foto do produto: imagem reduzida (data URL) ou endereço público. Vai para a proposta. */
  imagem?: string;
  categoria: string;
  unidade: string;
  precoReferencia: Centavos;
  /** Custo unitário de referência: preenche o custo estimado do item, para a rentabilidade. */
  custoReferencia?: Centavos;
  precoAprovado: boolean;
  /** Variações com preço próprio (ex.: madeira do deck). A escolhida vai para o "acabamento" do item. */
  opcoes?: { nome: string; preco: Centavos }[];
  /** Produto com estoque controlado: aparece na aba Estoque e sofre baixa nas vendas. */
  controlaEstoque?: boolean;
  /** Abaixo desta quantidade o sistema avisa para repor. */
  estoqueMinimo?: number;
}

/** Entrada, saída manual ou ajuste de inventário. As vendas dão baixa sozinhas (não geram movimento). */
export interface MovimentoEstoque extends Entidade {
  produtoId: ID;
  tipo: "entrada" | "saida" | "ajuste";
  /** Entrada/saída: quantidade positiva. Ajuste: diferença aplicada (pode ser negativa). */
  quantidade: number;
  data: Data;
  motivo?: string;
  responsavel: string;
}

export interface Config extends Entidade {
  empresaNome: string;
  empresaEndereco?: string;
  empresaTelefone?: string;
  empresaEmail?: string;
  empresaInfo?: string;
  empresaCnpj?: string;
  empresaSite?: string;
  empresaWhatsapp?: string;
  /** Texto padrão de condições comerciais impresso nas propostas. */
  condicoesPadrao?: string;
  /** Acréscimo total do parcelamento em 12x no cartão, em % (ex.: 15 = R$ 1.000 vira R$ 1.150). Vazio = proposta sem valor de parcela. */
  juros12xPct?: number;
  /** Mensagens de cobrança (WhatsApp). Vazias = textos padrão do sistema. */
  mensagemLembrete?: string;
  mensagemHoje?: string;
  mensagemAtraso?: string;
  /** Quantos dias antes do vencimento o pagamento entra em "vence em breve". */
  diasLembrete?: number;
  /** Saldo do caixa na data `saldoInicialEm`; o fluxo parte dele. */
  saldoInicial: Centavos;
  saldoInicialEm?: Data;
  /** Taxa da operadora por forma de pagamento, em pontos-base (2,99% = 299). */
  taxasForma?: Record<string, number>;
  categoriasDespesa: string[];
  formasExtras: string[];
  /** Comissão de vendedores em centésimos de ponto percentual (500 = 5%). 0 = não configurada. */
  comissaoBps: number;
  metaMensal: Centavos;
  metasPorCategoria: Record<string, Centavos>;
  metaPublicacoes: number;
  categorias: string[];
  unidades: string[];
  limiteAnexoMb: number;
  usuarioAtualId?: ID;
}

// ---------- Gestão: demandas da direção e delegação da equipe ----------

/** Pessoas que recebem demandas. Quem não está aqui ainda pode ser digitado no formulário. */
export const EQUIPE = ["Brayan", "Thiago", "Marcelo", "João"] as const;
export const AREAS_DEMANDA = ["Comercial", "Marketing", "Fabricação", "Montagem e instalação", "Compras", "Financeiro", "Administrativo", "Outros"] as const;
export const STATUS_DEMANDA = {
  nova: "A fazer",
  andamento: "Em andamento",
  aguardando: "Aguardando terceiros",
  concluida: "Concluída",
  cancelada: "Cancelada",
} as const;
export type StatusDemanda = keyof typeof STATUS_DEMANDA;

/** Pedido recebido (normalmente do Jair) que precisa de dono, prazo e retorno. */
export interface Demanda extends Entidade {
  titulo: string;
  descricao?: string;
  /** Quem pediu. Padrão: Jair. */
  solicitante: string;
  recebidaEm: Data;
  area: (typeof AREAS_DEMANDA)[number];
  responsavel: string;
  prioridade: keyof typeof PRIORIDADES;
  prazo?: Data;
  status: StatusDemanda;
  concluidaEm?: Data;
  /** O que foi feito / resposta para quem pediu. */
  retorno?: string;
  /** Quem pediu já foi avisado do resultado. */
  retornoDado?: boolean;
  vendaId?: ID;
  clienteId?: ID;
}
