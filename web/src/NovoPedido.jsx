import { ClipboardPaste } from 'lucide-react';
import { AvisoCopia, BotaoCopiar } from './Copia';
import { useCopia } from './useCopia';
import ProgressoOperacao from './ProgressoOperacao';
import EscolherOrigemSenha from './EscolherOrigemSenha';
import { REAPROVEITAMENTO_INICIAL } from './reaproveitamento-pedido';
import useDisponibilidadeSenha from './useDisponibilidadeSenha';
import { useEffect, useRef, useState } from 'react';
import { Check, Pencil, Plus, Search, X } from 'lucide-react';
import {
  acessarCamposPedido,
  atualizarDadosCliente,
  buscarFichaCliente,
  cadastrarCliente,
  criarPedido,
  editarPedido,
  listarClientes,
  listarClientesEdicaoPedido,
  listarServicos
} from './api';

const CADASTRO_SIMULACAO = import.meta.env.VITE_CADASTRO_SIMULACAO === 'true';

const INICIAL = {
  cliente_id: '',
  servico_id: '',
  placa: '',
  chassi: '',
  marca: '',
  modelo: '',
  ano: '',
  forma_pagamento: '',
  senheiro: '',
  comprador_nome: '',
  comprador_documento: '',
  comprador_telefone: '',
  comprador_email: '',
  pagador_nome: '',
  pagador_documento: '',
  pagador_telefone: '',
  pagador_email: ''
};

const CLIENTE_INICIAL = {
  nome: '',
  nome_fantasia: '',
  telefone: '',
  whatsapp: '',
  cpf: '',
  cnpj: '',
  email: '',
  endereco: '',
  cidade: ''
};

function somenteNumeros(valor) {
  return String(valor || '').replace(/\D/g, '');
}

function cadastroComBusca(busca) {
  const valor = busca.trim();
  const numeros = somenteNumeros(valor);
  const cadastro = { ...CLIENTE_INICIAL };

  if (numeros.length === 11) cadastro.cpf = valor;
  else if (numeros.length === 14) cadastro.cnpj = valor;
  else if (numeros.length >= 8 && numeros.length <= 13) {
    cadastro.telefone = valor;
  } else if (valor) cadastro.nome = valor;

  return cadastro;
}

function precoParaCliente(servico, cliente) {
  const temPrecoVip = servico.preco_vip !== null &&
    servico.preco_vip !== undefined && servico.preco_vip !== '';
  const vip = Number(cliente?.vip_elegivel) === 1 && temPrecoVip;
  return {
    valor: vip ? servico.preco_vip : servico.preco_base,
    tabela: vip ? 'VIP' : 'BASE'
  };
}

function identificacaoCliente(cliente) {
  return cliente.cpf || cliente.cnpj || cliente.whatsapp || cliente.telefone ||
    (Number(cliente.tem_documento) ? 'Documento cadastrado' : 'Sem documento');
}

function CadastroRapidoCliente({
  busca,
  ficha,
  erro,
  duplicado,
  salvando,
  aoCancelar,
  aoSelecionarDuplicado,
  aoSalvar
}) {
  const [dados, setDados] = useState(() => ficha
    ? Object.fromEntries(Object.keys(CLIENTE_INICIAL).map(campo => [campo, ficha[campo] ?? '']))
    : cadastroComBusca(busca));
  const [campoInvalido, setCampoInvalido] = useState('');
  const [erroLocal, setErroLocal] = useState('');
  const camposRef = useRef(null);
  const avisoRef = useRef(null);

  useEffect(() => {
    if (erro) avisoRef.current?.focus();
  }, [erro]);

  function alterar(evento) {
    const { dataset: { campo }, value } = evento.target;
    setDados(atual => ({ ...atual, [campo]: value }));
    if (campoInvalido === campo) {
      setCampoInvalido('');
      setErroLocal('');
    }
  }

  function salvar() {
    if (salvando) return;
    const inputs = camposRef.current.querySelectorAll('input[data-campo]');
    const preenchido = Object.fromEntries(Array.from(inputs, input => [input.dataset.campo, input.value]));
    const efetivo = { ...dados, ...preenchido };
    setDados(efetivo);

    const telefone = somenteNumeros(efetivo.telefone);
    const campo = !efetivo.nome.trim() ? 'nome'
      : !CADASTRO_SIMULACAO && !telefone ? 'telefone'
      : !camposRef.current.querySelector('[data-campo="email"]').validity.valid ? 'email' : '';
    if (campo) {
      setCampoInvalido(campo);
      setErroLocal({
        nome: 'Informe o nome ou a razão social.',
        telefone: 'Informe o telefone do cliente, com DDD.',
        email: 'Informe um e-mail válido ou deixe o campo em branco.'
      }[campo]);
      camposRef.current.querySelector(`[data-campo="${campo}"]`).focus();
      return;
    }

    setCampoInvalido('');
    setErroLocal('');
    aoSalvar(efetivo);
  }

  function tratarTecla(evento) {
    if (evento.key === 'Enter' && !evento.nativeEvent.isComposing && evento.target.tagName === 'INPUT') {
      evento.preventDefault();
      salvar();
    }
  }

  // O Chromium pode oferecer endereços salvos mesmo com autocomplete="off".
  const autocompleteCadastro = "new-password";

  return (
    <div className="quick-client-card" onKeyDown={tratarTecla}>
      <div className="quick-client-heading">
        <div>
          <strong>{ficha ? 'Editar cadastro do cliente' : 'Cadastrar novo cliente'}</strong>
          <small>{CADASTRO_SIMULACAO
            ? 'Simulação: documento, endereço e telefone são opcionais.'
            : 'Os dados já preenchidos no pedido serão preservados.'}</small>
        </div>
        <button type="button" onClick={aoCancelar} disabled={salvando} aria-label="Fechar ficha">
          <X size={17} />
        </button>
      </div>

      {duplicado && (
        <div className="quick-client-duplicate">
          <div>
            <strong>Este cliente já está cadastrado</strong>
            <small>{duplicado.nome} · {identificacaoCliente(duplicado)}</small>
          </div>
          <button type="button" onClick={() => aoSelecionarDuplicado(duplicado)}>
            Selecionar cliente
          </button>
        </div>
      )}

      <div className="quick-client-grid" ref={camposRef}>
        <label className="wide">
          Nome ou razão social *
          <input autoFocus data-campo="nome" autoComplete={autocompleteCadastro} value={dados.nome} onChange={alterar}
            aria-label="Nome ou razão social" aria-required="true" aria-invalid={campoInvalido === 'nome'}
            aria-describedby={campoInvalido === 'nome' ? 'ficha-cliente-aviso' : undefined} />
        </label>
        <label>
          Nome fantasia
          <input data-campo="nome_fantasia" autoComplete={autocompleteCadastro} value={dados.nome_fantasia} onChange={alterar} />
        </label>
        <label>
          Telefone{CADASTRO_SIMULACAO ? '' : ' *'}
          <input type="tel" data-campo="telefone" autoComplete={autocompleteCadastro} value={dados.telefone} onChange={alterar}
            placeholder="Com DDD" aria-label="Telefone" aria-required={!CADASTRO_SIMULACAO}
            aria-invalid={campoInvalido === 'telefone'}
            aria-describedby={campoInvalido === 'telefone' ? 'ficha-cliente-aviso' : undefined} />
        </label>
        <label>
          WhatsApp
          <input data-campo="whatsapp" autoComplete={autocompleteCadastro} value={dados.whatsapp} onChange={alterar} inputMode="tel" />
        </label>
        <label>
          CPF
          <input data-campo="cpf" autoComplete={autocompleteCadastro} value={dados.cpf} onChange={alterar} inputMode="numeric" maxLength="14" />
        </label>
        <label>
          CNPJ
          <input data-campo="cnpj" autoComplete={autocompleteCadastro} value={dados.cnpj} onChange={alterar} inputMode="numeric" maxLength="18" />
        </label>
        <label>
          E-mail
          <input type="email" data-campo="email" autoComplete={autocompleteCadastro} value={dados.email} onChange={alterar}
            aria-invalid={campoInvalido === 'email'}
            aria-describedby={campoInvalido === 'email' ? 'ficha-cliente-aviso' : undefined} />
        </label>
        <label className="wide">
          Endereço
          <input data-campo="endereco" autoComplete={autocompleteCadastro} value={dados.endereco} onChange={alterar}
            maxLength={255} />
        </label>
        <label className="wide">
          Cidade
          <input data-campo="cidade" autoComplete={autocompleteCadastro} value={dados.cidade} onChange={alterar} />
        </label>
      </div>

      {(erroLocal || erro) && (
        <div id="ficha-cliente-aviso" className="vault-error" role="alert"
          tabIndex={-1} ref={avisoRef}>{erroLocal || erro}</div>
      )}
      <div className="quick-client-actions">
        <button type="button" className="vault-secondary" onClick={aoCancelar} disabled={salvando}>
          Cancelar
        </button>
        <button type="button" className="vault-primary" onClick={salvar} disabled={salvando}>
          {salvando ? 'Salvando...' : ficha ? 'Salvar cadastro' : 'Cadastrar e selecionar'}
        </button>
      </div>
    </div>
  );
}

function formularioInicial(edicao) {
  if (!edicao) return INICIAL;
  const { pedido, partes } = edicao;
  const campos = pedido.campos_operacionais || {};
  const inicial = { ...INICIAL };
  for (const campo of ['cliente_id', 'servico_id', 'placa', 'chassi', 'marca', 'modelo', 'ano']) {
    inicial[campo] = String(pedido[campo] ?? '');
  }
  for (const campo of ['forma_pagamento', 'senheiro']) {
    inicial[campo] = campo === 'senheiro' && campos.reaproveitar_senha
      ? 'REAPROVEITADA' : String(campos[campo]?.id ?? '');
  }
  for (const papel of ['comprador', 'pagador']) {
    for (const campo of ['nome', 'documento', 'telefone', 'email']) {
      inicial[`${papel}_${campo}`] = partes?.[papel]?.[campo] || '';
    }
  }
  return inicial;
}

function mesmaParte(a, b) {
  return ['nome', 'documento', 'telefone', 'email'].every(campo =>
    (a?.[campo] ?? '') === (b?.[campo] ?? ''));
}

export default function NovoPedido({ token, permissoes = [], edicao, aoFechar, aoCriado }) {
  const [proximoSku, setProximoSku] = useState(null);
  const [opcoesPedido, setOpcoesPedido] = useState([]);
  const [vinculosSenheiros, setVinculosSenheiros] = useState([]);
  const [erroOpcoes, setErroOpcoes] = useState('');

  useEffect(() => {
    let vigente = true;
    acessarCamposPedido(token, 'opcoes')
      .then(resposta => { if (vigente) {
        setOpcoesPedido(resposta.dados);
        setVinculosSenheiros(resposta.vinculos || []);
        setProximoSku(resposta.proximo_sku ?? null);
      } })
      .catch(falha => { if (vigente) setErroOpcoes(falha.message); });
    return () => { vigente = false; };
  }, [token]);

  const [formulario, setFormulario] = useState(() => formularioInicial(edicao));
  const [servicos, setServicos] = useState([]);
  const [clienteSelecionado, setClienteSelecionado] = useState(() => edicao ? {
    id: edicao.pedido.cliente_id,
    nome: edicao.pedido.cliente,
    cpf: edicao.partes?.cliente?.documento,
    telefone: edicao.partes?.cliente?.telefone
  } : null);
  const [buscaCliente, setBuscaCliente] = useState('');
  const [resultadosCliente, setResultadosCliente] = useState([]);
  const [buscandoCliente, setBuscandoCliente] = useState(false);
  const [buscaConcluida, setBuscaConcluida] = useState(false);
  const [listaAberta, setListaAberta] = useState(false);
  const [cadastroRapido, setCadastroRapido] = useState(false);
  const [ficha, setFicha] = useState(null);
  const [carregandoFicha, setCarregandoFicha] = useState(false);
  const acessoClientes = permissoes.find(item => item.codigo === 'CLIENTES');
  const podeCadastrar = Number(acessoClientes?.criar) === 1;
  const podeEditar = Number(acessoClientes?.editar) === 1 && Number(acessoClientes?.visualizar) === 1;
  const [salvandoCliente, setSalvandoCliente] = useState(false);
  const [erroCliente, setErroCliente] = useState('');
  const [clienteDuplicado, setClienteDuplicado] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const compradorEhCliente = !edicao || mesmaParte(edicao.partes?.comprador, edicao.partes?.cliente);
  const [clienteEhPagador, setClienteEhPagador] = useState(() => !edicao ||
    mesmaParte(edicao.partes?.pagador, edicao.partes?.cliente));
  const { avisoCopia, copiar } = useCopia();
  const cpfPagador = formulario.pagador_documento.replace(/\D/g, '');
  const documentoPagadorLegado = edicao?.partes?.pagador?.documento === formulario.pagador_documento &&
    cpfPagador.length === 14;
  const podeUsarDocumentoPagador = cpfPagador.length === 11 || documentoPagadorLegado;

  async function colarPagador(campo) {
    try {
      const texto = (await navigator.clipboard.readText()).trim();
      if (!texto) return;
      const valor = campo === 'pagador_documento' ? texto.replace(/\D/g, '') : texto.replace(/\s+/g, ' ');
      if ((campo === 'pagador_documento' && valor.length !== 11) || (campo === 'pagador_nome' && valor.length > 180)) {
        setErro(campo === 'pagador_documento' ? 'Copie um CPF com 11 dígitos.' : 'O nome do pagador deve ter até 180 caracteres.');
        return;
      }
      setErro('');
      setFormulario(atual => ({ ...atual, [campo]: valor }));
    } catch {
      setErro('Não foi possível colar. Cole diretamente no campo ou permita o acesso à área de transferência.');
    }
  }
  const buscaAtual = useRef(0);

  const servicoSelecionado = servicos.find(
    item => String(item.id) === String(formulario.servico_id)
  ) || null;
  const pedidoDeSenha = servicoSelecionado?.categoria === 'SENHA' || servicoSelecionado?.codigo === 'GM_SENHA';
  const exigeChassi = pedidoDeSenha || Boolean(Number(servicoSelecionado?.exige_chassi));
  const chassi = formulario.chassi.trim().replace(/[^a-z0-9]/gi, '');
  const comprimentoGmValido = [8, 17].includes(chassi.length);
  const { emBanco, chassiNoBanco, consultando, erroConsulta, opcoes, divergenciaMarca, muitosResultados, atualizarDisponibilidade } = useDisponibilidadeSenha(token, {
    servicoId: formulario.servico_id, chassi, marca: formulario.marca.trim(),
    habilitado: exigeChassi && chassi.length >= 8 &&
      (servicoSelecionado.codigo !== 'GM_SENHA' || comprimentoGmValido)
  });
  useEffect(() => {
    if (!pedidoDeSenha) return undefined;
    window.addEventListener('focus', atualizarDisponibilidade);
    return () => window.removeEventListener('focus', atualizarDisponibilidade);
  }, [pedidoDeSenha, atualizarDisponibilidade]);
  const [reaproveitamento, setReaproveitamento] = useState(
    () => edicao?.pedido?.campos_operacionais?.acerto_senha || REAPROVEITAMENTO_INICIAL
  );
  const [modoSenha, setModoSenha] = useState(() => {
    const campos = edicao?.pedido?.campos_operacionais;
    if (campos?.acerto_senha?.pendente) return 'COMPRAR';
    return campos?.banco_senha_id && campos.reaproveitar_senha ? 'REAPROVEITAR' : '';
  });
  const [senhaId, setSenhaId] = useState(() => String(edicao?.pedido?.campos_operacionais?.banco_senha_id ?? ''));
  const senhaEscolhida = opcoes.find(opcao => String(opcao.id) === senhaId);
  const comprarEmBanco = modoSenha === 'COMPRAR' && (emBanco || edicao?.pedido?.campos_operacionais?.acerto_senha?.pendente);
  const mostraEscolhaSenha = emBanco || comprarEmBanco || Boolean(modoSenha);
  const senheiroSelecionado = modoSenha === 'REAPROVEITAR'
    ? 'REAPROVEITADA'
    : (formulario.senheiro === 'REAPROVEITADA' ? '' : formulario.senheiro);

  function escolherSenha(id) {
    setSenhaId(id);
    const registro = opcoes.find(opcao => String(opcao.id) === id);
    if (!registro) return;
    setFormulario(atual => ({
      ...atual, chassi: registro.chassi || atual.chassi,
      marca: registro.marca || atual.marca, modelo: registro.modelo || atual.modelo,
      ano: registro.ano ? String(registro.ano) : atual.ano
    }));
  }

  function escolherModoSenha(modo) {
    setModoSenha(modo);
    if (modo === 'REAPROVEITAR' && !senhaEscolhida && opcoes.length === 1) escolherSenha(String(opcoes[0].id));
  }

  const exigeDocumento = Boolean(Number(servicoSelecionado?.exige_documento));
  const documentoClienteAusente = exigeDocumento && compradorEhCliente &&
    clienteSelecionado && !clienteSelecionado.cpf && !clienteSelecionado.cnpj &&
    !Number(clienteSelecionado.tem_documento);
  const pendenciaPedido = carregando ? 'Carregando serviços…'
    : !clienteSelecionado ? 'Selecione ou cadastre um cliente.'
    : !servicoSelecionado ? (servicos.length ? 'Selecione o serviço para continuar.' : 'Nenhum serviço disponível.')
    : documentoClienteAusente ? 'Informe o CPF ou CNPJ do cliente para este serviço.'
    : !compradorEhCliente && !formulario.comprador_nome.trim() ? 'Informe o nome do comprador.'
    : !compradorEhCliente && exigeDocumento && !formulario.comprador_documento.trim() ? 'Informe o documento do comprador.'
    : !clienteEhPagador && !formulario.pagador_nome.trim() ? 'Informe o nome do pagador.'
    : !clienteEhPagador && !podeUsarDocumentoPagador ? 'Informe o CPF do pagador com 11 dígitos.'
    : exigeChassi && chassi.length < 8 ? 'Informe o chassi (pelo menos 8 caracteres).'
    : servicoSelecionado.codigo === 'GM_SENHA' && !comprimentoGmValido ? 'Para senha GM, informe o chassi completo ou os 8 últimos caracteres.'
    : consultando ? 'Verificando a disponibilidade da senha…'
    : divergenciaMarca ? 'Confira o chassi e o serviço para continuar.'
    : emBanco && !modoSenha ? 'Escolha reaproveitar a senha ou comprar com o senheiro.'
    : modoSenha === 'REAPROVEITAR' && (muitosResultados || !senhaEscolhida) ? 'Selecione um registro disponível para reaproveitar ou escolha comprar com o senheiro.'
    : comprarEmBanco && (!reaproveitamento.motivo ||
        (reaproveitamento.motivo === 'OUTRO' && !reaproveitamento.detalhe.trim())) ? 'Informe o motivo da compra com o senheiro.'
    : pedidoDeSenha && !senheiroSelecionado ? 'Selecione um senheiro para o serviço de senha.'
    : Number(servicoSelecionado.exige_placa) && !formulario.placa.trim() ? 'Informe a placa para consulta.'
    : '';

  useEffect(() => {
    listarServicos(token)
      .then(resposta => {
        setServicos((resposta.dados || []).filter(item => item.ativo));
      })
      .catch(falha => setErro(falha.message))
      .finally(() => setCarregando(false));
  }, [token]);

  useEffect(() => {
    const termo = buscaCliente.trim();
    if (clienteSelecionado || cadastroRapido || termo.length < 3) return undefined;

    const numeroBusca = buscaAtual.current + 1;
    buscaAtual.current = numeroBusca;
    const temporizador = window.setTimeout(async () => {
      setBuscandoCliente(true);
      setBuscaConcluida(false);
      try {
        const resposta = edicao
          ? await listarClientesEdicaoPedido(token, termo)
          : await listarClientes(token, termo, { limite: 20, somenteAtivos: true });
        if (buscaAtual.current !== numeroBusca) return;
        setResultadosCliente(resposta.dados || []);
        setBuscaConcluida(true);
        setListaAberta(true);
      } catch (falha) {
        if (buscaAtual.current === numeroBusca) setErro(falha.message);
      } finally {
        if (buscaAtual.current === numeroBusca) setBuscandoCliente(false);
      }
    }, 300);

    return () => window.clearTimeout(temporizador);
  }, [buscaCliente, cadastroRapido, clienteSelecionado, edicao, token]);

  function alterar(evento) {
    const { name, value } = evento.target;
    if (['chassi', 'servico_id', 'marca'].includes(name)) {
      setReaproveitamento(REAPROVEITAMENTO_INICIAL);
      setModoSenha('');
      setSenhaId('');
    }
    setFormulario(atual => {
      const proximo = { ...atual, [name]: name === 'chassi' ? value.toUpperCase() : value };
      if (name === 'senheiro' && value && !atual.marca.trim()) {
        const vinculos = vinculosSenheiros.filter(item => String(item.fornecedor_id) === value);
        const marcas = new Set(vinculos.map(item => String(item.marca || '').trim()));
        if (marcas.size === 1 && !marcas.has('')) proximo.marca = [...marcas][0];
      }
      if (name === 'servico_id') {
        proximo.senheiro = '';
        const servico = servicos.find(item => String(item.id) === String(value));
        if (!Number(servico?.exige_placa)) proximo.placa = '';
        if (servico?.categoria !== 'SENHA' && servico?.codigo !== 'GM_SENHA' && !Number(servico?.exige_chassi)) proximo.chassi = '';
      }
      return proximo;
    });
  }

  function alterarBuscaCliente(evento) {
    const valor = evento.target.value;
    setBuscaCliente(valor);
    setErro('');
    if (valor.trim().length < 3) {
      buscaAtual.current += 1;
      setResultadosCliente([]);
      setBuscaConcluida(false);
      setBuscandoCliente(false);
    }
  }

  function selecionarCliente(cliente) {
    setClienteSelecionado(cliente);
    setFormulario(atual => ({ ...atual, cliente_id: String(cliente.id) }));
    setBuscaCliente('');
    setResultadosCliente([]);
    setListaAberta(false);
    setCadastroRapido(false);
    setFicha(null);
    setErroCliente('');
    setClienteDuplicado(null);
  }

  function trocarCliente() {
    setClienteSelecionado(null);
    setFormulario(atual => ({ ...atual, cliente_id: '' }));
    setBuscaCliente('');
    setBuscaConcluida(false);
  }

  function abrirCadastroRapido() {
    setListaAberta(false);
    setFicha(null);
    setErroCliente('');
    setClienteDuplicado(null);
    setCadastroRapido(true);
  }

  async function abrirEdicaoCliente() {
    setCarregandoFicha(true);
    setErroCliente('');
    setClienteDuplicado(null);
    try {
      const resposta = await buscarFichaCliente(token, clienteSelecionado.id);
      setFicha(resposta.cliente);
      setCadastroRapido(true);
    } catch (falha) {
      setErroCliente(falha.message);
    } finally {
      setCarregandoFicha(false);
    }
  }

  function fecharFicha() {
    setCadastroRapido(false);
    setFicha(null);
    setErroCliente('');
  }

  async function salvarCliente(dados) {
    setSalvandoCliente(true);
    setErroCliente('');
    setClienteDuplicado(null);
    try {
      if (ficha) {
        const resposta = await atualizarDadosCliente(token, ficha.id, dados);
        selecionarCliente({ ...clienteSelecionado, ...resposta.cliente });
        return;
      }
      const resposta = await cadastrarCliente(token, dados);
      selecionarCliente(resposta.cliente || {
        ...dados,
        id: resposta.cliente_id,
        ativo: 1,
        vip_elegivel: 0
      });
    } catch (falha) {
      setErroCliente(falha.message);
      if (!ficha && falha.status === 409 && falha.dados?.cliente) {
        setClienteDuplicado(falha.dados.cliente);
      }
    } finally {
      setSalvandoCliente(false);
    }
  }

  async function enviar(evento) {
    evento.preventDefault();
    if (salvando || cadastroRapido || carregandoFicha || salvandoCliente) return;
    setErro('');

    if (pendenciaPedido) {
      setErro(pendenciaPedido);
      return;
    }

    setSalvando(true);
    try {
      const {
        comprador_nome,
        comprador_documento,
        comprador_telefone,
        comprador_email,
        pagador_nome,
        pagador_documento,
        pagador_telefone,
        pagador_email,
        forma_pagamento, senheiro,
        ...pedido
      } = formulario;
      pedido.campos_operacionais = { forma_pagamento, senheiro: pedidoDeSenha ? senheiroSelecionado : senheiro };
      if (senheiroSelecionado === 'REAPROVEITADA') {
        pedido.campos_operacionais.banco_senha_id = senhaEscolhida.id;
        pedido.campos_operacionais.justificativa_reaproveitamento = { confirmado: true };
      }
      if (comprarEmBanco) {
        pedido.campos_operacionais.comprar_com_senheiro = true;
        pedido.campos_operacionais.justificativa_reaproveitamento = reaproveitamento;
      }
      if (!compradorEhCliente) {
        pedido.comprador = {
          nome: comprador_nome,
          documento: comprador_documento,
          telefone: comprador_telefone,
          email: comprador_email
        };
      }
      pedido.pagador = clienteEhPagador ? { mesmo_cliente: true } : {
        nome: pagador_nome,
        documento: documentoPagadorLegado ? pagador_documento : cpfPagador,
        telefone: pagador_telefone,
        email: pagador_email
      };
      const resposta = edicao
        ? await editarPedido(token, edicao.pedido.id, pedido)
        : await criarPedido(token, pedido);
      aoCriado(resposta);
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setSalvando(false);
    }
  }

  function seletorOperacional(tipo, rotulo, obrigatorio = false) {
    return <label>{rotulo}
      <select name={tipo} value={tipo === 'senheiro' ? senheiroSelecionado : formulario[tipo]} onChange={alterar} required={obrigatorio}>
        <option value="">Selecione</option>
        {opcoesPedido.filter(item => item.tipo === tipo && (tipo !== 'senheiro' ||
          vinculosSenheiros.some(vinculo =>
            (String(vinculo.servico_id) === formulario.servico_id || (!comprarEmBanco && pedidoDeSenha && vinculo.categoria === 'SENHA')) &&
            Number(vinculo.fornecedor_id) === Number(item.id)))).map(item =>
          <option key={item.id} value={item.id}>{item.nome}</option>)}
      </select>
    </label>;
  }

  return (
    <div className="vault-overlay novo-pedido-overlay">
      {salvando && <ProgressoOperacao mensagem={edicao ? 'Salvando o pedido…' : 'Criando o pedido…'} />}
      <section className="vault-modal novo-pedido-modal" role="dialog" aria-modal="true" aria-labelledby="new-order-title">
        <header>
          <div>
            <h2 id="new-order-title">{edicao ? 'Editar pedido' : 'Novo pedido'}</h2>
            <div className="order-sku-preview">
              <strong>{edicao ? (edicao.pedido.sku ?? edicao.pedido.protocolo) : (proximoSku ?? 'Número automático')}</strong>
              {!edicao && <small>{proximoSku ? 'Número previsto' : 'Definido ao criar o pedido'}</small>}
            </div>
          </div>
          <button type="button" onClick={aoFechar} aria-label="Fechar"><X size={20} /></button>
        </header>

        <AvisoCopia aviso={avisoCopia} />
        <form autoComplete="off" onSubmit={enviar}>
          {erro && <div className="vault-error">{erro}</div>}
          {carregando ? <p>Carregando serviços...</p> : (
            <div className="vault-form-grid novo-pedido-form">
              <div className={`novo-pedido-principal${cadastroRapido ? ' cadastro-aberto' : ''}`}>
                <div className="client-search-field">
                  <div className="order-client-heading">
                    <span className="vault-field-label">Cliente</span>
                    {!cadastroRapido && <div className="order-client-actions">
                      {podeCadastrar && <button type="button" className="vault-primary"
                        disabled={carregandoFicha || salvando} onClick={abrirCadastroRapido}>
                        <Plus size={14} /> Cadastrar cliente
                      </button>}
                      {clienteSelecionado && podeEditar && <button type="button" className="vault-secondary"
                        disabled={carregandoFicha || salvando} onClick={abrirEdicaoCliente}>
                        <Pencil size={14} /> {carregandoFicha ? 'Carregando…' : 'Editar cadastro'}
                      </button>}
                    </div>}
                  </div>
                  {!cadastroRapido && erroCliente && <div className="vault-error" role="alert">{erroCliente}</div>}
                  {cadastroRapido ? (
                    <CadastroRapidoCliente
                      busca={buscaCliente}
                      ficha={ficha}
                      erro={erroCliente}
                      duplicado={clienteDuplicado}
                      salvando={salvandoCliente}
                      aoCancelar={fecharFicha}
                      aoSelecionarDuplicado={selecionarCliente}
                      aoSalvar={salvarCliente}
                    />
                  ) : clienteSelecionado ? (
                    <div className="selected-client">
                      <span><Check size={18} /></span>
                      <div>
                        <strong>{clienteSelecionado.nome}</strong>
                        {clienteSelecionado.nome_fantasia && <span>{clienteSelecionado.nome_fantasia}</span>}
                        <small>{identificacaoCliente(clienteSelecionado)}</small>
                      </div>
                      <button type="button" onClick={trocarCliente} disabled={carregandoFicha}>Trocar</button>
                    </div>
                  ) : (
                    <div
                      className="client-search-control"
                      onBlur={evento => {
                        if (!evento.currentTarget.contains(evento.relatedTarget)) {
                          setListaAberta(false);
                        }
                      }}
                    >
                      <div className="client-search-input">
                        <Search size={18} />
                        <input
                          autoFocus
                          aria-label="Buscar cliente"
                          value={buscaCliente}
                          onChange={alterarBuscaCliente}
                          onFocus={() => setListaAberta(true)}
                          placeholder="Nome, fantasia, telefone, WhatsApp, CPF ou CNPJ"
                          autoComplete="off"
                        />
                        {buscandoCliente && <small>Buscando...</small>}
                      </div>
                      {buscaCliente.trim().length > 0 && buscaCliente.trim().length < 3 && (
                        <small className="client-search-hint">Digite pelo menos 3 caracteres.</small>
                      )}

                      {listaAberta && buscaCliente.trim().length >= 3 && (
                        <div className="client-search-results">
                          {resultadosCliente.map(cliente => (
                            <button
                              type="button"
                              key={cliente.id}
                              onMouseDown={evento => evento.preventDefault()}
                              onClick={() => selecionarCliente(cliente)}
                            >
                              <div>
                                <strong>{cliente.nome}</strong>
                                <small>{cliente.nome_fantasia || cliente.telefone || cliente.whatsapp}</small>
                              </div>
                              <span>{identificacaoCliente(cliente)}</span>
                            </button>
                          ))}

                          {buscaConcluida && !buscandoCliente && resultadosCliente.length === 0 && (
                            <div className="client-not-found">
                              <strong>Cliente não encontrado</strong>
                              <small>Confira os dados digitados ou use o botão Cadastrar cliente.</small>
                            </div>
                          )}

                        </div>
                      )}
                    </div>
                  )}
                </div>

                {!cadastroRapido && <div className="novo-pedido-servico">
                  <label>
                    Serviço
                    <select name="servico_id" value={formulario.servico_id} onChange={alterar} required>
                      <option value="">Selecione o serviço</option>
                      {servicos.map(servico => {
                        const preco = precoParaCliente(servico, clienteSelecionado);
                        return <option key={servico.id} value={servico.id}>
                          {servico.nome} — {preco.tabela === 'VIP' ? 'VIP ' : ''}
                          {servico.moeda || 'BRL'} {preco.valor}
                        </option>;
                      })}
                    </select>
                  </label>

                  {seletorOperacional('forma_pagamento', 'Forma de pagamento')}
                  {erroOpcoes && <div className="wide vault-error" role="alert">{erroOpcoes}</div>}
                </div>}
              </div>
              {!cadastroRapido && <>
                {documentoClienteAusente && <div className="wide vault-error">
                  O cliente selecionado não possui CPF/CNPJ, obrigatório para este serviço.
                </div>}

                <fieldset className="novo-pedido-pagador">
                  <legend>O cliente é o pagador?</legend>
                  <div className="novo-pedido-pagador-opcoes">
                    <label><input type="radio" name="cliente_pagador" checked={clienteEhPagador}
                      onChange={() => setClienteEhPagador(true)} /> Sim</label>
                    <label><input type="radio" name="cliente_pagador" checked={!clienteEhPagador}
                      onChange={() => setClienteEhPagador(false)} /> Não</label>
                  </div>
                  {!clienteEhPagador && (
                    <div className="novo-pedido-pagador-campos">
                      <label>Nome do pagador
                        <span className="novo-pedido-campo-com-acoes">
                          <input name="pagador_nome" value={formulario.pagador_nome} onChange={alterar} required maxLength={180} />
                          <BotaoCopiar titulo="Copiar nome do pagador" texto={formulario.pagador_nome} aoCopiar={copiar} />
                          <button type="button" className="vault-copy" title="Colar nome do pagador"
                            aria-label="Colar nome do pagador" onClick={() => colarPagador('pagador_nome')}>
                            <ClipboardPaste size={16} aria-hidden="true" />
                          </button>
                        </span>
                      </label>
                      <label>{documentoPagadorLegado ? 'Documento do pagador' : 'CPF do pagador'}
                        <span className="novo-pedido-campo-com-acoes">
                          <input name="pagador_documento" value={formulario.pagador_documento} onChange={alterar}
                            inputMode="numeric" maxLength={18} required />
                          <BotaoCopiar titulo="Copiar CPF do pagador" texto={formulario.pagador_documento} aoCopiar={copiar} />
                          <button type="button" className="vault-copy" title="Colar CPF do pagador"
                            aria-label="Colar CPF do pagador" onClick={() => colarPagador('pagador_documento')}>
                            <ClipboardPaste size={16} aria-hidden="true" />
                          </button>
                        </span>
                      </label>
                    </div>
                  )}
                </fieldset>

                {servicoSelecionado && <section className="novo-pedido-veiculo" aria-labelledby="novo-pedido-veiculo">
                  <h3 id="novo-pedido-veiculo">Veículo</h3>
                  <div className="novo-pedido-veiculo-campos">
                    {exigeChassi && <label>
                      <span className="order-chassi-label">Chassi <span className={`order-chassi-count${servicoSelecionado.codigo === 'GM_SENHA' && comprimentoGmValido ? ' is-valid' : ''}`} aria-hidden="true">{chassi.length}</span></span>
                      <input name="chassi" aria-label="Chassi" value={formulario.chassi} onChange={alterar} minLength="8" maxLength="30" required />
                    </label>}
                    {divergenciaMarca && (
                      <small className="wide vault-error" role="alert">
                        {divergenciaMarca}
                      </small>
                    )}
                    {erroConsulta && <small className="wide vault-error" role="alert">A consulta ao banco falhou. {erroConsulta}</small>}
                    {Boolean(Number(servicoSelecionado.exige_placa)) && <label>Placa
                      <input name="placa" value={formulario.placa} onChange={alterar} maxLength={10}
                        autoComplete="off" required />
                    </label>}
                    <label>Marca<input name="marca" value={formulario.marca} onChange={alterar} /></label>
                    <label>Modelo<input name="modelo" value={formulario.modelo} onChange={alterar} /></label>
                    <label>Ano<input type="number" name="ano" value={formulario.ano} onChange={alterar} min="1900" max="2100" /></label>
                  </div>
                  {mostraEscolhaSenha && (
                    <EscolherOrigemSenha modo={modoSenha} aoEscolherModo={escolherModoSenha}
                      opcoes={opcoes} muitosResultados={muitosResultados} senhaId={senhaId} aoEscolherSenha={escolherSenha}
                      justificativa={reaproveitamento} aoJustificar={setReaproveitamento}
                      campoSenheiro={seletorOperacional('senheiro', 'Senheiro', true)}
                      podeEditarBanco={permissoes.some(item => item.codigo === 'BANCO_SENHAS' && Number(item.editar) === 1 && Number(item.aprovar) === 1)} />
                  )}
                  {chassiNoBanco && !emBanco && (
                    <p role="status">
                      <strong className="order-senha-em-banco">CHASSI JÁ CADASTRADO NO BANCO DE SENHAS.</strong>
                      {pedidoDeSenha && ' Senha indisponível para reaproveitamento.'}
                    </p>
                  )}
                  {!mostraEscolhaSenha && seletorOperacional('senheiro', pedidoDeSenha ? 'Senheiro *' : 'Senheiro', pedidoDeSenha)}
                </section>}
              </>}
            </div>
          )}

          {!cadastroRapido && <footer className="order-submit-footer">
            {pendenciaPedido && <small role="status" id="pedido-pendencia">{pendenciaPedido}</small>}
            <button type="button" className="vault-secondary" onClick={aoFechar}>Cancelar</button>
            <button type="submit" className="vault-primary"
              disabled={salvando || salvandoCliente || carregandoFicha || Boolean(pendenciaPedido)}
              aria-describedby={pendenciaPedido ? 'pedido-pendencia' : undefined}>
              {salvando ? 'Salvando...' : edicao ? 'Salvar alterações' : emBanco ? 'Prosseguir com a venda' : 'Criar pedido'}
            </button>
          </footer>}
        </form>
      </section>
    </div>
  );
}
