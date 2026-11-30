/*
  Autor: Luiz Felipe da Conceição
  Arquivo: api.js
  Responsabilidade: concentrar as chamadas da tela de Projetos para a API.

  Backend esperado:
  http://localhost:3000

  Rotas usadas por esta tela (o servidor sabe quem é pelo cookie da sessão):
  GET    /projetos/resumo
  POST   /projetos
  GET    /projetos/:id/membros
  GET    /projetos/:id/candidatos
  POST   /projetos/:id/membros
  DELETE /projetos/:id/membros/:usuarioId
*/

// endereço do servidor
const API_BASE_URL = "http://localhost:3000";

// lê o JSON da resposta e gera erro com a mensagem da API quando não deu certo
async function tratarRespostaApi(resposta) {
  const dados = await resposta.json();

  if (!resposta.ok) {
    const mensagem = dados.mensagem || "Erro ao realizar a requisição";
    const erro = new Error(mensagem);

    // a API informa qual campo errou (ex.: nome)
    erro.campo = dados.campo;
    throw erro;
  }

  return dados;
}

// faz a chamada na API (GET por padrão); se tiver corpo, envia em JSON
async function chamarApi(caminho, metodo = "GET", corpo = null) {
  const opcoes = {
    method: metodo,
    headers: {}
  };

  if (corpo) {
    opcoes.headers["Content-Type"] = "application/json";
    opcoes.body = JSON.stringify(corpo);
  }

  let resposta;

  try {
    resposta = await fetch(`${API_BASE_URL}${caminho}`, opcoes);
  } catch (erro) {
    // servidor desligado, sem rede ou sem VPN
    throw new Error("Não foi possível conectar ao servidor. Tente novamente.");
  }

  return await tratarRespostaApi(resposta);
}

// uma função para cada rota da tela de Projetos
async function listarProjetosApi() {
  return await chamarApi("/projetos/resumo");
}

async function criarProjetoApi(nome) {
  return await chamarApi("/projetos", "POST", { nome });
}

async function listarMembrosApi(idProjeto) {
  return await chamarApi(`/projetos/${idProjeto}/membros`);
}

async function listarCandidatosApi(idProjeto) {
  return await chamarApi(`/projetos/${idProjeto}/candidatos`);
}

async function adicionarMembrosApi(idProjeto, usuariosIds) {
  return await chamarApi(`/projetos/${idProjeto}/membros`, "POST", { usuariosIds });
}

async function removerMembroApi(idProjeto, usuarioId) {
  return await chamarApi(`/projetos/${idProjeto}/membros/${usuarioId}`, "DELETE");
}
