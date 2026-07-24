"use client";

import { useState, useTransition } from "react";
import { inviaAction } from "./actions";

// Bottone Invia con conferma esplicita (destinatario in chiaro) — l'invio è l'unica azione
// irreversibile. Attivo solo se il preventivo è approvato e senza righe da verificare.
export function InviaButton({
  preventivoId,
  emailId,
  destinatario,
  disabled,
  disabledReason,
}: {
  preventivoId: number;
  emailId: number;
  destinatario: string;
  disabled: boolean;
  disabledReason?: string;
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      {msg ? <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{msg}</span> : null}
      <button
        className="btn btn-primary"
        type="button"
        disabled={disabled || pending}
        title={disabled ? disabledReason : "Invia il preventivo al cliente"}
        onClick={() => {
          const ok = window.confirm(
            `Inviare il preventivo a ${destinatario}?\n\nVerrà allegato il PDF del preventivo.\nL'invio è un'azione irreversibile.`,
          );
          if (!ok) return;
          start(async () => setMsg(await inviaAction(preventivoId, emailId)));
        }}
      >
        {pending ? "Invio…" : "Invia"}
      </button>
    </div>
  );
}
