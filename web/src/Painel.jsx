import { CadastrosAuxiliares } from './CamposPedido';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Atendimento from './Atendimento';
import Pedidos from './Pedidos';
import BancoSenhas from './BancoSenhas';
import ConsultaPlacas from './ConsultaPlacas';
import { CadastroUnificado } from './Cadastros';
import Financeiro from './Financeiro';
import Relatorios from './Relatorios';
import { Integracoes, Configuracoes } from './Administracao';
import OpenAILab from './OpenAILab';
import Auditoria from './Auditoria';
import Monitoramento from './Monitoramento';
import {
  buscarResumoNotificacoes,
  listarNotificacoes,
  marcarNotificacaoLida,
  marcarTodasNotificacoesLidas
} from './api';
import {
  Activity,
  Bell,
  BookKey,
  CarFront,
  ChevronRight,
  CircleDollarSign,
  FileChartColumn,
  Headphones,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircleMore,
  Plug,
  ScrollText,
  Settings,
  ShieldCheck,
  Truck,
  Wrench,
  X
} from 'lucide-react';

const MODULOS = [
  {
    codigo: 'DASHBOARD',
    nome: 'Dashboard',
    icone: LayoutDashboard
  },
  {
    codigo: 'ATENDIMENTO',
    nome: 'Atendimento',
    icone: Headphones
  },
  {
    codigo: 'PEDIDOS_SENHAS',
    nome: 'Pedido',
    icone: MessageCircleMore
  },
  {
    codigo: 'BANCO_SENHAS',
    nome: 'Banco de senhas',
    icone: BookKey
  },
  {
    codigo: 'CONSULTA_PLACAS',
    permissaoCodigo: 'PEDIDOS_SENHAS',
    nome: 'Consulta de placas',
    icone: CarFront
  },
  {
    codigo: 'FORNECEDORES',
    nome: 'Cadastro de Cliente e Fornecedor',
    icone: Truck
  },
  {
    codigo: 'CADASTRO_SERVICOS',
    permissaoCodigo: 'FORNECEDORES',
    nome: 'Cadastros auxiliares',
    icone: Wrench
  },
  {
    codigo: 'FINANCEIRO',
    nome: 'Financeiro',
    icone: CircleDollarSign
  },
  {
    codigo: 'RELATORIOS',
    nome: 'Relatórios',
    icone: FileChartColumn
  },
  {
    codigo: 'INTEGRACOES',
    nome: 'Integrações',
    icone: Plug
  },
  {
    codigo: 'CONFIGURACOES',
    nome: 'Configurações',
    icone: Settings
  },
  {
    codigo: 'AUDITORIA',
    permissaoCodigo: 'CONFIGURACOES',
    somenteAdministrador: true,
    nome: 'Auditoria',
    icone: ScrollText
  },
  {
    codigo: 'MONITORAMENTO',
    permissaoCodigo: 'CONFIGURACOES',
    somenteAdministrador: true,
    nome: 'Monitoramento',
    icone: Activity
  }
];

function iniciais(nome = '') {
  return nome
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(parte => parte[0])
    .join('')
    .toUpperCase() || 'MK';
}

function dataHoraCurta(valor) {
  if (!valor) return '';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(valor));
}

function CaixaNotificacoes({ resolverModulo, aoAbrirModulo }) {
  const token = useMemo(
    () => localStorage.getItem('central_mykey_token') || '',
    []
  );
  const [aberta, setAberta] = useState(false);
  const [resumo, setResumo] = useState({ nao_lidas: 0, criticas: 0 });
  const [itens, setItens] = useState([]);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');

  const carregarResumo = useCallback(async () => {
    try {
      setResumo(await buscarResumoNotificacoes(token));
    } catch {
      // O sino não deve interromper o restante da Central.
    }
  }, [token]);

  const carregarLista = useCallback(async () => {
    setCarregando(true);
    setErro('');
    try {
      const resposta = await listarNotificacoes(token, 30);
      setItens(resposta.dados || []);
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setCarregando(false);
    }
  }, [token]);

  useEffect(() => {
    const inicial = window.setTimeout(carregarResumo, 0);
    const intervalo = window.setInterval(carregarResumo, 60000);
    return () => {
      window.clearTimeout(inicial);
      window.clearInterval(intervalo);
    };
  }, [carregarResumo]);

  async function alternar() {
    const proximo = !aberta;
    setAberta(proximo);
    if (proximo) await carregarLista();
  }

  async function abrirItem(item) {
    try {
      if (!Number(item.lida)) {
        await marcarNotificacaoLida(token, item.id);
        setItens(lista => lista.map(atual =>
          atual.id === item.id ? { ...atual, lida: 1 } : atual
        ));
        await carregarResumo();
      }
      if (item.modulo && resolverModulo(item.modulo)) {
        aoAbrirModulo(item.modulo);
        setAberta(false);
      }
    } catch (falha) {
      setErro(falha.message);
    }
  }

  async function lerTodas() {
    setErro('');
    try {
      await marcarTodasNotificacoesLidas(token);
      setItens(lista => lista.map(item => ({ ...item, lida: 1 })));
      await carregarResumo();
    } catch (falha) {
      setErro(falha.message);
    }
  }

  return (
    <div className="notification-wrap">
      <button
        type="button"
        className="icon-button"
        aria-label="Notificações"
        aria-expanded={aberta}
        onClick={alternar}
      >
        <Bell size={20} />
        {Number(resumo.nao_lidas) > 0 && (
          <span className={Number(resumo.criticas) > 0
            ? 'notification-badge critical'
            : 'notification-badge'}>
            {Number(resumo.nao_lidas) > 99 ? '99+' : resumo.nao_lidas}
          </span>
        )}
      </button>

      {aberta && (
        <aside className="notification-panel" aria-label="Notificações internas">
          <header>
            <div>
              <strong>Notificações</strong>
              <span>{Number(resumo.nao_lidas)} não lidas</span>
            </div>
            <button type="button" onClick={lerTodas}>Marcar todas</button>
          </header>
          <div className="notification-list">
            {carregando && <p>Carregando...</p>}
            {!carregando && erro && <p className="notification-error">{erro}</p>}
            {!carregando && !erro && itens.length === 0 && (
              <p>Nenhuma pendência ativa.</p>
            )}
            {!carregando && itens.map(item => (
              <button
                type="button"
                key={item.id}
                className={`notification-item level-${item.nivel} ${Number(item.lida) ? 'read' : ''}`}
                onClick={() => abrirItem(item)}
              >
                <span className="notification-level" />
                <span>
                  <strong>{item.titulo}</strong>
                  <small>{item.mensagem}</small>
                  <time>{dataHoraCurta(item.atualizado_em)}</time>
                </span>
              </button>
            ))}
          </div>
        </aside>
      )}
    </div>
  );
}

function Dashboard({ usuario, modulos }) {
  const atalhos = modulos
    .filter(item => item.codigo !== 'DASHBOARD')
    .slice(0, 6);

  return (
    <div className="dashboard-content">
      <section className="welcome-banner">
        <div>
          <span className="eyebrow">Central MyKey</span>
          <h2>Olá, {usuario.nome?.split(' ')[0] || 'usuário'}!</h2>
          <p>
            Acompanhe a operação e acesse rapidamente os módulos
            disponíveis para o seu perfil.
          </p>
        </div>

        <div className="welcome-status">
          <ShieldCheck size={24} />
          <div>
            <strong>Sessão protegida</strong>
            <span>Perfil: {usuario.perfil}</span>
          </div>
        </div>
      </section>

      <section>
        <div className="section-title">
          <div>
            <span>ACESSO RÁPIDO</span>
            <h3>Módulos disponíveis</h3>
          </div>
          <p>{atalhos.length} acessos liberados para seu perfil</p>
        </div>

        <div className="module-grid">
          {atalhos.map(item => {
            const Icone = item.icone;

            return (
              <button
                type="button"
                className="module-card"
                key={item.codigo}
                onClick={item.aoSelecionar}
              >
                <span className="module-icon">
                  <Icone size={23} />
                </span>
                <span className="module-copy">
                  <strong>{item.nome}</strong>
                  <small>Acessar módulo</small>
                </span>
                <ChevronRight size={19} />
              </button>
            );
          })}
        </div>
      </section>

      <section className="operation-card">
        <div className="operation-icon">
          <MessageCircleMore size={25} />
        </div>
        <div>
          <span>INTEGRAÇÃO WHATSAPP</span>
          <h3>Backend preparado e validado</h3>
          <p>
            O recebimento, envio, anexos e status de entrega estão
            prontos para receber as credenciais oficiais da Meta.
          </p>
        </div>
        <div className="status-pill">
          <span />
          Aguardando Meta
        </div>
      </section>
    </div>
  );
}

export default function Painel({
  usuario,
  permissoes,
  aoSair,
  seletorTema
}) {
  const chaveModulo = `central_mykey_modulo:${usuario.id}`;
  const [moduloAtivo, setModuloAtivo] = useState(
    () => new URLSearchParams(window.location.search).get('modulo') || sessionStorage.getItem(chaveModulo) || 'DASHBOARD'
  );
  const [menuAberto, setMenuAberto] = useState(false);
  const [chaveCadastro, setChaveCadastro] = useState(0);
  const token = useMemo(
    () => localStorage.getItem('central_mykey_token') || '',
    []
  );

  const modulosPermitidos = useMemo(() => {
    const permitidos = new Set(
      permissoes
        .filter(permissao => Number(permissao.visualizar) === 1)
        .map(permissao => permissao.codigo)
    );

    return MODULOS
      .filter(item =>
        (permitidos.has(item.permissaoCodigo || item.codigo) ||
          (item.codigo === 'CONFIGURACOES' && permitidos.has('USUARIOS')) ||
          (item.codigo === 'FORNECEDORES' && permitidos.has('CLIENTES'))) &&
        (!item.somenteAdministrador || Number(usuario.perfil_id) === 1)
      )
      .map(item => ({
        ...item,
        aoSelecionar: () => {
          if (item.codigo === 'FORNECEDORES') {
            setChaveCadastro(chave => chave + 1);
          }
          setModuloAtivo(item.codigo);
          setMenuAberto(false);
        }
      }));
  }, [permissoes, usuario.perfil_id]);

  const atual =
    modulosPermitidos.find(item => item.codigo === moduloAtivo) ||
    modulosPermitidos[0];

  useEffect(() => {
    if (atual) sessionStorage.setItem(chaveModulo, atual.codigo);
    const url = new URL(window.location.href);
    if (url.searchParams.has('modulo')) {
      url.searchParams.delete('modulo');
      window.history.replaceState(window.history.state, '', url);
    }
  }, [atual, chaveModulo]);

  const IconeAtual = atual?.icone || LayoutDashboard;

  function resolverModulo(codigo) {
    if (['CLIENTES', 'FORNECEDORES'].includes(codigo)) {
      return permissoes.some(item => item.codigo === codigo && Number(item.visualizar) === 1)
        ? 'FORNECEDORES' : null;
    }
    return modulosPermitidos.some(item => item.codigo === codigo) ? codigo : null;
  }

  function abrirModulo(codigo) {
    const destino = resolverModulo(codigo);
    if (!destino) return;
    if (destino === 'FORNECEDORES') {
      setChaveCadastro(chave => chave + 1);
    }
    setModuloAtivo(destino);
    setMenuAberto(false);
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuAberto ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand">
          <div className="sidebar-logo">
            <img src="/logo-mykey.jpeg" alt="MyKey Soluções" />
          </div>
          <button
            type="button"
            className="close-menu"
            onClick={() => setMenuAberto(false)}
            aria-label="Fechar menu"
          >
            <X size={21} />
          </button>
        </div>

        <nav className="sidebar-nav">
          <span className="nav-label">MENU PRINCIPAL</span>

          {modulosPermitidos.map(item => {
            const Icone = item.icone;
            const ativo = atual?.codigo === item.codigo;

            return (
              <button
                type="button"
                key={item.codigo}
                className={`nav-item ${ativo ? 'nav-item-active' : ''}`}
                onClick={item.aoSelecionar}
              >
                <Icone size={20} />
                <span>{item.nomeMenu || item.nome}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-tools">
          {seletorTema}
          <CaixaNotificacoes
            resolverModulo={resolverModulo}
            aoAbrirModulo={abrirModulo}
          />
        </div>

        <div className="sidebar-user">
          <div className="user-avatar">{iniciais(usuario.nome)}</div>
          <div>
            <strong>{usuario.nome}</strong>
            <span>{usuario.perfil}</span>
          </div>
          <button type="button" onClick={aoSair} title="Sair">
            <LogOut size={18} />
          </button>
        </div>
      </aside>

      {menuAberto && (
        <button
          type="button"
          className="sidebar-overlay"
          onClick={() => setMenuAberto(false)}
          aria-label="Fechar menu"
        />
      )}

      <div className="main-area">
        <header className={atual?.codigo === 'DASHBOARD' ? 'topbar' : 'topbar topbar-menu-movel'}>
          <div className="topbar-title">
            <button
              type="button"
              className="open-menu"
              onClick={() => setMenuAberto(true)}
              aria-label="Abrir menu"
            >
              <Menu size={22} />
            </button>
            {atual?.codigo === 'DASHBOARD' && <>
              <span className="topbar-icon">
                <IconeAtual size={20} />
              </span>
              <div className="page-heading-copy">
                <h1>{atual?.nome || 'Central MyKey'}</h1>
                <p>Central de operação MyKey</p>
              </div>
            </>}
          </div>

        </header>

        <main className="page-content">
          {atual?.codigo === 'DASHBOARD' ? (
            <Dashboard
              usuario={usuario}
              modulos={modulosPermitidos}
            />
          ) : atual?.codigo === 'ATENDIMENTO' ? (
            <Atendimento
              usuario={usuario}
              permissoes={permissoes}
            />
          ) : atual?.codigo === 'PEDIDOS_SENHAS' ? (
            <Pedidos
              permissoes={permissoes}
            />
          ) : atual?.codigo === 'BANCO_SENHAS' ? (
            <BancoSenhas
              usuario={usuario}
              permissoes={permissoes}
            />
          ) : atual?.codigo === 'CONSULTA_PLACAS' ? (
            <ConsultaPlacas token={token} />
          ) : atual?.codigo === 'FORNECEDORES' ? (
            <CadastroUnificado
              key={chaveCadastro}
              permissoes={permissoes}
            />
          ) : atual?.codigo === 'CADASTRO_SERVICOS' ? (
            <CadastrosAuxiliares token={token} permissoes={permissoes} />
          ) : atual?.codigo === 'FINANCEIRO' ? (
            <Financeiro permissoes={permissoes} />
          ) : atual?.codigo === 'RELATORIOS' ? (
            <Relatorios />
          ) : atual?.codigo === 'INTEGRACOES' ? (
            <>
              <Integracoes permissoes={permissoes} />
              <OpenAILab permissoes={permissoes} />
            </>
          ) : atual?.codigo === 'CONFIGURACOES' ? (
            <Configuracoes permissoes={permissoes} />
          ) : atual?.codigo === 'AUDITORIA' ? (
            <Auditoria />
          ) : atual?.codigo === 'MONITORAMENTO' ? (
            <Monitoramento />
          ) : (
            <section className="module-placeholder">
              <div className="placeholder-icon">
                <IconeAtual size={30} />
              </div>
              <span>MÓDULO MYKEY</span>
              <h2>{atual?.nome}</h2>
              <p>
                A estrutura visual deste módulo será construída na
                próxima etapa e conectada à API já existente.
              </p>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
