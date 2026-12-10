export const REQUEST_ID_HEADER = 'X-Request-Id';

let lastRequestId: string | undefined;

export function setLastRequestId(id: string | null | undefined): void {
  if (id) lastRequestId = id;
}

export function getLastRequestId(): string | undefined {
  return lastRequestId;
}

export function resetLastRequestId(): void {
  lastRequestId = undefined;
}
