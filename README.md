# PI-II-Time-5

## Integrantes

* Augusto Henrique Marçura
* Felipe Evangelista Cruz
* Gabriel Grigoletto Ribas
* Lucas Gomes Zacarias
* Luiz Felipe da Conceição

## Curso

Engenharia De Software

## Componente Curricular

Projeto Integrador II

## Semestre / Ano

2º Semestre / 2026

## Professora Orientadora

RENATA ANTONIA TADEU ARANTES

## Detalhes, comentários e edição

As telas usam o servidor em `http://localhost:3000` e a sessão do usuário para consultar e atualizar os dados. A edição valida permissões e feriados e registra as alterações no histórico.

Para usar o Oracle, configure o arquivo `.env` do backend, incluindo `SESSION_SECRET` com pelo menos 32 caracteres. Execute uma vez `BackEnd/sql/ampliar_historico.sql` no banco do projeto para ampliar os campos do histórico sem apagar os registros existentes.
