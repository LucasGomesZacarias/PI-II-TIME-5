// Autor: Augusto Henrique Marçura
// Apresenta os detalhes e trata as ações da tela.
import { consultarApi, usuarioDaSessao, enviarComentario, atualizarStatus, buscarHistorico } from "./api.js";

const id = new URLSearchParams(window.location.search).get("id");
function elemento(seletor) {
    return document.querySelector(seletor);
}

// Mostra na tela os comentários recebidos da API
function mostrarComentario(comentarios){
    const lista = elemento("#lista-comentarios");
    lista.textContent = "";

    if(comentarios.length === 0){
        lista.textContent = "Nenhum comentário até o momento";
        return;
    }

    for(const comentario of comentarios){
        const bloco = document.createElement("div");
        bloco.className = "comentario";

        const autor = document.createElement("p");
        autor.className = "autor";
        autor.textContent = comentario.autor;

        const texto = document.createElement("p");
        texto.textContent = comentario.texto;

        const data = document.createElement("p");
        data.className = "data";
        data.textContent = new Date(comentario.dataHora).toLocaleString("pt-BR");

        bloco.append(autor, texto, data);
        lista.append(bloco);
    }
}

// Mostra na tela as alterações recebidas da API
function mostrarHistorico(historico){
    const lista = elemento("#lista-historico");
    lista.textContent = "";

    if(historico.length === 0){
        lista.textContent = "Nenhuma alteração registrada";
        return;
    }

    for(const alteracao of historico){
        const bloco = document.createElement("div");
        bloco.className = "alteracao";

        const descricao = document.createElement("p");
        descricao.textContent = alteracao.autor + " alterou " + alteracao.campo + " de " + (alteracao.valorAnterior || "não definido") + " para " + (alteracao.valorNovo || "não definido") + ".";

        const data = document.createElement("p");
        data.className = "data";
        data.textContent = new Date(alteracao.dataAlteracao).toLocaleString("pt-BR");

        bloco.append(descricao, data);
        lista.append(bloco);
    }
}

// Busca os dados e permite enviar comentários pelo fluxo atual de login da equipe.
async function iniciar() {
    const aviso = elemento("#aviso-demanda");
    const formularioComentario = elemento("#formulario-comentario");
    const botaoComentario = formularioComentario.querySelector("button");
    const campoComentario = elemento("#texto-comentario");
    const mensagemComentario = elemento("#erro-comentario");
    function informarComentario(texto, tipo = "info") {
        mensagemComentario.dataset.tipo = tipo;
        mensagemComentario.textContent = texto;
    }
    const usuario = await usuarioDaSessao();
    botaoComentario.disabled = true;
    campoComentario.disabled = true;
    elemento("#botao-editar").disabled = true;
    if (usuario) {
        informarComentario("Carregando comentários...");
    } else {
        informarComentario("Faça login para comentar.");
    }

    formularioComentario.addEventListener("submit", async function (evento) {
        evento.preventDefault();
        if (!usuario) return;
        const texto = campoComentario.value.trim();
        if (!texto) {
            informarComentario("Escreva um comentário antes de enviar.", "erro");
            campoComentario.focus();
            return;
        }
        botaoComentario.disabled = true;
        try {
            await enviarComentario(id, texto);
            campoComentario.value = "";
            // Se a lista não atualizar, a mensagem informa que o comentário já foi salvo.
            try {
                const atualizados = await consultarApi(`/demandas/${encodeURIComponent(id)}/comentarios`);
                mostrarComentario(atualizados);
                informarComentario("Comentário enviado.", "sucesso");
            } catch {
                informarComentario("Comentário enviado, mas não foi possível atualizar a lista. Atualize a página.");
            }
        } catch (erro) {
            informarComentario(erro instanceof Error ? erro.message : "Não foi possível enviar o comentário.", "erro");
        } finally {
            botaoComentario.disabled = false;
        }
    });

    if (!id || !/^\d+$/.test(id) || Number(id) <= 0) {
        aviso.textContent = "Informe uma demanda válida na listagem.";
        aviso.hidden = false;
        return;
    }

    try {
        const caminho = `/demandas/${encodeURIComponent(id)}`;
        const demanda = await consultarApi(caminho);
        function data(valor) {
            if (!valor) return "Não definido";
            return new Date(valor).toLocaleDateString("pt-BR");
        }
        elemento("#codigo-demanda").textContent = `DEM-${demanda.id}`;
        elemento("#titulo-demanda").textContent = demanda.titulo;
        elemento("#status-demanda").textContent = demanda.status;
        elemento("#prioridade-demanda").textContent = demanda.prioridade;
        elemento("#tipo-demanda").textContent = demanda.tipo;
        elemento("#descricao-demanda").textContent = demanda.descricao;
        elemento("#projeto-demanda").textContent = demanda.projetoNome || demanda.projeto || "Não definido";
        elemento("#responsavel-demanda").textContent = demanda.responsavelNome || demanda.responsavel || "Não atribuído";
        elemento("#criacao-demanda").textContent = data(demanda.dataCriacao);
        elemento("#atualizacao-demanda").textContent = data(demanda.dataAtualizacao);
        elemento("#prazo-demanda").textContent = demanda.prazo
            ? demanda.prazo.split("-").reverse().join("/")
            : "Não definido";
        elemento("#detalhes").hidden = false;
        elemento("#secao-comentarios").hidden = false;
        if (usuario && usuario.perfil === "Membro da Equipe" && demanda.responsavelId === usuario.id) {
            let proximoStatus = "";
            if (demanda.status === "Aberta") proximoStatus = "Em andamento";
            if (demanda.status === "Em andamento") proximoStatus = "Em revisão";
            if (proximoStatus) {
                const opcao = document.createElement("option");
                opcao.value = proximoStatus;
                opcao.textContent = proximoStatus;
                elemento("#novo-status").append(opcao);
                elemento("#secao-status").hidden = false;
                elemento("#formulario-status").addEventListener("submit", async function (evento) {
                    evento.preventDefault();
                    const botao = elemento("#formulario-status").querySelector("button");
                    botao.disabled = true;
                    try {
                        await atualizarStatus(caminho, elemento("#novo-status").value);
                        window.location.reload();
                    } catch (erro) {
                        elemento("#mensagem-status").textContent = erro instanceof Error ? erro.message : "Não foi possível atualizar o status.";
                        botao.disabled = false;
                    }
                });
            }
        }
        if (usuario) {
            try {
                const comentarios = await consultarApi(`${caminho}/comentarios`);
                mostrarComentario(comentarios);
                campoComentario.disabled = false;
                botaoComentario.disabled = false;
                informarComentario("");
            } catch (erro) {
                informarComentario(erro instanceof Error ? erro.message : "Não foi possível carregar os comentários.", "erro");
            }
        }
        if (usuario) {
            const botaoEditar = elemento("#botao-editar");
            if (usuario.perfil === "Administrador" || usuario.perfil === "Líder de Projeto") {
                botaoEditar.disabled = false;
                botaoEditar.addEventListener("click", function () {
                    window.location.href = "/EdicaoDemanda/edicaoDemanda.html?id=" + encodeURIComponent(id);
                });
            }
            elemento("#secao-historico").hidden = false;
            try {
                const historico = await buscarHistorico(caminho);
                mostrarHistorico(historico);
            } catch (erro) {
                elemento("#lista-historico").textContent = erro instanceof Error ? erro.message : "Não foi possível carregar o histórico.";
            }
        }
    } catch (erro) {
        aviso.textContent = erro instanceof Error ? erro.message : "Não foi possível carregar a demanda.";
        aviso.hidden = false;
    }
}

iniciar();
