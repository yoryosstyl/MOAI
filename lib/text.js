// Greek-aware uppercase: Greek capitals drop the tonos (ΔΗΜΙΟΥΡΓΟΙ, not
// ΔΗΜΙΟΥΡΓΟΊ). JavaScript's toUpperCase keeps accents, so strip the combining
// acute after uppercasing. Diaeresis is kept (ϊ → Ϊ), as Greek convention wants.
export const upper = (s) =>
  String(s ?? '')
    .toUpperCase()
    .normalize('NFD')
    .replace(/́/g, '')
    .normalize('NFC');
