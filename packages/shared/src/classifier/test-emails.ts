/**
 * Corpus SINTETICO di email etichettate per il criterio di completamento di T2.2
 * ("≥11/12 email classificate correttamente"). Generato dall'assistente su richiesta
 * esplicita dell'utente (2026-07-22) come stand-in del corpus reale rimandato da T0.3 —
 * deviazione dal piano, non dati di clienti reali. Da sostituire quando l'utente prepara
 * il corpus vero (vedi PROGRESS.md).
 *
 * Le 6 classi e le regole di priorità sono definite in `.claude/skills/email-parsing/`.
 */

import type { EmailClass } from "./types.js";

export type { EmailClass };

// Estrazione attesa (T2.3), solo sulle email di classe preventivo/permuta — le altre classi
// non passano mai per l'estrattore. Sottoinsieme di campi, confrontati con match tollerante
// (case-insensitive) dallo script di verifica dal vivo, non con uguaglianza stretta sull'intero
// oggetto ExtractedEmailData.
export interface ExpectedExtraction {
  prodotti: Array<{ marca?: string; modello?: string; quantita?: number }>;
  urgente: boolean;
  usato?: { marca?: string; modello?: string; oreLavoro?: number };
}

export interface LabeledEmailFixture {
  id: string;
  from: string;
  subject: string;
  body: string;
  expectedClass: EmailClass;
  expectedExtraction?: ExpectedExtraction;
  // Codice prodotto atteso dal matching (T3.2), solo sulle email preventivo/permuta.
  // Per preventivo_ricambio/permuta è il ricambio o la macchina NUOVA richiesta,
  // non l'eventuale usato dato in permuta.
  expectedMatch?: string;
}

export const labeledTestEmails: LabeledEmailFixture[] = [
  {
    id: "01",
    from: "m.bianchi@agricolabianchi.it",
    subject: "Richiesta preventivo trattore Same",
    body: "Buongiorno,\nsono interessato al trattore Same Dorado3 90 CVT. Potreste dirmi il prezzo e se ne avete uno disponibile in pronta consegna? Grazie, Mario Bianchi",
    expectedClass: "preventivo_macchina",
    expectedExtraction: {
      prodotti: [{ marca: "Same", modello: "Dorado3 90 CVT", quantita: 1 }],
      urgente: false,
    },
    expectedMatch: "TR-001",
  },
  {
    id: "02",
    from: "g.rossi@fattoriarossi.com",
    subject: "Motosega Stihl MS 291",
    body: "Salve, vorrei un preventivo per la motosega Stihl MS 291 professionale. Mi servirebbe entro fine mese per la potatura. Cordiali saluti",
    expectedClass: "preventivo_macchina",
    expectedExtraction: {
      prodotti: [{ marca: "Stihl", modello: "MS 291", quantita: 1 }],
      urgente: false,
    },
    expectedMatch: "MS-003",
  },
  {
    id: "03",
    from: "paola.verdi@gmail.com",
    subject: "Info rasaerba Honda",
    body: "Ciao, quanto costa il rasaerba Honda HRX 476C? Ce l'avete in negozio?",
    expectedClass: "preventivo_macchina",
    expectedExtraction: {
      prodotti: [{ marca: "Honda", modello: "HRX 476C", quantita: 1 }],
      urgente: false,
    },
    expectedMatch: "RE-006",
  },
  {
    id: "04",
    from: "acquisti@cooperativaagricola.it",
    subject: "Urgente - decespugliatore Husqvarna",
    body: "Buonasera, ci serve con urgenza un decespugliatore Husqvarna 143R-II, il nostro si è rotto e abbiamo lavori in corso. Fatemi sapere disponibilità e prezzo il prima possibile.",
    expectedClass: "preventivo_macchina",
    expectedExtraction: {
      prodotti: [{ marca: "Husqvarna", modello: "143R-II", quantita: 1 }],
      urgente: true,
    },
    expectedMatch: "DC-003",
  },
  {
    id: "05",
    from: "l.ferrari@vivaiferrari.it",
    subject: "Catena motosega Stihl 250",
    body: "Buongiorno, mi serve una catena di ricambio per la mia motosega Stihl MS 250, barra da 40cm. Quanto costa e l'avete disponibile?",
    expectedClass: "preventivo_ricambio",
    expectedExtraction: {
      prodotti: [{ marca: "Stihl", modello: "MS 250", quantita: 1 }],
      urgente: false,
    },
    expectedMatch: "CT-002",
  },
  {
    id: "06",
    from: "s.colombo@giardinicolombo.it",
    subject: "Lama rasaerba Husqvarna LC 353V",
    body: "Salve, dovrei sostituire la lama del mio rasaerba Husqvarna LC 353V. Potete darmi un preventivo per il ricambio originale?",
    expectedClass: "preventivo_ricambio",
    expectedExtraction: {
      prodotti: [{ marca: "Husqvarna", modello: "LC 353V", quantita: 1 }],
      urgente: false,
    },
    expectedMatch: "LM-003",
  },
  {
    id: "07",
    from: "a.moretti@outlook.it",
    subject: "Ricambio codice FA-014",
    body: "Buongiorno, ho bisogno del filtro aria codice FA-014, credo sia per il mio trattore New Holland T5.100. Mi confermate prezzo e disponibilità?",
    expectedClass: "preventivo_ricambio",
    expectedExtraction: {
      prodotti: [{ marca: "New Holland", modello: "T5.100", quantita: 1 }],
      urgente: false,
    },
    expectedMatch: "FA-005",
  },
  {
    id: "08",
    from: "f.galli@agrigalli.com",
    subject: "Permuta trattore usato",
    body: "Buongiorno, vorrei valutare l'acquisto di un Deutz-Fahr Agrotron 6130 dando in permuta il mio Same Explorer3 100 attuale, circa 3000 ore di lavoro, ottimo stato. Cosa mi offrite?",
    expectedClass: "permuta",
    expectedExtraction: {
      prodotti: [{ marca: "Deutz-Fahr", modello: "Agrotron 6130", quantita: 1 }],
      urgente: false,
      usato: { marca: "Same", modello: "Explorer3 100", oreLavoro: 3000 },
    },
    expectedMatch: "TR-004",
  },
  {
    id: "09",
    from: "r.conti@vivaioconti.it",
    subject: "Cambio decespugliatore vecchio",
    body: "Salve, ho un vecchio decespugliatore Stihl FS 55 che vorrei dare indietro per prendere il nuovo modello a batteria FS 460 C-EM. Quanto mi riconoscete per l'usato?",
    expectedClass: "permuta",
    expectedExtraction: {
      prodotti: [{ marca: "Stihl", modello: "FS 460 C-EM", quantita: 1 }],
      urgente: false,
      usato: { marca: "Stihl", modello: "FS 55" },
    },
    expectedMatch: "DC-002",
  },
  {
    id: "10",
    from: "amministrazione@aziendaverdi.it",
    subject: "Richiesta manuale trattore Kubota",
    body: "Buongiorno, potreste inviarci il manuale d'uso e manutenzione del trattore Kubota M7002 acquistato lo scorso anno? Ci serve per l'operatore nuovo. Grazie",
    expectedClass: "richiesta_documentale",
  },
  {
    id: "11",
    from: "ufficio@fattoriabruno.it",
    subject: "Copia fattura e garanzia",
    body: "Salve, avrei bisogno della copia della fattura e del certificato di garanzia del trattore John Deere 5100M acquistato a marzo. Ci serve per la nostra contabilità.",
    expectedClass: "richiesta_documentale",
  },
  {
    id: "12",
    from: "contabilita@agrisrl.it",
    subject: "Sollecito pagamento fattura 2024/0312",
    body: "Buongiorno, la fattura n. 2024/0312 risulta scaduta da 15 giorni. Vi chiediamo di regolarizzare il pagamento al più presto o di contattarci per chiarimenti.",
    expectedClass: "amministrativa",
  },
  {
    id: "13",
    from: "d.russo@aziendarusso.it",
    subject: "Fattura in scadenza e nuovo preventivo",
    body: "Buongiorno, vi scrivo perché la fattura del tagliando è ancora da saldare, ce ne scusiamo e provvediamo a breve. A parte questo volevamo anche chiedere un preventivo per un nuovo rasaerba, ne riparliamo con calma quando passiamo in negozio.",
    expectedClass: "amministrativa",
  },
  {
    id: "14",
    from: "newsletter@fertilizzantipro.com",
    subject: "Offerte di primavera sui fertilizzanti!",
    body: "Scopri le nostre nuove promozioni su fertilizzanti e sementi per la stagione primaverile. Sconti fino al 30% solo questa settimana!",
    expectedClass: "spam",
  },
  {
    id: "15",
    from: "info@cryptoinvest-fast.biz",
    subject: "Opportunità di investimento esclusiva",
    body: "Hai ricevuto questo messaggio perché sei stato selezionato per un'opportunità di investimento unica. Clicca qui per raddoppiare il tuo capitale in 30 giorni.",
    expectedClass: "spam",
  },
];
