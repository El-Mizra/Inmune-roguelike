// Tiendas: médula ósea (entre partidas, con citocinas) y ganglio linfático
// (dentro de la partida, con proteínas). Todo basado en biología real.

// Mejoras permanentes que vende la célula madre (se pagan con citocinas).
export const MARROW_ITEMS = [
  {
    id: 'hp',
    cost: [40, 90, 160],
    name: { es: 'Médula fuerte', en: 'Strong marrow' },
    desc: { es: '+1 de integridad máxima en cada partida.', en: '+1 max integrity every run.' },
    fact: {
      es: 'La médula ósea produce cada día miles de millones de células sanguíneas a partir de células madre.',
      en: 'Bone marrow makes billions of blood cells every day from stem cells.',
    },
  },
  {
    id: 'atp',
    cost: [30, 70, 120],
    name: { es: 'Más mitocondrias', en: 'More mitochondria' },
    desc: { es: '+15 de ATP máximo y +10% de regeneración.', en: '+15 max ATP and +10% regeneration.' },
    fact: {
      es: 'Las mitocondrias son las "centrales eléctricas" de la célula: fabrican casi todo su ATP.',
      en: 'Mitochondria are the cell\'s "power plants": they make most of its ATP.',
    },
  },
  {
    id: 'armor',
    cost: [60, 140],
    name: { es: 'Membrana reforzada', en: 'Reinforced membrane' },
    desc: { es: '+1 de membrana máxima.', en: '+1 max membrane.' },
    fact: {
      es: 'La membrana celular es una doble capa de lípidos que separa a la célula de su entorno.',
      en: 'The cell membrane is a lipid bilayer that separates the cell from its surroundings.',
    },
  },
  {
    id: 'startProt',
    cost: [50, 110],
    name: { es: 'Reservas de aminoácidos', en: 'Amino acid reserves' },
    desc: { es: 'Empiezas la partida con 15 proteínas más.', en: 'Start each run with 15 more proteins.' },
    fact: {
      es: 'Las proteínas se fabrican uniendo aminoácidos; los anticuerpos y las citocinas son proteínas.',
      en: 'Proteins are built by linking amino acids; antibodies and cytokines are proteins.',
    },
  },
  {
    id: 'startUp',
    cost: [200],
    name: { es: 'Célula preactivada', en: 'Pre-activated cell' },
    desc: { es: 'Empiezas la partida con una molécula al azar.', en: 'Start each run with a random molecule.' },
    fact: {
      es: 'Algunas células inmunes salen de la médula ya "preparadas" (inmunidad entrenada) y responden más rápido.',
      en: 'Some immune cells leave the marrow already "primed" (trained immunity) and respond faster.',
    },
  },
];

// Acompañantes que se compran en el ganglio linfático (máximo 2 a la vez).
export const HELPERS = {
  platelet: {
    texture: 'h_platelet',
    name: { es: 'Plaqueta acompañante', en: 'Platelet buddy' },
    desc: { es: 'Te cura 1 cada 2 salas que limpias. Nv. 2: cada sala. Nv. 3: también repara 1 de membrana.', en: 'Heals you 1 every 2 rooms you clear. Lv 2: every room. Lv 3: also restores 1 membrane.' },
    fact: {
      es: 'Las plaquetas son fragmentos de células que tapan heridas y liberan señales que atraen a las células inmunes.',
      en: 'Platelets are cell fragments that plug wounds and release signals that attract immune cells.',
    },
  },
  dendritic: {
    texture: 'h_dendritic',
    name: { es: 'Célula dendrítica', en: 'Dendritic cell' },
    desc: { es: 'Marca a un enemigo cercano cada 3 s: recibe +30% de daño. Con más nivel, marca más seguido.', en: 'Tags a nearby enemy every 3 s: +30% damage taken. Higher levels tag more often.' },
    fact: {
      es: 'Las células dendríticas capturan trozos del enemigo y se los "enseñan" a los linfocitos para que lo reconozcan.',
      en: 'Dendritic cells capture pieces of the enemy and "show" them to lymphocytes so they recognize it.',
    },
  },
  complement: {
    texture: 'h_orb',
    name: { es: 'Complemento', en: 'Complement' },
    desc: { es: '2 esferas giran a tu alrededor: dañan al contacto y bloquean disparos. +1 esfera por nivel.', en: '2 orbs circle you: they damage on contact and block shots. +1 orb per level.' },
    fact: {
      es: 'El complemento es un grupo de proteínas de la sangre que se ensamblan y perforan la membrana de los microbios.',
      en: 'Complement is a group of blood proteins that assemble and punch holes in microbial membranes.',
    },
  },
  mast: {
    texture: 'h_mast',
    name: { es: 'Mastocito', en: 'Mast cell' },
    desc: { es: 'Cada 6 s libera histamina: frena a los enemigos cercanos. Con más nivel, más seguido y más lejos.', en: 'Releases histamine every 6 s: slows nearby enemies. Higher levels: more often and wider.' },
    fact: {
      es: 'Los mastocitos guardan histamina en sus gránulos; es la responsable de la hinchazón y la picazón de las alergias.',
      en: 'Mast cells store histamine in their granules; it causes the swelling and itching of allergies.',
    },
  },
};
export const MAX_HELPERS = 2;
// Comprar un acompañante que ya tienes lo sube de nivel (hasta 3); con los dos
// huecos llenos, uno nuevo reemplaza al más antiguo.
export const HELPER_MAX_LV = 3;
export const helperCost = (base, lv = 0) => base + 15 * lv;

// Lo que vende el ganglio linfático (se paga con proteínas).
export const NODE_ITEMS = [
  {
    id: 'platelets',
    cost: 12,
    name: { es: 'Plaquetas', en: 'Platelets' },
    desc: { es: 'Recupera 2 de integridad.', en: 'Restore 2 integrity.' },
  },
  {
    id: 'glucose',
    cost: 8,
    name: { es: 'Glucosa', en: 'Glucose' },
    desc: { es: 'Llena tu ATP.', en: 'Fill your ATP.' },
  },
  {
    id: 'membrane',
    cost: 10,
    name: { es: 'Lípidos de membrana', en: 'Membrane lipids' },
    desc: { es: 'Recupera toda tu membrana.', en: 'Restore all your membrane.' },
  },
  {
    id: 'molecule',
    cost: 45,
    name: { es: 'Molécula al azar', en: 'Random molecule' },
    desc: { es: 'Una mejora al azar de las que aún no tienes.', en: 'A random upgrade you do not have yet.' },
  },
  ...Object.keys(HELPERS).map((h) => ({ id: `helper_${h}`, helper: h, cost: { platelet: 35, dendritic: 40, complement: 50, mast: 40 }[h] })),
];

// La molécula al azar sube de precio con cada compra en la partida: así
// comprarla es una decisión y no se acaba con todas las mejoras.
export const moleculeCost = (bought = 0) => [45, 65, 90, 120][bought] ?? 120 + 30 * (bought - 3);

// Precio de una vacuna (célula dendrítica de la médula ósea).
export const vaccineCost = (def) => (def.boss ? 80 : 40);
