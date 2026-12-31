const LETTER_HEIGHT_PX = (279.4 - 16) * (96 / 25.4);

export function printCleanSheet(rootSelector = '.nova-print-root'): void {
  const elements = Array.from(document.querySelectorAll<HTMLElement>(rootSelector));
  const previousZooms = elements.map((el) => el.style.zoom);
  const previousTitle = document.title;

  for (const el of elements) {
    if (el.offsetParent === null && !el.classList.contains('print:block')) continue;
    el.style.zoom = '1';
    const height = el.scrollHeight;
    if (height > LETTER_HEIGHT_PX && height <= LETTER_HEIGHT_PX * 1.7) {
      el.style.zoom = String(Math.max(0.58, Math.min(1, (LETTER_HEIGHT_PX - 12) / height)));
    }
  }

  document.title = ' ';
  const restore = () => {
    document.title = previousTitle;
    elements.forEach((el, i) => {
      el.style.zoom = previousZooms[i] ?? '';
    });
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
