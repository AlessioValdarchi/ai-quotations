"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { CasellaAdminView, UtenteView } from "@ai-quotations/shared/caselle";

type Assegnazione = { utenteId: number; casellaId: number };

async function api(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error ?? `Errore ${res.status}`);
  }
  return res.json().catch(() => ({}));
}

function StatoBadge({ stato }: { stato: CasellaAdminView["stato"] }) {
  const map = {
    attiva: ["badge-green", "Attiva"],
    sospesa: ["badge-amber", "Sospesa"],
    errore: ["badge-rose", "Errore"],
  } as const;
  const [cls, label] = map[stato];
  return <span className={`badge ${cls}`}>{label}</span>;
}

export function AdminClient({
  caselle,
  utenti,
  assegnazioni,
}: {
  caselle: CasellaAdminView[];
  utenti: UtenteView[];
  assegnazioni: Assegnazione[];
}) {
  const [tab, setTab] = useState<"caselle" | "utenti">("caselle");

  return (
    <main style={{ maxWidth: 1000, margin: "0 auto", padding: "32px 24px" }}>
      <header style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 28, fontWeight: 700 }}>Amministrazione</h1>
        <p style={{ color: "var(--text-muted)", marginTop: 4 }}>
          Caselle email, credenziali e assegnazioni operatori.
        </p>
      </header>

      <div role="tablist" style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <button
          role="tab"
          aria-selected={tab === "caselle"}
          className="tab"
          onClick={() => setTab("caselle")}
        >
          Caselle email
        </button>
        <button
          role="tab"
          aria-selected={tab === "utenti"}
          className="tab"
          onClick={() => setTab("utenti")}
        >
          Utenti
        </button>
      </div>

      {tab === "caselle" ? (
        <CaselleTab caselle={caselle} />
      ) : (
        <UtentiTab utenti={utenti} caselle={caselle} assegnazioni={assegnazioni} />
      )}
    </main>
  );
}

function CaselleTab({ caselle }: { caselle: CasellaAdminView[] }) {
  const [editing, setEditing] = useState<CasellaAdminView | "new" | null>(null);
  const router = useRouter();

  async function onDelete(c: CasellaAdminView) {
    if (!confirm(`Eliminare la casella "${c.nome}"?`)) return;
    await api(`/api/admin/caselle/${c.id}`, "DELETE");
    router.refresh();
  }

  if (editing) {
    return (
      <CasellaForm
        casella={editing === "new" ? null : editing}
        onDone={() => {
          setEditing(null);
          router.refresh();
        }}
        onCancel={() => setEditing(null)}
      />
    );
  }

  return (
    <div className="card" style={{ padding: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <h2 style={{ fontSize: 16, fontWeight: 600 }}>Caselle configurate</h2>
        <button className="btn btn-primary" onClick={() => setEditing("new")}>
          Aggiungi casella email
        </button>
      </div>

      {caselle.length === 0 ? (
        <p style={{ color: "var(--text-muted)" }}>Nessuna casella configurata.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Nome</th>
              <th>Indirizzo</th>
              <th>Stato</th>
              <th>Ultimo controllo</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {caselle.map((c) => (
              <tr key={c.id}>
                <td style={{ fontWeight: 600, color: "var(--text-strong)" }}>{c.nome}</td>
                <td>{c.indirizzo}</td>
                <td>
                  <StatoBadge stato={c.stato} />
                  {c.stato === "errore" && c.ultimoErrore ? (
                    <div style={{ color: "var(--rose-fg)", fontSize: 12, marginTop: 4 }}>
                      {c.ultimoErrore}
                    </div>
                  ) : null}
                </td>
                <td style={{ color: "var(--text-muted)", fontSize: 12 }}>
                  {c.ultimoPollAt ? new Date(c.ultimoPollAt).toLocaleString("it-IT") : "mai"}
                </td>
                <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                  <button className="btn" onClick={() => setEditing(c)}>Modifica</button>{" "}
                  <button className="btn btn-danger" onClick={() => onDelete(c)} aria-label={`Elimina ${c.nome}`}>
                    Elimina
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

type FormState = {
  nome: string;
  provider: "imap" | "gmail" | "microsoft";
  indirizzo: string;
  host: string;
  port: string;
  secure: boolean;
  cartella: string;
  cartellaDrafts: string;
  cartellaInviati: string;
  lookbackDays: string;
  whitelist: string;
  credenzialeLettura: string;
  oauthClientId: string;
  oauthClientSecret: string;
  oauthRefreshToken: string;
  oauthTenantId: string;
  smtpHost: string;
  smtpPort: string;
  smtpSecure: boolean;
  smtpUser: string;
  credenzialeInvio: string;
  attiva: boolean;
};

function initialForm(c: CasellaAdminView | null): FormState {
  return {
    nome: c?.nome ?? "",
    provider: c?.provider ?? "imap",
    indirizzo: c?.indirizzo ?? "",
    host: c?.host ?? "",
    port: c?.port != null ? String(c.port) : "993",
    secure: c?.secure ?? true,
    cartella: c?.cartella ?? "INBOX",
    cartellaDrafts: c?.cartellaDrafts ?? "Drafts",
    cartellaInviati: c?.cartellaInviati ?? "Sent",
    lookbackDays: c?.lookbackDays != null ? String(c.lookbackDays) : "2",
    whitelist: c?.whitelistMittenti?.join(", ") ?? "",
    credenzialeLettura: "",
    oauthClientId: "",
    oauthClientSecret: "",
    oauthRefreshToken: "",
    oauthTenantId: "",
    smtpHost: c?.smtpHost ?? "",
    smtpPort: c?.smtpPort != null ? String(c.smtpPort) : "465",
    smtpSecure: c?.smtpSecure ?? true,
    smtpUser: c?.smtpUser ?? "",
    credenzialeInvio: "",
    attiva: c?.attiva ?? true,
  };
}

function toBody(f: FormState, includeCreds: { lettura: boolean; invio: boolean }) {
  const body: Record<string, unknown> = {
    nome: f.nome,
    provider: f.provider,
    indirizzo: f.indirizzo,
    host: f.host || null,
    port: f.port ? Number(f.port) : null,
    secure: f.secure,
    cartella: f.cartella,
    cartellaDrafts: f.cartellaDrafts,
    cartellaInviati: f.cartellaInviati,
    lookbackDays: Number(f.lookbackDays),
    whitelistMittenti: f.whitelist
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    smtpHost: f.smtpHost || null,
    smtpPort: f.smtpPort ? Number(f.smtpPort) : null,
    smtpSecure: f.smtpSecure,
    smtpUser: f.smtpUser || null,
    attiva: f.attiva,
  };
  if (includeCreds.lettura) {
    if (f.provider === "gmail" || f.provider === "microsoft") {
      // Il form invia i campi OAuth insieme: il service li tratta come una sola credenziale
      // (JSON cifrato), "mantieni-se-vuoto" scatta su oauthRefreshToken. microsoft aggiunge tenantId.
      if (f.oauthRefreshToken) {
        body.oauthClientId = f.oauthClientId;
        body.oauthClientSecret = f.oauthClientSecret;
        body.oauthRefreshToken = f.oauthRefreshToken;
        if (f.provider === "microsoft") body.oauthTenantId = f.oauthTenantId;
      }
    } else if (f.credenzialeLettura) {
      body.credenzialeLettura = f.credenzialeLettura;
    }
  }
  if (includeCreds.invio && f.credenzialeInvio) body.credenzialeInvio = f.credenzialeInvio;
  return body;
}

function CasellaForm({
  casella,
  onDone,
  onCancel,
}: {
  casella: CasellaAdminView | null;
  onDone: () => void;
  onCancel: () => void;
}) {
  const isNew = casella === null;
  const [f, setF] = useState<FormState>(() => initialForm(casella));
  // In modifica le credenziali salvate non si rileggono: campo mascherato finché non si sostituisce.
  const [replaceLettura, setReplaceLettura] = useState(isNew);
  const [replaceInvio, setReplaceInvio] = useState(isNew);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<null | {
    read: { ok: boolean; error?: string };
    send: { ok: boolean; error?: string };
  }>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setF((prev) => ({ ...prev, [k]: v }));

  async function onTest() {
    setTesting(true);
    setError(null);
    setTestResult(null);
    try {
      const result = await api("/api/admin/caselle/test-connection", "POST", {
        provider: f.provider,
        indirizzo: f.indirizzo,
        host: f.host || null,
        port: f.port ? Number(f.port) : null,
        secure: f.secure,
        cartella: f.cartella,
        credenzialeLettura: f.credenzialeLettura,
        oauthClientId: f.oauthClientId,
        oauthClientSecret: f.oauthClientSecret,
        oauthRefreshToken: f.oauthRefreshToken,
        oauthTenantId: f.oauthTenantId,
        smtpHost: f.smtpHost || null,
        smtpPort: f.smtpPort ? Number(f.smtpPort) : null,
        smtpSecure: f.smtpSecure,
        smtpUser: f.smtpUser || null,
        credenzialeInvio: f.credenzialeInvio,
      });
      setTestResult(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore test");
    } finally {
      setTesting(false);
    }
  }

  async function onSave() {
    setSaving(true);
    setError(null);
    try {
      const body = toBody(f, { lettura: replaceLettura, invio: replaceInvio });
      if (isNew) {
        await api("/api/admin/caselle", "POST", body);
      } else {
        await api(`/api/admin/caselle/${casella!.id}`, "PATCH", body);
      }
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore salvataggio");
      setSaving(false);
    }
  }

  const grid3 = { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 } as const;

  return (
    <div className="card" style={{ padding: 20, display: "grid", gap: 16 }}>
      <h2 style={{ fontSize: 16, fontWeight: 600 }}>
        {isNew ? "Aggiungi casella email" : `Modifica "${casella!.nome}"`}
      </h2>

      <section style={grid3}>
        <label className="field">
          Nome
          <input value={f.nome} onChange={(e) => set("nome", e.target.value)} />
        </label>
        <label className="field">
          Provider
          <select
            value={f.provider}
            onChange={(e) => {
              set("provider", e.target.value as FormState["provider"]);
              // In modifica, cambiare provider invalida le credenziali salvate (blob del vecchio
              // provider): forza il reinserimento (il server lo impone comunque, vedi service.ts).
              if (!isNew) {
                setReplaceLettura(true);
                setReplaceInvio(true);
              }
            }}
          >
            <option value="imap">IMAP</option>
            <option value="gmail">Gmail</option>
            <option value="microsoft">Outlook</option>
          </select>
        </label>
        <label className="field">
          Indirizzo
          <input value={f.indirizzo} onChange={(e) => set("indirizzo", e.target.value)} />
        </label>
      </section>

      {f.provider === "gmail" || f.provider === "microsoft" ? (
        <fieldset style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 16, margin: 0 }}>
          <legend style={{ padding: "0 8px", color: "var(--text-muted)", fontSize: 12, fontWeight: 600 }}>
            Credenziali OAuth ({f.provider === "gmail" ? "Gmail" : "Outlook"})
          </legend>
          <p style={{ color: "var(--text-muted)", fontSize: 12, marginTop: 0 }}>
            {f.provider === "gmail" ? "Gmail" : "Outlook"} legge e invia con lo stesso client OAuth: nessun host/porta/SMTP da configurare.
          </p>
          <OAuthCredentialFields
            f={f}
            set={set}
            replace={replaceLettura}
            setReplace={setReplaceLettura}
            isNew={isNew}
            showTenant={f.provider === "microsoft"}
          />
        </fieldset>
      ) : (
        <>
          <fieldset style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 16, margin: 0 }}>
            <legend style={{ padding: "0 8px", color: "var(--text-muted)", fontSize: 12, fontWeight: 600 }}>
              Lettura (IMAP)
            </legend>
            <div style={grid3}>
              <label className="field">
                Host
                <input value={f.host} onChange={(e) => set("host", e.target.value)} />
              </label>
              <label className="field">
                Porta
                <input value={f.port} onChange={(e) => set("port", e.target.value)} inputMode="numeric" />
              </label>
              <label className="field" style={{ alignSelf: "end" }}>
                <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <input type="checkbox" checked={f.secure} onChange={(e) => set("secure", e.target.checked)} /> TLS
                </span>
              </label>
            </div>
            <div style={{ marginTop: 12 }}>
              <CredentialField
                label="Password IMAP"
                value={f.credenzialeLettura}
                onChange={(v) => set("credenzialeLettura", v)}
                replace={replaceLettura}
                setReplace={setReplaceLettura}
                isNew={isNew}
              />
            </div>
          </fieldset>

          <fieldset style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 16, margin: 0 }}>
            <legend style={{ padding: "0 8px", color: "var(--text-muted)", fontSize: 12, fontWeight: 600 }}>
              Invio (SMTP)
            </legend>
            <div style={grid3}>
              <label className="field">
                Host SMTP
                <input value={f.smtpHost} onChange={(e) => set("smtpHost", e.target.value)} />
              </label>
              <label className="field">
                Porta SMTP
                <input value={f.smtpPort} onChange={(e) => set("smtpPort", e.target.value)} inputMode="numeric" />
              </label>
              <label className="field" style={{ alignSelf: "end" }}>
                <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <input type="checkbox" checked={f.smtpSecure} onChange={(e) => set("smtpSecure", e.target.checked)} /> TLS
                </span>
              </label>
              <label className="field">
                Utente SMTP
                <input value={f.smtpUser} onChange={(e) => set("smtpUser", e.target.value)} />
              </label>
              <label className="field">
                Cartella inviati
                <input value={f.cartellaInviati} onChange={(e) => set("cartellaInviati", e.target.value)} />
              </label>
            </div>
            <div style={{ marginTop: 12 }}>
              <CredentialField
                label="Password SMTP"
                value={f.credenzialeInvio}
                onChange={(v) => set("credenzialeInvio", v)}
                replace={replaceInvio}
                setReplace={setReplaceInvio}
                isNew={isNew}
              />
            </div>
          </fieldset>
        </>
      )}

      <fieldset style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 16, margin: 0 }}>
        <legend style={{ padding: "0 8px", color: "var(--text-muted)", fontSize: 12, fontWeight: 600 }}>
          Filtri e cartelle
        </legend>
        <div style={grid3}>
          <label className="field">
            Cartella lettura
            <input value={f.cartella} onChange={(e) => set("cartella", e.target.value)} />
          </label>
          <label className="field">
            Cartella bozze
            <input value={f.cartellaDrafts} onChange={(e) => set("cartellaDrafts", e.target.value)} />
          </label>
          <label className="field">
            Giorni lookback
            <input value={f.lookbackDays} onChange={(e) => set("lookbackDays", e.target.value)} inputMode="numeric" />
          </label>
          <label className="field" style={{ gridColumn: "1 / -1" }}>
            Whitelist mittenti (separati da virgola)
            <input value={f.whitelist} onChange={(e) => set("whitelist", e.target.value)} />
          </label>
          <label className="field" style={{ alignSelf: "end" }}>
            <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input type="checkbox" checked={f.attiva} onChange={(e) => set("attiva", e.target.checked)} /> Attiva
            </span>
          </label>
        </div>
      </fieldset>

      {testResult ? (
        <div className="card" style={{ padding: 12, boxShadow: "none", display: "grid", gap: 6 }}>
          <div>
            Lettura:{" "}
            <span className={`badge ${testResult.read.ok ? "badge-green" : "badge-rose"}`}>
              {testResult.read.ok ? "OK" : testResult.read.error ?? "errore"}
            </span>
          </div>
          <div>
            Invio:{" "}
            <span className={`badge ${testResult.send.ok ? "badge-green" : "badge-rose"}`}>
              {testResult.send.ok ? "OK" : testResult.send.error ?? "errore"}
            </span>
          </div>
        </div>
      ) : null}

      {error ? <p style={{ color: "var(--rose-fg)" }}>{error}</p> : null}

      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button className="btn" onClick={onCancel}>Annulla</button>
        <button className="btn" onClick={onTest} disabled={testing}>
          {testing ? "Verifica…" : "Testa connessione"}
        </button>
        <button className="btn btn-primary" onClick={onSave} disabled={saving}>
          {saving ? "Salvataggio…" : "Salva"}
        </button>
      </div>
    </div>
  );
}

function CredentialField({
  label,
  value,
  onChange,
  replace,
  setReplace,
  isNew,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  replace: boolean;
  setReplace: (v: boolean) => void;
  isNew: boolean;
}) {
  if (!isNew && !replace) {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <span style={{ fontSize: 14, letterSpacing: 2 }}>••••••••</span>
        <button className="btn" type="button" onClick={() => setReplace(true)}>Sostituisci</button>
      </div>
    );
  }
  return (
    <label className="field" style={{ maxWidth: 320 }}>
      {label}
      <input type="password" value={value} onChange={(e) => onChange(e.target.value)} autoComplete="new-password" />
    </label>
  );
}

// Le credenziali OAuth (gmail: 3 campi; microsoft: +tenantId) sono cifrate insieme come un unico
// JSON (vedi service.ts): in modifica restano mascherate finché non si clicca "Sostituisci", come
// CredentialField. showTenant aggiunge il campo Tenant ID per Outlook/M365.
function OAuthCredentialFields({
  f,
  set,
  replace,
  setReplace,
  isNew,
  showTenant,
}: {
  f: FormState;
  set: <K extends keyof FormState>(k: K, v: FormState[K]) => void;
  replace: boolean;
  setReplace: (v: boolean) => void;
  isNew: boolean;
  showTenant: boolean;
}) {
  if (!isNew && !replace) {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <span style={{ fontSize: 14, letterSpacing: 2 }}>••••••••</span>
        <button className="btn" type="button" onClick={() => setReplace(true)}>Sostituisci</button>
      </div>
    );
  }
  return (
    <div style={{ display: "grid", gap: 12, maxWidth: 360, marginTop: 12 }}>
      <label className="field">
        Client ID
        <input value={f.oauthClientId} onChange={(e) => set("oauthClientId", e.target.value)} autoComplete="off" />
      </label>
      <label className="field">
        Client secret
        <input
          type="password"
          value={f.oauthClientSecret}
          onChange={(e) => set("oauthClientSecret", e.target.value)}
          autoComplete="new-password"
        />
      </label>
      {showTenant ? (
        <label className="field">
          Tenant ID
          <input
            value={f.oauthTenantId}
            onChange={(e) => set("oauthTenantId", e.target.value)}
            placeholder="consumers (Outlook personale) o tenant M365"
            autoComplete="off"
          />
        </label>
      ) : null}
      <label className="field">
        Refresh token
        <input
          type="password"
          value={f.oauthRefreshToken}
          onChange={(e) => set("oauthRefreshToken", e.target.value)}
          autoComplete="new-password"
        />
      </label>
    </div>
  );
}

function UtentiTab({
  utenti,
  caselle,
  assegnazioni,
}: {
  utenti: UtenteView[];
  caselle: CasellaAdminView[];
  assegnazioni: Assegnazione[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const key = (u: number, c: number) => `${u}:${c}`;
  const assigned = new Set(assegnazioni.map((a) => key(a.utenteId, a.casellaId)));

  const [nuovo, setNuovo] = useState({ nome: "", email: "", ruolo: "operatore", password: "" });
  const [errore, setErrore] = useState<string | null>(null);

  async function toggle(utenteId: number, casellaId: number, next: boolean) {
    setPending(key(utenteId, casellaId));
    try {
      await api("/api/admin/assegnazioni", "POST", { utenteId, casellaId, assigned: next });
      router.refresh();
    } finally {
      setPending(null);
    }
  }

  async function aggiungiUtente() {
    setErrore(null);
    try {
      await api("/api/admin/utenti", "POST", nuovo);
      setNuovo({ nome: "", email: "", ruolo: "operatore", password: "" });
      router.refresh();
    } catch (e) {
      setErrore(e instanceof Error ? e.message : "Errore creazione utente");
    }
  }

  async function cambiaRuolo(id: number, ruolo: string) {
    await api(`/api/admin/utenti/${id}`, "PATCH", { ruolo });
    router.refresh();
  }

  async function eliminaUtente(id: number, nome: string) {
    if (!confirm(`Eliminare l'utente "${nome}"? Le sue assegnazioni verranno rimosse.`)) return;
    await api(`/api/admin/utenti/${id}`, "DELETE");
    router.refresh();
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div className="card" style={{ padding: 20 }}>
        <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 12 }}>Utenti</h2>
        <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1.6fr 1fr 1.4fr auto", gap: 8, alignItems: "end", marginBottom: 12 }}>
          <label className="field">Nome<input value={nuovo.nome} onChange={(e) => setNuovo({ ...nuovo, nome: e.target.value })} /></label>
          <label className="field">Email<input value={nuovo.email} onChange={(e) => setNuovo({ ...nuovo, email: e.target.value })} /></label>
          <label className="field">Ruolo
            <select value={nuovo.ruolo} onChange={(e) => setNuovo({ ...nuovo, ruolo: e.target.value })}>
              <option value="operatore">operatore</option>
              <option value="admin">admin</option>
              <option value="viewer">viewer</option>
            </select>
          </label>
          <label className="field">Password<input type="password" value={nuovo.password} onChange={(e) => setNuovo({ ...nuovo, password: e.target.value })} autoComplete="new-password" /></label>
          <button className="btn btn-primary" onClick={aggiungiUtente}>Aggiungi utente</button>
        </div>
        {errore ? <p style={{ color: "var(--rose-fg)" }}>{errore}</p> : null}
        <table>
          <thead>
            <tr><th>Nome</th><th>Email</th><th>Ruolo</th><th></th></tr>
          </thead>
          <tbody>
            {utenti.map((u) => (
              <tr key={u.id}>
                <td style={{ fontWeight: 600, color: "var(--text-strong)" }}>{u.nome}</td>
                <td>{u.email}</td>
                <td>
                  <select defaultValue={u.ruolo} onChange={(e) => cambiaRuolo(u.id, e.target.value)} aria-label={`Ruolo di ${u.nome}`}>
                    <option value="operatore">operatore</option>
                    <option value="admin">admin</option>
                    <option value="viewer">viewer</option>
                  </select>
                </td>
                <td style={{ textAlign: "right" }}>
                  <button className="btn btn-danger" onClick={() => eliminaUtente(u.id, u.nome)} aria-label={`Elimina ${u.nome}`}>Elimina</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

    <div className="card" style={{ padding: 20, overflowX: "auto" }}>
      <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 4 }}>Assegnazioni operatori ↔ caselle</h2>
      <p style={{ color: "var(--text-muted)", fontSize: 12, marginBottom: 12 }}>
        L&apos;admin vede tutte le caselle; l&apos;assegnazione decide cosa vede ciascun operatore.
      </p>
      <table>
        <thead>
          <tr>
            <th>Utente</th>
            {caselle.map((c) => (
              <th key={c.id} style={{ textAlign: "center" }}>{c.nome}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {utenti.map((u) => (
            <tr key={u.id}>
              <td>
                <div style={{ fontWeight: 600, color: "var(--text-strong)" }}>{u.nome}</div>
                <div style={{ color: "var(--text-muted)", fontSize: 12 }}>{u.email} · {u.ruolo}</div>
              </td>
              {caselle.map((c) => {
                const isOn = assigned.has(key(u.id, c.id));
                return (
                  <td key={c.id} style={{ textAlign: "center" }}>
                    <input
                      type="checkbox"
                      checked={isOn}
                      disabled={u.ruolo === "admin" || pending === key(u.id, c.id)}
                      onChange={(e) => toggle(u.id, c.id, e.target.checked)}
                      aria-label={`${u.nome} accede a ${c.nome}`}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </div>
  );
}
