// Zonas del cuerpo. Cada zona tiene 3 pisos; una partida recorre las zonas en orden.
export const ZONES = [
  {
    id: 'skin',
    name: { es: 'Piel · Herida infectada', en: 'Skin · Infected wound' },
    host: 'kera', // célula sana que los virus infectan
    bosses: ['mrsa', 'melanoma'], // el jefe del último piso se elige al azar entre estos
    hostInfected: 'kera_infected',
  },
  {
    id: 'gut',
    name: { es: 'Intestino · Infección intestinal', en: 'Gut · Intestinal infection' },
    host: 'entero',
    bosses: ['giardiaboss', 'cdiff'],
    hostInfected: 'entero_infected',
  },
  {
    id: 'brain',
    name: { es: 'Sistema nervioso · Meningitis y encefalitis', en: 'Nervous system · Meningitis and encephalitis' },
    host: 'neuron',
    bosses: ['rabies', 'glioblastoma'],
    hostInfected: 'neuron_infected',
  },
];

// Todos los jefes (para desbloqueos y estadísticas).
export const BOSS_IDS = ZONES.flatMap((z) => z.bosses);

// 3 pisos cortos por zona (x-1, x-2 y x-3 con jefe): partidas con más
// avance y menos salas por piso, para que no se hagan monótonas.
export const FLOORS_PER_ZONE = 3;
export const TOTAL_FLOORS = ZONES.length * FLOORS_PER_ZONE;
// Como en Soul Knight, solo el último piso de cada zona tiene jefe; los demás acaban en un portal.
export const isBossFloor = (floor) => floor % FLOORS_PER_ZONE === FLOORS_PER_ZONE - 1;
// Jefe de la zona para esta partida (al azar, pero fijo según la semilla de la partida).
export const bossFor = (floor, seed) => {
  const list = ZONES[zoneOf(floor)].bosses;
  return list[((seed >>> 0) + zoneOf(floor) * 7919) % list.length];
};
export const zoneOf = (floor) => Math.max(0, Math.min(ZONES.length - 1, Math.floor(floor / FLOORS_PER_ZONE)));
// "1-1", "1-2", "2-1"...
export const floorLabel = (floor) => `${Math.floor(floor / FLOORS_PER_ZONE) + 1}-${(floor % FLOORS_PER_ZONE) + 1}`;
