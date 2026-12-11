import { useCallback, useEffect, useRef, useState } from 'react';
import { Pen, Plus } from 'lucide-react';
import {
  alterarStatusFornecedor, atualizarFornecedor, atualizarServicoFornecedor,
  cadastrarServicoFornecedor, listarFornecedores, listarServicosFornecedor
} from './api';
import ProgressoOperacao from './ProgressoOperacao';

const moedas = [['BRL', 'BRL'], ['USD', 'USD'], ['PYG', 'PYG']];
const status = [['1', 'Ativo'], ['0', 'Desativado']];
const colunas = [
  ['Senheiro', 'fornecedor', [['nome', 'Nome']]],
  ['CPF / CNPJ', 'fornecedor', [['cpf', 'CPF'], ['cnpj', 'CNPJ']]],
  ['Serviço', 'regra', [['codigo_servico', 'Serviço', 'catalogo'], ['descricao', 'Descrição']]],
  ['Marca', 'regra', [['marca', 'Marca']]],
  ['Início do atendimento', 'fornecedor', [['horario_inicio', 'Início do atendimento', 'time']]],
  ['Fim do atendimento', 'fornecedor', [['horario_fim', 'Fim do atendimento', 'time']]],
  ['Custo', 'regra', [['custo', 'Custo', 'decimal'], ['moeda', 'Moeda', moedas]]],
  ['Prazo estimado', 'regra', [['prazo_estimado_minutos', 'Prazo em minutos', 'number']]],
  ['Forma de comunicação', 'fornecedor', [['whatsapp', 'WhatsApp', 'tel'], ['telefone', 'Telefone', 'tel'], ['email', 'E-mail', 'email']]],
  ['Status do senheiro', 'status', [['ativo', 'Status do senheiro', status]]],
  ['Status do serviço', 'regra', [['ativo', 'Status do serviço', status]]],
  ['Observação', 'fornecedor', [['observacoes', 'Observação', 'textarea']]],
];
const novaRegra = {
  codigo_servico: '', descricao: '', marca: '', custo: '', moeda: 'BRL', ativo: 1
};
const statusTexto = ativo => Number(ativo) === 1 ? 'Ativo' : 'Desativado';

function mostrar(indice, fornecedor, regra) {
  switch (indice) {
    case 0: return fornecedor.nome;
    case 1: return fornecedor.cpf || fornecedor.cnpj;
    case 2: return regra?.servico_nome || regra?.descricao || regra?.codigo_servico;
    case 3: return regra?.marca;
    case 4: return fornecedor.horario_inicio?.slice(0, 5);
    case 5: return fornecedor.horario_fim?.slice(0, 5);
    case 6: return regra && `${regra.moeda} ${Number(regra.custo).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
    case 7: return regra?.prazo_estimado_minutos == null ? '' : `${regra.prazo_estimado_minutos} min`;
    case 8: return [fornecedor.whatsapp && `WhatsApp ${fornecedor.whatsapp}`,
      fornecedor.telefone && `Telefone ${fornecedor.telefone}`, fornecedor.email].filter(Boolean).join(' · ');
    case 9: return statusTexto(fornecedor.ativo);
    case 10: return regra && (Number(regra.servico_ativo) === 0 ? 'Serviço inativo no catálogo' : statusTexto(regra.ativo));
    case 11: return fornecedor.observacoes;
    default: return '';
  }
}

function Campo({ campo, dados, catalogo, alterar }) {
  const [nome, rotulo, tipo = 'text'] = campo;
  const valor = dados[nome] ?? '';
  const onChange = evento => alterar(nome, evento.target.value);
  const opcoes = tipo === 'catalogo' ? catalogo.map(item => [item.codigo, item.nome]) : tipo;
  const obrigatorio = ['nome', 'codigo_servico', 'custo'].includes(nome);
  return (
    <label>
      {rotulo}
      {Array.isArray(opcoes) ? (
        <select value={valor} onChange={onChange} required={obrigatorio}>
          {tipo === 'catalogo' && <option value="">Selecione um serviço</option>}
          {tipo === 'catalogo' && valor && !opcoes.some(([codigo]) => codigo === valor) &&
            <option value={valor}>{valor} (inativo no catálogo)</option>}
          {opcoes.map(([codigo, legenda]) => <option key={codigo} value={codigo}>{legenda}</option>)}
        </select>
      ) : tipo === 'textarea' ? <textarea value={valor} onChange={onChange} rows={3} /> : (
        <input type={tipo === 'decimal' ? 'number' : tipo}
          value={tipo === 'time' ? valor.slice(0, 5) : valor}
          onChange={onChange} required={obrigatorio}
          min={tipo === 'number' || tipo === 'decimal' ? 0 : undefined}
          step={tipo === 'decimal' ? '0.01' : undefined} />
      )}
    </label>
  );
}

export default function CadastroSenheiros({ token, permissoes }) {
  const [lista, setLista] = useState([]);
  const [edicao, setEdicao] = useState(null);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const salvandoRef = useRef(false);
  const podeEditar = permissoes.some(item => item.codigo === 'FORNECEDORES' && Number(item.editar) === 1);

  const consultar = useCallback(async () => {
    const resposta = await listarFornecedores(token);
    const senheiros = (resposta.dados || []).filter(item => item.categoria_fornecedor === 'SERVICOS');
    return Promise.all(senheiros.map(async fornecedor => {
      const { dados = [], catalogo = [] } = await listarServicosFornecedor(token, fornecedor.id);
      return { fornecedor, regras: dados, catalogo };
    }));
  }, [token]);

  useEffect(() => {
    let vigente = true;
    consultar()
      .then(dados => { if (vigente) setLista(dados); })
      .catch(falha => { if (vigente) setErro(falha.message); })
      .finally(() => { if (vigente) setCarregando(false); });
    return () => { vigente = false; };
  }, [consultar]);

  function iniciar(fornecedor, regra, indice) {
    const escopo = indice === null ? 'nova' : colunas[indice][1];
    const dados = escopo === 'nova' ? novaRegra : escopo === 'regra' ? regra : fornecedor;
    setErro('');
    setEdicao({ fornecedorId: fornecedor.id, regraId: regra?.id, indice, escopo, dados: { ...dados } });
  }

  function alterar(nome, valor, catalogo) {
    setEdicao(atual => {
      const servico = nome === 'codigo_servico' && catalogo.find(item => item.codigo === valor);
      const padroes = servico && atual.escopo === 'nova'
        ? { descricao: servico.nome, marca: servico.marca || '', moeda: servico.moeda || 'BRL' }
        : servico ? { descricao: servico.nome } : {};
      return { ...atual, dados: { ...atual.dados, ...padroes, [nome]: valor } };
    });
  }

  async function salvar(evento) {
    evento.preventDefault();
    if (salvandoRef.current) return;
    const { fornecedorId, regraId, escopo, indice, dados } = edicao;
    salvandoRef.current = true;
    setSalvando(true);
    setErro('');
    try {
      if (escopo === 'nova') {
        await cadastrarServicoFornecedor(token, fornecedorId, dados);
      } else if (escopo === 'status') {
        await alterarStatusFornecedor(token, fornecedorId, Number(dados.ativo));
      } else {
        const atual = escopo === 'regra'
          ? (await listarServicosFornecedor(token, fornecedorId)).dados.find(item => item.id === regraId)
          : (await listarFornecedores(token)).dados.find(item => item.id === fornecedorId);
        if (!atual) throw new Error('O cadastro foi alterado. Feche a edição e atualize a página.');
        const campos = colunas[indice][2];
        const alteracoes = Object.fromEntries(campos.map(([nome]) => [nome, dados[nome]]));
        if (escopo === 'regra') {
          await atualizarServicoFornecedor(token, fornecedorId, regraId, { ...atual, ...alteracoes });
        } else {
          await atualizarFornecedor(token, fornecedorId, { ...atual, ...alteracoes });
        }
      }
      setEdicao(null);
      try {
        setLista(await consultar());
      } catch (falha) {
        setErro(`Alteração salva. Atualize a página para recarregar a lista. ${falha.message}`);
      }
    } catch (falha) {
      setErro(falha.message);
    } finally {
      salvandoRef.current = false;
      setSalvando(false);
    }
  }

  function editor(campos, catalogo) {
    return (
      <form className="senheiro-editor" onSubmit={salvar}>
        {campos.map(campo => <Campo key={campo[0]} campo={campo} dados={edicao.dados}
          catalogo={catalogo} alterar={(nome, valor) => alterar(nome, valor, catalogo)} />)}
        <div className="registry-row-actions">
          <button type="submit" disabled={salvando}>Salvar</button>
          <button type="button" disabled={salvando} onClick={() => setEdicao(null)}>Cancelar</button>
        </div>
      </form>
    );
  }

  return (
    <section className="registry-page">
      {salvando && <ProgressoOperacao mensagem="Salvando cadastro do senheiro…" />}
      <header className="registry-heading"><h1>Senheiros</h1></header>
      {erro && <p className="registry-page-error" role="alert">{erro}</p>}
      {carregando && <p role="status">Carregando senheiros…</p>}
      {!carregando && !lista.length && !erro && <p>Nenhum senheiro cadastrado.</p>}
      {lista.length > 0 && <div className="registry-panel registry-table-wrap senheiros-wrap">
        <table className="registry-table senheiros-table">
          <thead><tr>{colunas.map(([rotulo]) => <th key={rotulo} scope="col">{rotulo}</th>)}<th scope="col">Ações</th></tr></thead>
          {lista.map(({ fornecedor, regras, catalogo }) => (
            <tbody key={fornecedor.id}>
              {(regras.length ? regras : [null]).map((regra, linha) => (
                <tr key={regra?.id ?? 'sem-servico'}>
                  {colunas.map(([rotulo, escopo, campos], indice) => {
                    const editando = edicao?.fornecedorId === fornecedor.id &&
                      edicao.regraId === regra?.id && edicao.indice === indice;
                    const vinculado = fornecedor.cliente_id && [0, 1, 8].includes(indice);
                    const editavel = podeEditar && !vinculado && (escopo !== 'regra' || regra);
                    return (
                      <td key={rotulo} data-rotulo={rotulo} className={rotulo === 'Observação' ? 'senheiro-observacao' : undefined}>
                        {editando ? editor(campos, catalogo) : (
                          <div className="senheiro-celula">
                            <span title={vinculado ? 'Edite este dado no cadastro do cliente vinculado' : rotulo === 'Observação' ? fornecedor.observacoes : undefined}>
                              {mostrar(indice, fornecedor, regra) || '—'}
                            </span>
                            {editavel && (
                              <button type="button" className="senheiro-lapis"
                                title={`Editar ${rotulo}`}
                                aria-label={`Editar ${rotulo} de ${fornecedor.nome}${regra ? `, linha ${linha + 1}` : ''}`}
                                disabled={Boolean(edicao)} onClick={() => iniciar(fornecedor, regra, indice)}>
                                <Pen size={11} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    );
                  })}
                  <td data-rotulo="Ações">{podeEditar && linha === 0 && (
                    <button type="button" disabled={Boolean(edicao) || !catalogo.length}
                      title="Vincular serviço" aria-label={`Vincular serviço a ${fornecedor.nome}`}
                      onClick={() => iniciar(fornecedor, null, null)}><Plus size={16} /></button>
                  )}</td>
                </tr>
              ))}
              {edicao?.fornecedorId === fornecedor.id && edicao.escopo === 'nova' && (
                <tr className="senheiro-novo-vinculo"><td colSpan={colunas.length + 1}>
                  <strong>Vincular serviço a {fornecedor.nome}</strong>
                  {editor(colunas.filter(([, escopo]) => escopo === 'regra').flatMap(([, , campos]) => campos), catalogo)}
                </td></tr>
              )}
            </tbody>
          ))}
        </table>
      </div>}
    </section>
  );
}
