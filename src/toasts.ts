// JupyterLab shows its messages in the bottom right corner, over the card.
export function stayAboveToasts(node: HTMLElement): { unsubscribe(): void } {
  const move = () => {
    const toasts = document.querySelector('.jp-toastContainer')?.getBoundingClientRect();
    const { right, bottom } = node.parentElement!.getBoundingClientRect();
    const covered = toasts && toasts.left < right ? Math.max(0, bottom - toasts.top) : 0;
    node.style.setProperty('--jp-Jupytour-covered', `${covered}px`);
  };
  const observer = new MutationObserver(move);
  observer.observe(document.body, { childList: true, subtree: true });
  return { unsubscribe: () => observer.disconnect() };
}
