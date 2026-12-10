import { useId, useLayoutEffect, useRef } from 'react';

export default function ProgressoOperacao({ mensagem, detalhes }) {
  const dialogo = useRef(null);
  const titulo = useId();

  useLayoutEffect(() => {
    const elemento = dialogo.current;
    elemento.showModal();
    return () => elemento.close();
  }, []);

  return (
    <dialog ref={dialogo} className="progresso-operacao operation-progress"
      aria-labelledby={titulo} onCancel={evento => evento.preventDefault()}>
      <strong id={titulo}>{mensagem}</strong>
      <progress aria-labelledby={titulo} />
      {detalhes && <small>{detalhes}</small>}
    </dialog>
  );
}
