const { formaComunicacaoFornecedor, identidadeFornecedor, inserirFornecedor, validarIdentidade } = require('./cadastro-fornecedor');
const { avaliarProntidaoServico } = require('./servicos-implementados');
const { obterConfiguracaoApiJoelPires } = require('./config-api-joelpires');

module.exports = function(app, pool) {
  const autenticarToken = app.locals.autenticarToken;
  const exigirPermissao = app.locals.exigirPermissao;

  const texto = valor => {
    if (valor === undefined || valor === null) return null;
    const resultado = String(valor).trim();
    return resultado || null;
  };

  const inteiroOpcional = valor => {
    if (valor === undefined || valor === null || valor === '') return null;
    const numero = Number(valor);
    return Number.isInteger(numero) ? numero : NaN;
  };

  const decimalOpcional = valor => {
    if (valor === undefined || valor === null || String(valor).trim() === '') return null;
    const numero = Number(valor);
    return Number.isFinite(numero) ? numero : NaN;
  };

  const booleano = (valor, padrao = 0) => {
    if (valor === undefined || valor === null || valor === '') return padrao;
    if (valor === true || valor === 1 || valor === '1') return 1;
    if (valor === false || valor === 0 || valor === '0') return 0;
    return NaN;
  };

  const validarServicoCatalogo = corpo => {
    const codigo = texto(corpo.codigo)?.toUpperCase();
    const nome = texto(corpo.nome);
    const sku = texto(corpo.sku)?.toUpperCase() || null;
    const categoriaCatalogoId = inteiroOpcional(corpo.categoria_catalogo_id);
    if ((sku && !/^[A-Z0-9]{1,40}$/.test(sku)) ||
        (categoriaCatalogoId !== null && (!Number.isSafeInteger(categoriaCatalogoId) || categoriaCatalogoId < 1))) {
      return { erro: 'Informe um SKU com até 40 letras ou números e uma categoria válida.' };
    }
    const categoria = texto(corpo.categoria);
    const marca = texto(corpo.marca);
    const precoBase = decimalOpcional(corpo.preco_base);
    const precoVip = decimalOpcional(corpo.preco_vip);
    const moeda = texto(corpo.moeda)?.toUpperCase() || 'BRL';
    const exigePlaca = booleano(corpo.exige_placa);
    const exigeChassi = booleano(corpo.exige_chassi);
    const exigeDocumento = booleano(corpo.exige_documento);
    const ativo = booleano(corpo.ativo, 1);
    if (!codigo || !/^[A-Z0-9_-]{2,60}$/.test(codigo) || !nome || nome.length > 180) {
      return { erro: 'Código e nome válidos são obrigatórios' };
    }
    if ((categoria && categoria.length > 80) || (marca && marca.length > 80)) {
      return { erro: 'Categoria ou marca excede o limite permitido' };
    }
    if (!Number.isFinite(precoBase) || precoBase < 0 || precoBase > 99999999.99 ||
        (precoVip !== null && (!Number.isFinite(precoVip) || precoVip < 0 ||
          precoVip > 99999999.99))) {
      return { erro: 'Preços devem ser valores não negativos' };
    }
    if (!['BRL', 'USD', 'PYG'].includes(moeda)) return { erro: 'Moeda inválida' };
    if ([exigePlaca, exigeChassi, exigeDocumento, ativo].some(Number.isNaN)) {
      return { erro: 'Indicadores do serviço são inválidos' };
    }
    return { dados: { codigo, nome, sku, categoria_catalogo_id: categoriaCatalogoId, categoria, marca, preco_base: precoBase,
      preco_vip: precoVip, moeda, exige_placa: exigePlaca,
      exige_chassi: exigeChassi, exige_documento: exigeDocumento, ativo } };
  };

  const validarServicoFornecedor = corpo => {
    const codigoServico = texto(corpo.codigo_servico)?.toUpperCase();
    const custo = Number(corpo.custo);
    const moeda = texto(corpo.moeda)?.toUpperCase() || 'BRL';
    const anoInicio = inteiroOpcional(corpo.ano_inicio);
    const anoFim = inteiroOpcional(corpo.ano_fim);
    const prazo = inteiroOpcional(corpo.prazo_estimado_minutos);
    const ativo = corpo.ativo === undefined ? 1 : Number(corpo.ativo);

    if (!codigoServico || !Number.isFinite(custo) || custo < 0) {
      return { erro: 'Serviço e custo não negativo são obrigatórios' };
    }
    if (!['BRL', 'USD', 'PYG'].includes(moeda)) {
      return { erro: 'Moeda inválida' };
    }
    if (
      (anoInicio !== null && (!Number.isInteger(anoInicio) || anoInicio < 1900 || anoInicio > 2200)) ||
      (anoFim !== null && (!Number.isInteger(anoFim) || anoFim < 1900 || anoFim > 2200)) ||
      (anoInicio !== null && anoFim !== null && anoInicio > anoFim)
    ) {
      return { erro: 'Intervalo de anos inválido' };
    }
    if (prazo !== null && (!Number.isInteger(prazo) || prazo < 0)) {
      return { erro: 'Prazo estimado inválido' };
    }
    if (![0, 1].includes(ativo)) {
      return { erro: 'Status do serviço inválido' };
    }

    return {
      dados: {
        codigo_servico: codigoServico,
        descricao: texto(corpo.descricao),
        marca: texto(corpo.marca),
        modelo: texto(corpo.modelo),
        ano_inicio: anoInicio,
        ano_fim: anoFim,
        custo,
        moeda,
        prazo_estimado_minutos: prazo,
        ativo
      }
    };
  };

  const registrarAuditoriaFornecedor = async (
    connection,
    req,
    { acao, entidade = 'fornecedores', entidadeId, descricao, antes, depois }
  ) => {
    await connection.query(`
      INSERT INTO auditoria
        (usuario_id, modulo, acao, entidade, entidade_id, descricao,
         dados_antes, dados_depois, ip)
      VALUES (?, 'FORNECEDORES', ?, ?, ?, ?, ?, ?, ?)
    `, [req.usuario?.id || null, acao, entidade, String(entidadeId), descricao,
      antes ? JSON.stringify(antes) : null,
      depois ? JSON.stringify(depois) : null,
      req.ip || null]);
  };

  // ============================================================
  // FORNECEDORES
  // ============================================================

  app.get(
    '/api/catalogo-servicos',
    autenticarToken,
    exigirPermissao('FORNECEDORES', 'visualizar'),
    async (req, res) => {
      try {
        const [dados] = await pool.query(
          `SELECT id, codigo, nome, sku, categoria_catalogo_id, categoria, marca, preco_base, preco_vip,
                  moeda, exige_placa, exige_chassi, exige_documento, ativo,
                  criado_em, atualizado_em,
                  (SELECT COUNT(*)
                     FROM fornecedor_servicos fs
                     INNER JOIN fornecedores f ON f.id = fs.fornecedor_id
                    WHERE fs.codigo_servico = servicos.codigo
                      AND fs.ativo = 1 AND f.ativo = 1
                      AND f.categoria_fornecedor = 'SERVICOS') AS fornecedores_ativos
             FROM servicos ORDER BY ativo DESC, nome, codigo`
        );
        const [regras] = await pool.query(`
          SELECT fs.id, fs.codigo_servico, fs.custo, fs.moeda, fs.ativo,
                 fs.marca, fs.modelo, fs.ano_inicio, fs.ano_fim,
                 f.id AS fornecedor_id, f.nome AS fornecedor_nome, f.ativo AS fornecedor_ativo
          FROM fornecedor_servicos fs JOIN fornecedores f ON f.id = fs.fornecedor_id
          WHERE f.categoria_fornecedor = 'SERVICOS'
          ORDER BY f.nome, fs.ativo DESC, fs.id
        `);
        const porServico = new Map();
        for (const regra of regras) {
          if (!porServico.has(regra.codigo_servico)) porServico.set(regra.codigo_servico, []);
          porServico.get(regra.codigo_servico).push(regra);
        }
        let apiJoelPiresConfigurada = false;
        try {
          obterConfiguracaoApiJoelPires();
          apiJoelPiresConfigurada = true;
        } catch {
          // A prontidão expõe somente o estado, nunca valores de configuração.
        }
        const integracoesConfiguradas = {
          API_JOELPIRES: apiJoelPiresConfigurada
        };
        const catalogo = dados.map(item => ({
          ...item,
          senheiros: porServico.get(item.codigo) || [],
          prontidao: avaliarProntidaoServico(item, {
            integracoesConfiguradas,
            fornecedoresAtivos: item.fornecedores_ativos
          })
        }));
        return res.json({ ok: true, total: catalogo.length, dados: catalogo });
      } catch (error) {
        console.error('Erro ao listar catálogo de serviços:', error);
        return res.status(500).json({ ok: false, error: 'Erro ao consultar catálogo de serviços' });
      }
    }
  );

  const salvarServicoCatalogo = criar => async (req, res) => {
    const id = criar ? null : Number(req.params.id);
    if (!criar && (!Number.isInteger(id) || id <= 0)) {
      return res.status(400).json({ ok: false, error: 'Serviço inválido' });
    }
    const validacao = validarServicoCatalogo(req.body || {});
    if (validacao.erro) return res.status(400).json({ ok: false, error: validacao.erro });
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      let antes = null;
      if (!criar) {
        const [atuais] = await connection.query(
          `SELECT id, codigo, nome, sku, categoria_catalogo_id, categoria, marca, preco_base, preco_vip,
                  moeda, exige_placa, exige_chassi, exige_documento, ativo
             FROM servicos WHERE id=? LIMIT 1 FOR UPDATE`, [id]
        );
        if (!atuais.length) {
          await connection.rollback();
          return res.status(404).json({ ok: false, error: 'Serviço não encontrado' });
        }
        antes = atuais[0];
        if (antes.codigo !== validacao.dados.codigo) {
          await connection.rollback();
          return res.status(409).json({ ok: false,
            error: 'O código do serviço não pode ser alterado' });
        }
      }
      let servicoId = id;
      const dados = validacao.dados;
      if (antes && !Object.hasOwn(req.body, 'sku')) dados.sku = antes.sku;
      if (antes && !Object.hasOwn(req.body, 'categoria_catalogo_id')) {
        dados.categoria_catalogo_id = antes.categoria_catalogo_id;
      }
      if (criar) {
        const [resultado] = await connection.query(
          `INSERT INTO servicos
             (codigo, nome, sku, categoria_catalogo_id, categoria, marca, preco_base, preco_vip, moeda,
              exige_placa, exige_chassi, exige_documento, ativo)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [dados.codigo, dados.nome, dados.sku, dados.categoria_catalogo_id, dados.categoria, dados.marca,
            dados.preco_base, dados.preco_vip, dados.moeda, dados.exige_placa,
            dados.exige_chassi, dados.exige_documento, dados.ativo]
        );
        servicoId = resultado.insertId;
      } else {
        await connection.query(
          `UPDATE servicos SET nome=?, sku=?, categoria_catalogo_id=?, categoria=?, marca=?, preco_base=?,
                  preco_vip=?, moeda=?, exige_placa=?, exige_chassi=?,
                  exige_documento=?, ativo=? WHERE id=?`,
          [dados.nome, dados.sku, dados.categoria_catalogo_id, dados.categoria, dados.marca, dados.preco_base,
            dados.preco_vip, dados.moeda, dados.exige_placa, dados.exige_chassi,
            dados.exige_documento, dados.ativo, servicoId]
        );
      }
      const depois = { id: Number(servicoId), ...dados };
      await registrarAuditoriaFornecedor(connection, req, {
        acao: criar ? 'CRIAR_CATALOGO_SERVICO' : 'EDITAR_CATALOGO_SERVICO',
        entidade: 'servicos', entidadeId: servicoId,
        descricao: criar ? 'Serviço incluído no catálogo' : 'Serviço do catálogo atualizado',
        antes, depois
      });
      await connection.commit();
      return res.status(criar ? 201 : 200).json({ ok: true, criado: criar, dados: depois });
    } catch (error) {
      await connection.rollback();
      if (error.code === 'ER_NO_REFERENCED_ROW_2') {
        return res.status(400).json({ ok: false, error: 'Categoria do catálogo inexistente.' });
      }
      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ ok: false, error: 'Código de serviço ou SKU já cadastrado.' });
      }
      console.error('Erro ao salvar catálogo de serviços:', error);
      return res.status(500).json({ ok: false, error: 'Erro ao salvar catálogo de serviços' });
    } finally {
      connection.release();
    }
  };

  app.get('/api/categorias-catalogo-servicos', autenticarToken,
    exigirPermissao('FORNECEDORES', 'visualizar'), async (req, res) => {
      const [dados] = await pool.query('SELECT id, nome FROM categorias_catalogo_servicos ORDER BY nome');
      res.json({ ok: true, dados });
    });

  const salvarCategoria = criar => async (req, res) => {
    const nome = texto(req.body?.nome);
    const id = Number(req.params.id);
    if (!nome || nome.length > 80 || (!criar && (!Number.isSafeInteger(id) || id < 1))) {
      return res.status(400).json({ ok: false, error: 'Informe um nome de categoria com até 80 caracteres.' });
    }
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [atuais] = criar ? [[]] : await connection.query(
        'SELECT id, nome FROM categorias_catalogo_servicos WHERE id = ? FOR UPDATE', [id]
      );
      if (!criar && !atuais.length) {
        await connection.rollback();
        return res.status(404).json({ ok: false, error: 'Categoria não encontrada.' });
      }
      const [resultado] = criar
        ? await connection.query('INSERT INTO categorias_catalogo_servicos (nome) VALUES (?)', [nome])
        : await connection.query('UPDATE categorias_catalogo_servicos SET nome = ? WHERE id = ?', [nome, id]);
      const categoriaId = criar ? resultado.insertId : id;
      await registrarAuditoriaFornecedor(connection, req, {
        acao: criar ? 'CRIAR_CATEGORIA_SERVICO' : 'EDITAR_CATEGORIA_SERVICO',
        entidade: 'categorias_catalogo_servicos', entidadeId: categoriaId,
        descricao: 'Categoria do catálogo salva', antes: atuais[0], depois: { id: categoriaId, nome }
      });
      await connection.commit();
      return res.status(criar ? 201 : 200).json({ ok: true });
    } catch (erro) {
      await connection.rollback();
      if (erro.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ ok: false, error: 'Já existe uma categoria com esse nome.' });
      }
      throw erro;
    } finally {
      connection.release();
    }
  };
  app.post('/api/categorias-catalogo-servicos', autenticarToken,
    exigirPermissao('FORNECEDORES', 'criar'), salvarCategoria(true));
  app.put('/api/categorias-catalogo-servicos/:id', autenticarToken,
    exigirPermissao('FORNECEDORES', 'editar'), salvarCategoria(false));

  app.post('/api/catalogo-servicos', autenticarToken,
    exigirPermissao('FORNECEDORES', 'criar'), salvarServicoCatalogo(true));
  app.put('/api/catalogo-servicos/:id', autenticarToken,
    exigirPermissao('FORNECEDORES', 'editar'), salvarServicoCatalogo(false));

  app.get(
    '/api/fornecedores-resumo',
    autenticarToken,
    exigirPermissao('FORNECEDORES', 'visualizar'),
    async (req, res) => {
      try {
        const [rows] = await pool.query(`
          SELECT
            COUNT(*) AS total,
            SUM(ativo = 1) AS ativos,
            SUM(ativo = 0) AS bloqueados,
            SUM(tipo = 'PESSOA') AS pessoas,
            SUM(tipo = 'EMPRESA') AS empresas,
            SUM(tipo = 'API') AS apis,
            SUM(tipo = 'SISTEMA') AS sistemas
          FROM fornecedores
        `);

        return res.json({ ok: true, resumo: rows[0] });
      } catch (error) {
        console.error('Erro ao resumir fornecedores:', error);
        return res.status(500).json({
          ok: false,
          error: 'Erro ao consultar resumo de fornecedores'
        });
      }
    }
  );

  app.get(
    '/api/fornecedores/:id',
    autenticarToken,
    exigirPermissao('FORNECEDORES', 'visualizar'),
    async (req, res) => {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
          ok: false,
          error: 'Fornecedor inválido'
        });
      }

      try {
        const [rows] = await pool.query(`
          SELECT
            f.*,
            (
              SELECT COUNT(*)
              FROM pedidos_senha p
              WHERE p.fornecedor_id = f.id
            ) AS total_pedidos,
            (
              SELECT COUNT(*)
              FROM pedido_resultados pr
              WHERE pr.fornecedor_id = f.id
            ) AS total_resultados
          FROM fornecedores f
          WHERE f.id = ?
          LIMIT 1
        `, [id]);

        if (!rows.length) {
          return res.status(404).json({
            ok: false,
            error: 'Fornecedor não encontrado'
          });
        }

        return res.json({ ok: true, fornecedor: rows[0] });
      } catch (error) {
        console.error('Erro ao detalhar fornecedor:', error);
        return res.status(500).json({
          ok: false,
          error: 'Erro ao detalhar fornecedor'
        });
      }
    }
  );

  app.put(
    '/api/fornecedores/:id',
    autenticarToken,
    exigirPermissao('FORNECEDORES', 'editar'),
    async (req, res) => {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
          ok: false,
          error: 'Fornecedor inválido'
        });
      }

      const nome = texto(req.body.nome);
      const tipo = String(req.body.tipo || 'PESSOA').toUpperCase();
      const { categoriaFornecedor } = require('./cadastro-fornecedor');

      if (Object.hasOwn(req.body, 'categoria_fornecedor')) {
        try {
          categoriaFornecedor(req.body.categoria_fornecedor);
        } catch (erro) {
          return res.status(400).json({ ok: false, error: erro.message });
        }
      }
      if (!nome || !['PESSOA', 'EMPRESA', 'SISTEMA', 'API'].includes(tipo)) {
        return res.status(400).json({
          ok: false,
          error: 'Nome e tipo válido do fornecedor são obrigatórios'
        });
      }

      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        const [atuais] = await connection.query(`
          SELECT id, nome, contato, telefone, whatsapp, email, tipo,
                 horario_inicio, horario_fim, ativo, observacoes, cpf, cnpj, endereco, cliente_id, categoria_fornecedor
            FROM fornecedores
           WHERE id = ? LIMIT 1 FOR UPDATE
        `, [id]);
        if (!atuais.length) {
          await connection.rollback();
          return res.status(404).json({ ok: false, error: 'Fornecedor não encontrado' });
        }

        const vinculado = Boolean(atuais[0].cliente_id);
        const dadosComuns = vinculado ? atuais[0] : req.body;
        const tipoEfetivo = vinculado ? atuais[0].tipo : tipo;
        const identidade = identidadeFornecedor(dadosComuns, atuais[0]);
        const erroIdentidade = validarIdentidade(identidade, false, tipoEfetivo);
        if (erroIdentidade) {
          await connection.rollback();
          return res.status(400).json({ ok: false, error: erroIdentidade });
        }
        const depois = {
          ...atuais[0],
          ...identidade,
          nome: vinculado ? atuais[0].nome : nome,
          contato: texto(req.body.contato),
          telefone: texto(dadosComuns.telefone),
          whatsapp: texto(dadosComuns.whatsapp),
          email: texto(dadosComuns.email),
          tipo: tipoEfetivo,
          categoria_fornecedor: req.body.categoria_fornecedor ?? atuais[0].categoria_fornecedor,
          horario_inicio: texto(req.body.horario_inicio),
          horario_fim: texto(req.body.horario_fim),
          observacoes: texto(req.body.observacoes)
        };
        await connection.query(`
          UPDATE fornecedores
          SET
            nome = ?,
            contato = ?,
            telefone = ?,
            whatsapp = ?,
            email = ?,
            tipo = ?,
            horario_inicio = ?,
            horario_fim = ?,
            observacoes = ?, cpf = ?, cnpj = ?, endereco = ?, categoria_fornecedor = ?
          WHERE id = ?
        `, [depois.nome, depois.contato, depois.telefone, depois.whatsapp,
          depois.email, depois.tipo, depois.horario_inicio, depois.horario_fim,
          depois.observacoes, depois.cpf, depois.cnpj, depois.endereco, depois.categoria_fornecedor, id]);
        await registrarAuditoriaFornecedor(connection, req, {
          acao: 'EDITAR',
          entidadeId: id,
          descricao: 'Cadastro do fornecedor atualizado',
          antes: atuais[0],
          depois
        });
        await connection.commit();

        return res.json({
          ok: true,
          mensagem: 'Fornecedor atualizado com sucesso'
        });
      } catch (error) {
        await connection.rollback();
        console.error('Erro ao atualizar fornecedor:', error);
        return res.status(500).json({
          ok: false,
          error: 'Erro ao atualizar fornecedor'
        });
      } finally {
        connection.release();
      }
    }
  );

  app.patch(
    '/api/fornecedores/:id/status',
    autenticarToken,
    exigirPermissao('FORNECEDORES', 'editar'),
    async (req, res) => {
      const id = Number(req.params.id);
      const ativo = Number(req.body.ativo);

      if (!Number.isInteger(id) || id <= 0 || ![0, 1].includes(ativo)) {
        return res.status(400).json({
          ok: false,
          error: 'Dados inválidos'
        });
      }

      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        const [atuais] = await connection.query(
          `SELECT id, nome, ativo FROM fornecedores
            WHERE id = ? LIMIT 1 FOR UPDATE`,
          [id]
        );
        if (!atuais.length) {
          await connection.rollback();
          return res.status(404).json({ ok: false, error: 'Fornecedor não encontrado' });
        }
        await connection.query(
          'UPDATE fornecedores SET ativo = ? WHERE id = ?',
          [ativo, id]
        );
        await registrarAuditoriaFornecedor(connection, req, {
          acao: ativo ? 'ATIVAR' : 'BLOQUEAR',
          entidadeId: id,
          descricao: ativo ? 'Fornecedor ativado' : 'Fornecedor bloqueado',
          antes: atuais[0],
          depois: { ...atuais[0], ativo }
        });
        await connection.commit();

        return res.json({
          ok: true,
          mensagem: ativo
            ? 'Fornecedor ativado com sucesso'
            : 'Fornecedor bloqueado com sucesso'
        });
      } catch (error) {
        await connection.rollback();
        console.error('Erro ao alterar fornecedor:', error);
        return res.status(500).json({
          ok: false,
          error: 'Erro ao alterar status do fornecedor'
        });
      } finally {
        connection.release();
      }
    }
  );

  app.get(
    '/api/fornecedores/:id/servicos',
    autenticarToken,
    exigirPermissao('FORNECEDORES', 'visualizar'),
    async (req, res) => {
      const fornecedorId = Number(req.params.id);
      if (!Number.isInteger(fornecedorId) || fornecedorId <= 0) {
        return res.status(400).json({ ok: false, error: 'Fornecedor inválido' });
      }

      try {
        const [fornecedores] = await pool.query(
          'SELECT id, nome FROM fornecedores WHERE id = ? LIMIT 1',
          [fornecedorId]
        );
        if (!fornecedores.length) {
          return res.status(404).json({ ok: false, error: 'Fornecedor não encontrado' });
        }

        const [servicos] = await pool.query(`
          SELECT fs.id, fs.fornecedor_id, fs.codigo_servico, fs.descricao,
                 fs.marca, fs.modelo, fs.ano_inicio, fs.ano_fim, fs.custo,
                 fs.moeda, fs.prazo_estimado_minutos, fs.ativo,
                 s.nome AS servico_nome, s.ativo AS servico_ativo
            FROM fornecedor_servicos fs
            LEFT JOIN servicos s ON s.codigo = fs.codigo_servico
           WHERE fs.fornecedor_id = ?
           ORDER BY fs.ativo DESC, fs.codigo_servico, fs.marca, fs.modelo,
                    fs.ano_inicio, fs.id
        `, [fornecedorId]);
        const [catalogo] = await pool.query(`
          SELECT codigo, nome, categoria, marca, moeda
            FROM servicos
           WHERE ativo = 1
           ORDER BY nome, codigo
        `);

        return res.json({
          ok: true,
          fornecedor: fornecedores[0],
          total: servicos.length,
          dados: servicos,
          catalogo
        });
      } catch (error) {
        console.error('Erro ao listar serviços do fornecedor:', error);
        return res.status(500).json({
          ok: false,
          error: 'Erro ao consultar serviços do fornecedor'
        });
      }
    }
  );

  const salvarServicoFornecedor = criar => async (req, res) => {
    const fornecedorId = Number(req.params.id);
    const vinculoId = criar ? null : Number(req.params.servicoId);
    if (
      !Number.isInteger(fornecedorId) || fornecedorId <= 0 ||
      (!criar && (!Number.isInteger(vinculoId) || vinculoId <= 0))
    ) {
      return res.status(400).json({ ok: false, error: 'Identificador inválido' });
    }

    const validacao = validarServicoFornecedor(req.body || {});
    if (validacao.erro) {
      return res.status(400).json({ ok: false, error: validacao.erro });
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [fornecedores] = await connection.query(
        'SELECT id, categoria_fornecedor FROM fornecedores WHERE id = ? LIMIT 1 FOR UPDATE',
        [fornecedorId]
      );
      if (!fornecedores.length) {
        await connection.rollback();
        return res.status(404).json({ ok: false, error: 'Fornecedor não encontrado' });
      }

      if (fornecedores[0].categoria_fornecedor !== 'SERVICOS') {
        await connection.rollback();
        return res.status(400).json({ ok: false, error: 'Fornecedor de compras não pode receber regras de serviços' });
      }
      const dados = validacao.dados;
      const [catalogo] = await connection.query(
        'SELECT codigo, nome FROM servicos WHERE codigo = ? LIMIT 1',
        [dados.codigo_servico]
      );
      if (!catalogo.length) {
        await connection.rollback();
        return res.status(400).json({ ok: false, error: 'Serviço não cadastrado' });
      }
      dados.descricao = dados.descricao || catalogo[0].nome;

      let antes = null;
      if (!criar) {
        const [atuais] = await connection.query(
          `SELECT id, fornecedor_id, codigo_servico, descricao, marca, modelo,
                  ano_inicio, ano_fim, custo, moeda, prazo_estimado_minutos, ativo
             FROM fornecedor_servicos
            WHERE id = ? AND fornecedor_id = ? LIMIT 1 FOR UPDATE`,
          [vinculoId, fornecedorId]
        );
        if (!atuais.length) {
          await connection.rollback();
          return res.status(404).json({ ok: false, error: 'Serviço do fornecedor não encontrado' });
        }
        antes = atuais[0];
      }

      const [duplicados] = await connection.query(
        `SELECT id FROM fornecedor_servicos
          WHERE fornecedor_id = ? AND codigo_servico = ?
            AND marca <=> ? AND modelo <=> ?
            AND ano_inicio <=> ? AND ano_fim <=> ?
            AND (? IS NULL OR id <> ?)
          LIMIT 1 FOR UPDATE`,
        [fornecedorId, dados.codigo_servico, dados.marca, dados.modelo,
         dados.ano_inicio, dados.ano_fim, vinculoId, vinculoId]
      );
      if (duplicados.length) {
        await connection.rollback();
        return res.status(409).json({
          ok: false,
          error: 'Já existe uma regra para esse serviço, marca, modelo e período'
        });
      }

      let id = vinculoId;
      if (criar) {
        id = await inserirVinculoFornecedor(connection, fornecedorId, dados);
      } else {
        await connection.query(`
          UPDATE fornecedor_servicos
             SET codigo_servico = ?, descricao = ?, marca = ?, modelo = ?,
                 ano_inicio = ?, ano_fim = ?, custo = ?, moeda = ?,
                 prazo_estimado_minutos = ?, ativo = ?
           WHERE id = ? AND fornecedor_id = ?
        `, [dados.codigo_servico, dados.descricao, dados.marca, dados.modelo,
          dados.ano_inicio, dados.ano_fim, dados.custo, dados.moeda,
          dados.prazo_estimado_minutos, dados.ativo, id, fornecedorId]);
      }

      const depois = { id, fornecedor_id: fornecedorId, ...dados };
      await registrarAuditoriaFornecedor(connection, req, {
        acao: criar ? 'CRIAR_SERVICO' : 'EDITAR_SERVICO',
        entidade: 'fornecedor_servicos',
        entidadeId: id,
        descricao: criar
          ? 'Serviço vinculado ao fornecedor'
          : 'Serviço do fornecedor atualizado',
        antes,
        depois
      });

      await connection.commit();
      return res.status(criar ? 201 : 200).json({
        ok: true,
        servico_id: id,
        mensagem: criar
          ? 'Serviço vinculado ao fornecedor'
          : 'Serviço do fornecedor atualizado'
      });
    } catch (error) {
      await connection.rollback();
      console.error('Erro ao salvar serviço do fornecedor:', error);
      return res.status(500).json({ ok: false, error: 'Erro ao salvar serviço do fornecedor' });
    } finally {
      connection.release();
    }
  };

  async function inserirVinculoFornecedor(connection, fornecedorId, dados) {
    const [resultado] = await connection.query(`
      INSERT INTO fornecedor_servicos
        (fornecedor_id, codigo_servico, descricao, marca, modelo,
         ano_inicio, ano_fim, custo, moeda, prazo_estimado_minutos, ativo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [fornecedorId, dados.codigo_servico, dados.descricao, dados.marca,
      dados.modelo, dados.ano_inicio, dados.ano_fim, dados.custo,
      dados.moeda, dados.prazo_estimado_minutos, dados.ativo]);
    return resultado.insertId;
  }

  app.patch('/api/senheiros/:id/linha', autenticarToken, exigirPermissao('FORNECEDORES', 'editar'),
    async (req, res) => {
      const id = Number(req.params.id);
      const { fornecedor = {}, vinculo = {}, vinculo_id: vinculoId } = req.body || {};
      const camposFornecedor = ['nome', 'cpf', 'cnpj', 'horario_inicio', 'horario_fim',
        'whatsapp', 'telefone', 'email', 'observacoes', 'forma_comunicacao', 'ativo'];
      const camposVinculo = ['codigo_servico', 'descricao', 'marca', 'custo', 'moeda', 'prazo_estimado_minutos', 'ativo'];
      const objetoValido = (objeto, permitidos) => objeto && typeof objeto === 'object' &&
        !Array.isArray(objeto) && Object.keys(objeto).every(campo => permitidos.includes(campo));
      if (!Number.isSafeInteger(id) || id < 1 || !objetoValido(fornecedor, camposFornecedor) ||
          !objetoValido(vinculo, camposVinculo) ||
          (Object.keys(vinculo).length && (!Number.isSafeInteger(vinculoId) || vinculoId < 1))) {
        return res.status(400).json({ ok: false, error: 'Alterações da linha inválidas.' });
      }

      const rejeitar = (status, mensagem) => {
        throw Object.assign(new Error(mensagem), { status });
      };
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        const [[atual]] = await connection.query(
          'SELECT * FROM fornecedores WHERE id = ? AND categoria_fornecedor = ? FOR UPDATE', [id, 'SERVICOS']
        );
        if (!atual) rejeitar(404, 'Senheiro não encontrado.');
        if (Object.keys(fornecedor).length) {
          if (atual.cliente_id && ['nome', 'cpf', 'cnpj', 'whatsapp', 'telefone', 'email']
            .some(campo => Object.hasOwn(fornecedor, campo))) {
            rejeitar(409, 'Edite os dados de identificação no cadastro do cliente vinculado.');
          }
          const alteracoes = Object.fromEntries(Object.entries(fornecedor).map(([campo, valor]) =>
            [campo, campo === 'ativo' ? booleano(valor) : texto(valor)]));
          if (Object.hasOwn(alteracoes, 'ativo') && ![0, 1].includes(alteracoes.ativo)) {
            rejeitar(400, 'Status do senheiro inválido.');
          }
          if (Object.hasOwn(alteracoes, 'forma_comunicacao')) {
            alteracoes.forma_comunicacao = formaComunicacaoFornecedor(alteracoes.forma_comunicacao);
          }
          const dados = { ...atual, ...alteracoes };
          const identidade = identidadeFornecedor(dados);
          if (['PESSOA', 'EMPRESA'].includes(atual.tipo) &&
              ['cpf', 'cnpj'].some(campo => Object.hasOwn(alteracoes, campo))) {
            if (identidade.cpf) alteracoes.tipo = 'PESSOA';
            else if (identidade.cnpj) alteracoes.tipo = 'EMPRESA';
          }
          const erro = validarIdentidade(identidade, false, alteracoes.tipo || atual.tipo);
          if (!dados.nome || erro) rejeitar(400, erro || 'Informe o nome do senheiro.');
          for (const campo of ['cpf', 'cnpj']) {
            if (Object.hasOwn(alteracoes, campo)) alteracoes[campo] = identidade[campo];
          }
          await connection.query('UPDATE fornecedores SET ? WHERE id = ?', [alteracoes, id]);
          await registrarAuditoriaFornecedor(connection, req, {
            acao: 'EDITAR', entidadeId: id, descricao: 'Cadastro do senheiro atualizado',
            antes: atual, depois: { ...atual, ...alteracoes }
          });
        }

        if (Object.keys(vinculo).length) {
          const [[antes]] = await connection.query(
            'SELECT * FROM fornecedor_servicos WHERE id = ? AND fornecedor_id = ? FOR UPDATE', [vinculoId, id]
          );
          if (!antes) rejeitar(404, 'Serviço do senheiro não encontrado.');
          const { dados, erro } = validarServicoFornecedor({ ...antes, ...vinculo });
          if (erro) rejeitar(400, erro);
          const [[servico]] = await connection.query('SELECT nome FROM servicos WHERE codigo = ?', [dados.codigo_servico]);
          if (!servico) rejeitar(400, 'Serviço não cadastrado.');
          dados.descricao ||= servico.nome;
          const [[duplicado]] = await connection.query(
            `SELECT id FROM fornecedor_servicos
              WHERE fornecedor_id = ? AND codigo_servico = ? AND marca <=> ? AND modelo <=> ?
                AND ano_inicio <=> ? AND ano_fim <=> ? AND id <> ? LIMIT 1 FOR UPDATE`,
            [id, dados.codigo_servico, dados.marca, dados.modelo, dados.ano_inicio, dados.ano_fim, vinculoId]
          );
          if (duplicado) rejeitar(409, 'Já existe uma regra para esse serviço, marca, modelo e período.');
          await connection.query('UPDATE fornecedor_servicos SET ? WHERE id = ? AND fornecedor_id = ?',
            [dados, vinculoId, id]);
          await registrarAuditoriaFornecedor(connection, req, {
            acao: 'EDITAR_SERVICO', entidade: 'fornecedor_servicos', entidadeId: vinculoId,
            descricao: 'Serviço do senheiro atualizado', antes, depois: { ...antes, ...dados }
          });
        }
        await connection.commit();
        return res.json({ ok: true });
      } catch (erro) {
        await connection.rollback();
        if (erro.status) return res.status(erro.status).json({ ok: false, error: erro.message });
        if (erro.code === 'ER_DUP_ENTRY') {
          return res.status(409).json({ ok: false, error: 'CPF ou CNPJ já cadastrado como fornecedor.' });
        }
        console.error('Erro ao salvar linha do senheiro:', erro.code || erro.name);
        return res.status(500).json({ ok: false, error: 'Erro ao salvar a linha do senheiro.' });
      } finally {
        connection.release();
      }
    });

  app.post('/api/senheiros/com-servicos', autenticarToken,
    exigirPermissao('FORNECEDORES', 'criar'), exigirPermissao('FORNECEDORES', 'editar'),
    async (req, res) => {
      const corpo = req.body || {};
      const tipo = String(corpo.tipo || 'PESSOA').toUpperCase();
      if (!texto(corpo.nome) || !['PESSOA', 'EMPRESA'].includes(tipo)) {
        return res.status(400).json({ ok: false, error: 'Informe o nome e o tipo do senheiro.' });
      }
      const erroIdentidade = validarIdentidade(identidadeFornecedor(corpo), true, tipo);
      if (erroIdentidade) return res.status(400).json({ ok: false, error: erroIdentidade });
      if (!Array.isArray(corpo.vinculos) || !corpo.vinculos.length || corpo.vinculos.length > 100) {
        return res.status(400).json({ ok: false, error: 'Informe de 1 a 100 serviços.' });
      }

      const vinculos = [];
      const unicos = new Set();
      for (const [indice, item] of corpo.vinculos.entries()) {
        const entrada = { codigo_servico: item?.codigo_servico, marca: item?.marca, custo: item?.custo,
          moeda: item?.moeda, prazo_estimado_minutos: item?.prazo_estimado_minutos };
        const { dados, erro } = validarServicoFornecedor(entrada);
        if (erro || !dados?.marca || texto(entrada.custo) === null) {
          return res.status(400).json({ ok: false,
            error: `Vínculo ${indice + 1}: ${erro || 'preencha o serviço, a marca e o custo.'}` });
        }
        const marca = dados.marca.normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase();
        const chave = JSON.stringify([dados.codigo_servico, marca]);
        if (unicos.has(chave)) {
          return res.status(409).json({ ok: false, error: `Vínculo ${indice + 1}: serviço e marca repetidos.` });
        }
        unicos.add(chave);
        vinculos.push(dados);
      }

      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        const codigos = [...new Set(vinculos.map(item => item.codigo_servico))];
        const [servicos] = await connection.query(
          'SELECT codigo, nome FROM servicos WHERE ativo = 1 AND codigo IN (?) FOR SHARE', [codigos]
        );
        const nomes = new Map(servicos.map(item => [item.codigo, item.nome]));
        if (nomes.size !== codigos.length) {
          await connection.rollback();
          return res.status(409).json({ ok: false, error: 'Um serviço do catálogo foi desativado. Atualize a lista.' });
        }
        const fornecedorId = await inserirFornecedor(connection, req, {
          ...corpo, tipo, categoria_fornecedor: 'SERVICOS'
        });
        for (const vinculo of vinculos) {
          const dados = { ...vinculo, descricao: nomes.get(vinculo.codigo_servico) };
          const id = await inserirVinculoFornecedor(connection, fornecedorId, dados);
          await registrarAuditoriaFornecedor(connection, req, {
            acao: 'CRIAR_SERVICO', entidade: 'fornecedor_servicos', entidadeId: id,
            descricao: 'Serviço vinculado ao fornecedor', antes: null,
            depois: { id, fornecedor_id: fornecedorId, ...dados }
          });
        }
        await connection.commit();
        return res.status(201).json({ ok: true, fornecedor_id: fornecedorId });
      } catch (erro) {
        await connection.rollback();
        if (erro.status === 400) return res.status(400).json({ ok: false, error: erro.message });
        if (erro.code === 'ER_DUP_ENTRY') {
          return res.status(409).json({ ok: false, error: 'CPF ou CNPJ já cadastrado como fornecedor.' });
        }
        console.error('Erro ao cadastrar senheiro com serviços:', erro.code || erro.name);
        return res.status(500).json({ ok: false, error: 'Erro ao cadastrar senheiro e serviços.' });
      } finally {
        connection.release();
      }
    });

  app.post(
    '/api/fornecedores/:id/servicos',
    autenticarToken,
    exigirPermissao('FORNECEDORES', 'editar'),
    salvarServicoFornecedor(true)
  );

  app.put(
    '/api/fornecedores/:id/servicos/:servicoId',
    autenticarToken,
    exigirPermissao('FORNECEDORES', 'editar'),
    salvarServicoFornecedor(false)
  );
};
