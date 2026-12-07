// Mejoras durante la partida, cada una basada en una molécula real.
// `apply` modifica las estadísticas del jugador (ver entities/Player.js).

export const UPGRADES = {
  il8: {
    name: 'IL-8 (CXCL8)',
    effect: { es: '+18% velocidad de movimiento', en: '+18% movement speed' },
    fact: {
      es: 'Quimiocina que atrae a los neutrófilos hacia la infección: ellos siguen su gradiente de concentración.',
      en: 'A chemokine that draws neutrophils to the infection: they follow its concentration gradient.',
    },
    apply: (s) => {
      s.speed *= 1.18;
    },
  },
  mpo: {
    name: { es: 'Mieloperoxidasa', en: 'Myeloperoxidase' },
    effect: { es: '+1 de daño por disparo', en: '+1 damage per shot' },
    fact: {
      es: 'Enzima de los gránulos que fabrica ácido hipocloroso (HOCl): básicamente, cloro como el de la lejía.',
      en: 'A granule enzyme that makes hypochlorous acid (HOCl): essentially the same chlorine as in bleach.',
    },
    apply: (s) => {
      s.damage += 1;
    },
  },
  defensin: {
    only: 'projectile',
    name: { es: 'α-Defensinas', en: 'α-Defensins' },
    effect: { es: 'Los disparos atraviesan 1 enemigo más', en: 'Shots pierce 1 more enemy' },
    fact: {
      es: 'Péptidos con carga positiva que se insertan en las membranas microbianas y las perforan.',
      en: 'Positively charged peptides that insert into microbial membranes and punch holes in them.',
    },
    apply: (s) => {
      s.pierce += 1;
    },
  },
  degranulation: {
    rarity: 'rare',
    only: 'projectile',
    name: { es: 'Degranulación masiva', en: 'Mass degranulation' },
    effect: { es: 'Disparo triple en abanico', en: 'Triple shot in a fan' },
    fact: {
      es: 'Una célula muy activada vacía muchos gránulos a la vez (degranulación) y alcanza a más microbios a su alrededor.',
      en: 'A highly activated cell empties many granules at once (degranulation), reaching more microbes around it.',
    },
    apply: (s) => {
      s.multishot += 2;
    },
  },
  lysozyme: {
    name: { es: 'Lisozima', en: 'Lysozyme' },
    effect: { es: '+40% daño contra bacterias Gram +', en: '+40% damage vs Gram + bacteria' },
    fact: {
      es: 'Rompe el peptidoglicano de la pared bacteriana. Las Gram + lo tienen expuesto; también está en lágrimas y saliva.',
      en: 'Breaks down peptidoglycan in the bacterial wall. Gram + bacteria have it exposed; it is also in tears and saliva.',
    },
    apply: (s) => {
      s.bonus.gramPos += 0.4;
    },
  },
  c3b: {
    name: { es: 'Complemento C3b', en: 'Complement C3b' },
    effect: { es: '+25% daño contra todas las bacterias y atraviesa cápsulas', en: '+25% damage vs all bacteria and pierces capsules' },
    fact: {
      es: 'Proteína del complemento que "recubre" a los microbios (opsonización) para que los fagocitos los atrapen mejor.',
      en: 'A complement protein that coats microbes (opsonization) so phagocytes can grab them more easily.',
    },
    apply: (s) => {
      s.bonus.bacteria += 0.25;
      // recubre la cápsula del meningococo: ya no reduce el daño
      s.capsuleBreak = true;
    },
  },
  lactoferrin: {
    name: { es: 'Lactoferrina', en: 'Lactoferrin' },
    effect: { es: 'Las bacterias se dividen un 50% más lento', en: 'Bacteria divide 50% slower' },
    fact: {
      es: 'Secuestra el hierro libre. Sin hierro, las bacterias no pueden crecer: se llama "inmunidad nutricional".',
      en: 'It sequesters free iron. Without iron, bacteria cannot grow: this is called "nutritional immunity".',
    },
    apply: (s) => {
      s.fissionMult *= 1.5;
    },
  },
  gcsf: {
    name: 'G-CSF',
    effect: { es: '+2 de integridad máxima (y cura 2)', en: '+2 max integrity (and heals 2)' },
    fact: {
      es: 'Factor que ordena a la médula ósea producir y liberar más neutrófilos durante una infección.',
      en: 'A factor that tells bone marrow to make and release more neutrophils during an infection.',
    },
    apply: (s, p) => {
      s.maxHp += 2;
      if (p) p.heal(2);
    },
  },
  tnf: {
    name: 'TNF-α',
    effect: { es: '+25% cadencia de disparo', en: '+25% fire rate' },
    fact: {
      es: 'Citocina proinflamatoria que activa a los fagocitos. En exceso causa daño (por eso existe la terapia anti-TNF).',
      en: 'A pro-inflammatory cytokine that activates phagocytes. In excess it causes damage (hence anti-TNF therapy).',
    },
    apply: (s) => {
      s.fireRate *= 1.25;
    },
  },
  ll37: {
    name: { es: 'Catelicidina LL-37', en: 'Cathelicidin LL-37' },
    effect: { es: '+60% daño contra biopelículas y virus', en: '+60% damage vs biofilms and viruses' },
    fact: {
      es: 'El único péptido humano de su familia. Desestabiliza biopelículas y la envoltura de algunos virus.',
      en: 'The only human peptide of its family. It destabilizes biofilms and the envelope of some viruses.',
    },
    apply: (s) => {
      s.bonus.biofilm += 0.6;
      s.bonus.virus += 0.6;
    },
  },
  dectin: {
    name: 'Dectin-1',
    effect: { es: '+50% daño contra hongos', en: '+50% damage vs fungi' },
    fact: {
      es: 'Receptor que reconoce el β-glucano de la pared de los hongos y activa la respuesta antifúngica.',
      en: 'A receptor that recognizes β-glucan in fungal walls and triggers the antifungal response.',
    },
    apply: (s) => {
      s.bonus.fungus += 0.5;
    },
  },
  ifn: {
    name: { es: 'Interferón tipo I', en: 'Type I interferon' },
    effect: {
      es: 'Las células sanas resisten 1 infección viral',
      en: 'Healthy cells resist 1 viral infection',
    },
    fact: {
      es: 'Las células infectadas lo liberan para avisar a sus vecinas, que activan defensas antivirales.',
      en: 'Infected cells release it to warn their neighbors, which switch on antiviral defenses.',
    },
    apply: (s) => {
      s.cellShield += 1;
    },
  },
  fever: {
    name: { es: 'Fiebre (IL-1β)', en: 'Fever (IL-1β)' },
    effect: { es: 'Los patógenos se mueven un 15% más lento', en: 'Pathogens move 15% slower' },
    fact: {
      es: 'La IL-1β actúa sobre el hipotálamo y sube la temperatura; muchos microbios crecen peor con calor.',
      en: 'IL-1β acts on the hypothalamus and raises body temperature; many microbes grow worse in the heat.',
    },
    apply: (s) => {
      s.enemySlow *= 0.85;
    },
  },
  glycolysis: {
    name: { es: 'Glucólisis acelerada', en: 'Boosted glycolysis' },
    effect: { es: '+60% regeneración de ATP', en: '+60% ATP regeneration' },
    fact: {
      es: 'Los neutrófilos obtienen casi toda su energía de la glucólisis, incluso con oxígeno disponible.',
      en: 'Neutrophils get almost all their energy from glycolysis, even when oxygen is available.',
    },
    apply: (s) => {
      s.atpRegen *= 1.6;
    },
  },
  nadph: {
    rarity: 'rare',
    name: { es: 'NADPH oxidasa', en: 'NADPH oxidase' },
    effect: { es: 'Tu habilidad dura más y abarca más', en: 'Your skill lasts longer and reaches farther' },
    fact: {
      es: 'Genera el "estallido respiratorio" de especies reactivas de oxígeno: los neutrófilos lo necesitan para formar NETs y los macrófagos para destruir lo que fagocitan.',
      en: 'It produces the "respiratory burst" of reactive oxygen species: neutrophils need it to form NETs and macrophages to destroy what they engulf.',
    },
    apply: (s) => {
      s.skillRadius *= 1.25;
      s.skillDuration *= 1.35;
    },
  },
  // --- mejoras con mecánicas propias (v0.8): al golpear, al eliminar y con contrapartida ---
  h2o2: {
    rarity: 'rare',
    name: { es: 'Peróxido de hidrógeno', en: 'Hydrogen peroxide' },
    effect: { es: 'Tus golpes queman: +35% del daño durante 1,5 s', en: 'Your hits burn: +35% of the damage over 1.5 s' },
    fact: {
      es: 'La NADPH oxidasa fabrica superóxido, que se convierte en H₂O₂: cruza las membranas y daña el ADN y las proteínas del microbio desde dentro.',
      en: 'NADPH oxidase makes superoxide, which turns into H₂O₂: it crosses membranes and damages the microbe’s DNA and proteins from the inside.',
    },
    apply: (s) => {
      s.burn += 0.35;
    },
  },
  c5a: {
    rarity: 'rare',
    name: { es: 'Anafilatoxina C5a', en: 'Anaphylatoxin C5a' },
    effect: { es: 'Al eliminar: +25% cadencia y velocidad durante 2 s', en: 'On kill: +25% fire rate and speed for 2 s' },
    fact: {
      es: 'Fragmento que se libera cuando el complemento ataca a un microbio. Es una de las señales más potentes para atraer y activar neutrófilos.',
      en: 'A fragment released when complement attacks a microbe. It is one of the strongest signals for attracting and activating neutrophils.',
    },
    apply: (s) => {
      s.killRush += 0.25;
    },
  },
  nlrp3: {
    rarity: 'rare',
    name: { es: 'Inflamasoma NLRP3', en: 'NLRP3 inflammasome' },
    effect: { es: 'Al eliminar a un microbio, una onda inflamatoria daña a los cercanos', en: 'Killing a microbe sends out an inflammatory wave that hurts those nearby' },
    fact: {
      es: 'Anillo de proteínas que detecta señales de peligro y activa la caspasa-1: libera IL-1β y puede hacer estallar la célula (piroptosis), avisando a todo el tejido.',
      en: 'A ring of proteins that senses danger signals and turns on caspase-1: it releases IL-1β and can make the cell burst (pyroptosis), alerting the whole tissue.',
    },
    apply: (s) => {
      s.pyro += 1;
    },
  },
  storm: {
    rarity: 'epic',
    name: { es: 'Tormenta de citocinas', en: 'Cytokine storm' },
    effect: { es: '+50% de daño, pero −1 de integridad máxima', en: '+50% damage, but −1 max integrity' },
    fact: {
      es: 'Cuando el sistema inmune reacciona de más inunda el cuerpo de citocinas y daña sus propios tejidos. Ocurre en la sepsis y en casos graves de gripe o COVID-19.',
      en: 'When the immune system overreacts it floods the body with cytokines and damages its own tissues. It happens in sepsis and in severe flu or COVID-19.',
    },
    apply: (s) => {
      s.damage *= 1.5;
      s.maxHp = Math.max(2, s.maxHp - 1);
    },
  },
  // --- v0.9: esquiva ---
  lfa1: {
    name: { es: 'Integrina LFA-1', en: 'LFA-1 integrin' },
    effect: { es: 'La esquiva cuesta 40% menos ATP y llega más lejos', en: 'Dodging costs 40% less ATP and goes farther' },
    fact: {
      es: 'Integrina de los leucocitos que se agarra a ICAM-1 en la pared de los vasos: así ruedan, se frenan y salen al tejido.',
      en: 'A leukocyte integrin that grips ICAM-1 on vessel walls: that is how they roll, stop and leave into the tissue.',
    },
    apply: (s) => {
      s.dodgeCost *= 0.6;
      s.dodgeSpeed = (s.dodgeSpeed || 1) * 1.2;
    },
  },
  arp23: {
    rarity: 'rare',
    name: { es: 'Complejo Arp2/3', en: 'Arp2/3 complex' },
    effect: { es: 'Esquivar a través de un proyectil devuelve todo el ATP y lanza una onda que daña', en: 'Dodging through a projectile refunds all the ATP and releases a damaging wave' },
    fact: {
      es: 'Ramifica los filamentos de actina en el borde de la célula y arma el lamelipodio, la "pala" con la que migra.',
      en: 'It branches actin filaments at the cell edge and builds the lamellipodium, the "paddle" the cell migrates with.',
    },
    apply: (s) => {
      s.dodgeRefund = (s.dodgeRefund || 0) + 0.4;
      s.dodgeShock = true;
    },
  },
  // --- v0.9: una mejora épica propia de cada célula (potencia su habilidad) ---
  elastase: {
    rarity: 'epic',
    cell: 'neutrophil',
    name: { es: 'Elastasa neutrofílica', en: 'Neutrophil elastase' },
    effect: { es: 'Tu NET hace el doble de daño, inmoviliza por completo y es 25% más grande', en: 'Your NET deals double damage, fully immobilizes and is 25% larger' },
    fact: {
      es: 'Viaja en las NET junto a las histonas y corta las proteínas de los microbios y de sus toxinas.',
      en: 'It rides in NETs alongside histones and cuts up the proteins of microbes and their toxins.',
    },
    apply: (s) => {
      s.netDmg = 2;
      s.netHold = true;
      s.skillRadius *= 1.25;
    },
  },
  inos: {
    rarity: 'epic',
    cell: 'macrophage',
    name: { es: 'iNOS (óxido nítrico)', en: 'iNOS (nitric oxide)' },
    effect: { es: 'La activación M1 dura 50% más y tus zarpazos queman (+50%)', en: 'M1 activation lasts 50% longer and your swipes burn (+50%)' },
    fact: {
      es: 'Los macrófagos M1 fabrican la enzima iNOS, que produce óxido nítrico: un gas tóxico para bacterias y parásitos.',
      en: 'M1 macrophages make the enzyme iNOS, which produces nitric oxide: a gas toxic to bacteria and parasites.',
    },
    apply: (s) => {
      s.skillDuration *= 1.5;
      s.burn += 0.5;
    },
  },
  serial: {
    rarity: 'epic',
    cell: 'nk',
    name: { es: 'Citotoxicidad en serie', en: 'Serial killing' },
    effect: { es: 'Cada microbio eliminado con la sinapsis recarga 2 s de la habilidad y da 8 ATP', en: 'Each microbe killed by the synapse refunds 2 s of cooldown and 8 ATP' },
    fact: {
      es: 'Una sola célula NK puede matar a varias células blanco seguidas: se suelta de una y ataca a la siguiente.',
      en: 'A single NK cell can kill several target cells in a row: it lets go of one and attacks the next.',
    },
    apply: (s) => {
      s.serialKill = true;
      s.skillDuration *= 1.3;
    },
  },
  il2: {
    rarity: 'epic',
    cell: 'tcd8',
    name: { es: 'Interleucina 2', en: 'Interleukin 2' },
    effect: { es: '+1 clon; los clones duran 50% más y pegan 40% más fuerte', en: '+1 clone; clones last 50% longer and hit 40% harder' },
    fact: {
      es: 'Es el combustible de la expansión clonal: los propios linfocitos T la fabrican para multiplicarse.',
      en: 'It is the fuel of clonal expansion: T cells make it themselves in order to multiply.',
    },
    apply: (s) => {
      s.extraClones = (s.extraClones || 0) + 1;
      s.skillDuration *= 1.5;
      s.cloneDmg = (s.cloneDmg || 1) * 1.4;
    },
  },
  igm: {
    rarity: 'epic',
    cell: 'bcell',
    name: { es: 'IgM pentamérica', en: 'Pentameric IgM' },
    effect: { es: 'La ráfaga lanza 24 anticuerpos y cada uno cuenta doble para el complemento', en: 'The burst fires 24 antibodies and each counts double for complement' },
    fact: {
      es: 'La IgM son 5 anticuerpos unidos en estrella: es la primera que se fabrica y la que mejor activa el complemento.',
      en: 'IgM is 5 antibodies joined in a star: it is the first one made and the best at activating complement.',
    },
    apply: (s) => {
      s.igm = true;
    },
  },
  il5: {
    rarity: 'epic',
    cell: 'eosinophil',
    name: { es: 'Interleucina 5', en: 'Interleukin 5' },
    effect: { es: 'Lanzas 3 bombas de ECP y tus gránulos estallan en un área 40% mayor', en: 'You lob 3 ECP bombs and your granules burst over a 40% larger area' },
    fact: {
      es: 'La IL-5 es la señal que ordena a la médula fabricar eosinófilos y los mantiene activos y vivos más tiempo.',
      en: 'IL-5 is the signal that tells the marrow to make eosinophils and keeps them active and alive longer.',
    },
    apply: (s) => {
      s.ecpBombs = 3;
      s.splashMult = (s.splashMult || 1) * 1.4;
    },
  },
};

// Sinergias: dos moléculas que en el cuerpo trabajan juntas dan un extra al
// tenerlas a la vez (se anuncian al completarse y se marcan en las cartas).
export const SYNERGIES = {
  pyroptosis: {
    needs: ['h2o2', 'nlrp3'],
    name: { es: 'Piroptosis', en: 'Pyroptosis' },
    effect: { es: 'La onda del inflamasoma quema y es 50% más grande', en: 'The inflammasome wave burns and is 50% larger' },
    fact: {
      es: 'El inflamasoma activa la caspasa-1, que hace estallar a la célula infectada y libera IL-1β.',
      en: 'The inflammasome activates caspase-1, which bursts the infected cell open and releases IL-1β.',
    },
    apply: (s) => {
      s.pyroRadius = 1.5;
      s.pyroBurn = true;
    },
  },
  respburst: {
    needs: ['mpo', 'nadph'],
    name: { es: 'Estallido respiratorio', en: 'Respiratory burst' },
    effect: { es: '+20% de daño y tus golpes queman (+20%)', en: '+20% damage and your hits burn (+20%)' },
    fact: {
      es: 'La NADPH oxidasa fabrica superóxido, que pasa a H₂O₂; la mieloperoxidasa lo convierte en lejía (HOCl).',
      en: 'NADPH oxidase makes superoxide, which becomes H₂O₂; myeloperoxidase turns it into bleach (HOCl).',
    },
    apply: (s) => {
      s.damage *= 1.2;
      s.burn += 0.2;
    },
  },
  cascade: {
    needs: ['c3b', 'c5a'],
    name: { es: 'Cascada del complemento', en: 'Complement cascade' },
    effect: { es: '+15% de daño y el impulso de C5a dura el doble', en: '+15% damage and the C5a rush lasts twice as long' },
    fact: {
      es: 'C3b y C5a salen de la misma cascada: uno marca al microbio y el otro llama a más células.',
      en: 'C3b and C5a come from the same cascade: one tags the microbe and the other calls in more cells.',
    },
    apply: (s) => {
      s.damage *= 1.15;
      s.killRushDur = 2;
    },
  },
  acutephase: {
    needs: ['fever', 'tnf'],
    name: { es: 'Respuesta de fase aguda', en: 'Acute-phase response' },
    effect: { es: 'Los patógenos van otro 10% más lento y +10% de cadencia', en: 'Pathogens move another 10% slower and +10% fire rate' },
    fact: {
      es: 'TNF-α e IL-1β avisan al hígado y al cerebro: sube la temperatura y se fabrican proteínas de defensa.',
      en: 'TNF-α and IL-1β alert the liver and brain: temperature rises and defense proteins are made.',
    },
    apply: (s) => {
      s.enemySlow *= 0.9;
      s.fireRate *= 1.1;
    },
  },
  wallbreak: {
    needs: ['lysozyme', 'defensin'],
    name: { es: 'Pared rota', en: 'Broken wall' },
    effect: { es: '+40% de daño contra todas las bacterias', en: '+40% damage vs all bacteria' },
    fact: {
      es: 'La lisozima rompe la pared de peptidoglicano y deja expuesta la membrana, donde las defensinas abren poros.',
      en: 'Lysozyme breaks the peptidoglycan wall and exposes the membrane, where defensins punch pores.',
    },
    apply: (s) => {
      s.bonus.bacteria += 0.4;
    },
  },
  warburg: {
    needs: ['glycolysis', 'storm'],
    name: { es: 'Efecto Warburg', en: 'Warburg effect' },
    effect: { es: 'La tormenta ya no te quita integridad', en: 'The storm no longer costs you integrity' },
    fact: {
      es: 'Las células inmunes activadas queman glucosa a toda prisa aunque haya oxígeno, como los tumores: así sacan energía y materiales para crecer.',
      en: 'Activated immune cells burn glucose at full speed even with oxygen around, like tumors do: it gives them energy and building blocks.',
    },
    apply: (s) => {
      s.maxHp += 1;
    },
  },
  diapedesis: {
    needs: ['il8', 'lfa1'],
    name: { es: 'Diapédesis', en: 'Diapedesis' },
    effect: { es: 'La esquiva casi no tiene recarga y cuesta 4 ATP menos', en: 'Dodging has almost no cooldown and costs 4 less ATP' },
    fact: {
      es: 'Guiado por la IL-8 y agarrado con LFA-1, el leucocito se aplana y se cuela entre las células del vaso.',
      en: 'Guided by IL-8 and gripping with LFA-1, the leukocyte flattens and squeezes between the vessel cells.',
    },
    apply: (s) => {
      s.dodgeCooldown = 200;
      s.dodgeCost = Math.max(3, s.dodgeCost - 4);
    },
  },
};

export const SYNERGY_IDS = Object.keys(SYNERGIES);

export const RARITY_WEIGHT = { common: 6, rare: 3, epic: 1.4 };

// ¿Puede salir esta mejora para esta célula? (tipo de arma y mejoras propias)
export function upgradeFits(id, cellId, weaponType) {
  const u = UPGRADES[id];
  if (u.only && u.only !== weaponType) return false;
  if (u.cell && u.cell !== cellId) return false;
  return true;
}

// sinergias activas con estas mejoras
export function activeSynergies(ids) {
  return SYNERGY_IDS.filter((sid) => SYNERGIES[sid].needs.every((n) => ids.includes(n)));
}

// sinergia que esta mejora completaría (o null)
export function synergyCompletedBy(id, ids) {
  if (ids.includes(id)) return null;
  return SYNERGY_IDS.find((sid) => SYNERGIES[sid].needs.includes(id) && SYNERGIES[sid].needs.every((n) => n === id || ids.includes(n))) || null;
}

export const UPGRADE_IDS = Object.keys(UPGRADES);
