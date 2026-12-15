import { ThemeMode } from '../types/finance';

export interface ThemeOptionItem {
  id: ThemeMode;
  pairedId: ThemeMode;
  familyId: string;
  mode: 'light' | 'dark';
  collection: string;
  label: string;
  shortLabel: string;
  description: string;
  swatchBg: string;
  swatchSurface: string;
  swatchAccent: string;
  swatchSecondary: string;
}

export interface ThemeFamilyItem {
  id: string;
  name: string;
  collection: string;
  description: string;
  isNew?: boolean;
  lightId: ThemeMode;
  darkId: ThemeMode;
}

export const THEME_FAMILIES: ThemeFamilyItem[] = [
  // Colección Nueva & Editorial (10 familias nuevas / emparejadas)
  {
    id: 'champagne',
    name: 'Champagne Seda',
    collection: 'Editorial Lujo',
    description: 'Marfil tibio y bronce satinado en día; espresso aterciopelado y oro suave en noche.',
    isNew: true,
    lightId: 'champagne',
    darkId: 'dark-champagne',
  },
  {
    id: 'cherry',
    name: 'Cereza Terciopelo',
    collection: 'Editorial Lujo',
    description: 'Porcelana alabastro con carmesí vino en día; terciopelo negro con rubí en noche.',
    isNew: true,
    lightId: 'cherry',
    darkId: 'dark-cherry',
  },
  {
    id: 'ocean',
    name: 'Océano Egeo',
    collection: 'Fintech Cristal',
    description: 'Bruma marina turquesa en día; abismo atlántico con cian cristalino en noche.',
    isNew: true,
    lightId: 'ocean',
    darkId: 'dark-ocean',
  },
  {
    id: 'cobalt',
    name: 'Índigo Klein',
    collection: 'Fintech Cristal',
    description: 'Porcelana fría con azul Klein puro en día; noche cobalto con zafiro vibrante en noche.',
    isNew: true,
    lightId: 'cobalt',
    darkId: 'dark-cobalt',
  },
  {
    id: 'plum',
    name: 'Ciruela Imperial',
    collection: 'Editorial Lujo',
    description: 'Malva ceniza con berenjena real en día; noche ciruela con orquídea satinada en noche.',
    isNew: true,
    lightId: 'plum',
    darkId: 'dark-plum',
  },
  {
    id: 'matcha',
    name: 'Matcha & Bambú',
    collection: 'Orgánico & Calma',
    description: 'Papel washi cálido con oliva matcha en día; carbón bambú con té verde en noche.',
    isNew: true,
    lightId: 'matcha',
    darkId: 'dark-matcha',
  },
  {
    id: 'copper',
    name: 'Cobre & Óxido',
    collection: 'Arquitectónico',
    description: 'Lino piedra con cobre bruñido en día; hierro forjado con ámbar cobrizo en noche.',
    isNew: true,
    lightId: 'copper',
    darkId: 'dark-copper',
  },
  {
    id: 'nordic',
    name: 'Fiordo Nórdico',
    collection: 'Arquitectónico',
    description: 'Niebla ártica con pizarra azulada en día; medianoche boreal con hielo ártico en noche.',
    isNew: true,
    lightId: 'nordic',
    darkId: 'dark-nordic',
  },
  {
    id: 'pro',
    name: 'Studio Carbono',
    collection: 'Arquitectónico',
    description: 'Blanco ártico limpio con violeta estudio en día; negro carbono y titanio en noche.',
    isNew: true,
    lightId: 'pro',
    darkId: 'dark-pro',
  },
  // Colección Financiera Especializada
  {
    id: 'neobank',
    name: 'Neo-Bank Ártico',
    collection: 'Fintech Cristal',
    description: 'Blanco polar y azul institucional en día; abismo espacial y cian en noche.',
    lightId: 'neobank',
    darkId: 'dark-neobank',
  },
  {
    id: 'wealth',
    name: 'Banca Privada',
    collection: 'Editorial Lujo',
    description: 'Pergamino suizo con borgoña reserva en día; medianoche suiza con oro mate en noche.',
    lightId: 'wealth',
    darkId: 'dark-wealth',
  },
  {
    id: 'eco',
    name: 'Salvia Nórdica',
    collection: 'Orgánico & Calma',
    description: 'Hueso orgánico con salvia profunda en día; bosque nocturno con salvia en noche.',
    lightId: 'eco',
    darkId: 'dark-eco',
  },
  {
    id: 'corporate',
    name: 'Monolito Suizo',
    collection: 'Arquitectónico',
    description: 'Alabastro de precisión con bermellón en día; obsidiana pura con naranja terminal en noche.',
    lightId: 'corporate',
    darkId: 'dark-corporate',
  },
  // Colección Clásica Refinada
  {
    id: 'rose',
    name: 'Rosa París',
    collection: 'Clásico Refinado',
    description: 'Marfil cálido con rosa empolvado en día; carbono con rosé satinado en noche.',
    lightId: 'rose',
    darkId: 'dark-rose',
  },
  {
    id: 'lavender',
    name: 'Lavanda Real',
    collection: 'Clásico Refinado',
    description: 'Perla suave con violeta lila en día; carbono profundo con amatista en noche.',
    lightId: 'lavender',
    darkId: 'dark-purple',
  },
  {
    id: 'emerald',
    name: 'Esmeralda Jade',
    collection: 'Orgánico & Calma',
    description: 'Menta botánica con verde jade en día; carbono con esmeralda luminosa en noche.',
    lightId: 'emerald',
    darkId: 'dark-emerald',
  },
  {
    id: 'peach',
    name: 'Terracota & Ámbar',
    collection: 'Clásico Refinado',
    description: 'Crema cálida con coral durazno en día; ónix profundo con dorado ámbar en noche.',
    lightId: 'peach',
    darkId: 'dark-gold',
  },
  {
    id: 'masculine',
    name: 'Zafiro Ejecutivo',
    collection: 'Clásico Refinado',
    description: 'Blanco hielo con azul marino en día; grafito mate con acero e índigo en noche.',
    lightId: 'masculine',
    darkId: 'dark',
  },
];

export const THEME_OPTIONS: ThemeOptionItem[] = [
  // =========================================================================
  // 1. CHAMPAGNE SEDA (NUEVO)
  // =========================================================================
  {
    id: 'champagne',
    pairedId: 'dark-champagne',
    familyId: 'champagne',
    mode: 'light',
    collection: 'Editorial Lujo',
    label: 'Champagne Seda (Claro)',
    shortLabel: 'Champagne Claro',
    description: 'Marfil seda cálido con bronce espresso y toques champagne.',
    swatchBg: '#F9F6F0',
    swatchSurface: '#FFFFFF',
    swatchAccent: '#8C6239',
    swatchSecondary: '#C29B59',
  },
  {
    id: 'dark-champagne',
    pairedId: 'champagne',
    familyId: 'champagne',
    mode: 'dark',
    collection: 'Editorial Lujo',
    label: 'Champagne Seda (Oscuro)',
    shortLabel: 'Champagne Oscuro',
    description: 'Espresso aterciopelado con bronce dorado y arena cálida.',
    swatchBg: '#090706',
    swatchSurface: '#15110E',
    swatchAccent: '#A67A44',
    swatchSecondary: '#DFC08E',
  },
  // =========================================================================
  // 2. CEREZA TERCIOPELO (NUEVO)
  // =========================================================================
  {
    id: 'cherry',
    pairedId: 'dark-cherry',
    familyId: 'cherry',
    mode: 'light',
    collection: 'Editorial Lujo',
    label: 'Cereza Terciopelo (Claro)',
    shortLabel: 'Cereza Claro',
    description: 'Porcelana alabastro con carmesí cereza y acentos vino suave.',
    swatchBg: '#FCF7F8',
    swatchSurface: '#FFFFFF',
    swatchAccent: '#9F1239',
    swatchSecondary: '#BE185D',
  },
  {
    id: 'dark-cherry',
    pairedId: 'cherry',
    familyId: 'cherry',
    mode: 'dark',
    collection: 'Editorial Lujo',
    label: 'Cereza Terciopelo (Oscuro)',
    shortLabel: 'Cereza Oscuro',
    description: 'Terciopelo negro cereza con rubí satinado y rosa frambuesa.',
    swatchBg: '#090507',
    swatchSurface: '#160E12',
    swatchAccent: '#BE185D',
    swatchSecondary: '#FB7185',
  },
  // =========================================================================
  // 3. OCÉANO EGEO (NUEVO)
  // =========================================================================
  {
    id: 'ocean',
    pairedId: 'dark-ocean',
    familyId: 'ocean',
    mode: 'light',
    collection: 'Fintech Cristal',
    label: 'Océano Egeo (Claro)',
    shortLabel: 'Océano Claro',
    description: 'Bruma marina cristalina con azul egeo y turquesa aguamarina.',
    swatchBg: '#F2F9FB',
    swatchSurface: '#FFFFFF',
    swatchAccent: '#0369A1',
    swatchSecondary: '#0D9488',
  },
  {
    id: 'dark-ocean',
    pairedId: 'ocean',
    familyId: 'ocean',
    mode: 'dark',
    collection: 'Fintech Cristal',
    label: 'Océano Egeo (Oscuro)',
    shortLabel: 'Océano Oscuro',
    description: 'Abismo atlántico con azul cerúleo y destellos aguamarina.',
    swatchBg: '#04090E',
    swatchSurface: '#0D1721',
    swatchAccent: '#0284C7',
    swatchSecondary: '#2DD4BF',
  },
  // =========================================================================
  // 4. ÍNDIGO KLEIN (NUEVO)
  // =========================================================================
  {
    id: 'cobalt',
    pairedId: 'dark-cobalt',
    familyId: 'cobalt',
    mode: 'light',
    collection: 'Fintech Cristal',
    label: 'Índigo Klein (Claro)',
    shortLabel: 'Índigo Claro',
    description: 'Porcelana fría minimalista con azul Klein eléctrico y pizarra.',
    swatchBg: '#F5F7FC',
    swatchSurface: '#FFFFFF',
    swatchAccent: '#1D4ED8',
    swatchSecondary: '#4F46E5',
  },
  {
    id: 'dark-cobalt',
    pairedId: 'cobalt',
    familyId: 'cobalt',
    mode: 'dark',
    collection: 'Fintech Cristal',
    label: 'Índigo Klein (Oscuro)',
    shortLabel: 'Índigo Oscuro',
    description: 'Noche cobalto profunda con azul eléctrico y violeta zafiro.',
    swatchBg: '#05070F',
    swatchSurface: '#0E1326',
    swatchAccent: '#2563EB',
    swatchSecondary: '#60A5FA',
  },
  // =========================================================================
  // 5. CIRUELA IMPERIAL (NUEVO)
  // =========================================================================
  {
    id: 'plum',
    pairedId: 'dark-plum',
    familyId: 'plum',
    mode: 'light',
    collection: 'Editorial Lujo',
    label: 'Ciruela Imperial (Claro)',
    shortLabel: 'Ciruela Claro',
    description: 'Malva pálido sedoso con berenjena real y acentos orquídea.',
    swatchBg: '#FAF6FA',
    swatchSurface: '#FFFFFF',
    swatchAccent: '#701A75',
    swatchSecondary: '#A21CAF',
  },
  {
    id: 'dark-plum',
    pairedId: 'plum',
    familyId: 'plum',
    mode: 'dark',
    collection: 'Editorial Lujo',
    label: 'Ciruela Imperial (Oscuro)',
    shortLabel: 'Ciruela Oscuro',
    description: 'Noche berenjena con magenta ciruela y malva luminoso.',
    swatchBg: '#08050A',
    swatchSurface: '#160F1A',
    swatchAccent: '#9333EA',
    swatchSecondary: '#E879F9',
  },
  // =========================================================================
  // 6. MATCHA & BAMBÚ (NUEVO)
  // =========================================================================
  {
    id: 'matcha',
    pairedId: 'dark-matcha',
    familyId: 'matcha',
    mode: 'light',
    collection: 'Orgánico & Calma',
    label: 'Matcha & Bambú (Claro)',
    shortLabel: 'Matcha Claro',
    description: 'Papel washi cálido con verde matcha y musgo sutil.',
    swatchBg: '#F7F8F3',
    swatchSurface: '#FFFFFF',
    swatchAccent: '#4D7C0F',
    swatchSecondary: '#65A30D',
  },
  {
    id: 'dark-matcha',
    pairedId: 'matcha',
    familyId: 'matcha',
    mode: 'dark',
    collection: 'Orgánico & Calma',
    label: 'Matcha & Bambú (Oscuro)',
    shortLabel: 'Matcha Oscuro',
    description: 'Carbón bambú orgánico con verde oliva y té matcha luminoso.',
    swatchBg: '#060805',
    swatchSurface: '#11160E',
    swatchAccent: '#4D7C0F',
    swatchSecondary: '#A3E635',
  },
  // =========================================================================
  // 7. COBRE & ÓXIDO (NUEVO)
  // =========================================================================
  {
    id: 'copper',
    pairedId: 'dark-copper',
    familyId: 'copper',
    mode: 'light',
    collection: 'Arquitectónico',
    label: 'Cobre & Óxido (Claro)',
    shortLabel: 'Cobre Claro',
    description: 'Lino mineral con cobre bruñido y arcilla tostada.',
    swatchBg: '#FAF6F3',
    swatchSurface: '#FFFFFF',
    swatchAccent: '#9A3412',
    swatchSecondary: '#C2410C',
  },
  {
    id: 'dark-copper',
    pairedId: 'copper',
    familyId: 'copper',
    mode: 'dark',
    collection: 'Arquitectónico',
    label: 'Cobre & Óxido (Oscuro)',
    shortLabel: 'Cobre Oscuro',
    description: 'Hierro forjado oscuro con cobre bruñido y destellos ámbar.',
    swatchBg: '#080605',
    swatchSurface: '#17110E',
    swatchAccent: '#B45309',
    swatchSecondary: '#FB923C',
  },
  // =========================================================================
  // 8. FIORDO NÓRDICO (NUEVO)
  // =========================================================================
  {
    id: 'nordic',
    pairedId: 'dark-nordic',
    familyId: 'nordic',
    mode: 'light',
    collection: 'Arquitectónico',
    label: 'Fiordo Nórdico (Claro)',
    shortLabel: 'Fiordo Claro',
    description: 'Niebla escandinava con pizarra glaciar y azul fiordo.',
    swatchBg: '#F4F7F9',
    swatchSurface: '#FFFFFF',
    swatchAccent: '#335C75',
    swatchSecondary: '#475569',
  },
  {
    id: 'dark-nordic',
    pairedId: 'nordic',
    familyId: 'nordic',
    mode: 'dark',
    collection: 'Arquitectónico',
    label: 'Fiordo Nórdico (Oscuro)',
    shortLabel: 'Fiordo Oscuro',
    description: 'Medianoche boreal con azul acero glaciar y escarcha suave.',
    swatchBg: '#06090C',
    swatchSurface: '#10171E',
    swatchAccent: '#2B6282',
    swatchSecondary: '#7DD3FC',
  },
  // =========================================================================
  // 9. STUDIO CARBONO (NUEVO PAR CLARO PARA DARK-PRO)
  // =========================================================================
  {
    id: 'pro',
    pairedId: 'dark-pro',
    familyId: 'pro',
    mode: 'light',
    collection: 'Arquitectónico',
    label: 'Studio Carbono (Claro)',
    shortLabel: 'Studio Claro',
    description: 'Blanco ártico minimalista con violeta eléctrico y esmeralda.',
    swatchBg: '#F7F7FA',
    swatchSurface: '#FFFFFF',
    swatchAccent: '#5E43F3',
    swatchSecondary: '#10B981',
  },
  {
    id: 'dark-pro',
    pairedId: 'pro',
    familyId: 'pro',
    mode: 'dark',
    collection: 'Arquitectónico',
    label: 'Studio Carbono (Oscuro)',
    shortLabel: 'Studio Oscuro',
    description: 'Negro carbono puro con grafito, titanio y violeta eléctrico.',
    swatchBg: '#050507',
    swatchSurface: '#131318',
    swatchAccent: '#6D4AFF',
    swatchSecondary: '#34D399',
  },
  // =========================================================================
  // 10. NEO-BANK ÁRTICO
  // =========================================================================
  {
    id: 'neobank',
    pairedId: 'dark-neobank',
    familyId: 'neobank',
    mode: 'light',
    collection: 'Fintech Cristal',
    label: 'Neo-Bank Ártico (Claro)',
    shortLabel: 'Neo-Bank Claro',
    description: 'Blanco polar tecnológico con azul eléctrico y cian cuántico.',
    swatchBg: '#F4F7FB',
    swatchSurface: '#FFFFFF',
    swatchAccent: '#0052FF',
    swatchSecondary: '#0891B2',
  },
  {
    id: 'dark-neobank',
    pairedId: 'neobank',
    familyId: 'neobank',
    mode: 'dark',
    collection: 'Fintech Cristal',
    label: 'Neo-Bank Ártico (Oscuro)',
    shortLabel: 'Neo-Bank Oscuro',
    description: 'Obsidiana espacial con pizarra criogénica, cian e índigo.',
    swatchBg: '#04070D',
    swatchSurface: '#0D131F',
    swatchAccent: '#0891B2',
    swatchSecondary: '#22D3EE',
  },
  // =========================================================================
  // 11. BANCA PRIVADA
  // =========================================================================
  {
    id: 'wealth',
    pairedId: 'dark-wealth',
    familyId: 'wealth',
    mode: 'light',
    collection: 'Editorial Lujo',
    label: 'Banca Privada (Claro)',
    shortLabel: 'Patrimonio Claro',
    description: 'Pergamino suizo cálido con borgoña reserva y bronce mate.',
    swatchBg: '#FAF6F0',
    swatchSurface: '#FFFFFF',
    swatchAccent: '#7F1D3A',
    swatchSecondary: '#9A6E27',
  },
  {
    id: 'dark-wealth',
    pairedId: 'wealth',
    familyId: 'wealth',
    mode: 'dark',
    collection: 'Editorial Lujo',
    label: 'Banca Privada (Oscuro)',
    shortLabel: 'Patrimonio Oscuro',
    description: 'Azul medianoche suizo con oro centurión y rubí burdeos.',
    swatchBg: '#050811',
    swatchSurface: '#0E1422',
    swatchAccent: '#A87B16',
    swatchSecondary: '#E6C762',
  },
  // =========================================================================
  // 12. SALVIA NÓRDICA (ECO)
  // =========================================================================
  {
    id: 'eco',
    pairedId: 'dark-eco',
    familyId: 'eco',
    mode: 'light',
    collection: 'Orgánico & Calma',
    label: 'Salvia Nórdica (Claro)',
    shortLabel: 'Salvia Claro',
    description: 'Blanco hueso orgánico con verde salvia y arcilla terracota.',
    swatchBg: '#F6F5F0',
    swatchSurface: '#FFFFFF',
    swatchAccent: '#2D6A4F',
    swatchSecondary: '#9C6644',
  },
  {
    id: 'dark-eco',
    pairedId: 'eco',
    familyId: 'eco',
    mode: 'dark',
    collection: 'Orgánico & Calma',
    label: 'Salvia Nórdica (Oscuro)',
    shortLabel: 'Salvia Oscuro',
    description: 'Bosque nocturno botánico con salvia luminoso y ocre tierra.',
    swatchBg: '#050806',
    swatchSurface: '#0F1612',
    swatchAccent: '#2D7A56',
    swatchSecondary: '#52B788',
  },
  // =========================================================================
  // 13. MONOLITO SUIZO (CORPORATE)
  // =========================================================================
  {
    id: 'corporate',
    pairedId: 'dark-corporate',
    familyId: 'corporate',
    mode: 'light',
    collection: 'Arquitectónico',
    label: 'Monolito Suizo (Claro)',
    shortLabel: 'Monolito Claro',
    description: 'Alabastro neutro de precisión con acento bermellón suizo.',
    swatchBg: '#F7F7F8',
    swatchSurface: '#FFFFFF',
    swatchAccent: '#D92D20',
    swatchSecondary: '#18181B',
  },
  {
    id: 'dark-corporate',
    pairedId: 'corporate',
    familyId: 'corporate',
    mode: 'dark',
    collection: 'Arquitectónico',
    label: 'Monolito Suizo (Oscuro)',
    shortLabel: 'Monolito Oscuro',
    description: 'Acero monocromático puro con naranja terminal institucional.',
    swatchBg: '#050505',
    swatchSurface: '#121214',
    swatchAccent: '#D9480F',
    swatchSecondary: '#FF6B2B',
  },
  // =========================================================================
  // 14. ROSA PARÍS
  // =========================================================================
  {
    id: 'rose',
    pairedId: 'dark-rose',
    familyId: 'rose',
    mode: 'light',
    collection: 'Clásico Refinado',
    label: 'Rosa París (Claro)',
    shortLabel: 'Rosa Claro',
    description: 'Marfil cálido con rosa empolvado, blush y lavanda suave.',
    swatchBg: '#FDFBF9',
    swatchSurface: '#FFFFFF',
    swatchAccent: '#C25E79',
    swatchSecondary: '#8A79A6',
  },
  {
    id: 'dark-rose',
    pairedId: 'rose',
    familyId: 'rose',
    mode: 'dark',
    collection: 'Clásico Refinado',
    label: 'Rosa París (Oscuro)',
    shortLabel: 'Rosa Oscuro',
    description: 'Negro carbono aterciopelado con rosé gold y malva.',
    swatchBg: '#060607',
    swatchSurface: '#131114',
    swatchAccent: '#C95D78',
    swatchSecondary: '#E5A19C',
  },
  // =========================================================================
  // 15. LAVANDA REAL
  // =========================================================================
  {
    id: 'lavender',
    pairedId: 'dark-purple',
    familyId: 'lavender',
    mode: 'light',
    collection: 'Clásico Refinado',
    label: 'Lavanda Real (Claro)',
    shortLabel: 'Lavanda Claro',
    description: 'Perla suave con violeta imperial, lila y malva.',
    swatchBg: '#FAF8FF',
    swatchSurface: '#FFFFFF',
    swatchAccent: '#7C3AED',
    swatchSecondary: '#C026D3',
  },
  {
    id: 'dark-purple',
    pairedId: 'lavender',
    familyId: 'lavender',
    mode: 'dark',
    collection: 'Clásico Refinado',
    label: 'Lavanda Real (Oscuro)',
    shortLabel: 'Lavanda Oscuro',
    description: 'Negro carbono con púrpura amatista y magenta sutil.',
    swatchBg: '#060608',
    swatchSurface: '#131118',
    swatchAccent: '#9333EA',
    swatchSecondary: '#C084FC',
  },
  // =========================================================================
  // 16. ESMERALDA JADE
  // =========================================================================
  {
    id: 'emerald',
    pairedId: 'dark-emerald',
    familyId: 'emerald',
    mode: 'light',
    collection: 'Orgánico & Calma',
    label: 'Esmeralda Jade (Claro)',
    shortLabel: 'Esmeralda Claro',
    description: 'Fondo fresco botánico con verde esmeralda y menta suave.',
    swatchBg: '#F7FBF9',
    swatchSurface: '#FFFFFF',
    swatchAccent: '#0D9488',
    swatchSecondary: '#0284C7',
  },
  {
    id: 'dark-emerald',
    pairedId: 'emerald',
    familyId: 'emerald',
    mode: 'dark',
    collection: 'Orgánico & Calma',
    label: 'Esmeralda Jade (Oscuro)',
    shortLabel: 'Esmeralda Oscuro',
    description: 'Carbono profundo con acentos esmeralda y turquesa.',
    swatchBg: '#050606',
    swatchSurface: '#111514',
    swatchAccent: '#059669',
    swatchSecondary: '#34D399',
  },
  // =========================================================================
  // 17. TERRACOTA & ÁMBAR
  // =========================================================================
  {
    id: 'peach',
    pairedId: 'dark-gold',
    familyId: 'peach',
    mode: 'light',
    collection: 'Clásico Refinado',
    label: 'Terracota & Ámbar (Claro)',
    shortLabel: 'Terracota Claro',
    description: 'Crema cálida con coral rosado, durazno y terracota.',
    swatchBg: '#FFFDFB',
    swatchSurface: '#FFFFFF',
    swatchAccent: '#D95B43',
    swatchSecondary: '#D97706',
  },
  {
    id: 'dark-gold',
    pairedId: 'peach',
    familyId: 'peach',
    mode: 'dark',
    collection: 'Clásico Refinado',
    label: 'Terracota & Ámbar (Oscuro)',
    shortLabel: 'Ámbar Oscuro',
    description: 'Ónix de lujo con acentos dorado champán y ámbar.',
    swatchBg: '#060605',
    swatchSurface: '#141311',
    swatchAccent: '#B87814',
    swatchSecondary: '#FBBF24',
  },
  // =========================================================================
  // 18. ZAFIRO EJECUTIVO
  // =========================================================================
  {
    id: 'masculine',
    pairedId: 'dark',
    familyId: 'masculine',
    mode: 'light',
    collection: 'Clásico Refinado',
    label: 'Zafiro Ejecutivo (Claro)',
    shortLabel: 'Zafiro Claro',
    description: 'Blanco hielo con azul marino ejecutivo, acero e índigo.',
    swatchBg: '#F4F6F9',
    swatchSurface: '#FFFFFF',
    swatchAccent: '#1E40AF',
    swatchSecondary: '#4338CA',
  },
  {
    id: 'dark',
    pairedId: 'masculine',
    familyId: 'masculine',
    mode: 'dark',
    collection: 'Clásico Refinado',
    label: 'Zafiro Ejecutivo (Oscuro)',
    shortLabel: 'Zafiro Oscuro',
    description: 'Negro carbón con antracita, titanio e índigo ejecutivo.',
    swatchBg: '#060608',
    swatchSurface: '#131419',
    swatchAccent: '#4F46E5',
    swatchSecondary: '#818CF8',
  },
];

export const VALID_THEME_MODE_SET = new Set<ThemeMode>(
  THEME_OPTIONS.map((t) => t.id)
);

export function getThemeOptionById(id?: ThemeMode | null): ThemeOptionItem {
  return (
    THEME_OPTIONS.find((t) => t.id === id) ||
    THEME_OPTIONS.find((t) => t.id === 'rose')!
  );
}
