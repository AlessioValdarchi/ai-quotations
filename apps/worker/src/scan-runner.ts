export type ScanOutcome = "ran" | "busy";

/**
 * Lock globale anti-sovrapposizione (T5.5): garantisce che un solo giro di polling
 * sia in corso alla volta nel processo worker. Sia il tick schedulato (setInterval)
 * sia il trigger manuale "Scansiona ora" (HTTP /scan) passano dallo stesso runner,
 * così un giro lungo non fa partire il successivo in parallelo.
 * ponytail: lock in-memory monoprocesso — se un giorno il worker gira in più repliche
 * serve un advisory lock su Postgres.
 */
export function createScanRunner(): {
  runIfIdle: (fn: () => Promise<void>) => Promise<ScanOutcome>;
} {
  let running = false;
  return {
    async runIfIdle(fn) {
      if (running) return "busy";
      running = true;
      try {
        await fn();
        return "ran";
      } finally {
        running = false;
      }
    },
  };
}
