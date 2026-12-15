import { useCallback, useEffect, useState } from 'react';
import { verificarDisponibilidadeSenha } from './api';

export default function useDisponibilidadeSenha(token, { servicoId, chassi, marca, habilitado }) {
  const [resultado, setResultado] = useState(null);
  const [versao, setVersao] = useState(0);
  const atualizarDisponibilidade = useCallback(() => setVersao(ultima => ultima + 1), []);
  const chave = habilitado ? JSON.stringify([servicoId, chassi, marca, versao]) : '';
  useEffect(() => {
    if (!chave) return undefined;

    const controlador = new AbortController();
    const atraso = window.setTimeout(async () => {
      try {
        const resposta = await verificarDisponibilidadeSenha(
          token, { servico_id: servicoId, chassi, marca }, controlador.signal
        );
        if (!controlador.signal.aborted) {
          setResultado({ chave, emBanco: resposta.disponivel === true, chassiNoBanco: resposta.chassi_no_banco === true, opcoes: resposta.opcoes || [], divergenciaMarca: resposta.divergencia_marca || '', muitosResultados: resposta.muitos_resultados === true, erroConsulta: '' });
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
    atualizarDisponibilidade,
    consultando: Boolean(chave && resultado?.chave !== chave),
    emBanco: Boolean(chave && resultado?.chave === chave && resultado.emBanco),
    chassiNoBanco: Boolean(chave && resultado?.chave === chave && resultado.chassiNoBanco),
    opcoes: chave && resultado?.chave === chave ? resultado.opcoes || [] : [],
    divergenciaMarca: chave && resultado?.chave === chave ? resultado.divergenciaMarca || '' : '',
    muitosResultados: Boolean(chave && resultado?.chave === chave && resultado.muitosResultados),
    erroConsulta: chave && resultado?.chave === chave ? resultado.erroConsulta : ''
  };
}
