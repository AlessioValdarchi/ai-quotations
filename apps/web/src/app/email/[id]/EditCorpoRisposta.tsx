"use client";

import { useActionState } from "react";
import { updateCorpoRispostaAction } from "./actions";

// Testo di accompagnamento (prosa) del preventivo, editabile dall'operatore. I prezzi NON stanno qui:
// righe+totale sono generati dal DB e appesi in automatico all'invio (regola d'oro 1). Read-only quando
// il preventivo è già inviato (mostra ciò che è partito).
export function EditCorpoRisposta({
  preventivoId,
  emailId,
  corpo,
  readOnly,
}: {
  preventivoId: number;
  emailId: number;
  corpo: string;
  readOnly: boolean;
}) {
  const [msg, formAction, pending] = useActionState(
    async (_prev: string, formData: FormData) => updateCorpoRispostaAction(formData),
    "",
  );

  if (readOnly) {
    return (
      <pre
        style={{
          whiteSpace: "pre-wrap",
          fontFamily: "inherit",
          fontSize: 14,
          margin: 0,
          padding: 12,
          background: "var(--bg-subtle)",
          borderRadius: 10,
        }}
      >
        {corpo}
      </pre>
    );
  }

  return (
    <form action={formAction} style={{ display: "grid", gap: 8 }}>
      <input type="hidden" name="preventivoId" value={preventivoId} />
      <input type="hidden" name="emailId" value={emailId} />
      <textarea
        name="corpo"
        defaultValue={corpo}
        rows={7}
        style={{
          width: "100%",
          fontFamily: "inherit",
          fontSize: 14,
          padding: 12,
          borderRadius: 10,
          border: "1px solid var(--border)",
          resize: "vertical",
        }}
      />
      <div style={{ color: "var(--text-muted)", fontSize: 12 }}>
        Solo il testo di accompagnamento: righe e totale vengono aggiunti in automatico dal preventivo.
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", justifyContent: "flex-end" }}>
        {msg ? <span style={{ fontSize: 13, color: "var(--text-muted)" }}>{msg}</span> : null}
        <button className="btn" type="submit" disabled={pending}>
          {pending ? "Salvo…" : "Salva testo"}
        </button>
      </div>
    </form>
  );
}
