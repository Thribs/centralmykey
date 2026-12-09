import { useState } from 'react';
import { confirmarPagamentoManual } from './api';

function mensagemConfirmacao(resposta) {
  if (resposta.idempotente) return 'Pagamento já confirmado';
  const processamento = resposta.processamento;
  if (processamento?.status === 'AGUARDANDO_DADOS') {
    return 'Pagamento confirmado. Revise os dados do pedido.';
  }
  if (processamento?.montadora_nao_configurada) {
    return 'Pagamento confirmado. Consulta pendente por falta de configuração da montadora.';
  }
  if (processamento?.status === 'ABERTO') {
    return 'Pagamento confirmado. O pedido ainda aguarda processamento.';
  }
  return 'Pagamento confirmado';
}

const MEIOS = {
  PIX: 'PIX', SICOOB: 'Sicoob', PLUGPAY: 'PlugPay', WBUY: 'WBuy',
  CARTAO: 'Cartão', DINHEIRO: 'Dinheiro', TRANSFERENCIA: 'Transferência', OUTRO: 'Outro'
};

export default function ConfirmarPagamentosLote({ token, pedidos, aoFechar, aoConcluir }) {
  const [dados, setDados] = useState(() => Object.fromEntries(pedidos.map(pedido => [
    pedido.id, { meio: '', referencia: '' }
  ])));
  const [andamento, setAndamento] = useState(null);
  const [resultados, setResultados] = useState(null);

  function alterar(id, campo, valor) {
    setDados(atual => ({ ...atual, [id]: { ...atual[id], [campo]: valor } }));
  }

  async function confirmar(evento) {
    evento.preventDefault();
    if (andamento || resultados) return;
    const retorno = [];
    for (const [indice, pedido] of pedidos.entries()) {
      setAndamento(indice + 1);
      try {
        const resposta = await confirmarPagamentoManual(token, pedido.id, {
          meio_pagamento: dados[pedido.id].meio,
          referencia_externa: dados[pedido.id].referencia.trim(),
          lote: true
        });
        retorno.push({ pedido, mensagem: mensagemConfirmacao(resposta), ok: true });
      } catch (erro) {
        retorno.push({ pedido, mensagem: erro.message, ok: false });
      }
    }
    setResultados(retorno);
    setAndamento(null);
    aoConcluir();
  }

  const moeda = pedido => Number(pedido.valor_venda).toLocaleString('pt-BR', {
    style: 'currency', currency: pedido.moeda || 'BRL'
  });

  return (
    <div className="vault-overlay">
      <form className="vault-modal payment-modal batch-payment-modal"
        role="dialog" aria-modal="true" aria-labelledby="lote-pagamento-titulo" onSubmit={confirmar}>
        <header><h2 id="lote-pagamento-titulo">Confirmar pagamentos em lote</h2></header>
        <div className="vault-modal-body">
          {!resultados && <p>Confira os valores e informe o meio e a referência de cada pagamento recebido.</p>}
          {resultados ? (
            <ul aria-label="Resultado da confirmação em lote">
              {resultados.map(({ pedido, mensagem, ok }) => (
                <li key={pedido.id} className={ok ? undefined : 'orders-error'}>
                  {pedido.sku ?? pedido.protocolo} · {pedido.cliente} · {mensagem}
                </li>
              ))}
            </ul>
          ) : pedidos.map(pedido => (
            <fieldset key={pedido.id} disabled={Boolean(andamento)} className="vault-form-grid">
              <legend>{pedido.sku ?? pedido.protocolo} · {pedido.cliente} · {moeda(pedido)}</legend>
              <label>Meio de pagamento
                <select required value={dados[pedido.id].meio}
                  onChange={e => alterar(pedido.id, 'meio', e.target.value)}>
                  <option value="">Selecione</option>
                  {Object.entries(MEIOS).map(([codigo, nome]) => <option key={codigo} value={codigo}>{nome}</option>)}
                </select>
              </label>
              <label>Referência do pagamento
                <input required maxLength={120} value={dados[pedido.id].referencia}
                  onChange={e => alterar(pedido.id, 'referencia', e.target.value)} />
              </label>
            </fieldset>
          ))}
          {andamento && <p role="status">Processando {andamento} de {pedidos.length}…</p>}
        </div>
        <footer>
          <button type="button" disabled={Boolean(andamento)} onClick={aoFechar}>
            {resultados ? 'Fechar' : 'Cancelar'}
          </button>
          {!resultados && <button type="submit" disabled={Boolean(andamento) ||
            pedidos.some(pedido => !dados[pedido.id].meio || !dados[pedido.id].referencia.trim())}>
            Confirmar {pedidos.length} pagamento(s)
          </button>}
        </footer>
      </form>
    </div>
  );
}
