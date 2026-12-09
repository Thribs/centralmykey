'use strict';

const CONECTIVOS = new Set(['a', 'à', 'ao', 'aos', 'as', 'às', 'da', 'das', 'de', 'do', 'dos', 'e', 'em', 'na', 'nas', 'no', 'nos', 'para', 'por', 'com']);
const SIGLAS = new Set(['abs', 'api', 'br', 'bmw', 'byd', 'cnpj', 'cpf', 'dsg', 'ecu', 'eireli', 'epp', 'gm', 'gps', 'mei', 'mg', 'py', 'rj', 'sa', 'sp', 'suv', 'usb', 'vin', 'vw', 'ii', 'iii', 'iv', 'vi', 'vii', 'viii', 'ix']);
const GRAFIAS = new Map([
  ['fiat', 'Fiat'], ['polo', 'Polo'], ['ltda', 'Ltda'], ['mykey', 'MyKey'],
  ['whatsapp', 'WhatsApp'], ['pix', 'Pix'], ['plugpay', 'PlugPay'],
  ['sicoob', 'Sicoob'], ['wbuy', 'WBuy'], ['bling', 'Bling']
]);

function capitalizarCadastro(valor) {
  if (typeof valor !== 'string') return valor;

  let primeira = true;
  return valor.trim().replace(/[\p{L}\p{M}\p{N}]+/gu, palavra => {
    const minuscula = palavra.toLocaleLowerCase('pt-BR');
    const conector = !primeira && CONECTIVOS.has(minuscula);
    primeira = false;
    if (GRAFIAS.has(minuscula)) return GRAFIAS.get(minuscula);
    if (SIGLAS.has(minuscula)) return minuscula.toUpperCase();
    if (/\p{N}/u.test(palavra)) return palavra;
    if (conector) return minuscula;
    return minuscula[0].toLocaleUpperCase('pt-BR') + minuscula.slice(1);
  });
}

function capitalizarCampos(objeto, campos) {
  if (!objeto || typeof objeto !== 'object' || Array.isArray(objeto)) return;
  for (const campo of campos) {
    if (typeof objeto[campo] === 'string') objeto[campo] = capitalizarCadastro(objeto[campo]);
  }
}

function padronizarEscritaCadastros(req, _res, next) {
  if (!['POST', 'PUT', 'PATCH'].includes(req.method)) return next();
  const caminho = req.path.replace(/\/$/, '').toLowerCase();

  if (/^\/api\/(?:clientes|fornecedores)(?:\/\d+)?$/.test(caminho)) {
    capitalizarCampos(req.body, ['nome', 'nome_fantasia', 'contato', 'cidade', 'endereco']);
  } else if (/^\/api\/(?:usuarios(?:\/\d+)?|auth\/bootstrap|campos-pedido\/cadastro(?:\/\d+)?)$/.test(caminho)) {
    capitalizarCampos(req.body, ['nome']);
  } else if (/^\/api\/(?:catalogo-servicos(?:\/\d+)?|fornecedores\/\d+\/servicos(?:\/\d+)?)$/.test(caminho)) {
    capitalizarCampos(req.body, ['nome', 'descricao', 'marca', 'modelo']);
  } else if (/^\/api\/pedidos(?:\/\d+(?:\/corrigir-dados)?)?$/.test(caminho)) {
    capitalizarCampos(req.body, ['marca', 'modelo']);
    for (const papel of ['comprador', 'pagador']) capitalizarCampos(req.body?.[papel], ['nome']);
  }

  next();
}

module.exports = { capitalizarCadastro, padronizarEscritaCadastros };
