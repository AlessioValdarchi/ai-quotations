import Link from "next/link";
import { revalidatePath } from "next/cache";
import { auth, signOut } from "../auth";
import { getDb } from "../lib/db";
import { listVisibleCaselle, listQueue, type Colonna, type QueueItem } from "../lib/dashboard-data";

// "Scansiona ora" (T5.5): trigger manuale di un giro completo. Il web NON esegue la pipeline in
// proprio — chiama l'endpoint interno del worker, che possiede il lock anti-sovrapposizione, così
// il giro on-demand e quello schedulato non si accavallano. Trigger autenticato (pagina protetta).
async function scansionaOra() {
  "use server";
  const session = await auth();
  if (!session?.user) return;
  const workerUrl = process.env.WORKER_INTERNAL_URL || "http://localhost:3001";
  try {
    await fetch(`${workerUrl}/scan`, { method: "POST", signal: AbortSignal.timeout(120_000) });
  } catch (err) {
    // Worker irraggiungibile o giro più lungo del timeout: la scansione prosegue lato worker,
    // qui aggiorniamo comunque la dashboard (le bozze appariranno appena pronte al refresh).
    console.error("Scansiona ora: worker non raggiungibile o timeout", err);
  }
  revalidatePath("/");
}

const COLONNE: { key: Colonna; label: string }[] = [
  { key: "ricevute", label: "Email ricevute" },
  { key: "pronti", label: "Pronti per la revisione" },
  { key: "approvati", label: "Approvati" },
  { key: "inviati", label: "Inviati" },
  { key: "da_verificare", label: "Da verificare" },
];

export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<{ casella?: string }>;
}) {
  const session = await auth();
  const user = session!.user;
  const db = getDb();
  const { casella } = await searchParams;
  const casellaId = casella ? Number(casella) : undefined;

  const caselle = await listVisibleCaselle(db, user);
  const queue = await listQueue(db, user, casellaId);

  const kpi = {
    ricevute: queue.length,
    pronti: queue.filter((q) => q.colonna === "pronti").length,
    approvati: queue.filter((q) => q.colonna === "approvati").length,
    inviati: queue.filter((q) => q.colonna === "inviati").length,
    daVerificare: queue.filter((q) => q.colonna === "da_verificare").length,
  };

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: "24px" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 700 }}>Preventivi</h1>
          <p style={{ color: "var(--text-muted)", marginTop: 2 }}>
            {user.name} · {user.ruolo}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <form action={scansionaOra}>
            <button className="btn" type="submit" title="Lancia subito un giro di controllo su tutte le caselle attive">Scansiona ora</button>
          </form>
          <Link className="btn" href="/cestino">Cestino</Link>
          {user.ruolo === "admin" ? (
            <Link className="btn" href="/admin">Amministrazione</Link>
          ) : null}
          <form action={async () => { "use server"; await signOut({ redirectTo: "/login" }); }}>
            <button className="btn" type="submit">Esci</button>
          </form>
        </div>
      </header>

      {caselle.length === 0 ? (
        <div className="card" style={{ padding: 32, textAlign: "center" }}>
          <p style={{ color: "var(--text-muted)" }}>
            Nessuna casella assegnata — chiedi a un amministratore.
          </p>
        </div>
      ) : (
        <>
          <nav style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
            <Link className="tab" href="/" aria-selected={casellaId === undefined}>Tutte le caselle</Link>
            {caselle.map((c) => (
              <Link key={c.id} className="tab" href={`/?casella=${c.id}`} aria-selected={casellaId === c.id}>
                {c.nome}
              </Link>
            ))}
          </nav>

          <section style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 12, marginBottom: 20 }}>
            <Kpi label="Email ricevute" value={kpi.ricevute} />
            <Kpi label="Pronti per la revisione" value={kpi.pronti} />
            <Kpi label="Approvati" value={kpi.approvati} />
            <Kpi label="Inviati" value={kpi.inviati} />
            <Kpi label="Da verificare" value={kpi.daVerificare} />
          </section>

          <section style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 12, alignItems: "start" }}>
            {COLONNE.map((col) => (
              <Column key={col.key} label={col.label} items={queue.filter((q) => q.colonna === col.key)} />
            ))}
          </section>
        </>
      )}
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: number }) {
  return (
    <div className="card" style={{ padding: 16 }}>
      <div style={{ fontSize: 30, fontWeight: 700, color: "var(--text-strong)" }}>{value}</div>
      <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{label}</div>
    </div>
  );
}

function Column({ label, items }: { label: string; items: QueueItem[] }) {
  return (
    <div className="card" style={{ padding: 12 }}>
      <h2 style={{ fontSize: 13, fontWeight: 600, color: "var(--text-muted)", marginBottom: 8 }}>
        {label} <span style={{ color: "var(--text-strong)" }}>{items.length}</span>
      </h2>
      {items.length === 0 ? (
        <p style={{ color: "var(--text-muted)", fontSize: 12, padding: "8px 4px" }}>Nessuna email qui.</p>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
          {items.map((it) => (
            <li key={it.emailId}>
              <Link
                href={`/email/${it.emailId}`}
                style={{
                  display: "block", padding: 10, borderRadius: 10, border: "1px solid var(--border)",
                  textDecoration: "none", color: "var(--text-body)", background: "var(--bg-subtle)",
                }}
              >
                <div style={{ fontWeight: 600, color: "var(--text-strong)", fontSize: 13 }}>{it.mittente}</div>
                <div style={{ fontSize: 12, color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {it.oggetto ?? "(nessun oggetto)"}
                </div>
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
                  {it.casellaNome}
                  {it.totale ? ` · € ${it.totale}` : ""}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
