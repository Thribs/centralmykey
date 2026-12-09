import { MOTIVOS, REAPROVEITAMENTO_INICIAL } from './reaproveitamento-pedido';

export default function ConfirmarReaproveitamento({ dados, aoAlterar }) {
  const motivoCompleto = dados.motivo && (dados.motivo !== 'OUTRO' || dados.detalhe.trim());

  return (
    <fieldset className="order-reuse-confirmation">
      <legend className="order-senha-em-banco">SENHA EM BANCO DE DADOS</legend>
      <label className="order-reuse-check">
        <input type="checkbox" checked={dados.solicitado}
          onChange={evento => aoAlterar({ ...REAPROVEITAMENTO_INICIAL, solicitado: evento.target.checked })} />
        Quero prosseguir com a senha reaproveitada
      </label>
      {dados.solicitado && <>
        <label>Motivo da solicitação
          <select value={dados.motivo} required
            onChange={evento => aoAlterar({ ...dados, motivo: evento.target.value, detalhe: '', confirmado: false })}>
            <option value="">Selecione um motivo</option>
            {Object.entries(MOTIVOS).map(([codigo, descricao]) => <option key={codigo} value={codigo}>{descricao}</option>)}
          </select>
        </label>
        {dados.motivo === 'OUTRO' && <label>Descreva o motivo
          <textarea value={dados.detalhe} maxLength={500} rows={3} required
            onChange={evento => aoAlterar({ ...dados, detalhe: evento.target.value, confirmado: false })} />
        </label>}
        {motivoCompleto && <label className="order-reuse-check">
          <input type="checkbox" checked={dados.confirmado} required
            onChange={evento => aoAlterar({ ...dados, confirmado: evento.target.checked })} />
          Deseja prosseguir com a venda? Sim, confirmo o reaproveitamento.
        </label>}
      </>}
    </fieldset>
  );
}
