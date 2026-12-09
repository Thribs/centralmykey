import { useEffect, useState } from 'react';
import { verificarDisponibilidadeSenha } from './api';

export default function useDisponibilidadeSenha(token, { servicoId, chassi, marca, habilitado }) {
  const [resultado, setResultado] = useState(null);
  const chave = habilitado ? JSON.stringify([servicoId, chassi, marca]) : '';
  useEffect(() => {
    if (!chave) return undefined;

    const controlador = new AbortController();
    const atraso = window.setTimeout(async () => {
      try {
        const resposta = await verificarDisponibilidadeSenha(
          token, { servico_id: servicoId, chassi, marca }, controlador.signal
        );
        if (!controlador.signal.aborted) {
          setResultado({ chave, emBanco: resposta.disponivel === true, erroConsulta: '' });
        }
      } catch (erro) {
        if (!controlador.signal.aborted) setResultado({ chave, emBanco: false, erroConsulta: erro.message });
      }
    }, 350);

    return () => {
      window.clearTimeout(atraso);
      controlador.abort();
    };
  }, [token, chave, servicoId, chassi, marca]);

  return {
    consultando: Boolean(chave && resultado?.chave !== chave),
    emBanco: Boolean(chave && resultado?.chave === chave && resultado.emBanco),
    erroConsulta: chave && resultado?.chave === chave ? resultado.erroConsulta : ''
  };
}
