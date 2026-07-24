export interface WithRetryOptions {
  attempts?: number;
  delayMs?: number;
  shouldRetry?: (err: unknown) => boolean;
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  options: WithRetryOptions = {},
): Promise<T> {
  const { attempts = 3, delayMs = 500, shouldRetry = () => true } = options;
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      if (!shouldRetry(err)) throw err;
      lastError = err;
      if (i < attempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, delayMs * (i + 1)));
      }
    }
  }
  throw lastError;
}

/**
 * Race a promise against a timeout. Rejects with a labelled error if `promise`
 * does not settle within `ms`. The timer is always cleared so it never keeps the
 * process alive. Nota: al timeout la promise sottostante NON viene annullata (es.
 * una connessione IMAP resta aperta finché non viene GC'd) — accettabile alla scala
 * della demo. ponytail: aggiungere un AbortSignal se il leak conta.
 */
export function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Timeout (${ms}ms): ${label}`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer)) as Promise<T>;
}
