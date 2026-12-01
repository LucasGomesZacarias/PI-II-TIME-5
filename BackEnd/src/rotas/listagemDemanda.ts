// Autor: Lucas Gomes Zacarias - RA 26003288
import { Express, Request, Response } from "express";
import { getConn } from "../db";
import { exigirLogin } from "../autenticacao";

// cadastra a rota da tela de listagem de demandas no app do servidor
export function rotasListagemDemanda(app: Express) {

    // lista as demandas com filtros, busca textual e ordenação
    // exemplo: /demandas?status=Aberta&prioridade=Alta&busca=prazo&ordenarPor=prazo&direcao=asc
    app.get("/demandas", exigirLogin, async (req: Request, res: Response) => {
        // pega os parâmetros enviados na URL
        const { status, prioridade, tipo, responsavelId, projetoId, busca, ordenarPor, direcao } = req.query;

        // listas com os únicos valores aceitos
        const statusValidos = ["Aberta", "Em andamento", "Em revisão", "Concluída", "Cancelada"];
        const prioridadesValidas = ["Crítica", "Alta", "Média", "Baixa"];
        const tiposValidos = ["Tarefa", "Defeito", "Melhoria", "Documentação"];

        // colunas permitidas na ordenação (lista fixa para evitar SQL injection)
        // prioridade e status são ordenados pela importância, não em ordem alfabética
        const colunasOrdenacao: Record<string, string> = {
            prioridade: `CASE d.prioridade WHEN 'Crítica' THEN 1 WHEN 'Alta' THEN 2 WHEN 'Média' THEN 3 WHEN 'Baixa' THEN 4 ELSE 5 END`,
            dataCriacao: `d.data_criacao`,
            prazo: `d.prazo`,
            status: `CASE d.status WHEN 'Aberta' THEN 1 WHEN 'Em andamento' THEN 2 WHEN 'Em revisão' THEN 3 WHEN 'Concluída' THEN 4 WHEN 'Cancelada' THEN 5 ELSE 6 END`
        };

        // validar os filtros (cada um é opcional, mas se vier precisa ser válido)
        if (status !== undefined && !statusValidos.includes(String(status))) {
            return res.status(400).json({ mensagem: "Status inválido. Use Aberta, Em andamento, Em revisão, Concluída ou Cancelada" });
        }

        if (prioridade !== undefined && !prioridadesValidas.includes(String(prioridade))) {
            return res.status(400).json({ mensagem: "Prioridade inválida. Use Crítica, Alta, Média ou Baixa" });
        }

        if (tipo !== undefined && !tiposValidos.includes(String(tipo))) {
            return res.status(400).json({ mensagem: "Tipo inválido. Use Tarefa, Defeito, Melhoria ou Documentação" });
        }

        // o projeto e o responsável precisam ser números
        const idProjeto = projetoId !== undefined ? Number(projetoId) : null;
        const idResponsavel = responsavelId !== undefined ? Number(responsavelId) : null;

        if (idProjeto !== null && Number.isNaN(idProjeto)) {
            return res.status(400).json({ mensagem: "Projeto inválido. Informe o id numérico do projeto" });
        }

        if (idResponsavel !== null && Number.isNaN(idResponsavel)) {
            return res.status(400).json({ mensagem: "Responsável inválido. Informe o id numérico do responsável" });
        }

        // a ordenação precisa ser uma das colunas permitidas
        const campoOrdenacao = ordenarPor !== undefined ? String(ordenarPor) : "dataCriacao";

        if (!colunasOrdenacao[campoOrdenacao]) {
            return res.status(400).json({ mensagem: "Ordenação inválida. Use prioridade, dataCriacao, prazo ou status" });
        }

        // a direção precisa ser asc ou desc (padrão: mais recentes primeiro)
        const direcaoTexto = direcao !== undefined ? String(direcao).toLowerCase() : "desc";

        if (direcaoTexto !== "asc" && direcaoTexto !== "desc") {
            return res.status(400).json({ mensagem: "Direção inválida. Use asc ou desc" });
        }

        let conn;

        try {
            conn = await getConn();

            // se filtrou por projeto, ele precisa existir no banco
            if (idProjeto !== null) {
                const projeto = await conn.execute(`SELECT id_projeto FROM Projeto WHERE id_projeto = :id`, { id: idProjeto });

                if (!projeto.rows || projeto.rows.length === 0) {
                    return res.status(404).json({ mensagem: "Projeto não encontrado" });
                }
            }

            // se filtrou por responsável, o usuário precisa existir no banco
            if (idResponsavel !== null) {
                const responsavel = await conn.execute(`SELECT id_usuario FROM Usuario WHERE id_usuario = :id`, { id: idResponsavel });

                if (!responsavel.rows || responsavel.rows.length === 0) {
                    return res.status(404).json({ mensagem: "Responsável não encontrado" });
                }
            }

            // monta o WHERE só com os filtros que vieram na URL
            const condicoes: string[] = [];
            const binds: Record<string, string | number> = {};

            if (status !== undefined) {
                condicoes.push(`d.status = :status`);
                binds.status = String(status);
            }

            if (prioridade !== undefined) {
                condicoes.push(`d.prioridade = :prioridade`);
                binds.prioridade = String(prioridade);
            }

            if (tipo !== undefined) {
                condicoes.push(`d.tipo = :tipo`);
                binds.tipo = String(tipo);
            }

            if (idProjeto !== null) {
                condicoes.push(`d.idProjeto = :projetoId`);
                binds.projetoId = idProjeto;
            }

            if (idResponsavel !== null) {
                condicoes.push(`d.idUsuario = :responsavelId`);
                binds.responsavelId = idResponsavel;
            }

            // busca textual no título ou na descrição (sem diferenciar maiúsculas de minúsculas)
            if (busca !== undefined && String(busca).trim() !== "") {
                condicoes.push(`(UPPER(d.titulo) LIKE :busca OR UPPER(d.descricao) LIKE :busca)`);
                binds.busca = "%" + String(busca).trim().toUpperCase() + "%";
            }

            // quem está logado (a rota já passou pelo exigirLogin)
            const usuario = req.session.usuario;

            if (!usuario) {
                return res.status(401).json({ mensagem: "Faça login para continuar" });
            }

            // o Líder só vê demandas dos projetos em que participa;
            // o Membro vê essas e também as atribuídas a ele
            const meusProjetos = `d.idProjeto IN (SELECT id_projeto FROM participa WHERE id_usuario = :usuarioId AND ativo = 1)`;

            if (usuario.perfil === "Líder de Projeto") {
                condicoes.push(meusProjetos);
                binds.usuarioId = usuario.id;
            }

            if (usuario.perfil === "Membro da Equipe") {
                condicoes.push(`(${meusProjetos} OR d.idUsuario = :usuarioId)`);
                binds.usuarioId = usuario.id;
            }

            // usado para saber em quais projetos quem está logado é líder
            binds.leitorId = usuario.id;

            const where = condicoes.length > 0 ? `WHERE ${condicoes.join(" AND ")}` : "";

            // o prazo pode ser nulo, então fica por último; o id desempata para a ordem ser estável
            const ordem = `ORDER BY ${colunasOrdenacao[campoOrdenacao]} ${direcaoTexto.toUpperCase()} NULLS LAST, d.id_demanda DESC`;

            // as aspas nos apelidos deixam as chaves do JSON em minúsculo/camelCase
            const result = await conn.execute(
                `SELECT d.id_demanda AS "id",
                        d.titulo AS "titulo",
                        d.tipo AS "tipo",
                        d.prioridade AS "prioridade",
                        d.status AS "status",
                        p.nome AS "projeto",
                        u.nome AS "responsavel",
                        TO_CHAR(d.data_criacao, 'DD/MM/YYYY') AS "dataCriacao",
                        TO_CHAR(d.prazo, 'DD/MM/YYYY') AS "prazo",
                        (SELECT COUNT(*) FROM participa l
                          WHERE l.id_projeto = d.idProjeto AND l.id_usuario = :leitorId
                            AND l.papel = 'Líder' AND l.ativo = 1) AS "souLider"
                   FROM Demanda d
                   JOIN Projeto p ON p.id_projeto = d.idProjeto
                   LEFT JOIN Usuario u ON u.id_usuario = d.idUsuario
                   ${where}
                   ${ordem}`,
                binds
            );

            // classes de cor que o componente <lista-demandas> usa
            const classesPrioridade: Record<string, string> = {
                "Crítica": "critica",
                "Alta": "alta",
                "Média": "media",
                "Baixa": "baixa"
            };

            const classesStatus: Record<string, string> = {
                "Aberta": "aberta",
                "Em andamento": "andamento",
                "Em revisão": "revisao",
                "Concluída": "concluida",
                "Cancelada": "cancelada"
            };

            // monta o formato que o componente espera
            const demandas = ((result.rows ?? []) as any[]).map(linha => ({
                id: linha.id,
                codigo: "DEM-" + linha.id,
                titulo: linha.titulo,
                projeto: linha.projeto,
                tipo: linha.tipo,
                prioridade: linha.prioridade,
                classePrioridade: classesPrioridade[linha.prioridade] ?? "",
                status: linha.status,
                classeStatus: classesStatus[linha.status] ?? "",
                responsavel: linha.responsavel ?? "Não atribuído",
                dataCriacao: linha.dataCriacao,
                prazo: linha.prazo ?? "Sem prazo",
                // o botão Editar aparece para o Administrador e para o líder do projeto
                podeEditar: usuario.perfil === "Administrador" || linha.souLider > 0
            }));

            // sem resultados também é sucesso: devolve lista vazia
            return res.status(200).json(demandas);
        } catch (erro) {
            console.error(erro);
            return res.status(500).json({ mensagem: "Erro ao listar as demandas" });
        } finally {
            // devolve a conexão para o pool
            if (conn) await conn.close();
        }
    });
}