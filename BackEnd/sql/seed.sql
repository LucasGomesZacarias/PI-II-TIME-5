-- Autor: Luiz Felipe da Conceição
-- Dados de teste do sistema. Executar uma vez no Oracle, depois do schema.sql.

-- ===== Carga inicial =====

-- Usuários pré-cadastrados. A coluna senha guarda o hash bcrypt das senhas de teste.
INSERT INTO Usuario (nome, email, senha, perfil) VALUES ('Ana Administradora', 'admin@nexo.com', '$2b$12$Hr9Y9yR1vFTyakSzjwcGLO0YUSjnpFPrrhDuQD9SWwfdSkXC1wLPe', 'Administrador');
INSERT INTO Usuario (nome, email, senha, perfil) VALUES ('Lucas Lider', 'lider@nexo.com', '$2b$12$/QAhMfB8oTUus2bKjWCD3OrcGMYEUIyrePLkhelCY5xtsOuE3gg5O', 'Líder de Projeto');
INSERT INTO Usuario (nome, email, senha, perfil) VALUES ('Maria Membro', 'membro@nexo.com', '$2b$12$afui98M5udGlhFQoCm3pLeIrPxDMm/Y9YJXbVYcC7w2GJdkR2r9cK', 'Membro da Equipe');

-- Projeto Nexo, Lucas Lider como Líder e Maria Membro como Membro
INSERT INTO Projeto (nome) VALUES ('Nexo');

INSERT INTO participa (id_projeto, id_usuario, papel)
SELECT p.id_projeto, u.id_usuario, 'Líder' FROM Projeto p, Usuario u
WHERE p.nome = 'Nexo' AND u.email = 'lider@nexo.com';

INSERT INTO participa (id_projeto, id_usuario, papel)
SELECT p.id_projeto, u.id_usuario, 'Membro' FROM Projeto p, Usuario u
WHERE p.nome = 'Nexo' AND u.email = 'membro@nexo.com';

-- Demandas de exemplo (para filtros, buscas e indicadores do dashboard)
INSERT INTO Demanda (titulo, descricao, tipo, prioridade, status, idProjeto, idUsuario, prazo)
SELECT 'Corrigir erro no login', 'O login retorna erro 500 com e-mail em maiúsculo.', 'Defeito', 'Crítica', 'Em andamento', p.id_projeto, u.id_usuario, TRUNC(SYSDATE) + 3
FROM Projeto p, Usuario u WHERE p.nome = 'Nexo' AND u.email = 'membro@nexo.com';

INSERT INTO Demanda (titulo, descricao, tipo, prioridade, status, idProjeto, idUsuario, prazo)
SELECT 'Criar tela de projetos', 'Listar projetos e atribuir pessoas ao projeto.', 'Tarefa', 'Alta', 'Aberta', p.id_projeto, u.id_usuario, TRUNC(SYSDATE) + 5
FROM Projeto p, Usuario u WHERE p.nome = 'Nexo' AND u.email = 'lider@nexo.com';

INSERT INTO Demanda (titulo, descricao, tipo, prioridade, status, idProjeto, idUsuario, prazo)
SELECT 'Documentar a API', 'Descrever as rotas no README.', 'Documentação', 'Baixa', 'Em revisão', p.id_projeto, u.id_usuario, TRUNC(SYSDATE) + 10
FROM Projeto p, Usuario u WHERE p.nome = 'Nexo' AND u.email = 'membro@nexo.com';

COMMIT;
