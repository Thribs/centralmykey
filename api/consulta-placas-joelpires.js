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

async function solicitarConsulta(usuarioId, { placa, pagina }) {
  const ambiente = String(process.env.AMBIENTE_API_JOELPIRES || 'teste').trim().toLowerCase();
  const base = Object.hasOwn(AMBIENTES, ambiente) ? AMBIENTES[ambiente] : null;
  const segredo = process.env.CENTRAL_MYKEY_PLACAS_SEGREDO;
  if (!base || !segredo || segredo.length < 32) {
    throw new ErroConsultaPlaca(503, 'O histórico de placas está indisponível no momento.');
  }

  const url = new URL('/central-mykey/consultas-placas/' + encodeURIComponent(String(usuarioId)) + '/', base);
  const headers = { Authorization: 'Bearer ' + segredo, Accept: 'application/json' };
  if (placa) headers['Content-Type'] = 'application/json';
  if (pagina !== undefined) url.searchParams.set('pagina', String(pagina));

  const resposta = await fetch(url, {
    method: placa ? 'POST' : 'GET',
    headers,
    body: placa ? JSON.stringify({ placa }) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(20000)
  });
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
