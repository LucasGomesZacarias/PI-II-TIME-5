//<!-- Lucas Gomes Zacarias - RA 26003288 -->
// Componente <lista-demandas>: mostra a tabela com as demandas recebidas da API.

// evita que um texto vindo da API seja interpretado como HTML
function escaparHtml(texto) {
    const trocas = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

    return String(texto).replace(/[&<>"']/g, (caractere) => trocas[caractere]);
}

export class ListaDemandas extends HTMLElement {
    constructor() {
        super();
        // cria a área própria do componente (o CSS daqui não mistura com o da página)
        this.attachShadow({ mode: 'open' });

        // começa sem demandas até a página enviar a lista
        this._demandas = [];

        // o botão Editar fica escondido até a página confirmar o perfil
        this._podeEditar = false;
    }

    // a página faz lista.podeEditar = true para Administrador e Líder; redesenha a tabela
    set podeEditar(valor) {
        this._podeEditar = valor;
        this.render();
    }

    // a página faz lista.demandas = dados; guarda a lista e redesenha a tabela
    set demandas(dados) {
        this._demandas = dados;
        this.render();
    }

    // roda quando o componente aparece na página
    connectedCallback() {
        this.render();
    }

    // monta o HTML da tabela com as demandas
    render() {

        // estilos da tabela, das etiquetas de prioridade e das cores de status
        const css = `
            * { margin: 0; padding: 0; box-sizing: border-box; font-family: Arial, Helvetica, sans-serif; }
            a { color: inherit; text-decoration: none; }
            
            .bloco { padding: 24px; background-color: #15141c; border: 1px solid #2c2a3a; border-radius: 8px; color: #edecf3; }
            .titulo-bloco { margin-bottom: 24px; }
            .subtitulo { margin-bottom: 8px; color: #9a97ac; font-size: 12px; font-weight: bold; }
            h2 { font-family: 'JetBrains Mono', monospace; font-size: 18px; }
            
            .tabela-container { width: 100%; overflow-x: auto; }
            .tabela-demandas { width: 100%; min-width: 900px; border-collapse: collapse; font-size: 14px; }
            .tabela-demandas th { padding: 10px 8px; color: #9a97ac; font-size: 12px; font-weight: normal; text-align: left; text-transform: uppercase; border-bottom: 1px solid #2c2a3a; }
            .tabela-demandas td { padding: 12px 8px; color: #edecf3; border-bottom: 1px solid #2c2a3a; }
            .tabela-demandas tbody tr:hover { background-color: #1b1923; }
            
            .titulo-demanda { color: #8566ff; font-weight: bold; }
            .titulo-demanda:hover { text-decoration: underline; }
            
            .tag { display: inline-block; padding: 4px 8px; border-radius: 12px; font-size: 11px; font-weight: bold; }
            .critica { background-color: #3a1e2a; border: 1px solid #ff5470; color: #ff5470; }
            .alta { background-color: #33261a; border: 1px solid #ff9f40; color: #ff9f40; }
            .media { background-color: #332e18; border: 1px solid #ffd166; color: #ffd166; }
            .baixa { background-color: #1c2128; border: 1px solid #8b98a8; color: #8b98a8; }
            
            .status { font-weight: bold; }
            .status.aberta { color: #4ea1ff; }
            .status.andamento { color: #f5a623; }
            .status.concluida { color: #34d399; }
            .status.revisao { color: #b3a3ff; }
            .status.cancelada { color: #8d899c; }
            
            .acoes { white-space: nowrap; }
            .btn-acao { margin-right: 10px; padding: 0; background: none; border: none; color: #8566ff; font-size: 14px; font-weight: bold; cursor: pointer; }
            .btn-acao:hover { color: #a48eff; text-decoration: underline; }

            .mensagem-vazia { text-align: center; color: #9a97ac; padding: 40px 0; font-size: 16px; }

            @media (max-width: 768px) {
                .bloco { padding: 16px; }
            }
        `;

        // sem demandas: mostra a mensagem de lista vazia
        if (!this._demandas || this._demandas.length === 0) {
            this.shadowRoot.innerHTML = `
                <style>${css}</style>
                <section class="bloco">
                    <div class="titulo-bloco">
                        <div>
                            <p class="subtitulo">Listagem Completa</p>
                            <h2>Demandas (0 resultados)</h2>
                        </div>
                    </div>
                    <div class="mensagem-vazia">
                        O usuário não possui demandas no momento.
                    </div>
                </section>
            `;
            return;
        }

        // uma linha <tr> para cada demanda, com links para detalhes e edição
        const linhasTabela = this._demandas.map(demanda => `
            <tr>
                <td>
                    <a href="/detalhes_demanda/detalhesDemandas.html?id=${escaparHtml(demanda.id)}" class="titulo-demanda">
                        ${escaparHtml(demanda.codigo)} - ${escaparHtml(demanda.titulo)}
                    </a>
                </td>
                <td>${escaparHtml(demanda.projeto)}</td>
                <td>${escaparHtml(demanda.tipo)}</td>
                <td><span class="tag ${escaparHtml(demanda.classePrioridade)}">${escaparHtml(demanda.prioridade)}</span></td>
                <td><span class="status ${escaparHtml(demanda.classeStatus)}">${escaparHtml(demanda.status)}</span></td>
                <td>${escaparHtml(demanda.responsavel)}</td>
                <td>${escaparHtml(demanda.dataCriacao)}</td>
                <td>${escaparHtml(demanda.prazo)}</td>
                <td class="acoes">
                    <a href="/detalhes_demanda/detalhesDemandas.html?id=${escaparHtml(demanda.id)}">
                        <button class="btn-acao" type="button">Detalhes</button>
                    </a>
                    ${this._podeEditar ? `
                    <a href="/EdicaoDemanda/edicaoDemanda.html?id=${escaparHtml(demanda.id)}">
                        <button class="btn-acao" type="button">Editar</button>
                    </a>` : ''}
                </td>
            </tr>
        `).join('');

        // coloca o título com a quantidade e a tabela completa no componente
        this.shadowRoot.innerHTML = `
            <style>${css}</style>
            <section class="bloco">
                <div class="titulo-bloco">
                    <div>
                        <p class="subtitulo">Listagem Completa</p>
                        <h2>Demandas (${this._demandas.length} resultados)</h2>
                    </div>
                </div>
                <div class="tabela-container">
                    <table class="tabela-demandas">
                        <thead>
                            <tr>
                                <th>Título da Demanda</th>
                                <th>Projeto</th>
                                <th>Tipo</th>
                                <th>Prioridade</th>
                                <th>Status</th>
                                <th>Responsável</th>
                                <th>Data Criação</th>
                                <th>Prazo (Fim)</th>
                                <th>Ações</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${linhasTabela}
                        </tbody>
                    </table>
                </div>
            </section>
        `;
    }
}