function cadastroEmSimulacao() {
  return process.env.CADASTRO_SIMULACAO === 'true' &&
    process.env.DB_NAME === 'central_mykey_test';
}

function texto(valor) {
  return String(valor ?? '').trim() || null;
}

function identidadeFornecedor(dados, atual = {}) {
  return {
    cpf: 'cpf' in dados ? texto(dados.cpf)?.replace(/\D/g, '') || null : atual.cpf ?? null,
    cnpj: 'cnpj' in dados ? texto(dados.cnpj)?.replace(/\D/g, '') || null : atual.cnpj ?? null,
    endereco: 'endereco' in dados ? texto(dados.endereco) : atual.endereco ?? null
  };
}

function validarIdentidade({ cpf, cnpj, endereco }, obrigatoria, tipo) {
  if (cpf && cnpj) return 'Informe apenas CPF ou CNPJ';
  const simulacao = cadastroEmSimulacao();
  if ((cpf && (simulacao ? cpf.length > 11 : cpf.length !== 11)) ||
      (cnpj && (simulacao ? cnpj.length > 14 : cnpj.length !== 14))) {
    return 'CPF ou CNPJ inválido';
  }
  if (!simulacao && ((cpf && tipo === 'EMPRESA') || (cnpj && tipo === 'PESSOA'))) {
    return 'O documento deve corresponder ao tipo selecionado';
  }
  if (obrigatoria && !simulacao && (!endereco || (!cpf && !cnpj))) return 'Informe documento e endereço';
  if (endereco?.length > 255) return 'O endereço deve ter até 255 caracteres';
  return null;
}

function categoriaFornecedor(valor = 'SERVICOS') {
  if (valor === 'SERVICOS' || valor === 'COMPRAS') return valor;
  const erro = new Error('Selecione Serviços ou Compras para o fornecedor');
  erro.status = 400;
  throw erro;
}

function formaComunicacaoFornecedor(valor) {
  const forma = texto(valor);
  if (forma === null || ['WHATSAPP_GRUPO', 'WHATSAPP_INDIVIDUAL', 'SITE_FORNECEDOR', 'CELULAR_APP'].includes(forma)) {
    return forma;
  }
  throw Object.assign(new Error('Selecione uma forma de comunicação válida.'), { status: 400 });
}

async function inserirFornecedor(conexao, req, dados, clienteId = null) {
  const identidade = identidadeFornecedor(dados);
  const campos = {
    nome: texto(dados.nome), contato: texto(dados.contato),
    telefone: texto(dados.telefone), whatsapp: texto(dados.whatsapp),
    email: texto(dados.email), tipo: dados.tipo,
    horario_inicio: texto(dados.horario_inicio), horario_fim: texto(dados.horario_fim),
    observacoes: texto(dados.observacoes), ...identidade, cliente_id: clienteId,
    categoria_fornecedor: categoriaFornecedor(dados.categoria_fornecedor)
  };
  const temFormaComunicacao = Object.hasOwn(dados, 'forma_comunicacao');
  if (temFormaComunicacao) campos.forma_comunicacao = formaComunicacaoFornecedor(dados.forma_comunicacao);
  const [resultado] = await conexao.query(
    `INSERT INTO fornecedores (nome, contato, telefone, whatsapp, email, tipo,
      horario_inicio, horario_fim, observacoes, cpf, cnpj, endereco, cliente_id, categoria_fornecedor${temFormaComunicacao ? ', forma_comunicacao' : ''})
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?${temFormaComunicacao ? ', ?' : ''})`,
    Object.values(campos)
  );
  await conexao.query(
    `INSERT INTO auditoria (usuario_id, modulo, acao, entidade, entidade_id,
      descricao, dados_antes, dados_depois, ip)
      VALUES (?, 'FORNECEDORES', 'CRIAR', 'fornecedores', ?, 'Fornecedor cadastrado', NULL, ?, ?)`,
    [req.usuario?.id || null, String(resultado.insertId),
      JSON.stringify({ id: resultado.insertId, ativo: 1, ...campos }), req.ip || null]
  );
  return resultado.insertId;
}

module.exports = { cadastroEmSimulacao, categoriaFornecedor, identidadeFornecedor, validarIdentidade, formaComunicacaoFornecedor, inserirFornecedor };
