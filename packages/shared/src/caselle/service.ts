import { z } from "zod";
import { eq } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { caselleEmail } from "../db/schema.js";
import { encryptCredential } from "../crypto/credentials.js";
import { GmailCredentialsSchema, GraphCredentialsSchema } from "../mail/oauth.js";

// Input dal form admin. Credenziali in chiaro qui (arrivano dal form), cifrate prima di
// toccare il DB. In update sono opzionali: vuoto/assente = "mantieni l'esistente".
const baseFields = {
  nome: z.string().min(1),
  provider: z.enum(["imap", "gmail", "microsoft"]),
  indirizzo: z.string().email(),
  host: z.string().min(1).nullish(),
  port: z.number().int().positive().nullish(),
  secure: z.boolean().default(true),
  cartella: z.string().min(1).default("INBOX"),
  cartellaDrafts: z.string().min(1).default("Drafts"),
  cartellaInviati: z.string().min(1).default("Sent"),
  lookbackDays: z.number().int().min(0).default(2),
  whitelistMittenti: z.array(z.string()).default([]),
  smtpHost: z.string().min(1).nullish(),
  smtpPort: z.number().int().positive().nullish(),
  smtpSecure: z.boolean().default(true),
  smtpUser: z.string().min(1).nullish(),
  attiva: z.boolean().default(true),
  credenzialeInvio: z.string().nullish(),
  // Gmail (T1.2) / Microsoft (T1.3): credenziale di lettura NON è una password ma un JSON OAuth
  // (vedi buildGmailCredentialJson/buildGraphCredentialJson). Questi campi arrivano in chiaro dal
  // form. tenantId serve solo a microsoft ("consumers" per Outlook personale, o il tenant M365).
  oauthClientId: z.string().min(1).nullish(),
  oauthClientSecret: z.string().min(1).nullish(),
  oauthRefreshToken: z.string().min(1).nullish(),
  oauthTenantId: z.string().min(1).nullish(),
};

// provider='gmail'/'microsoft' -> credenziale OAuth obbligatoria al posto di credenzialeLettura (IMAP).
function requireReadCredential(
  val: { provider: string; credenzialeLettura?: string | null; oauthClientId?: string | null; oauthClientSecret?: string | null; oauthRefreshToken?: string | null; oauthTenantId?: string | null },
  ctx: z.RefinementCtx,
) {
  if (val.provider === "gmail") {
    if (!val.oauthClientId || !val.oauthClientSecret || !val.oauthRefreshToken) {
      ctx.addIssue({ code: "custom", message: "Credenziali OAuth Gmail mancanti", path: ["oauthRefreshToken"] });
    }
  } else if (val.provider === "microsoft") {
    if (!val.oauthClientId || !val.oauthClientSecret || !val.oauthRefreshToken || !val.oauthTenantId) {
      ctx.addIssue({ code: "custom", message: "Credenziali OAuth Microsoft mancanti (incluso tenantId)", path: ["oauthRefreshToken"] });
    }
  } else if (!val.credenzialeLettura) {
    ctx.addIssue({ code: "custom", message: "Credenziale di lettura mancante", path: ["credenzialeLettura"] });
  }
}

export const CasellaCreateSchema = z.object({
  ...baseFields,
  credenzialeLettura: z.string().nullish(),
}).superRefine(requireReadCredential);

// Update: tutto opzionale (PATCH). credenzialeLettura/oauth* opzionali (vuoto = mantieni).
export const CasellaUpdateSchema = z.object({
  ...baseFields,
  credenzialeLettura: z.string().nullish(),
}).partial();

export type CasellaCreate = z.infer<typeof CasellaCreateSchema>;
export type CasellaUpdate = z.infer<typeof CasellaUpdateSchema>;

// Errore di validazione "di dominio" (non Zod) sollevato dai guard del service, es. cambio
// provider senza nuove credenziali. Nome dedicato così admin-route.ts lo può mappare a 400
// (stesso pattern del confronto per nome usato per ZodError, instanceof non attraversa i confini
// di package in modo affidabile).
export class CasellaConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CasellaConfigError";
  }
}

type CasellaRow = typeof caselleEmail.$inferSelect;

export type CasellaStato = "attiva" | "sospesa" | "errore";

export type CasellaAdminView = {
  id: number;
  nome: string;
  provider: CasellaRow["provider"];
  indirizzo: string;
  host: string | null;
  port: number | null;
  secure: boolean;
  cartella: string;
  cartellaDrafts: string;
  cartellaInviati: string;
  lookbackDays: number;
  whitelistMittenti: string[];
  smtpHost: string | null;
  smtpPort: number | null;
  smtpSecure: boolean;
  smtpUser: string | null;
  haCredenzialiInvio: boolean;
  attiva: boolean;
  stato: CasellaStato;
  ultimoErrore: string | null;
  ultimoPollAt: Date | null;
};

// Campi scalari (non-credenziali) presenti nell'input → valori DB. Usato da insert e update.
type ScalarInput = Partial<Omit<CasellaCreate, "credenzialeLettura" | "credenzialeInvio">>;
function scalarValues(input: ScalarInput): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const keys = [
    "nome", "provider", "indirizzo", "host", "port", "secure", "cartella",
    "cartellaDrafts", "cartellaInviati", "lookbackDays", "whitelistMittenti",
    "smtpHost", "smtpPort", "smtpSecure", "smtpUser", "attiva",
  ] as const;
  for (const k of keys) {
    if (input[k] !== undefined) out[k] = input[k];
  }
  return out;
}

// provider='gmail': la "credenziale di lettura" è il JSON {clientId,clientSecret,refreshToken}
// (stessa forma di GmailCredentialsSchema in mail/oauth.ts) cifrato in credenzialiCifrate,
// invece della password IMAP.
function buildGmailCredentialJson(input: {
  oauthClientId?: string | null;
  oauthClientSecret?: string | null;
  oauthRefreshToken?: string | null;
}): string {
  return JSON.stringify({
    clientId: input.oauthClientId,
    clientSecret: input.oauthClientSecret,
    refreshToken: input.oauthRefreshToken,
  });
}

// provider='microsoft': come gmail ma con tenantId in più (stessa forma di GraphCredentialsSchema).
function buildGraphCredentialJson(input: {
  oauthClientId?: string | null;
  oauthClientSecret?: string | null;
  oauthRefreshToken?: string | null;
  oauthTenantId?: string | null;
}): string {
  return JSON.stringify({
    clientId: input.oauthClientId,
    clientSecret: input.oauthClientSecret,
    refreshToken: input.oauthRefreshToken,
    tenantId: input.oauthTenantId,
  });
}

export function buildCasellaInsertValues(input: CasellaCreate) {
  const credenzialeLettura =
    input.provider === "gmail"
      ? buildGmailCredentialJson(input)
      : input.provider === "microsoft"
        ? buildGraphCredentialJson(input)
        : (input.credenzialeLettura ?? "");
  return {
    ...scalarValues(input),
    credenzialiCifrate: encryptCredential(credenzialeLettura),
    credenzialiInvioCifrate: input.credenzialeInvio
      ? encryptCredential(input.credenzialeInvio)
      : null,
  } as typeof caselleEmail.$inferInsert;
}

// Colonne credenziali incluse SOLO se è arrivata una nuova credenziale non vuota: assente/vuota
// = non toccare la colonna, l'esistente resta (regola d'oro 4: mai riscriverla in chiaro/vuota).
// Per gmail il trigger è oauthRefreshToken (il form invia sempre i 3 campi OAuth insieme).
//
// existingProvider: se il PATCH cambia provider (es. imap->gmail) SENZA fornire le nuove
// credenziali, la regola "mantieni-se-vuoto" lascerebbe il blob del vecchio provider su una riga
// del nuovo provider (config invalida, scoperta solo dopo al poll/test). Guardia server-side:
// cambio provider => credenziali obbligatorie, altrimenti throw.
export function buildCasellaUpdateValues(
  input: CasellaUpdate,
  existingProvider?: CasellaRow["provider"],
): Record<string, unknown> {
  const out = scalarValues(input);
  const isOauth = input.provider === "gmail" || input.provider === "microsoft";
  const providerCambiato =
    input.provider !== undefined &&
    existingProvider !== undefined &&
    input.provider !== existingProvider;
  const nuovaCredenziale = isOauth ? Boolean(input.oauthRefreshToken) : Boolean(input.credenzialeLettura);
  if (providerCambiato && !nuovaCredenziale) {
    throw new CasellaConfigError("Cambiando provider è obbligatorio reinserire le credenziali della casella");
  }
  // Valida la credenziale OAuth assemblata prima di cifrare (regola d'oro 7, simmetrica al create
  // via superRefine): un PATCH con solo oauthRefreshToken persisterebbe altrimenti un JSON incompleto
  // che esplode più tardi in parse*Credentials.
  if (input.provider === "gmail") {
    if (input.oauthRefreshToken) {
      const creds = GmailCredentialsSchema.parse({
        clientId: input.oauthClientId,
        clientSecret: input.oauthClientSecret,
        refreshToken: input.oauthRefreshToken,
      });
      out.credenzialiCifrate = encryptCredential(JSON.stringify(creds));
    }
  } else if (input.provider === "microsoft") {
    if (input.oauthRefreshToken) {
      const creds = GraphCredentialsSchema.parse({
        clientId: input.oauthClientId,
        clientSecret: input.oauthClientSecret,
        refreshToken: input.oauthRefreshToken,
        tenantId: input.oauthTenantId,
      });
      out.credenzialiCifrate = encryptCredential(JSON.stringify(creds));
    }
  } else if (input.credenzialeLettura) {
    out.credenzialiCifrate = encryptCredential(input.credenzialeLettura);
  }
  if (input.credenzialeInvio) {
    out.credenzialiInvioCifrate = encryptCredential(input.credenzialeInvio);
  }
  return out;
}

export function toCasellaAdminView(row: CasellaRow): CasellaAdminView {
  const stato: CasellaStato = !row.attiva
    ? "sospesa"
    : row.ultimoErrore
      ? "errore"
      : "attiva";
  return {
    id: row.id,
    nome: row.nome,
    provider: row.provider,
    indirizzo: row.indirizzo,
    host: row.host,
    port: row.port,
    secure: row.secure,
    cartella: row.cartella,
    cartellaDrafts: row.cartellaDrafts,
    cartellaInviati: row.cartellaInviati,
    lookbackDays: row.lookbackDays,
    whitelistMittenti: row.whitelistMittenti,
    smtpHost: row.smtpHost,
    smtpPort: row.smtpPort,
    smtpSecure: row.smtpSecure,
    smtpUser: row.smtpUser,
    haCredenzialiInvio: row.credenzialiInvioCifrate != null,
    attiva: row.attiva,
    stato,
    ultimoErrore: row.ultimoErrore,
    ultimoPollAt: row.ultimoPollAt,
  };
}

export async function listCaselleForAdmin(db: Db): Promise<CasellaAdminView[]> {
  const rows = await db.select().from(caselleEmail).orderBy(caselleEmail.nome);
  return rows.map(toCasellaAdminView);
}

export async function createCasella(db: Db, input: unknown): Promise<number> {
  const parsed = CasellaCreateSchema.parse(input);
  const [row] = await db
    .insert(caselleEmail)
    .values(buildCasellaInsertValues(parsed))
    .returning({ id: caselleEmail.id });
  return row.id;
}

export async function updateCasella(db: Db, id: number, input: unknown): Promise<void> {
  const parsed = CasellaUpdateSchema.parse(input);
  // Il provider esistente serve solo per la guardia "cambio provider": leggilo solo se il PATCH
  // specifica un provider (il form lo invia sempre; una PATCH parziale senza provider lo omette).
  let existingProvider: CasellaRow["provider"] | undefined;
  if (parsed.provider !== undefined) {
    const [existing] = await db
      .select({ provider: caselleEmail.provider })
      .from(caselleEmail)
      .where(eq(caselleEmail.id, id));
    existingProvider = existing?.provider;
  }
  const values = buildCasellaUpdateValues(parsed, existingProvider);
  if (Object.keys(values).length === 0) return;
  await db.update(caselleEmail).set(values).where(eq(caselleEmail.id, id));
}

export async function deleteCasella(db: Db, id: number): Promise<void> {
  await db.delete(caselleEmail).where(eq(caselleEmail.id, id));
}
