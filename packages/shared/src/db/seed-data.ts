export type ProdottoSeed = {
  codice: string;
  tipo: "macchina" | "ricambio";
  marca: string;
  modello: string;
  descrizione: string;
  prezzoListino: string;
  unitaMisura?: string;
  disponibilita?: number;
};

export const macchine: ProdottoSeed[] = [
  // Trattori
  { codice: "TR-001", tipo: "macchina", marca: "Same", modello: "Dorado3 90 CVT", descrizione: "Trattore frutteto 90 CV, cambio continuo", prezzoListino: "68500.00", disponibilita: 2 },
  { codice: "TR-002", tipo: "macchina", marca: "Same", modello: "Explorer3 100", descrizione: "Trattore polivalente 100 CV", prezzoListino: "59900.00", disponibilita: 3 },
  { codice: "TR-003", tipo: "macchina", marca: "Same", modello: "Frutteto3 90", descrizione: "Trattore specializzato frutteto/vigneto 90 CV", prezzoListino: "64200.00", disponibilita: 1 },
  { codice: "TR-004", tipo: "macchina", marca: "Deutz-Fahr", modello: "Agrotron 6130", descrizione: "Trattore 130 CV cabina comfort", prezzoListino: "78900.00", disponibilita: 1 },
  { codice: "TR-005", tipo: "macchina", marca: "Deutz-Fahr", modello: "5100.4", descrizione: "Trattore compatto 100 CV", prezzoListino: "52300.00", disponibilita: 4 },
  { codice: "TR-006", tipo: "macchina", marca: "New Holland", modello: "T5.100", descrizione: "Trattore 100 CV trasmissione Dual Command", prezzoListino: "61500.00", disponibilita: 2 },
  { codice: "TR-007", tipo: "macchina", marca: "New Holland", modello: "T4.90", descrizione: "Trattore compatto 90 CV", prezzoListino: "48700.00", disponibilita: 3 },
  { codice: "TR-008", tipo: "macchina", marca: "Kubota", modello: "M7002", descrizione: "Trattore 130 CV trasmissione powershift", prezzoListino: "82000.00", disponibilita: 1 },
  { codice: "TR-009", tipo: "macchina", marca: "Landini", modello: "Rex 4-100", descrizione: "Trattore frutteto 100 CV", prezzoListino: "66800.00", disponibilita: 2 },
  { codice: "TR-010", tipo: "macchina", marca: "John Deere", modello: "5100M", descrizione: "Trattore 100 CV uso intensivo", prezzoListino: "71400.00", disponibilita: 1 },

  // Motoseghe
  { codice: "MS-001", tipo: "macchina", marca: "Stihl", modello: "MS 170", descrizione: "Motosega leggera uso hobbistico, barra 35cm", prezzoListino: "229.00", disponibilita: 12 },
  { codice: "MS-002", tipo: "macchina", marca: "Stihl", modello: "MS 250", descrizione: "Motosega media potenza, barra 40cm", prezzoListino: "459.00", disponibilita: 8 },
  { codice: "MS-003", tipo: "macchina", marca: "Stihl", modello: "MS 291", descrizione: "Motosega professionale, barra 45cm", prezzoListino: "689.00", disponibilita: 5 },
  { codice: "MS-004", tipo: "macchina", marca: "Husqvarna", modello: "435", descrizione: "Motosega media potenza, barra 38cm", prezzoListino: "419.00", disponibilita: 7 },
  { codice: "MS-005", tipo: "macchina", marca: "Husqvarna", modello: "550 XP", descrizione: "Motosega professionale alte prestazioni, barra 45cm", prezzoListino: "899.00", disponibilita: 3 },
  { codice: "MS-006", tipo: "macchina", marca: "Oleo-Mac", modello: "GS 350", descrizione: "Motosega leggera, barra 35cm", prezzoListino: "259.00", disponibilita: 10 },
  { codice: "MS-007", tipo: "macchina", marca: "Efco", modello: "137", descrizione: "Motosega uso hobbistico, barra 35cm", prezzoListino: "239.00", disponibilita: 9 },
  { codice: "MS-008", tipo: "macchina", marca: "Echo", modello: "CS-2511", descrizione: "Motosega compatta, barra 25cm", prezzoListino: "179.00", disponibilita: 6 },

  // Decespugliatori
  { codice: "DC-001", tipo: "macchina", marca: "Stihl", modello: "FS 55", descrizione: "Decespugliatore leggero uso hobbistico", prezzoListino: "319.00", disponibilita: 8 },
  { codice: "DC-002", tipo: "macchina", marca: "Stihl", modello: "FS 460 C-EM", descrizione: "Decespugliatore professionale a batteria", prezzoListino: "749.00", disponibilita: 4 },
  { codice: "DC-003", tipo: "macchina", marca: "Husqvarna", modello: "143R-II", descrizione: "Decespugliatore media potenza", prezzoListino: "389.00", disponibilita: 6 },
  { codice: "DC-004", tipo: "macchina", marca: "Oleo-Mac", modello: "BC 240", descrizione: "Decespugliatore uso hobbistico", prezzoListino: "289.00", disponibilita: 7 },
  { codice: "DC-005", tipo: "macchina", marca: "Efco", modello: "DS 2400", descrizione: "Decespugliatore leggero", prezzoListino: "279.00", disponibilita: 5 },
  { codice: "DC-006", tipo: "macchina", marca: "Echo", modello: "SRM-2620", descrizione: "Decespugliatore professionale", prezzoListino: "459.00", disponibilita: 3 },

  // Rasaerba
  { codice: "RE-001", tipo: "macchina", marca: "Stihl", modello: "RM 235", descrizione: "Rasaerba a benzina taglio 46cm", prezzoListino: "399.00", disponibilita: 6 },
  { codice: "RE-002", tipo: "macchina", marca: "Husqvarna", modello: "LC 140S", descrizione: "Rasaerba a spinta taglio 41cm", prezzoListino: "349.00", disponibilita: 8 },
  { codice: "RE-003", tipo: "macchina", marca: "Husqvarna", modello: "LC 353V", descrizione: "Rasaerba semovente taglio 53cm", prezzoListino: "699.00", disponibilita: 4 },
  { codice: "RE-004", tipo: "macchina", marca: "Oleo-Mac", modello: "G 44 P", descrizione: "Rasaerba a spinta taglio 44cm", prezzoListino: "329.00", disponibilita: 7 },
  { codice: "RE-005", tipo: "macchina", marca: "Efco", modello: "LR 44 P", descrizione: "Rasaerba a spinta taglio 44cm", prezzoListino: "319.00", disponibilita: 6 },
  { codice: "RE-006", tipo: "macchina", marca: "Honda", modello: "HRX 476C", descrizione: "Rasaerba semovente taglio 47cm", prezzoListino: "789.00", disponibilita: 3 },
];

function range(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i + 1);
}

function pad(n: number): string {
  return String(n).padStart(3, "0");
}

export const ricambi: ProdottoSeed[] = [
  // Catene motosega (passo/lunghezza variabili)
  ...[
    ["3/8\" 35cm", "1.3mm"], ["3/8\" 40cm", "1.3mm"], ["3/8\" 45cm", "1.5mm"],
    [".325\" 35cm", "1.3mm"], [".325\" 38cm", "1.3mm"], ["3/8\" 25cm", "1.1mm"],
    [".325\" 40cm", "1.5mm"], ["3/8\" 45cm", "1.6mm"], [".325\" 45cm", "1.5mm"],
    ["3/8\" 38cm", "1.3mm"],
  ].map(([passo, spessore], i) => ({
    codice: `CT-${pad(i + 1)}`,
    tipo: "ricambio" as const,
    marca: "Oregon",
    modello: `Catena ${passo}`,
    descrizione: `Catena motosega passo ${passo} spessore ${spessore}`,
    prezzoListino: (18 + i * 2).toFixed(2),
    disponibilita: 20 + i,
  })),

  // Barre guida
  ...range(8).map((i) => ({
    codice: `BG-${pad(i)}`,
    tipo: "ricambio" as const,
    marca: "Oregon",
    modello: `Barra ${25 + i * 3}cm`,
    descrizione: `Barra guida ${25 + i * 3}cm per motosega`,
    prezzoListino: (24 + i * 3).toFixed(2),
    disponibilita: 15,
  })),

  // Candele accensione
  ...range(6).map((i) => ({
    codice: `CD-${pad(i)}`,
    tipo: "ricambio" as const,
    marca: "NGK",
    modello: `Candela BPM${i}`,
    descrizione: `Candela di accensione per motori a 2/4 tempi`,
    prezzoListino: (4 + i).toFixed(2),
    disponibilita: 40,
  })),

  // Filtri aria
  ...range(10).map((i) => ({
    codice: `FA-${pad(i)}`,
    tipo: "ricambio" as const,
    marca: "Filtro Agri",
    modello: `FA-${i}00`,
    descrizione: `Filtro aria per motore benzina/diesel`,
    prezzoListino: (8 + i * 1.5).toFixed(2),
    disponibilita: 25,
  })),

  // Filtri olio
  ...range(6).map((i) => ({
    codice: `FO-${pad(i)}`,
    tipo: "ricambio" as const,
    marca: "Filtro Agri",
    modello: `FO-${i}00`,
    descrizione: `Filtro olio motore per trattore`,
    prezzoListino: (12 + i * 2).toFixed(2),
    disponibilita: 18,
  })),

  // Lame rasaerba/decespugliatore
  ...range(10).map((i) => ({
    codice: `LM-${pad(i)}`,
    tipo: "ricambio" as const,
    marca: "Oregon",
    modello: `Lama ${40 + i * 4}cm`,
    descrizione: `Lama da taglio ${40 + i * 4}cm`,
    prezzoListino: (9 + i * 1.2).toFixed(2),
    disponibilita: 22,
  })),

  // Testine/fili nylon decespugliatore
  ...range(8).map((i) => ({
    codice: `TN-${pad(i)}`,
    tipo: "ricambio" as const,
    marca: "Oregon",
    modello: `Testina T${i}`,
    descrizione: `Testina a fili di nylon per decespugliatore`,
    prezzoListino: (6 + i).toFixed(2),
    disponibilita: 30,
  })),

  // Cinghie trasmissione
  ...range(8).map((i) => ({
    codice: `CN-${pad(i)}`,
    tipo: "ricambio" as const,
    marca: "Ricambi Agri",
    modello: `Cinghia C${i}`,
    descrizione: `Cinghia di trasmissione per rasaerba/decespugliatore`,
    prezzoListino: (11 + i * 1.5).toFixed(2),
    disponibilita: 16,
  })),

  // Filtri gasolio
  ...range(6).map((i) => ({
    codice: `FG-${pad(i)}`,
    tipo: "ricambio" as const,
    marca: "Filtro Agri",
    modello: `FG-${i}00`,
    descrizione: `Filtro gasolio per trattore`,
    prezzoListino: (10 + i * 2).toFixed(2),
    disponibilita: 14,
  })),

  // Batterie avviamento
  ...range(4).map((i) => ({
    codice: `BT-${pad(i)}`,
    tipo: "ricambio" as const,
    marca: "Ricambi Agri",
    modello: `Batteria ${45 + i * 20}Ah`,
    descrizione: `Batteria avviamento ${45 + i * 20}Ah per trattore`,
    prezzoListino: (65 + i * 15).toFixed(2),
    disponibilita: 6,
  })),

  // Kit taglienti decespugliatore
  ...range(4).map((i) => ({
    codice: `KT-${pad(i)}`,
    tipo: "ricambio" as const,
    marca: "Oregon",
    modello: `Kit disco ${i}`,
    descrizione: `Kit disco tagliente per decespugliatore`,
    prezzoListino: (14 + i * 2).toFixed(2),
    disponibilita: 12,
  })),
];

// Matrice compatibilità: ricambio -> macchine su cui monta.
export const compatibilitaSeed: { ricambio: string; macchina: string }[] = [
  // Catene <-> motoseghe (per passo/dimensione barra)
  { ricambio: "CT-001", macchina: "MS-001" }, { ricambio: "CT-001", macchina: "MS-006" },
  { ricambio: "CT-002", macchina: "MS-002" }, { ricambio: "CT-002", macchina: "MS-007" },
  { ricambio: "CT-003", macchina: "MS-003" }, { ricambio: "CT-003", macchina: "MS-005" },
  { ricambio: "CT-004", macchina: "MS-004" },
  { ricambio: "CT-005", macchina: "MS-004" },
  { ricambio: "CT-006", macchina: "MS-008" },
  { ricambio: "CT-007", macchina: "MS-004" },
  { ricambio: "CT-008", macchina: "MS-003" }, { ricambio: "CT-008", macchina: "MS-005" },
  { ricambio: "CT-009", macchina: "MS-005" },
  { ricambio: "CT-010", macchina: "MS-002" }, { ricambio: "CT-010", macchina: "MS-007" },

  // Barre guida <-> motoseghe
  { ricambio: "BG-001", macchina: "MS-001" }, { ricambio: "BG-001", macchina: "MS-006" },
  { ricambio: "BG-002", macchina: "MS-002" }, { ricambio: "BG-002", macchina: "MS-007" },
  { ricambio: "BG-003", macchina: "MS-003" },
  { ricambio: "BG-004", macchina: "MS-004" },
  { ricambio: "BG-005", macchina: "MS-005" },
  { ricambio: "BG-006", macchina: "MS-008" },
  { ricambio: "BG-007", macchina: "MS-003" }, { ricambio: "BG-007", macchina: "MS-005" },
  { ricambio: "BG-008", macchina: "MS-004" },

  // Candele <-> motoseghe/decespugliatori (motori 2 tempi condivisi)
  { ricambio: "CD-001", macchina: "MS-001" }, { ricambio: "CD-001", macchina: "DC-001" },
  { ricambio: "CD-002", macchina: "MS-002" }, { ricambio: "CD-002", macchina: "DC-003" },
  { ricambio: "CD-003", macchina: "MS-006" }, { ricambio: "CD-003", macchina: "DC-004" },
  { ricambio: "CD-004", macchina: "MS-007" }, { ricambio: "CD-004", macchina: "DC-005" },
  { ricambio: "CD-005", macchina: "MS-004" }, { ricambio: "CD-005", macchina: "DC-003" },
  { ricambio: "CD-006", macchina: "MS-008" }, { ricambio: "CD-006", macchina: "DC-006" },

  // Filtri aria <-> trattori + motoseghe/decespugliatori
  { ricambio: "FA-001", macchina: "TR-001" }, { ricambio: "FA-001", macchina: "TR-003" },
  { ricambio: "FA-002", macchina: "TR-002" },
  { ricambio: "FA-003", macchina: "TR-004" },
  { ricambio: "FA-004", macchina: "TR-005" },
  { ricambio: "FA-005", macchina: "TR-006" },
  { ricambio: "FA-006", macchina: "TR-007" },
  { ricambio: "FA-007", macchina: "TR-008" },
  { ricambio: "FA-008", macchina: "TR-009" },
  { ricambio: "FA-009", macchina: "TR-010" },
  { ricambio: "FA-010", macchina: "MS-003" }, { ricambio: "FA-010", macchina: "DC-002" },

  // Filtri olio <-> trattori
  { ricambio: "FO-001", macchina: "TR-001" },
  { ricambio: "FO-002", macchina: "TR-002" }, { ricambio: "FO-002", macchina: "TR-003" },
  { ricambio: "FO-003", macchina: "TR-004" },
  { ricambio: "FO-004", macchina: "TR-005" }, { ricambio: "FO-004", macchina: "TR-006" },
  { ricambio: "FO-005", macchina: "TR-007" }, { ricambio: "FO-005", macchina: "TR-008" },
  { ricambio: "FO-006", macchina: "TR-009" }, { ricambio: "FO-006", macchina: "TR-010" },

  // Lame <-> rasaerba/decespugliatori
  { ricambio: "LM-001", macchina: "RE-001" },
  { ricambio: "LM-002", macchina: "RE-002" },
  { ricambio: "LM-003", macchina: "RE-003" },
  { ricambio: "LM-004", macchina: "RE-004" },
  { ricambio: "LM-005", macchina: "RE-005" },
  { ricambio: "LM-006", macchina: "RE-006" },
  { ricambio: "LM-007", macchina: "DC-001" }, { ricambio: "LM-007", macchina: "DC-004" },
  { ricambio: "LM-008", macchina: "DC-002" },
  { ricambio: "LM-009", macchina: "DC-003" },
  { ricambio: "LM-010", macchina: "DC-005" }, { ricambio: "LM-010", macchina: "DC-006" },

  // Testine nylon <-> decespugliatori
  { ricambio: "TN-001", macchina: "DC-001" },
  { ricambio: "TN-002", macchina: "DC-002" },
  { ricambio: "TN-003", macchina: "DC-003" },
  { ricambio: "TN-004", macchina: "DC-004" },
  { ricambio: "TN-005", macchina: "DC-005" },
  { ricambio: "TN-006", macchina: "DC-006" },
  { ricambio: "TN-007", macchina: "DC-001" }, { ricambio: "TN-007", macchina: "DC-004" },
  { ricambio: "TN-008", macchina: "DC-003" }, { ricambio: "TN-008", macchina: "DC-005" },

  // Cinghie <-> rasaerba semoventi
  { ricambio: "CN-001", macchina: "RE-003" },
  { ricambio: "CN-002", macchina: "RE-006" },
  { ricambio: "CN-003", macchina: "RE-001" },
  { ricambio: "CN-004", macchina: "RE-002" },
  { ricambio: "CN-005", macchina: "RE-004" },
  { ricambio: "CN-006", macchina: "RE-005" },
  { ricambio: "CN-007", macchina: "RE-003" }, { ricambio: "CN-007", macchina: "RE-006" },
  { ricambio: "CN-008", macchina: "DC-002" },

  // Filtri gasolio <-> trattori
  { ricambio: "FG-001", macchina: "TR-001" }, { ricambio: "FG-001", macchina: "TR-003" },
  { ricambio: "FG-002", macchina: "TR-002" },
  { ricambio: "FG-003", macchina: "TR-004" },
  { ricambio: "FG-004", macchina: "TR-006" }, { ricambio: "FG-004", macchina: "TR-007" },
  { ricambio: "FG-005", macchina: "TR-008" },
  { ricambio: "FG-006", macchina: "TR-009" }, { ricambio: "FG-006", macchina: "TR-010" },

  // Batterie <-> trattori
  { ricambio: "BT-001", macchina: "TR-002" }, { ricambio: "BT-001", macchina: "TR-005" },
  { ricambio: "BT-002", macchina: "TR-007" },
  { ricambio: "BT-003", macchina: "TR-001" }, { ricambio: "BT-003", macchina: "TR-003" },
  { ricambio: "BT-004", macchina: "TR-004" }, { ricambio: "BT-004", macchina: "TR-008" },

  // Kit taglienti <-> decespugliatori
  { ricambio: "KT-001", macchina: "DC-001" },
  { ricambio: "KT-002", macchina: "DC-002" },
  { ricambio: "KT-003", macchina: "DC-003" }, { ricambio: "KT-003", macchina: "DC-004" },
  { ricambio: "KT-004", macchina: "DC-005" }, { ricambio: "KT-004", macchina: "DC-006" },
];

export const clientiSeed = [
  { ragioneSociale: "Azienda Agricola Rossi Mario", email: "rossi.mario@example-test.it", telefono: "0372 555001", partitaIva: "01234560191", scontoPercentuale: "5.00", note: "Cliente storico, zona Cremona" },
  { ragioneSociale: "Cooperativa Agricola San Martino", email: "acquisti@sanmartino-coop-test.it", telefono: "0376 555002", partitaIva: "01234560192", scontoPercentuale: "8.00", note: "Cooperativa, ordini ricorrenti" },
  { ragioneSociale: "Vivai Bianchi & Figli", email: "info@vivaibianchi-test.it", telefono: "045 555003", partitaIva: "01234560193", scontoPercentuale: "3.00", note: "Zona Verona" },
  { ragioneSociale: "Fattoria Verde Prato Srl", email: "amministrazione@verdeprato-test.it", telefono: "0523 555004", partitaIva: "01234560194", scontoPercentuale: "0.00", note: "Cliente nuovo" },
  { ragioneSociale: "Agriturismo Colle Ameno", email: "info@colleameno-test.it", telefono: "0577 555005", partitaIva: "01234560195", scontoPercentuale: "5.00", note: "Zona Siena" },
  { ragioneSociale: "Consorzio Agrario del Delta", email: "acquisti@consorziodelta-test.it", telefono: "0532 555006", partitaIva: "01234560196", scontoPercentuale: "10.00", note: "Volumi elevati, sconto massimo" },
  { ragioneSociale: "Azienda Agricola Bertolini Luca", email: "bertolini.luca@example-test.it", telefono: "030 555007", partitaIva: "01234560197", scontoPercentuale: "5.00", note: "Zona Brescia" },
  { ragioneSociale: "Frutteti della Val d'Orcia Srl", email: "info@valdorcia-frutteti-test.it", telefono: "0564 555008", partitaIva: "01234560198", scontoPercentuale: "3.00", note: "Zona Grosseto" },
  { ragioneSociale: "Cantina Sociale Colli Piacentini", email: "acquisti@collipiacentini-test.it", telefono: "0523 555009", partitaIva: "01234560199", scontoPercentuale: "8.00", note: "Zona Piacenza" },
  { ragioneSociale: "Vivaio Verde Natura", email: "info@verdenatura-test.it", telefono: "0543 555010", partitaIva: "01234560200", scontoPercentuale: "0.00", note: "Zona Forlì" },
];

export const storicoSeed: {
  numeroPreventivo: string;
  cliente: string;
  codice: string;
  quantita: string;
  prezzoUnitario: string;
  scontoPercentuale?: string;
  data: string;
}[] = [
  { numeroPreventivo: "2025-014", cliente: "Azienda Agricola Rossi Mario", codice: "CT-001", quantita: "2", prezzoUnitario: "18.00", scontoPercentuale: "5.00", data: "2025-03-10" },
  { numeroPreventivo: "2025-014", cliente: "Azienda Agricola Rossi Mario", codice: "BG-001", quantita: "1", prezzoUnitario: "24.00", scontoPercentuale: "5.00", data: "2025-03-10" },
  { numeroPreventivo: "2025-021", cliente: "Cooperativa Agricola San Martino", codice: "TR-002", quantita: "1", prezzoUnitario: "59900.00", scontoPercentuale: "8.00", data: "2025-04-02" },
  { numeroPreventivo: "2025-033", cliente: "Vivai Bianchi & Figli", codice: "MS-006", quantita: "1", prezzoUnitario: "259.00", scontoPercentuale: "3.00", data: "2025-05-15" },
  { numeroPreventivo: "2025-033", cliente: "Vivai Bianchi & Figli", codice: "CT-001", quantita: "1", prezzoUnitario: "18.00", scontoPercentuale: "3.00", data: "2025-05-15" },
  { numeroPreventivo: "2025-047", cliente: "Fattoria Verde Prato Srl", codice: "RE-002", quantita: "1", prezzoUnitario: "349.00", data: "2025-06-01" },
  { numeroPreventivo: "2025-052", cliente: "Agriturismo Colle Ameno", codice: "FO-002", quantita: "3", prezzoUnitario: "14.00", scontoPercentuale: "5.00", data: "2025-06-20" },
  { numeroPreventivo: "2025-052", cliente: "Agriturismo Colle Ameno", codice: "FA-002", quantita: "3", prezzoUnitario: "9.50", scontoPercentuale: "5.00", data: "2025-06-20" },
  { numeroPreventivo: "2025-061", cliente: "Consorzio Agrario del Delta", codice: "TR-005", quantita: "2", prezzoUnitario: "52300.00", scontoPercentuale: "10.00", data: "2025-07-05" },
  { numeroPreventivo: "2025-068", cliente: "Azienda Agricola Bertolini Luca", codice: "DC-003", quantita: "1", prezzoUnitario: "389.00", scontoPercentuale: "5.00", data: "2025-07-18" },
  { numeroPreventivo: "2025-068", cliente: "Azienda Agricola Bertolini Luca", codice: "TN-003", quantita: "2", prezzoUnitario: "9.00", scontoPercentuale: "5.00", data: "2025-07-18" },
  { numeroPreventivo: "2025-075", cliente: "Frutteti della Val d'Orcia Srl", codice: "TR-003", quantita: "1", prezzoUnitario: "64200.00", scontoPercentuale: "3.00", data: "2025-08-01" },
  { numeroPreventivo: "2025-082", cliente: "Cantina Sociale Colli Piacentini", codice: "MS-002", quantita: "2", prezzoUnitario: "459.00", scontoPercentuale: "8.00", data: "2025-08-14" },
  { numeroPreventivo: "2025-082", cliente: "Cantina Sociale Colli Piacentini", codice: "CT-002", quantita: "4", prezzoUnitario: "20.00", scontoPercentuale: "8.00", data: "2025-08-14" },
  { numeroPreventivo: "2025-082", cliente: "Cantina Sociale Colli Piacentini", codice: "BG-002", quantita: "2", prezzoUnitario: "27.00", scontoPercentuale: "8.00", data: "2025-08-14" },
  { numeroPreventivo: "2025-091", cliente: "Vivaio Verde Natura", codice: "RE-004", quantita: "1", prezzoUnitario: "329.00", data: "2025-09-02" },
  { numeroPreventivo: "2025-098", cliente: "Azienda Agricola Rossi Mario", codice: "FG-001", quantita: "2", prezzoUnitario: "10.00", scontoPercentuale: "5.00", data: "2025-09-20" },
  { numeroPreventivo: "2025-104", cliente: "Cooperativa Agricola San Martino", codice: "BT-001", quantita: "1", prezzoUnitario: "65.00", scontoPercentuale: "8.00", data: "2025-10-05" },
  { numeroPreventivo: "2025-111", cliente: "Vivai Bianchi & Figli", codice: "LM-002", quantita: "2", prezzoUnitario: "10.20", scontoPercentuale: "3.00", data: "2025-10-22" },
  { numeroPreventivo: "2025-118", cliente: "Consorzio Agrario del Delta", codice: "KT-002", quantita: "3", prezzoUnitario: "16.00", scontoPercentuale: "10.00", data: "2025-11-08" },
];

// password: default di sviluppo per i 2 utenti demo (account *-test.it fittizi), hashate
// con scrypt al seed (auth/password.ts). Non sono segreti reali; override in produzione via
// futura gestione utenti (T5.2+). Servono per il login Auth.js in demo (T5.1).
export const utentiSeed = [
  { nome: "Amministratore Sistema", email: "admin@rivenditore-test.it", ruolo: "admin" as const, password: "admin-demo" },
  { nome: "Operatore Mario Verdi", email: "operatore@rivenditore-test.it", ruolo: "operatore" as const, password: "operatore-demo" },
];

// credenzialiCifrate: nessuna cifratura reale implementata ancora (arriva con la
// logica di salvataggio casella in T1.x/T5.x). Placeholder esplicito, non un segreto vero.
export const CREDENZIALI_PLACEHOLDER = "SEED_PLACEHOLDER_NON_CIFRATO";

export const caselleSeed = [
  { nome: "Preventivi Macchine", provider: "imap" as const, indirizzo: "preventivi@rivenditore-test.it", credenzialiCifrate: CREDENZIALI_PLACEHOLDER, lookbackDays: 2 },
  { nome: "Ricambi", provider: "imap" as const, indirizzo: "ricambi@rivenditore-test.it", credenzialiCifrate: CREDENZIALI_PLACEHOLDER, lookbackDays: 2 },
  { nome: "Amministrazione", provider: "imap" as const, indirizzo: "amministrazione@rivenditore-test.it", credenzialiCifrate: CREDENZIALI_PLACEHOLDER, lookbackDays: 2 },
];
