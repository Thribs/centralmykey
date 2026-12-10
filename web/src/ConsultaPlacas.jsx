import ProgressoOperacao from './ProgressoOperacao';
import { useState } from 'react';
import { Search } from 'lucide-react';
import { consultarPlacaPedido } from './api';

const CAMPOS = [
  ['marca', 'Marca'],
  ['modelo', 'Modelo'],
  ['ano', 'Ano'],
  ['chassi', 'Chassi']
];

export default function ConsultaPlacas({ token }) {
  const [placa, setPlaca] = useState('');
  const [veiculo, setVeiculo] = useState(null);
  const [erro, setErro] = useState('');
  const [consultando, setConsultando] = useState(false);

  async function consultar(evento) {
    evento.preventDefault();
    if (consultando || !placa.trim()) return;

    setConsultando(true);
    setVeiculo(null);
    setErro('');
    try {
      const dados = await consultarPlacaPedido(token, placa);
      setVeiculo(dados.veiculo);
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setConsultando(false);
    }
  }

  return (
    <section className="vault-page">
      {consultando && <ProgressoOperacao mensagem="Consultando placa…" />}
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
              disabled={consultando} autoComplete="off" maxLength={10} required />
          </label>
          <button type="submit" disabled={consultando || !placa.trim()}>
            {consultando ? 'Consultando…' : 'Consultar placa'}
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
    </section>
  );
}
