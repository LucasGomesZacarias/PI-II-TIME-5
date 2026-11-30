// Autor: Augusto Henrique Marçura. Edição e histórico no servidor da equipe.
import { Express } from "express";
import { Connection } from "oracledb";
import { getConn } from "../db";
import { buscarUsuarioLogado } from "../autenticacao";
import { ehPerfilValido, ehStatusValido, podeFazer, validarTransicao, Status } from "../permissoes";
import { buscarFeriadoNacional } from "../feriados";


// Valida os dados e prepara o histórico antes de salvar.
export interface DemandaEditavel {
    titulo: string; descricao: string; tipo: string; prioridade: string; projetoId: number;
    responsavelId: number | null; prazo: string | null; status: string;
}
export interface Alteracao {
    campo: keyof DemandaEditavel;
    anterior: string | number | null;
    novo: string | number | null;
    usuarioId: number;
}
export interface DependenciasEdicao {
    projetoExiste(id: number): Promise<boolean>;
    usuarioExiste(id: number): Promise<boolean>;
    feriadoNacional(data: string): Promise<string | null>;
}
export class ErroEdicao extends Error {
    status: number;

    constructor(status: number, mensagem: string) {
        super(mensagem);
        this.status = status;
    }
}
const transicoes: Record<string, string[]> = {
    "Aberta": ["Aberta", "Em andamento", "Cancelada"],
    "Em andamento": ["Em andamento", "Em revisão", "Cancelada"],
    "Em revisão": ["Em revisão", "Em andamento", "Concluída", "Cancelada"],
    "Concluída": ["Concluída"], "Cancelada": ["Cancelada"]
};
const campos = ["titulo", "descricao", "tipo", "prioridade", "projetoId", "responsavelId", "prazo", "status"] as const;
function dataValida(valor: string): boolean {
    return /^\d{4}-\d{2}-\d{2}$/.test(valor) && !Number.isNaN(Date.parse(valor)) && new Date(valor).toISOString().slice(0, 10) === valor;
}

// Calcula a alteração sem gravar nada; o chamador deve salvar dados e histórico atomicamente.
export async function prepararEdicao(atual: DemandaEditavel, entrada: DemandaEditavel, usuarioId: number, deps: DependenciasEdicao): Promise<{ demanda: DemandaEditavel; historico: Alteracao[] }> {
    if (!Number.isSafeInteger(usuarioId) || usuarioId <= 0) {
        throw new ErroEdicao(401, "Usuário autenticado necessário.");
    }
    if (!entrada || typeof entrada.titulo !== "string" || entrada.titulo.trim().length < 2 || entrada.titulo.trim().length > 100 ||
        typeof entrada.descricao !== "string" || entrada.descricao.trim().length < 10 || entrada.descricao.trim().length > 500) {
        throw new ErroEdicao(400, "Confira o título e a descrição.");
    }
    const tipos = ["Tarefa", "Defeito", "Melhoria", "Documentação"];
    const prioridades = ["Crítica", "Alta", "Média", "Baixa"];
    if (!tipos.includes(entrada.tipo) || !prioridades.includes(entrada.prioridade)) {
        throw new ErroEdicao(400, "Tipo ou prioridade inválidos.");
    }
    const proximosStatus = transicoes[atual.status];
    if (!proximosStatus || !proximosStatus.includes(entrada.status)) {
        throw new ErroEdicao(400, "Transição de status não permitida.");
    }
    if (!Number.isSafeInteger(entrada.projetoId) || entrada.projetoId <= 0 || !(await deps.projetoExiste(entrada.projetoId))) {
        throw new ErroEdicao(400, "Projeto não encontrado.");
    }
    if (entrada.responsavelId !== null) {
        if (!Number.isSafeInteger(entrada.responsavelId) || entrada.responsavelId <= 0 || !(await deps.usuarioExiste(entrada.responsavelId))) {
            throw new ErroEdicao(400, "Responsável não encontrado.");
        }
    }
    if (entrada.prazo !== null && entrada.prazo !== atual.prazo) {
        if (typeof entrada.prazo !== "string" || !dataValida(entrada.prazo)) {
            throw new ErroEdicao(400, "Prazo inválido.");
        }
        // Um prazo já salvo não depende de nova consulta para editar os demais campos.
        let feriado: string | null;
        try {
            feriado = await deps.feriadoNacional(entrada.prazo);
        } catch {
            throw new ErroEdicao(503, "Não foi possível verificar os feriados nacionais.");
        }
        if (feriado) {
            throw new ErroEdicao(400, "Prazo cai em feriado nacional: " + feriado + ".");
        }
    }
    // Devolve somente os campos editáveis, mesmo se o JSON contiver propriedades extras.
    const demanda: DemandaEditavel = {
        titulo: entrada.titulo.trim(),
        descricao: entrada.descricao.trim(),
        tipo: entrada.tipo,
        prioridade: entrada.prioridade,
        projetoId: entrada.projetoId,
        responsavelId: entrada.responsavelId,
        prazo: entrada.prazo,
        status: entrada.status
    };
    // Compara cada campo e guarda no histórico apenas os que mudaram.
    const historico: Alteracao[] = [];
    for (const campo of campos) {
        if (atual[campo] !== demanda[campo]) {
            historico.push({
                campo: campo,
                anterior: atual[campo],
                novo: demanda[campo],
                usuarioId: usuarioId
            });
        }
    }
    return { demanda, historico };
}

async function participa(conn: Connection, projetoId: number, usuarioId: number): Promise<boolean> {
    const resultado = await conn.execute(
        "SELECT 1 FROM participa WHERE id_projeto = :projetoId AND id_usuario = :usuarioId AND ativo = 1",
        { projetoId, usuarioId }
    );
    return !!resultado.rows && resultado.rows.length > 0;
}

export function rotasEdicaoReal(app: Express) {
    // Atualiza somente o status; membros não podem alterar os demais campos.
    app.patch("/demandas/:id/status", async function (req, res) {
        const id = Number(req.params.id);
        const novoStatus = req.body && req.body.status;
        if (!/^\d+$/.test(req.params.id) || !Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({ mensagem: "ID inválido." });
        }
        if (typeof novoStatus !== "string" || !ehStatusValido(novoStatus)) {
            return res.status(400).json({ mensagem: "Status inválido." });
        }
        let conn;
        try {
            conn = await getConn();
            const usuario = await buscarUsuarioLogado(conn, req);
            if (!usuario) return res.status(401).json({ mensagem: "Faça login para alterar o status." });
            if (!ehPerfilValido(usuario.perfil)) return res.status(403).json({ mensagem: "Perfil inválido." });
            const resultado = await conn.execute(
                `SELECT idprojeto AS "projetoId", idusuario AS "responsavelId", status AS "status"
                 FROM demanda WHERE id_demanda = :id FOR UPDATE`, { id }
            );
            if (!resultado.rows || resultado.rows.length === 0) return res.status(404).json({ mensagem: "Demanda não encontrada." });
            const demanda = resultado.rows[0] as { projetoId: number; responsavelId: number | null; status: Status };
            if (!ehStatusValido(demanda.status)) return res.status(400).json({ mensagem: "Status atual inválido." });
            const vinculado = usuario.perfil === "Administrador" || await participa(conn, demanda.projetoId, usuario.id);
            if (!vinculado) return res.status(403).json({ mensagem: "Você não participa deste projeto." });
            const regra = validarTransicao(usuario.perfil, demanda.status, novoStatus as Status, {
                vinculadoAoProjeto: vinculado,
                atribuidaAoUsuario: demanda.responsavelId === usuario.id
            });
            if (!regra.permitido) return res.status(403).json({ mensagem: regra.motivo });
            await conn.execute('UPDATE demanda SET status = :status, data_atualizacao = SYSTIMESTAMP WHERE id_demanda = :id', { status: novoStatus, id });
            await conn.execute(
                `INSERT INTO historico_demanda (idusuario, iddemanda, tipo_alteracao, valor_anterior, valor_novo)
                 VALUES (:usuarioId, :demandaId, 'status', :anterior, :novo)`,
                { usuarioId: usuario.id, demandaId: id, anterior: demanda.status, novo: novoStatus }
            );
            await conn.commit();
            return res.status(200).json({ mensagem: "Status atualizado com sucesso." });
        } catch (erro) {
            if (conn) await conn.rollback();
            console.error(erro);
            return res.status(500).json({ mensagem: "Erro ao atualizar o status." });
        } finally {
            if (conn) await conn.close();
        }
    });
    app.get("/demandas/:id/historico", async function (req, res) {
        const id = Number(req.params.id);
        if (!/^\d+$/.test(req.params.id) || !Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({ mensagem: "ID inválido." });
        }
        let conn;
        try {
            conn = await getConn();
            const usuario = await buscarUsuarioLogado(conn, req);
            if (!usuario) return res.status(401).json({ mensagem: "Faça login para ver o histórico." });
            if (!ehPerfilValido(usuario.perfil) || !podeFazer(usuario.perfil, "ver_historico")) {
                return res.status(403).json({ mensagem: "Você não tem permissão para ver o histórico." });
            }
            const resultado = await conn.execute('SELECT idprojeto AS "projetoId" FROM demanda WHERE id_demanda = :id', { id });
            if (!resultado.rows || resultado.rows.length === 0) return res.status(404).json({ mensagem: "Demanda não encontrada." });
            const demanda = resultado.rows[0] as { projetoId: number };
            if (usuario.perfil !== "Administrador" && !(await participa(conn, demanda.projetoId, usuario.id))) {
                return res.status(403).json({ mensagem: "Você não participa deste projeto." });
            }
            const historico = await conn.execute(
                `SELECT h.tipo_alteracao AS "campo", h.valor_anterior AS "valorAnterior", h.valor_novo AS "valorNovo",
                        h.data_hora AS "dataAlteracao", u.nome AS "autor"
                 FROM historico_demanda h JOIN usuario u ON u.id_usuario = h.idusuario
                 WHERE h.iddemanda = :id ORDER BY h.data_hora, h.id_historico`, { id }
            );
            return res.status(200).json(historico.rows || []);
        } catch (erro) {
            console.error(erro);
            return res.status(500).json({ mensagem: "Erro ao buscar histórico." });
        } finally {
            if (conn) await conn.close();
        }
    });

    app.put("/demandas/:id", async function (req, res) {
        const id = Number(req.params.id);
        const mensagemConflito = "A demanda foi alterada desde que você abriu a edição. Recarregue a página e confira os dados antes de salvar novamente.";
        if (!/^\d+$/.test(req.params.id) || !Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({ mensagem: "ID inválido." });
        }
        let conn;
        try {
            conn = await getConn();
            const usuario = await buscarUsuarioLogado(conn, req);
            if (!usuario) return res.status(401).json({ mensagem: "Faça login para editar." });
            if (!ehPerfilValido(usuario.perfil) || !podeFazer(usuario.perfil, "editar_demanda")) {
                return res.status(403).json({ mensagem: "Você não tem permissão para editar demandas." });
            }
            const resultado = await conn.execute(
                `SELECT titulo AS "titulo", descricao AS "descricao", tipo AS "tipo", prioridade AS "prioridade",
                        idprojeto AS "projetoId", idusuario AS "responsavelId", TO_CHAR(prazo, 'YYYY-MM-DD') AS "prazo",
                        status AS "status", TO_CHAR(data_atualizacao, 'YYYYMMDDHH24MISSFF9') AS "versaoEdicao"
                 FROM demanda WHERE id_demanda = :id`, { id }
            );
            if (!resultado.rows || resultado.rows.length === 0) return res.status(404).json({ mensagem: "Demanda não encontrada." });
            const atual = resultado.rows[0] as DemandaEditavel & { versaoEdicao: string };
            const vinculado = usuario.perfil === "Administrador" || await participa(conn, atual.projetoId, usuario.id);
            if (!vinculado) return res.status(403).json({ mensagem: "Você não participa deste projeto." });
            const entrada = req.body as (DemandaEditavel & { versaoEdicao?: unknown }) | undefined;
            if (!entrada || typeof entrada.versaoEdicao !== "string" || !entrada.versaoEdicao) {
                return res.status(400).json({ mensagem: "Recarregue a página para obter a versão atual da demanda." });
            }
            const versaoEdicao = entrada.versaoEdicao;
            if (versaoEdicao !== atual.versaoEdicao) {
                return res.status(409).json({ mensagem: mensagemConflito });
            }
            const preparado = await prepararEdicao(atual, entrada, usuario.id, {
                projetoExiste: async function (projetoId) {
                    const r = await conn!.execute('SELECT id_projeto FROM projeto WHERE id_projeto = :id', { id: projetoId });
                    return !!r.rows && r.rows.length > 0;
                },
                usuarioExiste: async function (usuarioId) {
                    const r = await conn!.execute('SELECT id_usuario FROM usuario WHERE id_usuario = :id', { id: usuarioId });
                    return !!r.rows && r.rows.length > 0;
                },
                feriadoNacional: buscarFeriadoNacional
            });
            if (usuario.perfil !== "Administrador" && preparado.demanda.projetoId !== atual.projetoId &&
                !(await participa(conn, preparado.demanda.projetoId, usuario.id))) {
                return res.status(403).json({ mensagem: "Você não participa do projeto escolhido." });
            }
            if (atual.status !== preparado.demanda.status) {
                const transicao = validarTransicao(usuario.perfil, atual.status as Status, preparado.demanda.status as Status, { vinculadoAoProjeto: vinculado });
                if (!transicao.permitido) return res.status(403).json({ mensagem: transicao.motivo });
            }
            // O histórico guarda o texto inteiro, incluindo caracteres acentuados.
            for (const alteracao of preparado.historico) {
                const anterior = alteracao.anterior === null ? "" : String(alteracao.anterior);
                const novo = alteracao.novo === null ? "" : String(alteracao.novo);
                if (Buffer.byteLength(anterior, "utf8") > 2000 || Buffer.byteLength(novo, "utf8") > 2000) {
                    return res.status(400).json({ mensagem: "A alteração é longa demais para o histórico do banco." });
                }
            }
            if (preparado.historico.length === 0) return res.status(200).json({ mensagem: "Nenhum dado foi alterado.", alterada: false });
            const d = preparado.demanda;
            // Confere a versão também na gravação, pois outra edição pode ter sido salva após a leitura.
            const atualizacao = await conn.execute(
                `UPDATE demanda SET titulo = :titulo, descricao = :descricao, tipo = :tipo, prioridade = :prioridade,
                 idprojeto = :projetoId, idusuario = :responsavelId, prazo = TO_DATE(:prazo, 'YYYY-MM-DD'),
                 status = :status, data_atualizacao = SYSTIMESTAMP
                 WHERE id_demanda = :id AND TO_CHAR(data_atualizacao, 'YYYYMMDDHH24MISSFF9') = :versaoEdicao`,
                { titulo: d.titulo, descricao: d.descricao, tipo: d.tipo, prioridade: d.prioridade,
                  projetoId: d.projetoId, responsavelId: d.responsavelId, prazo: d.prazo, status: d.status, id: id, versaoEdicao }
            );
            if (atualizacao.rowsAffected !== 1) {
                return res.status(409).json({ mensagem: mensagemConflito });
            }
            for (const alteracao of preparado.historico) {
                await conn.execute(
                    `INSERT INTO historico_demanda (idusuario, iddemanda, tipo_alteracao, valor_anterior, valor_novo)
                     VALUES (:usuarioId, :demandaId, :campo, :anterior, :novo)`,
                    { usuarioId: usuario.id, demandaId: id, campo: alteracao.campo,
                      anterior: alteracao.anterior === null ? null : String(alteracao.anterior),
                      novo: alteracao.novo === null ? null : String(alteracao.novo) }
                );
            }
            await conn.commit();
            return res.status(200).json({ mensagem: "Demanda atualizada com sucesso.", alterada: true });
        } catch (erro) {
            if (conn) await conn.rollback();
            if (erro instanceof ErroEdicao) return res.status(erro.status).json({ mensagem: erro.message });
            console.error(erro);
            return res.status(500).json({ mensagem: "Erro ao editar a demanda." });
        } finally {
            if (conn) await conn.close();
        }
    });
}
