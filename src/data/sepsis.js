// Dificultad "Sepsis" (se desbloquea al ganar una partida).
// La sepsis es la respuesta descontrolada del cuerpo a una infección: el sistema
// inmune, además de atacar al microbio, daña los propios órganos. Cada nivel suma
// una regla nueva inspirada en lo que pasa de verdad durante una sepsis, y todas
// las de los niveles anteriores. Ganar en el nivel N desbloquea el N+1.

export const SEPSIS_MAX = 10;

export const SEPSIS = [
  null,
  {
    name: { es: 'Bacteriemia', en: 'Bacteremia' },
    desc: { es: 'Los patógenos tienen +15% de vida.', en: 'Pathogens have +15% health.' },
    fact: { es: 'Hay bacterias vivas circulando por la sangre.', en: 'Live bacteria are circulating in the blood.' },
    apply: (m) => (m.hp += 0.15),
  },
  {
    name: { es: 'Fiebre alta', en: 'High fever' },
    desc: { es: 'Los patógenos se mueven un 10% más rápido.', en: 'Pathogens move 10% faster.' },
    fact: { es: 'La fiebre muy alta ya no ayuda: agota al cuerpo.', en: 'A very high fever stops helping: it wears the body out.' },
    apply: (m) => (m.speed += 0.1),
  },
  {
    name: { es: 'Proliferación', en: 'Proliferation' },
    desc: { es: 'Las oleadas traen más patógenos.', en: 'Waves bring more pathogens.' },
    fact: { es: 'Algunas bacterias se duplican cada 20 minutos.', en: 'Some bacteria double every 20 minutes.' },
    apply: (m) => (m.budget += 2),
  },
  {
    name: { es: 'Toxemia', en: 'Toxemia' },
    desc: { es: 'Los proyectiles enemigos van un 15% más rápido.', en: 'Enemy projectiles fly 15% faster.' },
    fact: { es: 'Las toxinas de los microbios llegan a todo el cuerpo por la sangre.', en: 'Microbial toxins reach the whole body through the blood.' },
    apply: (m) => (m.shot += 0.15),
  },
  {
    name: { es: 'Hipotensión', en: 'Hypotension' },
    desc: { es: 'Empiezas con 1 de integridad máxima menos.', en: 'You start with 1 less max integrity.' },
    fact: { es: 'Los vasos se dilatan y gotean: la presión baja y los tejidos reciben menos oxígeno.', en: 'Vessels dilate and leak: blood pressure drops and tissues get less oxygen.' },
    apply: (m) => (m.maxHp -= 1),
  },
  {
    name: { es: 'Biopelícula', en: 'Biofilm' },
    desc: { es: 'Los patógenos tienen otro +15% de vida.', en: 'Pathogens get another +15% health.' },
    fact: { es: 'Dentro de una biopelícula, las bacterias resisten mejor a los antibióticos y a las células inmunes.', en: 'Inside a biofilm, bacteria resist antibiotics and immune cells better.' },
    apply: (m) => (m.hp += 0.15),
  },
  {
    name: { es: 'Inmunoparálisis', en: 'Immunoparalysis' },
    desc: { es: 'Tu habilidad tarda un 20% más en recargarse.', en: 'Your skill takes 20% longer to recharge.' },
    fact: { es: 'Tras la tormenta de citocinas, muchas células inmunes quedan agotadas y responden peor.', en: 'After the cytokine storm, many immune cells are exhausted and respond worse.' },
    apply: (m) => (m.skillCd += 0.2),
  },
  {
    name: { es: 'Resistencia', en: 'Resistance' },
    desc: { es: 'Los jefes tienen +20% de vida.', en: 'Bosses have +20% health.' },
    fact: { es: 'Las bacterias resistentes, como MRSA, sobreviven a tratamientos que matarían a otras.', en: 'Resistant bacteria, like MRSA, survive treatments that would kill others.' },
    apply: (m) => (m.bossHp += 0.2),
  },
  {
    name: { es: 'Desnutrición', en: 'Malnutrition' },
    desc: { es: 'Los patógenos sueltan un 30% menos de proteínas.', en: 'Pathogens drop 30% fewer proteins.' },
    fact: { es: 'Durante una infección grave el cuerpo gasta sus reservas de proteínas muy rápido.', en: 'During a severe infection the body burns through its protein reserves very fast.' },
    apply: (m) => (m.prot -= 0.3),
  },
  {
    name: { es: 'Choque séptico', en: 'Septic shock' },
    desc: { es: 'Oleadas aún más grandes y patógenos otro 10% más rápidos.', en: 'Even bigger waves and pathogens another 10% faster.' },
    fact: { es: 'Es la forma más grave de la sepsis: una emergencia médica que se trata en cuidados intensivos.', en: 'The most severe form of sepsis: a medical emergency treated in intensive care.' },
    apply: (m) => {
      m.budget += 2;
      m.speed += 0.1;
    },
  },
];

// Modificadores acumulados hasta el nivel n (0 = normal)
export function sepsisMods(n = 0) {
  const m = { hp: 1, speed: 1, budget: 0, shot: 1, maxHp: 0, skillCd: 1, bossHp: 1, prot: 1 };
  for (let i = 1; i <= Math.min(n, SEPSIS_MAX); i++) SEPSIS[i].apply(m);
  return m;
}

// Recompensa: +15% de citocinas por nivel
export const sepsisReward = (n) => 0.15 * n;
