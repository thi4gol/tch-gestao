"use client";
import { AtivarNotificacoes } from "@/features/notificacoes/AtivarNotificacoes";
import { sugerirSenha } from "@/lib/senha";
import { supabase } from "@/services/supabase";
import { ACOES, TELAS, acoesPadrao, pode, telasPadrao, type Acao } from "@/lib/permissoes";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Abas, ConfirmDialog, LinkBotao, EmptyState, FileUploader, LoadingState, MoneyInput, PageHeader, StatusBadge, classeCampo, classeCard } from "@/components/common";
import { DataTable, acoes, type Coluna } from "@/components/data-table";
import { FormDrawer } from "@/components/form-drawer";
import { useFormas } from "@/features/pagamentos/pagamentos";
import { cn } from "@/lib/utils";
import { empresaSchema, usuarioSchema } from "@/features/schemas";
import { carregarDemonstracao, limparDemonstracao, modoNuvem, repos, useConfig, useDados, useUsuarioAtual, type NovoRegistro } from "@/services/repository";
import { PAPEIS, type Config, type Usuario } from "@/types/domain";

type Aba = "empresa" | "metas" | "financeiro" | "produtos" | "usuarios" | "permissoes" | "aparencia" | "dados" | "notificacoes";
const rotulo = "flex flex-col gap-1 text-[13px] text-muted-foreground";

export async function salvarConfig(c: Config, parte: Partial<Config>) {
  if (c.criadoEm && (await repos.config.get(c.id))) await repos.config.update(c.id, parte);
  else {
    const { id: _i, criadoEm: _c, atualizadoEm: _a, ...resto } = c;
    await repos.config.create({ ...resto, ...parte });
  }
  toast.success("Configuração salva.");
}

function Empresa({ config }: { config: Config }) {
  const { register, handleSubmit, reset, formState: { errors } } = useForm({ resolver: zodResolver(empresaSchema), defaultValues: config });
  useEffect(() => { reset(config); }, [config, reset]);
  const campo = (nome: "empresaNome" | "empresaEndereco" | "empresaTelefone" | "empresaEmail" | "empresaCnpj" | "empresaSite" | "empresaWhatsapp", r: string) => (
    <label className={rotulo}>{r}
      <input className={classeCampo} {...register(nome)} aria-invalid={!!errors[nome] || undefined} />
      {errors[nome] && <span role="alert" className="text-xs text-destructive">{errors[nome]?.message}</span>}
    </label>
  );
  return (
    <form onSubmit={handleSubmit((v) => salvarConfig(config, v as Partial<Config>))} noValidate className="grid max-w-3xl gap-4 sm:grid-cols-2">
      {campo("empresaNome", "Nome")}
      {campo("empresaTelefone", "Telefone")}
      {campo("empresaEmail", "E-mail")}
      {campo("empresaEndereco", "Endereço")}
      {campo("empresaCnpj", "CNPJ")}
      {campo("empresaWhatsapp", "WhatsApp comercial")}
      {campo("empresaSite", "Site")}
      <label className={cn(rotulo, "sm:col-span-2")}>Informações institucionais<textarea rows={3} className={cn(classeCampo, "py-2")} {...register("empresaInfo")} /></label>
      <label className={cn(rotulo, "sm:col-span-2")}>Condições comerciais padrão das propostas
        <textarea rows={3} className={cn(classeCampo, "py-2")} placeholder="Só o que a empresa pratica de fato: validade, reajuste, frete, garantia…" {...register("condicoesPadrao")} />
      </label>
      <label className={rotulo}>Juros das propostas em 12x (% total)
        <input inputMode="decimal" className={classeCampo} placeholder="Ex.: 15" aria-invalid={!!errors.juros12xPct || undefined} {...register("juros12xPct", { setValueAs: (v) => { const t = String(v ?? "").replace("%", "").replace(",", ".").trim(); return t ? Number(t) : undefined; } })} />
        <span className="text-xs">Acréscimo total no cartão em 12x: com 15, R$ 1.000,00 vira 12x de R$ 95,83. Vazio: a proposta diz “com juros”, sem o valor da parcela.</span>
        {errors.juros12xPct && <span role="alert" className="text-xs text-destructive">Informe um percentual de 0 a 100.</span>}
      </label>
      <p className="text-[13px] text-muted-foreground sm:col-span-2">Os documentos impressos mostram somente os dados preenchidos aqui. Nada é inventado: sem CNPJ cadastrado, o rodapé não exibe CNPJ.</p>
      <label className={rotulo}>Limite de anexo (MB)<input type="number" min={1} className={classeCampo} {...register("limiteAnexoMb", { valueAsNumber: true })} /></label>
      <div className="sm:col-span-2"><div className="mb-2 text-[13px] text-muted-foreground">Logo</div><FileUploader de="cliente" deId="empresa" categorias={["Logo"]} aceitar={["image/*"]} /></div>
      <Button type="submit" className="justify-self-start">Salvar empresa</Button>
    </form>
  );
}

function Metas({ config }: { config: Config }) {
  const { control, register, handleSubmit, reset } = useForm({ resolver: zodResolver(empresaSchema), defaultValues: config });
  const [porCategoria, setPorCategoria] = useState(config.metasPorCategoria);
  useEffect(() => { reset(config); }, [config, reset]);
  return (
    <form onSubmit={handleSubmit((v) => salvarConfig(config, { ...(v as Partial<Config>), metasPorCategoria: porCategoria }))} noValidate className="grid max-w-3xl gap-4 sm:grid-cols-2">
      <label className={rotulo}>Meta mensal comercial
        <Controller control={control} name="metaMensal" render={({ field }) => <MoneyInput value={field.value} onChange={field.onChange} />} />
      </label>
      <label className={rotulo}>Meta de publicações por mês<input type="number" min={0} className={classeCampo} {...register("metaPublicacoes", { valueAsNumber: true })} /></label>
      <div className="border-t border-strong pt-3 text-sm font-medium text-title sm:col-span-2">Metas por categoria</div>
      {config.categorias.map((c) => (
        <label key={c} className={rotulo}>{c}<MoneyInput value={porCategoria[c] ?? 0} onChange={(v) => setPorCategoria({ ...porCategoria, [c]: v })} /></label>
      ))}
      <Button type="submit" className="justify-self-start sm:col-span-2">Salvar metas</Button>
    </form>
  );
}

function ListaEditavel({ titulo, itens, aoMudar, ajuda }: { titulo: string; itens: string[]; aoMudar: (l: string[]) => void; ajuda?: string }) {
  const [valor, setValor] = useState("");
  return (
    <div className="flex flex-col gap-2">
      <div className="text-sm font-medium text-title">{titulo}</div>
      {ajuda && <p className="text-[13px] text-muted-foreground">{ajuda}</p>}
      <div className="flex flex-wrap gap-2">
        {itens.map((c) => <button key={c} type="button" title={`Remover ${c}`} className="min-h-8 rounded-full border px-3 text-[13px] hover:bg-muted" onClick={() => aoMudar(itens.filter((x) => x !== c))}>{c} ×</button>)}
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (valor.trim() && !itens.includes(valor.trim())) aoMudar([...itens, valor.trim()]); setValor(""); }}>
        <input aria-label={`Adicionar em ${titulo}`} className={classeCampo} value={valor} onChange={(e) => setValor(e.target.value)} />
        <Button variant="outline" type="submit">Adicionar</Button>
      </form>
    </div>
  );
}

function Financeiro({ config }: { config: Config }) {
  const [saldo, setSaldo] = useState(config.saldoInicial);
  const [em, setEm] = useState(config.saldoInicialEm ?? "");
  const [comissao, setComissao] = useState(config.comissaoBps ? String(config.comissaoBps / 100).replace(".", ",") : "");
  const formas = useFormas();
  const [taxas, setTaxas] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(config.taxasForma ?? {}).map(([k, v]) => [k, String(v / 100).replace(".", ",")])));
  const salvar = () => {
    const pct = Number(comissao.replace(",", ".") || "0");
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) { toast.error("Comissão deve ficar entre 0 e 100%."); return; }
    const taxasForma: Record<string, number> = {};
    for (const [f, t] of Object.entries(taxas)) {
      if (!t.trim()) continue;
      const x = Number(t.replace(",", "."));
      if (!Number.isFinite(x) || x < 0 || x > 100) { toast.error(`Taxa de ${f} deve ficar entre 0 e 100%.`); return; }
      taxasForma[f] = Math.round(x * 100);
    }
    void salvarConfig(config, { saldoInicial: saldo, saldoInicialEm: em || undefined, comissaoBps: Math.round(pct * 100), taxasForma });
  };
  return (
    <div className="grid max-w-3xl gap-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <label className={rotulo}>Saldo inicial do caixa<MoneyInput value={saldo} onChange={setSaldo} /></label>
        <label className={rotulo}>Na data<input type="date" className={classeCampo} value={em} onChange={(e) => setEm(e.target.value)} /></label>
        <label className={rotulo}>Comissão de vendedores (%)<input inputMode="decimal" className={classeCampo} placeholder="0" value={comissao} onChange={(e) => setComissao(e.target.value)} /></label>
        <p className="text-[13px] text-muted-foreground sm:col-span-3">O fluxo de caixa parte deste saldo; movimentos anteriores à data já estão contidos nele. Sem comissão, o relatório de vendedores mostra “não configurada”.</p>
        <div className="flex flex-col gap-2 sm:col-span-3">
          <div className="text-sm font-medium text-title">Taxa da operadora por forma (%)</div>
          <p className="text-[13px] text-muted-foreground">Preenche a taxa ao registrar recebimentos. Em branco: sem taxa automática para a forma.</p>
          <div className="grid gap-3 sm:grid-cols-4">
            {formas.map((f) => <label key={f} className={rotulo}>{f}<input inputMode="decimal" className={classeCampo} placeholder="—" value={taxas[f] ?? ""} onChange={(e) => setTaxas({ ...taxas, [f]: e.target.value })} /></label>)}
          </div>
        </div>
        <Button className="justify-self-start" onClick={salvar}>Salvar financeiro</Button>
      </div>
      <ListaEditavel titulo="Formas de pagamento adicionais" itens={config.formasExtras} ajuda="Além de Pix, dinheiro, transferência, cartões e boleto." aoMudar={(formasExtras) => void salvarConfig(config, { formasExtras })} />
      <ListaEditavel titulo="Categorias de despesa adicionais" itens={config.categoriasDespesa} ajuda="Além de fornecedores, compras, fretes, instalações, comissões, marketing, aluguel, equipe, impostos e administrativas." aoMudar={(categoriasDespesa) => void salvarConfig(config, { categoriasDespesa })} />
    </div>
  );
}

/** Painel de permissões de um usuário: telas que vê e ações que pode fazer. */
function Permissoes({ u, aoFechar }: { u: Usuario; aoFechar: () => void }) {
  const [telas, setTelas] = useState<string[]>(u.permissoes?.telas ?? telasPadrao(u.papel));
  const [acoesU, setAcoes] = useState<Acao[]>(u.permissoes?.acoes ?? acoesPadrao(u.papel));
  const alternar = <T,>(l: T[], v: T) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);
  const grupos = [...new Set(TELAS.map((t) => t.grupo))];
  const caixa = "flex min-h-9 items-center gap-2 text-sm";
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="text-sm font-medium text-title">Permissões de {u.nome} <span className="font-normal text-muted-foreground">· {PAPEIS[u.papel]}</span></div>
        {u.papel === "admin" && <span className="text-[13px] text-muted-foreground">Administrador sempre tem acesso a tudo. Mude o papel para limitar.</span>}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-[13px] font-medium text-muted-foreground">Telas que pode abrir</legend>
          {grupos.map((g) => (
            <div key={g}>
              <div className="text-xs uppercase tracking-wide text-muted-foreground">{g}</div>
              {TELAS.filter((t) => t.grupo === g).map((t) => (
                <label key={t.href} className={caixa}><input type="checkbox" className="size-4" checked={telas.includes(t.href)} onChange={() => setTelas(alternar(telas, t.href))} />{t.label}</label>
              ))}
            </div>
          ))}
        </fieldset>
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-[13px] font-medium text-muted-foreground">O que pode fazer</legend>
          {(Object.entries(ACOES) as [Acao, string][]).map(([a, l]) => (
            <label key={a} className={caixa}><input type="checkbox" className="size-4" checked={acoesU.includes(a)} onChange={() => setAcoes(alternar(acoesU, a))} />{l}</label>
          ))}
          <p className="mt-2 text-xs text-muted-foreground">Sem a tela marcada, a pessoa não vê o item no menu nem consegue abrir a página.</p>
        </fieldset>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => { void repos.usuarios.update(u.id, { permissoes: { telas, acoes: acoesU } }).then(() => { toast.success(`Permissões de ${u.nome} salvas.`); aoFechar(); }); }}>Salvar permissões</Button>
        <Button variant="outline" onClick={() => { setTelas(telasPadrao(u.papel)); setAcoes(acoesPadrao(u.papel)); }}>Marcar o padrão do papel</Button>
        <Button variant="ghost" onClick={aoFechar}>Fechar</Button>
      </div>
    </section>
  );
}

/** Cria (ou redefine) o login no servidor, com senha temporária que a pessoa troca no primeiro acesso. */
async function criarAcesso(email: string, senha: string) {
  if (!modoNuvem || !supabase) return;
  const { data } = await supabase.auth.getSession();
  const r = await fetch("/api/usuarios", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` }, body: JSON.stringify({ email, senha }) });
  if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { erro?: string }).erro ?? "Não foi possível criar o acesso.");
}

/** Mostra o acesso criado, pronto para copiar ou mandar no WhatsApp. */
function AcessoCriado({ dados, aoFechar }: { dados: { nome: string; email: string; senha: string }; aoFechar: () => void }) {
  const texto = `Olá, ${dados.nome.split(" ")[0]}! Seu acesso ao TCH Gestão:
${location.origin}
E-mail: ${dados.email}
Senha temporária: ${dados.senha}
No primeiro acesso o sistema vai pedir para você criar sua senha.`;
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-primary bg-card p-5">
      <div className="text-sm font-medium text-title">Acesso pronto para {dados.nome}</div>
      <div className="grid gap-1 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-4">
        <span className="text-muted-foreground">E-mail</span><span className="font-medium">{dados.email}</span>
        <span className="text-muted-foreground">Senha temporária</span><span className="font-mono text-base font-semibold">{dados.senha}</span>
      </div>
      <p className="text-[13px] text-muted-foreground">Passe esses dados para a pessoa. No primeiro acesso ela define a própria senha. Esta senha não fica visível depois que você fechar este quadro.</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void navigator.clipboard.writeText(texto).then(() => toast.success("Mensagem copiada."))}>Copiar mensagem</Button>
        <Button variant="outline" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, "_blank")}>Enviar pelo WhatsApp</Button>
        <Button variant="ghost" onClick={aoFechar}>Fechar</Button>
      </div>
    </section>
  );
}

function Usuarios() {
  const { usuarios } = useDados();
  const config = useConfig();
  const eu = useUsuarioAtual();
  const gerencia = pode(eu, "acessos.gerenciar");
  const [editar, setEditar] = useState<Partial<Usuario> | null>(null);
  const [permissoes, setPermissoes] = useState<Usuario | null>(null);
  const [senha, setSenha] = useState(sugerirSenha);
  const [criado, setCriado] = useState<{ nome: string; email: string; senha: string } | null>(null);
  const novaSenha = (u: Usuario) => {
    const s = sugerirSenha();
    void criarAcesso(u.email, s).then(() => setCriado({ nome: u.nome, email: u.email, senha: s }), (e: Error) => toast.error(e.message));
  };
  const colunas: Coluna<Usuario>[] = [
    { accessorKey: "nome", header: "Nome", cell: ({ row }) => <span className="font-medium">{row.original.nome}</span> },
    { accessorKey: "email", header: "E-mail" },
    { id: "papel", header: "Papel", accessorFn: (u) => PAPEIS[u.papel] },
    { id: "ativo", header: "Situação", accessorFn: (u) => (u.ativo ? "Ativo" : "Inativo"), cell: ({ row }) => <StatusBadge texto={row.original.ativo ? "Ativo" : "Inativo"} tom={row.original.ativo ? "ok" : "neutro"} /> },
    { id: "acesso", header: "Acesso", accessorFn: (u) => (u.papel === "admin" ? "Tudo" : u.permissoes ? "Personalizado" : "Padrão do papel"), meta: { secundaria: true } },
    ...(gerencia ? [acoes<Usuario>((u) => [{ rotulo: "Editar", aoClicar: () => setEditar(u) }, { rotulo: "Permissões", aoClicar: () => setPermissoes(u) }, ...(modoNuvem ? [{ rotulo: "Gerar nova senha temporária", aoClicar: () => novaSenha(u) }] : [])])] : []),
  ];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {modoNuvem ? (
          <p className="max-w-xl text-sm text-muted-foreground">Cadastre aqui o e-mail e o papel. A pessoa abre o sistema, escolhe Primeiro acesso com esse e-mail e confirma pelo link recebido. Desative para bloquear o acesso.</p>
        ) : <>
        <label className="flex flex-col gap-1 text-[13px] text-muted-foreground">Usar o sistema como
          <select className={cn(classeCampo, "w-auto")} value={config.usuarioAtualId ?? usuarios[0]?.id ?? ""} onChange={(e) => void salvarConfig(config, { usuarioAtualId: e.target.value })}>
            {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome} · {PAPEIS[u.papel]}</option>)}
          </select>
        </label>
        <p className="max-w-md text-sm text-muted-foreground">Modo demonstração: escolha aqui quem está usando, para testar as permissões.</p>
        </>}
        {gerencia ? <Button onClick={() => { setSenha(sugerirSenha()); setEditar({ nome: "", email: "", papel: "operacional", ativo: true }); }}>Novo usuário</Button>
          : <p className="text-sm text-muted-foreground">Só quem gerencia acessos pode cadastrar usuários e mudar permissões.</p>}
      </div>
      {criado && <AcessoCriado dados={criado} aoFechar={() => setCriado(null)} />}
      {permissoes && <Permissoes key={permissoes.id} u={usuarios.find((x) => x.id === permissoes.id) ?? permissoes} aoFechar={() => setPermissoes(null)} />}
      <DataTable colunas={colunas} dados={usuarios} vazio={<EmptyState titulo="Nenhum usuário" />} />
      <FormDrawer
        aberto={!!editar} aoFechar={() => setEditar(null)} titulo={editar?.id ? "Editar usuário" : "Novo usuário"} schema={usuarioSchema} valores={editar ?? {}}
        campos={[{ nome: "nome", rotulo: "Nome" }, { nome: "email", rotulo: "E-mail", tipo: "email" }, { nome: "papel", rotulo: "Papel", tipo: "select", opcoes: PAPEIS, largura: "meia" }, { nome: "ativo", rotulo: "Usuário ativo", tipo: "check" }]}
        extra={!editar?.id && (
          <div className="flex flex-col gap-1 text-[13px] text-muted-foreground">
            Senha temporária {modoNuvem ? "" : "(no modo demonstração não cria login)"}
            <div className="flex gap-2">
              <input className={cn(classeCampo, "font-mono")} value={senha} onChange={(e) => setSenha(e.target.value)} aria-label="Senha temporária" />
              <Button type="button" variant="outline" onClick={() => setSenha(sugerirSenha())}>Gerar outra</Button>
            </div>
            <span className="text-xs">Sugerida automaticamente. A pessoa entra com ela e cria a própria senha no primeiro acesso.</span>
          </div>
        )}
        salvar={async (x) => {
          const dados = { ...x, ativo: !!x.ativo } as unknown as NovoRegistro<Usuario>;
          if (editar?.id) await repos.usuarios.update(editar.id, dados);
          else {
            if (senha.trim().length < 8) throw new Error("A senha temporária precisa ter pelo menos 8 caracteres.");
            await repos.usuarios.create(dados);
            await criarAcesso(String(x.email).trim().toLowerCase(), senha.trim());
            setCriado({ nome: String(x.nome), email: String(x.email).trim().toLowerCase(), senha: senha.trim() });
          }
        }}
      />
    </div>
  );
}

function Aparencia() {
  const { theme, setTheme } = useTheme();
  return (
    <fieldset className="flex max-w-md flex-col gap-2">
      <legend className="mb-2 text-sm text-muted-foreground">A preferência fica salva neste navegador.</legend>
      {[["light", "Light mode"], ["dark", "Dark mode"]].map(([v, l]) => (
        <label key={v} className={cn("flex min-h-12 cursor-pointer items-center gap-2 border px-4 text-sm", theme === v ? "border-title font-medium text-title" : "hover:bg-muted")}>
          <input type="radio" name="tema" checked={theme === v} onChange={() => setTheme(v)} />{l}
        </label>
      ))}
    </fieldset>
  );
}

function DadosDemo() {
  const { demonstracao } = useDados();
  const [limpar, setLimpar] = useState(false);
  if (modoNuvem) {
    return (
      <div className="flex max-w-2xl flex-col gap-3 text-sm">
        <p>Os dados ficam no banco da TCH Gestão (Supabase), com acesso só para usuários cadastrados e regras por papel. Alterações aparecem na hora para todos que estão com o sistema aberto.</p>
        <p className="text-muted-foreground">Anexos ficam em armazenamento privado e abrem por links temporários.</p>
      </div>
    );
  }
  return (
    <div className="flex max-w-2xl flex-col items-start gap-4 text-sm">
      <p>
        {demonstracao ? "Você está vendo dados de demonstração, fictícios." : "A base está sem dados de demonstração."} Tudo fica apenas neste navegador, de forma temporária: <strong className="font-medium">não use para registros reais nem documentos financeiros.</strong> Registros reais exigem a etapa de backend.
      </p>
      <p className="text-muted-foreground">CPF/CNPJ e anexos não são gravados no navegador e somem ao recarregar a página.</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => setLimpar(true)}>Limpar tudo</Button>
        <Button variant="outline" onClick={() => { carregarDemonstracao(); toast.success("Demonstração recarregada."); }}>Recarregar demonstração</Button>
      </div>
      <ConfirmDialog aberto={limpar} titulo="Limpar todos os dados locais?" descricao="Remove registros deste navegador. As telas passam a mostrar os estados vazios." confirmar="Limpar" aoCancelar={() => setLimpar(false)} aoConfirmar={() => { limparDemonstracao(); setLimpar(false); }} />
    </div>
  );
}

export default function ConfiguracoesPage() {
  const { pronto } = useDados();
  const config = useConfig();
  const [aba, setAba] = useState<Aba>("empresa");
  if (!pronto) return <LoadingState />;
  return (
    <>
      <PageHeader titulo="Configurações" />
      <Abas ativa={aba} aoMudar={setAba} abas={[
        { id: "empresa", label: "Empresa" }, { id: "metas", label: "Metas" }, { id: "financeiro", label: "Financeiro" }, { id: "produtos", label: "Produtos e serviços" }, { id: "usuarios", label: "Usuários" },
        { id: "permissoes", label: "Permissões" }, { id: "notificacoes", label: "Notificações" }, { id: "aparencia", label: "Aparência" }, { id: "dados", label: "Dados" },
      ]} />
      {(aba === "empresa" || aba === "metas" || aba === "financeiro") && <div className={classeCard}>{aba === "empresa" ? <Empresa config={config} /> : aba === "metas" ? <Metas config={config} /> : <Financeiro key={config.atualizadoEm} config={config} />}</div>}
      {aba === "produtos" && <EmptyState titulo="O catálogo agora tem página própria" descricao="Produtos, preços, categorias e unidades ficam em Comercial → Catálogo."><LinkBotao href="/catalogo">Abrir catálogo</LinkBotao></EmptyState>}
      {aba === "usuarios" && <Usuarios />}
      {aba === "permissoes" && (
        <div className={cn(classeCard, "flex flex-col gap-3")}>
          <p className="text-sm text-muted-foreground">Padrão de cada papel. Para ajustar uma pessoa específica (telas e ações), vá em <strong className="font-medium">Usuários › ⋮ › Permissões</strong>. Administrador sempre tem acesso a tudo.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b text-left text-[13px] text-muted-foreground"><th className="py-2 pr-4 font-normal">Permissão</th>{Object.values(PAPEIS).map((p) => <th key={p} className="py-2 pr-4 font-normal">{p}</th>)}</tr></thead>
              <tbody>{(Object.entries(ACOES) as [Acao, string][]).map(([a, n]) => <tr key={a} className="border-b"><td className="py-2.5 pr-4 font-medium">{n}</td>{(Object.keys(PAPEIS) as (keyof typeof PAPEIS)[]).map((k) => <td key={k} className="py-2.5 pr-4">{pode(k, a) ? "Sim" : "—"}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </div>
      )}
      {aba === "notificacoes" && <div className={classeCard}><AtivarNotificacoes /></div>}
      {(aba === "aparencia" || aba === "dados") && <div className={classeCard}>{aba === "aparencia" ? <Aparencia /> : <DadosDemo />}</div>}
    </>
  );
}
