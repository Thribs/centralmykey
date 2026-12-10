import { Ban, Pencil, RefreshCw, X } from 'lucide-react';

const CAMPOS = [
  ['chassi', 'Chassi'],
  ['marca', 'Marca'],
  ['modelo', 'Modelo'],
  ['ano_inicio', 'Ano inicial'],
  ['ano_fim', 'Ano final'],
  ['placa', 'Placa'],
  ['origem', 'Origem'],
  ['confiabilidade', 'Confiabilidade'],
  ['codigo_mecanico', 'Mecânico original'],
  ['codigo_mecanico_alterado', 'Mecânico alterado'],
  ['codigo_imobilizador', 'Imobilizador original'],
  ['codigo_imobilizador_alterado', 'Imobilizador alterado'],
  ['codigo_alarme', 'Alarme original'],
  ['codigo_alarme_alterado', 'Alarme alterado'],
  ['codigo_radio', 'Rádio original'],
  ['codigo_radio_alterado', 'Rádio alterado'],
  ['pin', 'PIN original'],
  ['pin_alterado', 'PIN alterado']
];

export default function TratarChassis({ lote, erro, aoEditar, aoBloquear, aoAtualizar, aoFechar }) {
  const { casos, indice, registros } = lote;
  const caso = casos[indice];

  return (
    <div className="vault-overlay">
      <section className="vault-modal vault-comparacao-modal" role="dialog" aria-modal="true"
        aria-labelledby="titulo-tratamento-chassis">
        <header>
          <div>
            <h2 id="titulo-tratamento-chassis">Tratar chassis</h2>
            {caso && <p>Caso {indice + 1} de {casos.length} · {caso.chassi || 'Chassi não informado'}</p>}
          </div>
          <button type="button" onClick={aoFechar} aria-label="Fechar tratamento"><X size={18} /></button>
        </header>
        {erro && <p className="vault-error" role="alert">{erro}</p>}
        {caso ? (
          <>
            {registros.length > 1 && <p className="vault-comparacao-legenda">Os campos diferentes estão destacados em azul.</p>}
            <div className="vault-comparacao-rolagem" role="region" aria-label="Comparação de registros" tabIndex={0}>
              <table className="vault-comparacao-tabela">
                <thead>
                  <tr>
                    <th scope="col">Campo</th>
                    {registros.map(registro => (
                      <th scope="col" key={registro.id}>Registro {registro.id}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {CAMPOS.map(([campo, titulo]) => {
                    const valores = registros.map(registro => String(registro[campo] ?? '').trim());
                    if (campo !== 'chassi' && valores.every(valor => !valor)) return null;
                    const diferente = new Set(valores).size > 1;
                    return (
                      <tr key={campo}>
                        <th scope="row">{titulo}</th>
                        {valores.map((valor, posicao) => (
                          <td key={registros[posicao].id} className={diferente ? 'vault-comparacao-diferenca' : undefined}>
                            {valor || '—'}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                  <tr>
                    <th scope="row">Ações</th>
                    {registros.map(registro => (
                      <td key={registro.id}>
                        <div className="vault-comparacao-acoes">
                          <button type="button" className="vault-secondary" onClick={() => aoEditar(registro)}
                            aria-label={`Editar registro ${registro.id}`}><Pencil size={15} /> Editar</button>
                          <button type="button" className="vault-secondary" onClick={() => aoBloquear(registro)}
                            aria-label={`Bloquear registro ${registro.id}`}><Ban size={15} /> Bloquear</button>
                        </div>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
            <footer>
              <button type="button" className="vault-secondary" onClick={aoAtualizar}>
                <RefreshCw size={15} /> Atualizar caso
              </button>
            </footer>
          </>
        ) : (
          <>
            <p className="vault-comparacao-legenda" role="status">Os {casos.length} casos do lote estão resolvidos.</p>
            <footer><button type="button" className="vault-primary" onClick={aoFechar}>Concluir lote</button></footer>
          </>
        )}
      </section>
    </div>
  );
}
