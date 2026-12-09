'use strict';

const { verify } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { AMBIENTES } = require('./config-api-joelpires');
const { capitalizarCadastro } = require('./capitalizacao-cadastros');

const chavePublica = readFileSync(join(__dirname, 'joelpires-chave-publica.pem'));
const idDispositivo = 'central-mykey-placas';
const placaValida = /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/;
let credencial;
let renovacao;

class ErroConsultaPlaca extends Error {
  constructor(status, mensagem) {
    super(mensagem);
    this.status = status;
  }
}

async function obterChave(base) {
  if (credencial?.base === base && credencial.validaAte > Date.now() + 30_000) {
    return credencial;
  }
  renovacao ??= (async () => {
    const resposta = await fetch(base + '/auth/chave-api/', {
      headers: { 'id-dispositivo-mykey': idDispositivo },
      redirect: 'error',
      signal: AbortSignal.timeout(10_000)
    });
    if (!resposta.ok) throw new Error('Falha na emissão da chave de placas');
    const { payload, assinatura } = await resposta.json();
    const bytes = Buffer.from(payload, 'base64');
    if (!verify('sha256', bytes, chavePublica, Buffer.from(assinatura, 'base64'))) {
      throw new Error('Assinatura da chave de placas inválida');
    }
    const dados = JSON.parse(bytes.toString('utf8'));
    if (dados.idDispositivo !== idDispositivo || !Number.isFinite(dados.validaAte) ||
        dados.validaAte <= Date.now() || !/^[a-f0-9]{64}$/.test(dados.chave)) {
      throw new Error('Resposta de autenticação inválida');
    }
    credencial = { base, chave: dados.chave, validaAte: dados.validaAte };
    return credencial;
  })().finally(() => { renovacao = null; });
  return renovacao;
}

async function consultarPlaca(placaInformada) {
  const placa = String(placaInformada ?? '').toUpperCase().replace(/[\s-]/g, '');
  if (!placaValida.test(placa)) {
    throw new ErroConsultaPlaca(400, 'Informe uma placa brasileira válida.');
  }

  const base = AMBIENTES[String(process.env.AMBIENTE_API_JOELPIRES || 'teste').trim().toLowerCase()];
  if (!base) throw new Error('Ambiente da consulta de placas inválido');
  const pesquisar = ({ chave }) => fetch(base + '/placas/' + placa + '/', {
    headers: { 'id-dispositivo-mykey': idDispositivo, 'chave-api': chave },
    redirect: 'error',
    signal: AbortSignal.timeout(15_000)
  });

  const atual = await obterChave(base);
  let resposta = await pesquisar(atual);
  if ([401, 403].includes(resposta.status)) {
    await resposta.body?.cancel();
    if (credencial === atual) credencial = null;
    resposta = await pesquisar(await obterChave(base));
  }
  if (resposta.status === 404) throw new ErroConsultaPlaca(404, 'Placa não encontrada.');
  if ([400, 417, 422].includes(resposta.status)) {
    throw new ErroConsultaPlaca(422, 'O serviço não conseguiu consultar essa placa.');
  }
  if (!resposta.ok) throw new Error('Serviço de placas indisponível');

  const dados = await resposta.json();
  const texto = valor => typeof valor === 'string' ? valor.trim().slice(0, 120) : '';
  const [marcaCombinada, ...modeloCombinado] = texto(dados.marcaModelo).split('/');
  const chassi = texto(dados.extra?.chassi).toUpperCase();
  const ano = Number(dados.ano || dados.anoModelo);
  const veiculo = {
    chassi: /^[A-Z0-9]{17}$/.test(chassi) ? chassi : '',
    marca: capitalizarCadastro(texto(dados.MARCA) || texto(dados.marca) ||
      (modeloCombinado.length ? marcaCombinada : '')),
    modelo: capitalizarCadastro(texto(dados.MODELO) || texto(dados.modelo) ||
      (modeloCombinado.length ? modeloCombinado.join('/') : marcaCombinada)),
    ano: Number.isInteger(ano) && ano >= 1900 && ano <= 2100 ? String(ano) : ''
  };
  if (!Object.values(veiculo).some(Boolean)) {
    throw new ErroConsultaPlaca(404, 'A consulta não retornou dados do veículo.');
  }
  return veiculo;
}

module.exports = { consultarPlaca, ErroConsultaPlaca };
