"use client";
import { useExclusao } from "@/services/exclusao";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState, LoadingState, PageHeader, classeCampo } from "@/components/common";
import { DataTable, acoes, type Coluna } from "@/components/data-table";
import { FormDrawer, type Campo } from "@/components/form-drawer";
import { totalFinal, vendaContada } from "@/lib/calc";
import { formatarBRL, formatarData } from "@/lib/format";
import { clienteSchema, limpar } from "@/features/schemas";
import { repos, useDados, type NovoRegistro } from "@/services/repository";
import { TIPOS_CLIENTE, type Cliente } from "@/types/domain";

/** CPF (11 dígitos) é pessoa física; CNPJ (14) é jurídica; sem documento, mantém o que já havia. */
export function pessoaDe(v: { documento?: string; pessoa?: string }): "fisica" | "juridica" {
  const n = v.documento?.replace(/\D/g, "").length ?? 0;
  return n === 14 ? "juridica" : n === 11 ? "fisica" : v.pessoa === "juridica" ? "juridica" : "fisica";
}

export const CAMPOS_CLIENTE: Campo[] = [
  { nome: "nome", rotulo: "Nome completo / razão social" },
  { nome: "telefone", rotulo: "Telefone / WhatsApp", tipo: "tel", largura: "meia" },
  { nome: "documento", rotulo: "CPF ou CNPJ (opcional)", tipo: "documento", largura: "meia", ajuda: "Define pessoa física ou jurídica." },
  { nome: "fantasia", rotulo: "Nome fantasia", quando: (v) => pessoaDe(v) === "juridica" },
  { nome: "email", rotulo: "E-mail", tipo: "email", mais: true },
  { nome: "whatsapp", rotulo: "Outro número de WhatsApp", tipo: "tel", mais: true, ajuda: "Só se for diferente do telefone." },
  { tipo: "secao", rotulo: "Endereço", mais: true },
  { nome: "cep", rotulo: "CEP", tipo: "cep", largura: "meia", mais: true },
  { nome: "rua", rotulo: "Rua", largura: "meia", mais: true },
  { nome: "numero", rotulo: "Número", largura: "meia", mais: true },
  { nome: "complemento", rotulo: "Complemento", largura: "meia", mais: true },
  { nome: "bairro", rotulo: "Bairro", largura: "meia", mais: true },
  { nome: "cidade", rotulo: "Cidade", largura: "meia", mais: true },
  { nome: "estado", rotulo: "Estado", largura: "meia", mais: true },
  { nome: "referencia", rotulo: "Referência", largura: "meia", mais: true },
  { tipo: "secao", rotulo: "Comercial", mais: true },
  { nome: "origem", rotulo: "Origem do cliente", largura: "meia", mais: true },
  { nome: "tipo", rotulo: "Tipo de cliente", tipo: "select", opcoes: TIPOS_CLIENTE, largura: "meia", mais: true },
  { nome: "observacoes", rotulo: "Observações", tipo: "area", mais: true },
];

export const novoCliente = { pessoa: "fisica", tipo: "Consumidor", nome: "" };

/** Avisa antes de duplicar: mesmo nome, telefone ou documento. */
export function duplicado(v: Partial<Cliente>, clientes: Cliente[], id?: string): string | null {
  const digitos = (s?: string) => s?.replace(/\D/g, "") ?? "";
  const achado = clientes.find((c) => c.id !== id && (
    (v.nome?.trim() && c.nome.toLowerCase() === v.nome.trim().toLowerCase())
    || (digitos(v.telefone).length >= 10 && digitos(c.telefone) === digitos(v.telefone))
    || (digitos(v.documento).length >= 11 && digitos(c.documento) === digitos(v.documento))
  ));
  return achado ? `Já existe o cliente “${achado.nome}” com dados iguais. Verifique antes de salvar.` : null;
}

export function ClienteDrawer({ aberto, aoFechar, cliente, aoCriar, nomeInicial }: { aberto: boolean; aoFechar: () => void; cliente?: Cliente; aoCriar?: (c: Cliente) => void; nomeInicial?: string }) {
  const { clientes, publicacoes } = useDados();
  // Origem no marketing: liga o cliente ao post que o trouxe, para o funil por publicação.
  const campos: Campo[] = [...CAMPOS_CLIENTE, {
    nome: "publicacaoId", rotulo: "Veio de qual publicação", tipo: "select", mais: true, ajuda: "Para medir quais posts geram clientes, propostas e vendas.",
    opcoes: { "": "Nenhuma", ...Object.fromEntries([...publicacoes].sort((a, b) => b.data.localeCompare(a.data)).map((p) => [p.id, `${p.data.split("-").reverse().join("/")} · ${p.titulo}`])) },
  }];
  return (
    <FormDrawer
      aberto={aberto} aoFechar={aoFechar} titulo={cliente ? "Editar cliente" : "Novo cliente"} schema={clienteSchema} campos={campos} valores={cliente ?? { ...novoCliente, nome: nomeInicial ?? "" }}
      aviso={(v) => duplicado(v, clientes, cliente?.id)}
      salvar={async (d) => {
        const dados = { ...limpar(d), pessoa: pessoaDe(d) } as unknown as NovoRegistro<Cliente>;
        if (cliente) await repos.clientes.update(cliente.id, dados);
        else {
          // Cria sempre; avisar quem abriu o cadastro (ex.: a venda) é opcional.
          const novo = await repos.clientes.create(dados);
          aoCriar?.(novo);
        }
      }}
    />
  );
}

/** Busca o cliente pelo nome; sem resultado, oferece cadastrar com o nome já digitado. */
export function SeletorCliente({ valor, aoMudar, invalido }: { valor: string; aoMudar: (id: string) => void; invalido?: boolean }) {
  const { clientes } = useDados();
  const ativos = clientes.filter((c) => !c.arquivado);
  const [texto, setTexto] = useState(() => clientes.find((c) => c.id === valor)?.nome ?? "");
  const [novo, setNovo] = useState(false);
  const achar = (t: string) => ativos.find((c) => c.nome.toLowerCase() === t.trim().toLowerCase());
  return (
    <>
      <div className="flex gap-2">
        <input list="clientes-ativos" aria-label="Cliente" placeholder="Digite o nome do cliente" className={classeCampo} value={texto} aria-invalid={invalido || undefined}
          onChange={(e) => { setTexto(e.target.value); aoMudar(achar(e.target.value)?.id ?? ""); }} />
        {texto.trim() && !achar(texto) && <Button type="button" variant="outline" onClick={() => setNovo(true)}>Cadastrar</Button>}
      </div>
      <datalist id="clientes-ativos">{ativos.map((c) => <option key={c.id} value={c.nome}>{[c.telefone, c.cidade].filter(Boolean).join(" · ")}</option>)}</datalist>
      <ClienteDrawer aberto={novo} aoFechar={() => setNovo(false)} nomeInicial={texto.trim()} aoCriar={(c) => { setTexto(c.nome); aoMudar(c.id); }} />
    </>
  );
}

export default function ClientesPage() {
  const { pronto, clientes, vendas, compromissos } = useDados();
  const router = useRouter();
  const ex = useExclusao();
  const [editar, setEditar] = useState<Cliente | "novo" | null>(null);
  const [verArquivados, setVerArquivados] = useState(false);
  if (!pronto) return <LoadingState />;

  const linhas = clientes.filter((c) => !!c.arquivado === verArquivados).map((c) => {
    const dele = vendas.filter((v) => v.clienteId === c.id && vendaContada(v));
    const ultima = [...vendas.filter((v) => v.clienteId === c.id).map((v) => v.data), ...compromissos.filter((x) => x.clienteId === c.id).map((x) => x.data)].sort().at(-1);
    return { ...c, qtd: dele.length, acumulado: dele.reduce((s, v) => s + totalFinal(v), 0), ultima };
  });
  type Linha = (typeof linhas)[number];

  const colunas: Coluna<Linha>[] = [
    { accessorKey: "nome", header: "Nome / razão social", cell: ({ row }) => <span className="font-medium">{row.original.nome}</span> },
    { accessorKey: "tipo", header: "Tipo", meta: { secundaria: true } },
    { accessorKey: "telefone", header: "Telefone", meta: { secundaria: true } },
    { accessorKey: "cidade", header: "Cidade" },
    { accessorKey: "ultima", header: "Última movimentação", cell: ({ row }) => formatarData(row.original.ultima), meta: { secundaria: true } },
    { accessorKey: "qtd", header: "Vendas", meta: { direita: true, secundaria: true } },
    { accessorKey: "acumulado", header: "Contratado", cell: ({ row }) => formatarBRL(row.original.acumulado), meta: { direita: true } },
    acoes<Linha>((c) => [
      { rotulo: "Ver perfil", aoClicar: () => router.push(`/clientes/${c.id}`) },
      { rotulo: "Editar", aoClicar: () => setEditar(clientes.find((x) => x.id === c.id) ?? null) },
      { rotulo: "Excluir", perigo: true, aoClicar: () => ex.pedir("clientes", c.id, c.nome) },
      { rotulo: c.arquivado ? "Reativar" : "Arquivar", aoClicar: () => { void repos.clientes.update(c.id, { arquivado: !c.arquivado }); toast.success(c.arquivado ? "Cliente reativado." : "Cliente arquivado."); } },
    ]),
  ];

  return (
    <>
      <PageHeader titulo="Clientes">
        <Button variant="ghost" onClick={() => setVerArquivados(!verArquivados)}>{verArquivados ? "Ver ativos" : "Ver arquivados"}</Button>
        <Button onClick={() => setEditar("novo")}>Novo cliente</Button>
      </PageHeader>
      <DataTable
        colunas={colunas} dados={linhas} aoAbrir={(c) => router.push(`/clientes/${c.id}`)}
        busca={(c) => [c.nome, c.fantasia, c.telefone, c.cidade, c.email].join(" ")}
        filtros={[{ rotulo: "Tipo", opcoes: TIPOS_CLIENTE, valor: (c) => c.tipo }]}
        vazio={<EmptyState titulo={verArquivados ? "Nenhum cliente arquivado" : "Nenhum cliente cadastrado"} descricao="O histórico de vendas, visitas e pagamentos fica reunido no perfil do cliente.">{!verArquivados && <Button onClick={() => setEditar("novo")}>Cadastrar cliente</Button>}</EmptyState>}
      />
      <ClienteDrawer aberto={editar !== null} aoFechar={() => setEditar(null)} cliente={editar && editar !== "novo" ? editar : undefined} />
      {ex.dialogo}
    </>
  );
}
