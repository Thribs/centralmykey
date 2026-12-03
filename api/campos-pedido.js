const TIPOS = ['forma_pagamento', 'vendedor', 'senheiro'];
const LIMITE_SKU = 2_000_000_000;

async function resolverCamposPedido(connection, campos = {}) {
  if (!campos || typeof campos !== 'object' || Array.isArray(campos)) return null;

  const escolhas = new Map();
  for (const tipo of TIPOS) {
    const valor = campos[tipo];
    if (valor === '' || valor == null) continue;
    if (!['string', 'number'].includes(typeof valor) || !/^\d+$/.test(String(valor))) return null;
    const id = Number(valor);
    if (!Number.isSafeInteger(id) || id <= 0 || id > 4_294_967_295) return null;
    escolhas.set(tipo, id);
  }
  if (!escolhas.size) return {};

  const [opcoes] = await connection.query(
    'SELECT id, tipo, nome FROM opcoes_pedido WHERE ativo = 1 AND id IN (?) FOR SHARE',
    [[...escolhas.values()]]
  );
  const nomes = {};
  for (const [tipo, id] of escolhas) {
    const opcao = opcoes.find(item => item.tipo === tipo && item.id === id);
    if (!opcao) return null;
    nomes[tipo] = { id, nome: opcao.nome };
  }
  return nomes;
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

  app.get(opcoes, autenticarToken, exigirPermissao('PEDIDOS_SENHAS', 'criar'), async (req, res) => {
    const [dados] = await pool.query('SELECT id, tipo, nome FROM opcoes_pedido WHERE ativo = 1 ORDER BY nome');
    res.json({ dados });
  });

  app.get(cadastro, autenticarToken, exigirPermissao('FORNECEDORES', 'visualizar'), async (req, res) => {
    const [dados] = await pool.query('SELECT id, tipo, nome, ativo FROM opcoes_pedido ORDER BY nome');
    res.json({ dados });
  });

  function salvarOpcao(alterar) {
    return async (req, res) => {
      const { tipo, ativo = 1 } = req.body;
      const nome = typeof req.body.nome === 'string' ? req.body.nome.trim() : '';
      if (!TIPOS.includes(tipo) || !nome || nome.length > 120 || ![0, 1].includes(ativo)) {
        return res.status(400).json({ error: 'Informe um nome e um tipo válidos.' });
      }
      try {
        if (alterar) {
          const [resultado] = await pool.query(
            'UPDATE opcoes_pedido SET nome = ?, ativo = ? WHERE id = ? AND tipo = ?',
            [nome, ativo, req.params.id, tipo]
          );
          if (!resultado.affectedRows) return res.status(404).json({ error: 'Opção não encontrada.' });
        } else {
          await pool.query('INSERT INTO opcoes_pedido (tipo, nome) VALUES (?, ?)', [tipo, nome]);
        }
        res.status(alterar ? 200 : 201).json({ ok: true });
      } catch (erro) {
        if (erro.code !== 'ER_DUP_ENTRY') throw erro;
        res.status(409).json({ error: 'Já existe uma opção com esse nome.' });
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

module.exports = { registrarRotasCamposPedido, resolverCamposPedido, gravarCamposPedido };
