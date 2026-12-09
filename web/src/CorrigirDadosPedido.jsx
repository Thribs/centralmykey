import useDisponibilidadeSenha from './useDisponibilidadeSenha';
import { useEffect, useState } from 'react';
import { CarFront, X } from 'lucide-react';
import { acessarCamposPedido, corrigirDadosPedido } from './api';

export default function CorrigirDadosPedido({ token, pedido, aoFechar, aoSalvo }) {
  const [formulario, setFormulario] = useState({
    chassi: pedido.chassi || '',
    marca: pedido.marca || 'GM',
    modelo: pedido.modelo || '',
    ano: pedido.ano || '',
    senheiro: pedido.campos_operacionais?.reaproveitar_senha
      ? 'REAPROVEITADA' : String(pedido.campos_operacionais?.senheiro?.id ?? '')
  });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  const chassi = formulario.chassi.replace(/[^a-z0-9]/gi, '');
  const quantidadeChassi = chassi.length;
  const { emBanco, consultando, erroConsulta } = useDisponibilidadeSenha(token, {
    servicoId: pedido.servico_id, chassi, marca: formulario.marca.trim(),
    habilitado: [8, 17].includes(quantidadeChassi)
  });
  const senheiroSelecionado = emBanco
    ? (formulario.senheiro === 'REAPROVEITADA' ? formulario.senheiro : '')
    : (formulario.senheiro === 'REAPROVEITADA' ? '' : formulario.senheiro);
  const [senheiros, setSenheiros] = useState([]);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    let ativo = true;
    acessarCamposPedido(token, 'opcoes').then(resposta => {
      if (!ativo) return;
      const vinculos = resposta.vinculos || [];
      const opcoes = (resposta.dados || []).filter(item => item.tipo === 'senheiro' &&
        vinculos.some(regra => Number(regra.fornecedor_id) === Number(item.id) &&
          (regra.categoria === 'SENHA' || Number(regra.servico_id) === Number(pedido.servico_id))))
        .map(item => ({
          ...item,
          marcas: [...new Set(vinculos.filter(regra => Number(regra.fornecedor_id) === Number(item.id))
            .map(regra => String(regra.marca || '').trim().toUpperCase()))]
        }));
      setSenheiros(opcoes);
    }).catch(falha => {
      if (ativo) setErro(falha.message);
    }).finally(() => {
      if (ativo) setCarregando(false);
    });
    return () => { ativo = false; };
  }, [token, pedido.servico_id]);

  function alterar(evento) {
    const { name, value } = evento.target;
    setFormulario(atual => {
      const proximo = { ...atual, [name]: name === 'ano' ? value : value.trimStart().toUpperCase() };
      if (name === 'senheiro' && !atual.marca.trim()) {
        const marcas = senheiros.find(item => String(item.id) === value)?.marcas;
        if (marcas?.length === 1 && marcas[0]) proximo.marca = marcas[0];
      }
      return proximo;
    });
  }

  async function enviar(evento) {
    evento.preventDefault();
    setSalvando(true);
    setErro('');
    try {
      const resposta = await corrigirDadosPedido(token, pedido.id, {
        ...formulario,
        senheiro: senheiroSelecionado,
        ano: Number(formulario.ano)
      });
      if (resposta.processamento?.status === 'AGUARDANDO_DADOS') {
        setErro(resposta.processamento.mensagem || 'A consulta não aceitou os dados. Confira o chassi e tente novamente.');
        return;
      }
      if (resposta.processamento?.status === 'ABERTO') {
        setErro('Os dados foram salvos. A consulta segue pendente. Confira o motivo no histórico.');
        return;
      }
      aoSalvo();
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="vault-overlay gm-result-overlay">
      <section
        className="vault-modal gm-result-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gm-correction-title"
      >
        <header>
          <div>
            <span>CORRIGIR DADOS DO VEÍCULO</span>
            <h2 id="gm-correction-title">{pedido.protocolo}</h2>
          </div>
          <button type="button" onClick={aoFechar} aria-label="Fechar" disabled={salvando}>
            <X size={20} />
          </button>
        </header>

        <form onSubmit={enviar}>
          {(erro || erroConsulta) && <div className="vault-error" role="alert">{erro || erroConsulta}</div>}
          {emBanco && <p className="order-senha-em-banco" role="status">SENHA EM BANCO DE DADOS</p>}
          <div className="gm-result-summary">
            <CarFront size={22} />
            <div>
              <strong>Revise os dados rejeitados pela API</strong>
              <span>Ao salvar, a consulta será processada novamente.</span>
            </div>
          </div>
          <div className="vault-form-grid">
            <label className="wide">
              <span className="order-chassi-label">Chassi <span className={`order-chassi-count${[8, 17].includes(quantidadeChassi) ? ' is-valid' : ''}`} aria-hidden="true">{quantidadeChassi}</span></span>
              <input
                name="chassi"
                aria-label="Chassi"
                value={formulario.chassi}
                onChange={alterar}
                minLength="8"
                maxLength="30"
                required
                autoFocus
              />
            </label>
            <label>
              Marca
              <input name="marca" value={formulario.marca} onChange={alterar} required />
            </label>
            <label>
              Modelo
              <input name="modelo" value={formulario.modelo} onChange={alterar} required />
            </label>
            <label>
              Ano
              <input
                type="number"
                name="ano"
                value={formulario.ano}
                onChange={alterar}
                min="1900"
                max={new Date().getFullYear() + 2}
                required
              />
            </label>
            <label>
              Senheiro
              <select name="senheiro" required value={senheiroSelecionado} onChange={alterar}
                disabled={carregando}>
                <option value="">{carregando ? 'Carregando…' : 'Selecione'}</option>
                {emBanco ? <option value="REAPROVEITADA">Reaproveitada</option> : senheiros.map(item => <option key={item.id} value={item.id}>{item.nome}</option>)}
              </select>
            </label>
          </div>
          <small className="gm-result-note">
            A correção e o reprocessamento acontecem na mesma transação.
          </small>
          <footer>
            <button type="button" className="vault-secondary" onClick={aoFechar} disabled={salvando}>
              Cancelar
            </button>
            <button type="submit" className="vault-primary" disabled={salvando || carregando || consultando || !senheiroSelecionado}>
              {salvando ? 'Corrigindo e consultando...' : 'Salvar e consultar novamente'}
            </button>
          </footer>
        </form>

        {salvando && (
          <div className="operation-overlay" role="status" aria-live="polite">
            <span className="operation-spinner" />
            <strong>Consultando novamente...</strong>
          </div>
        )}
      </section>
    </div>
  );
}
