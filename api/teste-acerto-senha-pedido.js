'use strict';

const assert = require('node:assert/strict');
const { localizarSenhaAjustada, observacaoAcertoSenha } = require('./acerto-senha-pedido');
const { registrarResultadoFornecedor } = require('./resultado-fornecedor');

async function testar() {
  const pedido = { id: 10, chassi: 'ABCDEFGH123456789', tipo: 'GM_SENHA' };
  const recebida = { codigo_mecanico: '0001', codigo_imobilizador: '0002', criado_em: new Date() };
  const certa = { id: 1, chassi: pedido.chassi, codigo_mecanico_alterado: '0001', codigo_imobilizador: '0002' };
  const banco = (senhas, auditoria = []) => ({
    query: async sql => [sql.includes('FROM auditoria') ? auditoria : senhas]
  });
  assert.equal(await localizarSenhaAjustada(banco([certa]), pedido, recebida), null);
  const divergente = { ...certa, id: 2, codigo_mecanico_alterado: '0003' };
  assert.equal(await localizarSenhaAjustada(banco([certa, divergente], [{ id: 1 }]), pedido, recebida), null);
  assert.equal(await localizarSenhaAjustada(banco([certa], [{ id: 1 }]), pedido, recebida), 1);

  const campos = {
    senheiro: { id: 4, nome: 'Senheiro de teste' },
    acerto_senha: { pendente: true, motivo: 'SENHA_INCOMPLETA', detalhe: 'Faltava o imobilizador' }
  };
  const pendente = { ...pedido, status: 'EM_CONSULTA', fornecedor_id: 4, campos_operacionais: campos };
  const comandos = [];
  const conexao = {
    async query(sql) {
      comandos.push(sql);
      if (sql.includes('FROM pedidos_senha')) return [[pendente]];
      if (sql.includes('FROM pedido_resultados')) return [[]];
      return [{ insertId: 2 }];
    }
  };
  const registro = await registrarResultadoFornecedor(conexao, { pedidoId: pedido.id, dados: recebida });
  assert.equal(registro.pedido.status, 'EM_CONSULTA');
  assert.equal(comandos.some(sql => sql.includes("SET status = 'CONCLUIDO'")), false);
  assert.match(observacaoAcertoSenha(campos), /Senheiro de teste.*já existindo.*Faltava o imobilizador/);
  console.log('Acerto da senha: recebimento não conclui, correção auditada é exigida e observação registra o motivo.');
}

testar().catch(erro => {
  console.error(erro);
  process.exitCode = 1;
});
