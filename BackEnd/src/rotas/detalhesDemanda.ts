// Autor: Augusto Henrique Marçura

import { Express, Request, Response } from "express";
import { rotasEdicaoReal } from "./edicaoDemanda";
import { getConn } from "../db";
import { exigirLogin, perfilNoProjeto } from "../autenticacao";
import { ehPerfilValido, podeFazer } from "../permissoes";

// Aceita apenas identificadores inteiros positivos.
function lerId(valor: string): number | null {
    if (!/^\d+$/.test(valor)) return null;
    const id = Number(valor);
    if (!Number.isSafeInteger(id) || id <= 0) {
        return null;
    }
    return id;
}

//Reúne as rotas responsáveis pelos detalhes da demanda
export function rotasDetalhesDemanda(app: Express) {
    // Registra também as rotas de edição, status e histórico.
    rotasEdicaoReal(app);

    // Reunião 4: busca uma demanda pelo identificador.
    app.get("/demandas/:id", exigirLogin, async (req: Request, res: Response) => {
        const usuario = req.session.usuario;
        if (!usuario) {
            return res.status(401).json({ mensagem: "Faça login para ver a demanda." });
        }

        // Valida o ID recebido na URL antes de acessar o banco.
        const id = lerId(String(req.params.id));

        if (id === null) {
            return res.status(400).json({ mensagem: "ID inválido"});
        }

        // Consulta os dados no Oracle e confere o acesso ao projeto.
        let conn;

        try {
            conn = await getConn();
            // Exige um dos três perfis do sistema.
            if (!ehPerfilValido(usuario.perfil)) {
                return res.status(403).json({ mensagem: "Você não tem permissão para ver a demanda." });
            }

            // Traz os dados da demanda com os nomes do projeto e do responsável (que pode estar vazio).
            const resultado = await conn.execute(
        `SELECT d.id_demanda AS "id",
                d.titulo AS "titulo",
                d.descricao AS "descricao",
                d.tipo AS "tipo",
                d.prioridade AS "prioridade",
                d.status AS "status",
                d.idprojeto AS "projetoId",
                d.idusuario AS "responsavelId",
                p.nome AS "projetoNome",
                u.nome AS "responsavelNome",
                TO_CHAR(d.prazo, 'YYYY-MM-DD') AS "prazo",
                d.data_criacao AS "dataCriacao",
                d.data_atualizacao AS "dataAtualizacao"
        FROM demanda d
        JOIN projeto p ON p.id_projeto = d.idprojeto
        LEFT JOIN usuario u ON u.id_usuario = d.idusuario
        WHERE d.id_demanda = :id`,
            { id }
            );

            // Nenhuma linha significa que o ID não existe.
            if (!resultado.rows || resultado.rows.length === 0) {
                return res.status(404).json({ mensagem: "Demanda não encontrada" });
            }

            // O Membro da Equipe pode ver a demanda atribuída a ele, mesmo fora do projeto.
            const demanda = resultado.rows[0] as { projetoId: number; responsavelId: number | null };
            const atribuidaAMim = usuario.perfil === "Membro da Equipe" && demanda.responsavelId === usuario.id;

            // Nos outros casos, quem não é Administrador precisa ter vínculo ativo com o projeto.
            if (usuario.perfil !== "Administrador" && !atribuidaAMim) {
                const vinculo = await conn.execute(
                    `SELECT 1 FROM participa
                     WHERE id_projeto = :projetoId AND id_usuario = :usuarioId AND ativo = 1`,
                    { projetoId: demanda.projetoId, usuarioId: usuario.id }
                );
                if (!vinculo.rows || vinculo.rows.length === 0) {
                    return res.status(403).json({ mensagem: "Você não participa do projeto desta demanda." });
                }
            }

            // Acesso liberado: devolve a demanda e o que a pessoa é neste projeto (a tela usa nos botões).
            const meuPerfil = await perfilNoProjeto(conn, usuario, demanda.projetoId);
            return res.status(200).json({ ...demanda, meuPerfil });
        } catch (erro) {
            // Registra o erro no terminal e responde sem expor detalhes do banco.
            console.error(erro);
            return res.status(500).json({ mensagem: "Erro ao buscar a demanda "});
        } finally {
            // Devolve a conexão ao pool mesmo quando ocorre erro.
            if (conn) await conn.close();
        }
    });

    // Reunião 4: lista os comentários da demanda.
    app.get("/demandas/:id/comentarios", exigirLogin, async (req: Request, res: Response) => {
        const usuario = req.session.usuario;
        if (!usuario) {
            return res.status(401).json({ mensagem: "Faça login para ver os comentários." });
        }

        // Valida o ID recebido na URL antes de acessar o banco.
        const id = lerId(String(req.params.id));

        if (id === null) {
            return res.status(400).json({ mensagem: "ID inválido"});
        }

            let conn;

            try {
                conn = await getConn();

                // A leitura segue as mesmas regras de acesso ao projeto usadas no envio.
                if (!ehPerfilValido(usuario.perfil) || !podeFazer(usuario.perfil, "comentar")) {
                    return res.status(403).json({ mensagem: "Você não tem permissão para ver os comentários." });
                }

                // Busca o projeto e o responsável da demanda para conferir o acesso.
                const demanda = await conn.execute(
                    `SELECT idprojeto AS "projetoId", idusuario AS "responsavelId"
                     FROM demanda WHERE id_demanda = :id`,
                    { id }
                );

                // Sem a demanda não há comentários para listar.
                if (!demanda.rows || demanda.rows.length === 0) {
                    return res.status(404).json({
                        mensagem: "Demanda não encontrada"
                    });
                }

                // O Membro da Equipe pode ler os comentários da demanda atribuída a ele, mesmo fora do projeto.
                const dadosDemanda = demanda.rows[0] as { projetoId: number; responsavelId: number | null };
                const atribuidaAMim = usuario.perfil === "Membro da Equipe" && dadosDemanda.responsavelId === usuario.id;

                // Nos outros casos, quem não é Administrador precisa ter vínculo ativo com o projeto.
                if (usuario.perfil !== "Administrador" && !atribuidaAMim) {
                    const projetoId = dadosDemanda.projetoId;
                    const vinculo = await conn.execute(
                        `SELECT 1 FROM participa
                         WHERE id_projeto = :projetoId AND id_usuario = :usuarioId AND ativo = 1`,
                        { projetoId, usuarioId: usuario.id }
                    );
                    if (!vinculo.rows || vinculo.rows.length === 0) {
                        return res.status(403).json({ mensagem: "Você não participa do projeto desta demanda." });
                    }
                }

                // Lista os comentários com o nome do autor, do mais antigo para o mais novo.
                const resultado = await conn.execute(
            `SELECT c.id_comentario AS "id",
                    c.iddemanda AS "demandaId",
                    c.idusuario AS "usuarioId",
                    u.nome AS "autor",
                    c.texto AS "texto",
                    c.data_criacao AS "dataHora"
            FROM comentario c
            JOIN usuario u ON u.id_usuario = c.idusuario
            WHERE c.iddemanda = :id
            ORDER BY c.data_criacao, c.id_comentario`,
                        { id }
                );

                // Demanda sem comentários devolve uma lista vazia.
                return res.status(200).json(resultado.rows || []);
            } catch (erro) {
                // Registra o erro no terminal e responde sem expor detalhes do banco.
                console.error(erro);
                return res.status(500).json({
                    mensagem: "Erro ao buscar comentários"
                });
            } finally {
                // Devolve a conexão ao pool mesmo quando ocorre erro.
                if (conn) await conn.close();
            }
    })

    // Reunião 4: registra um comentário vinculado à demanda.
    app.post("/demandas/:id/comentarios", exigirLogin, async (req: Request, res: Response) => {
        const usuario = req.session.usuario;
        if (!usuario) {
            return res.status(401).json({ mensagem: "Faça login para comentar." });
        }

        // Lê o ID da URL e o texto enviado no corpo da requisição.
        const demandaId = lerId(String(req.params.id));
        const dados = req.body || {};
        const texto = dados.texto;

        if (demandaId === null) {
            return res.status(400).json({ mensagem: "ID da demanda inválido." });
        }

    // Recusa comentário que não seja texto ou que tenha só espaços.
    if (typeof texto !== "string" || !texto.trim()) {
        return res.status(400).json({
            mensagem: "O comentário não pode estar vazio."
        });
    }

    // Remove os espaços do começo e do fim antes de salvar.
    const textoLimpo = texto.trim();

    // O limite é medido em bytes, pois letras acentuadas ocupam mais de um.
    if (Buffer.byteLength(textoLimpo, "utf8") > 1000) {
        return res.status(400).json({
            mensagem: "O comentário é muito longo."
        });
    }

    let conn;

    try {
        conn = await getConn();

        // Só um usuário com permissão para comentar pode continuar.
        if (!ehPerfilValido(usuario.perfil) || !podeFazer(usuario.perfil, "comentar")) {
            return res.status(403).json({ mensagem: "Você não tem permissão para comentar." });
        }

        // Busca o projeto e o responsável da demanda para conferir o acesso.
        const demanda = await conn.execute(
            `SELECT idprojeto AS "projetoId", idusuario AS "responsavelId"
             FROM demanda WHERE id_demanda = :id`,
            { id: demandaId }
        );

        // Não é possível comentar em uma demanda que não existe.
        if (!demanda.rows || demanda.rows.length === 0) {
            return res.status(404).json({
                mensagem: "Demanda não encontrada."
            });
        }

        // O Membro da Equipe pode comentar na demanda atribuída a ele, mesmo fora do projeto.
        const dadosDemanda = demanda.rows[0] as { projetoId: number; responsavelId: number | null };
        const atribuidaAMim = usuario.perfil === "Membro da Equipe" && dadosDemanda.responsavelId === usuario.id;

        // Nos outros casos, quem não é Administrador precisa ter vínculo ativo com o projeto.
        if (usuario.perfil !== "Administrador" && !atribuidaAMim) {
            const projetoId = dadosDemanda.projetoId;
            const vinculo = await conn.execute(
                `SELECT 1 FROM participa
                 WHERE id_projeto = :projetoId AND id_usuario = :usuarioId AND ativo = 1`,
                { projetoId, usuarioId: usuario.id }
            );
            if (!vinculo.rows || vinculo.rows.length === 0) {
                return res.status(403).json({ mensagem: "Você não participa do projeto desta demanda." });
            }
        }

        // A demanda vem do ID na URL e o autor vem da sessão do usuário.
        await conn.execute(
            `INSERT INTO comentario (iddemanda, idusuario, texto)
             VALUES (:demandaId, :usuarioId, :texto)`,
            { demandaId, usuarioId: usuario.id, texto: textoLimpo },
            { autoCommit: true }
        );

        return res.status(201).json({
            mensagem: "Comentário criado com sucesso."
        });
    } catch (erro) {
        // Registra o erro no terminal e responde sem expor detalhes do banco.
        console.error(erro);
        return res.status(500).json({
            mensagem: "Erro ao criar comentário."
        });
    } finally {
        // Devolve a conexão ao pool mesmo quando ocorre erro.
        if (conn) await conn.close();
    }
    });

}
