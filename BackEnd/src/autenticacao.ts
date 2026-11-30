// Autor: Luiz Felipe da Conceição
import { Request, Response, NextFunction } from "express";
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
