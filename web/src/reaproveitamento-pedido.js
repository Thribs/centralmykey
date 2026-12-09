export const MOTIVOS = {
  DADOS_INCORRETOS: 'Dados registrados incorretamente. Preciso corrigir.',
  DADOS_FALTANTES_PAGAMENTO: 'Faltam dados para registrar o pagamento.',
  ERRO_SOLICITACAO: 'A solicitação foi feita por engano.',
  PEDIDO_ANTES_DA_CONSULTA: 'O pedido foi feito antes da consulta ao banco.',
  OUTRO: 'Outro motivo'
};

export const REAPROVEITAMENTO_INICIAL = {
  solicitado: false, motivo: '', detalhe: '', confirmado: false
};

export function podeProsseguirReaproveitamento(dados) {
  return dados.solicitado && Boolean(MOTIVOS[dados.motivo]) &&
    (dados.motivo !== 'OUTRO' || Boolean(dados.detalhe.trim())) && dados.confirmado;
}
