# TCH Gestão

Frontend da plataforma interna da TCH Experience: vendas, clientes, pagamentos, propostas, empreitadas, agenda, tarefas, marketing e relatórios.

**Estado atual: primeira entrega, sem backend.** Os dados ficam só no navegador, de forma temporária. Não use para vendas, documentos ou comprovantes reais.

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # cálculos financeiros e fluxos de formulário
npm run typecheck
npm run build
```

## Organização

- `src/app`: rotas. Cada página só aponta para uma feature.
- `src/features`: telas por domínio. `schemas.ts` concentra as validações Zod.
- `src/components`: `shell` (sidebar, topbar, busca, alertas), `data-table`, `form-drawer`, `calendar-view`, `common`.
- `src/lib/calc.ts`: regras de venda e parcela. `src/lib/financeiro.ts`: livro de caixa, contas a receber e a pagar, fluxo e resultado. `src/lib/format.ts`: BRL, datas em America/Sao_Paulo, máscaras. `src/lib/permissoes.ts`: regras por papel.
- `src/documentos`: modelo único de documento, renderizador HTML paginado em A4 (prévia e impressão), renderizador PDF (jsPDF) e templates (proposta, recibo, resumo de venda, ordem de entrega, relatório).
- `src/features/relatorios/montar.ts`: todos os relatórios como funções puras; tela, impressão, PDF, CSV e XLSX saem do mesmo objeto.
- `src/services/repository.ts`: interface `Repository<T>` e implementação local. `seed.ts`: dados de demonstração.
- `src/types/domain.ts`: contratos das entidades e relacionamentos.

## Regras que não mudam

- Dinheiro é centavo inteiro em todo o frontend.
- Só `confirmada`, `producao`, `pronta` e `entregue` contam como venda.
- Informar forma ou parcela nunca registra recebimento. Receber acima do saldo exige ajuste explícito.
- CPF/CNPJ e anexos não vão para o `localStorage`; somem ao recarregar.
- Cada recebimento tem data, forma e taxa próprias; `valorRecebido` é sempre a soma deles. Estorno gera saída na data do estorno.
- Caixa (saldo inicial + entradas − saídas efetivas) e resultado operacional (competência) são números diferentes e nunca se misturam. Projeção de caixa é sempre rotulada como estimativa.
- Despesa cancelada sai de todos os totais. Pagamento acima do aberto exige confirmação e sobe o valor da conta.
- Documentos impressos usam a identidade Architectural Luxury fixa, independente do tema, e só mostram dados da empresa cadastrados.

## Segunda entrega: conectar o Supabase

1. Trocar a implementação em `repository.ts` mantendo a interface `Repository<T>`.
2. Criar tabelas e RLS. Validar permissões no banco: a tabela de perfis em Configurações ainda é só descrição.
3. Implementar Auth, proteção de rotas e a tela de saída (`/sair` hoje só informa que não há sessão).
4. Guardar anexos em bucket privado com URLs temporárias, substituindo o `FileUploader` em memória.
5. Reaproveitar `features/schemas.ts` para validar no servidor.
