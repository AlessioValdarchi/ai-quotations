import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "../../../auth";
import { getDb } from "../../../lib/db";
import { getEmailDetail, ForbiddenCasella } from "../../../lib/dashboard-data";
import { approvaAction, eliminaAction } from "./actions";
import { ModificaRighe } from "./ModificaRighe";
import { InviaButton } from "./InviaButton";
import { EditCorpoRisposta } from "./EditCorpoRisposta";
import { DEFAULT_CORPO_RISPOSTA } from "../../../lib/compose-quote-email";

export default async function EmailDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await auth();
  const user = session!.user;

  let detail;
  try {
    detail = await getEmailDetail(getDb(), { id: user.id, ruolo: user.ruolo }, Number(id));
  } catch (e) {
    if (e instanceof ForbiddenCasella) redirect("/");
    throw e;
  }
  if (!detail) notFound();

  const { email, preventivo, righe, allegati } = detail;
  const hasDaVerificare = righe.some((r) => r.daVerificare);
  const approvabile = preventivo?.stato === "bozza" && !hasDaVerificare;

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: 24 }}>
      <Link href="/" className="btn" style={{ marginBottom: 16, display: "inline-block" }}>← Coda</Link>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, alignItems: "start" }}>
        {/* Sinistra: email originale */}
        <div className="card" style={{ padding: 20 }}>
          <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 12 }}>Email originale</h2>
          <dl style={{ margin: 0, display: "grid", gap: 8, fontSize: 14 }}>
            <Row label="Mittente" value={email.mittente} />
            <Row label="Oggetto" value={email.oggetto ?? "—"} />
            <Row label="Casella" value={email.casellaNome} />
            <Row label="Classificazione" value={email.classificazione ?? "—"} />
            <Row label="Ricevuta" value={new Date(email.dataRicezione).toLocaleString("it-IT")} />
          </dl>
          <div style={{ marginTop: 12, padding: 12, background: "var(--bg-subtle)", borderRadius: 10, whiteSpace: "pre-wrap", fontSize: 14 }}>
            {email.corpo ?? "(nessun corpo)"}
          </div>
          {allegati.length > 0 ? (
            <div style={{ marginTop: 12, fontSize: 13, display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              <span style={{ color: "var(--text-muted)" }}>Allegati:</span>
              {allegati.map((a) => (
                // Download dal content store via route autenticata e filtrata per RBAC.
                <a key={a.id} href={`/api/allegati/${a.id}`} className="badge badge-violet" style={{ textDecoration: "none" }}>
                  {a.filename ?? `#${a.id}`}
                </a>
              ))}
            </div>
          ) : null}
        </div>

        {/* Destra: preventivo generato */}
        <div className="card" style={{ padding: 20 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h2 style={{ fontSize: 16, fontWeight: 600 }}>Preventivo generato</h2>
            {preventivo ? <StatoBadge stato={preventivo.stato} /> : <span className="badge badge-amber">nessun preventivo</span>}
          </div>

          {!preventivo ? (
            <p style={{ color: "var(--text-muted)" }}>Nessun preventivo per questa email.</p>
          ) : (
            <>
              <table>
                <thead>
                  <tr><th>Prodotto</th><th>Qtà</th><th>Sconto</th><th style={{ textAlign: "right" }}>Imponibile</th></tr>
                </thead>
                <tbody>
                  {righe.map((r) => (
                    <tr key={r.id}>
                      <td>
                        {r.descrizione ?? `Prodotto #${r.prodottoId}`}
                        {r.daVerificare ? (
                          <div style={{ color: "var(--rose-fg)", fontSize: 12 }}>
                            Da verificare{r.motivoVerifica ? ` — ${r.motivoVerifica}` : ""}
                          </div>
                        ) : null}
                      </td>
                      <td>{r.quantita}</td>
                      <td>{r.daVerificare ? "—" : `${r.scontoPercentuale}%`}</td>
                      <td style={{ textAlign: "right" }}>
                        {r.daVerificare || r.imponibile == null ? (
                          <span className="badge badge-rose">da verificare</span>
                        ) : (
                          `€ ${r.imponibile}`
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style={{ textAlign: "right", fontWeight: 700, marginTop: 8 }}>
                Totale: {preventivo.totale ? `€ ${preventivo.totale}` : "—"}
              </div>

              {/* Testo risposta: prosa editabile (i prezzi restano dal DB, regola d'oro 1) */}
              <div style={{ marginTop: 16 }}>
                <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>Testo risposta</h3>
                <EditCorpoRisposta
                  preventivoId={preventivo.id}
                  emailId={email.id}
                  corpo={preventivo.corpoRisposta ?? DEFAULT_CORPO_RISPOSTA}
                  readOnly={preventivo.stato === "inviato"}
                />
              </div>

              {/* Modifica righe (ricalcolo deterministico T3.3) */}
              {preventivo.stato === "bozza" ? (
                <details style={{ marginTop: 12 }}>
                  <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: 14 }}>Modifica righe</summary>
                  <ModificaRighe
                    preventivoId={preventivo.id}
                    emailId={email.id}
                    righe={righe.map((r) => ({
                      id: r.id,
                      descrizione: r.descrizione,
                      quantita: r.quantita,
                      scontoPercentuale: r.scontoPercentuale,
                      daVerificare: r.daVerificare,
                    }))}
                  />
                </details>
              ) : null}

              {/* Azioni */}
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 16 }}>
                {preventivo.stato === "inviato" ? null : (
                  <>
                    <InviaButton
                      preventivoId={preventivo.id}
                      emailId={email.id}
                      destinatario={email.mittente}
                      disabled={preventivo.stato !== "approvato" || hasDaVerificare}
                      disabledReason={hasDaVerificare ? "Righe da verificare: non inviabile" : "Solo un preventivo approvato è inviabile"}
                    />
                    {preventivo.stato !== "eliminato" ? (
                      <form action={eliminaAction.bind(null, preventivo.id)}>
                        <button className="btn btn-danger" type="submit">Elimina</button>
                      </form>
                    ) : null}
                    <form action={approvaAction.bind(null, preventivo.id, email.id)}>
                      <button className="btn btn-primary" type="submit" disabled={!approvabile}
                        title={hasDaVerificare ? "Righe da verificare: non approvabile" : undefined}>
                        Approva
                      </button>
                    </form>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", gap: 8 }}>
      <dt style={{ color: "var(--text-muted)", minWidth: 110 }}>{label}</dt>
      <dd style={{ margin: 0, color: "var(--text-strong)" }}>{value}</dd>
    </div>
  );
}

function StatoBadge({ stato }: { stato: "bozza" | "approvato" | "eliminato" | "inviato" }) {
  const map = {
    bozza: ["badge-amber", "Bozza"],
    approvato: ["badge-violet", "Approvato"],
    eliminato: ["badge-rose", "Eliminato"],
    inviato: ["badge-green", "Inviato"],
  } as const;
  const [cls, label] = map[stato];
  return <span className={`badge ${cls}`}>{label}</span>;
}
