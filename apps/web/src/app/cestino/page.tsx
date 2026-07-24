import Link from "next/link";
import { auth } from "../../auth";
import { getDb } from "../../lib/db";
import { listCestino } from "../../lib/dashboard-data";
import { ripristinaAction } from "./actions";

export default async function CestinoPage() {
  const session = await auth();
  const user = session!.user;
  const items = await listCestino(getDb(), { id: user.id, ruolo: user.ruolo });

  return (
    <div style={{ maxWidth: 900, margin: "0 auto", padding: 24 }}>
      <Link className="btn" href="/">← Coda</Link>
      <h1 style={{ fontSize: 28, fontWeight: 700, margin: "16px 0" }}>Cestino</h1>
      {items.length === 0 ? (
        <p style={{ color: "var(--text-muted)" }}>Nessun preventivo eliminato.</p>
      ) : (
        <div className="card" style={{ padding: 20 }}>
          <table>
            <thead>
              <tr>
                <th>Mittente</th>
                <th>Oggetto</th>
                <th>Casella</th>
                <th style={{ textAlign: "right" }}>Totale</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr key={it.preventivoId}>
                  <td>{it.mittente}</td>
                  <td>
                    <Link href={`/email/${it.emailId}`}>{it.oggetto ?? "—"}</Link>
                  </td>
                  <td>{it.casellaNome}</td>
                  <td style={{ textAlign: "right" }}>{it.totale ? `€ ${it.totale}` : "—"}</td>
                  <td style={{ textAlign: "right" }}>
                    <form action={ripristinaAction.bind(null, it.preventivoId)}>
                      <button className="btn btn-primary" type="submit">Ripristina</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
