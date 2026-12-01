// Autor: Luiz Felipe da Conceição
import { Request, Response, NextFunction } from "express";
import { Connection } from "oracledb";
import { Perfil } from "./permissoes";

export interface UsuarioLogado {
    id: number;
    nome: string;
    email: string;
    perfil: Perfil;
}

// Ensina ao TypeScript qual informação adicional guardaremos na sessão.
declare module "express-session" {
    interface SessionData {
        usuario?: UsuarioLogado;
    }
}

// barra a rota se a pessoa não fez login
export function exigirLogin(req: Request, res: Response, next: NextFunction) {
    if (!req.session.usuario) {
        return res.status(401).json({ mensagem: "Faça login para continuar" });
    }
    return next(); // Libera a próxima função da rota.
}

// o que a pessoa é naquele projeto: só o papel de Líder dá poderes de líder
export async function perfilNoProjeto(conn: Connection, usuario: UsuarioLogado, projetoId: number): Promise<Perfil> {
    if (usuario.perfil === "Administrador") {
        return "Administrador";
    }

    const vinculo = await conn.execute(
        `SELECT id_projeto FROM participa
         WHERE id_projeto = :projetoId AND id_usuario = :usuarioId AND papel = 'Líder' AND ativo = 1`,
        { projetoId, usuarioId: usuario.id }
    );

    if ((vinculo.rows ?? []).length > 0) {
        return "Líder de Projeto";
    }

    return "Membro da Equipe";
}
