const MOTIVOS_COMPRA = {
  DADOS_INCORRETOS: 'Senha ou dados incorretos',
  SENHA_INCOMPLETA: 'Senha incompleta',
  SENHAS_DIVERGENTES: 'Registros divergentes',
  OUTRO: 'Outro motivo'
};

export default function EscolherOrigemSenha({
  modo, aoEscolherModo, opcoes, muitosResultados, senhaId, aoEscolherSenha,
  justificativa, aoJustificar, campoSenheiro, podeEditarBanco
}) {
  return (
    <fieldset className="order-reuse-confirmation">
      <legend className="order-senha-em-banco">Senha em banco de dados</legend>
      <div className="novo-pedido-origem-opcoes">
        <label className="order-reuse-check">
          <input type="radio" name="origem_senha" checked={modo === 'REAPROVEITAR'}
            onChange={() => aoEscolherModo('REAPROVEITAR')} />
          <span>Reaproveitar senha do banco</span>
        </label>
        <label className="order-reuse-check">
          <input type="radio" name="origem_senha" checked={modo === 'COMPRAR'}
            onChange={() => aoEscolherModo('COMPRAR')} />
          <span>Comprar com o senheiro</span>
        </label>
      </div>
      {modo === 'REAPROVEITAR' && muitosResultados && (
        <p>Informe o chassi completo para restringir os resultados.</p>
      )}
      {modo === 'REAPROVEITAR' && !muitosResultados && opcoes.length > 1 && (
        <label>Registro do Banco de senhas
          <select value={senhaId} onChange={evento => aoEscolherSenha(evento.target.value)} required>
            <option value="">Selecione o registro</option>
            {opcoes.map(opcao => (
              <option key={opcao.id} value={opcao.id}>
                {[opcao.chassi, opcao.marca, opcao.modelo, opcao.ano, `Registro ${opcao.id}`].filter(Boolean).join(' · ')}
              </option>
            ))}
          </select>
        </label>
      )}
      {podeEditarBanco && (
        <a href={`?modulo=BANCO_SENHAS${senhaId || opcoes.length === 1
          ? `&registro=${encodeURIComponent(senhaId || opcoes[0].id)}` : ''}`} target="_blank" rel="noopener noreferrer">
          Corrigir ou desativar no Banco de senhas
        </a>
      )}
      {modo === 'COMPRAR' && (
        <div className="novo-pedido-motivo">
          <label>Motivo da solicitação
            <select value={justificativa.motivo} required
              onChange={evento => aoJustificar({ motivo: evento.target.value, detalhe: '' })}>
              <option value="">Selecione um motivo</option>
              {Object.entries(MOTIVOS_COMPRA).map(([codigo, descricao]) => <option key={codigo} value={codigo}>{descricao}</option>)}
            </select>
          </label>
          {campoSenheiro}
          {justificativa.motivo && (
            <label className="wide">{justificativa.motivo === 'OUTRO' ? 'Descreva o motivo' : 'O que precisa ser corrigido? (opcional)'}
              <textarea value={justificativa.detalhe} maxLength={500} rows={3} required={justificativa.motivo === 'OUTRO'}
                onChange={evento => aoJustificar({ ...justificativa, detalhe: evento.target.value })} />
            </label>
          )}
        </div>
      )}
    </fieldset>
  );
}
