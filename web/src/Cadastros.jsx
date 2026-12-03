/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Building2,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Truck,
  UsersRound,
  Wrench,
  X
} from 'lucide-react';
import {
  alterarStatusCliente,
  alterarStatusFornecedor,
  atualizarCliente,
  atualizarFornecedor,
  atualizarServicoFornecedor,
  atualizarServico,
  buscarResumoClientes,
  buscarResumoFornecedores,
  cadastrarCliente,
  cadastrarFornecedor,
  cadastrarServicoFornecedor,
  cadastrarServico,
  listarClientes,
  listarFornecedores,
  listarCatalogoServicos,
  listarServicosFornecedor
} from './api';

const CLIENTE_INICIAL = {
  nome: '',
  telefone: '',
  cpf: '',
  cnpj: '',
  email: '',
  cidade: '',
  cadastro_status: 'PROVISORIO',
  tipo_cobranca: 'ANTECIPADO',
  dia_fechamento: '1',
  prazo_pagamento_dias: '0',
  limite_credito: '',
  credito_status: 'LIBERADO',
  credito_observacao: '',
  vip: false,
  valor_mensalidade: '90',
  proximo_vencimento: ''
};

const CADASTRO_SIMULACAO = import.meta.env.VITE_CADASTRO_SIMULACAO === 'true';

const CATEGORIAS_FORNECEDOR = { SERVICOS: 'Serviços', COMPRAS: 'Compras' };

const FORNECEDOR_INICIAL = {
  categoria_fornecedor: 'SERVICOS',
  nome: '',
  contato: '',
  telefone: '',
  whatsapp: '',
  email: '',
  tipo: 'PESSOA',
  horario_inicio: '',
  horario_fim: '',
  observacoes: ''
};

const SERVICO_FORNECEDOR_INICIAL = {
  codigo_servico: '',
  descricao: '',
  marca: '',
  modelo: '',
  ano_inicio: '',
  ano_fim: '',
  custo: '',
  moeda: 'BRL',
  prazo_estimado_minutos: '',
  ativo: 1
};

const SERVICO_CATALOGO_INICIAL = {
  codigo: '', nome: '', categoria: '', marca: '', preco_base: '', preco_vip: '',
  moeda: 'BRL', exige_placa: 0, exige_chassi: 0, exige_documento: 0, ativo: 1
};

function dinheiroBRL(valor) {
  return Number(valor || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });
}

function obterToken() {
  const chaves = Object.keys(localStorage);
  const preferenciais = [
    'central_mykey_token',
    'centralMyKeyToken',
    'token',
    'authToken'
  ];

  for (const chave of preferenciais) {
    const valor = localStorage.getItem(chave);
    if (valor) return valor;
  }

  const encontrada = chaves.find(chave =>
    chave.toLowerCase().includes('token')
  );

  return encontrada ? localStorage.getItem(encontrada) : '';
}

function ModalCadastro({
  tipo,
  registro,
  somenteLeitura,
  salvando,
  erro,
  podeCriarCliente,
  podeCriarFornecedor,
  aoFechar,
  aoSalvar
}) {
  const inicial = { ...FORNECEDOR_INICIAL, ...CLIENTE_INICIAL, endereco: '' };
  const [comoCliente, setComoCliente] = useState(tipo === 'cliente');
  const [comoFornecedor, setComoFornecedor] = useState(tipo === 'fornecedor');
  const cliente = comoCliente || !comoFornecedor;
  const identidadeCompartilhada = !cliente && Boolean(registro?.cliente_id);
  const [formulario, setFormulario] = useState(
    registro ? { ...inicial, ...registro, tipo: registro.tipo || (registro.cnpj ? 'EMPRESA' : 'PESSOA') } : inicial
  );

  function alterar(evento) {
    const { name, dataset, value, type, checked } = evento.target;
    const campo = dataset.campo || name;
    setFormulario(atual => ({
      ...atual,
      ...(campo === 'tipo' && value !== atual.tipo
        ? (value === 'EMPRESA' ? { cpf: '' } : { cnpj: '' }) : {}),
      [campo]: type === 'checkbox' ? checked : value
    }));
  }

  function enviar(evento) {
    evento.preventDefault();
    if (!comoCliente && !comoFornecedor) return;
    aoSalvar({
      ...formulario,
      cadastro_unificado: !registro,
      comoCliente,
      tambem_fornecedor: !registro && comoCliente && comoFornecedor
    });
  }

  return (
    <div className="registry-overlay">
      <section
        className="registry-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`titulo-cadastro-${tipo}`}
      >
        <header>
          <div>
            <span>CADASTROS MYKEY</span>
            <h2 id={`titulo-cadastro-${tipo}`}>
              {somenteLeitura ? 'Consultar' : registro ? 'Editar' : 'Cadastrar'}{' '}
              {cliente ? 'cliente' : 'fornecedor'}
            </h2>
          </div>
          <button type="button" onClick={aoFechar} aria-label="Fechar">
            <X size={20} />
          </button>
        </header>

        <form autoComplete="off" onSubmit={enviar}>
          {erro && <div className="registry-error">{erro}</div>}
          {CADASTRO_SIMULACAO && <small>Simulação: documento, endereço e telefone podem ficar em branco.</small>}

          <fieldset className="registry-form-fields" disabled={somenteLeitura}>
          <div className="registry-form">
            {identidadeCompartilhada && <p className="wide">
              Este fornecedor também é cliente. Edite os dados de identificação na lista de clientes.
            </p>}
            {!registro && (
              <fieldset className="wide">
                <legend>Usar cadastro como</legend>
                {podeCriarCliente && <label>
                  <input type="checkbox" checked={comoCliente}
                    onChange={evento => setComoCliente(evento.target.checked)} />
                  Cliente
                </label>}
                {podeCriarFornecedor && <label>
                  <input type="checkbox" checked={comoFornecedor}
                    onChange={evento => setComoFornecedor(evento.target.checked)} />
                  Fornecedor
                </label>}
              </fieldset>
            )}
            {comoFornecedor && (
              <label>
                Categoria do fornecedor
                <select name="categoria_fornecedor" value={formulario.categoria_fornecedor} onChange={alterar}>
                  {Object.entries(CATEGORIAS_FORNECEDOR).map(([codigo, rotulo]) => (
                    <option key={codigo} value={codigo}>{rotulo}</option>
                  ))}
                </select>
              </label>
            )}
            <label className="wide">
              Nome
              <input
                data-campo="nome" autoComplete="off"
                disabled={identidadeCompartilhada}
                value={formulario.nome || ''}
                onChange={alterar}
                required
              />
            </label>

            <label>
              Tipo
              <select name="tipo" value={formulario.tipo} onChange={alterar}
                disabled={identidadeCompartilhada}>
                <option value="PESSOA">CPF</option>
                <option value="EMPRESA">CNPJ</option>
                {['SISTEMA', 'API'].includes(registro?.tipo) &&
                  <option value={registro.tipo}>{registro.tipo}</option>}
              </select>
            </label>
            {!['SISTEMA', 'API'].includes(formulario.tipo) && (
              <label>
                {formulario.tipo === 'EMPRESA' ? 'CNPJ' : 'CPF'}
                <input key={formulario.tipo} inputMode="numeric"
                  data-campo={formulario.tipo === 'EMPRESA' ? 'cnpj' : 'cpf'} autoComplete="off"
                  value={(formulario.tipo === 'EMPRESA' ? formulario.cnpj : formulario.cpf) || ''}
                  onChange={alterar} required={!registro && !CADASTRO_SIMULACAO} disabled={identidadeCompartilhada} />
              </label>
            )}
            <label className="wide">
              Endereço
              <input data-campo="endereco" autoComplete="off" value={formulario.endereco || ''} onChange={alterar}
                maxLength={255} required={!registro && !CADASTRO_SIMULACAO}
                disabled={identidadeCompartilhada} />
            </label>

            {cliente ? (
              <>
                <label>
                  Telefone
                  <input
                    data-campo="telefone" autoComplete="off"
                    value={formulario.telefone || ''}
                    onChange={alterar}
                    required={!CADASTRO_SIMULACAO}
                  />
                </label>
                <label>
                  E-mail
                  <input
                    type="email"
                    data-campo="email" autoComplete="off"
                    value={formulario.email || ''}
                    onChange={alterar}
                  />
                </label>
                <label className="wide">
                  Cidade
                  <input
                    data-campo="cidade" autoComplete="off"
                    value={formulario.cidade || ''}
                    onChange={alterar}
                  />
                </label>
                <label>
                  Situação cadastral
                  {registro ? (
                    <select name="cadastro_status" value={formulario.cadastro_status}
                      onChange={alterar} aria-describedby="ajuda-situacao-cliente">
                      <option value="PROVISORIO">Provisória</option>
                      <option value="VALIDADO">Validada</option>
                      <option value="COMPLETO">Completa</option>
                    </select>
                  ) : <strong>Definida ao salvar</strong>}
                  <small id="ajuda-situacao-cliente">
                    Provisória: sem documento válido. Validada: documento válido.
                    Completa: documento válido, e-mail e cidade. A situação cadastral é independente do status ativo.
                  </small>
                </label>
                <label>
                  Tipo de cobrança
                  <select
                    name="tipo_cobranca"
                    value={formulario.tipo_cobranca}
                    onChange={alterar}
                  >
                    <option value="ANTECIPADO">Antecipado</option>
                    <option value="FATURAMENTO_SEMANAL">
                      Faturamento semanal
                    </option>
                  </select>
                </label>
                <label>
                  Dia da semana do fechamento
                  <select
                    name="dia_fechamento"
                    value={formulario.dia_fechamento ?? ''}
                    onChange={alterar}
                    disabled={formulario.tipo_cobranca !== 'FATURAMENTO_SEMANAL'}
                  >
                    <option value="0">Domingo</option>
                    <option value="1">Segunda-feira</option>
                    <option value="2">Terça-feira</option>
                    <option value="3">Quarta-feira</option>
                    <option value="4">Quinta-feira</option>
                    <option value="5">Sexta-feira</option>
                    <option value="6">Sábado</option>
                  </select>
                </label>
                <label>
                  Prazo de pagamento
                  <input
                    type="number"
                    min="0"
                    name="prazo_pagamento_dias"
                    value={formulario.prazo_pagamento_dias || '0'}
                    onChange={alterar}
                  />
                </label>
                <label>
                  Limite de crédito (BRL)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    name="limite_credito"
                    value={formulario.limite_credito || ''}
                    onChange={alterar}
                  />
                </label>
                <label>
                  Crédito
                  <select
                    name="credito_status"
                    value={formulario.credito_status}
                    onChange={alterar}
                  >
                    <option value="LIBERADO">Liberado</option>
                    <option value="BLOQUEADO">Bloqueado</option>
                  </select>
                </label>
                <label className="wide">
                  Observação de crédito
                  <textarea
                    name="credito_observacao"
                    value={formulario.credito_observacao || ''}
                    onChange={alterar}
                  />
                </label>
                {!registro ? (
                  <label className="registry-check wide">
                    <input
                      type="checkbox"
                      name="vip"
                      checked={Boolean(formulario.vip)}
                      onChange={alterar}
                    />
                    Cadastrar como cliente VIP
                  </label>
                ) : (
                  <label className="wide">
                    Situação VIP
                    <select
                      name="vip_status"
                      value={formulario.vip_status || ''}
                      onChange={alterar}
                    >
                      <option value="">Sem plano VIP</option>
                      <option value="ATIVO">Ativo</option>
                      <option value="AGUARDANDO_PAGAMENTO">Aguardando pagamento</option>
                      <option value="VENCIDO">Vencido</option>
                      <option value="SUSPENSO">Suspenso</option>
                      <option value="CANCELADO">Cancelado</option>
                    </select>
                  </label>
                )}
                {(formulario.vip || formulario.vip_status) && (
                  <>
                    <label>
                      Mensalidade VIP
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        name="valor_mensalidade"
                        value={formulario.valor_mensalidade ?? '90'}
                        onChange={alterar}
                        required
                      />
                    </label>
                    <label>
                      Próximo vencimento VIP
                      <input
                        type="date"
                        name="proximo_vencimento"
                        value={String(formulario.proximo_vencimento || '').slice(0, 10)}
                        onChange={alterar}
                      />
                    </label>
                  </>
                )}
              </>
            ) : (
              <>
                <label>
                  Pessoa de contato
                  <input
                    data-campo="contato" autoComplete="off"
                    value={formulario.contato || ''}
                    onChange={alterar}
                  />
                </label>
                <label>
                  Telefone
                  <input
                    data-campo="telefone" autoComplete="off"
                    value={formulario.telefone || ''}
                    onChange={alterar}
                    disabled={identidadeCompartilhada}
                  />
                </label>
                <label>
                  WhatsApp
                  <input
                    data-campo="whatsapp" autoComplete="off"
                    value={formulario.whatsapp || ''}
                    onChange={alterar}
                    disabled={identidadeCompartilhada}
                  />
                </label>
                <label className="wide">
                  E-mail
                  <input
                    type="email"
                    data-campo="email" autoComplete="off"
                    value={formulario.email || ''}
                    onChange={alterar}
                    disabled={identidadeCompartilhada}
                  />
                </label>
                <label>
                  Início do atendimento
                  <input
                    type="time"
                    name="horario_inicio"
                    value={(formulario.horario_inicio || '').slice(0, 5)}
                    onChange={alterar}
                  />
                </label>
                <label>
                  Fim do atendimento
                  <input
                    type="time"
                    name="horario_fim"
                    value={(formulario.horario_fim || '').slice(0, 5)}
                    onChange={alterar}
                  />
                </label>
                <label className="wide">
                  Observações
                  <textarea
                    name="observacoes"
                    value={formulario.observacoes || ''}
                    onChange={alterar}
                  />
                </label>
              </>
            )}
          </div>
          </fieldset>

          <footer>
            <button type="button" className="registry-cancel" onClick={aoFechar}>
              {somenteLeitura ? 'Fechar' : 'Cancelar'}
            </button>
            {!somenteLeitura && <button type="submit" className="registry-save"
              disabled={salvando || (!comoCliente && !comoFornecedor)}>
              {salvando ? 'Salvando...' : 'Salvar'}
            </button>}
          </footer>
        </form>
      </section>
    </div>
  );
}

function ModalServicosFornecedor({ token, fornecedor, podeEditar, aoFechar }) {
  const [catalogo, setCatalogo] = useState([]);
  const [regras, setRegras] = useState([]);
  const [formulario, setFormulario] = useState(SERVICO_FORNECEDOR_INICIAL);
  const [editandoId, setEditandoId] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro('');
    try {
      const vinculados = await listarServicosFornecedor(token, fornecedor.id);
      setCatalogo(vinculados.catalogo || []);
      setRegras(vinculados.dados || []);
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setCarregando(false);
    }
  }, [fornecedor.id, token]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  function alterar(evento) {
    const { name, value, type, checked } = evento.target;
    setFormulario(atual => {
      const proximo = {
        ...atual,
        [name]: type === 'checkbox' ? (checked ? 1 : 0) : value
      };
      if (name === 'codigo_servico') {
        const servico = catalogo.find(item => item.codigo === value);
        if (servico) {
          proximo.descricao = servico.nome;
          proximo.marca = servico.marca || '';
        }
      }
      return proximo;
    });
  }

  function editar(regra) {
    setEditandoId(regra.id);
    setFormulario({
      ...SERVICO_FORNECEDOR_INICIAL,
      ...regra,
      ano_inicio: regra.ano_inicio ?? '',
      ano_fim: regra.ano_fim ?? '',
      prazo_estimado_minutos: regra.prazo_estimado_minutos ?? ''
    });
    setErro('');
  }

  function limpar() {
    setEditandoId(null);
    setFormulario(SERVICO_FORNECEDOR_INICIAL);
  }

  async function salvar(evento) {
    evento.preventDefault();
    setSalvando(true);
    setErro('');
    try {
      if (editandoId) {
        await atualizarServicoFornecedor(
          token,
          fornecedor.id,
          editandoId,
          formulario
        );
      } else {
        await cadastrarServicoFornecedor(token, fornecedor.id, formulario);
      }
      limpar();
      await carregar();
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setSalvando(false);
    }
  }

  async function alternar(regra) {
    const acao = regra.ativo ? 'desativar' : 'ativar';
    if (!window.confirm(
      `Confirma ${acao} a regra do serviço ${regra.codigo_servico}?`
    )) return;
    setErro('');
    try {
      await atualizarServicoFornecedor(token, fornecedor.id, regra.id, {
        ...regra,
        ativo: regra.ativo ? 0 : 1
      });
      await carregar();
    } catch (falha) {
      setErro(falha.message);
    }
  }

  return (
    <div className="registry-overlay">
      <section
        className="registry-modal registry-services-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`titulo-servicos-fornecedor-${fornecedor.id}`}
      >
        <header>
          <div>
            <span>SERVIÇOS E CUSTOS</span>
            <h2 id={`titulo-servicos-fornecedor-${fornecedor.id}`}>
              {fornecedor.nome}
            </h2>
          </div>
          <button type="button" onClick={aoFechar} aria-label="Fechar">
            <X size={20} />
          </button>
        </header>

        {podeEditar && <form onSubmit={salvar}>
          {erro && <div className="registry-error">{erro}</div>}
          <div className="registry-form">
            <label className="wide">
              Serviço
              <select
                name="codigo_servico"
                value={formulario.codigo_servico}
                onChange={alterar}
                required
              >
                <option value="">Selecione</option>
                {catalogo.map(item => (
                  <option key={item.codigo} value={item.codigo}>
                    {item.nome} ({item.codigo})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Custo
              <input
                type="number"
                name="custo"
                min="0"
                step="0.01"
                value={formulario.custo}
                onChange={alterar}
                required
              />
            </label>
            <label>
              Moeda
              <select name="moeda" value={formulario.moeda} onChange={alterar}>
                <option value="BRL">BRL</option>
                <option value="USD">USD</option>
                <option value="PYG">PYG</option>
              </select>
            </label>
            <label>
              Marca
              <input name="marca" value={formulario.marca || ''} onChange={alterar} />
            </label>
            <label>
              Modelo
              <input name="modelo" value={formulario.modelo || ''} onChange={alterar} />
            </label>
            <label>
              Ano inicial
              <input
                type="number"
                name="ano_inicio"
                min="1900"
                max="2200"
                value={formulario.ano_inicio}
                onChange={alterar}
              />
            </label>
            <label>
              Ano final
              <input
                type="number"
                name="ano_fim"
                min="1900"
                max="2200"
                value={formulario.ano_fim}
                onChange={alterar}
              />
            </label>
            <label>
              Prazo estimado (minutos)
              <input
                type="number"
                name="prazo_estimado_minutos"
                min="0"
                value={formulario.prazo_estimado_minutos}
                onChange={alterar}
              />
            </label>
            <label className="registry-check">
              <input
                type="checkbox"
                name="ativo"
                checked={Boolean(Number(formulario.ativo))}
                onChange={alterar}
              />
              Regra ativa
            </label>
          </div>
          <footer>
            {editandoId && (
              <button type="button" className="registry-cancel" onClick={limpar}>
                Cancelar edição
              </button>
            )}
            <button type="submit" className="registry-save" disabled={salvando}>
              {salvando ? 'Salvando...' : editandoId ? 'Atualizar regra' : 'Adicionar regra'}
            </button>
          </footer>
        </form>}

        <div className="registry-service-list">
          {carregando ? (
            <p>Carregando serviços...</p>
          ) : regras.length === 0 ? (
            <p>Nenhum serviço configurado para este fornecedor.</p>
          ) : (
            <div className="registry-table-wrap">
              <table className="registry-table">
                <thead>
                  <tr>
                    <th>Serviço</th>
                    <th>Aplicação</th>
                    <th>Custo</th>
                    <th>Prazo</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {regras.map(regra => (
                    <tr key={regra.id}>
                      <td>
                        <strong>{regra.servico_nome || regra.descricao}</strong>
                        <span>{regra.codigo_servico}</span>
                      </td>
                      <td>
                        <strong>{[regra.marca, regra.modelo].filter(Boolean).join(' / ') || 'Geral'}</strong>
                        <span>
                          {regra.ano_inicio || regra.ano_fim
                            ? `${regra.ano_inicio || '…'}–${regra.ano_fim || '…'}`
                            : 'Todos os anos'}
                        </span>
                      </td>
                      <td><strong>{regra.moeda} {Number(regra.custo).toFixed(2)}</strong></td>
                      <td>{regra.prazo_estimado_minutos ? `${regra.prazo_estimado_minutos} min` : '—'}</td>
                      <td>
                        <span className={regra.ativo ? 'registry-active' : 'registry-blocked'}>
                          {regra.ativo ? 'Ativo' : 'Inativo'}
                        </span>
                      </td>
                      <td>
                        {podeEditar && <div className="registry-row-actions">
                          <button type="button" title="Editar regra" onClick={() => editar(regra)}>
                            <Pencil size={16} />
                          </button>
                          <button
                            type="button"
                            title={regra.ativo ? 'Desativar regra' : 'Ativar regra'}
                            onClick={() => alternar(regra)}
                          >
                            {regra.ativo ? <Ban size={16} /> : <CheckCircle2 size={16} />}
                          </button>
                        </div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function ModalCatalogoServicos({ token, podeCriar, podeEditar, aoFechar }) {
  const [dados, setDados] = useState([]);
  const [formulario, setFormulario] = useState(SERVICO_CATALOGO_INICIAL);
  const [editandoId, setEditandoId] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro('');
    try {
      const resposta = await listarCatalogoServicos(token);
      setDados(resposta.dados || []);
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setCarregando(false);
    }
  }, [token]);

  useEffect(() => { carregar(); }, [carregar]);

  function alterar(evento) {
    const { name, value, type, checked } = evento.target;
    setFormulario(atual => ({
      ...atual,
      [name]: type === 'checkbox' ? (checked ? 1 : 0) : value
    }));
  }

  function editar(item) {
    setEditandoId(item.id);
    setFormulario({
      ...SERVICO_CATALOGO_INICIAL,
      ...item,
      preco_base: item.preco_base ?? '',
      preco_vip: item.preco_vip ?? ''
    });
    setErro('');
  }

  function limpar() {
    setEditandoId(null);
    setFormulario(SERVICO_CATALOGO_INICIAL);
  }

  function rotuloProntidao(status) {
    return ({
      OPERACIONAL: 'Operacional',
      CONFIGURACAO_PENDENTE: 'Configuração pendente',
      SOMENTE_CATALOGO: 'Somente catálogo',
      INATIVO: 'Inativo'
    })[status] || 'Não verificado';
  }

  function detalheProntidao(item) {
    const prontidao = item.prontidao || {};
    if (prontidao.status === 'OPERACIONAL') {
      return `${prontidao.processador} · ${prontidao.fornecedores_ativos} fornecedor(es)`;
    }
    const mensagens = {
      PROCESSADOR_AUSENTE: 'fluxo ainda não implementado',
      ENTRADA_CHASSI_AUSENTE: 'chassi obrigatório não configurado',
      INTEGRACAO_API_JOELPIRES_NAO_CONFIGURADA: 'integração Joel Pires não configurada',
      FORNECEDOR_FALLBACK_AUSENTE: 'fornecedor de contingência ausente',
      SERVICO_INATIVO: 'cadastro inativo'
    };
    return (prontidao.lacunas || []).map(codigo => mensagens[codigo] || codigo).join(' · ');
  }

  async function salvar(evento) {
    evento.preventDefault();
    setSalvando(true);
    setErro('');
    try {
      if (editandoId) await atualizarServico(token, editandoId, formulario);
      else await cadastrarServico(token, formulario);
      limpar();
      await carregar();
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setSalvando(false);
    }
  }

  async function alternar(item) {
    const acao = item.ativo ? 'desativar' : 'ativar';
    if (!window.confirm(`Confirma ${acao} o serviço ${item.nome}?`)) return;
    setErro('');
    try {
      await atualizarServico(token, item.id, { ...item, ativo: item.ativo ? 0 : 1 });
      await carregar();
    } catch (falha) {
      setErro(falha.message);
    }
  }

  return (
    <div className="registry-overlay">
      <section className="registry-modal registry-services-modal" role="dialog"
        aria-modal="true" aria-labelledby="titulo-catalogo-servicos">
        <header>
          <div><span>CATÁLOGO OPERACIONAL</span>
            <h2 id="titulo-catalogo-servicos">Catálogo de serviços</h2></div>
          <button type="button" onClick={aoFechar} aria-label="Fechar"><X size={20} /></button>
        </header>

        {(podeCriar || (podeEditar && editandoId)) && <form onSubmit={salvar}>
          {erro && <div className="registry-error">{erro}</div>}
          <div className="registry-form">
            <label>Código
              <input name="codigo" value={formulario.codigo} onChange={alterar}
                pattern="[A-Za-z0-9_-]{2,60}" disabled={Boolean(editandoId)} required />
            </label>
            <label className="wide">Nome do serviço
              <input name="nome" value={formulario.nome} onChange={alterar} required />
            </label>
            <label>Categoria
              <input name="categoria" value={formulario.categoria || ''} onChange={alterar} />
            </label>
            <label>Marca
              <input name="marca" value={formulario.marca || ''} onChange={alterar} />
            </label>
            <label>Preço base
              <input type="number" name="preco_base" min="0" step="0.01"
                value={formulario.preco_base} onChange={alterar} required />
            </label>
            <label>Preço VIP
              <input type="number" name="preco_vip" min="0" step="0.01"
                value={formulario.preco_vip} onChange={alterar} />
            </label>
            <label>Moeda
              <select name="moeda" value={formulario.moeda} onChange={alterar}>
                <option value="BRL">BRL</option><option value="USD">USD</option>
                <option value="PYG">PYG</option>
              </select>
            </label>
            {[['exige_placa', 'Exige placa'], ['exige_chassi', 'Exige chassi'],
              ['exige_documento', 'Exige documento']].map(([nome, rotulo]) => (
              <label className="registry-check" key={nome}>
                <input type="checkbox" name={nome}
                  checked={Boolean(Number(formulario[nome]))} onChange={alterar} />
                {rotulo}
              </label>
            ))}
          </div>
          <footer>
            {editandoId && <button type="button" className="registry-cancel" onClick={limpar}>
              Cancelar edição
            </button>}
            <button type="submit" className="registry-save" disabled={salvando}>
              {salvando ? 'Salvando...' : editandoId ? 'Atualizar serviço' : 'Cadastrar serviço'}
            </button>
          </footer>
        </form>}
        {!podeCriar && !editandoId && erro && <div className="registry-error">{erro}</div>}

        <div className="registry-service-list">
          {carregando ? <p>Carregando catálogo...</p> : dados.length === 0
            ? <p>Nenhum serviço cadastrado.</p>
            : <div className="registry-table-wrap"><table className="registry-table">
              <thead><tr><th>Serviço</th><th>Preço</th><th>Entradas</th><th>Operação</th><th>Status</th><th /></tr></thead>
              <tbody>{dados.map(item => <tr key={item.id}>
                <td><strong>{item.nome}</strong><span>{item.codigo} · {item.marca || 'Geral'}</span></td>
                <td><strong>{item.moeda} {Number(item.preco_base).toFixed(2)}</strong>
                  <span>{item.preco_vip === null ? 'Sem preço VIP' :
                    `VIP ${item.moeda} ${Number(item.preco_vip).toFixed(2)}`}</span></td>
                <td>{[
                  item.exige_placa && 'Placa', item.exige_chassi && 'Chassi',
                  item.exige_documento && 'Documento'
                ].filter(Boolean).join(' · ') || 'Nenhuma obrigatória'}</td>
                <td><span className={item.prontidao?.status === 'OPERACIONAL'
                  ? 'registry-active' : item.prontidao?.status === 'CONFIGURACAO_PENDENTE'
                    ? 'registry-pending' : 'registry-blocked'}>
                  {rotuloProntidao(item.prontidao?.status)}</span>
                  <small>{detalheProntidao(item)}</small></td>
                <td><span className={item.ativo ? 'registry-active' : 'registry-blocked'}>
                  {item.ativo ? 'Ativo' : 'Inativo'}</span></td>
                <td>{podeEditar && <div className="registry-row-actions">
                  <button type="button" title="Editar serviço" onClick={() => editar(item)}>
                    <Pencil size={16} /></button>
                  <button type="button" title={item.ativo ? 'Desativar serviço' : 'Ativar serviço'}
                    onClick={() => alternar(item)}>{item.ativo
                      ? <Ban size={16} /> : <CheckCircle2 size={16} />}</button>
                </div>}</td>
              </tr>)}</tbody>
            </table></div>}
        </div>
      </section>
    </div>
  );
}

function Cabecalho({ tipo, carregando, podeCriar, aoAtualizar, aoNovo, aoCatalogo }) {
  const cliente = tipo === 'cliente';

  return (
    <div className="registry-heading">
      <div>
        <span>CENTRAL OPERACIONAL</span>
        <h1>Cadastro de Cliente e Fornecedor</h1>
        <p>
          {tipo === 'todos' ? 'Consulte clientes e fornecedores na mesma lista.' : cliente
            ? 'Cadastros, cobranças, crédito e relacionamento.'
            : 'Parceiros, sistemas, horários e canais de atendimento.'}
        </p>
      </div>
      <div className="registry-actions">
        {!cliente && aoCatalogo && <button type="button" onClick={aoCatalogo}>
          <Wrench size={16} /> Catálogo de serviços
        </button>}
        <button type="button" onClick={aoAtualizar}>
          <RefreshCw size={16} className={carregando ? 'rotating' : ''} />
          Atualizar
        </button>
        {podeCriar && <button type="button" className="registry-new" onClick={aoNovo}>
          <Plus size={17} />
          {tipo === 'todos' ? 'Novo cadastro' : cliente ? 'Novo cliente' : 'Novo fornecedor'}
        </button>}
      </div>
    </div>
  );
}

function Indicadores({ tipo, resumo }) {
  const cliente = tipo === 'cliente';

  const itens = cliente
    ? [
        ['Total', resumo.total, UsersRound],
        ['Ativos', resumo.ativos, CheckCircle2],
        ['VIP ativos', resumo.vips_ativos, ShieldCheck],
        ['Faturamento semanal', resumo.faturamento_semanal, CircleDollarSign],
        ['Crédito bloqueado', resumo.credito_bloqueado, ShieldCheck]
      ]
    : [
        ['Total', resumo.total, Truck],
        ['Ativos', resumo.ativos, CheckCircle2],
        ['Pessoas/empresas',
          Number(resumo.pessoas || 0) + Number(resumo.empresas || 0),
          Building2],
        ['APIs/sistemas',
          Number(resumo.apis || 0) + Number(resumo.sistemas || 0),
          ShieldCheck]
      ];

  return (
    <div className="registry-metrics">
      {itens.map(([titulo, valor, Icone]) => (
        <article key={titulo}>
          <span><Icone size={18} /></span>
          <div>
            <small>{titulo}</small>
            <strong>{Number(valor || 0)}</strong>
          </div>
        </article>
      ))}
    </div>
  );
}

function DadosComerciaisCliente({ registro }) {
  if (!registro) return <><td>—</td><td>—</td></>;
  return (
    <>
      <td>
        <strong>
          {registro.tipo_cobranca === 'FATURAMENTO_SEMANAL'
            ? 'Semanal'
            : 'Antecipado'}
        </strong>
        {registro.vip_status && <span>VIP: {registro.vip_status}</span>}
      </td>
      <td>
        <span className={`registry-badge credit-${registro.credito_status}`}>
          {registro.credito_status || 'LIBERADO'}
        </span>
        {registro.tipo_cobranca === 'FATURAMENTO_SEMANAL' && (
          registro.limite_credito === null ? (
            <small>Sem teto automático</small>
          ) : (
            <small title={`${dinheiroBRL(registro.credito_comprometido_brl)} comprometidos`}>
              Saldo: {dinheiroBRL(Math.max(
                Number(registro.limite_credito) -
                Number(registro.credito_comprometido_brl || 0),
                0
              ))} de {dinheiroBRL(registro.limite_credito)}
            </small>
          )
        )}
      </td>
    </>
  );
}

function mesclarCadastros(clientes, fornecedores) {
  const registros = new Map(clientes.map(cliente => [
    `cliente-${cliente.id}`, { ...cliente, clienteRegistro: cliente }
  ]));
  for (const fornecedor of fornecedores) {
    const chave = fornecedor.cliente_id
      ? `cliente-${fornecedor.cliente_id}` : `fornecedor-${fornecedor.id}`;
    const existente = registros.get(chave);
    registros.set(chave, { ...fornecedor, ...existente, fornecedorRegistro: fornecedor });
  }
  return [...registros.entries()].map(([chave, registro]) => ({ ...registro, chave }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

function TelaCadastro({ tipo, buscaInicial = '', permissoes = [], mudarTipo }) {
  const cliente = tipo === 'cliente';
  const todos = tipo === 'todos';
  const token = useMemo(() => obterToken(), []);
  const permissao = permissoes.find(item =>
    item.codigo === (cliente ? 'CLIENTES' : 'FORNECEDORES')
  ) || {};
  const podeCriar = Number(permissao.criar) === 1;
  const podeEditar = Number(permissao.editar) === 1;
  const podeCriarCliente = permissoes.some(item => item.codigo === 'CLIENTES' && Number(item.criar) === 1);
  const podeEditarCliente = permissoes.some(item => item.codigo === 'CLIENTES' && Number(item.editar) === 1);
  const podeEditarFornecedor = permissoes.some(item => item.codigo === 'FORNECEDORES' && Number(item.editar) === 1);
  const podeCriarFornecedor = permissoes.some(item => item.codigo === 'FORNECEDORES' && Number(item.criar) === 1);
  const podeVerClientes = permissoes.some(item => item.codigo === 'CLIENTES' && Number(item.visualizar) === 1);
  const podeVerFornecedores = permissoes.some(item => item.codigo === 'FORNECEDORES' && Number(item.visualizar) === 1);
  const [dados, setDados] = useState([]);
  const [resumo, setResumo] = useState({});
  const [busca, setBusca] = useState(buscaInicial);
  const [filtro, setFiltro] = useState(buscaInicial);
  const [status, setStatus] = useState(buscaInicial ? '' : '1');
  const [categoria, setCategoria] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [erroModal, setErroModal] = useState('');
  const [modal, setModal] = useState(null);
  const [tipoModal, setTipoModal] = useState(tipo);
  const [somenteLeituraModal, setSomenteLeituraModal] = useState(false);
  const [alterandoStatus, setAlterandoStatus] = useState(false);
  const [servicosFornecedor, setServicosFornecedor] = useState(null);
  const [catalogoServicos, setCatalogoServicos] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro('');

    try {
      if (todos) {
        const [clientes, fornecedores] = await Promise.all([
          podeVerClientes ? listarClientes(token, filtro) : {},
          podeVerFornecedores ? listarFornecedores(token) : {}
        ]);
        const termo = filtro.toLocaleLowerCase('pt-BR');
        const numeros = termo.replace(/\D/g, '');
        const fornecedoresFiltrados = (fornecedores.dados || []).filter(item =>
          !termo || [item.nome, item.contato, item.telefone, item.whatsapp, item.email,
            item.cpf, item.cnpj, item.endereco].some(valor =>
            valor && String(valor).toLocaleLowerCase('pt-BR').includes(termo)
          ) || (numeros.length >= 3 && /^[\d\s()+./-]+$/.test(termo) &&
            [item.cpf, item.cnpj, item.telefone, item.whatsapp].some(valor =>
              String(valor || '').replace(/\D/g, '').includes(numeros)
            ))
        );
        const clientesEncontrados = clientes.dados || [];
        const ids = new Set(clientesEncontrados.map(item => String(item.id)));
        const vinculados = (fornecedores.dados || []).filter(item =>
          item.cliente_id && ids.has(String(item.cliente_id)));
        const fornecedoresPorId = new Map([...fornecedoresFiltrados, ...vinculados]
          .map(item => [item.id, item]));
        setDados(mesclarCadastros(clientesEncontrados, [...fornecedoresPorId.values()]));
        return;
      }
      const [lista, indicadores] = cliente
        ? await Promise.all([
            listarClientes(token, filtro),
            buscarResumoClientes(token)
          ])
        : await Promise.all([
            listarFornecedores(token),
            buscarResumoFornecedores(token)
          ]);

      setDados(lista.dados || []);
      setResumo(indicadores.resumo || {});
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setCarregando(false);
    }
  }, [cliente, token, filtro, todos, podeVerClientes, podeVerFornecedores]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const dadosFiltrados = useMemo(() => {
    const termo = filtro.toLowerCase();

    return dados.filter(registro => {
      const fornecedor = todos ? registro.fornecedorRegistro : cliente ? null : registro;
      if (categoria && (!fornecedor || (fornecedor.categoria_fornecedor ?? 'SERVICOS') !== categoria)) return false;
      if (todos) {
        return status === '' || [registro.clienteRegistro, registro.fornecedorRegistro]
          .some(item => item && Number(item.ativo) === Number(status));
      }
      if (status !== '' && Number(registro.ativo) !== Number(status)) {
        return false;
      }

      if (cliente || !termo) return true;

      return [
        registro.nome,
        registro.contato,
        registro.telefone,
        registro.whatsapp,
        registro.email,
        registro.cpf,
        registro.cnpj,
        registro.endereco,
        registro.tipo
      ].some(valor => String(valor || '').toLowerCase().includes(termo)) ||
        (/^[\d./-]+$/.test(termo) &&
          [registro.cpf, registro.cnpj].some(valor => valor?.includes(termo.replace(/\D/g, ''))));
    });
  }, [dados, filtro, status, categoria, cliente, todos]);

  async function salvar(formulario) {
    setSalvando(true);
    setErroModal('');

    try {
      const { comoCliente, ...dadosCadastro } = formulario;
      if (modal?.id ? tipoModal === 'cliente' : comoCliente) {
        if (modal?.id) {
          await atualizarCliente(token, modal.id, dadosCadastro);
        } else {
          await cadastrarCliente(token, dadosCadastro);
        }
      } else if (modal?.id) {
        await atualizarFornecedor(token, modal.id, dadosCadastro);
      } else {
        await cadastrarFornecedor(token, dadosCadastro);
      }

      setModal(null);
      await carregar();
    } catch (falha) {
      setErroModal(falha.message);
    } finally {
      setSalvando(false);
    }
  }

  async function alternar(registro, papel = tipo) {
    if (alterandoStatus) return;
    const ativo = Number(registro.ativo) === 1;
    const acao = ativo ? 'desativar' : 'reativar';
    const entidade = papel === 'cliente' ? 'o cliente' : 'o fornecedor';
    const complemento = ativo
      ? ' O cadastro será preservado e poderá ser reativado depois.'
      : '';

    const confirmado = window.confirm(
      `Confirma ${acao} ${entidade} "${registro.nome}"?${complemento}`
    );

    if (!confirmado) return;

    setErro('');
    setAlterandoStatus(true);

    try {
      if (papel === 'cliente') {
        await alterarStatusCliente(token, registro.id, ativo ? 0 : 1);
      } else {
        await alterarStatusFornecedor(
          token,
          registro.id,
          ativo ? 0 : 1
        );
      }

      await carregar();
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setAlterandoStatus(false);
    }
  }

  function pesquisar(evento) {
    evento.preventDefault();
    setFiltro(busca.trim());
  }

  return (
    <section className="registry-page">
      <Cabecalho
        tipo={tipo}
        carregando={carregando}
        podeCriar={todos ? podeCriarCliente || podeCriarFornecedor : podeCriar}
        aoAtualizar={carregar}
        aoNovo={() => {
          setTipoModal(todos ? (podeCriarCliente ? 'cliente' : 'fornecedor') : tipo);
          setSomenteLeituraModal(false);
          setErroModal('');
          setModal({});
        }}
        aoCatalogo={tipo === 'fornecedor' ? () => setCatalogoServicos(true) : null}
      />

      {!todos && <Indicadores tipo={tipo} resumo={resumo} />}

      <div className="registry-panel">
        <form className="registry-filters" autoComplete="off" onSubmit={pesquisar}>
          <select aria-label="Tipo de cadastro" value={tipo}
            onChange={evento => mudarTipo(evento.target.value, busca)}>
            <option value="todos">Todos</option>
            {permissoes.some(item => item.codigo === 'CLIENTES' && Number(item.visualizar) === 1) &&
              <option value="cliente">Clientes</option>}
            {permissoes.some(item => item.codigo === 'FORNECEDORES' && Number(item.visualizar) === 1) &&
              <option value="fornecedor">Fornecedores</option>}
          </select>
          {!cliente && podeVerFornecedores && (
            <select aria-label="Categoria do fornecedor" value={categoria}
              onChange={evento => setCategoria(evento.target.value)}>
              <option value="">Todas as categorias</option>
              {Object.entries(CATEGORIAS_FORNECEDOR).map(([codigo, rotulo]) => (
                <option key={codigo} value={codigo}>Fornecedores de {rotulo.toLowerCase()}</option>
              ))}
            </select>
          )}
          <div>
            <Search size={17} />
            <input
              value={busca}
              autoComplete="off"
              onChange={evento => setBusca(evento.target.value)}
              placeholder={
                cliente || todos
                  ? 'Nome, telefone, CPF, CNPJ ou e-mail'
                  : 'Nome, contato, telefone, WhatsApp ou e-mail'
              }
            />
          </div>
          <select
            aria-label="Status do cadastro"
            value={status}
            onChange={evento => setStatus(evento.target.value)}
          >
            <option value="">Todos os status</option>
            <option value="1">Ativos</option>
            <option value="0">Desativados</option>
          </select>
          <button type="submit">Pesquisar</button>
        </form>

        {erro && <div className="registry-page-error">{erro}</div>}

        {todos ? (
          <div className="registry-table-wrap">
            <table className="registry-table">
              <thead><tr><th>Nome</th><th>Cadastro</th><th>CPF ou CNPJ</th>
                <th>Contato</th><th>Cobrança e VIP</th><th>Crédito</th><th>Status</th><th>Ações</th></tr></thead>
              <tbody>
                {carregando && <tr><td colSpan="8">Carregando…</td></tr>}
                {!carregando && !dadosFiltrados.length &&
                  <tr><td colSpan="8" className="registry-empty">Nenhum registro encontrado.</td></tr>}
                {dadosFiltrados.map(registro => {
                  const perfis = [
                    ['cliente', 'Cliente', registro.clienteRegistro],
                    ['fornecedor', 'Fornecedor', registro.fornecedorRegistro]
                  ].filter(([, , item]) => item);
                  return (
                    <tr key={registro.chave}>
                      <td><strong>{registro.nome}</strong>{registro.cidade && <small>{registro.cidade}</small>}</td>
                      <td>{perfis.map(([, rotulo]) => rotulo).join(' e ')}
                        {registro.fornecedorRegistro && <small>{CATEGORIAS_FORNECEDOR[registro.fornecedorRegistro.categoria_fornecedor ?? 'SERVICOS']}</small>}
                      </td>
                      <td>{registro.cpf || registro.cnpj || '—'}</td>
                      <td><strong>{registro.telefone || registro.whatsapp || '—'}</strong>{registro.email && <small>{registro.email}</small>}</td>
                      <DadosComerciaisCliente registro={registro.clienteRegistro} />
                      <td>{perfis.map(([chave, rotulo, item]) =>
                        <div key={chave}>{rotulo}: {Number(item.ativo) === 1 ? 'ativo' : 'desativado'}</div>
                      )}</td>
                      <td><div className="registry-row-actions">
                        {perfis.map(([chave, rotulo, item]) => {
                          const podeAlterar = chave === 'cliente' ? podeEditarCliente : podeEditarFornecedor;
                          const acao = Number(item.ativo) === 1 ? 'Desativar' : 'Reativar';
                          const complemento = perfis.length > 1 ? ` ${rotulo.toLowerCase()}` : '';
                          return podeAlterar ? (
                            <div key={chave} className="registry-inline-actions">
                              <button type="button" aria-label={`Editar ${rotulo.toLowerCase()} ${item.nome}`}
                                onClick={() => {
                                  setTipoModal(chave);
                                  setSomenteLeituraModal(false);
                                  setErroModal('');
                                  setModal(item);
                                }}>Editar{complemento}</button>
                              <button type="button" disabled={alterandoStatus}
                                aria-label={`${acao} ${rotulo.toLowerCase()} ${item.nome}`}
                                onClick={() => alternar(item, chave)}>{acao}{complemento}</button>
                            </div>
                          ) : (
                            <button key={chave} type="button" className="registry-link-action"
                              onClick={() => {
                                setTipoModal(chave);
                                setSomenteLeituraModal(true);
                                setErroModal('');
                                setModal(item);
                              }}>
                              Ver {rotulo.toLowerCase()}
                            </button>
                          );
                        })}
                      </div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <div className="registry-table-wrap">
          <table className="registry-table">
            <thead>
              {cliente ? (
                <tr>
                  <th>Cliente</th>
                  <th>Contato</th>
                  <th>Cadastro</th>
                  <th>Cobrança</th>
                  <th>Crédito</th>
                  <th>Status</th>
                  <th />
                </tr>
              ) : (
                <tr>
                  <th>Fornecedor</th>
                  <th>Contato</th>
                  <th>Comunicação</th>
                  <th>Horário</th>
                  <th>Tipo</th>
                  <th>Status</th>
                  <th />
                </tr>
              )}
            </thead>
            <tbody>
              {!carregando && dadosFiltrados.length === 0 && (
                <tr>
                  <td colSpan="7" className="registry-empty">
                    Nenhum registro encontrado.
                  </td>
                </tr>
              )}

              {dadosFiltrados.map(registro => (
                <tr key={registro.id}>
                  {cliente ? (
                    <>
                      <td>
                        <strong>{registro.nome}</strong>
                        <span>{registro.cidade || 'Cidade não informada'}</span>
                        {Number(registro.fornecedor_vinculado) === 1 && <span>Também fornecedor</span>}
                      </td>
                      <td>
                        <strong>{registro.telefone}</strong>
                        <span>{registro.email || 'E-mail não informado'}</span>
                      </td>
                      <td>
                        <span className={`registry-badge badge-${registro.cadastro_status}`}>
                          {registro.cadastro_status}
                        </span>
                        <small>{registro.cpf || registro.cnpj || 'Sem documento'}</small>
                      </td>
                      <DadosComerciaisCliente registro={registro} />
                    </>
                  ) : (
                    <>
                      <td>
                        <strong>{registro.nome}</strong>
                        <span>{registro.contato || 'Contato não informado'}</span>
                      </td>
                      <td>
                        <strong>{registro.telefone || '—'}</strong>
                        <span>{registro.email || 'E-mail não informado'}</span>
                      </td>
                      <td>
                        <strong>{registro.whatsapp || '—'}</strong>
                        <span>WhatsApp</span>
                      </td>
                      <td>
                        <Clock3 size={14} />
                        <strong>
                          {registro.horario_inicio
                            ? `${registro.horario_inicio.slice(0, 5)}–${(registro.horario_fim || '').slice(0, 5)}`
                            : 'Não definido'}
                        </strong>
                      </td>
                      <td>
                        <span className="registry-badge">{({ PESSOA: 'CPF', EMPRESA: 'CNPJ' })[registro.tipo] || registro.tipo}</span>
                        <small>{CATEGORIAS_FORNECEDOR[registro.categoria_fornecedor ?? 'SERVICOS']}</small>
                        {registro.cliente_id && <small>Também cliente</small>}
                      </td>
                    </>
                  )}

                  <td>
                    <span className={registro.ativo ? 'registry-active' : 'registry-blocked'}>
                      {registro.ativo ? 'Ativo' : 'Bloqueado'}
                    </span>
                  </td>
                  <td>
                    <div className="registry-row-actions">
                      {!cliente && registro.categoria_fornecedor !== 'COMPRAS' && (
                        <button
                          type="button"
                          title="Serviços e custos"
                          aria-label={`Serviços e custos de ${registro.nome}`}
                          onClick={() => setServicosFornecedor(registro)}
                        >
                          <Wrench size={16} />
                        </button>
                      )}
                      {podeEditar && <button
                        type="button"
                        title="Editar"
                        aria-label={`Editar ${registro.nome}`}
                        onClick={() => { setTipoModal(tipo); setSomenteLeituraModal(false); setErroModal(''); setModal(registro); }}
                      >
                        <Pencil size={16} />
                      </button>}
                      {podeEditar && <button
                        type="button"
                        title={registro.ativo ? 'Bloquear' : 'Reativar'}
                        aria-label={`${registro.ativo ? 'Bloquear' : 'Reativar'} ${registro.nome}`}
                        disabled={alterandoStatus}
                        onClick={() => alternar(registro)}
                      >
                        {registro.ativo
                          ? <Ban size={16} />
                          : <CheckCircle2 size={16} />}
                      </button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>}

        <footer className="registry-footer">
          {dadosFiltrados.length} registro(s) exibido(s)
        </footer>
      </div>

      {modal && (
        <ModalCadastro
          tipo={tipoModal}
          registro={modal.id ? modal : null}
          somenteLeitura={somenteLeituraModal}
          salvando={salvando}
          erro={erroModal}
          podeCriarCliente={podeCriarCliente}
          podeCriarFornecedor={podeCriarFornecedor}
          aoFechar={() => {
            setModal(null);
            setErroModal('');
          }}
          aoSalvar={salvar}
        />
      )}

      {servicosFornecedor && (
        <ModalServicosFornecedor
          token={token}
          fornecedor={servicosFornecedor}
          podeEditar={podeEditar}
          aoFechar={() => setServicosFornecedor(null)}
        />
      )}

      {catalogoServicos && (
        <ModalCatalogoServicos token={token} podeCriar={podeCriar}
          podeEditar={podeEditar} aoFechar={() => setCatalogoServicos(false)} />
      )}
    </section>
  );
}

export function CadastroUnificado({ buscaInicial = '', permissoes = [] }) {
  const [filtro, setFiltro] = useState({ tipo: 'todos', busca: buscaInicial });
  return <TelaCadastro key={filtro.tipo} tipo={filtro.tipo}
    buscaInicial={filtro.busca} permissoes={permissoes}
    mudarTipo={(tipo, busca) => setFiltro({ tipo, busca })} />;
}
