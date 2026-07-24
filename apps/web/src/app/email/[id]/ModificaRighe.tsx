"use client";

import { useState } from "react";
import {
  modificaRigaAction,
  sostituisciProdottoAction,
  aggiungiRigaAction,
  rimuoviRigaAction,
  rigeneraBozzaAction,
} from "./actions";

type Riga = {
  id: number;
  descrizione: string | null;
  quantita: string;
  scontoPercentuale: string;
  daVerificare: boolean;
};

type Prodotto = {
  id: number;
  codice: string;
  marca: string | null;
  modello: string | null;
  prezzoListino: string;
};

function CatalogoSearch({ onPick }: { onPick: (p: Prodotto) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Prodotto[]>([]);

  async function search(value: string) {
    setQ(value);
    if (value.trim().length < 2) {
      setResults([]);
      return;
    }
    const res = await fetch(`/api/catalogo?q=${encodeURIComponent(value)}`);
    setResults(res.ok ? await res.json() : []);
  }

  return (
    <div style={{ display: "grid", gap: 4 }}>
      <input
        value={q}
        onChange={(e) => search(e.target.value)}
        placeholder="Cerca prodotto (codice, marca, modello)…"
        style={{ padding: "6px 8px", border: "1px solid var(--border)", borderRadius: 8 }}
      />
      {results.length > 0 ? (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, maxHeight: 160, overflowY: "auto", border: "1px solid var(--border)", borderRadius: 8 }}>
          {results.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className="btn"
                style={{ width: "100%", textAlign: "left", border: "none", borderRadius: 0 }}
                onClick={() => {
                  onPick(p);
                  setQ("");
                  setResults([]);
                }}
              >
                {p.codice} · {[p.marca, p.modello].filter(Boolean).join(" ")} — € {p.prezzoListino}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function ModificaRighe({
  righe,
  preventivoId,
  emailId,
}: {
  righe: Riga[];
  preventivoId: number;
  emailId: number;
}) {
  const [swapFor, setSwapFor] = useState<number | null>(null);
  const [addQ, setAddQ] = useState(1);

  async function doSostituisci(rigaId: number, prodottoId: number) {
    const fd = new FormData();
    fd.set("rigaId", String(rigaId));
    fd.set("emailId", String(emailId));
    fd.set("prodottoId", String(prodottoId));
    await sostituisciProdottoAction(fd);
    setSwapFor(null);
  }

  async function doAggiungi(prodottoId: number) {
    const fd = new FormData();
    fd.set("preventivoId", String(preventivoId));
    fd.set("emailId", String(emailId));
    fd.set("prodottoId", String(prodottoId));
    fd.set("quantita", String(addQ));
    await aggiungiRigaAction(fd);
  }

  return (
    <div style={{ display: "grid", gap: 12, marginTop: 10 }}>
      {righe.map((r) => (
        <div key={r.id} style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 10, display: "grid", gap: 8 }}>
          <div style={{ fontSize: 13, fontWeight: 600 }}>
            {r.descrizione}
            {r.daVerificare ? <span className="badge badge-rose" style={{ marginLeft: 8 }}>da verificare</span> : null}
          </div>

          {!r.daVerificare ? (
            <form action={modificaRigaAction} style={{ display: "flex", gap: 6, alignItems: "end", flexWrap: "wrap" }}>
              <input type="hidden" name="rigaId" value={r.id} />
              <input type="hidden" name="emailId" value={emailId} />
              <label className="field">Qtà<input name="quantita" defaultValue={r.quantita} inputMode="numeric" style={{ width: 60 }} /></label>
              <label className="field">Sconto %<input name="sconto" defaultValue={r.scontoPercentuale} inputMode="numeric" style={{ width: 60 }} /></label>
              <label className="field">Motivazione<input name="motivazione" placeholder="se sconto > 0" style={{ width: 150 }} /></label>
              <button className="btn" type="submit">Ricalcola</button>
            </form>
          ) : null}

          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn" type="button" onClick={() => setSwapFor(swapFor === r.id ? null : r.id)}>
              {r.daVerificare ? "Assegna prodotto" : "Sostituisci prodotto"}
            </button>
            <button className="btn btn-danger" type="button" onClick={() => rimuoviRigaAction(r.id, emailId)}>Rimuovi riga</button>
          </div>
          {swapFor === r.id ? <CatalogoSearch onPick={(p) => doSostituisci(r.id, p.id)} /> : null}
        </div>
      ))}

      <div style={{ border: "1px dashed var(--border)", borderRadius: 10, padding: 10, display: "grid", gap: 8 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "end" }}>
          <strong style={{ fontSize: 13 }}>Aggiungi riga</strong>
          <label className="field">Qtà<input value={addQ} onChange={(e) => setAddQ(Number(e.target.value) || 1)} inputMode="numeric" style={{ width: 60 }} /></label>
        </div>
        <CatalogoSearch onPick={(p) => doAggiungi(p.id)} />
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button className="btn btn-primary" type="button" onClick={() => rigeneraBozzaAction(preventivoId, emailId)}>
          Rigenera PDF e bozza
        </button>
      </div>
    </div>
  );
}
