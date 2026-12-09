function padraoBuscaTextual(valor) {
  const termo = String(valor ?? '').normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '');
  return termo ? '%' + termo + '%' : null;
}

function buscaTextualSql(coluna) {
  return "REGEXP_REPLACE(CONVERT(" + coluna + " USING utf8mb4), '[^[:alnum:]]', '') COLLATE utf8mb4_0900_ai_ci";
}

module.exports = { padraoBuscaTextual, buscaTextualSql };
