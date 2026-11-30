# Nexo. — Sistema de Acompanhamento de Demandas de Desenvolvimento

Aplicação web full-stack desenvolvida para o componente curricular **Projeto Integrador II** do curso de **Engenharia de Software** (2º Semestre / 2026), sob orientação da **Profª. Renata Antonia Tadeu Arantes**.

O **Nexo.** centraliza o ciclo de vida de demandas de desenvolvimento de software (tarefas, defeitos, melhorias e documentações), oferecendo controle de acesso baseado em perfis, rastreabilidade completa via histórico de alterações, validação de prazos contra feriados nacionais e painel gerencial de indicadores.

---

## Equipe e Autoria dos Artefatos

Cada integrante foi responsável pelo desenvolvimento completo (frontend, regras de validação e rotas de backend) de seus respectivos módulos:

| Integrante | Responsabilidades e Artefatos Principais |
| :--- | :--- |
| **Augusto Henrique Marçura** | Tela de Detalhes da Demanda (`detalhes_demanda/`), edição completa de demandas, transições de status, comentários e histórico atômico de alterações (`BackEnd/src/rotas/detalhesDemanda.ts`, `edicaoReal.ts`). |
| **Felipe Evangelista Cruz** | Telas de Cadastro e Edição de Demanda (`CadastroDemanda/`, `EdicaoDemanda/`), pool de conexão Oracle (`BackEnd/src/db.ts`), integração com API externa de feriados (`feriados.ts`), utilitário de hash (`gerar_hash.ts`) e rotas de cadastro (`cadastroDemanda.ts`). |
| **Gabriel Grigoletto Ribas** | Tela Inicial / Dashboard gerencial (`Dashboard/`), gráficos/indicadores de distribuição por status, prioridade, tipo, demandas críticas e próximas do prazo (`BackEnd/src/rotas/dashboard.ts`). |
| **Lucas Gomes Zacarias** | Tela de Listagem de Demandas (`ListagemDemandas/`), Web Components reutilizáveis (`componentes/`), filtros, busca textual, ordenação e servidor principal Express (`BackEnd/src/server.ts`, `listagemDemanda.ts`). |
| **Luiz Felipe da Conceição** | Tela de Login e Cadastro (`telaLogin/`), Tela de Projetos (`Projetos/`), modelagem/carga inicial SQL (`BackEnd/sql/schema.sql`), sessão, autenticação e matriz de permissões (`autenticacao.ts`, `permissoes.ts`, `projetos.ts`, `telaLogin.ts`, `usuarios.ts`). |

---

## Funcionalidades e Regras de Negócio

* **Autenticação e Sessão Segura:** Login com e-mail e senha criptografada (`bcryptjs`), gerenciamento de sessão no servidor (`express-session` com cookie `httpOnly`) e proteção de rotas da API e das páginas internas.
* **Controle de Acesso por Perfil :**
  * **Administrador:** Visualiza todos os projetos, usuários e demandas; cria e edita demandas; executa qualquer transição válida de status; cancela demandas e gerencia equipes de projetos.
  * **Líder de Projeto:** Visualiza projetos aos quais está vinculado e suas respectivas demandas; cria projetos e gerencia membros; cria e edita demandas dos seus projetos; atribui responsáveis participantes e realiza todas as transições de status e cancelamentos.
  * **Membro da Equipe:** Visualiza projetos vinculados e demandas do projeto ou atribuídas a ele; registra comentários; consulta o histórico e avança o status de suas demandas apenas de `Aberta` para `Em andamento` e de `Em andamento` para `Em revisão`.
* **Ciclo de Vida Controlado e Cancelamento Lógico:**
  * Fluxo obrigatório: `Aberta` → `Em andamento` → `Em revisão` → `Concluída` (com possibilidade de retorno `Em revisão` → `Em andamento`).
  * Cancelamento lógico (`Cancelada`) permitido antes da conclusão, sem exclusão física de registros no banco de dados.
* **Validação de Feriados Nacionais (API Externa):** Ao cadastrar ou alterar o prazo de uma demanda, o sistema consulta a **BrasilAPI** (`https://brasilapi.com.br/api/feriados/v1/{ano}`) e impede o salvamento caso a data corresponda a um feriado nacional.
* **Histórico Automático de Alterações:** Toda modificação em título, descrição, tipo, prioridade, projeto, responsável, prazo ou status é gravada na mesma transação no Oracle, exibindo autor, data/hora e valores anteriores e novos.
* **Filtros, Busca e Dashboard:** Pesquisa textual por título/descrição, filtros por projeto, status, prioridade, tipo e responsável, ordenação dinâmica e indicadores consolidados no Dashboard.

---

## Tecnologias Utilizadas

* **Backend:** Node.js (LTS), TypeScript, Express 5, `express-session`, `bcryptjs`, `dotenv`, `oracledb`.
* **Frontend:** HTML5, CSS3, JavaScript (ES Modules), Web Components nativos (`HTMLElement` + Shadow DOM), Bootstrap 5.
* **Banco de Dados:** Oracle Database.
* **API Externa:** BrasilAPI — Feriados Nacionais (`https://brasilapi.com.br`).

---


## Estrutura do Repositório

```text
PI-II-TIME-5/
├── BackEnd/
│   ├── sql/
│   │   └── seed.sql         # Script versionado de carga inicial (perfis, projetos e demandas)
│   │   └── schema.sql       # Script único de criação das tabelas
│   ├── src/
│   │   ├── rotas/
│   │   │   ├── cadastroDemanda.ts   # Rotas de criação de demandas e listagem de projetos
│   │   │   ├── dashboard.ts         # Rota de indicadores consolidados do Dashboard
│   │   │   ├── detalhesDemanda.ts   # Rotas de detalhes e comentários da demanda
│   │   │   ├── edicaoReal.ts        # Rotas de edição completa, status e histórico
│   │   │   ├── listagemDemanda.ts   # Rota de listagem com filtros, busca e ordenação
│   │   │   ├── projetos.ts          # Rotas de gestão de projetos e membros
│   │   │   ├── telaLogin.ts         # Entrega e proteção das páginas estáticas do frontend
│   │   │   └── usuarios.ts          # Rotas de login, logout, sessão e cadastro de usuários
│   │   ├── autenticacao.ts          # Middleware de sessão e verificação de login
│   │   ├── db.ts                    # Pool de conexões com o Oracle Database
│   │   ├── feriados.ts              # Integração com a BrasilAPI para feriados nacionais
│   │   ├── gerar_hash.ts            # Utilitário CLI para gerar hashes bcrypt de senhas
│   │   ├── permissoes.ts            # Regras de permissão por perfil e ciclo de vida
│   │   └── server.ts                # Ponto de entrada do servidor Express (porta 3000)
│   ├── package.json                 # Dependências e scripts do backend
│   └── tsconfig.json                # Configuração de compilação TypeScript
├── CadastroDemanda/                 # Tela e validações de cadastro de demanda
├── Dashboard/                       # Tela e scripts do painel de indicadores
├── EdicaoDemanda/                   # Tela e validações de edição de demanda
├── ListagemDemandas/                # Tela de listagem com filtros e ordenação
├── Projetos/                        # Tela de criação de projetos e vínculo de equipe
├── componentes/                     # Web Components reutilizáveis (navbar, filtros, tabela)
├── detalhes_demanda/                # Tela de visualização, status, comentários e histórico
├── telaLogin/                       # Tela inicial de autenticação e cadastro de conta
└── README.md
```

---

## Pré-requisitos

Antes de iniciar, certifique-se de ter instalado em sua máquina:

* **Git**
* **Visual-Studio-Code**
* **SGBD Relacional** (Acesso a uma instância do Oracle Database (local ou servidor institucional/VPN))
* **Ambiente de Execução** (Node.js (versão LTS vigente, ex.: v20 ou v22) e npm. / Navegador web moderno (Chrome, Edge, Firefox).)
---

## 1. Instalação

1. Clone o repositório para sua máquina local:
   ```bash
   git clone <URL_DO_REPOSITORIO>
   ```

2. Instale as dependências do projeto na pasta :
   ```bash
   npm install
   ```

---

## 2. Criação do Banco de Dados e Carga Inicial

Os scripts SQL de estrutura e população inicial estão versionados na pasta `database/` deste repositório.

1. Acesse o cliente do seu banco de dados (via terminal, MySQL Workbench, pgAdmin ou DBeaver) e crie o banco de dados:
   ```sql
   CREATE DATABASE gestao_demandas;
   USE gestao_demandas;
   ```

2. Execute o script de **criação das tabelas**:
   ```bash
   mysql -u seu_usuario -p gestao_demandas < database/01_schema.sql
   ```
   *(Ou importe e execute o arquivo `database/schema.sql` diretamente pela sua interface gráfica).*

3. Execute o script de **carga inicial dos dados**:
   ```bash
   mysql -u seu_usuario -p gestao_demandas < database/seed.sql
   ```

---

## 3. Configuração da Conexão

1. Na raiz do projeto, crie um arquivo `.env` a partir do arquivo de exemplo:
   ```bash
   cp .env.example .env
   ```

2. Preencha as credenciais de acesso ao banco de dados no arquivo `.env` (ou no arquivo de configuração da aplicação):
   ```env
   DB_HOST=localhost
   DB_PORT=3306
   DB_NAME=gestao_demandas
   DB_USER=seu_usuario
   DB_PASSWORD=sua_senha
   PORT=3000
   ```

---

## 4. Execução do Sistema para Testes 

1. Inicie o servidor da aplicação:
   ```bash
   npm run dev
   ```
   *(Ou inicie via Live Server / comando equivalente do back-end).*

2. Abra o navegador e acesse:
   ```text
   http://localhost:3000
   ```

### Usuários Pré-Cadastrados para Teste

O banco já possui usuários ativos para os três perfis exigidos, permitindo validar imediatamente as permissões e fluxos do sistema:

| Perfil | Nome | E-mail / Login | Senha | Permissões Principais |
| :--- | :--- | :--- | :--- | :--- |
| **Administrador** | Admin Sistema | `admin@sistema.com` | `123456` | Gestão completa de usuários, projetos, demandas e visualização global do dashboard. |
| **Líder de Projeto** | Líder Projeto | `lider@sistema.com` | `123456` | Criação/edição de projetos, atribuição de demandas e acompanhamento de métricas da equipe. |
| **Membro da Equipe** | Membro Equipe | `membro@sistema.com` | `123456` | Visualização das demandas atribuídas, atualização de status e registro de progresso. |

### Dados Pré-Cadastrados no Banco (Cenário de Demonstração)

Para facilitar a avaliação funcional sem necessidade de cadastro manual prévio, a carga inicial (`seed.sql`) contempla:

* **Projetos ativos e concluídos** vinculados aos líderes e membros da equipe.
* **Massa variada de demandas** distribuídas entre diferentes status (*A Fazer*, *Em Andamento*, *Em Revisão*, *Concluído*), prioridades (*Baixa*, *Média*, *Alta*, *Urgente*), prazos e responsáveis — permitindo demonstrar **filtros combinados, buscas por palavra-chave, ordenação por colunas e os indicadores consolidados do Dashboard**.