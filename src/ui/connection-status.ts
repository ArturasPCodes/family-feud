import type { ConnectionStatus } from "../network/game-socket";

function getRequiredElement<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Required game element "${selector}" was not found.`);
  }
  return element;
}

const statusElement = getRequiredElement<HTMLElement>("#connection-status");
const labelElement = getRequiredElement<HTMLElement>("#connection-label");

const statusLabels: Record<ConnectionStatus, string> = {
  connecting: "CONNECTING...",
  connected: "LIVE",
  disconnected: "RECONNECTING...",
  error: "CONNECTION ERROR",
};

export function setConnectionStatus(status: ConnectionStatus, message?: string): void {
  statusElement.dataset.status = status;
  labelElement.textContent = message ?? statusLabels[status];
}
