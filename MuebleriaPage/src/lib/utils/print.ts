// @page { margin: 0 } ya cede los 279.4 mm completos al elemento raíz con su propio padding; solo dejamos 2 mm de tolerancia contra redondeo
const LETTER_HEIGHT_PX = (279.4 - 2) * (96 / 25.4);

function applyPrintAutoFit(rootSelector: string): () => void {
  const elements = Array.from(document.querySelectorAll<HTMLElement>(rootSelector));
  const previousZooms = elements.map((el) => el.style.zoom);
  const unhiddenParents: HTMLElement[] = [];

  for (const el of elements) {
    const hiddenParent = el.closest<HTMLElement>('.hidden.print\\:block');
    if (el.offsetParent === null && hiddenParent) {
      hiddenParent.classList.remove('hidden');
      unhiddenParents.push(hiddenParent);
    } else if (el.offsetParent === null && !el.classList.contains('print:block')) {
      continue;
    }
    el.style.zoom = '1';
    const height = el.scrollHeight;
    if (height > LETTER_HEIGHT_PX && height <= LETTER_HEIGHT_PX * 1.45) {
      el.style.zoom = String(Math.max(0.68, Math.min(1, (LETTER_HEIGHT_PX - 12) / height)));
    }
  }

  return () => {
    elements.forEach((el, i) => {
      el.style.zoom = previousZooms[i] ?? '';
    });
    unhiddenParents.forEach((parent) => {
      parent.classList.add('hidden');
    });
  };
}

export function printCleanSheet(rootSelector = '.nova-print-root'): void {
  const restoreFit = applyPrintAutoFit(rootSelector);
  const previousTitle = document.title;

  document.title = ' ';
  document.body.classList.add('nova-printing-doc');
  const restore = () => {
    document.title = previousTitle;
    document.body.classList.remove('nova-printing-doc');
    restoreFit();
    window.removeEventListener('afterprint', restore);
  };
  window.addEventListener('afterprint', restore);

  const trigger = () => {
    if (typeof window.novaDesktop?.print === 'function') {
      void window.novaDesktop.print();
    } else {
      window.print();
    }
    window.setTimeout(restore, 1500);
  };

  void (document.fonts?.ready ?? Promise.resolve()).then(trigger);
}

/**
 * Exporta el documento HTML/SVG directamente en estructura vectorial PDF nativa (texto seleccionable, líneas y SVG),
 * sin capturas de pantalla ni rasterización de imagen.
 */
export async function exportStructuredPdf(
  suggestedName = 'documento-nova-furniture.pdf',
  rootSelector = '.nova-print-root'
): Promise<boolean> {
  if (typeof window.novaDesktop?.savePdf === 'function') {
    const restoreFit = applyPrintAutoFit(rootSelector);
    const previousTitle = document.title;
    document.title = suggestedName.replace(/\.pdf$/i, '');
    document.body.classList.add('nova-printing-doc');
    try {
      await (document.fonts?.ready ?? Promise.resolve());
      const res = await window.novaDesktop.savePdf(suggestedName);
      return Boolean(res?.ok);
    } finally {
      document.title = previousTitle;
      document.body.classList.remove('nova-printing-doc');
      restoreFit();
    }
  }
  printCleanSheet(rootSelector);
  return true;
}
