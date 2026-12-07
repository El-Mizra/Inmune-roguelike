import { Save, memoryTier } from '../systems/storage.js';
import { BOSS_IDS } from './zones.js';

// Células jugables. Por ahora solo el neutrófilo; el resto aparece como
// "próximamente" para mostrar la dirección del juego.

export const CELLS = {
  neutrophil: {
    playable: true,
    texture: 'neutrophil',
    podColor: 0xdcb4c8,
    name: { es: 'Neutrófilo', en: 'Neutrophil' },
    branch: 'innate',
    stats: {
      maxHp: 5,
      maxArmor: 3,
      maxAtp: 100,
      speed: 106,
      damage: 2,
      fireRate: 4.2, // disparos por segundo
      bulletSpeed: 230,
      spread: 0.06,
      range: 190,
    },
    weapon: {
      type: 'projectile',
      name: { es: 'Gránulos de defensinas', en: 'Defensin granules' },
      desc: {
        es: 'Dispara gránulos cargados de péptidos antimicrobianos.',
        en: 'Fires granules loaded with antimicrobial peptides.',
      },
    },
    skill: {
      id: 'net',
      short: 'NET',
      cost: 35,
      cooldown: 9000,
      duration: 4500,
      radius: 54,
      name: { es: 'NET · Trampa extracelular', en: 'NET · Extracellular trap' },
      desc: {
        es: 'Lanza una red de ADN y enzimas que atrapa y daña a todo lo que toca. Triple daño contra hifas.',
        en: 'Casts a web of DNA and enzymes that traps and damages everything it touches. Triple damage to hyphae.',
      },
    },
    summary: {
      es: 'El primero en llegar. Rápido, numeroso y dispuesto a sacrificarse.',
      en: 'First to arrive. Fast, numerous and willing to sacrifice itself.',
    },
    facts: {
      es: [
        'Es el glóbulo blanco más abundante: la médula ósea produce unos 100 mil millones al día.',
        'Llega en minutos a una herida siguiendo señales químicas como la IL-8 (quimiotaxis).',
        'Su núcleo tiene de 3 a 5 lóbulos y su citoplasma está lleno de gránulos con enzimas y péptidos antimicrobianos.',
        'Puede liberar su propio ADN como una red (NETosis), a menudo muriendo en el proceso.',
        'El pus está formado en gran parte por neutrófilos muertos.',
      ],
      en: [
        'It is the most abundant white blood cell: bone marrow makes about 100 billion every day.',
        'It reaches a wound within minutes by following chemical signals like IL-8 (chemotaxis).',
        'Its nucleus has 3 to 5 lobes and its cytoplasm is packed with granules full of enzymes and antimicrobial peptides.',
        'It can release its own DNA as a web (NETosis), often dying in the process.',
        'Pus is largely made of dead neutrophils.',
      ],
    },
  },
  macrophage: {
    playable: true,
    unlock: {
      check: (s) => s.runs >= 1,
      progress: (s) => [s.runs, 1],
      text: { es: 'Completa 1 partida (ganes o pierdas).', en: 'Finish 1 run (win or lose).' },
    },
    texture: 'macrophage',
    bodyRadius: 7,
    podColor: 0xb48d70,
    name: { es: 'Macrófago', en: 'Macrophage' },
    branch: 'innate',
    stats: {
      maxHp: 8,
      maxArmor: 3,
      maxAtp: 100,
      speed: 96,
      damage: 4,
      fireRate: 2.4, // zarpazos por segundo
      range: 30,
      targetRange: 150,
    },
    weapon: {
      type: 'melee',
      reach: 34,
      arc: 2.6, // radianes
      knockback: 170,
      name: { es: 'Pseudópodos (fagocitosis)', en: 'Pseudopods (phagocytosis)' },
      desc: {
        es: 'Barrido amplio que empuja a los enemigos, engulle microbios pequeños (+ATP y +1 de membrana) y destruye proyectiles.',
        en: 'Wide sweep that pushes enemies back, engulfs small microbes (+ATP and +1 membrane) and destroys projectiles.',
      },
    },
    skill: {
      id: 'm1',
      short: 'M1',
      cost: 40,
      cooldown: 11000,
      duration: 6000,
      radius: 64,
      name: { es: 'Activación M1 (IFN-γ)', en: 'M1 activation (IFN-γ)' },
      desc: {
        es: 'Una onda de TNF-α empuja y daña a los enemigos cercanos; durante 6 s haces +50% de daño y atacas un 40% más rápido.',
        en: 'A TNF-α wave pushes back and damages nearby enemies; for 6 s you deal +50% damage and attack 40% faster.',
      },
    },
    summary: {
      es: 'El gran devorador: lento pero resistente. Engulle microbios cuerpo a cuerpo.',
      en: 'The big eater: slow but tough. Engulfs microbes up close.',
    },
    facts: {
      es: [
        'Su nombre significa "gran comedor" en griego. Un solo macrófago puede fagocitar cientos de bacterias.',
        'Atrapa microbios con pseudópodos (extensiones de su membrana) y los digiere dentro del fagolisosoma.',
        'Tras digerir al microbio, gran parte de la membrana del fagosoma se recicla y vuelve a la superficie de la célula.',
        'Al activarse con IFN-γ (activación M1 o "clásica") se vuelve mucho más agresivo y libera TNF-α e IL-1.',
        'Presenta fragmentos de lo que se come a los linfocitos T: conecta la inmunidad innata con la adaptativa.',
        'También limpia células muertas y ayuda a reparar tejidos (macrófagos M2).',
      ],
      en: [
        'Its name means "big eater" in Greek. A single macrophage can phagocytose hundreds of bacteria.',
        'It traps microbes with pseudopods (membrane extensions) and digests them inside the phagolysosome.',
        'After digesting the microbe, much of the phagosome membrane is recycled back to the cell surface.',
        'When activated by IFN-γ (M1 or "classical" activation) it becomes far more aggressive and releases TNF-α and IL-1.',
        'It presents fragments of what it eats to T cells: it links innate and adaptive immunity.',
        'It also clears dead cells and helps repair tissue (M2 macrophages).',
      ],
    },
  },
  nk: {
    playable: true,
    unlock: {
      check: (s) => (s.kills.hsv1 || 0) + (s.kills.infected || 0) >= 15,
      progress: (s) => [(s.kills.hsv1 || 0) + (s.kills.infected || 0), 15],
      text: { es: 'Elimina 15 viriones de herpes o células infectadas.', en: 'Eliminate 15 herpes virions or infected cells.' },
    },
    texture: 'nkcell',
    podColor: 0xa9b9d6,
    name: { es: 'Célula NK', en: 'NK cell' },
    branch: 'innate',
    // "falta de lo propio": ve y daña normalmente a los tumores que esconden su MHC-I
    seesStealth: true,
    bonus: { infected: 1.0, cancer: 0.5, virus: 0.3 },
    stats: {
      maxHp: 5,
      maxArmor: 3,
      maxAtp: 100,
      speed: 114,
      damage: 1.5,
      fireRate: 2.1,
      bulletSpeed: 270,
      spread: 0.03,
      range: 105,
    },
    weapon: {
      type: 'projectile',
      texture: 'perforin',
      // ráfaga de 3 perdigones en abanico: devastadora a quemarropa
      pellets: 3,
      pelletSpread: 0.2,
      name: { es: 'Perforina a quemarropa', en: 'Point-blank perforin' },
      desc: {
        es: 'Ráfaga corta de 3 perdigones: devastadora de cerca, inútil de lejos. +100% de daño a células infectadas, +50% al cáncer y +30% a virus.',
        en: 'A short burst of 3 pellets: devastating up close, useless from afar. +100% damage to infected cells, +50% to cancer and +30% to viruses.',
      },
    },
    skill: {
      id: 'synapse',
      short: { es: 'Sinapsis', en: 'Synapse' },
      cost: 30,
      cooldown: 5000,
      duration: 240,
      radius: 0,
      damage: 9,
      name: { es: 'Sinapsis letal', en: 'Lethal synapse' },
      desc: {
        es: 'Embiste en la dirección de apuntado, sin recibir daño, y descarga granzimas sobre todo lo que atraviesa. Ve al melanoma camuflado.',
        en: 'Dashes toward your aim, untouchable, unloading granzymes on everything it passes through. Sees camouflaged melanoma.',
      },
    },
    summary: {
      es: 'Asesina natural, rápida y frágil. Experta contra virus y cáncer.',
      en: 'A fast, fragile natural killer. Expert against viruses and cancer.',
    },
    facts: {
      es: [
        'NK significa "natural killer" (asesina natural): mata sin necesidad de haber visto antes al enemigo.',
        'Revisa las moléculas MHC-I de las células. Si faltan ("falta de lo propio"), las destruye: así detecta tumores y células infectadas que se esconden de los linfocitos T.',
        'Forma una sinapsis inmunológica con su objetivo y le inyecta perforina (que abre poros) y granzimas (que activan su autodestrucción, la apoptosis).',
        'Es la primera línea contra virus como el herpes y el citomegalovirus.',
      ],
      en: [
        'NK stands for "natural killer": it kills without having seen the enemy before.',
        'It checks cells for MHC-I molecules. If they are missing ("missing self") it destroys them: that is how it finds tumors and infected cells hiding from T cells.',
        'It forms an immunological synapse with its target and injects perforin (which opens pores) and granzymes (which trigger self-destruction, apoptosis).',
        'It is a first line of defense against viruses such as herpes and cytomegalovirus.',
      ],
    },
  },
  tcd8: {
    playable: true,
    unlock: {
      check: (s) => BOSS_IDS.some((id) => (s.kills[id] || 0) >= 1),
      progress: (s) => [BOSS_IDS.some((id) => (s.kills[id] || 0) >= 1) ? 1 : 0, 1],
      text: { es: 'Derrota a cualquier jefe.', en: 'Defeat any boss.' },
    },
    texture: 'tcell',
    podColor: 0x93c7ad,
    name: { es: 'Linfocito T CD8', en: 'CD8 T cell' },
    branch: 'adaptive',
    // aprende durante la partida: +2% de daño por cada eliminado de esa especie (máx. +40%)
    adaptive: true,
    bonus: { infected: 1.5, virus: 0.5, cancer: 0.3 },
    stats: {
      maxHp: 6,
      maxArmor: 3,
      maxAtp: 100,
      speed: 104,
      damage: 3,
      fireRate: 2.6,
      bulletSpeed: 240,
      spread: 0.03,
      range: 170,
    },
    weapon: {
      type: 'projectile',
      texture: 'granzyme',
      // las granzimas giran hacia su objetivo; golpear seguido al mismo sube el daño
      homing: 3.2,
      focus: true,
      name: { es: 'Granzimas dirigidas', en: 'Targeted granzymes' },
      desc: {
        es: 'Proyectiles que persiguen al objetivo. Cada golpe seguido al mismo enemigo hace +12% de daño (hasta +60%). +150% a células infectadas, +50% a virus y +30% al cáncer. Aprende: cada eliminado de una especie sube tu daño contra ella.',
        en: 'Shots that chase their target. Each consecutive hit on the same enemy deals +12% damage (up to +60%). +150% to infected cells, +50% to viruses and +30% to cancer. Learns: each kill of a species raises your damage against it.',
      },
    },
    skill: {
      id: 'clonal',
      short: { es: 'Clones', en: 'Clones' },
      cost: 45,
      cooldown: 14000,
      duration: 9000,
      radius: 0,
      clones: 2,
      name: { es: 'Expansión clonal', en: 'Clonal expansion' },
      desc: {
        es: 'Te divides: aparecen 2 clones idénticos que cazan enemigos por su cuenta durante 9 s.',
        en: 'You divide: 2 identical clones appear and hunt enemies on their own for 9 s.',
      },
    },
    summary: {
      es: 'Asesino de precisión de la inmunidad adaptativa: aprende y se multiplica.',
      en: 'Precision killer of adaptive immunity: it learns and multiplies.',
    },
    facts: {
      es: [
        'Cada linfocito T tiene un receptor (TCR) único que reconoce un solo fragmento de antígeno, presentado en las moléculas MHC-I.',
        'Al reconocer su antígeno se activa y se divide sin parar (expansión clonal): de una célula pueden salir miles de clones en pocos días.',
        'Mata a las células infectadas con perforina, granzimas y el ligando Fas, induciendo su apoptosis.',
        'Tras la infección, algunos clones sobreviven como células de memoria: por eso las vacunas funcionan.',
      ],
      en: [
        'Each T cell has a unique receptor (TCR) that recognizes a single antigen fragment, presented on MHC-I molecules.',
        'When it recognizes its antigen it activates and divides nonstop (clonal expansion): one cell can yield thousands of clones within days.',
        'It kills infected cells with perforin, granzymes and Fas ligand, triggering their apoptosis.',
        'After the infection, some clones survive as memory cells: that is why vaccines work.',
      ],
    },
  },
  bcell: {
    playable: true,
    unlock: {
      check: (s) => Object.keys(s.kills).filter((id) => memoryTier(id) >= 1).length >= 2,
      progress: (s) => [Object.keys(s.kills).filter((id) => memoryTier(id) >= 1).length, 2],
      text: { es: 'Alcanza memoria inmunológica nivel 1 contra 2 especies.', en: 'Reach immunological memory tier 1 against 2 species.' },
    },
    texture: 'bcell',
    podColor: 0xc9b47e,
    name: { es: 'Linfocito B', en: 'B cell' },
    branch: 'adaptive',
    stats: {
      maxHp: 5,
      maxArmor: 3,
      maxAtp: 100,
      speed: 101,
      damage: 1.6,
      fireRate: 4.6,
      bulletSpeed: 250,
      spread: 0.05,
      range: 230,
    },
    weapon: {
      type: 'projectile',
      texture: 'antibody',
      // opsoniza: el enemigo marcado recibe +30% de daño de todo durante 4 s
      opsonize: true,
      // neutraliza: los viriones libres caen de un solo impacto
      neutralize: ['hsv1', 'rotavirus', 'rabiesv'],
      // cada 4 anticuerpos pegados al mismo microbio activan el complemento (MAC)
      complement: 4,
      name: { es: 'Anticuerpos (IgG)', en: 'Antibodies (IgG)' },
      desc: {
        es: 'Largo alcance y poco daño, pero marcan (opsonizan) al enemigo: recibe +30% de daño de todo durante 4 s. Con 4 anticuerpos encima, el complemento le abre un poro (gran daño). Neutralizan los virus libres de un impacto.',
        en: 'Long range and low damage, but they tag (opsonize) enemies: +30% damage taken from everything for 4 s. With 4 antibodies on it, complement punches a pore in it (big damage). They neutralize free viruses in one hit.',
      },
    },
    skill: {
      id: 'volley',
      short: { es: 'Ráfaga', en: 'Burst' },
      cost: 35,
      cooldown: 7000,
      duration: 0,
      radius: 0,
      count: 16,
      name: { es: 'Célula plasmática', en: 'Plasma cell' },
      desc: {
        es: 'Te diferencias por un momento en célula plasmática y liberas una ráfaga de 16 anticuerpos en todas direcciones, que atraviesan enemigos.',
        en: 'You briefly differentiate into a plasma cell and release a burst of 16 antibodies in every direction that pierce enemies.',
      },
    },
    summary: {
      es: 'Francotirador de anticuerpos: marca a los enemigos para que todo les haga más daño.',
      en: 'Antibody sniper: tags enemies so everything hits them harder.',
    },
    facts: {
      es: [
        'Al activarse, el linfocito B se convierte en célula plasmática: una fábrica que libera unos 2 000 anticuerpos por segundo.',
        'Los anticuerpos tienen forma de "Y": las puntas se unen al antígeno y el tallo (Fc) avisa a fagocitos y al complemento.',
        'Opsonización: un microbio cubierto de anticuerpos es mucho más fácil de fagocitar.',
        'Neutralización: los anticuerpos bloquean las proteínas que el virus usa para entrar en las células.',
        'Algunos linfocitos B se quedan como células de memoria: la base de las vacunas.',
      ],
      en: [
        'When activated, the B cell becomes a plasma cell: a factory releasing about 2,000 antibodies per second.',
        'Antibodies are Y-shaped: the tips bind the antigen and the stem (Fc) alerts phagocytes and complement.',
        'Opsonization: a microbe coated in antibodies is much easier to phagocytose.',
        'Neutralization: antibodies block the proteins a virus uses to enter cells.',
        'Some B cells remain as memory cells: the basis of vaccines.',
      ],
    },
  },
  eosinophil: {
    playable: true,
    unlock: {
      check: (s) => ['giardia', 'toxo', 'naegleria', 'giardiaboss'].reduce((a, id) => a + (s.kills[id] || 0), 0) >= 20,
      progress: (s) => [['giardia', 'toxo', 'naegleria', 'giardiaboss'].reduce((a, id) => a + (s.kills[id] || 0), 0), 20],
      text: { es: 'Elimina 20 parásitos (Giardia, Toxoplasma o Naegleria).', en: 'Eliminate 20 parasites (Giardia, Toxoplasma or Naegleria).' },
    },
    texture: 'eosinophil',
    podColor: 0xf0a080,
    name: { es: 'Eosinófilo', en: 'Eosinophil' },
    branch: 'innate',
    bonus: { protozoan: 0.6 },
    stats: {
      maxHp: 6,
      maxArmor: 3,
      maxAtp: 100,
      speed: 100,
      damage: 2.2,
      fireRate: 2.4,
      bulletSpeed: 200,
      spread: 0.05,
      range: 175,
    },
    weapon: {
      type: 'projectile',
      texture: 'mbp',
      // el gránulo estalla al chocar y daña a los que están alrededor
      splash: 16,
      name: { es: 'Gránulos de MBP', en: 'MBP granules' },
      desc: {
        es: 'Gránulos lentos que estallan al impactar y dañan a todo lo que está cerca (60% del daño). +60% de daño a parásitos.',
        en: 'Slow granules that burst on impact and hurt everything nearby (60% of the damage). +60% damage to parasites.',
      },
    },
    skill: {
      id: 'ecp',
      short: { es: 'ECP', en: 'ECP' },
      cost: 40,
      cooldown: 8000,
      duration: 3000,
      radius: 38,
      range: 95,
      name: { es: 'Bomba de ECP', en: 'ECP bomb' },
      desc: {
        es: 'Lanzas una carga de proteína catiónica que cae donde apuntas, estalla con mucho daño y deja un charco corrosivo 3 s.',
        en: 'You lob a charge of cationic protein that lands where you aim, bursts for heavy damage and leaves a corrosive puddle for 3 s.',
      },
    },
    summary: {
      es: 'Artillería contra parásitos: gránulos explosivos y bombas de proteína.',
      en: 'Anti-parasite artillery: exploding granules and protein bombs.',
    },
    facts: {
      es: [
        'Su nombre viene de la eosina, el colorante rojo-anaranjado que tiñe sus gránulos en el microscopio.',
        'Su núcleo suele tener dos lóbulos, como unos audífonos.',
        'Es experto en parásitos demasiado grandes para fagocitarlos: se pega a ellos y les vacía encima sus gránulos.',
        'Sus gránulos guardan proteína básica mayor (MBP), proteína catiónica (ECP), peroxidasa y una neurotoxina.',
        'También participa en las alergias y el asma; la interleucina 5 (IL-5) es la señal que lo fabrica y activa.',
      ],
      en: [
        'Its name comes from eosin, the orange-red dye that stains its granules under the microscope.',
        'Its nucleus usually has two lobes, like a pair of headphones.',
        'It specializes in parasites too big to phagocytose: it sticks to them and empties its granules onto them.',
        'Its granules hold major basic protein (MBP), cationic protein (ECP), peroxidase and a neurotoxin.',
        'It is also involved in allergies and asthma; interleukin 5 (IL-5) is the signal that makes and activates it.',
      ],
    },
  },
};

export const CELL_ORDER = ['neutrophil', 'macrophage', 'nk', 'tcd8', 'bcell', 'eosinophil'];

// Una célula se puede elegir si es jugable y cumple su condición de desbloqueo.
// avance hacia el desbloqueo: [actual, meta]
export function unlockProgress(id) {
  const u = CELLS[id].unlock;
  if (!u || !u.progress) return null;
  const [a, b] = u.progress({ ...Save.stats, kills: Save.kills });
  return [Math.min(a, b), b];
}

export function isUnlocked(id) {
  const c = CELLS[id];
  if (!c.playable) return false;
  // en modo de pruebas todo está desbloqueado
  if (!c.unlock || Save.settings.debug) return true;
  return c.unlock.check({ ...Save.stats, kills: Save.kills });
}
