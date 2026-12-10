'use strict';

const { normalizarChassi } = require('./consulta-banco-senhas');

const MENSAGEM_ACERTO = 'Falta acerto da senha';
const CAMPOS_SENHA = ['codigo_mecanico', 'codigo_imobilizador', 'codigo_radio', 'codigo_alarme', 'pin'];

function acertoPendente(campos) {
  if (typeof campos === 'string') campos = JSON.parse(campos);
  return campos?.acerto_senha?.pendente === true;
}

function observacaoAcertoSenha(campos) {
  const motivos = {
    DADOS_INCORRETOS: 'corrigir dados incorretos',
    SENHA_INCOMPLETA: 'completar os códigos da senha',
    SENHAS_DIVERGENTES: 'corrigir registros divergentes',
    DADOS_FALTANTES_PAGAMENTO: 'completar dados da operação',
    ERRO_SOLICITACAO: 'corrigir a solicitação',
    PEDIDO_ANTES_DA_CONSULTA: 'corrigir pedido feito antes da consulta',
    OUTRO: 'realizar o acerto informado'
  };
  const acerto = campos.acerto_senha;
  const senheiro = campos.senheiro?.nome || 'senheiro indicado';
  const motivo = motivos[acerto.motivo] || 'corrigir o registro';
  return `Senha comprada com ${senheiro} mesmo já existindo no Banco de senhas, para ${motivo}.${acerto.detalhe ? ` Detalhe: ${acerto.detalhe}` : ''} Acerto confirmado no Banco de senhas.`;
}

async function localizarSenhaAjustada(connection, pedido, resultado) {
  const chassi = normalizarChassi(pedido.chassi);
  if (!chassi) return null;
  const final = chassi.slice(-8);
  const [senhas] = await connection.query(
    `SELECT id, chassi, codigo_mecanico, codigo_imobilizador, codigo_radio, codigo_alarme, pin,
            codigo_mecanico_alterado, codigo_imobilizador_alterado, codigo_radio_alterado,
            codigo_alarme_alterado, pin_alterado
       FROM banco_senhas
      WHERE ativo = 1 AND tipo = ?
        AND chassi_invertido LIKE CONCAT(?, '%')
        AND (? = 8 OR chassi IN (?, ?))
      ORDER BY id
      FOR UPDATE`,
    [pedido.tipo, [...final].reverse().join(''), chassi.length, chassi, final]
  );
  const normalizar = valor => String(valor ?? '').trim().toUpperCase();
  const campos = CAMPOS_SENHA.filter(campo => normalizar(resultado[campo]));
  if (!campos.length || !senhas.length) return null;
  const conferir = senha => campos.every(campo =>
    normalizar(senha[`${campo}_alterado`] || senha[campo]) === normalizar(resultado[campo])
  );
  if (!senhas.every(conferir) || (chassi.length === 8 && new Set(
    senhas.filter(senha => senha.chassi.length > 8).map(senha => senha.chassi)
  ).size > 1)) return null;
  const ids = senhas.map(senha => String(senha.id));
  const [[auditoria]] = await connection.query(
    `SELECT entidade_id AS id FROM auditoria
      WHERE modulo = 'BANCO_SENHAS' AND entidade = 'BANCO_SENHA'
        AND acao IN ('CRIAR', 'ATUALIZAR') AND usuario_id IS NOT NULL
        AND entidade_id IN (?) AND criado_em >= ?
      ORDER BY id DESC LIMIT 1`, [ids, resultado.criado_em]
  );
  return auditoria?.id ?? null;
}

module.exports = { acertoPendente, localizarSenhaAjustada, observacaoAcertoSenha, MENSAGEM_ACERTO };
