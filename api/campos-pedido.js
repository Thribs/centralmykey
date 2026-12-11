const { buscarSenhaFonteVerdade, obterMontadoraId } = require('./consulta-api-joelpires');

const TIPOS = ['forma_pagamento', 'vendedor', 'senheiro'];
const LIMITE_SKU = 2_000_000_000;

async function resolverCamposPedido(connection, campos = {}, servicoId, { pedidoSenha = false, usarUsuarioDaSessao = false } = {}) {
  if (!campos || typeof campos !== 'object' || Array.isArray(campos)) return null;

  const escolhas = new Map();
  const reaproveitar = pedidoSenha && campos.senheiro === 'REAPROVEITADA';
  for (const tipo of TIPOS) {
    if (usarUsuarioDaSessao && tipo === 'vendedor') continue;
    const valor = campos[tipo];
    if (valor === '' || valor == null || (tipo === 'senheiro' && reaproveitar)) continue;
    if (!['string', 'number'].includes(typeof valor) || !/^\d+$/.test(String(valor))) return null;
    const id = Number(valor);
    if (!Number.isSafeInteger(id) || id <= 0 || id > 4_294_967_295) return null;
    escolhas.set(tipo, id);
  }
  const nomes = {};
  if (reaproveitar) {
    const justificativa = campos.justificativa_reaproveitamento ?? {};
    const detalhe = typeof justificativa.detalhe === 'string' ? justificativa.detalhe.trim() : '';
    nomes.senheiro = { nome: 'Reaproveitada' };
    nomes.reaproveitar_senha = true;
    if (campos.banco_senha_id != null) {
      const senhaId = Number(campos.banco_senha_id);
      if (!Number.isSafeInteger(senhaId) || senhaId <= 0) return null;
      nomes.banco_senha_id = senhaId;
    }
    nomes.justificativa_reaproveitamento = {
      motivo: typeof justificativa.motivo === 'string' ? justificativa.motivo : '',
      detalhe: detalhe || null,
      confirmado: justificativa.confirmado === true
    };
  }
  if (pedidoSenha && !reaproveitar && campos.comprar_com_senheiro === true) {
    const justificativa = campos.justificativa_reaproveitamento ?? {};
    const motivo = justificativa.motivo;
    const detalhe = typeof justificativa.detalhe === 'string' ? justificativa.detalhe.trim() : '';
    if (!MOTIVOS_COMPRA.has(motivo) ||
        (motivo === 'OUTRO' && !detalhe) || detalhe.length > 500 || !escolhas.has('senheiro')) return null;
    nomes.acerto_senha = { pendente: true, motivo, detalhe: detalhe || null };
  }
  for (const [tipo, id] of escolhas) {
    let opcao;
    if (tipo === 'senheiro') {
      [[opcao]] = await connection.query(
        `SELECT f.id, f.nome
           FROM fornecedores f
           JOIN fornecedor_servicos fs ON fs.fornecedor_id = f.id AND fs.ativo = 1
           JOIN servicos s ON s.codigo = fs.codigo_servico
          WHERE f.id = ? AND f.ativo = 1 AND f.categoria_fornecedor = 'SERVICOS'
            AND s.ativo = 1 AND (s.id = ? OR (? = 1 AND s.categoria = 'SENHA'))
          LIMIT 1 FOR SHARE`,
        [id, servicoId, Number(pedidoSenha)]
      );
    } else {
      [[opcao]] = await connection.query(
        `SELECT o.id, IF(o.tipo = 'vendedor', u.nome COLLATE utf8mb4_unicode_ci,
                   o.nome COLLATE utf8mb4_unicode_ci) AS nome, o.usuario_id
           FROM opcoes_pedido o LEFT JOIN usuarios u ON u.id = o.usuario_id
          WHERE o.id = ? AND o.tipo = ? AND o.ativo = 1
            AND (o.tipo <> 'vendedor' OR u.status = 'ATIVO') FOR SHARE`,
        [id, tipo]
      );
    }
    if (!opcao) return null;
    nomes[tipo] = { id, nome: opcao.nome, ...(opcao.usuario_id ? { usuario_id: opcao.usuario_id } : {}) };
  }
  return nomes;
}

function validarDadosObrigatoriosSenha(servico, chassi, campos) {
  if (servico?.categoria !== 'SENHA' && servico?.codigo !== 'GM_SENHA') return null;
  if (!chassi) return 'Informe o chassi para o pedido de senha.';
  if (servico.codigo === 'GM_SENHA' && !/^(?:[A-Z0-9]{8}|[A-Z0-9]{17})$/i.test(chassi)) {
    return 'Para senha GM, informe o chassi completo (17 caracteres) ou os 8 últimos.';
  }
  if (!campos?.senheiro?.id && campos?.reaproveitar_senha !== true) return 'Selecione um senheiro vinculado ao serviço.';
  return null;
}

const MOTIVOS_REAPROVEITAMENTO = new Set([
  'DADOS_INCORRETOS', 'DADOS_FALTANTES_PAGAMENTO', 'ERRO_SOLICITACAO',
  'PEDIDO_ANTES_DA_CONSULTA', 'OUTRO'
]);

const MOTIVOS_COMPRA = new Set(['DADOS_INCORRETOS', 'SENHA_INCOMPLETA', 'SENHAS_DIVERGENTES', 'OUTRO']);

function marcaNormalizada(marca) {
  const nome = String(marca || '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  return nome === 'CHEVROLET' ? 'GM' : nome;
}

async function existeSenhaReaproveitavel(connection, servico, chassi, marca) {
  const consulta = await buscarSenhaFonteVerdade(connection, {
    chassi, codigoServico: servico.codigo, marca: servico.codigo === 'GM_SENHA' ? 'GM' : (servico.marca || marca)
  }, { somenteCache: true });
  return consulta.status === 'ENCONTRADO';
}

async function verificarDivergenciaMarcaChassi(connection, servico, chassi, marcaInformada) {
  const marcaServico = String(servico.codigo === 'GM_SENHA' ? 'GM' : servico.marca || '').trim();
  const marcaEsperada = marcaServico || String(marcaInformada || '').trim();
  if (!marcaEsperada || chassi?.length !== 17) return null;

  const marcasAceitas = marcaEsperada.split(/\s*(?:\/|,|&)\s*|\s+E\s+/i).map(marcaNormalizada);
  const [marcas] = await connection.query(
    `SELECT DISTINCT UPPER(TRIM(marca)) AS marca
       FROM banco_senhas
      WHERE chassi = ? AND ativo = 1 AND TRIM(marca) <> ''
      ORDER BY marca`, [chassi]
  );
  const divergentes = marcas.map(({ marca }) => marca)
    .filter(marca => !marcaNormalizada(marca).split(/\s*(?:\/|,|&)\s*|\s+E\s+/)
      .every(nome => marcasAceitas.includes(marcaNormalizada(nome))));
  if (!divergentes.length) return null;

  const referencia = marcaServico ? 'Marca do serviço' : 'Marca informada';
  return `Pedido bloqueado. ${referencia}: ${marcaEsperada}. Marca no Banco de senhas: ${divergentes.join(', ')}. Qual é a marca correta? Confira o chassi. Se a marca do banco estiver correta, ajuste o serviço ou a marca informada. Se o cadastro estiver incorreto, corrija a marca no Banco de senhas e tente novamente.`;
}

async function verificarMarcaSenha(connection, servico, chassi, marcaInformada, campos) {
  if (servico.categoria !== 'SENHA' && servico.codigo !== 'GM_SENHA') return null;
  const divergencia = await verificarDivergenciaMarcaChassi(connection, servico, chassi, marcaInformada);
  if (divergencia) return divergencia;

  const marcaCatalogo = servico.codigo === 'GM_SENHA' ? 'GM' : servico.marca;
  const marca = String(marcaInformada || '').trim() || marcaCatalogo;
  const marcaPedido = marcaNormalizada(marca);
  const marcaServico = marcaNormalizada(marcaCatalogo);
  if (marcaServico && marcaPedido !== marcaServico &&
      (!obterMontadoraId({ marca: marcaCatalogo }) ||
       obterMontadoraId({ marca: marcaCatalogo }) !== obterMontadoraId({ marca }))) {
    return 'A marca informada não corresponde ao serviço de senha selecionado.';
  }

  const emBanco = await existeSenhaReaproveitavel(connection, servico, chassi, marca);
  if (emBanco && !campos.acerto_senha?.pendente) {
    if (!campos.reaproveitar_senha) return 'Senha em banco de dados. Selecione Reaproveitada.';
    const justificativa = campos.justificativa_reaproveitamento;
    if (campos.banco_senha_id) {
      const selecionada = await buscarSenhaFonteVerdade(connection, {
        chassi, codigoServico: servico.codigo, marca
      }, { somenteCache: true, senhaId: campos.banco_senha_id });
      return selecionada.status === 'ENCONTRADO' && justificativa?.confirmado
        ? null : 'A senha selecionada não está mais disponível para reaproveitamento.';
    }
    if (!MOTIVOS_REAPROVEITAMENTO.has(justificativa?.motivo) ||
        (justificativa.motivo === 'OUTRO' && !justificativa.detalhe) ||
        justificativa.detalhe?.length > 500) {
      return 'Informe um motivo válido para prosseguir com a venda da senha em banco.';
    }
    return justificativa.confirmado ? null : 'Confirme se deseja prosseguir com o reaproveitamento.';
  }
  if (campos.reaproveitar_senha) {
    return 'A senha para reaproveitamento não está mais disponível. Selecione um senheiro compatível.';
  }

  const [regras] = await connection.query(
    `SELECT COALESCE(NULLIF(TRIM(fs.marca), ''), NULLIF(TRIM(s.marca), '')) AS marca
       FROM fornecedor_servicos fs JOIN servicos s ON s.codigo = fs.codigo_servico
      WHERE fs.fornecedor_id = ? AND fs.codigo_servico = ? AND fs.ativo = 1 AND s.ativo = 1 FOR SHARE`,
    [campos.senheiro.id, servico.codigo]
  );
  if (regras.some(regra => !regra.marca || marcaNormalizada(regra.marca) === marcaPedido)) return null;
  return 'O senheiro selecionado não atende à marca deste pedido. Selecione um senheiro compatível.';
}

async function gravarCamposPedido(connection, id, campos) {
  const [[sequencia]] = await connection.query(
    'SELECT proximo FROM sequencia_sku_pedido WHERE id = 1 FOR UPDATE'
  );
  const sku = sequencia.proximo;
  if (sku > LIMITE_SKU) throw new Error('Sequência de SKU esgotada');
  await connection.query(
    'UPDATE pedidos_senha SET sku = ?, campos_operacionais = ? WHERE id = ?',
    [sku, JSON.stringify(campos), id]
  );
  await connection.query('UPDATE sequencia_sku_pedido SET proximo = ? WHERE id = 1', [sku + 1]);
  return sku;
}

function registrarRotasCamposPedido(app, pool) {
  const { autenticarToken, exigirPermissao } = app.locals;
  const opcoes = '/api/campos-pedido/opcoes';
  const cadastro = '/api/campos-pedido/cadastro';
  const sku = '/api/campos-pedido/sku';

  app.get(opcoes, autenticarToken, exigirPermissao('PEDIDOS_SENHAS', 'visualizar'), async (req, res) => {
    const [dados] = await pool.query(`
      SELECT o.id, o.tipo COLLATE utf8mb4_unicode_ci AS tipo,
             IF(o.tipo = 'vendedor', u.nome COLLATE utf8mb4_unicode_ci,
                o.nome COLLATE utf8mb4_unicode_ci) AS nome
      FROM opcoes_pedido o LEFT JOIN usuarios u ON u.id = o.usuario_id
      WHERE o.ativo = 1 AND (o.tipo = 'forma_pagamento' OR (o.tipo = 'vendedor' AND u.status = 'ATIVO'))
      UNION ALL
      SELECT DISTINCT f.id, 'senheiro', f.nome
      FROM fornecedores f JOIN fornecedor_servicos fs ON fs.fornecedor_id = f.id AND fs.ativo = 1
      JOIN servicos s ON s.codigo = fs.codigo_servico AND s.ativo = 1
      WHERE f.ativo = 1 AND f.categoria_fornecedor = 'SERVICOS'
      ORDER BY nome
    `);
    const [vinculos] = await pool.query(`
      SELECT DISTINCT fs.fornecedor_id, s.id AS servico_id, s.categoria,
             COALESCE(NULLIF(TRIM(fs.marca), ''), NULLIF(TRIM(s.marca), '')) AS marca
      FROM fornecedor_servicos fs JOIN servicos s ON s.codigo = fs.codigo_servico AND s.ativo = 1
      JOIN fornecedores f ON f.id = fs.fornecedor_id AND f.ativo = 1 AND f.categoria_fornecedor = 'SERVICOS'
      WHERE fs.ativo = 1
    `);
    const [usuarios] = await pool.query('SELECT id, nome FROM usuarios ORDER BY nome, id');
    const [[sequencia]] = await pool.query('SELECT proximo FROM sequencia_sku_pedido WHERE id = 1');
    res.json({ dados, vinculos, usuarios, proximo_sku: sequencia?.proximo });
  });

  app.get(cadastro, autenticarToken, exigirPermissao('FORNECEDORES', 'visualizar'), async (req, res) => {
    const [dados] = await pool.query(`
      SELECT o.id, o.tipo,
             COALESCE(u.nome COLLATE utf8mb4_unicode_ci,
                      o.nome COLLATE utf8mb4_unicode_ci) AS nome,
             o.ativo, o.usuario_id, u.status AS usuario_status
      FROM opcoes_pedido o LEFT JOIN usuarios u ON u.id = o.usuario_id
      WHERE o.tipo IN ('forma_pagamento', 'vendedor') ORDER BY nome
    `);
    res.json({ dados });
  });

  app.get('/api/campos-pedido/usuarios-vendedores', autenticarToken,
    exigirPermissao('FORNECEDORES', 'visualizar'), async (req, res) => {
      const [dados] = await pool.query("SELECT id, nome FROM usuarios WHERE status = 'ATIVO' ORDER BY nome");
      res.json({ dados });
    }
  );

  function salvarOpcao(alterar) {
    return async (req, res) => {
      const { tipo, ativo = 1 } = req.body;
      let nome = typeof req.body.nome === 'string' ? req.body.nome.trim() : '';
      let usuarioId = null;
      if (!['forma_pagamento', 'vendedor'].includes(tipo) || ![0, 1].includes(ativo)) {
        return res.status(400).json({ error: 'Informe um tipo válido.' });
      }
      if (tipo === 'vendedor') {
        usuarioId = Number(req.body.usuario_id) || null;
        if (!usuarioId && alterar && ativo === 0) {
          const [resultado] = await pool.query(
            "UPDATE opcoes_pedido SET ativo = 0 WHERE id = ? AND tipo = 'vendedor' AND usuario_id IS NULL",
            [req.params.id]
          );
          if (!resultado.affectedRows) return res.status(404).json({ error: 'Vínculo de usuário não encontrado.' });
          return res.json({ ok: true });
        }
        const [[usuario]] = await pool.query(
          "SELECT id FROM usuarios WHERE id = ? AND (status = 'ATIVO' OR ? = 0)",
          [usuarioId, ativo]
        );
        if (!usuario) return res.status(400).json({ error: 'Selecione um usuário ativo.' });
        nome = 'usuario:' + usuario.id;
      }
      if (!nome || nome.length > 120) return res.status(400).json({ error: 'Informe um nome válido.' });
      try {
        if (alterar) {
          const [resultado] = await pool.query(
            'UPDATE opcoes_pedido SET nome = ?, ativo = ?, usuario_id = ? WHERE id = ? AND tipo = ?',
            [nome, ativo, usuarioId, req.params.id, tipo]
          );
          if (!resultado.affectedRows) return res.status(404).json({ error: 'Opção não encontrada.' });
        } else {
          await pool.query('INSERT INTO opcoes_pedido (tipo, nome, usuario_id) VALUES (?, ?, ?)', [tipo, nome, usuarioId]);
        }
        res.status(alterar ? 200 : 201).json({ ok: true });
      } catch (erro) {
        if (erro.code !== 'ER_DUP_ENTRY') throw erro;
        res.status(409).json({ error: tipo === 'vendedor' ? 'Este usuário já está vinculado aos pedidos.' : 'Já existe uma opção com esse nome.' });
      }
    };
  }

  app.post(cadastro, autenticarToken, exigirPermissao('FORNECEDORES', 'criar'), salvarOpcao(false));
  app.put(cadastro + '/:id', autenticarToken, exigirPermissao('FORNECEDORES', 'editar'), salvarOpcao(true));

  app.get(sku, autenticarToken, exigirPermissao('CONFIGURACOES', 'visualizar'), async (req, res) => {
    const [[sequencia]] = await pool.query('SELECT proximo FROM sequencia_sku_pedido WHERE id = 1');
    res.json(sequencia);
  });

  app.put(sku, autenticarToken, exigirPermissao('CONFIGURACOES', 'editar'), async (req, res) => {
    const { proximo } = req.body;
    if (!Number.isInteger(proximo) || proximo < 1 || proximo > LIMITE_SKU) {
      return res.status(400).json({ error: 'Informe um número inteiro válido para o próximo SKU.' });
    }
    const [resultado] = await pool.query(
      'UPDATE sequencia_sku_pedido SET proximo = ? WHERE id = 1 AND proximo <= ?',
      [proximo, proximo]
    );
    if (!resultado.affectedRows) {
      return res.status(409).json({ error: 'O próximo SKU não pode ser menor que o número atual.' });
    }
    res.json({ proximo });
  });
}

module.exports = { registrarRotasCamposPedido, resolverCamposPedido, gravarCamposPedido, validarDadosObrigatoriosSenha, verificarDivergenciaMarcaChassi, verificarMarcaSenha, existeSenhaReaproveitavel };
