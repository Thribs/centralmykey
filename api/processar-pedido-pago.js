'use strict';

const { acertoPendente, MENSAGEM_ACERTO } = require('./acerto-senha-pedido');
const { consultarSenhaManual } = require('./consulta-banco-senhas');
const { buscarSenhaFonteVerdade } = require('./consulta-api-joelpires');
const {
  agendarConsultaFornecedor
} = require('./agendar-consulta-fornecedor');
const { selecionarFornecedor } = require('./selecionar-fornecedor');
const {
  agendarEntregaCliente
} = require('./agendar-entrega-cliente');

async function registrarHistorico(connection, pedidoId, usuarioId, tipo, descricao, dados) {
  await connection.query(
    `INSERT INTO pedido_historico (pedido_id, usuario_id, tipo, descricao, dados)
     VALUES (?, ?, ?, ?, ?)`,
    [pedidoId, usuarioId, tipo, descricao, JSON.stringify(dados)]
  );
}

module.exports = async function processarPedidoPago(connection, pedidoId, usuarioId, { novaConsulta = false } = {}) {
  const [pedidos] = await connection.query(
    `SELECT p.id, p.protocolo, p.chassi, p.marca, p.modelo, p.ano, p.status, p.campos_operacionais,
            s.codigo AS codigo_servico, s.marca AS marca_servico,
            c.telefone, c.telefone_normalizado,
            (SELECT ct.telefone_normalizado
               FROM cliente_telefones ct
              WHERE ct.cliente_id = c.id
              ORDER BY ct.id LIMIT 1) AS telefone_alternativo
       FROM pedidos_senha p
       INNER JOIN servicos s ON s.id = p.servico_id
       INNER JOIN clientes c ON c.id = p.cliente_id
      WHERE p.id = ? LIMIT 1 FOR UPDATE`, [pedidoId]
  );
  if (!pedidos.length) throw new Error('Pedido pago nao encontrado');
  const pedido = pedidos[0];
  const campos = typeof pedido.campos_operacionais === 'string'
    ? JSON.parse(pedido.campos_operacionais) : pedido.campos_operacionais;
  const somenteCache = campos?.reaproveitar_senha === true;
  const acerto = acertoPendente(campos);
  if (acerto && novaConsulta) return { status: pedido.status, mensagem: MENSAGEM_ACERTO, nova_consulta: true };
  const entradaConsulta = {
    chassi: pedido.chassi,
    codigoServico: pedido.codigo_servico,
    marca: pedido.codigo_servico === 'GM_SENHA' ? 'GM' : (pedido.marca || pedido.marca_servico),
    modelo: pedido.modelo,
    ano: pedido.ano,
    senhaId: campos?.banco_senha_id
  };
  const consulta = acerto ? { status: 'NAO_ENCONTRADO' }
    : somenteCache ? await consultarSenhaManual(connection, entradaConsulta)
      : await buscarSenhaFonteVerdade(connection, entradaConsulta);

  if (novaConsulta && consulta.status !== 'ENCONTRADO') {
    const motivos = {
      NAO_ENCONTRADO: somenteCache
        ? 'A senha reaproveitada não está mais disponível no banco.'
        : 'Nenhuma senha foi localizada para o chassi informado.',
      CONFLITO: 'Há senhas divergentes para o chassi informado. Confira os dados do veículo.',
      DADOS_INVALIDOS: 'A API Joel Pires rejeitou os dados informados. Use Corrigir dados.',
      INDISPONIVEL: 'A API Joel Pires está indisponível no momento. Tente novamente mais tarde.',
      MONTADORA_NAO_CONFIGURADA: 'A montadora não está configurada na API Joel Pires.'
    };
    const mensagem = motivos[consulta.status] || 'A consulta não retornou um resultado válido.';
    await registrarHistorico(connection, pedido.id, usuarioId, 'NOVA_CONSULTA_FALHOU', mensagem,
      { motivo: consulta.status });
    return { status: 'AGUARDANDO_DADOS', mensagem, nova_consulta: true };
  }

  if (somenteCache && consulta.status !== 'ENCONTRADO') {
    const mensagem = 'A senha para reaproveitamento não está mais disponível. Selecione um senheiro compatível.';
    await connection.query(
      "UPDATE pedidos_senha SET status='AGUARDANDO_DADOS' WHERE id=?", [pedido.id]
    );
    await registrarHistorico(connection, pedido.id, usuarioId, 'REAPROVEITAMENTO_INDISPONIVEL', mensagem, {});
    return { status: 'AGUARDANDO_DADOS', mensagem };
  }

  if (consulta.status === 'CONFLITO') {
    await connection.query(
      `UPDATE pedidos_senha SET status='AGUARDANDO_DADOS', custo=0,
       fornecedor_id=NULL, origem_id=NULL WHERE id=?`, [pedido.id]
    );
    await registrarHistorico(connection, pedido.id, usuarioId, 'CONFLITO_BASE_DADOS',
      'Senhas divergentes para o mesmo produto e final de chassi', consulta);
    return { status: 'AGUARDANDO_DADOS', origem: consulta.origem, conflito: true };
  }

  if (consulta.status === 'DADOS_INVALIDOS') {
    await connection.query(
      `UPDATE pedidos_senha SET status='AGUARDANDO_DADOS', custo=0,
       fornecedor_id=NULL, origem_id=NULL WHERE id=?`, [pedido.id]
    );
    await registrarHistorico(connection, pedido.id, usuarioId,
      'DADOS_INVALIDOS_API_JOELPIRES',
      'Dados rejeitados pela API Joel Pires; fornecedor externo nao acionado',
      consulta);
    return {
      status: 'AGUARDANDO_DADOS',
      origem: 'API_JOELPIRES',
      dados_invalidos: true,
      mensagem: consulta.mensagem
    };
  }

  if (consulta.status === 'ENCONTRADO') {
    const senha = consulta.senha;
    let origemAtendimentoId = senha.origem_id;
    if (!somenteCache) {
      const [origens] = await connection.query(
        `SELECT id FROM origens_senha WHERE codigo='API' AND ativo=1 LIMIT 1`
      );
      if (!origens.length) throw new Error('Origem API nao configurada');
      origemAtendimentoId = origens[0].id;
    }
    await connection.query(
      `UPDATE banco_senhas SET quantidade_usos=quantidade_usos+1 WHERE id=?`, [senha.id]
    );
    await connection.query(
      `UPDATE pedidos_senha SET status='CONCLUIDO', custo=0, fornecedor_id=NULL,
       origem_id=?, concluido_em=NOW() WHERE id=?`, [origemAtendimentoId, pedido.id]
    );
    const [registroResultado] = await connection.query(
      `INSERT INTO pedido_resultados
       (pedido_id,banco_senha_id,origem_id,fornecedor_id,codigo_mecanico,
        codigo_imobilizador,codigo_radio,pin,resultado,custo,status)
       VALUES (?,?,?,NULL,?,?,?,?,?,0,'CONFIRMADO')`,
      [pedido.id, senha.id, origemAtendimentoId, senha.codigo_mecanico,
       senha.codigo_imobilizador, senha.codigo_radio, senha.pin,
       JSON.stringify({ origem_atendimento: consulta.origem,
         origem_historica_id: senha.origem_id,
         fornecedor_historico_id: senha.fornecedor_id,
         codigo_alarme: senha.codigo_alarme,
         confiabilidade: senha.confiabilidade, final8: consulta.final8 })]
    );
    const entrega = novaConsulta ? null : await agendarEntregaCliente(connection, {
      pedido,
      cliente: {
        telefone_normalizado:
          pedido.telefone_normalizado || pedido.telefone_alternativo,
        telefone: pedido.telefone
      },
      resultado: {
        id: registroResultado.insertId,
        codigo_mecanico: senha.codigo_mecanico,
        codigo_imobilizador: senha.codigo_imobilizador,
        codigo_radio: senha.codigo_radio,
        pin: senha.pin,
        resultado: { codigo_alarme: senha.codigo_alarme }
      },
      usuarioId
    });
    await registrarHistorico(connection, pedido.id, usuarioId, 'PROCESSADO_APOS_PAGAMENTO',
      somenteCache ? 'Senha reaproveitada do Banco de senhas após pagamento' : 'Senha localizada pela API Joel Pires apos pagamento',
      { status: 'CONCLUIDO', origem: consulta.origem, banco_senha_id: senha.id,
        contingencia: Boolean(consulta.contingencia),
        entrega_id: entrega?.id ?? null, entrega_status: entrega?.status ?? null });
    return { status: 'CONCLUIDO', origem: consulta.origem,
      resultado_automatico: true, contingencia: Boolean(consulta.contingencia),
      entrega };
  }

  if (consulta.status === 'INDISPONIVEL') {
    await connection.query(
      `UPDATE pedidos_senha SET status='ABERTO',custo=0,
       fornecedor_id=NULL,origem_id=NULL WHERE id=?`, [pedido.id]
    );
    await registrarHistorico(connection, pedido.id, usuarioId,
      'API_JOELPIRES_INDISPONIVEL',
      'API Joel Pires indisponivel; fornecedor externo nao acionado', consulta);
    return { status: 'ABERTO', origem: 'API_JOELPIRES',
      api_indisponivel: true, aguardando_reprocessamento: true };
  }

  if (consulta.status === 'MONTADORA_NAO_CONFIGURADA') {
    await connection.query(
      `UPDATE pedidos_senha SET status='ABERTO',custo=0,
       fornecedor_id=NULL,origem_id=NULL WHERE id=?`, [pedido.id]
    );
    await registrarHistorico(connection, pedido.id, usuarioId,
      'MONTADORA_API_NAO_CONFIGURADA',
      'Montadora sem correspondencia configurada na API Joel Pires',
      { marca: pedido.marca || pedido.marca_servico || null });
    return { status: 'ABERTO', origem: 'API_JOELPIRES',
      montadora_nao_configurada: true, aguardando_configuracao: true };
  }

  const fornecedor = await selecionarFornecedor(
    connection,
    pedido.codigo_servico,
    acerto ? { fornecedorId: campos.senheiro.id } : undefined
  );
  if (fornecedor) {
    const [origens] = await connection.query(
      `SELECT id FROM origens_senha WHERE codigo='FORNECEDOR' AND ativo=1 LIMIT 1`
    );
    const origemId = origens.length ? origens[0].id : null;
    await connection.query(
      `UPDATE pedidos_senha SET status='EM_CONSULTA',fornecedor_id=?,origem_id=?,custo=? WHERE id=?`,
      [fornecedor.fornecedor_id, origemId, Number(fornecedor.custo), pedido.id]
    );
    const comunicacao = await agendarConsultaFornecedor(connection, {
      pedido,
      fornecedor,
      usuarioId,
      novaConsulta
    });
    await registrarHistorico(connection, pedido.id, usuarioId, 'PROCESSADO_APOS_PAGAMENTO',
      'Pedido encaminhado ao fornecedor apos busca no banco de dados',
      { status: 'EM_CONSULTA', fornecedor_id: fornecedor.fornecedor_id,
        fornecedor: fornecedor.fornecedor, custo: Number(fornecedor.custo),
        comunicacao_id: comunicacao.id,
        envio_status: comunicacao.status });
    return { status: 'EM_CONSULTA', origem: 'FORNECEDOR',
      fornecedor_id: fornecedor.fornecedor_id, fornecedor: fornecedor.fornecedor,
      custo: Number(fornecedor.custo), comunicacao };
  }
  await connection.query(
    `UPDATE pedidos_senha SET status='ABERTO',custo=0,fornecedor_id=NULL,origem_id=NULL WHERE id=?`,
    [pedido.id]
  );
  await registrarHistorico(connection, pedido.id, usuarioId, 'FORNECEDOR_GM_INDISPONIVEL',
    'Pagamento confirmado, mas nenhum fornecedor esta disponivel',
    { status: 'ABERTO', aguardando_fornecedor: true,
      origem_consulta: consulta.origem || 'API_JOELPIRES' });
  return { status: 'ABERTO', origem: null, aguardando_fornecedor: true };
};
