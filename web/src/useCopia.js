import { useEffect, useState } from 'react';

export function formatarCopia(campos) {
  return campos
    .filter(([, valor]) => valor != null && String(valor).trim() !== '')
    .map(([titulo, valor]) => `${titulo}: ${String(valor).trim().replace(/\s+/g, ' ')}`)
    .join('\n');
}

export function useCopia() {
  const [avisoCopia, setAvisoCopia] = useState(null);

  useEffect(() => {
    if (!avisoCopia) return undefined;
    const temporizador = window.setTimeout(() => setAvisoCopia(null), 3500);
    return () => window.clearTimeout(temporizador);
  }, [avisoCopia]);

  async function copiar(texto, compacto) {
    try {
      if (compacto && typeof ClipboardItem === 'function' && navigator.clipboard.write) {
        const bloco = document.createElement('div');
        for (const [indice, linha] of texto.split('\n').entries()) {
          if (indice > 0) bloco.append(document.createElement('br'));
          bloco.append(linha);
        }

        try {
          await navigator.clipboard.write([new ClipboardItem({
            'text/plain': new Blob([texto], { type: 'text/plain' }),
            'text/html': new Blob([bloco.outerHTML], { type: 'text/html' })
          })]);
        } catch {
          await navigator.clipboard.writeText(texto);
        }
      } else {
        await navigator.clipboard.writeText(texto);
      }
      setAvisoCopia({ mensagem: 'Copiado.' });
    } catch {
      setAvisoCopia({ mensagem: 'Não foi possível copiar. Verifique a permissão do navegador.', erro: true });
    }
  }

  return { avisoCopia, copiar };
}
