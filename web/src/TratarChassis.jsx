import { useState } from 'react';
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
];

const CAMPOS_CODIGO = [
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

export default function TratarChassis({ lote, erro, aoConsolidar, aoEditar, aoBloquear, aoEncaminhar, aoAtualizar, aoFechar }) {
  const { casos, indice, registros } = lote;
  const caso = casos[indice];
  const [manterId, setManterId] = useState(null);
  const [edicoes, setEdicoes] = useState({});
  const [encaminhando, setEncaminhando] = useState(false);
  const [motivoCompra, setMotivoCompra] = useState('');
  const registroMantido = registros.find(registro => registro.id === manterId);
  const valorCampo = (registro, campo) => edicoes[registro.id]?.[campo] ?? String(registro[campo] ?? '');
  const codigosMantidos = registroMantido
    ? Object.fromEntries(CAMPOS_CODIGO.map(([campo]) => [campo, valorCampo(registroMantido, campo)]))
    : null;

  function alterarCodigo(id, campo, valor) {
    setEdicoes(atuais => ({ ...atuais, [id]: { ...atuais[id], [campo]: valor } }));
  }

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
            {registros.length > 1 && <p className="vault-comparacao-legenda">Compare os campos em azul, ajuste os códigos e escolha qual registro manter.</p>}
            <div className="vault-comparacao-rolagem" role="region" aria-label="Comparação de registros" tabIndex={0}>
              <table className="vault-comparacao-tabela">
                <thead>
                  <tr>
                    <th scope="col">Campo</th>
                    {registros.map(registro => (
                      <th scope="col" key={registro.id}>
                        Registro {registro.id}
                        {lote.duplicados && (
                          <label className="vault-comparacao-escolha">
                            <input type="radio" name="registro-mantido" checked={manterId === registro.id}
                              onChange={() => setManterId(registro.id)} aria-label={`Manter registro ${registro.id}`} />
                            Manter este registro
                          </label>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...CAMPOS, ...CAMPOS_CODIGO].map(([campo, titulo]) => {
                    const editavel = lote.duplicados && CAMPOS_CODIGO.some(([codigo]) => codigo === campo);
                    const valores = registros.map(registro => valorCampo(registro, campo).trim());
                    if (!editavel && campo !== 'chassi' && valores.every(valor => !valor)) return null;
                    const diferente = new Set(valores).size > 1;
                    return (
                      <tr key={campo}>
                        <th scope="row">{titulo}</th>
                        {valores.map((valor, posicao) => (
                          <td key={registros[posicao].id} className={diferente ? 'vault-comparacao-diferenca' : undefined}>
                            {editavel ? (
                              <input type="text" maxLength={100} value={valorCampo(registros[posicao], campo)}
                                aria-label={`${titulo} do registro ${registros[posicao].id}`}
                                onChange={evento => alterarCodigo(registros[posicao].id, campo, evento.target.value)} />
                            ) : valor || '—'}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                  {!lote.duplicados && <tr>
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
                  </tr>}
                </tbody>
              </table>
            </div>
            {encaminhando && (
              <div className="vault-comparacao-legenda">
                <label>Motivo da compra
                  <input value={motivoCompra} maxLength={500}
                    onChange={evento => setMotivoCompra(evento.target.value)} />
                </label>
              </div>
            )}
            <footer>
              <button type="button" className="vault-secondary" onClick={aoAtualizar}>
                <RefreshCw size={15} /> Atualizar caso
              </button>
              {encaminhando ? (
                <>
                  <button type="button" className="vault-secondary"
                    onClick={() => setEncaminhando(false)}>Cancelar encaminhamento</button>
                  <button type="button" className="vault-primary" disabled={!motivoCompra.trim()}
                    onClick={() => aoEncaminhar(registros[0].id, true, motivoCompra)}>
                    Confirmar encaminhamento
                  </button>
                </>
              ) : (
                <button type="button" className="vault-secondary"
                  onClick={() => setEncaminhando(true)}>Enviar para comprar senha</button>
              )}
              {lote.duplicados && !encaminhando && (
                <button type="button" className="vault-primary"
                  disabled={!codigosMantidos || !Object.values(codigosMantidos).some(valor => valor.trim())}
                  onClick={() => aoConsolidar(caso.chassi, manterId, codigosMantidos)}>
                  Salvar e excluir os demais
                </button>
              )}
            </footer>
          </>
        ) : (
          <>
            <p className="vault-comparacao-legenda" role="status">A revisão dos {casos.length} casos do lote terminou.</p>
            <footer><button type="button" className="vault-primary" onClick={aoFechar}>Concluir lote</button></footer>
          </>
        )}
      </section>
    </div>
  );
}
