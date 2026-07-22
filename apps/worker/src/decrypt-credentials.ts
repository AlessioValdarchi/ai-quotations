// TEMPORANEO: nessuna cifratura reale implementata ancora (regola d'oro 4 rimandata a T5.x,
// quando esiste una dashboard admin per inserire caselle). Oggi `credenziali_cifrate` contiene
// la password IMAP in chiaro. Sostituire con decifratura AES-256-GCM reale quando arriva quella
// logica — questa funzione è il seam da rimpiazzare, il resto del poller non deve cambiare.
export function decryptCredentials(encrypted: string): string {
  return encrypted;
}
