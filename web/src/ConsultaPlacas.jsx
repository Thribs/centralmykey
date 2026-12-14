import ProgressoOperacao from './ProgressoOperacao';
import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { consultarPlacaPedido, listarConsultasPlacas } from './api';

const CAMPOS = [
  ['marca', 'Marca'],
  ['modelo', 'Modelo'],
  ['ano', 'Ano'],
  ['chassi', 'Chassi']
];

const formatarData = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

function situacaoConsulta(registro) {
  switch (registro.codigo_resposta) {
    case 200: return 'Concluída';
    case 400: return 'Placa inválida';
    case 404: return 'Placa não encontrada';
    case null: return 'Sem confirmação';
    case undefined: return 'Concluída';
    default: return 'Falha na consulta';
  }
}

export default function ConsultaPlacas({ token }) {
  const [placa, setPlaca] = useState('');
  const [veiculo, setVeiculo] = useState(null);
  const [erro, setErro] = useState('');
  const [operacao, setOperacao] = useState('');
  const [historico, setHistorico] = useState(null);
  const [erroHistorico, setErroHistorico] = useState('');
  const carregandoHistorico = !historico && !erroHistorico;
  const ocupado = Boolean(operacao) || carregandoHistorico;

  useEffect(() => {
    let ativo = true;
    listarConsultasPlacas(token, 1).then(
      dados => { if (ativo) setHistorico({ ...dados, pagina: 1 }); },
      falha => { if (ativo) setErroHistorico(falha.message); }
    );
    return () => { ativo = false; };
  }, [token]);

  async function carregarHistorico(pagina) {
    setErroHistorico('');
    try {
      const dados = await listarConsultasPlacas(token, pagina);
      setHistorico({ ...dados, pagina });
    } catch (falha) {
      setErroHistorico(falha.message);
    }
  }

  async function mudarPagina(pagina) {
    if (ocupado) return;
    setOperacao('Carregando histórico de placas…');
    try {
      await carregarHistorico(pagina);
    } finally {
      setOperacao('');
    }
  }

  function abrirConsulta(registro) {
    setPlaca(registro.placa);
    setVeiculo(registro);
    setErro('');
  }

  async function consultar(evento) {
    evento.preventDefault();
    if (ocupado || !placa.trim()) return;

    setOperacao('Consultando placa…');
    setVeiculo(null);
    setErro('');
    try {
      const dados = await consultarPlacaPedido(token, placa);
      setVeiculo(dados.veiculo);
      await carregarHistorico(1);
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setOperacao('');
    }
  }

  return (
    <section className="vault-page">
      {operacao && <ProgressoOperacao mensagem={operacao} />}
      <div className="vault-heading">
        <div><h1>Consulta de placas</h1></div>
      </div>
      <div className="vault-panel">
        <form className="vault-filters" onSubmit={consultar}>
          <label className="vault-search">
            <Search size={16} aria-hidden="true" />
            <input aria-label="Placa" placeholder="ABC1D23" value={placa}
              onChange={evento => {
                setPlaca(evento.target.value.toUpperCase());
                setVeiculo(null);
                setErro('');
              }}
              disabled={Boolean(operacao)} autoComplete="off" maxLength={10} required />
          </label>
          <button type="submit" disabled={ocupado || !placa.trim()}>
            Consultar placa
          </button>
        </form>
        {erro && <div className="vault-page-error" role="alert">{erro}</div>}
        {veiculo && (
          <div className="vault-table-wrap" role="region" aria-label="Dados do veículo" aria-live="polite">
            <table className="vault-table">
              <thead><tr>{CAMPOS.map(([campo, titulo]) => <th key={campo} scope="col">{titulo}</th>)}</tr></thead>
              <tbody><tr>{CAMPOS.map(([campo]) => <td key={campo}>{veiculo[campo] || '—'}</td>)}</tr></tbody>
            </table>
          </div>
        )}
      </div>
      <h2>Minhas consultas</h2>
      <div className="vault-panel">
        {carregandoHistorico && !operacao && <p role="status">Carregando consultas salvas…</p>}
        {erroHistorico && (
          <div className="vault-page-error" role="alert">
            {erroHistorico}{' '}
            <button type="button" disabled={ocupado} onClick={() => mudarPagina(historico?.pagina ?? 1)}>
              Tentar novamente
            </button>
          </div>
        )}
        {historico?.dados.length === 0 && <p>Nenhuma consulta salva.</p>}
        {historico?.dados.length > 0 && (
          <>
            <div className="vault-table-wrap" role="region" aria-label="Minhas consultas">
              <table className="vault-table">
                <thead>
                  <tr>
                    <th scope="col">Placa</th>
                    {CAMPOS.map(([campo, titulo]) => <th key={campo} scope="col">{titulo}</th>)}
                    <th scope="col">Data da consulta</th>
                    <th scope="col">Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {historico.dados.map(registro => (
                    <tr key={registro.id_consulta ?? registro.placa}>
                      <td>
                        {(registro.codigo_resposta ?? (registro.id_consulta ? null : 200)) === 200 ? (
                          <button type="button" disabled={ocupado} onClick={() => abrirConsulta(registro)}>
                            {registro.placa}
                          </button>
                        ) : (registro.placa || '—')}
                      </td>
                      {CAMPOS.map(([campo]) => <td key={campo}>{registro[campo] || '—'}</td>)}
                      <td>{formatarData.format(new Date(registro.consultada_em))}</td>
                      <td>{situacaoConsulta(registro)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {(historico.pagina > 1 || historico.tem_proxima) && (
              <footer className="vault-pagination">
                <button type="button" disabled={ocupado || historico.pagina === 1}
                  onClick={() => mudarPagina(historico.pagina - 1)}>Anterior</button>
                <span>Página {historico.pagina}</span>
                <button type="button" disabled={ocupado || !historico.tem_proxima}
                  onClick={() => mudarPagina(historico.pagina + 1)}>Próxima</button>
              </footer>
            )}
          </>
        )}
      </div>
    </section>
  );
}
