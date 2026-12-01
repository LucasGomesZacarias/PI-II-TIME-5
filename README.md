<!-- Autor: Lucas Gomes Zacarias - RA 26003288 -->
# Nexo. — Sistema de Acompanhamento de Demandas de Desenvolvimento

Aplicação web full-stack desenvolvida para o componente curricular **Projeto Integrador II** do curso de **Engenharia de Software** (2º Semestre / 2026), sob orientação da **Profª. Renata Antonia Tadeu Arantes**.

O **Nexo.** centraliza o ciclo de vida de demandas de desenvolvimento de software (tarefas, defeitos, melhorias e documentações), oferecendo controle de acesso baseado em perfis, rastreabilidade completa via histórico de alterações, validação de prazos contra feriados nacionais e painel gerencial de indicadores.

---

## Equipe e Autoria dos Artefatos

Cada integrante foi responsável pelo desenvolvimento completo (frontend, regras de validação e rotas de backend) de seus respectivos módulos:

| Integrante | Responsabilidades e Artefatos Principais |
| :--- | :--- |
| **Augusto Henrique Marçura** | Tela de Detalhes da Demanda (`detalhes_demanda/`), edição completa de demandas, transições de status, comentários e histórico atômico de alterações (`BackEnd/src/rotas/detalhesDemanda.ts`, `edicaoDemanda.ts`). |
| **Felipe Evangelista Cruz** | Telas de Cadastro e Edição de Demanda (`CadastroDemanda/`, `EdicaoDemanda/`), pool de conexão Oracle (`BackEnd/src/db.ts`), integração com API externa de feriados (`feriados.ts`), utilitário de hash (`gerar_hash.ts`) e rotas de cadastro (`cadastroDemanda.ts`). |
| **Gabriel Grigoletto Ribas** | Tela Inicial / Dashboard gerencial (`Dashboard/`), indicadores de distribuição por status, prioridade, tipo, demandas críticas e próximas do prazo (`BackEnd/src/rotas/dashboard.ts`). |
| **Lucas Gomes Zacarias** | Tela de Listagem de Demandas (`ListagemDemandas/`), Web Components reutilizáveis (`componentes/`), filtros, busca textual, ordenação e servidor principal Express (`BackEnd/src/server.ts`, `listagemDemanda.ts`). |
| **Luiz Felipe da Conceição** | Tela de Login e Cadastro (`telaLogin/`), Tela de Projetos (`Projetos/`), modelagem/carga inicial SQL (`BackEnd/sql/schema.sql`), sessão, autenticação e matriz de permissões (`autenticacao.ts`, `permissoes.ts`, `projetos.ts`, `telaLogin.ts`, `usuarios.ts`). |

---

## Funcionalidades e Regras de Negócio

* **Autenticação e Sessão Segura:** Login com e-mail e senha criptografada (`bcryptjs`), gerenciamento de sessão no servidor (`express-session` com cookie `httpOnly`) e proteção de rotas da API e das páginas internas.
* **Controle de Acesso por Perfil :**
  * **Administrador:** Visualiza todos os projetos, usuários e demandas; cria e edita demandas; executa qualquer transição válida de status; cancela demandas e gerencia equipes de projetos.
  * **Líder de Projeto:** Quem cria um projeto vira líder **daquele projeto**. Nele, gerencia membros, cria e edita demandas, atribui responsáveis participantes e realiza todas as transições de status e cancelamentos. Nos demais projetos, tem as permissões de membro.
  * **Membro da Equipe:** Pode criar projetos (passando a ser líder deles); visualiza projetos vinculados e demandas do projeto ou atribuídas a ele; registra comentários; consulta o histórico e avança o status de suas demandas apenas de `Aberta` para `Em andamento` e de `Em andamento` para `Em revisão`.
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
│   │   ├── schema.sql       # Script único de criação das tabelas
│   │   └── seed.sql         # Script versionado de carga inicial (perfis, projetos e demandas)
│   ├── src/
│   │   ├── rotas/
│   │   │   ├── cadastroDemanda.ts   # Rotas de criação de demandas e listagem de projetos
│   │   │   ├── dashboard.ts         # Rota de indicadores consolidados do Dashboard
│   │   │   ├── detalhesDemanda.ts   # Rotas de detalhes e comentários da demanda
│   │   │   ├── edicaoDemanda.ts     # Rotas de edição completa, status e histórico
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
* **Ambiente de Execução** (Node.js (versão LTS vigente) e npm. / Navegador web moderno (Chrome, Edge, Firefox).)
---

## 1. Instalação

1. Clone o repositório e entre na pasta:
   ```bash
   git clone https://github.com/LucasGomesZacarias/PI-II-TIME-5.git
   cd PI-II-TIME-5
   ```

2. Se a versão final ainda não estiver na `main`, mude para a branch de desenvolvimento:
   ```bash
   git switch desenvolvimento
   ```

3. Instale as dependências do backend:
   ```bash
   cd BackEnd
   npm install
   ```

---

## 2. Criação do Banco de Dados e Carga Inicial

O banco utilizado é o **Oracle**. Os scripts estão na pasta `BackEnd/sql/`.

1. Conecte-se ao Oracle com um usuário cujo esquema ainda não tenha as tabelas do sistema (pelo SQL Developer, pela extensão do Oracle no VS Code ou pelo SQL*Plus).

2. Execute o arquivo `BackEnd/sql/schema.sql`, que cria todas as tabelas.

3. Em seguida, execute o arquivo `BackEnd/sql/seed.sql`, que insere os usuários, o projeto e as demandas de teste.

Os arquivos devem ser executados nessa ordem e lidos em UTF-8, pois há textos com acentos que o banco confere.

---

## 3. Configuração da Conexão

1. Crie o arquivo `.env` dentro da pasta `BackEnd/`, com o conteúdo abaixo:
   ```env
   ORACLE_HOST=localhost
   ORACLE_PORT=1521
   ORACLE_SERVICE=nome_do_servico
   ORACLE_USER=seu_usuario
   ORACLE_PASSWORD=sua_senha
   SESSION_SECRET=
   ```

2. Preencha o endereço, o serviço, o usuário e a senha do seu Oracle.

3. Gere um valor para `SESSION_SECRET` (mínimo de 32 caracteres) com o comando abaixo e cole no arquivo:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

O arquivo `.env` contém senhas e não é enviado para o Git.

---

## 4. Execução do Sistema para Testes

1. Dentro da pasta `BackEnd/`, inicie o servidor:
   ```bash
   npm run dev
   ```

2. Aguarde a mensagem `Servidor rodando na porta 3000`.

3. Abra o navegador em:
   ```text
   http://localhost:3000/login
   ```

O mesmo servidor entrega a API e as telas, então não é necessário usar o Live Server. É preciso ter acesso à internet para carregar o Bootstrap e consultar os feriados na BrasilAPI.

### Usuários Pré-Cadastrados para Teste

| Perfil | Nome | E-mail | Senha | O que pode fazer |
| :--- | :--- | :--- | :--- | :--- |
| **Administrador** | Ana Administradora | `admin@nexo.com` | `Admin@123` | Ver todos os projetos e demandas, criar, editar e cancelar demandas e gerenciar equipes de projetos. |
| **Líder de Projeto** | Lucas Lider | `lider@nexo.com` | `Lider@123` | Criar projetos e, nos projetos em que é líder, gerenciar membros e criar, editar e cancelar demandas. |
| **Membro da Equipe** | Maria Membro | `membro@nexo.com` | `Membro@123` | Criar projetos, ver demandas, comentar, consultar o histórico e avançar o status das demandas atribuídas a ele. |

### Dados Pré-Cadastrados no Banco

O script `seed.sql` cria o projeto **Nexo**, vincula o Líder e o Membro a ele e cadastra três demandas, com prazos calculados a partir do dia da execução:

| Demanda | Tipo | Prioridade | Status | Responsável |
| :--- | :--- | :--- | :--- | :--- |
| Corrigir erro no login | Defeito | Crítica | Em andamento | Maria Membro |
| Criar tela de projetos | Tarefa | Alta | Aberta | Lucas Lider |
| Documentar a API | Documentação | Baixa | Em revisão | Maria Membro |
