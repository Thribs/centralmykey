'use strict';

const assert = require('assert');
const path = require('path');
const dotenv = require('dotenv');
const express = require('express');
const mysql = require('mysql2/promise');
const {
  autenticar, cotarPix, criarPix, consultarPix, limparCacheTokens
} = require('./cliente-plugpay');
const { criarCobrancaPedidoPlugPay } = require('./plugpay-pix');
const {
  classificarStatusPlugPay, reconciliarPagamentosPlugPay
} = require('./reconciliar-pagamentos-plugpay');

dotenv.config({ path: process.env.CENTRALMYKEY_ENV_PATH || path.join(__dirname, '.env'), quiet: true });
if (!process.env.DB_HOST && !process.env.CENTRALMYKEY_ENV_PATH) {
  dotenv.config({ path: '/opt/central-mykey-api/.env', quiet: true });
}

const config = { ambiente: 'sandbox', apiUrl: 'https://apisandbox.plugpayapi.com',
  clientId: 'cliente-ficticio', password: 'senha-ficticia',
  documentMerchant: 'merchant-ficticio', timeoutMs: 1000 };
const resposta = (status, corpo) => ({ ok: status >= 200 && status < 300,
  status, json: async () => corpo });
const jwtFicticio = exp => [
  Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'),
  Buffer.from(JSON.stringify({ exp })).toString('base64url'),
  'assinatura-ficticia'
].join('.');

async function executar() {
  assert.deepStrictEqual([1, 3, 5, 6, 9, 99].map(classificarStatusPlugPay),
    ['APROVADO', 'REJEITADO', 'PENDENTE', 'CANCELADO', 'REVERSADO',
      'DESCONHECIDO']);
  limparCacheTokens();
  const chamadas = [];
  const transporte = async (url, opcoes) => {
    chamadas.push({ url, opcoes });
    if (url.endsWith('/auth/token')) return resposta(200, {
      token: 'token-ficticio', refresh_token: 'refresh-ficticio'
    });
    if (url.endsWith('/transactionPix/quote')) return resposta(200, {
      originCurrencie: 'USD', value: 1, valueBRL: '5.43'
    });
    if (url.includes('/create')) return resposta(200, {
      IdTransacao: 889, referenciaInterna: 'cb1edd809cb411f1948543742',
      qrCodeId: 'Bcb1edd809cb411f1948543742', qrCodeCopiaCola: '000201teste'
    });
    return resposta(200, { transaction: { Status: 1, id: 889,
      Value_Gross: 60, Currency: 'BRL', TRANSACTION_NUMBER: 'transacao-ficticia' } });
  };
  const pix = await criarPix(config, { moeda: 'BRL', valor: 60, cpf: '52998224725' }, transporte);
  assert.strictEqual(pix.referencia, 'cb1edd809cb411f1948543742');
  assert.strictEqual(JSON.parse(chamadas[0].opcoes.body).client_id, 'cliente-ficticio');
  assert.strictEqual(JSON.parse(chamadas[1].opcoes.body).originCurrencie, 'BRL');
  assert.strictEqual(chamadas[1].opcoes.headers.Authorization, 'Bearer token-ficticio');
  const cotacao = await cotarPix(config, { moeda: 'usd', valor: 1 }, transporte);
  assert.deepStrictEqual(cotacao, { moeda_origem: 'USD', valor_origem: 1,
    cotacao: 5.43, valor_brl: 5.43 });
  const chamadaCotacao = chamadas.find(item => item.url.endsWith('/transactionPix/quote'));
  assert.deepStrictEqual(JSON.parse(chamadaCotacao.opcoes.body), {
    originCurrencie: 'USD', value: 1, documentMerchant: 'merchant-ficticio'
  });
  assert.strictEqual((await consultarPix(config, pix.referencia, transporte)).status, 1);
  assert.match(chamadas.find(item => item.url.includes('/qrcode/')).url,
    /transactionPix\/qrcode\/cb1edd/);
  assert.strictEqual(chamadas.filter(item => item.url.endsWith('/auth/token')).length, 1);
  await assert.rejects(() => cotarPix(config, { moeda: 'USD', valor: 0 }, transporte),
    erro => erro.codigo === 'PLUGPAY_COTACAO_INVALIDA');

  limparCacheTokens();
  const app = express();
  app.use(express.json());
  app.locals.autenticarToken = (req, res, next) => next();
  app.locals.exigirPermissao = () => (req, res, next) => next();
  require('./rotas-integracoes')(app, { query: async () => [[]] }, {
    configuracaoPlugPay: config,
    transportePlugPay: transporte
  });
  const servidor = await new Promise((resolve, reject) => {
    const instancia = app.listen(0, '127.0.0.1', () => resolve(instancia));
    instancia.once('error', reject);
  });
  try {
    const respostaHttp = await fetch(
      `http://127.0.0.1:${servidor.address().port}/api/pagamentos/plugpay/cotacao`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moeda: 'USD', valor: 1 }) });
    assert.strictEqual(respostaHttp.status, 200);
    const corpoHttp = await respostaHttp.json();
    assert.strictEqual(corpoHttp.cotacao, 5.43);
    assert.strictEqual(corpoHttp.valor_brl, 5.43);
  } finally {
    await new Promise((resolve, reject) =>
      servidor.close(error => error ? reject(error) : resolve()));
  }

  limparCacheTokens();
  const chamadasFallback = [];
  const transporteFallback = async (url, opcoes) => {
    chamadasFallback.push({ url, opcoes });
    if (url.endsWith('/auth/token')) return resposta(200, { token: 'token-fallback' });
    if (url.includes('/qrcode/')) return resposta(404, {});
    return resposta(200, { status: 5, IdTransacao: 890,
      valueBRL: 60, currency: 'BRL' });
  };
  const pendente = await consultarPix(config, pix.referencia, transporteFallback);
  assert.strictEqual(pendente.status, 5);
  assert.match(chamadasFallback[2].url, /transactionPix\/status\/cb1edd/);

  limparCacheTokens();
  const agoraReal = Date.now;
  let relogio = agoraReal();
  const chamadasToken = [];
  try {
    Date.now = () => relogio;
    const transporteToken = async url => {
      chamadasToken.push(url);
      if (url.endsWith('/auth/refresh')) return resposta(200, {
        token: jwtFicticio(Math.floor((relogio + 60 * 60 * 1000) / 1000)),
        refresh_token: 'refresh-renovado-ficticio'
      });
      return resposta(200, {
        token: jwtFicticio(Math.floor((relogio + 2 * 60 * 1000) / 1000)),
        refresh_token: 'refresh-inicial-ficticio'
      });
    };
    await autenticar({ ...config, clientId: 'cliente-cache-ficticio' }, transporteToken);
    relogio += 70 * 1000;
    await autenticar({ ...config, clientId: 'cliente-cache-ficticio' }, transporteToken);
    assert.strictEqual(chamadasToken.filter(url => url.endsWith('/auth/token')).length, 1);
    assert.strictEqual(chamadasToken.filter(url => url.endsWith('/auth/refresh')).length, 1);
  } finally {
    Date.now = agoraReal;
    limparCacheTokens();
  }
  await assert.rejects(() => consultarPix({ ...config, apiUrl: 'https://invalido.test' },
    pix.referencia, transporte), erro => erro.codigo === 'PLUGPAY_AMBIENTE_INVALIDO');

  const conexao = await mysql.createConnection({ host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USER,
    password: process.env.DB_PASSWORD, database: process.env.DB_NAME });
  try {
    await conexao.beginTransaction();
    await conexao.query(`CREATE TEMPORARY TABLE integracao_referencias_pagamento (
      id BIGINT AUTO_INCREMENT PRIMARY KEY, provedor VARCHAR(40), entidade VARCHAR(40),
      entidade_id BIGINT, referencia_provedor VARCHAR(120), valor DECIMAL(12,2),
      moeda CHAR(3), status VARCHAR(20), identificador_pagamento VARCHAR(160),
      location VARCHAR(500), pix_copia_cola TEXT, erro_codigo VARCHAR(80),
      erro_detalhe VARCHAR(500), criada_em DATETIME DEFAULT CURRENT_TIMESTAMP,
      registrada_em DATETIME, paga_em DATETIME)`);
    const [[servico]] = await conexao.query("SELECT id FROM servicos WHERE codigo='GM_SENHA' LIMIT 1");
    const [[cliente]] = await conexao.query(
      "SELECT id FROM clientes WHERE cpf_normalizado REGEXP '^[0-9]{11}$' AND ativo=1 LIMIT 1");
    assert.ok(servico && cliente, 'Base de teste precisa de serviço GM e cliente com CPF');
    const [pedido] = await conexao.query(`INSERT INTO pedidos_senha
      (protocolo,cliente_id,servico_id,chassi,marca,modelo,ano,status,valor_venda,custo,moeda)
      VALUES (?,?,?,'9BGPLUGPAYTESTE001','GM','TESTE PLUGPAY',2026,
      'AGUARDANDO_PAGAMENTO',60,0,'BRL')`,
    [`PLUG-${Date.now()}`.slice(0, 30), cliente.id, servico.id]);
    const pedidoId = pedido.insertId;
    const pool = { getConnection: async () => ({
      query: (...args) => conexao.query(...args), beginTransaction: async () => {},
      commit: async () => {}, rollback: async () => {}, release: () => {}
    }), query: (...args) => conexao.query(...args) };
    const criada = await criarCobrancaPedidoPlugPay(pool, pedidoId, config, { transporte });
    assert.strictEqual(criada.status, 'REGISTRADA');
    assert.strictEqual((await criarCobrancaPedidoPlugPay(pool, pedidoId, config,
      { transporte })).idempotente, true);
    const eventos = [];
    const reconciliada = await reconciliarPagamentosPlugPay(pool,
      { ...config, consultaHabilitada: true }, {
        consultarPix: async () => ({ status: 1, IdTransacao: 889,
          valueBRL: 60, currency: 'BRL' }),
        processarEvento: async (p, dados) => { eventos.push(dados); return { ok: true }; },
        sincronizarAtendimento: async () => {}
      });
    assert.strictEqual(reconciliada.pagas, 1);
    assert.strictEqual(eventos[0].provedor, 'PLUGPAY');
    const [[ref]] = await conexao.query(
      "SELECT status FROM integracao_referencias_pagamento WHERE entidade_id=?", [pedidoId]);
    assert.strictEqual(ref.status, 'PAGA');

    await conexao.query(`INSERT INTO integracao_referencias_pagamento
      (provedor, entidade, entidade_id, referencia_provedor, valor, moeda, status)
      VALUES
      ('PLUGPAY','PEDIDO',?,'status-3',60,'BRL','REGISTRADA'),
      ('PLUGPAY','PEDIDO',?,'status-5',60,'BRL','REGISTRADA'),
      ('PLUGPAY','PEDIDO',?,'status-6',60,'BRL','REGISTRADA'),
      ('PLUGPAY','PEDIDO',?,'status-9',60,'BRL','REGISTRADA'),
      ('PLUGPAY','PEDIDO',?,'status-99',60,'BRL','REGISTRADA')`,
    [pedidoId, pedidoId, pedidoId, pedidoId, pedidoId]);
    const reconciliacaoEstados = await reconciliarPagamentosPlugPay(pool,
      { ...config, consultaHabilitada: true }, {
        consultarPix: async (cfg, referencia) => ({
          status: Number(referencia.replace('status-', ''))
        }),
        processarEvento: async () => { throw new Error('Não deve processar'); },
        sincronizarAtendimento: async () => {}
      });
    assert.deepStrictEqual({
      pendentes: reconciliacaoEstados.pendentes,
      encerradas: reconciliacaoEstados.encerradas,
      reversadas: reconciliacaoEstados.reversadas,
      falhas: reconciliacaoEstados.falhas
    }, { pendentes: 1, encerradas: 2, reversadas: 1, falhas: 1 });
    const [estados] = await conexao.query(
      `SELECT referencia_provedor, status, erro_codigo
         FROM integracao_referencias_pagamento
        WHERE referencia_provedor LIKE 'status-%' ORDER BY referencia_provedor`);
    assert.deepStrictEqual(estados.map(item => [item.referencia_provedor,
      item.status, item.erro_codigo]), [
      ['status-3', 'CANCELADA', 'PLUGPAY_REJEITADO'],
      ['status-5', 'REGISTRADA', null],
      ['status-6', 'CANCELADA', 'PLUGPAY_CANCELADO'],
      ['status-9', 'CANCELADA', 'PLUGPAY_REVERSADO'],
      ['status-99', 'REGISTRADA', null]
    ]);
  } finally { await conexao.rollback(); await conexao.end(); }
  console.log('Teste PlugPay Pix aprovado com mocks e transação revertida.');
}

executar().catch(error => { console.error(error); process.exitCode = 1; });
