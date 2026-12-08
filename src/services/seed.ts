// Dados de demonstração: nomes e valores fictícios, identificados como tal na interface.
import { agora, hoje, inicioDoMes, somarDias, somarMeses } from "@/lib/format";
import type {
  Cliente, Compromisso, Config, Demanda, Despesa, Empreitada, Entidade, ItemValor, Pagamento, ProdutoServico, Proposta, Publicacao, Tarefa, Usuario, Venda,
} from "@/types/domain";
import type { Dados } from "./repository";
import { CATALOGO_TCH, CATEGORIAS_TCH } from "./catalogo";

export function configPadrao(): Config {
  const m = agora();
  return {
    id: "config", criadoEm: m, atualizadoEm: m,
    empresaNome: "TCH Experience",
    empresaEndereco: "Teresópolis, RJ",
    metaMensal: 20000000,
    metasPorCategoria: {},
    metaPublicacoes: 12,
    categorias: [...CATEGORIAS_TCH],
    unidades: ["un", "m²", "m", "diária", "serviço"],
    limiteAnexoMb: 10,
    saldoInicial: 0,
    categoriasDespesa: [],
    formasExtras: [],
    comissaoBps: 0,
  };
}

export function criarDemonstracao(): Dados {
  const d = hoje();
  const m = agora();
  const base = (id: string): Entidade => ({ id, criadoEm: m, atualizadoEm: m });
  const mes = inicioDoMes(d);
  const mesPassado = somarMeses(d, -1);

  const usuarios: Usuario[] = [
    { ...base("u1"), nome: "Brayan", email: "comercial@exemplo.com", papel: "admin", ativo: true },
    { ...base("u2"), nome: "Fundador", email: "direcao@exemplo.com", papel: "admin", ativo: true },
    { ...base("u3"), nome: "Empreiteiro", email: "obras@exemplo.com", papel: "operacional", ativo: true },
    { ...base("u4"), nome: "Thiago", email: "thiago@exemplo.com", papel: "operacional", ativo: true },
    { ...base("u5"), nome: "Marcelo", email: "marcelo@exemplo.com", papel: "operacional", ativo: true },
    { ...base("u6"), nome: "João", email: "joao@exemplo.com", papel: "operacional", ativo: true },
  ];

  const clientes: Cliente[] = [1, 2, 3, 4, 5, 6].map((n) => ({
    ...base(`c${n}`),
    pessoa: n === 3 ? "juridica" : "fisica",
    nome: `Cliente exemplo ${n}`,
    telefone: `(21) 90000-000${n}`,
    cidade: n % 2 ? "Teresópolis" : "Petrópolis",
    estado: "RJ",
    tipo: n === 3 ? "Pousada" : n === 4 ? "Arquiteto" : "Consumidor",
    origem: n % 2 ? "Instagram" : "Indicação",
  }));

  const item = (id: string, categoria: string, descricao: string, valor: number, desconto = 0): ItemValor => ({
    id, categoria, descricao, quantidade: 1, unidade: "un", valorUnitario: valor, desconto,
  });
  const venda = (id: string, n: number, cliente: string, data: string, status: Venda["status"], itens: ItemValor[], tipo: Venda["tipo"] = "produto"): Venda => ({
    ...base(id), codigo: `V-${String(n).padStart(4, "0")}`, clienteId: cliente, tipo, data, status, itens, acrescimos: 0, frete: 0, instalacao: 0, responsavel: "Brayan",
  });
  const vendas: Venda[] = [
    venda("v1", 1, "c1", somarDias(mes, 1), "entregue", [item("i1", "Banheiras e spas", "Banheira de exemplo", 5200000)]),
    venda("v2", 2, "c2", somarDias(mes, 3), "producao", [item("i2", "Saunas", "Sauna de exemplo", 3650000)]),
    venda("v3", 3, "c3", somarDias(mes, 0), "confirmada", [item("i3", "Banheiras e spas", "Banheira de exemplo", 5000000, 200000), item("i4", "Serviços", "Instalação de exemplo", 400000)], "produto_servico"),
    venda("v4", 4, "c4", mesPassado, "entregue", [item("i5", "Móveis outdoor", "Conjunto de exemplo", 1200000)]),
    venda("v5", 5, "c5", somarDias(mesPassado, 12), "entregue", [item("i6", "Saunas", "Sauna de exemplo", 2400000)]),
    venda("v6", 6, "c6", d, "negociacao", [item("i7", "Banheiras e spas", "Banheira de exemplo", 4500000)]),
    venda("v7", 7, "c2", somarDias(mesPassado, 5), "cancelada", [item("i8", "Banheiras e spas", "Banheira de exemplo", 4000000)]),
  ];

  const pag = (id: string, vendaId: string, forma: Pagamento["forma"], valor: number, vencimento: string, recebido = 0, recebidoEm?: string, taxa = 0): Pagamento => ({
    ...base(id), vendaId, forma, valor, vencimento, valorRecebido: recebido, recebidoEm, historico: [{ em: m, texto: "Parcela registrada" }],
    recebimentos: recebido > 0 && recebidoEm ? [{ id: `${id}-r1`, valor: recebido, em: recebidoEm, taxa, forma }] : [],
  });
  const pagamentos: Pagamento[] = [
    pag("p1", "v1", "Pix", 5200000, somarDias(mes, 1), 5200000, somarDias(mes, 1)),
    pag("p2", "v2", "Cartão de crédito", 1500000, somarDias(mes, 3), 1500000, somarDias(mes, 3), 52500),
    pag("p3", "v2", "Boleto", 2150000, somarDias(d, 15)),
    pag("p4", "v3", "Transferência", 2000000, somarDias(d, -3)),
    pag("p5", "v3", "Cartão de crédito", 3200000, somarDias(d, 20)),
    pag("p6", "v4", "Dinheiro", 1200000, mesPassado, 1200000, mesPassado),
    pag("p7", "v5", "Pix", 2400000, somarDias(mesPassado, 12), 2400000, somarDias(mesPassado, 12)),
  ];

  const desp = (id: string, n: number, descricao: string, categoria: string, valor: number, competencia: string, vencimento: string, pagoEm?: string, fornecedor?: string): Despesa => ({
    ...base(id), codigo: `D-${String(n).padStart(4, "0")}`, descricao, categoria, valor, competencia, vencimento, fornecedor, responsavel: "Brayan",
    valorPago: pagoEm ? valor : 0, pagoEm, forma: pagoEm ? "Pix" : undefined, historico: [{ em: m, texto: "Conta registrada" }],
  });
  const despesas: Despesa[] = [
    desp("d1", 1, "Compra de banheira de exemplo", "Compras de produtos", 2800000, somarDias(mes, 1), somarDias(mes, 5), somarDias(mes, 5), "Fornecedor exemplo 1"),
    desp("d2", 2, "Aluguel do showroom (exemplo)", "Aluguel", 450000, mes, somarDias(mes, 9), somarDias(mes, 1)),
    desp("d3", 3, "Frete de exemplo", "Fretes", 120000, mes, somarDias(d, -1), undefined, "Transportadora exemplo"),
    desp("d4", 4, "Impulsionamento de exemplo", "Marketing", 80000, mes, somarDias(d, 10)),
    desp("d5", 5, "Aluguel do showroom (exemplo)", "Aluguel", 450000, mesPassado, somarDias(mesPassado, 9), somarDias(mesPassado, 9)),
  ];

  const custos = (a: number, b: number) => ({ maoDeObra: a, materiais: b, deslocamento: 30000, outras: 0 });
  const empreitadas: Empreitada[] = [
    {
      ...base("e1"), codigo: "E-0001", titulo: "Instalação de exemplo", clienteId: "c3", vendaId: "v3", categoria: "Instalação", cidade: "Teresópolis", estado: "RJ",
      inicioPrevisto: somarDias(d, 2), fimPrevisto: somarDias(d, 4), horaInicio: "08:00", horaFim: "17:00", dias: [], responsavel: "Brayan", empreiteiro: "Empreiteiro",
      valorContratado: 400000, previsto: custos(180000, 60000), realizado: custos(0, 0), status: "agendada", checklist: {}, pendencias: [],
    },
    {
      ...base("e2"), codigo: "E-0002", titulo: "Montagem de exemplo", clienteId: "c1", categoria: "Montagem", cidade: "Teresópolis", estado: "RJ",
      inicioPrevisto: somarDias(d, -10), fimPrevisto: somarDias(d, -2), inicioReal: somarDias(d, -9), dias: [{ id: "d1", data: somarDias(d, -9), horas: 8 }, { id: "d2", data: somarDias(d, -8), horas: 8 }],
      responsavel: "Brayan", empreiteiro: "Empreiteiro", valorContratado: 900000, previsto: custos(350000, 150000), realizado: custos(300000, 180000), status: "andamento", checklist: { materiais: true },
      pendencias: [{ id: "x1", texto: "Pendência de exemplo", resolvida: false }],
    },
  ];

  const comp = (id: string, titulo: string, tipo: Compromisso["tipo"], data: string, inicio: string, fim: string, clienteId: string | undefined, local: string): Compromisso => ({
    ...base(id), titulo, tipo, data, inicio, fim, clienteId, local, responsavel: "Brayan", status: "agendado",
  });
  const compromissos: Compromisso[] = [
    comp("a1", "Medição de exemplo", "visita_tecnica", d, "09:30", "10:30", "c1", "Teresópolis"),
    comp("a2", "Apresentação no showroom", "showroom", somarDias(d, 1), "14:00", "15:00", "c2", "Showroom"),
    comp("a3", "Proposta de exemplo", "visita_comercial", somarDias(d, 2), "11:00", "12:00", "c3", "Petrópolis"),
    comp("a4", "Alinhamento comercial", "reuniao", somarDias(d, 4), "16:30", "17:30", undefined, "Videochamada"),
  ];

  const pub = (id: string, titulo: string, formato: Publicacao["formato"], categoria: Publicacao["categoria"], data: string, hora: string, status: Publicacao["status"]): Publicacao => ({
    ...base(id), titulo, formato, categoria, data, hora, status, rede: "Instagram", responsavel: "Brayan",
  });
  const publicacoes: Publicacao[] = [
    pub("m1", "Conteúdo de exemplo 1", "Reels", "Produtos", somarDias(d, 2), "12:00", "revisao"),
    pub("m2", "Conteúdo de exemplo 2", "Carrossel", "Educativo", somarDias(d, 4), "18:30", "agendado"),
    pub("m3", "Conteúdo de exemplo 3", "Stories", "Bastidores", somarDias(d, 7), "09:00", "producao"),
    pub("m4", "Conteúdo de exemplo 4", "Imagem", "Institucional", somarDias(d, -1), "18:00", "publicado"),
    pub("m5", "Conteúdo de exemplo 5", "Reels", "Prova social", somarDias(d, -2), "18:00", "producao"),
    pub("m6", "Conteúdo de exemplo 6", "Vídeo", "Comercial", somarDias(d, 11), "18:00", "ideia"),
  ];

  const tar = (id: string, titulo: string, area: Tarefa["area"], prioridade: Tarefa["prioridade"], data: string, extra: Partial<Tarefa> = {}): Tarefa => ({
    ...base(id), titulo, area, prioridade, data, responsavel: "Brayan", status: "pendente", ...extra,
  });
  const tarefas: Tarefa[] = [
    tar("t1", "Tarefa de exemplo 1", "Comercial", "alta", somarDias(d, -3), { vendaId: "v6", clienteId: "c6" }),
    tar("t2", "Tarefa de exemplo 2", "Marketing", "media", d, { publicacaoId: "m1" }),
    tar("t3", "Tarefa de exemplo 3", "Operações", "urgente", somarDias(d, 2), { empreitadaId: "e1" }),
    tar("t4", "Tarefa de exemplo 4", "Administrativo", "baixa", somarDias(d, 6)),
  ];

  const dem = (id: string, titulo: string, area: Demanda["area"], responsavel: string, prioridade: Demanda["prioridade"], recebidaEm: string, prazo: string | undefined, status: Demanda["status"], extra: Partial<Demanda> = {}): Demanda => ({
    ...base(id), titulo, area, responsavel, prioridade, recebidaEm, prazo, status, solicitante: "Jair", ...extra,
  });
  const demandas: Demanda[] = [
    dem("d1", "Cotar madeira (ipê) para os próximos decks", "Compras", "Marcelo", "alta", somarDias(d, -4), somarDias(d, -1), "andamento"),
    dem("d2", "Retornar cliente que pediu orçamento de sauna 4 lugares", "Comercial", "Brayan", "urgente", somarDias(d, -1), d, "nova", { clienteId: "c4" }),
    dem("d3", "Finalizar estrutura da sauna da venda V-0002", "Fabricação", "Thiago", "alta", somarDias(d, -6), somarDias(d, 3), "andamento", { vendaId: "v2" }),
    dem("d4", "Agendar montagem do spa com o cliente", "Montagem e instalação", "João", "media", somarDias(d, -2), somarDias(d, 2), "aguardando"),
    dem("d5", "Organizar o anexo do showroom", "Administrativo", "João", "baixa", somarDias(d, -8), somarDias(d, -3), "nova"),
    dem("d6", "Postar vídeo da banheira Siena instalada", "Marketing", "Brayan", "media", somarDias(d, -5), somarDias(d, -2), "concluida", { concluidaEm: somarDias(d, -2), retorno: "Publicado no Instagram.", retornoDado: true }),
    dem("d7", "Conferir pagamento do fornecedor de vidros", "Financeiro", "Brayan", "alta", somarDias(d, -3), somarDias(d, -1), "concluida", { concluidaEm: somarDias(d, -1), retorno: "Pago e comprovante arquivado." }),
  ];

  const propostas: Proposta[] = [
    {
      ...base("r1"), codigo: "P-0001", clienteId: "c6", data: d, validade: somarDias(d, 15), tipo: "produto", itens: [item("ri1", "Banheiras e spas", "Banheira de exemplo", 4500000)],
      acrescimos: 0, frete: 50000, instalacao: 0, responsavel: "Brayan", status: "aguardando",
    },
    {
      ...base("r2"), codigo: "P-0002", clienteId: "c4", data: somarDias(d, -6), validade: somarDias(d, 9), tipo: "produto_servico", itens: [item("ri2", "Saunas", "Sauna de exemplo", 3000000)],
      acrescimos: 0, frete: 0, instalacao: 250000, responsavel: "Brayan", status: "aceita",
    },
  ];

  const produtos: ProdutoServico[] = CATALOGO_TCH.map((p, i) => ({ ...base(`s${i + 1}`), ...p }));

  return {
    clientes, vendas, pagamentos, despesas, documentos: [], anexos: [], empreitadas, compromissos, publicacoes, tarefas, demandas, propostas, usuarios, produtos,
    config: [configPadrao()], vendedores: [], fornecedores: [], estoque: [],
    atividades: [{ ...base("h1"), texto: "Dados de demonstração carregados", href: "/configuracoes" }],
  };
}
