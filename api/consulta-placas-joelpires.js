'use strict';

const { AMBIENTES } = require('./config-api-joelpires');
const { capitalizarCadastro } = require('./capitalizacao-cadastros');

class ErroConsultaPlaca extends Error {
  constructor(status, mensagem) {
    super(mensagem);
    this.status = status;
  }
}

function normalizarPlaca(placaInformada) {
  const placa = String(placaInformada ?? '').toUpperCase().replace(/[\s-]/g, '');
  if (!/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(placa)) {
    throw new ErroConsultaPlaca(400, 'Informe uma placa brasileira válida.');
  }
  return placa;
}

const escopoPlacas = 'placas:historico';
const enderecoTestePadrao = 'https://teste-vercel.api.joelpires.com.br';
const enderecosTestePlacas = new Set([
  enderecoTestePadrao,
  'https://teste.api.joelpires.com.br',
  'https://testes.api.joelpires.com.br'
]);
let token;
let renovacao;

async function emitirToken(base, id, segredo) {
  const codificar = valor => new URLSearchParams({ valor }).toString().slice('valor='.length);
  const credenciais = Buffer.from(codificar(id) + ':' + codificar(segredo)).toString('base64');
  const resposta = await fetch(new URL('/auth/oauth/token', base), {
    method: 'POST',
    headers: { Authorization: 'Basic ' + credenciais, Accept: 'application/json' },
    body: new URLSearchParams({ grant_type: 'client_credentials', scope: escopoPlacas }),
    redirect: 'error',
    signal: AbortSignal.timeout(8000)
  });
  if (!resposta.ok) throw new ErroConsultaPlaca(503, 'O histórico de placas está indisponível no momento.');
  const dados = await resposta.json();
  if (dados.token_type !== 'Bearer' || dados.scope !== escopoPlacas ||
      typeof dados.access_token !== 'string' || !dados.access_token || !Number.isFinite(dados.expires_in) ||
      dados.expires_in <= 0) {
    throw new ErroConsultaPlaca(503, 'O histórico de placas está indisponível no momento.');
  }
  token = { base, valor: dados.access_token, validade: Date.now() + dados.expires_in * 1000 };
  return token.valor;
}

async function obterToken(base) {
  const id = process.env.OAUTH_CLIENT_ID;
  const segredo = process.env.OAUTH_CLIENT_SECRET;
  if (!id || !segredo) {
    throw new ErroConsultaPlaca(503, 'O histórico de placas está indisponível no momento.');
  }
  if (token?.base === base && token.validade > Date.now() + 30000) return token.valor;
  renovacao ??= emitirToken(base, id, segredo).finally(() => { renovacao = undefined; });
  return renovacao;
}

async function solicitarConsulta(usuarioId, { placa, pagina }) {
  const ambiente = String(process.env.AMBIENTE_API_JOELPIRES || 'teste').trim().toLowerCase();
  const enderecoTeste = (process.env.URL_API_JOELPIRES_PLACAS_TESTE || enderecoTestePadrao)
    .trim().replace(/\/$/, '');
  const base = ambiente === 'teste' && enderecosTestePlacas.has(enderecoTeste)
    ? enderecoTeste
    : ambiente === 'publico' ? AMBIENTES.publico : null;
  if (!base) {
    throw new ErroConsultaPlaca(503, 'O histórico de placas está indisponível no momento.');
  }

  const url = new URL('/central-mykey/consultas-placas/' + encodeURIComponent(String(usuarioId)) + '/', base);
  const headers = { Authorization: 'Bearer ' + await obterToken(base), Accept: 'application/json' };
  if (placa) headers['Content-Type'] = 'application/json';
  if (pagina !== undefined) url.searchParams.set('pagina', String(pagina));

  const resposta = await fetch(url, {
    method: placa ? 'POST' : 'GET',
    headers,
    body: placa ? JSON.stringify({ placa }) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(20000)
  });
  if (resposta.status === 401) token = undefined;
  if (!resposta.ok) {
    const mensagens = {
      400: placa ? 'Informe uma placa brasileira válida.' : 'Página inválida.',
      404: 'Placa não encontrada.',
      422: 'O serviço não conseguiu consultar essa placa.',
      503: 'O histórico de placas está indisponível no momento.'
    };
    const mensagem = mensagens[resposta.status];
    if (mensagem && (resposta.status !== 404 || placa)) throw new ErroConsultaPlaca(resposta.status, mensagem);
    throw new ErroConsultaPlaca(502, 'Consulta de placas indisponível no momento.');
  }
  return resposta.json();
}

function capitalizarVeiculo(veiculo) {
  return {
    ...veiculo,
    marca: capitalizarCadastro(veiculo.marca),
    modelo: capitalizarCadastro(veiculo.modelo)
  };
}

async function consultarPlaca(usuarioId, placaInformada) {
  const placa = normalizarPlaca(placaInformada);
  const { veiculo } = await solicitarConsulta(usuarioId, { placa });
  return capitalizarVeiculo(veiculo);
}

async function listarConsultasPlacas(usuarioId, pagina) {
  const { dados, tem_proxima } = await solicitarConsulta(usuarioId, { pagina });
  return { dados: dados.map(capitalizarVeiculo), tem_proxima };
}

module.exports = { consultarPlaca, listarConsultasPlacas, ErroConsultaPlaca };
