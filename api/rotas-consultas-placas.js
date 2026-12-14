'use strict';

const { consultarPlaca, listarConsultasPlacas, ErroConsultaPlaca } = require('./consulta-placas-joelpires');

function responderFalha(res, erro) {
  if (erro instanceof ErroConsultaPlaca) {
    return res.status(erro.status).json({ ok: false, error: erro.message });
  }
  return res.status(502).json({ ok: false, error: 'Consulta de placas indisponível no momento.' });
}

module.exports = function registrarRotasConsultasPlacas(app, autenticarToken, exigirPermissao) {
  const visualizarPedidos = exigirPermissao('PEDIDOS_SENHAS', 'visualizar');

  app.get('/api/pedidos/consultas-placas', autenticarToken, visualizarPedidos, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const pagina = Number(req.query.pagina ?? 1);
    if (!Number.isSafeInteger(pagina) || pagina < 1) {
      return res.status(400).json({ ok: false, error: 'Página inválida.' });
    }
    try {
      const historico = await listarConsultasPlacas(req.usuario.id, pagina);
      return res.json({ ok: true, ...historico });
    } catch (erro) {
      return responderFalha(res, erro);
    }
  });

  app.post('/api/pedidos/consultar-placa', autenticarToken, visualizarPedidos, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const veiculo = await consultarPlaca(req.usuario.id, req.body?.placa);
      return res.json({ ok: true, veiculo });
    } catch (erro) {
      return responderFalha(res, erro);
    }
  });
};
