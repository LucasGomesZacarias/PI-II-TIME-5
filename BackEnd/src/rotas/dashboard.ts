// BackEnd/src/rotas/dashboard.ts
// Autor: Gabriel Grigoletto Ribas

import { Express, Request, Response } from "express";
import { getConn } from "../db";
import { exigirLogin } from "../autenticacao";

// Representa cada linha retornada pelas consultas de contagem.
type LinhaContagem = {
  chave: string;
  quantidade: number;
};

// Cria o objeto de contagens e mantém categorias sem demandas com valor zero.
function criarContagens(valores: string[], linhas: LinhaContagem[]) {
  const contagens: Record<string, number> = {};

  valores.forEach(function (valor) {
    contagens[valor] = 0;
  });

  linhas.forEach(function (linha) {
    contagens[linha.chave] = Number(linha.quantidade);
  });

  return contagens;
}

// Registra as rotas relacionadas ao dashboard.
export function rotasDashboard(app: Express) {
  // Retorna todos os dados necessários para montar o dashboard (só para quem fez login).
  app.get("/dashboard", exigirLogin, async (req: Request, res: Response) => {
    const usuario = req.session.usuario;

    if (!usuario) {
      return res.status(401).json({ mensagem: "Faça login para continuar" });
    }

    // O Administrador vê todas as demandas; o Líder só as dos projetos em que participa;
    // o Membro vê as dos projetos em que participa e também as atribuídas a ele.
    let ondeProjeto = "";
    let eProjeto = "";
    let binds = {};

    if (usuario.perfil !== "Administrador") {
      let filtro = `d.idProjeto IN (SELECT id_projeto FROM participa WHERE id_usuario = :usuarioId AND ativo = 1)`;

      // Os parênteses mantêm o OR junto quando o filtro vem depois de um AND.
      if (usuario.perfil === "Membro da Equipe") {
        filtro = `(${filtro} OR d.idUsuario = :usuarioId)`;
      }

      ondeProjeto = `WHERE ${filtro}`;
      eProjeto = `AND ${filtro}`;
      binds = { usuarioId: usuario.id };
    }

    let conn;

    try {
      // Abre conexão com o banco de dados.
      conn = await getConn();

      // Executa as consultas do dashboard ao mesmo tempo.
      const [
        totalResult,
        statusResult,
        prioridadeResult,
        tipoResult,
        criticasResult,
        proximasDoPrazoResult,
        todasResult,
      ] = await Promise.all([
        // Total geral de demandas cadastradas.
        conn.execute(`
          SELECT COUNT(*) AS "total"
          FROM Demanda d
          ${ondeProjeto}
        `, binds),

        // Quantidade de demandas para cada status.
        conn.execute(`
          SELECT d.status AS "chave", COUNT(*) AS "quantidade"
          FROM Demanda d
          ${ondeProjeto}
          GROUP BY d.status
        `, binds),

        // Quantidade de demandas para cada prioridade.
        conn.execute(`
          SELECT d.prioridade AS "chave", COUNT(*) AS "quantidade"
          FROM Demanda d
          ${ondeProjeto}
          GROUP BY d.prioridade
        `, binds),

        // Quantidade de demandas para cada tipo.
        conn.execute(`
          SELECT d.tipo AS "chave", COUNT(*) AS "quantidade"
          FROM Demanda d
          ${ondeProjeto}
          GROUP BY d.tipo
        `, binds),

        // Demandas críticas que ainda não foram concluídas ou canceladas.
        conn.execute(`
          SELECT
            d.id_demanda AS "id",
            d.titulo AS "titulo",
            d.tipo AS "tipo",
            d.prioridade AS "prioridade",
            d.status AS "status",
            TO_CHAR(d.prazo, 'YYYY-MM-DD') AS "prazo",
            p.nome AS "projeto",
            u.nome AS "responsavel"
          FROM Demanda d
          JOIN Projeto p ON p.id_projeto = d.idProjeto
          LEFT JOIN Usuario u ON u.id_usuario = d.idUsuario
          WHERE d.prioridade = 'Crítica'
            AND d.status IN ('Aberta', 'Em andamento', 'Em revisão')
            ${eProjeto}
          ORDER BY d.prazo NULLS LAST, d.id_demanda
        `, binds),

        // Demandas em aberto cujo prazo acontece entre hoje e os próximos 7 dias.
        conn.execute(`
          SELECT
            d.id_demanda AS "id",
            d.titulo AS "titulo",
            d.tipo AS "tipo",
            d.prioridade AS "prioridade",
            d.status AS "status",
            TO_CHAR(d.prazo, 'YYYY-MM-DD') AS "prazo",
            p.nome AS "projeto",
            u.nome AS "responsavel"
          FROM Demanda d
          JOIN Projeto p ON p.id_projeto = d.idProjeto
          LEFT JOIN Usuario u ON u.id_usuario = d.idUsuario
          WHERE d.status IN ('Aberta', 'Em andamento', 'Em revisão')
            AND d.prazo >= TRUNC(SYSDATE)
            AND d.prazo < TRUNC(SYSDATE) + 8
            ${eProjeto}
          ORDER BY d.prazo, d.id_demanda
        `, binds),

        // Todas as demandas, com o prazo mais próximo primeiro (sem prazo por último).
        conn.execute(`
          SELECT
            d.id_demanda AS "id",
            d.titulo AS "titulo",
            d.tipo AS "tipo",
            d.prioridade AS "prioridade",
            d.status AS "status",
            TO_CHAR(d.prazo, 'YYYY-MM-DD') AS "prazo"
          FROM Demanda d
          ${ondeProjeto}
          ORDER BY d.prazo NULLS LAST, d.id_demanda
        `, binds),
      ]);

      // Obtém o total retornado pelo banco.
      const totalDemandas = Number(
        (totalResult.rows?.[0] as { total: number } | undefined)?.total ?? 0
      );

      // Organiza as contagens em objetos para facilitar o uso no frontend.
      const porStatus = criarContagens(
        ["Aberta", "Em andamento", "Em revisão", "Concluída", "Cancelada"],
        (statusResult.rows ?? []) as LinhaContagem[]
      );

      const porPrioridade = criarContagens(
        ["Crítica", "Alta", "Média", "Baixa"],
        (prioridadeResult.rows ?? []) as LinhaContagem[]
      );

      const porTipo = criarContagens(
        ["Tarefa", "Defeito", "Melhoria", "Documentação"],
        (tipoResult.rows ?? []) as LinhaContagem[]
      );

      // Monta as colunas: quantas críticas cada status tem e as 3 demandas de prazo mais próximo.
      const colunas: Record<string, { criticas: number; demandas: any[] }> = {};

      ["Aberta", "Em andamento", "Em revisão", "Concluída", "Cancelada"].forEach(function (status) {
        colunas[status] = { criticas: 0, demandas: [] };
      });

      (todasResult.rows ?? []).forEach(function (demanda: any) {
        const coluna = colunas[demanda.status];

        // só conta as críticas em aberto (Concluída e Cancelada não entram)
        if (demanda.prioridade === "Crítica" && demanda.status !== "Concluída" && demanda.status !== "Cancelada") {
          coluna.criticas++;
        }

        if (coluna.demandas.length < 3) {
          coluna.demandas.push(demanda);
        }
      });

      // Envia todos os dados do dashboard em formato JSON.
      return res.status(200).json({
        criterios: {
          emAberto:
            "Demandas com status Aberta, Em andamento ou Em revisão.",
          proximasDoPrazo:
            "Demandas em aberto com prazo entre hoje e os próximos 7 dias.",
        },
        totalDemandas,
        porStatus,
        porPrioridade,
        porTipo,
        colunas,
        demandasCriticasEmAberto: criticasResult.rows ?? [],
        demandasProximasDoPrazo: proximasDoPrazoResult.rows ?? [],
      });
    } catch (erro) {
      // Retorna erro caso ocorra um problema ao buscar os dados.
      console.error("Erro ao buscar dados do dashboard:", erro);

      return res.status(500).json({
        mensagem: "Não foi possível carregar os dados do dashboard.",
      });
    } finally {
      // Fecha a conexão com o banco após finalizar as consultas.
      if (conn) {
        await conn.close();
      }
    }
  });
}