// Autor: Luiz Felipe da Conceição
import { Express, Request, Response } from "express";
import { getConn } from "../db";
import { exigirLogin, UsuarioLogado } from "../autenticacao";

// papéis que uma pessoa pode ter dentro de um projeto (coluna papel da tabela participa)
const PAPEL_LIDER = "Líder";
const PAPEL_MEMBRO = "Membro";

// projeto como vem do banco
interface ProjetoBanco {
    id: number;
    nome: string;
}

// uma linha da lista de projetos devolvida pelo banco
interface LinhaProjeto extends ProjetoBanco {
    lider: string | null;
    totalMembros: number;
    meuPapel: string | null;
}

// projeto da lista + se quem está logado pode adicionar/remover pessoas
interface ProjetoResumo extends LinhaProjeto {
    podeGerenciar: boolean;
}

// vínculo da pessoa com o projeto (tabela participa)
interface VinculoBanco {
    papel: string;
    ativo: number;
}

// usuário escolhido para entrar ou sair do projeto
interface UsuarioBanco {
    id: number;
    perfil: string;
}

// só o Administrador ou o Líder do projeto adiciona e remove pessoas
function podeGerenciar(usuario: UsuarioLogado, papel: string | null): boolean {
    return usuario.perfil === "Administrador" || papel === PAPEL_LIDER;
}

// cadastra as rotas da tela de Projetos no app do servidor
export function rotasProjetos(app: Express) {

    // lista os projetos de quem está logado (o Administrador vê todos)
    app.get("/projetos/resumo", exigirLogin, async (req: Request, res: Response) => {
        const usuario = req.session.usuario;

        if (!usuario) {
            return res.status(401).json({ mensagem: "Faça login para ver os projetos" });
        }

        let conn;

        try {
            conn = await getConn();

            // os outros perfis só veem os projetos em que participam
            let filtro = "";

            if (usuario.perfil !== "Administrador") {
                filtro = `WHERE EXISTS (SELECT 1 FROM participa v
                                        WHERE v.id_projeto = p.id_projeto AND v.id_usuario = :usuarioId AND v.ativo = 1)`;
            }

            // para cada projeto: nome do líder, total de pessoas e o papel de quem está logado
            const result = await conn.execute<LinhaProjeto>(
                `SELECT p.id_projeto as "id", p.nome as "nome",
                        (SELECT u.nome FROM participa l JOIN Usuario u ON u.id_usuario = l.id_usuario
                         WHERE l.id_projeto = p.id_projeto AND l.papel = :papelLider AND l.ativo = 1 AND ROWNUM = 1) as "lider",
                        (SELECT COUNT(*) FROM participa m
                         WHERE m.id_projeto = p.id_projeto AND m.ativo = 1) as "totalMembros",
                        (SELECT e.papel FROM participa e
                         WHERE e.id_projeto = p.id_projeto AND e.id_usuario = :usuarioId AND e.ativo = 1) as "meuPapel"
                 FROM Projeto p
                 ${filtro}
                 ORDER BY p.nome`,
                { usuarioId: usuario.id, papelLider: PAPEL_LIDER }
            );

            // acrescenta em cada projeto se a pessoa pode adicionar/remover membros
            const projetos: ProjetoResumo[] = [];

            for (const linha of result.rows ?? []) {
                projetos.push({
                    id: linha.id,
                    nome: linha.nome,
                    lider: linha.lider,
                    totalMembros: linha.totalMembros,
                    meuPapel: linha.meuPapel,
                    podeGerenciar: podeGerenciar(usuario, linha.meuPapel)
                });
            }

            return res.status(200).json(projetos);
        } catch (erro) {
            console.error(erro);
            return res.status(500).json({ mensagem: "Erro ao listar os projetos" });
        } finally {
            if (conn) await conn.close();
        }
    });

    // cria um projeto: quem cria vira o Líder dele
    app.post("/projetos", exigirLogin, async (req: Request, res: Response) => {
        const usuario = req.session.usuario;

        if (!usuario) {
            return res.status(401).json({ mensagem: "Faça login para criar um projeto" });
        }

        // o Membro da Equipe não mexe na estrutura dos projetos (item 2.1.3 do escopo)
        if (usuario.perfil !== "Administrador" && usuario.perfil !== "Líder de Projeto") {
            return res.status(403).json({ mensagem: "Só o Administrador ou o Líder de Projeto pode criar projetos" });
        }

        const { nome } = req.body ?? {};

        // o nome é obrigatório e precisa ter de 3 a 100 caracteres
        if (!nome) {
            return res.status(400).json({ mensagem: "O nome do projeto é obrigatório", campo: "nome" });
        }

        const nomeLimpo = String(nome).trim();

        if (nomeLimpo.length < 3 || nomeLimpo.length > 100) {
            return res.status(400).json({ mensagem: "O nome do projeto deve ter de 3 a 100 caracteres", campo: "nome" });
        }

        let conn;

        try {
            conn = await getConn();

            // o nome não pode se repetir (sem diferenciar maiúsculas)
            const existente = await conn.execute(
                `SELECT id_projeto FROM Projeto WHERE LOWER(nome) = :nome`,
                { nome: nomeLimpo.toLowerCase() }
            );

            if (existente.rows && existente.rows.length > 0) {
                return res.status(409).json({ mensagem: "Já existe um projeto com esse nome", campo: "nome" });
            }

            // projeto e vínculo do Líder entram juntos: se um falhar, nenhum fica
            await conn.execute(
                `INSERT INTO Projeto (nome) VALUES (:nome)`,
                { nome: nomeLimpo }
            );

            // busca o id que o banco gerou (o nome é único, então acha só este projeto)
            const busca = await conn.execute<ProjetoBanco>(
                `SELECT id_projeto as "id", nome as "nome" FROM Projeto WHERE LOWER(nome) = :nome`,
                { nome: nomeLimpo.toLowerCase() }
            );
            const projeto = busca.rows?.[0];

            if (!projeto) {
                await conn.rollback();
                return res.status(500).json({ mensagem: "Erro ao criar o projeto" });
            }

            await conn.execute(
                `INSERT INTO participa (id_projeto, id_usuario, papel) VALUES (:projetoId, :usuarioId, :papel)`,
                { projetoId: projeto.id, usuarioId: usuario.id, papel: PAPEL_LIDER }
            );

            // se quem criou não é o Administrador, o Administrador entra no projeto como Membro
            if (usuario.perfil !== "Administrador") {
                await conn.execute(
                    `INSERT INTO participa (id_projeto, id_usuario, papel)
                     SELECT :projetoId, id_usuario, :papel FROM Usuario WHERE perfil = 'Administrador'`,
                    { projetoId: projeto.id, papel: PAPEL_MEMBRO }
                );
            }

            // salva o projeto e os vínculos juntos
            await conn.commit();

            return res.status(201).json({
                mensagem: "Projeto criado com sucesso",
                projeto: { id: projeto.id, nome: projeto.nome }
            });
        } catch (erro) {
            console.error(erro);
            if (conn) await conn.rollback();
            return res.status(500).json({ mensagem: "Erro ao criar o projeto" });
        } finally {
            if (conn) await conn.close();
        }
    });

    // lista as pessoas do projeto
    app.get("/projetos/:id/membros", exigirLogin, async (req: Request, res: Response) => {
        const usuario = req.session.usuario;
        const idProjeto = Number(req.params.id);

        if (!usuario) {
            return res.status(401).json({ mensagem: "Faça login para continuar" });
        }

        // o id do projeto vem na URL e precisa ser um número
        if (!idProjeto) {
            return res.status(400).json({ mensagem: "Projeto inválido" });
        }

        let conn;

        try {
            conn = await getConn();

            // busca o projeto no banco
            const resultProjeto = await conn.execute<ProjetoBanco>(
                `SELECT id_projeto as "id", nome as "nome" FROM Projeto WHERE id_projeto = :id`,
                { id: idProjeto }
            );
            const projeto = resultProjeto.rows?.[0];

            if (!projeto) {
                return res.status(404).json({ mensagem: "Projeto não encontrado" });
            }

            // descobre se quem pede participa do projeto e com qual papel
            const resultVinculo = await conn.execute<VinculoBanco>(
                `SELECT papel as "papel", ativo as "ativo" FROM participa
                 WHERE id_projeto = :projetoId AND id_usuario = :usuarioId AND ativo = 1`,
                { projetoId: projeto.id, usuarioId: usuario.id }
            );
            const vinculo = resultVinculo.rows?.[0];
            const papel = vinculo ? vinculo.papel : null;

            // só vê as pessoas quem participa do projeto (ou o Administrador)
            if (usuario.perfil !== "Administrador" && !papel) {
                return res.status(403).json({ mensagem: "Você não participa deste projeto" });
            }

            // ordem alfabética do papel: Líder aparece antes de Membro
            const result = await conn.execute(
                `SELECT u.id_usuario as "usuarioId", u.nome as "nome", u.email as "email", v.papel as "papel"
                 FROM participa v JOIN Usuario u ON u.id_usuario = v.id_usuario
                 WHERE v.id_projeto = :projetoId AND v.ativo = 1
                 ORDER BY v.papel, u.nome`,
                { projetoId: projeto.id }
            );

            return res.status(200).json({
                projeto: projeto,
                podeGerenciar: podeGerenciar(usuario, papel),
                membros: result.rows ?? []
            });
        } catch (erro) {
            console.error(erro);
            return res.status(500).json({ mensagem: "Erro ao listar os membros" });
        } finally {
            if (conn) await conn.close();
        }
    });

    // lista quem ainda pode ser adicionado ao projeto (só nome e e-mail)
    app.get("/projetos/:id/candidatos", exigirLogin, async (req: Request, res: Response) => {
        const usuario = req.session.usuario;
        const idProjeto = Number(req.params.id);

        if (!usuario) {
            return res.status(401).json({ mensagem: "Faça login para continuar" });
        }

        // o id do projeto vem na URL e precisa ser um número
        if (!idProjeto) {
            return res.status(400).json({ mensagem: "Projeto inválido" });
        }

        let conn;

        try {
            conn = await getConn();

            // busca o projeto no banco
            const resultProjeto = await conn.execute<ProjetoBanco>(
                `SELECT id_projeto as "id", nome as "nome" FROM Projeto WHERE id_projeto = :id`,
                { id: idProjeto }
            );
            const projeto = resultProjeto.rows?.[0];

            if (!projeto) {
                return res.status(404).json({ mensagem: "Projeto não encontrado" });
            }

            // descobre se quem pede participa do projeto e com qual papel
            const resultVinculo = await conn.execute<VinculoBanco>(
                `SELECT papel as "papel", ativo as "ativo" FROM participa
                 WHERE id_projeto = :projetoId AND id_usuario = :usuarioId AND ativo = 1`,
                { projetoId: projeto.id, usuarioId: usuario.id }
            );
            const vinculo = resultVinculo.rows?.[0];
            const papel = vinculo ? vinculo.papel : null;

            if (!podeGerenciar(usuario, papel)) {
                return res.status(403).json({ mensagem: "Só o Administrador ou o líder do projeto pode adicionar pessoas" });
            }

            // usuários que ainda não estão ativos neste projeto
            const result = await conn.execute(
                `SELECT u.id_usuario as "id", u.nome as "nome", u.email as "email"
                 FROM Usuario u
                 WHERE NOT EXISTS (SELECT 1 FROM participa v
                                   WHERE v.id_projeto = :projetoId AND v.id_usuario = u.id_usuario AND v.ativo = 1)
                 ORDER BY u.nome`,
                { projetoId: projeto.id }
            );

            return res.status(200).json(result.rows ?? []);
        } catch (erro) {
            console.error(erro);
            return res.status(500).json({ mensagem: "Erro ao listar as pessoas" });
        } finally {
            if (conn) await conn.close();
        }
    });

    // o líder (ou o Administrador) adiciona uma ou várias pessoas ao projeto como Membro
    app.post("/projetos/:id/membros", exigirLogin, async (req: Request, res: Response) => {
        const usuario = req.session.usuario;
        const idProjeto = Number(req.params.id);
        const { usuariosIds } = req.body ?? {};

        if (!usuario) {
            return res.status(401).json({ mensagem: "Faça login para continuar" });
        }

        // o id do projeto vem na URL e precisa ser um número
        if (!idProjeto) {
            return res.status(400).json({ mensagem: "Projeto inválido" });
        }

        // precisa ser uma lista com pelo menos uma pessoa
        if (!Array.isArray(usuariosIds) || usuariosIds.length === 0) {
            return res.status(400).json({ mensagem: "Marque pelo menos uma pessoa para adicionar", campo: "usuariosIds" });
        }

        // só números, sem repetir a mesma pessoa
        const ids: number[] = [];

        for (const valor of usuariosIds) {
            const id = Number(valor);

            if (!id || id < 0) {
                return res.status(400).json({ mensagem: "Lista de pessoas inválida", campo: "usuariosIds" });
            }

            if (!ids.includes(id)) {
                ids.push(id);
            }
        }

        let conn;

        try {
            conn = await getConn();

            // busca o projeto no banco
            const resultProjeto = await conn.execute<ProjetoBanco>(
                `SELECT id_projeto as "id", nome as "nome" FROM Projeto WHERE id_projeto = :id`,
                { id: idProjeto }
            );
            const projeto = resultProjeto.rows?.[0];

            if (!projeto) {
                return res.status(404).json({ mensagem: "Projeto não encontrado" });
            }

            // descobre se quem pede participa do projeto e com qual papel
            const resultVinculo = await conn.execute<VinculoBanco>(
                `SELECT papel as "papel", ativo as "ativo" FROM participa
                 WHERE id_projeto = :projetoId AND id_usuario = :usuarioId AND ativo = 1`,
                { projetoId: projeto.id, usuarioId: usuario.id }
            );
            const vinculo = resultVinculo.rows?.[0];
            const papel = vinculo ? vinculo.papel : null;

            if (!podeGerenciar(usuario, papel)) {
                return res.status(403).json({ mensagem: "Só o Administrador ou o líder do projeto pode adicionar pessoas" });
            }

            // confere todas as pessoas antes de gravar qualquer uma (entram todas ou nenhuma)
            const paraReativar: number[] = [];
            const paraInserir: number[] = [];

            for (const idUsuario of ids) {
                // a pessoa precisa existir no banco
                const pessoa = await conn.execute(`SELECT id_usuario FROM Usuario WHERE id_usuario = :id`, { id: idUsuario });

                if (!pessoa.rows || pessoa.rows.length === 0) {
                    return res.status(404).json({ mensagem: "Uma das pessoas escolhidas não foi encontrada", campo: "usuariosIds" });
                }

                const resultExistente = await conn.execute<VinculoBanco>(
                    `SELECT papel as "papel", ativo as "ativo" FROM participa WHERE id_projeto = :projetoId AND id_usuario = :usuarioId`,
                    { projetoId: projeto.id, usuarioId: idUsuario }
                );
                const existente = resultExistente.rows?.[0];

                if (existente && existente.ativo === 1) {
                    return res.status(409).json({ mensagem: "Uma das pessoas escolhidas já participa do projeto", campo: "usuariosIds" });
                }

                if (existente) {
                    // já participou antes: só volta a ficar ativa
                    paraReativar.push(idUsuario);
                } else {
                    paraInserir.push(idUsuario);
                }
            }

            // quem já participou volta a ficar ativo
            for (const idUsuario of paraReativar) {
                await conn.execute(
                    `UPDATE participa SET ativo = 1 WHERE id_projeto = :projetoId AND id_usuario = :usuarioId`,
                    { projetoId: projeto.id, usuarioId: idUsuario }
                );
            }

            // quem nunca participou entra como Membro
            for (const idUsuario of paraInserir) {
                await conn.execute(
                    `INSERT INTO participa (id_projeto, id_usuario, papel) VALUES (:projetoId, :usuarioId, :papel)`,
                    { projetoId: projeto.id, usuarioId: idUsuario, papel: PAPEL_MEMBRO }
                );
            }

            // salva todas as pessoas juntas
            await conn.commit();

            const mensagem = ids.length === 1 ? "Pessoa adicionada ao projeto" : `${ids.length} pessoas adicionadas ao projeto`;

            return res.status(201).json({ mensagem });
        } catch (erro) {
            console.error(erro);
            if (conn) await conn.rollback();
            return res.status(500).json({ mensagem: "Erro ao adicionar as pessoas" });
        } finally {
            if (conn) await conn.close();
        }
    });

    // tira uma pessoa do projeto sem apagar o registro (ativo passa para 0, como o inativar da aula)
    app.delete("/projetos/:id/membros/:usuarioId", exigirLogin, async (req: Request, res: Response) => {
        const usuario = req.session.usuario;
        const idProjeto = Number(req.params.id);
        const idUsuario = Number(req.params.usuarioId);

        if (!usuario) {
            return res.status(401).json({ mensagem: "Faça login para continuar" });
        }

        // os ids vêm na URL e precisam ser números
        if (!idProjeto) {
            return res.status(400).json({ mensagem: "Projeto inválido" });
        }

        if (!idUsuario) {
            return res.status(400).json({ mensagem: "Pessoa inválida" });
        }

        let conn;

        try {
            conn = await getConn();

            // busca o projeto no banco
            const resultProjeto = await conn.execute<ProjetoBanco>(
                `SELECT id_projeto as "id", nome as "nome" FROM Projeto WHERE id_projeto = :id`,
                { id: idProjeto }
            );
            const projeto = resultProjeto.rows?.[0];

            if (!projeto) {
                return res.status(404).json({ mensagem: "Projeto não encontrado" });
            }

            // descobre se quem pede participa do projeto e com qual papel
            const resultVinculo = await conn.execute<VinculoBanco>(
                `SELECT papel as "papel", ativo as "ativo" FROM participa
                 WHERE id_projeto = :projetoId AND id_usuario = :usuarioId AND ativo = 1`,
                { projetoId: projeto.id, usuarioId: usuario.id }
            );
            const vinculo = resultVinculo.rows?.[0];
            const papel = vinculo ? vinculo.papel : null;

            if (!podeGerenciar(usuario, papel)) {
                return res.status(403).json({ mensagem: "Só o Administrador ou o líder do projeto pode remover pessoas" });
            }

            // a pessoa precisa estar ativa no projeto para ser removida
            const resultExistente = await conn.execute<VinculoBanco>(
                `SELECT papel as "papel", ativo as "ativo" FROM participa
                 WHERE id_projeto = :projetoId AND id_usuario = :usuarioId AND ativo = 1`,
                { projetoId: projeto.id, usuarioId: idUsuario }
            );
            const existente = resultExistente.rows?.[0];

            if (!existente) {
                return res.status(404).json({ mensagem: "Essa pessoa não participa do projeto" });
            }

            if (existente.papel === PAPEL_LIDER) {
                return res.status(400).json({ mensagem: "O líder não pode ser removido do projeto" });
            }

            // o Administrador nunca pode ser removido de um projeto
            const alvo = await conn.execute<UsuarioBanco>(
                `SELECT id_usuario as "id", perfil as "perfil" FROM Usuario WHERE id_usuario = :id`,
                { id: idUsuario }
            );
            const usuarioAlvo = alvo.rows?.[0];

            if (usuarioAlvo && usuarioAlvo.perfil === "Administrador") {
                return res.status(400).json({ mensagem: "O Administrador não pode ser removido do projeto" });
            }

            // não apaga o registro: só marca como inativo
            await conn.execute(
                `UPDATE participa SET ativo = 0 WHERE id_projeto = :projetoId AND id_usuario = :usuarioId`,
                { projetoId: projeto.id, usuarioId: idUsuario },
                { autoCommit: true }
            );

            return res.status(200).json({ mensagem: "Pessoa removida do projeto" });
        } catch (erro) {
            console.error(erro);
            return res.status(500).json({ mensagem: "Erro ao remover a pessoa" });
        } finally {
            if (conn) await conn.close();
        }
    });
}
