let timer: number | undefined;

export function notify(message: string, duration = 3000) {
  const toast = document.getElementById('site-toast');
  if (!toast) return;
  window.clearTimeout(timer);
  toast.textContent = message;
  timer = window.setTimeout(() => {
    toast.textContent = '';
  }, duration);
}

export async function copyText(value: string, confirmation: string) {
  try {
    await navigator.clipboard.writeText(value);
    notify(confirmation);
  } catch {
    notify(
      'Couldn’t copy automatically. Select the text and copy it manually.',
      7000,
    );
  }
}
