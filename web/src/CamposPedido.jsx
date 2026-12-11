import { useEffect, useState } from 'react';
import { acessarCamposPedido, acessarCategoriasCatalogo } from './api';
import { CadastroServicos } from './Cadastros';
import CadastroSenheiros from './CadastroSenheiros';
import ProgressoOperacao from './ProgressoOperacao';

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
        {[['servicos', 'Serviços'], ['categorias', 'Categorias'], ...Object.entries(CAMPOS_PEDIDO)].map(([tipo, nome]) =>
          <button key={tipo} type="button" aria-pressed={tipo === aba} onClick={() => setAba(tipo)}>{nome}</button>
        )}
      </nav>
      {aba === 'servicos'
        ? <CadastroServicos token={token} permissoes={permissoes} />
        : aba === 'categorias' ? <CadastroCategorias token={token} permissoes={permissoes} />
        : aba === 'senheiro' ? <CadastroSenheiros token={token} permissoes={permissoes} />
        : <CadastroOpcoes key={aba} tipo={aba} token={token} permissoes={permissoes} />}
    </section>
  );
}

function CadastroCategorias({ token, permissoes }) {
  const permissao = permissoes.find(item => item.codigo === 'FORNECEDORES');
  const [dados, setDados] = useState([]);
  const [edicao, setEdicao] = useState(null);
  const [nome, setNome] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    let vigente = true;
    acessarCategoriasCatalogo(token)
      .then(resposta => { if (vigente) setDados(resposta.dados); })
      .catch(falha => { if (vigente) setErro(falha.message); })
      .finally(() => { if (vigente) setCarregando(false); });
    return () => { vigente = false; };
  }, [token]);

  function limpar() {
    setEdicao(null);
    setNome('');
  }

  async function salvar(evento) {
    evento.preventDefault();
    if (salvando) return;
    setSalvando(true);
    setErro('');
    try {
      await acessarCategoriasCatalogo(token, { id: edicao?.id, nome: nome.trim() });
      limpar();
      setDados((await acessarCategoriasCatalogo(token)).dados);
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <section className="registry-page">
      <header className="registry-heading"><h1>Categorias de serviços</h1></header>
      {salvando && <ProgressoOperacao mensagem="Salvando categoria…" />}
      {erro && <p className="registry-page-error" role="alert">{erro}</p>}
      <div className="registry-panel registry-catalog">
        {Number(edicao ? permissao?.editar : permissao?.criar) === 1 && (
          <form onSubmit={salvar}>
            <div className="registry-form">
              <label className="wide">Nome da categoria
                <input required maxLength={80} value={nome} onChange={evento => setNome(evento.target.value)} />
              </label>
            </div>
            <footer>
              {edicao && <button type="button" onClick={limpar}>Cancelar</button>}
              <button className="registry-save" disabled={salvando || carregando}>
                {edicao ? 'Salvar alteração' : 'Cadastrar categoria'}
              </button>
            </footer>
          </form>
        )}
        {carregando ? <p role="status">Carregando categorias…</p> : (
          <div className="registry-table-wrap"><table className="registry-table">
            <thead><tr><th>Categoria</th><th>Ações</th></tr></thead>
            <tbody>{dados.map(item => <tr key={item.id}>
              <td>{item.nome}</td>
              <td>{Number(permissao?.editar) === 1 && <button type="button" onClick={() => {
                setEdicao(item);
                setNome(item.nome);
              }}>Editar</button>}</td>
            </tr>)}</tbody>
          </table></div>
        )}
      </div>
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
