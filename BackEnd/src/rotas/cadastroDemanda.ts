// Autor: Felipe Evangelista Cruz
import { Express, Request, Response } from "express";
import { getConn } from "../db";
import { buscarFeriadoNacional } from "../feriados";
import { exigirLogin } from "../autenticacao";
import { podeFazer } from "../permissoes";

// cadastra as rotas da tela de cadastro de demanda no app do servidor
export function rotasCadastroDemanda(app: Express) {

    // lista os projetos de quem está logado (o Administrador vê todos)
    app.get("/projetos", exigirLogin, async (req: Request, res: Response) => {
        const usuario = req.session.usuario;

        if (!usuario) {
            return res.status(401).json({ mensagem: "Faça login para continuar" });
        }

        let conn;

        try {
            conn = await getConn();

            // as aspas nos apelidos deixam as chaves do JSON em minúsculo (id e nome)
            let sql = `SELECT id_projeto as "id", nome as "nome" FROM Projeto`;

            // os outros perfis só veem os projetos em que participam
            if (usuario.perfil !== "Administrador") {
                sql += " WHERE id_projeto IN (SELECT id_projeto FROM participa WHERE id_usuario = :usuarioId AND ativo = 1)";
            }

            sql += " ORDER BY nome";

            const result = await conn.execute(sql, usuario.perfil !== "Administrador" ? { usuarioId: usuario.id } : {});

            return res.status(200).json(result.rows ?? []);
        } catch (erro) {
            console.error(erro);
            return res.status(500).json({ mensagem: "Erro ao buscar os projetos" });
        } finally {
            // devolve a conexão para o pool
            if (conn) await conn.close();
        }
    });

    // cadastra uma nova demanda no banco (só para quem fez login)
    app.post("/demandas", exigirLogin, async (req: Request, res: Response) => {
        // só Administrador e Líder de Projeto criam demandas
        const usuario = req.session.usuario;

        if (!usuario || !podeFazer(usuario.perfil, "criar_demanda")) {
            return res.status(403).json({ mensagem: "Você não tem permissão para criar demandas" });
        }

        // pega os dados enviados pela tela
        const { titulo, descricao, tipo, prioridade, projetoId, responsavelId, prazo } = req.body;

        // listas com os únicos valores aceitos
        const tiposValidos = ["Tarefa", "Defeito", "Melhoria", "Documentação"];
        const prioridadesValidas = ["Crítica", "Alta", "Média", "Baixa"];

        // validar campos obrigatórios
        if (!titulo || !descricao || !tipo || !prioridade || !projetoId) {
            return res.status(400).json({ mensagem: "Título, descrição, tipo, prioridade e projeto são obrigatórios" });
        }

        // título e descrição precisam ser texto
        if (typeof titulo !== "string" || typeof descricao !== "string") {
            return res.status(400).json({ mensagem: "Título e descrição precisam ser texto" });
        }

        // tira os espaços do começo e do fim antes de conferir o tamanho e gravar
        const tituloDemanda = titulo.trim();
        const descricaoDemanda = descricao.trim();

        // mesmos limites da tela de cadastro e da edição
        if (tituloDemanda.length < 2 || tituloDemanda.length > 100) {
            return res.status(400).json({ mensagem: "O título deve ter entre 2 e 100 caracteres" });
        }

        if (descricaoDemanda.length < 10 || descricaoDemanda.length > 500) {
            return res.status(400).json({ mensagem: "A descrição deve ter entre 10 e 500 caracteres" });
        }

        // o tipo precisa ser um dos valores aceitos
        if (!tiposValidos.includes(tipo)) {
            return res.status(400).json({ mensagem: "Tipo inválido. Use Tarefa, Defeito, Melhoria ou Documentação" });
        }

        // a prioridade precisa ser um dos valores aceitos
        if (!prioridadesValidas.includes(prioridade)) {
            return res.status(400).json({ mensagem: "Prioridade inválida. Use Crítica, Alta, Média ou Baixa" });
        }

        // o projeto e o responsável precisam ser números
        const idProjeto = Number(projetoId);
        const idResponsavel = responsavelId ? Number(responsavelId) : null;

        if (Number.isNaN(idProjeto)) {
            return res.status(400).json({ mensagem: "Projeto não encontrado" });
        }

        if (Number.isNaN(idResponsavel)) {
            return res.status(400).json({ mensagem: "Responsável não encontrado" });
        }

        // o prazo é opcional, mas se for informado precisa estar no formato AAAA-MM-DD e ser uma data válida
        let prazoDemanda = null;

            if (prazo) {
                const formatoCorreto = /^\d{4}-\d{2}-\d{2}$/.test(prazo);

                if (!formatoCorreto || Number.isNaN(Date.parse(prazo))) {
                    return res.status(400).json({ mensagem: "Prazo inválido. Use o formato AAAA-MM-DD" });
                }

                // o JavaScript aceita 2026-02-31 e passa para março: se a data mudar, ela não existe
                if (new Date(prazo).toISOString().slice(0, 10) !== prazo) {
                    return res.status(400).json({ mensagem: "Prazo inválido. Essa data não existe no calendário" });
                }

                // confere na API externa se o prazo cai em feriado nacional
                try {
                    const feriado = await buscarFeriadoNacional(prazo);

                    if (feriado) {
                        return res.status(400).json({ mensagem: "O prazo não pode ser feriado nacional (" + feriado + ")." });
                    }
                } catch (erro) {
                    // não conseguiu falar com a API de feriados
                    console.error(erro);
                    return res.status(503).json({ mensagem: "Não foi possível verificar se o prazo é feriado. Tente novamente em instantes." });
                }

                prazoDemanda = prazo;
        }

        let conn;

        try {
            conn = await getConn();

            // verifica se o projeto informado existe no banco
            const projeto = await conn.execute(`SELECT id_projeto FROM Projeto WHERE id_projeto = :id`, { id: idProjeto });

            if (!projeto.rows || projeto.rows.length === 0) {
                return res.status(400).json({ mensagem: "Projeto não encontrado" });
            }

            // o Líder só cria demanda nos projetos em que participa
            if (usuario.perfil !== "Administrador") {
                const vinculo = await conn.execute(
                    `SELECT id_projeto FROM participa
                     WHERE id_projeto = :projetoId AND id_usuario = :usuarioId AND ativo = 1`,
                    { projetoId: idProjeto, usuarioId: usuario.id }
                );

                if (!vinculo.rows || vinculo.rows.length === 0) {
                    return res.status(403).json({ mensagem: "Você não participa deste projeto" });
                }
            }

            // o responsável é opcional, mas se for informado precisa participar do projeto
            if (idResponsavel !== null) {
                const responsavel = await conn.execute(
                    `SELECT id_usuario FROM participa
                     WHERE id_projeto = :projetoId AND id_usuario = :usuarioId AND ativo = 1`,
                    { projetoId: idProjeto, usuarioId: idResponsavel }
                );

                if (!responsavel.rows || responsavel.rows.length === 0) {
                    return res.status(400).json({ mensagem: "O responsável precisa participar do projeto" });
                }
            }

            // grava a demanda: o status e as datas são definidos aqui, mesmo que venham na requisição
            await conn.execute(
                `INSERT INTO Demanda (titulo, descricao, tipo, prioridade, status, idProjeto, idUsuario, prazo, data_criacao, data_atualizacao)
                 VALUES (:titulo, :descricao, :tipo, :prioridade, 'Aberta', :projetoId, :responsavelId, TO_DATE(:prazo, 'YYYY-MM-DD'), SYSTIMESTAMP, SYSTIMESTAMP)`,
                { titulo: tituloDemanda, descricao: descricaoDemanda, tipo, prioridade, projetoId: idProjeto, responsavelId: idResponsavel, prazo: prazoDemanda },
                { autoCommit: true }
            );

            return res.status(201).json({ mensagem: "Demanda cadastrada com sucesso!" });
        } catch (erro) {
            console.error(erro);
            return res.status(500).json({ mensagem: "Erro ao cadastrar a demanda" });
        } finally {
            // devolve a conexão para o pool
            if (conn) await conn.close();
        }
    });
}