import { requisitar } from './http.js';

export const API_URL =
  import.meta.env?.VITE_API_URL ||
  'https://api-central.aiepires.com.br';

export async function lerResposta(resposta) {
  const dados = await resposta.json().catch(() => ({}));

  if (!resposta.ok) {
    const requestId = dados.request_id ||
      resposta.headers?.get?.('x-request-id') || null;
    const mensagem = dados.error || 'Não foi possível concluir a solicitação';
    const erro = new Error(requestId
      ? `${mensagem} (referência: ${requestId})`
      : mensagem);
    erro.status = resposta.status;
    erro.codigo = dados.codigo || null;
    erro.requestId = requestId;
    erro.dados = dados;
    throw erro;
  }

  return dados;
}

export async function fazerLogin(login, senha) {
  const resposta = await requisitar(`${API_URL}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ login, senha })
  });

  return lerResposta(resposta);
}

export async function buscarSessao(token) {
  const resposta = await requisitar(`${API_URL}/api/auth/me`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

  return lerResposta(resposta);
}

export async function buscarGlobal(token, termo) {
  const parametros = new URLSearchParams({ termo });
  const resposta = await requisitar(
    `${API_URL}/api/busca-global?${parametros.toString()}`,
    { headers: cabecalhoAutenticado(token) }
  );
  return lerResposta(resposta);
}

export async function buscarResumoNotificacoes(token) {
  const resposta = await requisitar(`${API_URL}/api/notificacoes/resumo`, {
    headers: cabecalhoAutenticado(token)
  });
  return lerResposta(resposta);
}

export async function listarNotificacoes(token, limite = 20) {
  const resposta = await requisitar(
    `${API_URL}/api/notificacoes?limite=${encodeURIComponent(limite)}`,
    { headers: cabecalhoAutenticado(token) }
  );
  return lerResposta(resposta);
}

export async function marcarNotificacaoLida(token, notificacaoId) {
  const resposta = await requisitar(
    `${API_URL}/api/notificacoes/${notificacaoId}/ler`,
    {
      method: 'PATCH',
      headers: cabecalhoAutenticado(token)
    }
  );
  return lerResposta(resposta);
}

export async function marcarTodasNotificacoesLidas(token) {
  const resposta = await requisitar(`${API_URL}/api/notificacoes/ler-todas`, {
    method: 'POST',
    headers: cabecalhoAutenticado(token)
  });
  return lerResposta(resposta);
}

export async function listarAuditoria(token, filtros = {}) {
  const parametros = new URLSearchParams();
  for (const [chave, valor] of Object.entries(filtros)) {
    if (valor !== '' && valor !== null && valor !== undefined) {
      parametros.set(chave, valor);
    }
  }
  const resposta = await requisitar(
    `${API_URL}/api/auditoria?${parametros.toString()}`,
    { headers: cabecalhoAutenticado(token) }
  );
  return lerResposta(resposta);
}

export async function buscarFiltrosAuditoria(token) {
  const resposta = await requisitar(`${API_URL}/api/auditoria/filtros`, {
    headers: cabecalhoAutenticado(token)
  });
  return lerResposta(resposta);
}


export async function trocarSenha(token, senhaAtual, novaSenha) {
  const resposta = await requisitar(`${API_URL}/api/auth/trocar-senha`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({
      senha_atual: senhaAtual,
      nova_senha: novaSenha
    })
  });

  return lerResposta(resposta);
}


function cabecalhoAutenticado(token, adicionais = {}) {
  return {
    Authorization: `Bearer ${token}`,
    ...adicionais
  };
}

export async function listarAtendimentos(token, filtros = {}) {
  const parametros = new URLSearchParams();

  if (filtros.status) parametros.set('status', filtros.status);
  if (filtros.modo) parametros.set('modo', filtros.modo);
  if (filtros.meus) parametros.set('meus', 'true');
  if (filtros.busca) parametros.set('busca', filtros.busca);

  const consulta = parametros.toString();
  const resposta = await requisitar(
    `${API_URL}/api/atendimentos${consulta ? `?${consulta}` : ''}`,
    {
      headers: cabecalhoAutenticado(token)
    }
  );

  return lerResposta(resposta);
}

export async function buscarAtendimento(token, atendimentoId) {
  const resposta = await requisitar(
    `${API_URL}/api/atendimentos/${atendimentoId}`,
    {
      headers: cabecalhoAutenticado(token)
    }
  );

  return lerResposta(resposta);
}

export async function assumirAtendimento(token, atendimentoId) {
  const resposta = await requisitar(
    `${API_URL}/api/atendimentos/${atendimentoId}/assumir`,
    {
      method: 'POST',
      headers: cabecalhoAutenticado(token)
    }
  );

  return lerResposta(resposta);
}


export async function enviarNotaInterna(token, atendimentoId, texto) {
  const resposta = await requisitar(
    `${API_URL}/api/atendimentos/${atendimentoId}/mensagens/interna`,
    {
      method: 'POST',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify({ texto })
    }
  );

  return lerResposta(resposta);
}

export async function enviarMensagemWhatsapp(
  token,
  atendimentoId,
  texto
) {
  const resposta = await requisitar(
    `${API_URL}/api/atendimentos/${atendimentoId}/mensagens/whatsapp`,
    {
      method: 'POST',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify({ texto })
    }
  );

  return lerResposta(resposta);
}


export async function alterarStatusAtendimento(
  token,
  atendimentoId,
  status,
  observacao = ''
) {
  const resposta = await requisitar(
    `${API_URL}/api/atendimentos/${atendimentoId}/status`,
    {
      method: 'PATCH',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify({ status, observacao })
    }
  );

  return lerResposta(resposta);
}


export async function listarAtendentesDisponiveis(token) {
  const resposta = await requisitar(
    `${API_URL}/api/atendentes-disponiveis`,
    {
      headers: cabecalhoAutenticado(token)
    }
  );

  return lerResposta(resposta);
}

export async function transferirAtendimento(
  token,
  atendimentoId,
  paraUsuarioId,
  motivo
) {
  const resposta = await requisitar(
    `${API_URL}/api/atendimentos/${atendimentoId}/transferir`,
    {
      method: 'POST',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify({
        para_usuario_id: Number(paraUsuarioId),
        motivo
      })
    }
  );

  return lerResposta(resposta);
}

export async function consultarPlacaPedido(token, placa) {
  const resposta = await requisitar(API_URL + '/api/pedidos/consultar-placa', {
    method: 'POST',
    headers: { ...cabecalhoAutenticado(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ placa })
  });
  return lerResposta(resposta);
}

export async function listarConsultasPlacas(token, pagina) {
  const parametros = new URLSearchParams({ pagina });
  const resposta = await requisitar(
    `${API_URL}/api/pedidos/consultas-placas?${parametros}`,
    { headers: cabecalhoAutenticado(token) }
  );
  return lerResposta(resposta);
}

export async function buscarResumoPedidos(token, { periodo, dataInicio, dataFim } = {}) {
  const parametros = new URLSearchParams({ periodo: periodo === 'hoje' ? 'hoje' : 'todos' });
  if (dataInicio) parametros.set('data_inicio', dataInicio);
  if (dataFim) parametros.set('data_fim', dataFim);
  const resposta = await requisitar(
    `${API_URL}/api/fila-pedidos/resumo?${parametros}`,
    {
      cache: 'no-store',
      headers: cabecalhoAutenticado(token)
    }
  );

  return lerResposta(resposta);
}

export async function listarFilaPedidos(token, filtros = {}) {
  const parametros = new URLSearchParams();

  if (filtros.status) {
    parametros.set('status', filtros.status);
  }

  if (filtros.busca) {
    parametros.set('busca', filtros.busca);
  }

  if (filtros.fornecedorId) {
    parametros.set('fornecedor_id', filtros.fornecedorId);
  }

  if (filtros.clienteId) {
    parametros.set('cliente_id', filtros.clienteId);
  }

  if (filtros.periodo === 'hoje') parametros.set('periodo', 'hoje');
  if (filtros.dataInicio) parametros.set('data_inicio', filtros.dataInicio);
  if (filtros.dataFim) parametros.set('data_fim', filtros.dataFim);

  for (const campo of ['cliente', 'pagador', 'tipo_senha', 'forma_pagamento', 'usuario']) {
    const valor = filtros[campo]?.trim();
    if (valor) parametros.set(campo, valor);
  }

  for (const campo of ['forma_pagamento_id', 'servico_id', 'usuario_id']) {
    if (filtros[campo]) parametros.set(campo, filtros[campo]);
  }

  parametros.set('pagina', String(filtros.pagina || 1));
  parametros.set('limite', String(filtros.limite || 50));

  const resposta = await requisitar(
    `${API_URL}/api/fila-pedidos?${parametros.toString()}`,
    {
      cache: 'no-store',
      headers: cabecalhoAutenticado(token)
    }
  );

  return lerResposta(resposta);
}

export async function buscarPedido(token, pedidoId) {
  const resposta = await requisitar(
    `${API_URL}/api/pedidos/${pedidoId}`,
    {
      headers: cabecalhoAutenticado(token)
    }
  );

  return lerResposta(resposta);
}

export async function registrarResultadoPedido(token, pedidoId, dados) {
  const resposta = await requisitar(
    `${API_URL}/api/pedidos/${pedidoId}/resultado`,
    {
      method: 'POST',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify(dados)
    }
  );

  return lerResposta(resposta);
}

export async function confirmarResultadoPedido(token, pedidoId) {
  const resposta = await requisitar(
    `${API_URL}/api/pedidos/${pedidoId}/resultado/confirmar`,
    {
      method: 'POST',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify({})
    }
  );

  return lerResposta(resposta);
}

export async function marcarResultadoIncorreto(token, pedidoId, motivo) {
  const resposta = await requisitar(
    `${API_URL}/api/pedidos/${pedidoId}/resultado/incorreto`,
    {
      method: 'POST',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify({ motivo })
    }
  );

  return lerResposta(resposta);
}

export async function reprocessarPedido(token, pedidoId) {
  const resposta = await requisitar(
    `${API_URL}/api/pedidos/${pedidoId}/reprocessar`,
    {
      method: 'POST',
      headers: cabecalhoAutenticado(token)
    }
  );

  return lerResposta(resposta);
}

export async function verificarDisponibilidadeSenha(token, dados, signal) {
  const resposta = await requisitar(`${API_URL}/api/pedidos/disponibilidade-senha`, {
    method: 'POST',
    headers: cabecalhoAutenticado(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(dados),
    signal
  });
  return lerResposta(resposta);
}

export async function listarClientesEdicaoPedido(token, busca) {
  const parametros = new URLSearchParams({ busca });
  const resposta = await requisitar(`${API_URL}/api/pedidos/clientes-edicao?${parametros}`, {
    headers: cabecalhoAutenticado(token)
  });
  return lerResposta(resposta);
}

export async function editarPedido(token, pedidoId, dados) {
  const resposta = await requisitar(`${API_URL}/api/pedidos/${pedidoId}`, {
    method: 'PATCH',
    headers: cabecalhoAutenticado(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(dados)
  });
  return lerResposta(resposta);
}

export async function corrigirDadosPedido(token, pedidoId, dados) {
  const resposta = await requisitar(
    `${API_URL}/api/pedidos/${pedidoId}/corrigir-dados`,
    {
      method: 'POST',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify(dados)
    }
  );
  return lerResposta(resposta);
}

export async function cancelarPedido(token, pedidoId, motivo) {
  const resposta = await requisitar(
    `${API_URL}/api/pedidos/${pedidoId}/cancelar`,
    {
      method: 'POST',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify({ motivo })
    }
  );

  return lerResposta(resposta);
}

export async function estornarECancelarPedido(token, pedidoId, dados) {
  const resposta = await requisitar(
    `${API_URL}/api/pedidos/${pedidoId}/estornar-e-cancelar`,
    {
      method: 'POST',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify(dados)
    }
  );

  return lerResposta(resposta);
}

export async function estornarPagamentoPedido(token, pedidoId, dados) {
  const resposta = await requisitar(
    `${API_URL}/api/pedidos/${pedidoId}/estornar-pagamento`,
    {
      method: 'POST',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify(dados)
    }
  );
  return lerResposta(resposta);
}

export async function reprocessarComunicacaoFornecedor(
  token,
  pedidoId,
  comunicacaoId,
  confirmarNaoEnviado = false
) {
  const resposta = await requisitar(
    `${API_URL}/api/pedidos/${pedidoId}/comunicacoes/${comunicacaoId}/reprocessar`,
    {
      method: 'POST',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify({
        confirmar_nao_enviado: Boolean(confirmarNaoEnviado)
      })
    }
  );

  return lerResposta(resposta);
}


export async function buscarResumoBancoSenhas(token) {
  const resposta = await requisitar(`${API_URL}/api/banco-senhas/resumo`, {
    headers: cabecalhoAutenticado(token)
  });

  return lerResposta(resposta);
}

export async function listarOrigensSenha(token) {
  const resposta = await requisitar(`${API_URL}/api/origens-senha`, {
    headers: cabecalhoAutenticado(token)
  });

  return lerResposta(resposta);
}

export async function listarBancoSenhas(token, filtros = {}) {
  const parametros = new URLSearchParams();

  if (filtros.duplicados) parametros.set('duplicados', '1');
  if (filtros.tamanhoInvalido) parametros.set('tamanho_invalido', '1');
  if (filtros.registroId) parametros.set('registro_id', filtros.registroId);
  if (filtros.chassiExato) parametros.set('chassi_exato', filtros.chassiExato);
  if (filtros.busca) parametros.set('busca', filtros.busca);
  if (filtros.marca) parametros.set('marca', filtros.marca);
  if (filtros.origemId) parametros.set('origem_id', filtros.origemId);
  if (filtros.confiabilidade) {
    parametros.set('confiabilidade', filtros.confiabilidade);
  }
  if (filtros.ativo !== '') parametros.set('ativo', filtros.ativo);

  parametros.set('pagina', String(filtros.pagina || 1));
  parametros.set('limite', String(filtros.limite || 50));

  const resposta = await requisitar(
    `${API_URL}/api/banco-senhas?${parametros.toString()}`,
    { headers: cabecalhoAutenticado(token) }
  );

  return lerResposta(resposta);
}

export async function listarComprasParaTratar(token, busca, pagina) {
  const parametros = new URLSearchParams({ busca, pagina: String(pagina) });
  const resposta = await requisitar(`${API_URL}/api/banco-senhas/compras-para-tratar?${parametros}`, {
    headers: cabecalhoAutenticado(token)
  });
  return lerResposta(resposta);
}

export async function atualizarCompraParaTratar(token, senhaId, pendente, motivo) {
  const resposta = await requisitar(`${API_URL}/api/banco-senhas/${senhaId}/compra-para-tratar`, {
    method: 'PATCH',
    headers: cabecalhoAutenticado(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ pendente, motivo })
  });
  return lerResposta(resposta);
}

export async function cadastrarSenha(token, dados) {
  const resposta = await requisitar(`${API_URL}/api/banco-senhas`, {
    method: 'POST',
    headers: cabecalhoAutenticado(token, {
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify(dados)
  });

  return lerResposta(resposta);
}

export async function atualizarSenha(token, senhaId, dados) {
  const resposta = await requisitar(
    `${API_URL}/api/banco-senhas/${senhaId}`,
    {
      method: 'PUT',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify(dados)
    }
  );

  return lerResposta(resposta);
}

export async function tratarDuplicidadeChassi(token, dados) {
  const resposta = await requisitar(`${API_URL}/api/banco-senhas/tratar-duplicidade`, {
    method: 'POST',
    headers: cabecalhoAutenticado(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(dados)
  });
  return lerResposta(resposta);
}

export async function alterarStatusSenha(token, senhaId, ativo) {
  const resposta = await requisitar(
    `${API_URL}/api/banco-senhas/${senhaId}/status`,
    {
      method: 'PATCH',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify({ ativo })
    }
  );

  return lerResposta(resposta);
}


export async function listarClientes(token, busca = '', opcoes = {}) {
  const parametros = new URLSearchParams();
  if (busca) parametros.set('busca', busca);
  if (opcoes.limite) parametros.set('limite', String(opcoes.limite));
  if (opcoes.somenteAtivos) parametros.set('somente_ativos', '1');

  const resposta = await requisitar(
    `${API_URL}/api/clientes?${parametros.toString()}`,
    { headers: cabecalhoAutenticado(token) }
  );

  return lerResposta(resposta);
}

export async function buscarResumoClientes(token) {
  const resposta = await requisitar(`${API_URL}/api/clientes-resumo`, {
    headers: cabecalhoAutenticado(token)
  });

  return lerResposta(resposta);
}

export async function cadastrarCliente(token, dados) {
  const resposta = await requisitar(`${API_URL}/api/clientes`, {
    method: 'POST',
    headers: cabecalhoAutenticado(token, {
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify(dados)
  });

  return lerResposta(resposta);
}

export async function buscarFichaCliente(token, id) {
  return lerResposta(await requisitar(`${API_URL}/api/clientes/${id}`, {
    headers: cabecalhoAutenticado(token)
  }));
}

export async function atualizarDadosCliente(token, id, dados) {
  return lerResposta(await requisitar(`${API_URL}/api/clientes/${id}`, {
    method: 'PATCH',
    headers: cabecalhoAutenticado(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(dados)
  }));
}

export async function atualizarCliente(token, id, dados) {
  const resposta = await requisitar(`${API_URL}/api/clientes/${id}`, {
    method: 'PUT',
    headers: cabecalhoAutenticado(token, {
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify(dados)
  });

  return lerResposta(resposta);
}

export async function alterarStatusCliente(token, id, ativo) {
  const resposta = await requisitar(`${API_URL}/api/clientes/${id}/status`, {
    method: 'PATCH',
    headers: cabecalhoAutenticado(token, {
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify({ ativo })
  });

  return lerResposta(resposta);
}

export async function listarFornecedores(token) {
  const resposta = await requisitar(`${API_URL}/api/fornecedores`, {
    headers: cabecalhoAutenticado(token)
  });

  return lerResposta(resposta);
}

export async function buscarResumoFornecedores(token) {
  const resposta = await requisitar(`${API_URL}/api/fornecedores-resumo`, {
    headers: cabecalhoAutenticado(token)
  });

  return lerResposta(resposta);
}

export async function atualizarLinhaSenheiro(token, id, dados) {
  const resposta = await requisitar(`${API_URL}/api/senheiros/${id}/linha`, {
    method: 'PATCH',
    headers: cabecalhoAutenticado(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(dados)
  });
  return lerResposta(resposta);
}

export async function cadastrarSenheiroComServicos(token, dados) {
  const resposta = await requisitar(`${API_URL}/api/senheiros/com-servicos`, {
    method: 'POST',
    headers: cabecalhoAutenticado(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(dados)
  });
  return lerResposta(resposta);
}

export async function cadastrarFornecedor(token, dados) {
  const resposta = await requisitar(`${API_URL}/api/fornecedores`, {
    method: 'POST',
    headers: cabecalhoAutenticado(token, {
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify(dados)
  });

  return lerResposta(resposta);
}

export async function atualizarFornecedor(token, id, dados) {
  const resposta = await requisitar(`${API_URL}/api/fornecedores/${id}`, {
    method: 'PUT',
    headers: cabecalhoAutenticado(token, {
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify(dados)
  });

  return lerResposta(resposta);
}

export async function alterarStatusFornecedor(token, id, ativo) {
  const resposta = await requisitar(
    `${API_URL}/api/fornecedores/${id}/status`,
    {
      method: 'PATCH',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify({ ativo })
    }
  );

  return lerResposta(resposta);
}

export async function acessarCategoriasCatalogo(token, { id, nome } = {}) {
  const alteracao = nome !== undefined;
  const resposta = await requisitar(`${API_URL}/api/categorias-catalogo-servicos${id ? `/${id}` : ''}`, {
    method: alteracao ? (id ? 'PUT' : 'POST') : 'GET',
    headers: cabecalhoAutenticado(token, alteracao ? { 'Content-Type': 'application/json' } : {}),
    body: alteracao ? JSON.stringify({ nome }) : undefined
  });
  return lerResposta(resposta);
}

export async function listarCatalogoServicos(token) {
  const resposta = await requisitar(`${API_URL}/api/catalogo-servicos`, {
    headers: cabecalhoAutenticado(token)
  });
  return lerResposta(resposta);
}

export async function cadastrarServico(token, dados) {
  const resposta = await requisitar(`${API_URL}/api/catalogo-servicos`, {
    method: 'POST',
    headers: cabecalhoAutenticado(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(dados)
  });
  return lerResposta(resposta);
}

export async function atualizarServico(token, id, dados) {
  const resposta = await requisitar(`${API_URL}/api/catalogo-servicos/${id}`, {
    method: 'PUT',
    headers: cabecalhoAutenticado(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(dados)
  });
  return lerResposta(resposta);
}

export async function listarServicosFornecedor(token, fornecedorId) {
  const resposta = await requisitar(
    `${API_URL}/api/fornecedores/${fornecedorId}/servicos`,
    { headers: cabecalhoAutenticado(token) }
  );

  return lerResposta(resposta);
}

export async function cadastrarServicoFornecedor(token, fornecedorId, dados) {
  const resposta = await requisitar(
    `${API_URL}/api/fornecedores/${fornecedorId}/servicos`,
    {
      method: 'POST',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify(dados)
    }
  );

  return lerResposta(resposta);
}

export async function atualizarServicoFornecedor(
  token,
  fornecedorId,
  servicoId,
  dados
) {
  const resposta = await requisitar(
    `${API_URL}/api/fornecedores/${fornecedorId}/servicos/${servicoId}`,
    {
      method: 'PUT',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify(dados)
    }
  );

  return lerResposta(resposta);
}


export async function buscarResumoFinanceiro(token) {
  const resposta = await requisitar(`${API_URL}/api/financeiro/resumo`, {
    headers: cabecalhoAutenticado(token)
  });

  return lerResposta(resposta);
}

export async function listarLancamentosFinanceiros(token, filtros = {}) {
  const parametros = new URLSearchParams();

  if (filtros.busca) parametros.set('busca', filtros.busca);
  if (filtros.tipo) parametros.set('tipo', filtros.tipo);
  if (filtros.status) parametros.set('status', filtros.status);
  if (filtros.moeda) parametros.set('moeda', filtros.moeda);

  const resposta = await requisitar(
    `${API_URL}/api/lancamentos-financeiros?${parametros.toString()}`,
    { headers: cabecalhoAutenticado(token) }
  );

  return lerResposta(resposta);
}

export async function listarFaturas(token, filtros = {}) {
  const parametros = new URLSearchParams();

  if (filtros.status) parametros.set('status', filtros.status);
  if (filtros.moeda) parametros.set('moeda', filtros.moeda);
  if (filtros.clienteId) {
    parametros.set('cliente_id', filtros.clienteId);
  }

  const resposta = await requisitar(
    `${API_URL}/api/faturas?${parametros.toString()}`,
    { headers: cabecalhoAutenticado(token) }
  );

  return lerResposta(resposta);
}

export async function buscarFatura(token, faturaId) {
  const resposta = await requisitar(`${API_URL}/api/faturas/${faturaId}`, {
    headers: cabecalhoAutenticado(token)
  });

  return lerResposta(resposta);
}

export async function fecharFaturaCliente(token, faturaId) {
  const resposta = await requisitar(`${API_URL}/api/faturas/${faturaId}/fechar`, {
    method: 'POST',
    headers: cabecalhoAutenticado(token, { 'Content-Type': 'application/json' }),
    body: '{}'
  });
  return lerResposta(resposta);
}

export async function confirmarPagamentoFatura(token, faturaId, dados) {
  const resposta = await requisitar(
    `${API_URL}/api/faturas/${faturaId}/pagamento/confirmar-manual`,
    {
      method: 'POST',
      headers: cabecalhoAutenticado(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(dados)
    }
  );
  return lerResposta(resposta);
}

export async function listarFechamentosFornecedores(token, filtros = {}) {
  const parametros = new URLSearchParams();
  if (filtros.status) parametros.set('status', filtros.status);
  if (filtros.moeda) parametros.set('moeda', filtros.moeda);
  if (filtros.fornecedorId) {
    parametros.set('fornecedor_id', filtros.fornecedorId);
  }
  const consulta = parametros.toString();
  const resposta = await requisitar(
    `${API_URL}/api/fechamentos-fornecedores${consulta ? `?${consulta}` : ''}`,
    { headers: cabecalhoAutenticado(token) }
  );
  return lerResposta(resposta);
}

export async function listarFornecedoresFechamento(token) {
  const resposta = await requisitar(
    `${API_URL}/api/fechamentos-fornecedores/fornecedores`,
    { headers: cabecalhoAutenticado(token) }
  );
  return lerResposta(resposta);
}

export async function buscarFechamentoFornecedor(token, fechamentoId) {
  const resposta = await requisitar(
    `${API_URL}/api/fechamentos-fornecedores/${fechamentoId}`,
    { headers: cabecalhoAutenticado(token) }
  );
  return lerResposta(resposta);
}

export async function gerarFechamentoFornecedor(token, fornecedorId, dados) {
  const resposta = await requisitar(
    `${API_URL}/api/fornecedores/${fornecedorId}/fechamentos/gerar`,
    {
      method: 'POST',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify(dados)
    }
  );
  return lerResposta(resposta);
}

export async function fecharFechamentoFornecedor(token, fechamentoId) {
  const resposta = await requisitar(
    `${API_URL}/api/fechamentos-fornecedores/${fechamentoId}/fechar`,
    {
      method: 'POST',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: '{}'
    }
  );
  return lerResposta(resposta);
}

export async function pagarFechamentoFornecedor(token, fechamentoId, dados) {
  const resposta = await requisitar(
    `${API_URL}/api/fechamentos-fornecedores/${fechamentoId}/pagar`,
    {
      method: 'POST',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify(dados)
    }
  );
  return lerResposta(resposta);
}

export async function buscarRelatorioOperacional(token, filtros = {}) {
  const parametros = new URLSearchParams();

  if (filtros.inicio) parametros.set('inicio', filtros.inicio);
  if (filtros.fim) parametros.set('fim', filtros.fim);
  if (filtros.moeda) parametros.set('moeda', filtros.moeda);

  const resposta = await requisitar(
    `${API_URL}/api/relatorios/operacional?${parametros.toString()}`,
    { headers: cabecalhoAutenticado(token) }
  );

  return lerResposta(resposta);
}

export async function buscarMonitoramentoOperacional(token) {
  const resposta = await requisitar(`${API_URL}/api/monitoramento/resumo`, {
    headers: cabecalhoAutenticado(token)
  });
  return lerResposta(resposta);
}


export async function listarUsuarios(token) {
  const resposta = await requisitar(`${API_URL}/api/usuarios`, {
    headers: cabecalhoAutenticado(token)
  });
  return lerResposta(resposta);
}

export async function listarPerfis(token) {
  const resposta = await requisitar(`${API_URL}/api/perfis`, {
    headers: cabecalhoAutenticado(token)
  });
  return lerResposta(resposta);
}

export async function buscarResumoUsuarios(token) {
  const resposta = await requisitar(`${API_URL}/api/usuarios-resumo`, {
    headers: cabecalhoAutenticado(token)
  });
  return lerResposta(resposta);
}

export async function cadastrarUsuario(token, dados) {
  const resposta = await requisitar(`${API_URL}/api/usuarios`, {
    method: 'POST',
    headers: cabecalhoAutenticado(token, {
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify(dados)
  });
  return lerResposta(resposta);
}

export async function atualizarUsuario(token, id, dados) {
  const resposta = await requisitar(`${API_URL}/api/usuarios/${id}`, {
    method: 'PUT',
    headers: cabecalhoAutenticado(token, {
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify(dados)
  });
  return lerResposta(resposta);
}

export async function alterarStatusUsuario(token, id, status) {
  const resposta = await requisitar(`${API_URL}/api/usuarios/${id}/status`, {
    method: 'PATCH',
    headers: cabecalhoAutenticado(token, {
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify({ status })
  });
  return lerResposta(resposta);
}

export async function buscarPermissoesUsuario(token, id) {
  const resposta = await requisitar(`${API_URL}/api/usuarios/${id}/permissoes`, {
    headers: cabecalhoAutenticado(token)
  });
  return lerResposta(resposta);
}

export async function salvarPermissoesUsuario(token, id, permissoes) {
  const resposta = await requisitar(`${API_URL}/api/usuarios/${id}/permissoes`, {
    method: 'PUT',
    headers: cabecalhoAutenticado(token, {
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify({ permissoes })
  });
  return lerResposta(resposta);
}

export async function buscarIntegracoes(token) {
  const resposta = await requisitar(`${API_URL}/api/integracoes/resumo`, {
    headers: cabecalhoAutenticado(token)
  });
  return lerResposta(resposta);
}

export async function listarEventosIntegracao(token, filtros = {}) {
  const parametros = new URLSearchParams();
  if (filtros.provedor) parametros.set('provedor', filtros.provedor);
  if (filtros.status) parametros.set('status', filtros.status);
  if (filtros.limite) parametros.set('limite', filtros.limite);
  const resposta = await requisitar(
    `${API_URL}/api/integracoes/eventos?${parametros.toString()}`,
    { headers: cabecalhoAutenticado(token) }
  );
  return lerResposta(resposta);
}

export async function sincronizarPedidoWBuy(token, pedidoExternoId) {
  const resposta = await requisitar(
    `${API_URL}/api/integracoes/wbuy/pedidos/${encodeURIComponent(pedidoExternoId)}/sincronizar`,
    { method: 'POST', headers: cabecalhoAutenticado(token) }
  );
  return lerResposta(resposta);
}

export async function sincronizarPedidoBling(token, pedidoExternoId) {
  const resposta = await requisitar(
    `${API_URL}/api/integracoes/bling/pedidos/${encodeURIComponent(pedidoExternoId)}/sincronizar`,
    { method: 'POST', headers: cabecalhoAutenticado(token) }
  );
  return lerResposta(resposta);
}

export async function analisarSnapshotWBuy(token, eventoId) {
  const resposta = await requisitar(
    `${API_URL}/api/integracoes/wbuy/snapshots/${encodeURIComponent(eventoId)}/analise`,
    { headers: cabecalhoAutenticado(token) }
  );
  return lerResposta(resposta);
}

export async function analisarSnapshotBling(token, eventoId) {
  const resposta = await requisitar(
    `${API_URL}/api/integracoes/bling/snapshots/${encodeURIComponent(eventoId)}/analise`,
    { headers: cabecalhoAutenticado(token) }
  );
  return lerResposta(resposta);
}

export async function listarMapeamentosIntegracoes(token, provedor = '') {
  const parametros = new URLSearchParams();
  if (provedor) parametros.set('provedor', provedor);
  const resposta = await requisitar(
    `${API_URL}/api/integracoes/mapeamentos-produtos?${parametros.toString()}`,
    { headers: cabecalhoAutenticado(token) }
  );
  return lerResposta(resposta);
}

export async function salvarMapeamentoIntegracao(token, dados) {
  const resposta = await requisitar(`${API_URL}/api/integracoes/mapeamentos-produtos`, {
    method: 'POST',
    headers: cabecalhoAutenticado(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(dados)
  });
  return lerResposta(resposta);
}

export async function alterarStatusMapeamentoIntegracao(token, id, ativo) {
  const resposta = await requisitar(
    `${API_URL}/api/integracoes/mapeamentos-produtos/${id}/status`, {
      method: 'PATCH',
      headers: cabecalhoAutenticado(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ ativo })
    }
  );
  return lerResposta(resposta);
}

export async function listarAutoridadesIntegracoes(token) {
  const resposta = await requisitar(`${API_URL}/api/integracoes/autoridades`, {
    headers: cabecalhoAutenticado(token)
  });
  return lerResposta(resposta);
}

export async function definirAutoridadeIntegracao(token, dominio, autoridade) {
  const resposta = await requisitar(
    `${API_URL}/api/integracoes/autoridades/${encodeURIComponent(dominio)}`, {
      method: 'PUT',
      headers: cabecalhoAutenticado(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ autoridade })
    }
  );
  return lerResposta(resposta);
}

export async function listarMapeamentosStatusIntegracoes(token) {
  const resposta = await requisitar(`${API_URL}/api/integracoes/mapeamentos-status`, {
    headers: cabecalhoAutenticado(token)
  });
  return lerResposta(resposta);
}

export async function salvarMapeamentoStatusIntegracao(token, dados) {
  const resposta = await requisitar(`${API_URL}/api/integracoes/mapeamentos-status`, {
    method: 'POST',
    headers: cabecalhoAutenticado(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(dados)
  });
  return lerResposta(resposta);
}

export async function buscarProntidaoComercio(token) {
  const resposta = await requisitar(`${API_URL}/api/integracoes/prontidao-comercio`, {
    headers: cabecalhoAutenticado(token)
  });
  return lerResposta(resposta);
}

export async function listarPoliticasComercio(token) {
  const resposta = await requisitar(`${API_URL}/api/integracoes/politicas-comercio`, {
    headers: cabecalhoAutenticado(token)
  });
  return lerResposta(resposta);
}

export async function salvarPoliticaComercio(token, provedor, dados) {
  const resposta = await requisitar(
    `${API_URL}/api/integracoes/politicas-comercio/${encodeURIComponent(provedor)}`, {
      method: 'PUT',
      headers: cabecalhoAutenticado(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(dados)
    }
  );
  return lerResposta(resposta);
}

export async function buscarStatusOAuthBling(token) {
  const resposta = await requisitar(`${API_URL}/api/integracoes/bling/oauth/status`, {
    headers: cabecalhoAutenticado(token)
  });
  return lerResposta(resposta);
}

export async function iniciarOAuthBling(token) {
  const resposta = await requisitar(`${API_URL}/api/integracoes/bling/oauth/iniciar`, {
    method: 'POST', headers: cabecalhoAutenticado(token)
  });
  return lerResposta(resposta);
}

export async function listarModelosWhatsapp(token) {
  const resposta = await requisitar(`${API_URL}/api/whatsapp/modelos`, {
    headers: cabecalhoAutenticado(token)
  });
  return lerResposta(resposta);
}

export async function sincronizarModelosWhatsappSendPulse(token) {
  const resposta = await requisitar(
    `${API_URL}/api/whatsapp/modelos/sincronizar-sendpulse`,
    { method: 'POST', headers: cabecalhoAutenticado(token) }
  );
  return lerResposta(resposta);
}

export async function cadastrarModeloWhatsapp(token, dados) {
  const resposta = await requisitar(`${API_URL}/api/whatsapp/modelos`, {
    method: 'POST',
    headers: cabecalhoAutenticado(token, {
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify(dados)
  });
  return lerResposta(resposta);
}

export async function alterarModeloWhatsapp(token, id, dados) {
  const resposta = await requisitar(
    `${API_URL}/api/whatsapp/modelos/${id}/status`,
    {
      method: 'PATCH',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify(dados)
    }
  );
  return lerResposta(resposta);
}

export async function listarConfiguracoesSeguras(token) {
  const resposta = await requisitar(`${API_URL}/api/configuracoes-seguras`, {
    headers: cabecalhoAutenticado(token)
  });
  return lerResposta(resposta);
}

export async function salvarConfiguracao(token, chave, dados) {
  const resposta = await requisitar(
    `${API_URL}/api/configuracoes/${encodeURIComponent(chave)}`,
    {
      method: 'PUT',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify(dados)
    }
  );
  return lerResposta(resposta);
}

export async function buscarStatusOpenAI(token) {
  const resposta = await requisitar(`${API_URL}/api/openai/status`, {
    headers: cabecalhoAutenticado(token)
  });
  return lerResposta(resposta);
}

export async function testarOpenAI(token, pergunta) {
  const resposta = await requisitar(`${API_URL}/api/openai/teste`, {
    method: 'POST',
    headers: cabecalhoAutenticado(token, {
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify({ pergunta })
  });
  return lerResposta(resposta);
}



export async function analisarAtendimentoOpenAI(token, mensagem) {
  const resposta = await requisitar(
    `${API_URL}/api/openai/analisar-atendimento`,
    {
      method: 'POST',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify({ mensagem })
    }
  );

  return lerResposta(resposta);
}


export async function consultarBancoSenhaExato(token, chassi) {
  const parametros = new URLSearchParams({ chassi });

  const resposta = await requisitar(
    `${API_URL}/api/banco-senhas/consulta-exata?${parametros}`,
    {
      headers: cabecalhoAutenticado(token)
    }
  );

  return lerResposta(resposta);
}

export async function listarServicos(token) {
  const resposta = await requisitar(`${API_URL}/api/servicos`, {
    headers: cabecalhoAutenticado(token)
  });

  return lerResposta(resposta);
}

export async function criarPedido(token, dados) {
  const resposta = await requisitar(`${API_URL}/api/pedidos`, {
    method: 'POST',
    headers: cabecalhoAutenticado(token, {
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify(dados)
  });

  return lerResposta(resposta);
}

export async function obterStatusSicoob(token) {
  const resposta = await requisitar(`${API_URL}/api/pagamentos/sicoob/status`, {
    headers: cabecalhoAutenticado(token)
  });
  return lerResposta(resposta);
}

export async function criarCobrancaSicoob(token, pedidoId, dados) {
  const resposta = await requisitar(
    `${API_URL}/api/pedidos/${pedidoId}/pagamentos/sicoob`,
    {
      method: 'POST',
      headers: cabecalhoAutenticado(token, {
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify(dados)
    },
    { timeoutMs: 45000 }
  );
  return lerResposta(resposta);
}

export async function confirmarPagamentoManual(
  token,
  pedidoId,
  dados,
  { timeoutMs = 105000 } = {}
) {
  const controlador = new AbortController();
  const temporizador = window.setTimeout(
    () => controlador.abort(),
    timeoutMs
  );

  try {
    const resposta = await requisitar(
      `${API_URL}/api/pedidos/${pedidoId}/pagamento/confirmar-manual`,
      {
        method: 'POST',
        headers: cabecalhoAutenticado(token, {
          'Content-Type': 'application/json'
        }),
        body: JSON.stringify(dados),
        signal: controlador.signal
      }
    );

    return lerResposta(resposta);
  } catch (erro) {
    if (erro.name === 'AbortError') {
      throw new Error(
        'A confirmação ultrapassou 105 segundos. Atualize o pedido antes de tentar novamente para evitar pagamento duplicado.',
        { cause: erro }
      );
    }
    throw erro;
  } finally {
    window.clearTimeout(temporizador);
  }
}

export async function acessarCamposPedido(token, caminho, metodo = 'GET', dados) {
  const resposta = await requisitar(`${API_URL}/api/campos-pedido/${caminho}`, {
    method: metodo,
    headers: cabecalhoAutenticado(token, dados === undefined ? {} : { 'Content-Type': 'application/json' }),
    ...(dados === undefined ? {} : { body: JSON.stringify(dados) })
  });
  return lerResposta(resposta);
}
