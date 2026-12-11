import TratarChassis from './TratarChassis';
import { AvisoCopia, BotaoCopiar } from './Copia';
import { formatarCopia, useCopia } from './useCopia';
import ProgressoOperacao from './ProgressoOperacao';
/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Database,
  KeyRound,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  X
} from 'lucide-react';
import {
  alterarStatusSenha,
  atualizarSenha,
  buscarResumoBancoSenhas,
  cadastrarSenha,
    consultarBancoSenhaExato,
  listarBancoSenhas,
  listarComprasParaTratar,
  atualizarCompraParaTratar,
  listarOrigensSenha,
  tratarDuplicidadeChassi
} from './api';

const FORMULARIO_INICIAL = {
  tipo: 'GM_SENHA',
  marca: 'GM',
  modelo: '',
  ano_inicio: '',
  ano_fim: '',
  chassi: '',
  codigo_mecanico: '',
  codigo_mecanico_alterado: '',
  codigo_radio: '',
  codigo_radio_alterado: '',
  codigo_imobilizador: '',
  codigo_imobilizador_alterado: '',
  codigo_alarme: '',
  codigo_alarme_alterado: '',
  pin: '',
  pin_alterado: '',
  origem_id: '',
  fornecedor_id: '',
  confiabilidade: 'MEDIA'
};

function obterToken() {
  const chaves = [
    'central_mykey_token',
    'centralMyKeyToken',
    'token',
    'authToken'
  ];

  for (const chave of chaves) {
    const valor = localStorage.getItem(chave);
    if (valor) return valor;
  }

  const chaveEncontrada = Object.keys(localStorage).find(chave =>
    chave.toLowerCase().includes('token')
  );

  return chaveEncontrada
    ? localStorage.getItem(chaveEncontrada)
    : '';
}

const CAMPOS_CODIGO = [
  ['codigo_mecanico', 'Mecânico'],
  ['codigo_radio', 'Rádio'],
  ['codigo_imobilizador', 'Imobilizador'],
  ['codigo_alarme', 'Alarme'],
  ['pin', 'PIN']
];

const ALTERACOES_REGISTRO = {
  DADOS_ATUALIZADOS: 'Dados alterados manualmente',
  BLOQUEAR_PELO_PEDIDO: 'Registro bloqueado pelo pedido',
  ATUALIZAR_PELO_PEDIDO: 'Dados atualizados pelo pedido',
  ACERTO_PELO_PEDIDO: 'Acerto confirmado no pedido',
  CONSOLIDAR_DUPLICIDADE: 'Registro mantido após tratar a duplicidade',
  EXCLUIR_DUPLICIDADE: 'Excluído da lista ativa no tratamento da duplicidade',
  BLOQUEADO: 'Registro bloqueado manualmente',
  REATIVADO: 'Registro reativado manualmente'
};

function ObservacaoRegistro({ registro }) {
  const ativos = Number(registro.registros_mesmo_chassi);
  const duplicado = ativos > 1;
  const tratado = ativos === 1 && Number(registro.ativo) === 1 && Number(registro.tem_registro_bloqueado) === 1;
  const dadosAlteracao = registro.ultima_alteracao;
  const alteracao = ALTERACOES_REGISTRO[dadosAlteracao?.tipo];
  const tamanhoChassi = Array.from(String(registro.chassi ?? '').trim()).length;
  const tamanhoInvalido = tamanhoChassi !== 8 && tamanhoChassi !== 17;

  return (
    <div className="vault-record-notes">
      {duplicado && <strong>Chassi duplicado · {ativos} registros ativos</strong>}
      {tratado && <span>Duplicidade tratada · 1 registro ativo</span>}
      {tamanhoInvalido && <strong>Chassi fora do padrão · {tamanhoChassi} caracteres</strong>}
      {alteracao && (
        <>
          <span>{alteracao}</span>
          <small>
            {[dadosAlteracao.data_hora,
              dadosAlteracao.pedido && `Pedido ${dadosAlteracao.pedido}`,
              dadosAlteracao.pedido && dadosAlteracao.usuario].filter(Boolean).join(' · ')}
          </small>
        </>
      )}
      {!duplicado && !tratado && !alteracao && !tamanhoInvalido && '—'}
    </div>
  );
}

const CAMPOS_COPIA = [
  ['chassi', 'Chassi'],
  ['codigo_mecanico', 'Mecânico original'],
  ['codigo_imobilizador', 'Imobilizador original'],
  ['codigo_alarme', 'Alarme original']
];

function textoDadosVeiculo(registro) {
  return formatarCopia(CAMPOS_COPIA.map(([campo, titulo]) => [titulo, registro[campo]]));
}

function CodigosRegistro({ registro, aoCopiar }) {
  const codigos = CAMPOS_CODIGO.flatMap(([campo, titulo]) => [
    { campo, titulo: `${titulo} original`, valor: registro[campo] },
    { campo: `${campo}_alterado`, titulo: `${titulo} alterado`, valor: registro[`${campo}_alterado`] }
  ]).filter(({ valor }) => valor != null && String(valor).trim() !== '');

  if (!codigos.length) return '—';

  return (
    <div className="vault-codes">
      {codigos.map(({ campo, titulo, valor }) => (
        <div className="vault-code" key={campo}>
          <span>{titulo}</span>
          <div className="vault-copy-value">
            <strong>{valor}</strong>
            {/^(codigo_mecanico|codigo_imobilizador|codigo_alarme)(?:_alterado)?$/.test(campo) && (
              <BotaoCopiar titulo={`Copiar ${titulo.toLowerCase()}`} texto={valor} aoCopiar={aoCopiar} />
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function ModalSenha({
  registro,
  origens,
  salvando,
  erro,
  aoFechar,
  aoSalvar
}) {
  const [formulario, setFormulario] = useState(
    registro
      ? {
          ...FORMULARIO_INICIAL,
          ...registro,
          origem_id: registro.origem_id || ''
        }
      : FORMULARIO_INICIAL
  );

  function alterar(evento) {
    const { name, value } = evento.target;
    setFormulario(atual => ({ ...atual, [name]: name === 'chassi' ? value.toUpperCase() : value }));
  }

  function enviar(evento) {
    evento.preventDefault();
    aoSalvar(formulario);
  }

  return (
    <div className="vault-overlay">
      <section
        className="vault-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-modal-senha"
      >
        <header>
          <div>
            <span>BANCO DE SENHAS MYKEY</span>
            <h2 id="titulo-modal-senha">
              {registro ? 'Editar senha' : 'Cadastrar senha'}
            </h2>
          </div>
          <button type="button" onClick={aoFechar} aria-label="Fechar">
            <X size={20} />
          </button>
        </header>

        <form onSubmit={enviar}>
          {erro && <div className="vault-error">{erro}</div>}

          <div className="vault-form-grid">
            <label className="wide">
              Chassi
              <input
                name="chassi"
                value={formulario.chassi || ''}
                onChange={alterar}
                maxLength="30"
                required
              />
            </label>

            <label>
              Marca
              <input
                name="marca"
                value={formulario.marca || ''}
                onChange={alterar}
              />
            </label>

            <label>
              Modelo
              <input
                name="modelo"
                value={formulario.modelo || ''}
                onChange={alterar}
              />
            </label>

            <label>
              Ano inicial
              <input
                type="number"
                name="ano_inicio"
                value={formulario.ano_inicio || ''}
                onChange={alterar}
              />
            </label>

            <label>
              Ano final
              <input
                type="number"
                name="ano_fim"
                value={formulario.ano_fim || ''}
                onChange={alterar}
              />
            </label>

            <label>
              Código mecânico original
              <input
                name="codigo_mecanico"
                value={formulario.codigo_mecanico || ''}
                onChange={alterar}
              />
            </label>

            <label>
              Código mecânico alterado
              <input
                name="codigo_mecanico_alterado"
                value={formulario.codigo_mecanico_alterado || ''}
                onChange={alterar}
              />
            </label>

            <label>
              Código de rádio original
              <input
                name="codigo_radio"
                value={formulario.codigo_radio || ''}
                onChange={alterar}
              />
            </label>

            <label>
              Código de rádio alterado
              <input
                name="codigo_radio_alterado"
                value={formulario.codigo_radio_alterado || ''}
                onChange={alterar}
              />
            </label>

            <label>
              Código imobilizador original
              <input
                name="codigo_imobilizador"
                value={formulario.codigo_imobilizador || ''}
                onChange={alterar}
              />
            </label>

            <label>
              Código imobilizador alterado
              <input
                name="codigo_imobilizador_alterado"
                value={formulario.codigo_imobilizador_alterado || ''}
                onChange={alterar}
              />
            </label>

            <label>
              Código de alarme original
              <input
                name="codigo_alarme"
                value={formulario.codigo_alarme || ''}
                onChange={alterar}
              />
            </label>

            <label>
              Código de alarme alterado
              <input
                name="codigo_alarme_alterado"
                value={formulario.codigo_alarme_alterado || ''}
                onChange={alterar}
              />
            </label>

            <label>
              PIN original
              <input
                name="pin"
                value={formulario.pin || ''}
                onChange={alterar}
              />
            </label>

            <label>
              PIN alterado
              <input
                name="pin_alterado"
                value={formulario.pin_alterado || ''}
                onChange={alterar}
              />
            </label>

            <label>
              Origem
              <select
                name="origem_id"
                value={formulario.origem_id || ''}
                onChange={alterar}
              >
                <option value="">Não definida</option>
                {origens.map(origem => (
                  <option key={origem.id} value={origem.id}>
                    {origem.nome}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Confiabilidade
              <select
                name="confiabilidade"
                value={formulario.confiabilidade}
                onChange={alterar}
              >
                <option value="BAIXA">Baixa</option>
                <option value="MEDIA">Média</option>
                <option value="ALTA">Alta</option>
                <option value="CONFIRMADA">Confirmada</option>
              </select>
            </label>
          </div>

          <footer>
            <button type="button" className="vault-secondary" onClick={aoFechar}>
              Cancelar
            </button>
            <button type="submit" className="vault-primary" disabled={salvando}>
              {salvando ? 'Salvando...' : 'Salvar senha'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

export default function BancoSenhas({ usuario, permissoes = [] }) {
  const chavePagina = `central_mykey_banco_senhas_pagina:${usuario?.id ?? 'sessao'}`;
  const token = useMemo(() => obterToken(), []);
  const permissao = permissoes.find(
    item => item.codigo === 'BANCO_SENHAS'
  );
  const acessoCompleto =
    Number(permissao?.aprovar) === 1;
  const podeCriar = Number(permissao?.criar) === 1;
  const podeEditar = Number(permissao?.editar) === 1;
  const [dados, setDados] = useState([]);
  const [resumo, setResumo] = useState({});
  const [origens, setOrigens] = useState([]);
  const [busca, setBusca] = useState('');
  const [filtroBusca, setFiltroBusca] = useState('');
  const [marcas, setMarcas] = useState([]);
  const [marca, setMarca] = useState('');
  const [origemId, setOrigemId] = useState('');
  const [confiabilidade, setConfiabilidade] = useState('');
  const [registroId, setRegistroId] = useState(() => {
    const id = Number(new URLSearchParams(window.location.search).get('registro'));
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  });
  const chaveLista = `central_mykey_banco_senhas_lista:${usuario?.id ?? 'sessao'}`;
  const [listaAtiva, setListaAtiva] = useState(() => {
    const salva = acessoCompleto && !registroId ? sessionStorage.getItem(chaveLista) : null;
    return ['duplicados', 'tamanho', 'comprar'].includes(salva) ? salva : 'todos';
  });
  const somenteDuplicados = listaAtiva === 'duplicados';
  const somenteTamanhoInvalido = listaAtiva === 'tamanho';
  const listaCompras = listaAtiva === 'comprar';
  const listaTratamento = listaAtiva !== 'todos';
  const chavePaginaLista = listaTratamento ? `${chavePagina}:${listaAtiva}` : chavePagina;
  const [ativo, setAtivo] = useState('1');
  const [pagina, setPagina] = useState(() => {
    if (!acessoCompleto || registroId) return 1;
    const armazenada = Number(sessionStorage.getItem(chavePaginaLista));
    return Number.isSafeInteger(armazenada) && armazenada > 0 ? armazenada : 1;
  });
  const [totalPaginas, setTotalPaginas] = useState(1);
  const [total, setTotal] = useState(0);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [erroModal, setErroModal] = useState('');
  const [modal, setModal] = useState(null);
  const [quantidadeCasos, setQuantidadeCasos] = useState('10');
  const [lote, setLote] = useState(null);
  const [processandoLote, setProcessandoLote] = useState(false);
  const [erroLote, setErroLote] = useState('');
  const limiteLote = Number(quantidadeCasos);
  const quantidadeValida = Number.isInteger(limiteLote) && limiteLote >= 1 && limiteLote <= 30;
  const [salvando, setSalvando] = useState(false);
  const [consultaRealizada, setConsultaRealizada] = useState(false);

  const { avisoCopia, copiar } = useCopia();

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro('');

    try {
      if (!acessoCompleto) {
        const listaOrigens = await listarOrigensSenha(token);
        setOrigens(listaOrigens.dados || []);
        return;
      }

      const [lista, indicadores, listaOrigens] = await Promise.all([
        listaCompras ? listarComprasParaTratar(token, filtroBusca, pagina) : listarBancoSenhas(token, {
          duplicados: somenteDuplicados,
          tamanhoInvalido: somenteTamanhoInvalido,
          registroId,
          busca: filtroBusca,
          marca,
          origemId,
          confiabilidade,
          ativo: registroId ? '' : ativo,
          pagina,
          limite: 50
        }),
        buscarResumoBancoSenhas(token),
        listarOrigensSenha(token)
      ]);

      const paginasDisponiveis = Math.max(Number(lista.total_paginas || 1), 1);
      setTotal(Number(lista.total || 0));
      setTotalPaginas(paginasDisponiveis);
      if (pagina > paginasDisponiveis) {
        setDados([]);
        setPagina(paginasDisponiveis);
      } else {
        setDados(lista.dados || []);
      }
      setResumo(indicadores.resumo || {});
      setMarcas(indicadores.marcas || []);
      setOrigens(listaOrigens.dados || []);
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setCarregando(false);
    }
  }, [
    token,
    acessoCompleto,
    somenteDuplicados,
    somenteTamanhoInvalido,
    listaCompras,
    registroId,
    filtroBusca,
    marca,
    origemId,
    confiabilidade,
    ativo,
    pagina
  ]);

  useEffect(() => {
    if (acessoCompleto) {
      sessionStorage.setItem(chavePaginaLista, String(pagina));
      sessionStorage.setItem(chaveLista, listaAtiva);
    }
  }, [acessoCompleto, chavePaginaLista, chaveLista, listaAtiva, pagina]);

  useEffect(() => {
    // A carga inicial sincroniza o componente com a API.
    carregar();
  }, [carregar]);

  function limparRegistro() {
    if (!registroId) return;
    setRegistroId(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('registro');
    window.history.replaceState(window.history.state, '', url);
  }

  function limparPesquisa() {
    limparRegistro();
    setBusca('');
    setFiltroBusca('');
    setMarca('');
    setOrigemId('');
    setConfiabilidade('');
    setAtivo('1');
    setPagina(1);
    setErro('');
    setConsultaRealizada(false);
    if (!acessoCompleto) {
      setDados([]);
      setTotal(0);
    }
  }

  function escolherLista(lista) {
    if (lista === listaAtiva) return;
    limparPesquisa();
    setListaAtiva(lista);
  }

  async function pesquisar(evento) {
    evento.preventDefault();
    limparRegistro();

    const termo = busca
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');

    setErro('');
    setPagina(1);

    if (acessoCompleto) {
      setFiltroBusca(busca.trim());
      return;
    }

    if (termo.length < 8 || termo.length > 17) {
      setDados([]);
      setTotal(0);
      setConsultaRealizada(false);
      setErro('Informe entre 8 e 17 caracteres finais do chassi.');
      return;
    }

    setCarregando(true);
    setConsultaRealizada(true);

    try {
      const resposta = await consultarBancoSenhaExato(token, termo);
      if (resposta.ambiguo) setErro(resposta.mensagem);
      setDados(resposta.senha ? [resposta.senha] : []);
      setTotal(resposta.senha ? 1 : 0);
    } catch (falha) {
      setDados([]);
      setTotal(0);
      setErro(falha.message);
    } finally {
      setCarregando(false);
    }
  }

  async function atualizarCaso(atual) {
    for (let indice = atual.indice; indice < atual.casos.length; indice++) {
      const caso = atual.casos[indice];
      const resposta = await listarBancoSenhas(token, {
        duplicados: atual.duplicados,
        tamanhoInvalido: !atual.duplicados,
        chassiExato: atual.duplicados ? caso.chassi : undefined,
        registroId: atual.duplicados ? undefined : caso.id,
        ativo: '', limite: 1
      });
      if (resposta.dados?.length) {
        setLote({ ...atual, indice, registros: resposta.dados, revisao: (atual.revisao || 0) + 1 });
        return;
      }
    }
    setLote({ ...atual, indice: atual.casos.length, registros: [] });
  }

  async function iniciarTratamento() {
    if (!quantidadeValida || processandoLote) return;
    setProcessandoLote(true);
    setErro('');
    setErroLote('');
    try {
      const { dados: registros = [] } = await listarBancoSenhas(token, {
        duplicados: somenteDuplicados, tamanhoInvalido: somenteTamanhoInvalido,
        busca: filtroBusca, ativo: '', pagina: 1, limite: limiteLote
      });
      const casos = somenteDuplicados
        ? [...new Map(registros.map(registro => [registro.chassi.toUpperCase(), { chassi: registro.chassi }])).values()]
        : registros.map(({ id, chassi }) => ({ id, chassi }));
      if (!casos.length) {
        await carregar();
        return;
      }
      const registrosIniciais = somenteDuplicados
        ? registros.filter(registro => registro.chassi.toUpperCase() === casos[0].chassi.toUpperCase())
        : registros.slice(0, 1);
      setLote({ casos, duplicados: somenteDuplicados, indice: 0, registros: registrosIniciais });
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setProcessandoLote(false);
    }
  }

  async function recarregarTratamento() {
    if (!lote) return;
    setErroLote('');
    setProcessandoLote(true);
    try {
      await atualizarCaso(lote);
    } catch (falha) {
      setErroLote(falha.message);
    } finally {
      setProcessandoLote(false);
    }
  }

  async function consolidarCaso(chassi, manterId, codigos) {
    if (!lote || processandoLote) return;
    const resto = lote.registros.length - 1;
    if (!window.confirm(`Manter o registro ${manterId} e excluir os outros ${resto} da lista ativa? O histórico será preservado.`)) return;

    setErroLote('');
    setProcessandoLote(true);
    try {
      await tratarDuplicidadeChassi(token, {
        chassi, manter_id: manterId, codigos,
        registros: lote.registros.map(({ id, atualizado_em }) => ({ id, atualizado_em }))
      });
      await atualizarCaso(lote);
      await carregar();
    } catch (falha) {
      setErroLote(falha.message);
    } finally {
      setProcessandoLote(false);
    }
  }

  async function moverCompraParaTratar(registroId, pendente, motivo) {
    if (processandoLote) return;
    setErro('');
    setErroLote('');
    setProcessandoLote(true);
    try {
      await atualizarCompraParaTratar(token, registroId, pendente, motivo);
      if (pendente && lote) await atualizarCaso(lote);
      await carregar();
    } catch (falha) {
      if (lote) setErroLote(falha.message);
      else setErro(falha.message);
    } finally {
      setProcessandoLote(false);
    }
  }

  async function salvar(formulario) {
    setSalvando(true);
    setErroModal('');

    try {
      if (modal?.id) {
        await atualizarSenha(token, modal.id, formulario);
      } else {
        await cadastrarSenha(token, formulario);
      }

      setModal(null);

      if (acessoCompleto) {
        await carregar();
        await recarregarTratamento();
      } else {
        const resposta = await consultarBancoSenhaExato(
          token,
          formulario.chassi
        );

        setConsultaRealizada(true);
        setDados(resposta.senha ? [resposta.senha] : []);
        setTotal(resposta.senha ? 1 : 0);
      }
    } catch (falha) {
      setErroModal(falha.message);
    } finally {
      setSalvando(false);
    }
  }

  async function alternarStatus(registro) {
    const acao = registro.ativo ? 'bloquear' : 'ativar';
    if (!window.confirm(
      `Confirma ${acao} a senha do chassi ${registro.chassi}?`
    )) return;
    setErro('');
    setErroLote('');
    if (lote) setProcessandoLote(true);

    try {
      const novoStatus = registro.ativo ? 0 : 1;

      await alterarStatusSenha(
        token,
        registro.id,
        novoStatus
      );

      if (acessoCompleto) {
        await carregar();
        await recarregarTratamento();
      } else {
        setDados(atuais =>
          atuais.map(item =>
            Number(item.id) === Number(registro.id)
              ? { ...item, ativo: novoStatus }
              : item
          )
        );
      }
    } catch (falha) {
      if (lote) setErroLote(falha.message);
      else setErro(falha.message);
    } finally {
      if (lote) setProcessandoLote(false);
    }
  }

  return (
    <section className="vault-page">
      <AvisoCopia aviso={avisoCopia} />
      {(carregando || processandoLote) && <ProgressoOperacao mensagem={processandoLote
        ? 'Atualizando o tratamento de chassis…' : 'Consultando o Banco de senhas…'} />}
      <div className="page-heading-copy">
        <h1>Banco de senhas</h1>
        <p>{acessoCompleto
          ? 'Consulte, valide e administre os códigos da base MyKey.'
          : 'Consulte uma senha pelos últimos 8 a 17 caracteres do chassi.'}</p>
      </div>

      {acessoCompleto && (
        <nav className="settings-tabs" aria-label="Seções do Banco de senhas">
          {[
            ['todos', 'Todos os registros'],
            ['duplicados', 'Chassis duplicados'],
            ['tamanho', 'Chassis fora do padrão'],
            ['comprar', 'Comprar senha para tratar']
          ].map(([lista, titulo]) => (
            <button key={lista} type="button"
              aria-pressed={listaAtiva === lista} onClick={() => escolherLista(lista)}>{titulo}</button>
          ))}
        </nav>
      )}
      {(acessoCompleto || podeCriar) && (
        <div className="vault-heading vault-section-heading">
          {acessoCompleto && (
            <h2>{somenteDuplicados ? 'Chassis duplicados'
              : somenteTamanhoInvalido ? 'Chassis fora do padrão'
                : listaCompras ? 'Comprar senha para tratar' : 'Todos os registros'}</h2>
          )}
          <div className="vault-actions">
            {listaTratamento && !listaCompras && podeEditar && (
              <div className="vault-lote-controles">
                <label>Casos por lote
                  <input type="number" min={1} max={30} step={1} value={quantidadeCasos}
                    onChange={evento => setQuantidadeCasos(evento.target.value)} />
                </label>
                <button type="button" className="vault-primary" onClick={iniciarTratamento}
                  disabled={!quantidadeValida || !total || carregando || processandoLote}>Tratar</button>
              </div>
            )}
            {acessoCompleto && (
              <button type="button" onClick={carregar} className="vault-refresh">
                <RefreshCw size={16} />
                Atualizar
              </button>
            )}
            {podeCriar && (
              <button type="button" onClick={() => setModal({})} className="vault-new">
                <Plus size={17} />
                Nova senha
              </button>
            )}
          </div>
        </div>
      )}

      {acessoCompleto && !listaTratamento && (
        <div className="vault-metrics">
        <article>
          <span><Database size={18} /></span>
          <div><small>Total na base</small><strong>{Number(resumo.total || 0)}</strong></div>
        </article>
        <article>
          <span><CheckCircle2 size={18} /></span>
          <div><small>Ativos</small><strong>{Number(resumo.ativos || 0)}</strong></div>
        </article>
        <article>
          <span><ShieldCheck size={18} /></span>
          <div><small>Alta/confirmada</small><strong>
            {Number(resumo.confiabilidade_alta || 0) +
              Number(resumo.confirmados || 0)}
          </strong></div>
        </article>
        <article>
          <span><KeyRound size={18} /></span>
          <div><small>Bônus importado</small><strong>{Number(resumo.origem_bonus || 0)}</strong></div>
        </article>
      </div>
        )}

        <div className="vault-panel">
        {registroId && acessoCompleto && (
          <button type="button" className="vault-secondary" onClick={limparRegistro}>
            Ver todos os registros
          </button>
        )}
        <form className="vault-filters" onSubmit={pesquisar}>
          <div className="vault-search-group">
            <div className="vault-search">
              <Search size={17} />
              <input
                aria-label="Busca na lista"
                value={busca}
                onChange={evento => setBusca(evento.target.value)}
                placeholder={
                    listaTratamento ? 'Pesquisar chassi' : acessoCompleto
                      ? 'Chassi, mecânico, rádio, imobilizador ou alarme'
                      : 'Últimos 8 a 17 caracteres do chassi'
                  }
                  minLength={acessoCompleto ? undefined : 8}
                  maxLength={acessoCompleto ? undefined : 17}
              />
            </div>
            <button type="submit" disabled={carregando}>
              {carregando ? 'Consultando...' : 'Pesquisar'}
            </button>
          </div>

          {acessoCompleto && !listaTratamento && (
              <>
                <select
                  aria-label="Marca"
                  value={marca}
                  onChange={evento => {
                    limparRegistro();
                    setMarca(evento.target.value);
                    setPagina(1);
                  }}
                >
                  <option value="">Todas as marcas</option>
                  {(marca && !marcas.includes(marca) ? [...marcas, marca] : marcas).map(nome => (
                    <option key={nome} value={nome}>{nome}</option>
                  ))}
                </select>

                <select
            aria-label="Origem"
            value={origemId}
            onChange={evento => {
              setOrigemId(evento.target.value);
              setPagina(1);
            }}
          >
            <option value="">Todas as origens</option>
            {origens.map(origem => (
              <option key={origem.id} value={origem.id}>{origem.nome}</option>
            ))}
          </select>

          <select
            aria-label="Confiabilidade"
            value={confiabilidade}
            onChange={evento => {
              setConfiabilidade(evento.target.value);
              setPagina(1);
            }}
          >
            <option value="">Toda confiabilidade</option>
            <option value="BAIXA">Baixa</option>
            <option value="MEDIA">Média</option>
            <option value="ALTA">Alta</option>
            <option value="CONFIRMADA">Confirmada</option>
          </select>

          <select
            aria-label="Status da senha"
            value={ativo}
            onChange={evento => {
              setAtivo(evento.target.value);
              setPagina(1);
            }}
          >
            <option value="">Todos os status</option>
            <option value="1">Ativos</option>
            <option value="0">Bloqueados</option>
          </select>
              </>
            )}

            <button type="button" className="vault-clear-search" onClick={limparPesquisa}
              disabled={carregando || !(busca || filtroBusca || marca || origemId || confiabilidade ||
                ativo !== '1' || pagina > 1 || consultaRealizada || registroId)}>
              Limpar pesquisa
            </button>
        </form>

        {erro && <div className="vault-page-error">{erro}</div>}

        {listaCompras ? (
          <div className="vault-table-wrap">
            <table className="vault-table">
              <thead><tr>
                <th scope="col">Chassi</th><th scope="col">Pedido</th>
                <th scope="col">Observação</th><th scope="col">Ações</th>
              </tr></thead>
              <tbody>
                {!carregando && !dados.length && (
                  <tr><td colSpan={4}>Nenhuma compra para tratar.</td></tr>
                )}
                {dados.map(registro => (
                  <tr key={`${registro.origem}:${registro.id}`}>
                    <td><strong>{registro.chassi || 'Sem chassi'}</strong></td>
                    <td>{registro.pedido || '—'}</td>
                    <td>{registro.motivo || 'Falta acerto da senha'}</td>
                    <td>{registro.origem === 'manual'
                      ? podeEditar && (
                        <button type="button" className="vault-secondary"
                          onClick={() => moverCompraParaTratar(registro.id, false)}>Retirar da fila</button>
                      )
                      : 'Aguardando acerto no pedido'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
        <div className="vault-table-wrap">
          <table className="vault-table">
            <thead>
              <tr>
                <th>Veículo / chassi</th>
                <th>Códigos</th>
                <th>Origem</th>
                <th>Confiabilidade</th>
                <th scope="col">Observação</th>
                <th scope="col">Ações</th>
              </tr>
            </thead>
            <tbody>
              {!carregando && dados.length === 0 && (
                <tr>
                  <td colSpan="6" className="vault-empty">
                    {somenteDuplicados ? 'Nenhum chassi com mais de um registro ativo.'
                      : somenteTamanhoInvalido ? 'Nenhum registro ativo com tamanho de chassi fora do padrão.'
                      : !acessoCompleto && !consultaRealizada
                        ? 'Digite os últimos 8 a 17 caracteres do chassi para consultar.'
                        : 'Nenhuma senha encontrada.'}
                  </td>
                </tr>
              )}

              {dados.map(registro => (
                <tr key={registro.id}>
                  <td>
                    <strong>{registro.marca || 'Sem marca'} {registro.modelo || ''}</strong>
                    <span>
                      <span className="vault-copy-value">
                        {registro.chassi}
                        <BotaoCopiar titulo="Copiar chassi" texto={registro.chassi} aoCopiar={copiar} />
                      </span>
                    </span>
                    {(registro.ano_inicio || registro.ano_fim) && (
                      <small>
                        {registro.ano_inicio || registro.ano_fim}
                        {registro.ano_inicio && registro.ano_fim && registro.ano_fim !== registro.ano_inicio
                          ? ` a ${registro.ano_fim}`
                          : ''}
                      </small>
                    )}
                  </td>
                  <td>
                    <CodigosRegistro registro={registro} aoCopiar={copiar} />
                  </td>
                  <td>{registro.origem || 'Não definida'}</td>
                  <td>
                    <span className={`vault-trust trust-${registro.confiabilidade}`}>
                      {registro.confiabilidade}
                    </span>
                  </td>
                  <td><ObservacaoRegistro registro={registro} /></td>
                  <td>
                    <div className="vault-row-actions">
                        <BotaoCopiar titulo="Copiar dados da linha" texto={textoDadosVeiculo(registro)} aoCopiar={copiar} compacto />
                        {podeEditar && (
                          <>

                      <button
                        type="button"
                        title="Editar"
                        onClick={() => setModal(registro)}
                      >
                        <Pencil size={16} />
                      </button>
                      {acessoCompleto && (
                      <button
                        type="button"
                        title={registro.ativo ? 'Bloquear' : 'Ativar'}
                        onClick={() => alternarStatus(registro)}
                      >
                        {registro.ativo
                          ? <Ban size={16} />
                          : <CheckCircle2 size={16} />}
                      </button>
                      )}
                    
                          </>
                        )}
                      </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        )}

        {acessoCompleto && (
          <footer className="vault-pagination">
          <span>{total} {somenteDuplicados ? 'chassi(s) duplicado(s)' : listaCompras ? 'caso(s)' : 'registro(s)'}</span>
          <div>
            <button
              type="button"
              disabled={pagina <= 1}
              onClick={() => setPagina(atual => atual - 1)}
            >
              Anterior
            </button>
            <strong>{pagina} de {totalPaginas}</strong>
            <button
              type="button"
              disabled={pagina >= totalPaginas}
              onClick={() => setPagina(atual => atual + 1)}
            >
              Próxima
            </button>
          </div>
        </footer>
          )}
      </div>

      {lote && !modal && (
        <TratarChassis key={`${lote.indice}:${lote.revisao || 0}`}
          lote={lote} erro={erroLote} aoConsolidar={consolidarCaso} aoEditar={setModal}
          aoEncaminhar={moverCompraParaTratar} aoBloquear={alternarStatus} aoAtualizar={recarregarTratamento} aoFechar={() => setLote(null)} />
      )}
      {modal && (
        <ModalSenha
          registro={modal.id ? modal : null}
          origens={origens}
          salvando={salvando}
          erro={erroModal}
          aoFechar={() => {
            setModal(null);
            setErroModal('');
          }}
          aoSalvar={salvar}
        />
      )}
    </section>
  );
}
