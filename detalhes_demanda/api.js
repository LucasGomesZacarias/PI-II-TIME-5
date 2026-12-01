// Autor: Augusto Henrique Marçura.
// Chamadas da tela de detalhes para o servidor do projeto.
// Endereço do servidor local usado por todas as chamadas.
const enderecoApi = "http://localhost:3000";

// Faz uma consulta (GET) e devolve os dados; se der erro, repassa a mensagem do servidor.
export async function consultarApi(caminho) {
    const resposta = await fetch(enderecoApi + caminho);
    const dados = await resposta.json();
    if (!resposta.ok) {
        throw new Error(dados.mensagem || "Erro ao consultar a API");
    }
    return dados;
}

// Devolve o usuário logado, ou null se não houver sessão ou o servidor não responder.
export async function usuarioDaSessao() {
    try {
        const resposta = await fetch(enderecoApi + "/sessao");
        if (!resposta.ok) return null;
        return await resposta.json();
    } catch {
        return null;
    }
}

// Envia um novo comentário para a demanda.
export async function enviarComentario(id, texto) {
    const resposta = await fetch(enderecoApi + "/demandas/" + encodeURIComponent(id) + "/comentarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texto: texto })
    });
    const dados = await resposta.json();
    if (!resposta.ok) {
        throw new Error(dados.mensagem || "Não foi possível enviar o comentário.");
    }
}

// Altera somente o status; o servidor confere se a mudança é permitida.
export async function atualizarStatus(caminho, status) {
    const resposta = await fetch(enderecoApi + caminho + "/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: status })
    });
    const dados = await resposta.json();
    if (!resposta.ok) {
        throw new Error(dados.mensagem || "Não foi possível atualizar o status.");
    }
}

// Busca as alterações já registradas na demanda.
export async function buscarHistorico(caminho) {
    const resposta = await fetch(enderecoApi + caminho + "/historico");
    const dados = await resposta.json();
    if (!resposta.ok) {
        throw new Error(dados.mensagem || "Não foi possível carregar o histórico.");
    }
    return dados;
}
