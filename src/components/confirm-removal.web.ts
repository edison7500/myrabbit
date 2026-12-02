import type { RemovalPrompt } from './confirm-removal';

export async function confirmRemoval({ title, message }: RemovalPrompt): Promise<boolean> {
  return window.confirm(`${title}\n\n${message}`);
}
