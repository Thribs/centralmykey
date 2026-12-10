import { AvisoCopia, BotaoCopiar } from './Copia';
import { formatarCopia, useCopia } from './useCopia';
import ProgressoOperacao from './ProgressoOperacao';
import { Fragment, useEffect, useState } from 'react';
import {
  CarFront,
  Ban,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  Database,
  History,
  KeyRound,
  Plus,
  Pencil,
  RefreshCw,
  Search,
  Truck,
  UserRound,
  ShieldX,
  X
} from 'lucide-react';
import {
  acessarCamposPedido,
  listarServicos,
  buscarPedido,
  buscarResumoPedidos,
  obterStatusSicoob,
  listarFilaPedidos,
  cancelarPedido,
  estornarECancelarPedido,
  reprocessarPedido,
  reprocessarComunicacaoFornecedor,
} from './api';
import NovoPedido from './NovoPedido';
import ConfirmarPagamento from './ConfirmarPagamento';
import ConfirmarPagamentosLote from './ConfirmarPagamentosLote';
import CobrancaSicoob from './CobrancaSicoob';
import ResultadoPedido from './ResultadoPedido';
import ValidarResultado from './ValidarResultado';
import CorrigirDadosPedido from './CorrigirDadosPedido';

const LIMITE_LOTE = 30;
const PEDIDOS_POR_PAGINA = 30;

const STATUS = {
  ABERTO: 'Aberto',
  AGUARDANDO_DADOS: 'Aguardando dados',
  AGUARDANDO_NOVA_CONSULTA: 'Aguardando nova consulta',
  EM_CONSULTA: 'Em consulta',
  AGUARDANDO_PAGAMENTO: 'Aguardando pagamento',
  PAGO: 'Pago',
  CONCLUIDO: 'Concluído',
  CANCELADO: 'Cancelado',
  ERRO: 'Erro'
};

const STATUS_COMUNICACAO = {
  PENDENTE: 'Aguardando envio',
  PROCESSANDO: 'Enviando',
  ENVIADA: 'Enviada',
  ENTREGUE: 'Entregue',
  LIDA: 'Lida',
  FALHOU: 'Falha no envio',
  INCERTA: 'Envio incerto',
  CANCELADA: 'Envio cancelado'
};

function nomeOrigem(origem, codigo) {
  if (
    codigo === 'API' ||
    origem === 'API / Sistema externo' ||
    origem === 'API'
  ) {
    return 'API Joel Pires';
  }
  return origem || 'Não definida';
}

function camposResultado(valor) {
  if (valor == null || valor === '') return [];
  if (typeof valor !== 'object') return [['Resultado', String(valor)]];

  const rotulos = {
    codigo_alarme: 'Alarme',
    origem_atendimento: 'Origem do atendimento',
    confiabilidade: 'Confiabilidade',
    final8: 'Final do chassi'
  };
  const ocultos = new Set([
    'origem_historica_id',
    'fornecedor_historico_id'
  ]);

  return Object.entries(valor)
    .filter(([chave, conteudo]) =>
      !ocultos.has(chave) && conteudo != null && conteudo !== ''
    )
    .map(([chave, conteudo]) => [
      rotulos[chave] || chave.replaceAll('_', ' '),
      typeof conteudo === 'object'
        ? JSON.stringify(conteudo)
        : String(conteudo)
    ]);
}

function dataHora(valor) {
  if (!valor) return 'Sem registro';

  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short'
  }).format(new Date(valor));
}

function dinheiro(valor, moeda = 'BRL') {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: moeda || 'BRL'
  }).format(Number(valor || 0));
}

function EstadoVazio() {
  return (
    <div className="orders-empty">
      <span><KeyRound size={30} /></span>
      <h3>Nenhum pedido encontrado</h3>
      <p>Os novos pedidos de senha aparecerão automaticamente nesta fila.</p>
    </div>
  );
}

function ListaComunicacoes({ itens, vazio, pedido, podeEditar, aoReprocessar, envioPausado = false }) {
  if (itens.length === 0) {
    return <p className="order-section-empty">{vazio}</p>;
  }
  return (
    <div className="supplier-communications">
      {itens.map(comunicacao => (
        <article key={comunicacao.id}>
          <div>
            <strong>
              {STATUS_COMUNICACAO[comunicacao.status] || comunicacao.status}
            </strong>
            <small>
              Tentativas: {Number(comunicacao.tentativas || 0)} ·{' '}
              {dataHora(
                comunicacao.lida_em || comunicacao.entregue_em ||
                comunicacao.enviado_em || comunicacao.atualizado_em
              )}
            </small>
          </div>
          {comunicacao.erro_codigo && (
            <p>
              {comunicacao.erro_codigo === 'FORNECEDOR_SEM_GRUPO_WHATSAPP'
                ? 'O grupo do fornecedor ainda não foi homologado.'
                : comunicacao.erro_codigo === 'FORNECEDOR_SEM_WHATSAPP'
                ? 'Cadastre um WhatsApp válido para o fornecedor.'
                : comunicacao.erro_codigo === 'CLIENTE_SEM_WHATSAPP'
                  ? 'Cadastre um WhatsApp válido para o cliente.'
                  : comunicacao.status === 'INCERTA'
                    ? 'Confirme manualmente antes de tentar novo envio.'
                    : 'Verifique a configuração da integração.'}
            </p>
          )}
          {podeEditar && !envioPausado && ['FALHOU', 'INCERTA'].includes(comunicacao.status) && (
            <button
              type="button"
              className="order-payment-button"
              onClick={() => aoReprocessar(pedido, comunicacao)}
            >
              <RefreshCw size={15} />
              Tentar envio novamente
            </button>
          )}
        </article>
      ))}
    </div>
  );
}

function statusExibido(pedido) {
  return Number(pedido.aguardando_nova_consulta) === 1 ? 'AGUARDANDO_NOVA_CONSULTA' : pedido.status;
}

function permiteCorrigirDados(pedido) {
  return pedido.status === 'AGUARDANDO_DADOS' || Number(pedido.corrigivel_apos_falha) === 1;
}

function DetalhePedido({
  dados,
  erroConsulta,
  podeEditar,
  podeGerarCobrancaSicoob,
  podeAprovarPagamento,
  aoFechar,
  aoConfirmarPagamento,
  aoGerarCobrancaSicoob,
  aoRegistrarResultado,
  aoValidarResultado,
  aoReprocessar,
  aoCorrigir,
  aoEditarPedido,
  aoCancelar,
  aoReprocessarComunicacao
}) {
  const { avisoCopia, copiar } = useCopia();
  const pedido = dados.pedido;
  const resultados = dados.resultados || [];
  const historico = dados.historico || [];
  const comunicacoes = dados.comunicacoes || [];
  const partes = dados.partes || {};
  const falhaConsulta = erroConsulta || (Number(pedido.aguardando_nova_consulta) === 1 &&
    historico[0]?.tipo === 'NOVA_CONSULTA_FALHOU' ? historico[0].descricao : '');
  const consultasFornecedor = comunicacoes.filter(
    item => item.finalidade === 'CONSULTA_FORNECEDOR'
  );
  const entregasCliente = comunicacoes.filter(
    item => item.finalidade === 'ENTREGA_CLIENTE'
  );
  const motivoReprocessamento = historico.find(item =>
    ['API_JOELPIRES_INDISPONIVEL', 'FORNECEDOR_GM_INDISPONIVEL']
      .includes(item.tipo)
  )?.tipo;
  const apiJoelPiresIndisponivel =
    ['ABERTO', 'ERRO'].includes(pedido.status) &&
    motivoReprocessamento === 'API_JOELPIRES_INDISPONIVEL';
  const fornecedorGmIndisponivel =
    pedido.status === 'ABERTO' &&
    motivoReprocessamento === 'FORNECEDOR_GM_INDISPONIVEL';
  const faltaAcertoSenha = pedido.campos_operacionais?.acerto_senha?.pendente === true;
  const resultadoPendente = resultados.find(item =>
    item.status === 'ENCONTRADO' && item.fornecedor_id
  );

  return (
    <div className="order-detail-overlay" role="presentation">
      <aside
        className="order-detail"
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-detail-title"
      >
        <header>
          <div>
            <span>DETALHES DO PEDIDO</span>
            <h2 id="order-detail-title">{pedido.sku ?? pedido.protocolo}</h2>
            {pedido.sku && <small>Protocolo {pedido.protocolo}</small>}
          </div>
          <button type="button" onClick={aoFechar} aria-label="Fechar">
            <X size={20} />
          </button>
        </header>

        <AvisoCopia aviso={avisoCopia} />
        <div className="order-detail-scroll">
          {pedido.observacao && (
            <section className="order-detail-section">
              <h3>Observação</h3>
              <p>{pedido.observacao}</p>
            </section>
          )}
          {Object.entries({ forma_pagamento: 'Forma de pagamento', vendedor: 'Usuário', senheiro: 'Senheiro indicado' })
            .map(([campo, rotulo]) => pedido.campos_operacionais?.[campo]?.nome && (
              <div key={campo}><strong>{rotulo}</strong> {pedido.campos_operacionais[campo].nome}</div>
            ))}
          <div className="order-detail-status">
            <span className={`order-status status-order-${pedido.status}`}>
              {STATUS[statusExibido(pedido)] || pedido.status}
            </span>
            {faltaAcertoSenha && <small className="communication-state communication-FALHOU">Falta acerto da senha</small>}
            {faltaAcertoSenha && resultadoPendente && (
              <a href="?modulo=BANCO_SENHAS" target="_blank" rel="noopener noreferrer">Abrir Banco de senhas</a>
            )}
            <small>Criado em {dataHora(pedido.criado_em)}</small>
              {podeAprovarPagamento && pedido.status === 'AGUARDANDO_PAGAMENTO' && (
                <button
                  type="button"
                  className="order-payment-button"
                  onClick={() => aoConfirmarPagamento({ ...pedido, partes })}
                >
                  <CircleDollarSign size={17} />
                  Confirmar pagamento
                </button>
              )}
              {podeGerarCobrancaSicoob && pedido.status === 'AGUARDANDO_PAGAMENTO' && (
                <button
                  type="button"
                  className="order-payment-button order-sicoob-button"
                  onClick={() => aoGerarCobrancaSicoob({ ...pedido, partes })}
                >
                  <CircleDollarSign size={17} />
                  Gerar Pix Sicoob
                </button>
              )}
              {podeEditar && pedido.status === 'EM_CONSULTA' && !resultadoPendente && (
                <button
                  type="button"
                  className="order-payment-button"
                  onClick={() => aoRegistrarResultado(pedido)}
                >
                  <KeyRound size={17} />
                  Informar resultado
                </button>
              )}
              {podeEditar && (['ABERTO', 'ERRO'].includes(pedido.status) || Number(pedido.aguardando_nova_consulta) === 1) && (
                <button
                  type="button"
                  className="order-payment-button"
                  onClick={() => aoReprocessar(pedido)}
                >
                  <RefreshCw size={17} />
                  {Number(pedido.aguardando_nova_consulta) === 1 ? 'Refazer consulta' : 'Tentar novamente'}
                </button>
              )}
              {pedido.status === 'AGUARDANDO_PAGAMENTO' && (
                <button type="button" className="order-payment-button" onClick={aoEditarPedido}>
                  <Pencil size={17} /> Editar pedido
                </button>
              )}
              {podeEditar && permiteCorrigirDados(pedido) && (
                <button
                  type="button"
                  className="order-payment-button"
                  onClick={() => aoCorrigir(pedido)}
                >
                  <CarFront size={17} />
                  Corrigir dados
                </button>
              )}
              {podeEditar && !['CONCLUIDO', 'CANCELADO'].includes(pedido.status) && (
                <button
                  type="button"
                  className="gm-incorrect-button"
                  onClick={() => aoCancelar(pedido)}
                >
                  <Ban size={17} />
                  Cancelar pedido
                </button>
              )}
          </div>

          {falhaConsulta && <div className="orders-error" role="alert">{falhaConsulta}</div>}

          {apiJoelPiresIndisponivel && (
            <div className="order-operational-alert">
              <Clock3 size={20} />
              <div>
                <strong>API Joel Pires temporariamente indisponível</strong>
                <span>
                  Nenhum fornecedor foi acionado e o custo permanece zero.
                  A Central tentará novamente automaticamente; use a ação
                  manual somente quando precisar antecipar a tentativa.
                </span>
              </div>
            </div>
          )}

          {fornecedorGmIndisponivel && (
            <div className="order-operational-alert">
              <Clock3 size={20} />
              <div>
                <strong>Nenhum fornecedor GM está no horário de atendimento</strong>
                <span>
                  A consulta externa não encontrou a senha. O custo permanece
                  zero e a Central tentará novamente até encaminhar a um
                  fornecedor disponível.
                </span>
              </div>
            </div>
          )}

          <section className="order-detail-section">
            <h3><UserRound size={17} /> Partes e serviço</h3>
            <div className="order-info-grid">
              <div><span>Cliente</span><strong>{pedido.cliente}</strong></div>
              <div><span>Comprador</span><strong>{partes.comprador?.nome || pedido.cliente}</strong></div>
              <div><span>Pagador</span><strong>{partes.pagador?.nome || pedido.cliente}</strong></div>
              <div><span>Serviço</span><strong>{pedido.servico}</strong></div>
              <div><span>Atendente</span><strong>{pedido.atendente || 'Não informado'}</strong></div>
              <div><span>Origem</span><strong>{nomeOrigem(pedido.origem, pedido.origem_codigo)}</strong></div>
            </div>
          </section>

          <section className="order-detail-section">
            <h3><CarFront size={17} /> Veículo</h3>
            <div className="order-info-grid">
              <div><span>Marca</span><strong>{pedido.marca || '—'}</strong></div>
              <div><span>Modelo</span><strong>{pedido.modelo || '—'}</strong></div>
              <div><span>Ano</span><strong>{pedido.ano || '—'}</strong></div>
              <div className="wide"><span>Chassi</span><strong>{pedido.chassi || '—'}</strong></div>
            </div>
          </section>

          <section className="order-detail-section">
            <h3><CircleDollarSign size={17} /> Financeiro</h3>
            <div className="order-info-grid">
              <div>
                <span>Valor de venda</span>
                <strong>{dinheiro(pedido.valor_venda, pedido.moeda)}</strong>
              </div>
              <div>
                <span>Custo</span>
                <strong>{dinheiro(pedido.custo, pedido.moeda)}</strong>
              </div>
              <div className="wide">
                <span>Fornecedor atribuído</span>
                <strong>{pedido.fornecedor || 'Base própria / não definido'}</strong>
              </div>
            </div>
          </section>

          <section className="order-detail-section">
            <h3><Database size={17} /> Resultados</h3>
            {resultados.length === 0 ? (
              <p className="order-section-empty">Nenhum resultado registrado.</p>
            ) : (
              <div className="results-list">
                {resultados.map(resultado => (
                  <article key={resultado.id}>
                    <div>
                      <strong>{nomeOrigem(resultado.origem, resultado.origem_codigo)}</strong>
                      <span className="vault-copy-value">
                        {dataHora(resultado.criado_em)}
                        <BotaoCopiar compacto titulo="Copiar dados do resultado" aoCopiar={copiar}
                          texto={formatarCopia([
                            ['Chassi', resultado.chassi || pedido.chassi],
                            ['Código mecânico', resultado.codigo_mecanico],
                            ['Imobilizador', resultado.codigo_imobilizador],
                            ['Alarme', resultado.codigo_alarme ?? resultado.resultado?.codigo_alarme]
                          ])} />
                      </span>
                    </div>
                    <span className={`order-status status-result-${resultado.status}`}>
                      {resultado.status}
                    </span>
                    <dl>
                      {resultado.codigo_mecanico && (
                        <><dt>Código mecânico</dt><dd>{resultado.codigo_mecanico}</dd></>
                      )}
                      {resultado.codigo_imobilizador && (
                        <><dt>Imobilizador</dt><dd>{resultado.codigo_imobilizador}</dd></>
                      )}
                      {resultado.codigo_radio && (
                        <><dt>Rádio</dt><dd>{resultado.codigo_radio}</dd></>
                      )}
                      {resultado.pin && (
                        <><dt>PIN</dt><dd>{resultado.pin}</dd></>
                      )}
                      {camposResultado(resultado.resultado).map(
                        ([rotulo, valor]) => (
                          <Fragment key={rotulo}>
                            <dt>{rotulo}</dt>
                            <dd>{valor}</dd>
                          </Fragment>
                        )
                      )}
                    </dl>
                  </article>
                ))}
              </div>
            )}
            {podeEditar && resultadoPendente && (
              <div className="gm-result-actions">
                <button
                  type="button"
                  className="gm-confirm-button"
                  onClick={() => aoValidarResultado(pedido, 'CORRETO')}
                >
                  <CheckCircle2 size={17} />
                  {pedido.campos_operacionais?.acerto_senha?.pendente ? 'Concluir após acerto da senha' : 'Cliente confirmou'}
                </button>
                <button
                  type="button"
                  className="gm-incorrect-button"
                  onClick={() => aoValidarResultado(pedido, 'INCORRETO')}
                >
                  <ShieldX size={17} />
                  Senha incorreta
                </button>
              </div>
            )}
          </section>

          <section className="order-detail-section">
            <h3><Truck size={17} /> Comunicação com fornecedor</h3>
            {dados.envio_senheiro_whatsapp_habilitado === false && (
              <p className="order-section-empty">Envio por WhatsApp aos senheiros pausado neste ambiente.</p>
            )}
            <ListaComunicacoes
              itens={consultasFornecedor}
              envioPausado={dados.envio_senheiro_whatsapp_habilitado === false}
              vazio="Nenhum envio ao fornecedor foi registrado."
              pedido={pedido}
              podeEditar={podeEditar}
              aoReprocessar={aoReprocessarComunicacao}
            />
          </section>

          <section className="order-detail-section">
            <h3><CheckCircle2 size={17} /> Entrega ao cliente</h3>
            <ListaComunicacoes
              itens={entregasCliente}
              vazio="O resultado ainda não foi preparado para entrega."
              pedido={pedido}
              podeEditar={podeEditar}
              aoReprocessar={aoReprocessarComunicacao}
            />
          </section>

          <section className="order-detail-section">
            <h3><History size={17} /> Histórico</h3>
            {historico.length === 0 ? (
              <p className="order-section-empty">Nenhum histórico registrado.</p>
            ) : (
              <div className="order-history">
                {historico.map(item => (
                  <article key={item.id}>
                    <span />
                    <div>
                      <strong>{item.descricao}</strong>
                      <small>
                        {item.usuario_login || item.usuario || 'Sistema'} · {dataHora(item.criado_em)}
                      </small>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}

export default function Pedidos({ buscaInicial = '', permissoes = [] }) {
  const token = localStorage.getItem('central_mykey_token');
  const permissao = permissoes.find(item => item.codigo === 'PEDIDOS_SENHAS') || {};
  const permissaoFinanceiro = permissoes.find(item => item.codigo === 'FINANCEIRO') || {};
  const podeCriar = Number(permissao.criar) === 1;
  const podeEditar = Number(permissao.editar) === 1;
  const podeAprovarPagamento = Number(permissaoFinanceiro.aprovar) === 1;
  const podeGerarCobranca = Number(permissaoFinanceiro.editar) === 1;
  const [resumo, setResumo] = useState(null);
  const [pedidos, setPedidos] = useState([]);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState('');
  const [busca, setBusca] = useState(buscaInicial);
  const [carregando, setCarregando] = useState(true);
  const [erroConsulta, setErroConsulta] = useState(null);
  const [erro, setErro] = useState('');
  const [detalhe, setDetalhe] = useState(null);
  const [pagamento, setPagamento] = useState(null);
  const [cobrancaSicoob, setCobrancaSicoob] = useState(null);
  const [sicoobDisponivel, setSicoobDisponivel] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [validacao, setValidacao] = useState(null);
  const [correcao, setCorrecao] = useState(null);
  const [processando, setProcessando] = useState('');
  const [abrindo, setAbrindo] = useState(false);
  const [atualizacao, setAtualizacao] = useState(0);
  const [novoPedido, setNovoPedido] = useState(false);
  const [pedidoCriado, setPedidoCriado] = useState(null);
  const [opcoesFiltros, setOpcoesFiltros] = useState({});
  const [erroFiltros, setErroFiltros] = useState('');
  const [envioSenheiroPausado, setEnvioSenheiroPausado] = useState(false);
  const [filtrosPedido, setFiltrosPedido] = useState({});
  const [periodo, setPeriodo] = useState('todos');
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const periodoInvalido = Boolean(dataInicio && dataFim && dataInicio > dataFim);
  const [pagina, setPagina] = useState(1);
  const [selecionados, setSelecionados] = useState({});
  const [lote, setLote] = useState(null);
  const [edicaoPedido, setEdicaoPedido] = useState(null);
  const quantidadeSelecionada = Object.keys(selecionados).length;
  const temFiltrosAtivos = Boolean(busca || status || periodo !== 'todos' ||
    Object.values(filtrosPedido).some(Boolean));
  const pedidosAtuais = new Map(pedidos.map(pedido => [pedido.id, pedido]));
  const elegiveisSelecionados = Object.values(selecionados)
    .map(pedido => pedidosAtuais.get(pedido.id) || pedido)
    .filter(pedido => pedido.status === 'AGUARDANDO_PAGAMENTO');
  const quantidadeNoLote = Math.min(elegiveisSelecionados.length, LIMITE_LOTE);
  const elegiveisPagina = pedidos.filter(pedido => pedido.status === 'AGUARDANDO_PAGAMENTO');
  const marcadosPagina = elegiveisPagina.filter(pedido => selecionados[pedido.id]).length;
  const paginaMarcada = marcadosPagina > 0 && marcadosPagina === elegiveisPagina.length;

  function selecionarPedidos(itens, marcado) {
    setSelecionados(atual => {
      const proximo = { ...atual };
      for (const pedido of itens) {
        if (marcado) proximo[pedido.id] = pedido;
        else delete proximo[pedido.id];
      }
      return proximo;
    });
  }

  function mudarFiltro(atualizar) {
    setCarregando(true);
    setPagina(1);
    atualizar();
  }

  function limparPesquisa() {
    mudarFiltro(() => {
      setBusca('');
      setFiltrosPedido(atual => ({ ...atual, pagador: '' }));
    });
  }

  useEffect(() => {
    let vigente = true;
    Promise.all([acessarCamposPedido(token, 'opcoes'), listarServicos(token)])
      .then(([opcoes, servicos]) => {
        if (!vigente) return;
        setOpcoesFiltros({
          forma_pagamento_id: (opcoes.dados || []).filter(item => item.tipo === 'forma_pagamento'),
          servico_id: servicos.dados || [],
          usuario_id: opcoes.usuarios || []
        });
        setErroFiltros('');
      })
      .catch(falha => { if (vigente) setErroFiltros(falha.message); });
    return () => { vigente = false; };
  }, [token, atualizacao]);

  useEffect(() => {
    if (periodoInvalido) return undefined;
    let ativo = true;
    const atraso = setTimeout(async () => {
      try {
        const [dadosResumo, dadosFila] = await Promise.all([
          buscarResumoPedidos(token, { periodo, dataInicio, dataFim }),
          listarFilaPedidos(token, {
            status,
            busca: busca.trim(),
            ...filtrosPedido,
            periodo,
            dataInicio,
            dataFim,
            pagina,
            limite: PEDIDOS_POR_PAGINA
          })
        ]);

        if (ativo) {
          setResumo(dadosResumo);
          setPedidos(dadosFila.dados || []);
          setEnvioSenheiroPausado(dadosFila.envio_senheiro_whatsapp_habilitado === false);
          setTotal(Number(dadosFila.total || 0));
          setErro('');
          setCarregando(false);
        }
      } catch (error) {
        if (ativo) {
          setErro(error.message);
          setCarregando(false);
        }
      }
    }, busca || Object.values(filtrosPedido).some(Boolean) ? 350 : 0);

    return () => {
      ativo = false;
      clearTimeout(atraso);
    };
  }, [token, status, busca, filtrosPedido, periodo, dataInicio, dataFim, periodoInvalido, pagina, atualizacao]);

  useEffect(() => {
    let ativo = true;
    if (!podeGerarCobranca) {
      return () => { ativo = false; };
    }
    obterStatusSicoob(token)
      .then(resposta => {
        if (ativo) setSicoobDisponivel(resposta.disponivel === true);
      })
      .catch(() => {
        if (ativo) setSicoobDisponivel(false);
      });
    return () => { ativo = false; };
  }, [token, podeGerarCobranca, atualizacao]);

  async function abrirPedido(pedidoId) {
    setAbrindo(true);
    setErro('');

    try {
      const resposta = await buscarPedido(token, pedidoId);
      setDetalhe(resposta);
    } catch (error) {
      setErro(error.message);
    } finally {
      setAbrindo(false);
    }
  }

  async function abrirEdicaoPedido(pedidoId) {
    setAbrindo(true);
    setErro('');
    try {
      const resposta = await buscarPedido(token, pedidoId);
      if (resposta.pedido.status === 'AGUARDANDO_PAGAMENTO') {
        setEdicaoPedido(resposta);
      } else if (podeEditar && permiteCorrigirDados(resposta.pedido)) {
        setCorrecao(resposta.pedido);
      } else {
        setErro('O pedido não está mais disponível para edição ou correção.');
        setAtualizacao(valor => valor + 1);
      }
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setAbrindo(false);
    }
  }

  async function reprocessar(pedido) {
    setErroConsulta(null);
    setProcessando('Consultando novamente a API Joel Pires...');
    setErro('');
    try {
      const resposta = await reprocessarPedido(token, pedido.id);
      await abrirPedido(pedido.id);
      if (resposta.processamento?.mensagem) {
        setErroConsulta({ pedidoId: pedido.id, mensagem: resposta.processamento.mensagem });
      } else if (resposta.processamento?.status === 'AGUARDANDO_DADOS') {
        setErro('A consulta encontrou dados inválidos ou divergentes. Use Corrigir dados.');
      } else if (resposta.processamento?.status === 'ABERTO') {
        setErro('A consulta continua pendente. Confira o motivo no histórico do pedido.');
      }
      setAtualizacao(valor => valor + 1);
    } catch (error) {
      setErroConsulta({ pedidoId: pedido.id, mensagem: error.message });
    } finally {
      setProcessando('');
    }
  }

  async function reprocessarComunicacao(pedido, comunicacao) {
    const incerta = comunicacao.status === 'INCERTA';
    const destino = comunicacao.finalidade === 'ENTREGA_CLIENTE'
      ? 'cliente'
      : 'fornecedor';
    if (
      incerta &&
      !window.confirm(
        `O envio anterior pode ter sido recebido. Confirma que o ${destino} não recebeu a mensagem e deseja tentar novamente?`
      )
    ) {
      return;
    }

    setProcessando('Reagendando a comunicação...');
    setErro('');
    try {
      await reprocessarComunicacaoFornecedor(
        token,
        pedido.id,
        comunicacao.id,
        incerta
      );
      await abrirPedido(pedido.id);
      setAtualizacao(valor => valor + 1);
    } catch (error) {
      setErro(error.message);
    } finally {
      setProcessando('');
    }
  }

  async function cancelar(pedido) {
    const motivo = window.prompt(
      `Informe o motivo para cancelar o pedido ${pedido.protocolo}:`
    );
    if (!motivo?.trim()) return;
    if (!window.confirm('Confirma o cancelamento deste pedido?')) return;

    setProcessando('Cancelando o pedido...');
    setErro('');
    try {
      await cancelarPedido(token, pedido.id, motivo.trim());
      await abrirPedido(pedido.id);
      setAtualizacao(valor => valor + 1);
    } catch (error) {
      if (error.codigo === 'ESTORNO_FINANCEIRO_NECESSARIO') {
        const meio = window.prompt(
          'Informe o meio usado na devolução (PIX, DINHEIRO, TRANSFERENCIA ou OUTRO):',
          'PIX'
        )?.trim().toUpperCase();
        if (!meio) {
          setErro(error.message);
          return;
        }
        const referencia = meio === 'DINHEIRO'
          ? null
          : window.prompt('Informe a referência da devolução já realizada:')?.trim();
        if (meio !== 'DINHEIRO' && !referencia) {
          setErro('A referência da devolução é obrigatória.');
          return;
        }
        if (!window.confirm(
          'Confirma que o valor já foi devolvido ao cliente e deseja registrar o estorno e cancelar o pedido?'
        )) return;
        try {
          setProcessando('Registrando estorno e cancelando o pedido...');
          await estornarECancelarPedido(token, pedido.id, {
            meio_estorno: meio,
            referencia_externa: referencia,
            motivo_estorno: motivo.trim(),
            motivo_cancelamento: motivo.trim()
          });
          await abrirPedido(pedido.id);
          setAtualizacao(valor => valor + 1);
          return;
        } catch (falhaEstorno) {
          setErro(falhaEstorno.message);
          return;
        }
      }
      setErro(error.message);
    } finally {
      setProcessando('');
    }
  }

  const indicadores = resumo?.indicadores || {};

  const cards = [
    [periodo === 'hoje' ? 'Total hoje' : dataInicio || dataFim ? 'Total no período' : 'Total geral', carregando ? '…' : indicadores.total || 0, KeyRound, 'blue'],
    ['Em consulta', indicadores.em_consulta || 0, Search, 'purple'],
    ['Reprocessamento GM', indicadores.aguardando_reprocessamento_gm || 0, ShieldX, 'red'],
    ['Aguardando envio', indicadores.aguardando_envio_fornecedor || 0, Truck, 'orange'],
    ['Falhas de envio', indicadores.falhas_envio_fornecedor || 0, ShieldX, 'red'],
    ['Aguardando entrega', indicadores.aguardando_entrega_cliente || 0, Clock3, 'orange'],
    ['Falhas na entrega', indicadores.falhas_entrega_cliente || 0, ShieldX, 'red'],
    ['Aguardando pagamento', indicadores.aguardando_pagamento || 0, Clock3, 'orange'],
    ['Concluídos', indicadores.concluidos || 0, Database, 'green']
  ];

  return (
    <div className="orders-page">
      <section className="orders-heading">
        <div className="page-heading-copy">
          <h2>Pedido</h2>
          <p>Acompanhe consultas, fornecedores e resultados em tempo real.</p>
        </div>
        {podeCriar && <button
          type="button"
          onClick={() => setNovoPedido(true)}
          title="Criar novo pedido"
        >
          <Plus size={18} />
          Novo pedido
        </button>}
        <button
          type="button"
          onClick={() => {
            if (periodoInvalido) return;
            setCarregando(true);
            setAtualizacao(valor => valor + 1);
          }}
          disabled={carregando && !periodoInvalido}
          title="Atualizar pedidos"
        >
          <RefreshCw size={18} />
          {carregando && !periodoInvalido ? 'Atualizando…' : 'Atualizar'}
        </button>
      </section>

      {erro && <div className="orders-error">{erro}</div>}

      <div className="order-filter-grid orders-period">
        <label>Período dos pedidos
          <select value={periodo} onChange={evento => mudarFiltro(() => {
            setPeriodo(evento.target.value);
            setDataInicio('');
            setDataFim('');
          })}>
            <option value="todos">Todos os dias</option>
            <option value="hoje">Somente hoje</option>
            <option value="personalizado">Selecionar período</option>
          </select>
        </label>
        {periodo === 'personalizado' && (
          <>
            <label>Data inicial
              <input type="date" min="1000-01-01" max="9999-12-30" value={dataInicio}
                onChange={evento => mudarFiltro(() => setDataInicio(evento.target.value))} />
            </label>
            <label>Data final
              <input type="date" min="1000-01-01" max="9999-12-30" value={dataFim}
                onChange={evento => mudarFiltro(() => setDataFim(evento.target.value))} />
            </label>
          </>
        )}
      </div>
      {periodoInvalido && <p className="orders-error" role="alert">
        A data final deve ser igual ou posterior à inicial.
      </p>}

      <section className="orders-metrics">
        {cards.map(([nome, valor, Icone, cor]) => (
          <article key={nome}>
            <span className={`metric-icon metric-${cor}`}><Icone size={20} /></span>
            <div><small>{nome}</small><strong>{carregando || periodoInvalido ? '—' : valor}</strong></div>
          </article>
        ))}
      </section>

      <section className="orders-board">
        <div className="order-filter-panel">
          <div className="order-filter-grid order-filter-principal">
            <div className="order-search-actions">
              <label>Busca na lista
                <input type="search" value={busca}
                  onChange={evento => mudarFiltro(() => setBusca(evento.target.value))}
                  placeholder="Pedido, cliente, placa, chassi ou serviço" />
              </label>
              <button type="button" className="order-filter-reset" onClick={limparPesquisa}
                disabled={!busca && !filtrosPedido.pagador && pagina === 1}>
                Limpar pesquisa
              </button>
            </div>
            <label>Buscar pagador
              <input type="search" value={filtrosPedido.pagador || ''}
                onChange={evento => mudarFiltro(() => setFiltrosPedido(atual => ({
                  ...atual, pagador: evento.target.value
                })))}
                placeholder="Nome, CPF ou CNPJ" />
            </label>
            <label>Status
              <select value={status} onChange={evento => mudarFiltro(() => setStatus(evento.target.value))}>
                <option value="">Todos os status</option>
                <option value="AGUARDANDO_REPROCESSAMENTO">Aguardando reprocessamento</option>
                {Object.entries(STATUS).map(([codigo, nome]) => (
                  <option key={codigo} value={codigo}>{nome}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="order-filter-meta">
            <div className="order-filter-grid order-filter-extra">
              {Object.entries({
                forma_pagamento_id: 'Forma de pagamento',
                servico_id: 'Tipo de senha ou serviço',
                usuario_id: 'Usuário'
              }).map(([campo, rotulo]) => (
                <label key={campo}>{rotulo}
                  <select aria-label={rotulo} value={filtrosPedido[campo] || ''}
                    onChange={evento => mudarFiltro(() => setFiltrosPedido(atual => ({
                      ...atual, [campo]: evento.target.value
                    })))}>
                    <option value="">Todos</option>
                    {(opcoesFiltros[campo] || []).map(item => (
                      <option key={item.id} value={item.id}>{item.nome}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <span aria-live="polite">{total} pedido(s)</span>
          </div>
          {erroFiltros && <p className="orders-error" role="alert">Falha ao carregar as listas de filtros. {erroFiltros}</p>}
        </div>
        {podeAprovarPagamento && (
          <div className="order-batch-actions">
            <button type="button" disabled={status === 'AGUARDANDO_PAGAMENTO'}
              onClick={() => mudarFiltro(() => setStatus('AGUARDANDO_PAGAMENTO'))}>
              Ver pagamentos pendentes
            </button>
            <label className="order-mark-page">
              <input type="checkbox" checked={paginaMarcada}
                ref={campo => {
                  if (campo) campo.indeterminate = marcadosPagina > 0 && !paginaMarcada;
                }}
                disabled={carregando || !elegiveisPagina.length}
                onChange={() => selecionarPedidos(elegiveisPagina, !paginaMarcada)} />
              Marcar página
            </label>
            <button className="order-batch-confirm" type="button" disabled={!quantidadeNoLote}
              onClick={() => setLote(elegiveisSelecionados.slice(0, LIMITE_LOTE))}>
              Confirmar em lote ({quantidadeNoLote})
            </button>
            <div className="order-selection-controls">
              <small aria-live="polite">{quantidadeSelecionada} selecionados · {elegiveisSelecionados.length} aguardam pagamento</small>
              <button type="button" disabled={!quantidadeSelecionada && !temFiltrosAtivos}
                onClick={() => {
                  setSelecionados({});
                  if (temFiltrosAtivos) mudarFiltro(() => {
                    setBusca('');
                    setStatus('');
                    setPeriodo('todos');
                    setDataInicio('');
                    setDataFim('');
                    setFiltrosPedido({});
                  });
                }}>
                Limpar filtros e seleção
              </button>
            </div>
          </div>
        )}

        {periodoInvalido ? null : carregando ? (
          <div className="orders-loading">
            <RefreshCw size={22} />
            Carregando pedidos...
          </div>
        ) : pedidos.length === 0 ? (
          <EstadoVazio />
        ) : (
          <div className="orders-table-wrap">
            <table className="orders-table">
              <thead>
                <tr>
                  <th>Data e hora</th>
                  <th>Pedido</th>
                  <th>Cliente</th>
                  <th>Pagador</th>
                  <th>Usuário</th>
                  <th>Veículo</th>
                  <th>Serviço</th>
                  <th>Valor</th>
                  <th>Status</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {pedidos.map(pedido => (
                  <tr key={pedido.id} onClick={() => abrirPedido(pedido.id)}>
                    <td className="order-created-at">
                      <span className="order-date-with-selection">
                        {podeAprovarPagamento && (
                          <input type="checkbox" className="order-row-checkbox"
                            aria-label={`Selecionar pedido ${pedido.sku ?? pedido.protocolo}`}
                            checked={pedido.status === 'AGUARDANDO_PAGAMENTO' && Boolean(selecionados[pedido.id])}
                            disabled={pedido.status !== 'AGUARDANDO_PAGAMENTO'}
                            title={pedido.status !== 'AGUARDANDO_PAGAMENTO' ? 'Somente pedidos aguardando pagamento' : undefined}
                            onClick={evento => evento.stopPropagation()}
                            onChange={evento => selecionarPedidos([pedido], evento.target.checked)} />
                        )}
                        {dataHora(pedido.criado_em)}
                      </span>
                    </td>
                    <td><strong>{pedido.sku ?? pedido.protocolo}</strong></td>
                    <td>{pedido.cliente}</td>
                    <td>{pedido.pagador || pedido.cliente || '—'}</td>
                    <td>{pedido.usuario || pedido.vendedor || pedido.atendente || '—'}</td>
                    <td>
                      <strong>{[pedido.marca, pedido.modelo].filter(Boolean).join(' ') || 'Não informado'}</strong>
                      <small>{pedido.chassi || 'Sem identificação'}</small>
                    </td>
                    <td>{pedido.servico}
                      {pedido.forma_pagamento && <small>{pedido.forma_pagamento}</small>}
                    </td>
                    <td>{dinheiro(pedido.valor_venda, pedido.moeda)}</td>
                    <td>
                      <span className={`order-status status-order-${pedido.status}`}>
                        {STATUS[statusExibido(pedido)] || pedido.status}
                      </span>
                      {pedido.falta_acerto_senha && (
                        <small className="communication-state communication-FALHOU">Falta acerto da senha</small>
                      )}
                      {pedido.pendencia_dados_senha && (
                        <small className="communication-state communication-FALHOU">
                          {pedido.pendencia_dados_senha}
                        </small>
                      )}
                      {Number(pedido.aguardando_reprocessamento_gm) === 1 && (
                        <small className="communication-state communication-FALHOU">
                          Aguardando reprocessamento automático
                        </small>
                      )}
                      {pedido.comunicacao_fornecedor_status && (
                        <small className={`communication-state communication-${pedido.comunicacao_fornecedor_status}`}>
                          {envioSenheiroPausado && ['PENDENTE', 'FALHOU'].includes(pedido.comunicacao_fornecedor_status)
                            ? 'WhatsApp pausado'
                            : STATUS_COMUNICACAO[pedido.comunicacao_fornecedor_status] || pedido.comunicacao_fornecedor_status}
                        </small>
                      )}
                      {pedido.entrega_cliente_status && (
                        <small className={`communication-state communication-${pedido.entrega_cliente_status}`}>
                          Cliente: {STATUS_COMUNICACAO[pedido.entrega_cliente_status] ||
                            pedido.entrega_cliente_status}
                        </small>
                      )}
                    </td>
                    <td className="order-row-actions" onClick={evento => evento.stopPropagation()}>
                      {(pedido.status === 'AGUARDANDO_PAGAMENTO' || (podeEditar && permiteCorrigirDados(pedido))) && (
                        <button type="button" title={permiteCorrigirDados(pedido) ? 'Corrigir dados' : 'Editar pedido'}
                          aria-label={`${permiteCorrigirDados(pedido) ? 'Corrigir dados do pedido' : 'Editar pedido'} ${pedido.sku ?? pedido.protocolo}`}
                          onClick={() => abrirEdicaoPedido(pedido.id)}>
                          <Pencil size={14} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {(pagina > 1 || total > PEDIDOS_POR_PAGINA) && (
          <nav className="order-batch-actions" aria-label="Páginas de pedidos">
            <button type="button" disabled={carregando || pagina === 1}
              onClick={() => { setCarregando(true); setPagina(pagina - 1); }}>Anterior</button>
            <span>Página {pagina}</span>
            <button type="button" disabled={carregando || pagina * PEDIDOS_POR_PAGINA >= total}
              onClick={() => { setCarregando(true); setPagina(pagina + 1); }}>Próxima</button>
          </nav>
        )}
      </section>

      {edicaoPedido && (
        <NovoPedido token={token} permissoes={permissoes} edicao={edicaoPedido}
          aoFechar={() => setEdicaoPedido(null)}
          aoCriado={async () => {
            const id = edicaoPedido.pedido.id;
            setEdicaoPedido(null);
            setAtualizacao(valor => valor + 1);
            if (detalhe?.pedido?.id === id) await abrirPedido(id);
          }} />
      )}

      {lote && podeAprovarPagamento && (
        <ConfirmarPagamentosLote token={token} pedidos={lote}
          aoFechar={() => setLote(null)}
          aoConcluir={() => { selecionarPedidos(lote, false); setAtualizacao(valor => valor + 1); }} />
      )}

      {abrindo && (
        <div className="order-opening">
          <RefreshCw size={22} />
          Abrindo pedido...
        </div>
      )}

      {detalhe && (
        <DetalhePedido
          dados={detalhe}
          erroConsulta={erroConsulta?.pedidoId === detalhe.pedido.id ? erroConsulta.mensagem : null}
          podeEditar={podeEditar}
          podeAprovarPagamento={podeAprovarPagamento}
          podeGerarCobrancaSicoob={podeGerarCobranca && sicoobDisponivel}
          aoFechar={() => setDetalhe(null)}
          aoConfirmarPagamento={setPagamento}
          aoGerarCobrancaSicoob={setCobrancaSicoob}
          aoRegistrarResultado={setResultado}
          aoValidarResultado={(pedido, modo) => setValidacao({ pedido, modo })}
          aoReprocessar={reprocessar}
          aoCorrigir={setCorrecao}
          aoEditarPedido={() => setEdicaoPedido(detalhe)}
          aoCancelar={cancelar}
          aoReprocessarComunicacao={reprocessarComunicacao}
        />
      )}

        {pagamento && (
          <ConfirmarPagamento
            token={token}
            pedido={pagamento}
            aoFechar={() => setPagamento(null)}
            aoConfirmado={async () => {
              const pedidoId = pagamento.id;
              setPagamento(null);
              await abrirPedido(pedidoId);
              setAtualizacao(valor => valor + 1);
            }}
          />
        )}

      {cobrancaSicoob && (
        <CobrancaSicoob
          token={token}
          pedido={cobrancaSicoob}
          aoFechar={() => setCobrancaSicoob(null)}
        />
      )}

      {resultado && (
        <ResultadoPedido
          token={token}
          pedido={resultado}
          aoFechar={() => setResultado(null)}
          aoSalvo={async () => {
            const pedidoId = resultado.id;
            setResultado(null);
            await abrirPedido(pedidoId);
            setAtualizacao(valor => valor + 1);
          }}
        />
      )}

      {validacao && (
        <ValidarResultado
          token={token}
          pedido={validacao.pedido}
          modo={validacao.modo}
          aoFechar={() => setValidacao(null)}
          aoConcluido={async () => {
            const pedidoId = validacao.pedido.id;
            setValidacao(null);
            await abrirPedido(pedidoId);
            setAtualizacao(valor => valor + 1);
          }}
        />
      )}

      {correcao && (
        <CorrigirDadosPedido
          token={token}
          pedido={correcao}
          aoFechar={() => setCorrecao(null)}
          aoSalvo={async () => {
            const pedidoId = correcao.id;
            setCorrecao(null);
            await abrirPedido(pedidoId);
            setAtualizacao(valor => valor + 1);
          }}
        />
      )}

      {processando && (
        <ProgressoOperacao mensagem={processando} />
      )}

      {pedidoCriado?.sku && <div className="order-sku-confirmacao" role="status">
        Pedido <strong>{pedidoCriado.sku}</strong> criado.
        <button type="button" className="vault-secondary" onClick={() => abrirPedido(pedidoCriado.id)}>Ver pedido</button>
        <button type="button" className="vault-secondary" onClick={() => setPedidoCriado(null)}>Fechar</button>
      </div>}
      {novoPedido && (
        <NovoPedido
          permissoes={permissoes}
          token={token}
          aoFechar={() => setNovoPedido(false)}
          aoCriado={resposta => {
            setPedidoCriado(resposta.pedido);
            setNovoPedido(false);
            setAtualizacao(valor => valor + 1);
          }}
        />
      )}
    </div>
  );
}
