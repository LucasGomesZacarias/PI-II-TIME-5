// Autor: Felipe Evangelista Cruz
// Gera o hash (senha embaralhada) de uma senha digitada no terminal,
// para colocar na coluna senha da tabela Usuario.

import bcrypt from "bcryptjs";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

// Pede uma senha no terminal e mostra o hash dela.
async function gerarHash() {
    // leitor que pergunta e lê o que foi digitado no terminal
    const leitor = createInterface({ input: stdin, output: stdout });
    try {
        // Use somente senhas fictícias na demonstração em sala.
        const senha = await leitor.question("Senha de exemplo (visível ao digitar): ");
        if (!senha || bcrypt.truncates(senha)) {
            throw new Error("Informe uma senha com até 72 bytes em UTF-8.");
        }
        // 12 é o custo: quanto maior, mais difícil de quebrar o hash
        const hash = await bcrypt.hash(senha, 12);
        console.log("Hash para a coluna senha_hash:");
        console.log(hash);
    } finally {
        leitor.close();
    }
}

gerarHash().catch((erro) => {
    console.error(erro.message);
    process.exitCode = 1;
});
