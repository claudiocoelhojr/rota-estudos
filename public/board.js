import { BUCKETS, label } from './components.js';

export function connectBoard(root, move, announce, openTask) {
  let drag = null;
  let edgeFrame = 0;
  let ignoreClick = false;

  function column(id) {
    return root.querySelector(`[data-column="${CSS.escape(id)}"]`);
  }

  function cards(bucket) {
    return [...column(bucket).querySelectorAll('[data-card]')].filter(card => card.dataset.card !== drag.id);
  }

  function clearMarks() {
    for (const node of root.querySelectorAll('.drop-before,.drop-end,.is-dragging')) {
      node.classList.remove('drop-before', 'drop-end', 'is-dragging');
    }
  }

  function paint() {
    clearMarks();
    drag.handle.closest('[data-card]').classList.add('is-dragging');
    const target = cards(drag.bucket)[drag.position];
    if (target) target.classList.add('drop-before');
    else column(drag.bucket).classList.add('drop-end');
  }

  function destinationAt(x, y) {
    const target = document.elementFromPoint(x, y)?.closest('[data-column]');
    if (!target || !root.contains(target)) return false;
    const bucket = target.dataset.column;
    const destination = cards(bucket);
    const position = destination.findIndex(item => {
      const bounds = item.getBoundingClientRect();
      return y < bounds.top + bounds.height / 2;
    });
    drag.bucket = bucket;
    drag.position = position < 0 ? destination.length : position;
    paint();
    return true;
  }

  function scrollBoard() {
    if (!drag?.active) return;
    const grid = root.querySelector('.board-grid');
    const bounds = grid.getBoundingClientRect();
    if (drag.x < bounds.left + 40) grid.scrollLeft -= 9;
    else if (drag.x > bounds.right - 40) grid.scrollLeft += 9;
    destinationAt(drag.x, drag.y);
    edgeFrame = requestAnimationFrame(scrollBoard);
  }

  function start(handle, mode) {
    const card = handle.closest('[data-card]');
    const bucket = card.closest('[data-column]').dataset.column;
    drag = { handle, mode, id: card.dataset.card, bucket, position: [...card.parentElement.querySelectorAll('[data-card]')].indexOf(card) };
  }

  function reset() {
    if (!drag) return;
    drag.handle.removeAttribute('aria-pressed');
    clearMarks();
    cancelAnimationFrame(edgeFrame);
    drag = null;
  }

  function finish() {
    const { id, bucket, position } = drag;
    const before = cards(bucket)[position]?.dataset.card ?? null;
    reset();
    move(id, bucket, before);
  }

  root.addEventListener('pointerdown', event => {
    const handle = event.target.closest('[data-drag]');
    if (!handle || event.button !== 0) return;
    reset();
    start(handle, 'pointer');
    Object.assign(drag, { initialX: event.clientX, initialY: event.clientY, x: event.clientX, y: event.clientY });
    handle.setPointerCapture(event.pointerId);
  });

  root.addEventListener('pointermove', event => {
    if (drag?.mode !== 'pointer') return;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (!drag.active && Math.hypot(drag.x - drag.initialX, drag.y - drag.initialY) < 6) return;
    if (!drag.active) {
      drag.active = true;
      paint();
      edgeFrame = requestAnimationFrame(scrollBoard);
    }
    destinationAt(drag.x, drag.y);
  });

  root.addEventListener('pointerup', event => {
    if (drag?.mode !== 'pointer') return;
    if (!drag.active) return reset();
    ignoreClick = true;
    setTimeout(() => { ignoreClick = false; }, 0);
    if (destinationAt(event.clientX, event.clientY)) finish();
    else reset();
  });

  root.addEventListener('pointercancel', reset);
  root.addEventListener('click', event => {
    const handle = event.target.closest('[data-drag]');
    if (handle && !ignoreClick && event.detail !== 0) openTask(handle.dataset.drag);
  });

  root.addEventListener('keydown', event => {
    const handle = event.target.closest('[data-drag]');
    if (!handle) return;
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      if (drag?.mode === 'keyboard') return finish();
      start(handle, 'keyboard');
      handle.setAttribute('aria-pressed', 'true');
      paint();
      announce('Tarefa selecionada. Use as setas para mover e Enter para confirmar.');
      return;
    }
    if (drag?.mode !== 'keyboard') return;
    if (event.key === 'Escape' || event.key === 'Tab') {
      reset();
      announce('Movimento cancelado.');
      return;
    }
    const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 };
    if (!(event.key in steps)) return;
    event.preventDefault();
    const step = steps[event.key];
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const index = BUCKETS.findIndex(([id]) => id === drag.bucket);
      drag.bucket = BUCKETS[Math.max(0, Math.min(BUCKETS.length - 1, index + step))][0];
    } else drag.position += step;
    drag.position = Math.max(0, Math.min(cards(drag.bucket).length, drag.position));
    paint();
    column(drag.bucket).scrollIntoView({ block: 'nearest', inline: 'nearest' });
    announce(`${label(BUCKETS, drag.bucket)}, posição ${drag.position + 1}.`);
  });

  return reset;
}
