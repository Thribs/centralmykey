import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Minus, Pen, Plus, X } from 'lucide-react';
import {
  atualizarLinhaSenheiro,
  cadastrarFornecedor, cadastrarSenheiroComServicos, cadastrarServicoFornecedor,
  listarCatalogoServicos, listarFornecedores, listarServicosFornecedor
} from './api';
import { ModalCadastro } from './Cadastros';
import ProgressoOperacao from './ProgressoOperacao';

const moedas = [['BRL', 'BRL'], ['USD', 'USD'], ['PYG', 'PYG']];
const canais = [
  ['', 'Selecione'],
  ['WHATSAPP_GRUPO', 'Grupo WhatsApp'],
  ['WHATSAPP_INDIVIDUAL', 'Individual WhatsApp'],
  ['SITE_FORNECEDOR', 'Site do fornecedor'],
  ['CELULAR_APP', 'Celular App']
];
const colunas = [
  ['Senheiro', 'fornecedor', [['nome', 'Nome']]],
  ['CPF / CNPJ', 'fornecedor', [['documento', 'CPF ou CNPJ', 'documento']]],
  ['Serviço', 'regra', [['codigo_servico', 'Serviço', 'catalogo'], ['descricao', 'Descrição']]],
  ['Marca', 'regra', [['marca', 'Marca']]],
  ['Início do atendimento', 'fornecedor', [['horario_inicio', 'Início do atendimento', 'time']]],
  ['Fim do atendimento', 'fornecedor', [['horario_fim', 'Fim do atendimento', 'time']]],
  ['Custo', 'regra', [['custo', 'Custo', 'decimal'], ['moeda', 'Moeda', moedas]]],
  ['Prazo estimado', 'regra', [['prazo_estimado_minutos', 'Prazo em minutos', 'number']]],
  ['Forma de comunicação', 'fornecedor', [['forma_comunicacao', 'Forma de comunicação', canais]]],
  ['Status do serviço', 'status-servico', []],
  ['Observação', 'fornecedor', [['observacoes', 'Observação', 'textarea']]],
];
const novaRegra = {
  codigo_servico: '', descricao: '', marca: '', custo: '', moeda: 'BRL', ativo: 1
};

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
    case 8: return fornecedor.forma_comunicacao && canais.find(([codigo]) => codigo === fornecedor.forma_comunicacao)?.[1];
    case 10: return fornecedor.observacoes;
    default: return '';
  }
}

function Campo({ campo, dados, catalogo, alterar, form }) {
  const [nome, rotulo, tipo = 'text'] = campo;
  const valor = tipo === 'documento' ? dados.cpf || dados.cnpj || '' : dados[nome] ?? '';
  const onChange = evento => alterar(nome, evento.target.value);
  const opcoes = tipo === 'catalogo' ? catalogo.map(item => [item.codigo, item.nome]) : tipo;
  const obrigatorio = ['nome', 'codigo_servico', 'custo'].includes(nome) || tipo === 'marca-obrigatoria';
  return (
    <label>
      {rotulo}
      {Array.isArray(opcoes) ? (
        <select form={form} value={valor} onChange={onChange} required={obrigatorio}>
          {tipo === 'catalogo' && <option value="">Selecione um serviço</option>}
          {tipo === 'catalogo' && valor && !opcoes.some(([codigo]) => codigo === valor) &&
            <option value={valor}>{valor} (inativo no catálogo)</option>}
          {opcoes.map(([codigo, legenda]) => <option key={codigo} value={codigo}>{legenda}</option>)}
        </select>
      ) : tipo === 'textarea' ? <textarea form={form} value={valor} onChange={onChange} rows={3} /> : (
        <input form={form} type={tipo === 'decimal' ? 'number' : ['marca-obrigatoria', 'documento'].includes(tipo) ? 'text' : tipo}
          inputMode={tipo === 'documento' ? 'numeric' : undefined}
          value={tipo === 'time' ? valor.slice(0, 5) : valor}
          onChange={onChange} required={obrigatorio}
          min={tipo === 'number' || tipo === 'decimal' ? 0 : undefined}
          step={tipo === 'decimal' ? '0.01' : undefined} />
      )}
    </label>
  );
}

function BotaoVinculo({ fornecedor, aberto, indisponivel, aoAbrir, aoRecolher }) {
  const acao = aberto ? 'Recolher vínculo de serviço' : 'Vincular serviço';
  return (
    <button type="button" disabled={!aberto && indisponivel} aria-expanded={aberto}
      title={acao} aria-label={`${acao} a ${fornecedor.nome}`}
      onClick={aberto ? aoRecolher : aoAbrir}>
      {aberto ? <Minus size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
    </button>
  );
}

const chaveColunas = 'central-mykey.senheiros.colunas';
const larguraMinima = 64;
const larguraMaxima = 600;

function lerPreferencias() {
  try {
    const dados = JSON.parse(localStorage.getItem(chaveColunas) || '{}');
    return {
      ocultas: Array.isArray(dados?.ocultas) ? dados.ocultas : [],
      larguras: dados?.larguras || {}
    };
  } catch {
    return { ocultas: [], larguras: {} };
  }
}

function RedimensionarColuna({ rotulo, ajustar }) {
  const arraste = useRef(null);
  return (
    <button type="button" className="senheiro-redimensionar"
      aria-label={`Ajustar largura de ${rotulo}. Use as setas esquerda e direita.`}
      title="Arraste para ajustar a largura"
      onPointerDown={evento => {
        evento.currentTarget.setPointerCapture(evento.pointerId);
        arraste.current = { x: evento.clientX, largura: evento.currentTarget.parentElement.offsetWidth };
      }}
      onPointerMove={evento => {
        if (arraste.current) ajustar(arraste.current.largura + evento.clientX - arraste.current.x);
      }}
      onLostPointerCapture={() => { arraste.current = null; }}
      onKeyDown={evento => {
        if (evento.key !== 'ArrowLeft' && evento.key !== 'ArrowRight') return;
        evento.preventDefault();
        ajustar(evento.currentTarget.parentElement.offsetWidth + (evento.key === 'ArrowLeft' ? -12 : 12));
      }} />
  );
}

export default function CadastroSenheiros({ token, permissoes }) {
  const [preferencias, setPreferencias] = useState(lerPreferencias);
  const [colunaSelecionada, setColunaSelecionada] = useState('');
  const menuColunas = useRef(null);
  const visiveis = colunas.filter(([rotulo]) => !preferencias.ocultas.includes(rotulo));
  const larguraPersonalizada = visiveis.some(([rotulo]) => preferencias.larguras[rotulo]);
  const larguraTabela = larguraPersonalizada
    ? visiveis.reduce((total, [rotulo]) => total + (preferencias.larguras[rotulo] || larguraMinima), 64 + (colunas.length - visiveis.length) * 16)
    : undefined;

  useEffect(() => {
    try {
      localStorage.setItem(chaveColunas, JSON.stringify(preferencias));
    } catch {
      // A preferência continua disponível enquanto a aba estiver aberta.
    }
  }, [preferencias]);

  function ajustarLargura(rotulo, largura) {
    setPreferencias(atual => ({ ...atual, larguras: {
      ...atual.larguras, [rotulo]: Math.round(Math.min(larguraMaxima, Math.max(larguraMinima, largura)))
    } }));
  }

  const [lista, setLista] = useState([]);
  const [edicao, setEdicao] = useState(null);
  const [novoCadastro, setNovoCadastro] = useState(false);
  const [erroCadastro, setErroCadastro] = useState('');
  const [catalogoCadastro, setCatalogoCadastro] = useState([]);
  const [vinculos, setVinculos] = useState([]);
  const [canalCadastro, setCanalCadastro] = useState('');
  const proximoVinculo = useRef(0);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const salvandoRef = useRef(false);
  const permissao = permissoes.find(item => item.codigo === 'FORNECEDORES');
  const podeEditar = Number(permissao?.editar) === 1;
  const podeCriar = Number(permissao?.criar) === 1;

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

  function abrirOpcoesColuna(evento, rotulo) {
    evento.preventDefault();
    const menu = menuColunas.current;
    if (!menu) return;
    const ancora = evento.currentTarget.getBoundingClientRect();
    setColunaSelecionada(rotulo);
    menu.style.left = `${Math.max(8, Math.min(ancora.left, window.innerWidth - 240))}px`;
    menu.style.top = `${Math.min(ancora.bottom + 4, window.innerHeight - 120)}px`;
    if (!menu.matches(':popover-open')) menu.showPopover();
  }

  function alterarVisibilidade(rotulo, ocultar) {
    setPreferencias(atual => ({ ...atual, ocultas: ocultar
      ? [...atual.ocultas, rotulo] : atual.ocultas.filter(item => item !== rotulo) }));
    if (menuColunas.current?.matches(':popover-open')) menuColunas.current.hidePopover();
  }

  function editarLinha(fornecedor, regra) {
    const indices = colunas.flatMap(([rotulo, escopo], indice) => (
      preferencias.ocultas.includes(rotulo) || (escopo === 'regra' && !regra) ||
      escopo === 'status-servico' || (fornecedor.cliente_id && [0, 1].includes(indice)) ? [] : [indice]
    ));
    iniciar(fornecedor, regra, indices);
  }

  function iniciar(fornecedor, regra, indices) {
    setErro('');
    const selecao = { fornecedorId: fornecedor.id, regraId: regra?.id };
    if (indices === null) {
      setEdicao({ ...selecao, escopo: 'nova', dados: { ...novaRegra } });
      return;
    }
    setEdicao(atual => ({
      ...selecao,
      escopo: 'linha',
      indices: [...new Set([...(atual?.indices || []), ...indices])],
      fornecedor: atual?.fornecedor || {},
      vinculo: atual?.vinculo || {}
    }));
  }

  function alterar(nome, valor, catalogo, escopo) {
    setEdicao(atual => {
      const servico = nome === 'codigo_servico' && catalogo.find(item => item.codigo === valor);
      const padroes = servico && atual.escopo === 'nova'
        ? { descricao: servico.nome, marca: servico.marca || '', moeda: servico.moeda || 'BRL' }
        : servico ? { descricao: servico.nome } : {};
      const destino = atual.escopo === 'nova' ? 'dados' : escopo === 'regra' ? 'vinculo' : 'fornecedor';
      const digitos = nome === 'documento' ? valor.replace(/\D/g, '').slice(0, 14) : '';
      const campos = nome === 'documento'
        ? { cpf: digitos.length <= 11 ? digitos : '', cnpj: digitos.length > 11 ? digitos : '' }
        : { [nome]: valor };
      return { ...atual, [destino]: { ...atual[destino], ...padroes, ...campos } };
    });
  }

  async function salvar(evento) {
    evento.preventDefault();
    if (salvandoRef.current || !edicao) return;
    const { fornecedorId, regraId, escopo, dados, fornecedor, vinculo } = edicao;
    salvandoRef.current = true;
    setSalvando(true);
    setErro('');
    try {
      if (escopo === 'nova') {
        await cadastrarServicoFornecedor(token, fornecedorId, dados);
      } else {
        await atualizarLinhaSenheiro(token, fornecedorId, { fornecedor, vinculo, vinculo_id: regraId });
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

  async function abrirCadastro() {
    setErroCadastro('');
    setVinculos([]);
    setCanalCadastro('');
    setNovoCadastro(true);
    if (!podeEditar) return;
    setCatalogoCadastro([]);
    try {
      const resposta = await listarCatalogoServicos(token);
      setCatalogoCadastro((resposta.dados || []).filter(item => Number(item.ativo) === 1));
    } catch (falha) {
      setErroCadastro(falha.message);
    }
  }

  function alterarVinculo(id, campo, valor) {
    const servico = campo === 'codigo_servico' && catalogoCadastro.find(item => item.codigo === valor);
    const padroes = servico ? { marca: servico.marca || '', moeda: servico.moeda || 'BRL' } : {};
    setVinculos(atuais => atuais.map(item => item.id === id
      ? { ...item, ...padroes, [campo]: valor } : item));
  }

  async function cadastrar(dados) {
    if (salvandoRef.current) return;
    salvandoRef.current = true;
    setSalvando(true);
    setErroCadastro('');
    setErro('');
    try {
      if (vinculos.length) {
        await cadastrarSenheiroComServicos(token, { ...dados, vinculos, forma_comunicacao: canalCadastro });
      } else {
        await cadastrarFornecedor(token, { ...dados, categoria_fornecedor: 'SERVICOS', forma_comunicacao: canalCadastro });
      }
      setNovoCadastro(false);
      try {
        setLista(await consultar());
      } catch (falha) {
        setErro(`Senheiro cadastrado. Atualize a página para recarregar a lista. ${falha.message}`);
      }
    } catch (falha) {
      setErroCadastro(falha.message);
    } finally {
      salvandoRef.current = false;
      setSalvando(false);
    }
  }

  async function alternarVinculo(fornecedorId, regra) {
    if (salvandoRef.current || edicao) return;
    salvandoRef.current = true;
    setSalvando(true);
    setErro('');
    const ativo = Number(regra.ativo) === 1 ? 0 : 1;
    try {
      await atualizarLinhaSenheiro(token, fornecedorId, { vinculo_id: regra.id, vinculo: { ativo } });
      setLista(atual => atual.map(grupo => grupo.fornecedor.id === fornecedorId
        ? { ...grupo, regras: grupo.regras.map(item => item.id === regra.id ? { ...item, ativo } : item) }
        : grupo));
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
          <button type="submit" disabled={salvando} title="Salvar" aria-label="Salvar"><Check size={15} /></button>
          <button type="button" disabled={salvando} title="Cancelar" aria-label="Cancelar" onClick={() => setEdicao(null)}><X size={15} /></button>
        </div>
      </form>
    );
  }

  return (
    <section className="registry-page">
      {salvando && <ProgressoOperacao mensagem="Salvando cadastro do senheiro…" />}
      <header className="registry-heading">
        <h1>Senheiros</h1>
        <div className="registry-actions">
          {podeCriar && <button type="button" disabled={carregando || Boolean(edicao)} onClick={abrirCadastro}><Plus size={16} aria-hidden="true" /> Novo senheiro</button>}
        </div>
      </header>
      {novoCadastro && <ModalCadastro tipo="fornecedor" cadastroSenheiro
        salvando={salvando} erro={erroCadastro}
        aoFechar={() => { if (!salvandoRef.current) setNovoCadastro(false); }}
        aoSalvar={cadastrar}
        camposAdicionais={<>
          <div className="registry-form">
            <Campo campo={['forma_comunicacao', 'Forma de comunicação', canais]}
              dados={{ forma_comunicacao: canalCadastro }} alterar={(_, valor) => setCanalCadastro(valor)} />
          </div>
          {podeEditar && (
          <fieldset className="registry-form-fields" disabled={salvando}>
            <legend>Serviços do senheiro</legend>
            {vinculos.map((vinculo, indice) => (
              <fieldset key={vinculo.id} className="registry-form">
                <legend>Vínculo {indice + 1}</legend>
                {[
                  ['codigo_servico', 'Serviço', 'catalogo'], ['marca', 'Marca', 'marca-obrigatoria'],
                  ['custo', 'Custo', 'decimal'], ['moeda', 'Moeda', moedas],
                  ['prazo_estimado_minutos', 'Prazo em minutos', 'number']
                ].map(campo => (
                  <Campo key={campo[0]} campo={campo} dados={vinculo} catalogo={catalogoCadastro}
                    alterar={(nome, valor) => alterarVinculo(vinculo.id, nome, valor)} />
                ))}
                <div className="registry-actions">
                  <button type="button" onClick={() => setVinculos(atuais => atuais.filter(item => item.id !== vinculo.id))}>
                    Remover vínculo
                  </button>
                </div>
              </fieldset>
            ))}
            <div className="registry-actions">
              <button type="button" disabled={!catalogoCadastro.length || vinculos.length >= 100}
                onClick={() => {
                  const id = ++proximoVinculo.current;
                  setVinculos(atuais => [...atuais, { ...novaRegra, id }]);
                }}><Plus size={16} aria-hidden="true" /> Adicionar serviço</button>
            </div>
          </fieldset>
          )}
        </>} />}
      {erro && <p className="registry-page-error" role="alert">{erro}</p>}
      {carregando && <p role="status">Carregando senheiros…</p>}
      {!carregando && !lista.length && !erro && <p>Nenhum senheiro cadastrado.</p>}
      {lista.length > 0 && <div className="registry-panel registry-table-wrap senheiros-wrap">
        <table className="registry-table senheiros-table" style={{ '--largura-senheiros': larguraTabela ? `${larguraTabela}px` : undefined }}>
          <thead><tr>{colunas.map(([rotulo]) => preferencias.ocultas.includes(rotulo) ? (
            <th key={rotulo} scope="col" className="senheiro-coluna-oculta" aria-label={`Coluna oculta: ${rotulo}`}>
              <button type="button" aria-label={`Reexibir coluna ${rotulo}`} title={`Reexibir ${rotulo}`}
                disabled={Boolean(edicao)} onClick={() => alterarVisibilidade(rotulo, false)}>
                <span aria-hidden="true" />
              </button>
            </th>
          ) : <th key={rotulo} scope="col"
            onContextMenu={evento => abrirOpcoesColuna(evento, rotulo)}
            style={{ width: preferencias.larguras[rotulo] }}>
            {rotulo}
            <button type="button" className="senheiro-opcoes-coluna" aria-label={`Opções da coluna ${rotulo}`}
              onClick={evento => abrirOpcoesColuna(evento, rotulo)}>
              <ChevronDown size={12} aria-hidden="true" />
            </button>
            <RedimensionarColuna rotulo={rotulo} ajustar={largura => ajustarLargura(rotulo, largura)} />
          </th>)}<th scope="col" onContextMenu={evento => abrirOpcoesColuna(evento, '')}>
            Ações
            <button type="button" className="senheiro-opcoes-coluna" aria-label="Opções das colunas ocultas"
              onClick={evento => abrirOpcoesColuna(evento, '')}>
              <ChevronDown size={12} aria-hidden="true" />
            </button>
          </th></tr></thead>
          {lista.map(({ fornecedor, regras, catalogo }) => (
            <tbody key={fornecedor.id}>
              {(regras.length ? regras : [null]).map((regra, linha) => (
                <tr key={regra?.id ?? 'sem-servico'}>
                  {colunas.map(([rotulo, escopo, campos], indice) => {
                    if (preferencias.ocultas.includes(rotulo)) {
                      return <td key={rotulo} className="senheiro-coluna-oculta" aria-hidden="true" />;
                    }
                    const mesmaLinha = edicao?.escopo === 'linha' && edicao.fornecedorId === fornecedor.id &&
                      edicao.regraId === regra?.id;
                    const editando = mesmaLinha && edicao.indices.includes(indice);
                    const valores = editando && (escopo === 'regra'
                      ? { ...regra, ...edicao.vinculo } : { ...fornecedor, ...edicao.fornecedor });
                    const vinculado = fornecedor.cliente_id && [0, 1].includes(indice);
                    return (
                      <td key={rotulo} data-rotulo={rotulo} className={rotulo === 'Observação' ? 'senheiro-observacao' : undefined}>
                        {escopo === 'status-servico' ? (regra ? (
                          <input type="checkbox" className="senheiro-status-vinculo"
                            aria-label={`Serviço ativo: ${regra.servico_nome || regra.codigo_servico} de ${fornecedor.nome}`}
                            title={Number(regra.ativo) === 1 ? 'Desativar vínculo' : 'Ativar vínculo'}
                            checked={Number(regra.ativo) === 1}
                            disabled={!podeEditar || Boolean(edicao) || salvando}
                            onChange={() => alternarVinculo(fornecedor.id, regra)} />
                        ) : '—') : editando ? <div className="senheiro-campos-linha">
                          {campos.map(campo => <Campo key={campo[0]} campo={campo} dados={valores}
                            catalogo={catalogo} form="salvar-linha-senheiro"
                            alterar={(nome, valor) => alterar(nome, valor, catalogo, escopo)} />)}
                        </div> : (
                          <div className="senheiro-celula">
                            <span title={vinculado ? 'Edite este dado no cadastro do cliente vinculado' : rotulo === 'Observação' ? fornecedor.observacoes : undefined}>
                              {mostrar(indice, fornecedor, regra) || '—'}
                            </span>
                          </div>
                        )}
                      </td>
                    );
                  })}
                  <td data-rotulo="Ações">{edicao?.escopo === 'linha' &&
                    edicao.fornecedorId === fornecedor.id && edicao.regraId === regra?.id ? (
                    <form id="salvar-linha-senheiro" className="senheiro-acoes-linha" onSubmit={salvar}>
                      <button type="submit" disabled={salvando} title="Salvar" aria-label="Salvar"><Check size={15} /></button>
                      <button type="button" disabled={salvando} title="Cancelar" aria-label="Cancelar"
                        onClick={() => { setEdicao(null); setErro(''); }}><X size={15} /></button>
                    </form>
                  ) : podeEditar && (
                    <div className="senheiro-acoes-linha">
                      <button type="button" disabled={Boolean(edicao)}
                        title={`Editar linha de ${fornecedor.nome}`}
                        aria-label={`Editar linha de ${fornecedor.nome}`}
                        onClick={() => editarLinha(fornecedor, regra)}><Pen size={14} /></button>
                      {linha === 0 && <BotaoVinculo
                        fornecedor={fornecedor}
                        aberto={edicao?.fornecedorId === fornecedor.id && edicao.escopo === 'nova'}
                        indisponivel={Boolean(edicao) || !catalogo.length}
                        aoAbrir={() => iniciar(fornecedor, null, null)}
                        aoRecolher={() => { setEdicao(null); setErro(''); }} />}
                    </div>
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
      <div ref={menuColunas} popover="auto" className="senheiro-menu-coluna"
        aria-label="Opções da coluna">
        {colunaSelecionada && (
          <button type="button" disabled={Boolean(edicao)}
            onClick={() => alterarVisibilidade(colunaSelecionada, true)}>
            Ocultar {colunaSelecionada}
          </button>
        )}
        {colunas.filter(([rotulo]) => preferencias.ocultas.includes(rotulo)).map(([rotulo]) => (
          <button key={rotulo} type="button" disabled={Boolean(edicao)}
            onClick={() => alterarVisibilidade(rotulo, false)}>Reexibir {rotulo}</button>
        ))}
        <button type="button" disabled={Boolean(edicao)} onClick={() => {
          setPreferencias({ ocultas: [], larguras: {} });
          menuColunas.current.hidePopover();
        }}>Restaurar colunas</button>
      </div>
    </section>
  );
}
