import { Copy } from 'lucide-react';

export function BotaoCopiar({ titulo, texto, aoCopiar, compacto = false }) {
  if (texto == null || String(texto).trim() === '') return null;

  return (
    <button type="button" className="vault-copy" title={titulo} aria-label={titulo}
      onClick={() => aoCopiar(String(texto), compacto)}>
      <Copy size={14} aria-hidden="true" />
    </button>
  );
}

export function AvisoCopia({ aviso }) {
  if (!aviso) return null;

  return (
    <div className="vault-copy-notice" role={aviso.erro ? 'alert' : 'status'}>
      {aviso.mensagem}
    </div>
  );
}
