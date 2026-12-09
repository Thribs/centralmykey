function normalizarBusca(valor) {
  return String(valor ?? '').normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
}

export function correspondeBuscaTextual(valor, busca) {
  if (!busca.trim()) return true;
  const termo = normalizarBusca(busca);
  return Boolean(termo) && normalizarBusca(valor).includes(termo);
}
