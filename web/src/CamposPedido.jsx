import { useCallback, useEffect, useState } from 'react';
import { Ban, CheckCircle2, Eye, Pencil, Wrench } from 'lucide-react';
import { acessarCamposPedido, alterarStatusFornecedor, atualizarFornecedor, listarFornecedores } from './api';
import { CadastroServicos, ModalCadastro, ModalServicosFornecedor } from './Cadastros';

const CAMPOS_PEDIDO = {
  forma_pagamento: 'Formas de pagamento',
  vendedor: 'Usuários do pedido',
  senheiro: 'Senheiros'
};

export function CadastrosAuxiliares({ token, permissoes }) {
  const [aba, setAba] = useState('servicos');
  return (
    <section aria-labelledby="titulo-cadastros-auxiliares">
      <header className="registry-heading">
        <div className="page-heading-copy">
          <h1 id="titulo-cadastros-auxiliares">Cadastros auxiliares</h1>
          <p>Gerencie serviços, formas de pagamento, usuários do pedido e senheiros.</p>
        </div>
      </header>
      <nav className="settings-tabs" aria-label="Tipos de cadastro">
        {[['servicos', 'Serviços'], ...Object.entries(CAMPOS_PEDIDO)].map(([tipo, nome]) =>
          <button key={tipo} type="button" aria-pressed={tipo === aba} onClick={() => setAba(tipo)}>{nome}</button>
        )}
      </nav>
      {aba === 'servicos'
        ? <CadastroServicos token={token} permissoes={permissoes} />
        : aba === 'senheiro' ? <CadastroSenheiros token={token} permissoes={permissoes} />
        : <CadastroOpcoes key={aba} tipo={aba} token={token} permissoes={permissoes} />}
    </section>
  );
}

function CadastroSenheiros({ token, permissoes }) {
  const [fornecedores, setFornecedores] = useState([]);
  const [selecionado, setSelecionado] = useState(null);
  const [ficha, setFicha] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const [erroFicha, setErroFicha] = useState('');
  const podeEditar = permissoes.some(item => item.codigo === 'FORNECEDORES' && Number(item.editar) === 1);

  const carregar = useCallback(async () => {
    setErro('');
    try {
      const resposta = await listarFornecedores(token);
      setFornecedores((resposta.dados || []).filter(item => item.categoria_fornecedor === 'SERVICOS'));
    } catch (falha) {
      setErro(falha.message);
    }
  }, [token]);

  useEffect(() => {
    const agendamento = setTimeout(carregar, 0);
    return () => clearTimeout(agendamento);
  }, [carregar]);

  async function salvar(dados) {
    setOcupado(true);
    setErroFicha('');
    try {
      await atualizarFornecedor(token, ficha.id, dados);
      setFicha(null);
      await carregar();
    } catch (falha) {
      setErroFicha(falha.message);
    } finally {
      setOcupado(false);
    }
  }

  async function alternar(item) {
    const ativo = Number(item.ativo) === 1;
    if (!window.confirm(`Confirma ${ativo ? 'desativar' : 'reativar'} o fornecedor "${item.nome}"?`)) return;
    setOcupado(true);
    setErro('');
    try {
      await alterarStatusFornecedor(token, item.id, ativo ? 0 : 1);
      await carregar();
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="registry-page">
      <header className="registry-heading"><div>
        <h1>Senheiros</h1>
        <p>Fornecedores de serviços do Cadastro de Cliente e Fornecedor.</p>
      </div></header>
      {erro && <p className="registry-page-error" role="alert">{erro}</p>}
      <div className="registry-panel registry-table-wrap">
        <table className="registry-table">
          <thead><tr><th>Senheiro</th><th>Status</th><th>Ações</th></tr></thead>
          <tbody>{fornecedores.map(item => {
            const ativo = Number(item.ativo) === 1;
            const editar = `${podeEditar ? 'Editar' : 'Ver'} cadastro de ${item.nome}`;
            const status = `${ativo ? 'Desativar' : 'Reativar'} ${item.nome}`;
            return <tr key={item.id}>
              <td>{item.nome}</td>
              <td>{ativo ? 'Ativo' : 'Desativado'}</td>
              <td><div className="registry-row-actions">
                <button type="button" title="Serviços e custos" aria-label={`Serviços e custos de ${item.nome}`}
                  disabled={ocupado} onClick={() => setSelecionado(item)}><Wrench size={16} /></button>
                <button type="button" title={editar} aria-label={editar} disabled={ocupado}
                  onClick={() => { setErroFicha(''); setFicha(item); }}>
                  {podeEditar ? <Pencil size={16} /> : <Eye size={16} />}
                </button>
                {podeEditar && <button type="button" title={status} aria-label={status} disabled={ocupado}
                  onClick={() => alternar(item)}>{ativo ? <Ban size={16} /> : <CheckCircle2 size={16} />}</button>}
              </div></td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      {selecionado && <ModalServicosFornecedor token={token} fornecedor={selecionado}
        podeEditar={podeEditar} aoFechar={() => setSelecionado(null)} />}
      {ficha && <ModalCadastro tipo="fornecedor" registro={ficha} somenteLeitura={!podeEditar}
        salvando={ocupado} erro={erroFicha} aoFechar={() => setFicha(null)} aoSalvar={salvar} />}
    </section>
  );
}

function CadastroOpcoes({ tipo, token, permissoes }) {
  const permissao = permissoes.find(item => item.codigo === 'FORNECEDORES');
  const [itens, setItens] = useState([]);
  const vendedor = tipo === 'vendedor';
  const [usuarios, setUsuarios] = useState([]);
  const [usuarioId, setUsuarioId] = useState('');
  const [edicao, setEdicao] = useState(null);
  const [nome, setNome] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(true);

  useEffect(() => {
    let vigente = true;
    Promise.all([
      acessarCamposPedido(token, 'cadastro'),
      vendedor ? acessarCamposPedido(token, 'usuarios-vendedores') : { dados: [] }
    ])
      .then(([resposta, listaUsuarios]) => {
        if (vigente) { setItens(resposta.dados); setUsuarios(listaUsuarios.dados); }
      })
      .catch(falha => { if (vigente) setErro(falha.message); })
      .finally(() => { if (vigente) setOcupado(false); });
    return () => { vigente = false; };
  }, [token, vendedor]);

  async function salvar(item, ativo = 1) {
    setOcupado(true);
    setErro('');
    try {
      await acessarCamposPedido(token, item ? `cadastro/${item.id}` : 'cadastro', item ? 'PUT' : 'POST', {
        tipo, nome: item?.nome ?? nome, ativo, usuario_id: item ? item.usuario_id : usuarioId
      });
      setEdicao(null);
      setNome('');
      setUsuarioId('');
      setItens((await acessarCamposPedido(token, 'cadastro')).dados);
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="registry-page">
      <header className="registry-heading"><h1>{CAMPOS_PEDIDO[tipo]}</h1></header>
      <div className="registry-panel registry-catalog">
        {erro && <p className="registry-page-error" role="alert">{erro}</p>}
        {(edicao ? Number(permissao?.editar) : Number(permissao?.criar)) === 1 && (
          <form onSubmit={evento => {
            evento.preventDefault();
            salvar(edicao ? { ...edicao, nome, usuario_id: usuarioId } : null, edicao ? Number(edicao.ativo) : 1);
          }}>
            <div className="registry-form">
              {vendedor ? <label className="wide">Usuário
                <select required value={usuarioId} onChange={evento => setUsuarioId(evento.target.value)}>
                  <option value="">Selecione um usuário ativo</option>
                  {usuarios.map(usuario => <option key={usuario.id} value={usuario.id}>{usuario.nome}</option>)}
                </select>
              </label> : <label className="wide">Nome
                <input required maxLength={120} value={nome} onChange={evento => setNome(evento.target.value)} />
              </label>}
            </div>
            <footer>
              {edicao && <button type="button" onClick={() => { setEdicao(null); setNome(''); setUsuarioId(''); }}>Cancelar</button>}
              <button className="registry-save" disabled={ocupado}>{edicao ? 'Salvar alteração' : 'Cadastrar'}</button>
            </footer>
          </form>
        )}
        <div className="registry-table-wrap">
          <table className="registry-table">
            <thead><tr><th>Nome</th><th>Status</th><th>Ações</th></tr></thead>
            <tbody>
              {itens.filter(item => item.tipo === tipo).map(item => (
                <tr key={item.id}>
                  <td>{item.nome}</td>
                  <td>{vendedor && !item.usuario_id ? 'Vincule um usuário' : vendedor && item.usuario_status !== 'ATIVO'
                    ? 'Usuário inativo' : Number(item.ativo) === 1 ? 'Ativo' : 'Desativado'}</td>
                  <td>{Number(permissao?.editar) === 1 && <>
                    <button type="button" disabled={ocupado} onClick={() => { setEdicao(item); setNome(item.nome); setUsuarioId(item.usuario_status === 'ATIVO' ? String(item.usuario_id) : ''); }}>Editar</button>{' '}
                    <button type="button" disabled={ocupado || (vendedor && !item.usuario_id && Number(item.ativo) !== 1)} onClick={() => salvar(item, Number(item.ativo) === 1 ? 0 : 1)}>
                      {Number(item.ativo) === 1 ? 'Desativar' : 'Reativar'}
                    </button>
                  </>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

export function SequenciaSkuPedido({ token, podeEditar }) {
  const [numero, setNumero] = useState('');
  const [minimo, setMinimo] = useState(null);
  const [mensagem, setMensagem] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    let vigente = true;
    acessarCamposPedido(token, 'sku')
      .then(({ proximo }) => { if (vigente) { setNumero(proximo); setMinimo(proximo); } })
      .catch(falha => { if (vigente) setMensagem(falha.message); });
    return () => { vigente = false; };
  }, [token]);

  async function salvar(evento) {
    evento.preventDefault();
    setSalvando(true);
    try {
      const { proximo } = await acessarCamposPedido(token, 'sku', 'PUT', { proximo: Number(numero) });
      setMinimo(proximo);
      setMensagem('Sequência atualizada.');
    } catch (falha) {
      setMensagem(falha.message);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <section className="registry-page">
      <header className="registry-heading"><h2>Numeração dos pedidos</h2></header>
      <div className="registry-panel registry-catalog">
        <form onSubmit={salvar}>
          <div className="registry-form">
            <label className="wide">Próximo SKU
              <input type="number" required min={minimo ?? 1} max={2000000000} step={1} value={numero}
                disabled={!podeEditar || salvando || minimo === null} onChange={evento => setNumero(evento.target.value)} />
            </label>
          </div>
          <p>Os SKUs já atribuídos permanecem fixos. A sequência só pode avançar.</p>
          {mensagem && <p role="status">{mensagem}</p>}
          {podeEditar && <footer><button className="registry-save" disabled={salvando || minimo === null}>Salvar sequência</button></footer>}
        </form>
      </div>
    </section>
  );
}
