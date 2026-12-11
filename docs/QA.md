# Pruebas de calidad: guía técnica

Este documento explica cómo instalar, ejecutar, compilar, desplegar y probar **Inmune: Defensa Celular** (v0.9.10-qa), y cómo usar el modo de pruebas, la telemetría y las pruebas automáticas.

## 1. Requisitos

- **Node.js 20 o más reciente** (probado con Node 22.23).
- **npm**, que viene con Node.
- **Para las pruebas automáticas**: Chromium de Playwright, que se instala con `npx playwright install chromium`.

## 2. Instalar, ejecutar y compilar

```bash
npm ci                 # instala las versiones exactas de package-lock.json
npm run dev            # servidor de desarrollo con recarga: http://localhost:5173/
npm run build          # build de producción en dist/
npm run serve          # sirve dist/ en http://localhost:4173/ (scripts/serve.mjs, solo usa Node)
npm run build:single   # todo el juego en un solo archivo: dist-single/index.html
```

`dist/` es una carpeta estática y no necesita internet: las fuentes y Phaser van dentro, sin CDN. Puedes servirla con cualquier servidor HTTP sencillo. Por ejemplo:

```bash
node scripts/serve.mjs dist 8080
python3 -m http.server 8080 --directory dist
```

`dist-single/index.html` también se puede abrir directamente desde el disco (`file://`). Ahí, en cambio, algunos navegadores limitan `localStorage`.

**Para desplegar:**
- **Netlify**: arrastra la carpeta `dist/`.
- **itch.io**: sube un zip con el contenido de `dist/`, con `index.html` en la raíz, y marca "This file will be played in the browser".

## 3. Parámetros de URL

| Parámetro | Efecto |
| --- | --- |
| `?debug=1` | Modo de pruebas: perfil de guardado propio, todas las células desbloqueadas, panel de desarrollador y API `window.__inmune`. |
| `?renderer=canvas` | Fuerza Canvas 2D (sin aceleración gráfica). `?renderer=webgl` fuerza WebGL. Sin el parámetro, Phaser elige (AUTO). |
| `?seed=12345` | Semilla fija para las partidas de prueba (solo con `?debug=1`). |
| `?telemetry=1` / `?telemetry=0` | Activa o apaga la telemetría local. La elección se recuerda en ese navegador. |
| `?mute=1` | Sin música ni efectos (no cambia los ajustes guardados). |

Ejemplo: `http://localhost:4173/?debug=1&renderer=canvas&seed=42&mute=1`

## 4. Modo de pruebas (`?debug=1`)

### Perfil separado
- **Claves de guardado**:
  - modo de pruebas: `localStorage['inmune.save.debug.v1']`;
  - juego normal: `inmune.save.v1`, que no se lee ni se escribe en este modo.
- **Telemetría**: va por separado según el modo (`inmune.telemetry.debug.v1` o `inmune.telemetry.v1`).
- **Lo que hay en el perfil de pruebas**:
  - viene con el tutorial apagado y Sepsis hasta 10;
  - todo lo que se gane o se compre se queda ahí;
  - el botón "Reiniciar perfil de pruebas" lo devuelve al estado inicial.

### Panel de desarrollador
Ábrelo con el botón **DEV** (abajo al centro) o con **F2**. Mientras escribes en el panel, el teclado del juego se apaga.

- **Partida de prueba**:
  - **Qué se elige**: célula, piso (médula, 1-1 … 3-3), jefe (las dos opciones de cada zona), Sepsis 0-10 y semilla.
  - **"RNG determinista"**: además del mapa, fija `Math.random` (mejoras, botín, IA y oleadas) desde el inicio de cada piso, a partir de semilla + piso.
  - **Reiniciar piso**: vuelve al estado con que empezó el piso actual.
  - **Repetir combate**: reinicia las oleadas de la sala actual.
- **Combate**:
  - **Trucos**: invulnerable, daño x10, ATP infinito y velocidad x1/x2/x4.
  - **Acciones**: curar, eliminar sala, ir al jefe y siguiente piso.
  - **Generar**: N enemigos de cualquier especie junto a la célula.
  - **Mejoras**: añadir cualquier mejora.
- **Visualización**:
  - **Hitboxes**: los cuerpos de Arcade Physics y, en naranja, las caras sólidas del mapa.
  - **Destinos de la IA**: la velocidad en cian, el destino de `moveToward` en amarillo, una línea tenue hacia el objetivo y la sala activa en verde.
  - **Incidentes**: círculos sobre los enemigos atascados.
- **Perfil de pruebas**: citocinas, nivel de cada mejora permanente, memoria inmunológica (por especie o todas, niveles 0-3) y descubrir toda la enciclopedia.
- **Telemetría**: activar o apagar, exportar en JSON o CSV y borrar.

### API para automatizar (`window.__inmune`, solo con `?debug=1`)
```js
__inmune.startRun({ cell: 'nk', floor: 3, boss: 'cdiff', sepsis: 5, seed: 2024, deterministic: true, upgrades: ['h2o2'] })
__inmune.status()            // piso, sala, enemigos, jefe, célula, semilla, fps, incidentes…
__inmune.setCheat('god', true); __inmune.setCheat('speed', 4)
__inmune.spawn('saureus', 5); __inmune.killRoom(); __inmune.goBoss(); __inmune.nextFloor()
__inmune.restartFloor(); __inmune.repeatCombat(); __inmune.addUpgrade('c5a')
__inmune.view.hitboxes = true; __inmune.view.nav = true
__inmune.profile.setCitos(999); __inmune.profile.setMeta('hp', 3); __inmune.profile.setMemory('all', 2)
__inmune.navLog.items        // incidentes de navegación
__inmune.telemetry.toJSON(); __inmune.telemetry.toCSV()
```
Sin `?debug=1`, `window.__inmune` solo ofrece la versión, la telemetría y `status()`. `window.__game` es la instancia de Phaser.

### Detector de navegación
Cada 250 ms de juego revisa a los enemigos activos (no la diana ni los jefes en el caso "fuera de sala") y registra tres tipos de incidente:
- **`stuck`**: durante 3 s seguidos tiene velocidad (media > 12 px/s) pero no se ha movido más de 3 px.
- **`in_wall`**: lleva al menos 750 ms sobre una casilla que no es suelo.
- **`out_of_room`**: lleva al menos 1 s fuera del rectángulo de la sala de combate activa.

Cada incidente se guarda una sola vez por enemigo y por tipo, con especie, piso, sala, casilla y tiempo, en `navLog` y en la telemetría.

## 5. Telemetría local

- **Activación**: es voluntaria. Viene apagada en el juego normal y encendida en `?debug=1`. Se activa con `?telemetry=1` o desde el panel. Con la telemetría encendida y sin el modo de pruebas, el panel solo muestra la sección de telemetría.
- **Privacidad**: se guarda solo en `localStorage` de ese navegador, con un máximo de 200 partidas. **No se envía a ningún servidor**: el juego no hace ninguna petición de red.
- **Datos de cada partida**:
  - **Partida**: versión, perfil, célula, Sepsis, semilla y piso inicial.
  - **Duración**: total, y tiempo y mejoras por piso.
  - **Eliminaciones** por especie y **citocinas** ganadas.
  - **Daño infligido**: total y efectivo, por fuente (bala, zarpazo, NET, charco…) y por especie.
  - **Daño recibido**: por atacante y tipo de ataque (`shot:<textura>`, `contact`, `hazard:puddle`, `leukocidin`, `axon`…), con la membrana absorbida.
  - **Jefes**: tiempo de cada jefe y resultado.
  - **Causa de muerte**: atacante y tipo de ataque.
  - **Incidentes** de navegación.
  - **Trucos** usados: así se pueden filtrar las partidas "limpias".
- **CSV**: varias tablas en un mismo archivo, separadas por `# nombre`: `runs`, `kills`, `damage_taken`, `damage_dealt_by_source`, `damage_dealt_by_target`, `bosses`, `floors` y `navigation`.

## 6. Pruebas automáticas (Playwright + Chromium)

```bash
npx playwright install chromium     # una vez (no hace falta si ya está instalado)
npm run qa                          # build + todas las pruebas (WebGL y Canvas)
npx playwright test --project=canvas   # solo Canvas (equipos sin GPU)
npx playwright test tests/game.spec.js # un archivo
```

- **Ejecución**: `playwright.config.js` arranca `scripts/serve.mjs` sobre `dist/`, así que primero hay que compilar.
- **Chromium propio**: con `CHROMIUM_PATH=/ruta/chromium` se usa ese binario.
- **Resultados**: quedan en `test-results/results.json`.

`tests/game.spec.js` prueba el juego normal, sin `?debug`:
- **Carga y renderizador**: el juego carga con el renderizador pedido, usa la clave de guardado normal y no tiene panel.
- **Menús con clics reales en el lienzo**: Ajustes, Enciclopedia, Jugar, Tutorial y Comenzar.
- **Controles en la médula**: movimiento (D), ataque (J), habilidad (Espacio), esquiva (Shift) y pausa (Esc).
- **Transición y guardado**: caminar hasta el portal lleva al piso 1-1, que se guarda; tras recargar, "Continuar" retoma ese piso.
- **Respaldo**: el código se exporta y se importa en otro contexto de navegador; un código alterado se rechaza.

`tests/debug.spec.js` prueba el modo de pruebas:
- **Perfil aislado**: el guardado normal queda idéntico byte a byte.
- **Panel**: se abre con el botón y con F2, empieza una partida y activa trucos y vistas.
- **Jefes**: los 6 aparecen, atacan 4 s y se vencen, y quedan en la telemetría con su tiempo.
- **Transiciones**: piso a piso del 1-2 al 3-1, cruzando de zona.
- **Especies**: se generan las 13 especies normales de las 3 zonas, y se anotan los incidentes de navegación.
- **Semilla**: la misma semilla da el mismo mapa y una distinta da otro.
- **Autojuego**: limpia todas las salas de combate del 1-1 con controles reales (J y WASD), con invulnerabilidad.
- **Telemetría**: muerte real con causa registrada y exportación de JSON y CSV mediante descarga.

Todas las pruebas fallan si aparece cualquier error de JavaScript (`pageerror`, `console.error` o errores guardados por `guard.js`).

## 7. Limitaciones conocidas

- **Determinismo parcial**:
  - La semilla fija siempre el mapa.
  - Con "RNG determinista", también `Math.random`, aunque la física usa paso variable (`fixedStep: false`) y la IA depende del tiempo de cada fotograma, así que dos ejecuciones con la misma semilla pueden divergir en combate según la tasa de fotogramas.
  - Para reproducir con exactitud un combate se necesitaría un paso fijo, y eso cambiaría la sensación del juego, así que no se hizo en esta etapa.
- **Velocidad x2/x4**: escala el tiempo de juego, la física (`timeScale`), los temporizadores y las animaciones. Con delta por fotograma limitado a 50 ms, en equipos lentos el juego avanza algo menos de lo pedido. El paso de la física es más grande y puede haber más atravesamientos en colisiones rápidas. Úsala para llegar antes a un punto, no para medir balance.
- **Canvas**: el tinte por baldosa de la cápsula del ganglio solo se ve en WebGL; en Canvas se ve sin tinte.
- **Panel de desarrollador**: está solo en español (es una herramienta interna; el juego sigue en español e inglés).
- **Entornos probados**: las pruebas se ejecutaron solo en Linux (contenedor sin GPU) con Chromium 1.63 de Playwright, en WebGL (SwiftShader, por software) y en Canvas. **No se probó** en Firefox, Safari ni dispositivos móviles reales en esta etapa.
- **Compilar sin internet**: `npm ci` necesita internet la primera vez (o una caché de npm). La build resultante (`dist/`, `dist-single/`) ya no necesita red.
- **itch.io**: el juego corre en un iframe de otro dominio, y el navegador puede borrar su `localStorage`. Por eso existe el código de respaldo (Ajustes → Respaldo).

## 8. Hallazgos de esta etapa (sin corregir, a propósito)

No se cambió la jugabilidad. Esto queda anotado para la siguiente etapa:

1. **Enemigo encima de la célula.** En el autojuego, un *S. pyogenes* quieto exactamente sobre la célula (con invulnerabilidad activa) no recibía los gránulos del neutrófilo durante 50 s.
   - **Causa probable:** `Player.fire` crea el proyectil 7 px por delante de la célula, así que no toca a un enemigo pequeño centrado en ella.
   - **En el juego normal**, el daño por contacto suele obligar a moverse, por lo que solo pasa con invulnerabilidad. Falta comprobar si también ocurre sin ella.
2. **Falso "atasco" corregido en el detector.** Un enemigo que ya alcanzó a la célula y la empuja se marcaba como `stuck`. Ahora se ignora si está a menos de 18 px de la célula.
3. **Sin incidentes de navegación** al generar las 13 especies normales en salas de inicio de las 3 zonas, ni al limpiar las salas del 1-1. Esto se refiere a las semillas probadas, no a todas.
