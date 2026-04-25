import type { Document } from '../types.js'

export const documentStore = new Map<string, Document>([
  [
    'X',
    {
      id: 'X',
      titre: 'Rapport Annuel',
      contenu: 'Contenu confidentiel du rapport annuel 2026.',
      owner: 'jean',
    },
  ],
  [
    'Y',
    {
      id: 'Y',
      titre: 'Note Interne',
      contenu: "Note interne de l'équipe.",
      owner: 'jean',
    },
  ],
])
