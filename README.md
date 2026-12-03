# Rota

Planejador pessoal de estudos de Engenharia de Dados. O Rota abre em **Hoje**, onde você pode iniciar o foco, concluir uma tarefa ou adiá-la para amanhã.

## Rodar no Windows

Pré-requisito: Node.js 24.11 ou mais recente.

1. Clone o repositório ou extraia o projeto e abra um PowerShell na pasta que contém `package.json`.
2. Execute `npm.cmd start`.
3. Abra [http://127.0.0.1:3000](http://127.0.0.1:3000).
4. No primeiro acesso, use o código que aparece no terminal e crie sua senha. Mantenha o terminal aberto enquanto usa o app.

### Configuração local

O app já funciona com os valores padrão. Para personalizar a configuração, rode `Copy-Item .env.example .env` uma vez e edite o arquivo `.env`.

| Variável | Padrão | Uso |
| --- | --- | --- |
| `ROTA_PORT` | `3000` | Porta do servidor local. Se mudar, use a nova porta no endereço do navegador. |
| `ROTA_DB` | `data/rota.sqlite` | Caminho do banco SQLite. Prefira manter o banco na pasta `data/`. |
| `ROTA_PASSWORD` | Definida no primeiro acesso | Opcional. Só é aplicada ao iniciar com um banco sem senha. |

Versione o `.env.example` com valores de exemplo. O `.gitignore` mantém o `.env` e o banco fora do repositório. Guarde as exportações do seu histórico em uma pasta pessoal.

Exporte o histórico em JSON ou CSV em **Ajustes**. O JSON inclui os registros completos e o CSV usa a coluna `dataset` para identificar cada conjunto de dados.

## Uso

| Tela | O que fazer |
| --- | --- |
| Hoje | Iniciar foco, concluir, adiar ou puxar até duas tarefas do backlog. |
| Quadro | Arrastar pelo botão de mover. No teclado, usar Enter, as setas e Enter novamente. |
| Trilha | Navegar pelas 48 semanas e pelos seis marcos do plano. Abra o Catálogo original para consultar os objetivos e nivelamentos anteriores. |
| Metas | Acompanhar até três metas ativas por quantidade, módulo ou entrega. |
| Progresso | Ver a atividade por dia e o avanço dos módulos. |
| Ajustes | Alterar disponibilidade, virada do dia e meta semanal, ou exportar dados. |

`N` cria uma tarefa, `/` abre a busca, `X` conclui a primeira tarefa de Hoje, e `G` seguido de `H` volta a Hoje. Concluir uma tarefa registra atividade. Na Trilha, marque o objetivo como **Concluído** quando terminar de estudar o tema. “Já sei” com confiança 1 cria uma tarefa de revisão para o dia seguinte.

O mapa de calor registra tarefas concluídas. A projeção usa as conclusões recentes e aparece após pelo menos sete dias de histórico com alguma conclusão. O tempo mostrado em Hoje é uma estimativa. A apuração de horas por cronômetro fica para a próxima versão.

Após o primeiro acesso online, o navegador mantém uma cópia para consulta de Hoje. Para atualizar, reconecte ao servidor. O botão **Sair da conta** apaga a cópia daquele navegador.

### Plano de Engenharia de Dados

Em **Trilha → Plano de 48 semanas**, abra uma semana para ver seu problema, checklist, recursos, desafio e alerta. **Adicionar ao Backlog** cria uma tarefa vinculada à semana, com o checklist e uma estimativa inicial de 7 h 30 min, equivalente a cinco sessões de 1 h 30 min. Ajuste o tempo na tarefa conforme sua disponibilidade. Ao mover a tarefa para **Feito**, a semana conta como concluída.

Use **Marcos de projeto** para consultar o entregável e as semanas de apoio de cada marco. As janelas em meses são referências do plano, sem datas automáticas. O conteúdo completo pode ser baixado em JSON pela Trilha. Use dados sintéticos no portfólio e mantenha credenciais, dados e detalhes internos fora do Git.

## Arquitetura e testes

Esta implementação local usa Node.js, TypeScript no servidor, HTML/CSS/JavaScript e SQLite relacional, sem dependências npm para instalar. As migrações SQL ficam em `migrations/`. Tarefas e eventos relacionados são gravados na mesma transação. O servidor fica em loopback e autentica um usuário por senha. O modelo aprovado apontava Next.js, PostgreSQL e Drizzle. O registro npm estava inacessível durante a implementação, por isso os componentes nativos permitem rodar e verificar o app localmente.

- `npm test` executa os testes de regras, persistência, rotas e HTTP.
- `npm run build` verifica a sintaxe e executa os testes. O app roda direto dos fontes.
- `npm run dev` reinicia o servidor quando arquivos TypeScript mudam.

O catálogo em `seed/catalog.json` parte do PRD e contém 56 objetivos-base e 11 complementares. Títulos, descrições e estimativas são editoriais. O catálogo preserva os IDs e o progresso a cada importação. Os links individuais da Trilha ficaram pendentes de verificação e o app encaminha ao índice. Os materiais complementares indicam a origem no PRD e mantêm a marca de verificação em branco até a conferência.

Acesso público e banco compartilhado entre computadores dependem de uma implantação futura.
