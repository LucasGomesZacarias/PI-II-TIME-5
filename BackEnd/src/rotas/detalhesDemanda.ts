// Autor: Augusto Henrique Marçura

import { Express } from "express";
import { rotasEdicaoReal } from "./edicaoReal";
import { getConn } from "../db";
import { buscarUsuarioLogado } from "../autenticacao";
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
    rotasEdicaoReal(app);

    // Reunião 4: busca uma demanda pelo identificador.
    app.get("/demandas/:id", async function (req, res) {
        const id = lerId(req.params.id);

        if (id === null) {
            return res.status(400).json({ mensagem: "ID inválido"});
        }

        // Consulta os dados no Oracle e confere o acesso ao projeto.
        let conn;

        try {
            conn = await getConn();
            const usuario = await buscarUsuarioLogado(conn, req);
            if (!usuario) {
                return res.status(401).json({ mensagem: "Faça login para ver a demanda." });
            }
            if (!ehPerfilValido(usuario.perfil)) {
                return res.status(403).json({ mensagem: "Você não tem permissão para ver a demanda." });
            }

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
                d.data_atualizacao AS "dataAtualizacao",
                TO_CHAR(d.data_atualizacao, 'YYYYMMDDHH24MISSFF9') AS "versaoEdicao"
        FROM demanda d
        JOIN projeto p ON p.id_projeto = d.idprojeto
        LEFT JOIN usuario u ON u.id_usuario = d.idusuario
        WHERE d.id_demanda = :id`,
            { id }
            );

            if (!resultado.rows || resultado.rows.length === 0) {
                return res.status(404).json({ mensagem: "Demanda não encontrada" });
            }

            const demanda = resultado.rows[0] as { projetoId: number };
            if (usuario.perfil !== "Administrador") {
                const vinculo = await conn.execute(
                    `SELECT 1 FROM participa
                     WHERE id_projeto = :projetoId AND id_usuario = :usuarioId AND ativo = 1`,
                    { projetoId: demanda.projetoId, usuarioId: usuario.id }
                );
                if (!vinculo.rows || vinculo.rows.length === 0) {
                    return res.status(403).json({ mensagem: "Você não participa do projeto desta demanda." });
                }
            }

            return res.status(200).json(demanda);
        } catch (erro) {
            console.error(erro);
            return res.status(500).json({ mensagem: "Erro ao buscar a demanda "});
        } finally {
            if (conn) await conn.close();
        }
    });

    // Reunião 4: lista os comentários da demanda.
    app.get("/demandas/:id/comentarios", async function (req, res) {
        const id = lerId(req.params.id);

        if (id === null) {
            return res.status(400).json({ mensagem: "ID inválido"});
        }

            let conn;

            try {
                conn = await getConn();

                // A leitura segue as mesmas regras de acesso ao projeto usadas no envio.
                const usuario = await buscarUsuarioLogado(conn, req);
                if (!usuario) {
                    return res.status(401).json({ mensagem: "Faça login para ver os comentários." });
                }
                if (!ehPerfilValido(usuario.perfil) || !podeFazer(usuario.perfil, "comentar")) {
                    return res.status(403).json({ mensagem: "Você não tem permissão para ver os comentários." });
                }

                const demanda = await conn.execute(
                    `SELECT idprojeto AS "projetoId" FROM demanda WHERE id_demanda = :id`,
                    { id }
                );

                if (!demanda.rows || demanda.rows.length === 0) {
                    return res.status(404).json({
                        mensagem: "Demanda não encontrada"
                    });
                }

                if (usuario.perfil !== "Administrador") {
                    const projetoId = (demanda.rows[0] as { projetoId: number }).projetoId;
                    const vinculo = await conn.execute(
                        `SELECT 1 FROM participa
                         WHERE id_projeto = :projetoId AND id_usuario = :usuarioId AND ativo = 1`,
                        { projetoId, usuarioId: usuario.id }
                    );
                    if (!vinculo.rows || vinculo.rows.length === 0) {
                        return res.status(403).json({ mensagem: "Você não participa do projeto desta demanda." });
                    }
                }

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

                return res.status(200).json(resultado.rows || []);
            } catch (erro) {
                console.error(erro);
                return res.status(500).json({
                    mensagem: "Erro ao buscar comentários"
                });
            } finally {
                if (conn) await conn.close();
            }
    })

    // Reunião 4: registra um comentário vinculado à demanda.
    app.post("/demandas/:id/comentarios", async function (req, res) {
        const demandaId = lerId(req.params.id);
        const dados = req.body || {};
        const texto = dados.texto;

        if (demandaId === null) {
            return res.status(400).json({ mensagem: "ID da demanda inválido." });
        }

    if (typeof texto !== "string" || !texto.trim()) {
        return res.status(400).json({
            mensagem: "O comentário não pode estar vazio."
        });
    }

    const textoLimpo = texto.trim();

    if (Buffer.byteLength(textoLimpo, "utf8") > 1000) {
        return res.status(400).json({
            mensagem: "O comentário é muito longo."
        });
    }

    let conn;

    try {
        conn = await getConn();

        const usuario = await buscarUsuarioLogado(conn, req);
        if (!usuario) {
            return res.status(401).json({ mensagem: "Faça login para comentar." });
        }
        if (!ehPerfilValido(usuario.perfil) || !podeFazer(usuario.perfil, "comentar")) {
            return res.status(403).json({ mensagem: "Você não tem permissão para comentar." });
        }

        const demanda = await conn.execute(
            `SELECT idprojeto AS "projetoId" FROM demanda WHERE id_demanda = :id`,
            { id: demandaId }
        );

        if (!demanda.rows || demanda.rows.length === 0) {
            return res.status(404).json({
                mensagem: "Demanda não encontrada."
            });
        }

        if (usuario.perfil !== "Administrador") {
            const projetoId = (demanda.rows[0] as { projetoId: number }).projetoId;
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
        console.error(erro);
        return res.status(500).json({
            mensagem: "Erro ao criar comentário."
        });
    } finally {
        if (conn) await conn.close();
    }
    });

}
