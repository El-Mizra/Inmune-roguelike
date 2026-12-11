# CLAUDE.md: contexto del proyecto para Claude Code

**Inmune: Defensa Celular** (en inglés *Cellular Defense*; subtítulo `titleSub` bajo el logo) es un roguelike pixel-art del sistema inmune, inspirado en *Soul Knight*. Controlas células inmunes reales contra patógenos y cáncer, con mecánicas basadas en biología real. Corre en navegador (PC y móvil) y está pensado para empaquetarse como app más adelante (Capacitor).

El autor habla español: responde en español. El diseño completo está en `docs/GDD.md`.

## Comandos

```bash
npm install       # dependencias
npm run dev       # servidor de desarrollo con recarga (también accesible desde el móvil en la misma red)
npm run build     # build de producción en dist/ (úsalo para comprobar que todo compila)
npm run preview   # sirve dist/
```

Pruebas automáticas: `npm run qa` (build + Playwright en WebGL y Canvas; `tests/`, `playwright.config.js`, servidor `scripts/serve.mjs`). Guía completa en `docs/QA.md`. Con Playwright se puede controlar el juego desde `window.__game` y, con `?debug=1`, desde `window.__inmune` (startRun, spawn, setCheat, status...).

## Arquitectura (Phaser 3 + Vite, JavaScript con módulos ES)

- `src/main.js`: configuración de Phaser. Resolución base 960×540, escala `EXPAND`. El orden de las escenas define cuál se dibuja encima.
- `src/data/`: **contenido**, separado de la lógica. Los textos son objetos `{ es, en }`.
  - `cells.js`: células jugables (estadísticas, arma `projectile` o `melee`, habilidad, datos reales).
  - `enemies.js`: patógenos y jefes (estadísticas, etiquetas, fichas de la enciclopedia), `FLOOR_POOLS` y `FLOOR_BOSSES`.
  - `upgrades.js`: mejoras basadas en moléculas reales, con `apply(stats)`. `only` restringe una mejora por tipo de arma.
- `src/entities/`:
  - `Player.js`: `buildStats()`, disparo y zarpazo, habilidades, daño y membrana.
  - `Enemy.js`: IA por especie en métodos `ai_<id>` e `init_<id>`.
  - `Bosses.js`: `MRSABoss` y `MelanomaBoss`.
- `src/scenes/`:
  - `GameScene.js`: salas, oleadas, proyectiles, NET, zarpazo, mejoras y portal.
  - `UIScene.js`: HUD, minimapa y controles táctiles.
  - Menús: `Menu`, `CellSelect`, `Settings`, `Codex`, `Pause`, `Choice` y `Result`.
- `src/systems/`:
  - `dungeon.js`: generación procedural del piso.
  - `i18n.js`: `t(clave)` para la interfaz y `L({es,en})` para el contenido.
  - `storage.js`: guardado en localStorage y memoria inmunológica.
  - `sfx.js`: sonido sintetizado con WebAudio.
  - `controls.js`: estado de los controles táctiles.
  - `ui.js`: botones, paneles y fuentes.
- `src/gfx/`: el pixel art **se genera por código**. `painter.js` es el pintor de píxeles y `sprites.js` contiene los sprites, paletas y animaciones. Para usar arte hecho a mano, carga imágenes con la misma clave de textura.
  - `tiles.js`: tilesets por zona (`TILESETS`, `drawTileset`), `autotile()` (convierte el mapa lógico 0 vacío/1 muro/2 cara/≥3 suelo en índices visuales: muros de dos baldosas de alto, bordes por vecinos, 8 variantes de suelo), manchas del suelo con ruido y tramado Bayer (`drawFloorStains`, incluye el tejido azul del ganglio) y el fondo de los menús (`menu_tissue`). Las baldosas sólidas son las de índice ≤ `VIS_SOLID_MAX`.
  - `decor.js`: decoración grande de 48 px por zona (`decor_big`, `BIG_DECOR`: folículo piloso, cripta, capilar con astrocito, adipocitos...).
  - `fx.js`: texturas de charco, niebla y anillo de aviso para `spawnHazard` (grises, se tiñen).
  - `rotsprite.js`: `bakeDiagonal` crea `<textura>_d` girada 45° (RotSprite). Los enemigos de `DIAGONAL_ANIMS` (`sprites.js`) apuntan en 8 direcciones: el setter `Enemy.rotation` gira en múltiplos de 90° y usa el cuadro diagonal para los intermedios (`aim` guarda el ángulo pedido).

## Convenciones

- Comentarios y nombres de contenido en español; las claves internas (ids) en inglés corto (`saureus`, `hsv1`).
- Todo texto visible debe existir en español e inglés.
- Cada mecánica nueva debe basarse en biología real y llevar su dato educativo (ficha o carta).
- Para la lógica de juego usa el reloj propio `scene.gt` (que respeta la pausa), no `time.now`.
- Una especie nueva se añade en `enemies.js` y luego con `ai_<id>` en `Enemy.js`, su sprite en `sprites.js` y su entrada en `CODEX_PATHOGENS` y `FLOOR_POOLS`.
- Una célula nueva se añade en `cells.js` (`playable: true`), con su sprite y su animación `<texture>_idle`, y su lógica en `Player.fire` y `Player.useSkill`.

## Estado actual

- **Células jugables** (cada una con un ataque y una habilidad propios):
  - Neutrófilo: gránulos + NET (red de ADN en pixel art, `makeNetTexture`).
  - Macrófago: zarpazo de barrido amplio con empuje (media luna `makeSwipeTexture`); fagocitar devuelve membrana; activación M1.
  - Célula NK: perforina a quemarropa (`pellets: 3`, poco alcance) + sinapsis; detecta al melanoma camuflado.
  - Linfocito T CD8: granzimas que persiguen (`homing`) y se enfocan (+12% por golpe seguido al mismo objetivo, `focus`); aprende durante la partida y tiene expansión clonal.
  - Linfocito B: anticuerpos que opsonizan (+30% de daño recibido), neutralizan virus y suman marcas de complemento (`complement: 4` → MAC, `addComplement`); ráfaga de célula plasmática.
  - Eosinófilo: gránulos de MBP con daño en área (`splash`) y +60% contra parásitos (`bonus.protozoan`); bomba de ECP lanzada en arco que deja un charco (`throwEcp`, `ecpBlast`, `updatePools`).
- **Zonas** (`src/data/zones.js`; 3 pisos por zona, 9 en total; la partida las recorre en orden; `floorLabel()` da "2-1"; `BOSS_IDS` reúne todos los jefes):
  - **Zona 1, la piel:** S. aureus, S. pyogenes, P. aeruginosa, Candida y HSV-1. Jefes: MRSA y melanoma.
  - **Zona 2, el intestino** (tileset `tiles_gut`, anfitriones `entero`): Salmonella (se esconde en células), E. coli O157:H7 (charcos de toxina Shiga con `spawnHazard`), rotavirus (infecta como el herpes) y Giardia (se adhiere y se blinda). Jefes: Giardia gigante (embiste, se adhiere y dispara en anillo, se divide) y C. difficile (toxinas, nubes y espora invulnerable).
  - **Zona 3, el sistema nervioso** (tileset `tiles_brain`, anfitriones `neuron`; sprites y decoración en `src/gfx/brain.js`): meningococo (`meningo`: cápsula que reduce el daño salvo opsonizado o con C3b, `capsuleBreak`; vesículas con endotoxina), *Cryptococcus* (`crypto`: nubes que frenan, `spawnHazard` con `slow`; célula titán a media vida), *Toxoplasma* (`toxo`: se desliza e invade neuronas, reutiliza `infected`) y *Naegleria* (`naegleria`: ameba que muerde con aviso o forma flagelada veloz y frágil); el piso 3-3 añade herpes. Jefes: rabia (`RabiesBoss`: embestidas, axones que se encienden, saliva y viriones `rabiesv`) y glioblastoma (`GlioblastomaBoss`: raíces de infiltración, anillos en empalizada, TGF-β que baja tu daño con `Player.suppress`, células `gliocell`).
  - **Escalado:** vida de enemigos `hpMult` y presupuesto de oleada crecen más despacio a partir del piso 6.
  - **Jefes:** solo en el último piso de cada zona (`isBossFloor`), elegido al azar entre `ZONES[z].bosses` con la semilla de la partida (`bossFor`). Los demás pisos acaban en una sala de salida con portal (`spawnPortal`). `FLOOR_BOSSES` ya no se usa.
  - **3 pisos por zona** (`FLOORS_PER_ZONE`), cortos: 3-4 salas de combate con 2 oleadas cada una, más mejora, tienda y salida o jefe. Las partidas guardadas llevan `run.v = 2`; las de la estructura anterior se descartan.
  - Para añadir una zona: entrada en `ZONES`, tileset y decoración en `sprites.js` (decoración: 6 marcos por zona en `decor`, marcos `zona*6`; hay que mover los de la médula y el ganglio, que van detrás), 3 entradas en `FLOOR_POOLS`, sus jefes en `ZONES[z].bosses` y sus pistas `explore_<id>` y `boss_<id>` en `TRACKS` (`sfx.js`).
- **Sistemas:** 27 mejoras (6 de ellas épicas propias de cada célula), 7 sinergias, enciclopedia y memoria inmunológica entre partidas.
- **Desbloqueo de células** (`unlock` en `cells.js`, `isUnlocked()`):
  - Neutrófilo: libre desde el principio.
  - Macrófago: completar 1 partida.
  - NK: eliminar 15 viriones de herpes o células infectadas.
  - T CD8: vencer a cualquier jefe.
  - B: memoria inmunológica nivel 1 contra 2 especies.
  - Eosinófilo: eliminar 20 parásitos (Giardia, Toxoplasma o Naegleria).
- **Esquiva (migración ameboide)** para todas las células: Shift o el botón de flechas táctil. Gasta ATP (`dodgeCost`), frames de invulnerabilidad (`Player.dodge`, `dodging`); los proyectiles la atraviesan y una esquiva justa devuelve ATP (`onPerfectDodge`). Paso propio en el tutorial y consejo `tip_dodge`.
- **Mejoras con rareza y sinergias** (`upgrades.js`): común, rara y épica (`rarity`, `RARITY_WEIGHT`, sorteo ponderado en `rollUpgrades`); cada célula tiene una épica propia (`cell`); 7 sinergias (`SYNERGIES`, se aplican en `buildStats` y se anuncian con `announceSynergy`). Las cartas muestran la rareza, "Mejora propia" y "★ Sinergia".
- **Efectos en pixel art** (`src/gfx/skillfx.js`): anillos nítidos que cambian de textura en cada radio (`ringBurst`, `makePixelRing`) en lugar de círculos vectoriales; NET, zarpazo y estelas. `src/gfx/hud.js`: joystick, botones táctiles (normal y pulsado), iconos de habilidades `sk_<id>` y el logo (`makeLogo`).
- **Médula ósea ampliada** (`setupHub`, sala de 23×15):
  - Cápsulas (`setupPods`, sprites `pod`/`pod_front` en `src/gfx/hubprops.js`): entrar en una cambia de célula (`swapCell` reinicia la escena con una partida nueva de esa célula). Las bloqueadas muestran qué falta.
  - Diana de práctica (`setupPractice`): un estafilococo que no muere (`Enemy.practice`) y muestra el daño por segundo.
  - Célula de memoria (`memcell`): abre la enciclopedia (`openCodex`, `Codex` con `from: 'Game'`).
  - Termómetro (`thermo`): elige la dificultad **Sepsis** (`ShopScene` con `vendor: 'sepsis'`).
- **Dificultad Sepsis 1-10** (`src/data/sepsis.js`): se desbloquea al ganar (`Save.sepsisMax`; ganar en N abre N+1). Cada nivel suma una regla con base real (bacteriemia, fiebre, toxemia, hipotensión, inmunoparálisis, choque séptico...) que se acumula en `sepsisMods` y se aplica en `hpMult`, `spawnWave`, `fireEnemyBullet`, `Enemy.speedNow`, `buildStats` y las proteínas. Da +15% de citocinas por nivel. Se guarda en `run.sepsis` y se ve en el HUD y en los resultados.
- **Modo de pruebas** (escondido: 5 toques en la versión del menú lo muestran en Ajustes; `settings.devUnlocked`. Si ya estaba activado sigue a la vista): desbloquea todas las células y añade un botón 🧪 (o la tecla T) en la partida. `DebugScene` ofrece invencible, daño x10, ATP infinito, velocidad del juego y de movimiento, curar, eliminar la sala, ir al jefe, siguiente piso y añadir cualquier mejora. Los trucos viven en `run.cheats`.
- **Modo QA por URL** (v0.9.10-qa, ver `docs/QA.md`): `?debug=1` (perfil `inmune.save.debug.v1` separado, panel HTML `devpanel.js` con botón DEV/F2, API `window.__inmune`), `?renderer=canvas|webgl`, `?seed=N`, `?telemetry=1`, `?mute=1` (`devmode.js`). `devhooks.js` dibuja hitboxes/destinos de la IA y detecta enemigos atascados, en muros o fuera de su sala. `telemetry.js`: telemetría local y voluntaria (JSON/CSV, nada sale del navegador); se alimenta desde `Player.hurt(gt, n, src, kind)`, `Enemy.takeDamage`, `onEnemyKilled`, `startBoss` y `finishRun`. Nada de esto cambia el juego normal.
- **Accesibilidad para todo público:**
  - Nombres sencillos de patógenos por defecto (`simpleName` en `enemies.js`; usa `N(def)` de `i18n.js` para mostrarlos). En Ajustes → Nombres se cambia a científicos.
  - `t()` usa la variante `<clave>_simple` si existe.
  - **Tutorial opcional:** botón "Tutorial: Sí/No" en la selección de célula (`Save.settings.tutorial`, que recuerda la elección; si nunca se ha tocado, solo se activa hasta completar el primero: `Save.wantsTutorial`). La partida lo guarda en `run.tutorial`.
    - Pasos guiados (`TUT_STEPS` en `GameScene`): en la médula ósea, moverse, la médula y sus tiendas, y el portal; en el primer piso, atacar, la habilidad, los indicadores y salir de la sala. Los pasos `info` avanzan al tocar el cuadro o con Enter. "Saltar" apaga el tutorial de esa partida.
    - Consejos de una vez por partida (`tip(id)` en `GameScene`, textos `tip_<id>` en `i18n.js`, registro en `run.tips`): solo 6 (vesícula, ganglio, puerta sellada, portal de salida, jefe y memoria). Los demás se quitaron en la v0.9.2 porque repetían el tutorial o se entienden jugando. Salen arriba al centro sin bloquear los toques (solo la × los cierra). Como mucho uno cada 25 s, salvo los de un momento concreto (vesícula, ganglio, portal, jefe, puerta sellada, zona); si toca esperar no se marcan como vistos. En `UIScene` solo espera uno en `tipQueue` y caduca a los 12 s.
  - La ficha de "nuevo en la enciclopedia" espera a que se limpie la sala (en combate solo sale un aviso de una línea, `discMini`). Con nombres sencillos muestra el consejo práctico (`tip` del enemigo) en vez de la descripción.
  - Las cartas de mejora muestran primero el efecto.
- **Estructura de piso:** la sala del jefe está sellada hasta limpiar todas las demás (`lockBossRoom`/`checkBossUnlock`). Las mejoras se eligen al recoger una vesícula en el centro de la sala de mejora y tras el jefe (`spawnVesicle`).
- **Velocidad:** todas las células se mueven un 18% más rápido (`MOVE_PACE` en `buildStats`).
- **Médula ósea y tiendas** (`src/data/shop.js`, `ShopScene`):
  - Cada partida empieza en la médula ósea (`run.floor = -1`, `generateHub`, `setupHub`), con un portal a la infección. Tiene su propio tileset (`tiles_marrow`: hueso trabecular y médula roja) y decoración (marcos 18-23 de `decor`). No se guarda la partida ahí y salir no cuenta como partida.
  - **Citocinas** (`Save.citos`): moneda entre partidas que se gana al terminar (eliminados + 20 por piso + 40 por jefe). La **célula madre** vende mejoras permanentes (`MARROW_ITEMS`, `Save.metaLevel`, aplicadas en `buildStats`/`newRun`) y la **célula dendrítica** vende vacunas (`Save.vaccinate`: memoria nivel 1).
  - **Proteínas** (`run.proteins`): moneda dentro de la partida que sueltan los enemigos.
  - **Cápsula del ganglio** (`decorateNodeCapsules` en `GameScene`, `drawNodeCapsule` y `CAPSULE_TINT` en `tiles.js`): los muros de la sala del ganglio se tiñen (tinte por baldosa, solo en WebGL) y se apagan poco a poco en los muros vecinos; encima van fibras de colágeno y vasos linfáticos aferentes con válvulas. En el suelo, el seno subcapsular es una franja clara junto a los muros y el tejido azul se mezcla con tramado en las entradas. Cada piso tiene una sala `shop` (ganglio linfático, con velo azulado, folículos, vénulas y fibras reticulares (marcos 24-26 de `decor`) y linfocitos paseando (`nodeLymphocytes`)) con consumibles, una molécula al azar y **acompañantes** (`HELPERS`, máximo 2, en `run.helpers`, lógica en `updateHelpers`): plaqueta, célula dendrítica, complemento (órbitas) y mastocito. Comprar uno repetido lo sube de nivel (hasta `HELPER_MAX_LV` = 3, `run.helperLv`, precio `helperCost`); con los dos huecos llenos, uno nuevo reemplaza al más antiguo. Nivel: plaqueta cura 1 cada 2 salas (nv. 2 cada sala, nv. 3 también 1 de membrana), dendrítica marca cada 3/2,2/1,5 s, complemento 2/3/4 esferas, mastocito cada 6/4,8/3,6 s con más alcance. Llevan una sombra verde de aliado (`drawShadows`).
  - Vendedores con `spawnVendor`; la tienda se reabre al alejarse y volver.
- **Guardado:** la partida se guarda al empezar cada piso (`Save.saveRun`) y se retoma desde el menú con "Continuar".
- **Respaldo del progreso** (Ajustes → Respaldo, `src/systems/backup.js`): `exportCode()`/`importCode()` en `storage.js` pasan todo el progreso (sin la partida a medias) a un código de texto `INMUNE1-<suma>.<base64>` para copiarlo a otro navegador, dispositivo o página (Netlify, itch.io). El progreso vive en `localStorage` de cada dominio, y en itch.io el juego corre en un iframe de otro dominio que el navegador puede borrar. Al cargar se pide `navigator.storage.persist()`. Las ventanas HTML (respaldo y aviso de errores de `guard.js`) se montan dentro de `document.fullscreenElement` si lo hay (si no, en pantalla completa no se verían) y sus toques no activan la pantalla completa (`main.js`).
- **Mejoras destacadas:** *Degranulación masiva* (disparo triple; `stats.multishot`). Las de v0.8 tienen mecánica propia: *H₂O₂* (quemadura, `stats.burn`, `Enemy.ignite`), *C5a* (impulso al eliminar, `stats.killRush`, `Player.rushMult`), *Inflamasoma NLRP3* (onda al eliminar, `stats.pyro`, `onKillEffects`) y *Tormenta de citocinas* (+50% daño, −1 integridad).
- **Economía y dificultad:** la molécula al azar del ganglio sube de precio con cada compra (`moleculeCost`, `run.molBought`). La vida de los jefes crece +4,5% por mejora (máx. +60%).
- **Sensación de golpe:** hit-stop (`hitStop`) al recibir daño y al vencer a un jefe, empuje leve y aplastado del enemigo al recibir un disparo, estela y destello de los proyectiles propios, números de daño enteros (daño ×10). Flechas en el borde hacia los enemigos fuera de cámara (`drawOffscreen`).
- **Cámara que encuadra la sala** (`updateCamera`, en `postupdate` para que no tiemble): zoom entero (`fitZoom`): "sala" es el mayor en que cabe una sala de combate de 21×15 con margen (2) y "cerca" suma 1 (3; por defecto en celular y PC, porque con 2 se veía muy pequeño). El valor guardado solo se respeta si el jugador lo eligió a mano (`viewSet`). Ajustes → Juego → Cámara (`Save.settings.view`). En cada eje en que la sala cabe, la cámara se queda en su centro; si no cabe, sigue a la célula sin asomarse más allá de los muros. En los pasillos la sigue directamente y al cambiar de sala se desliza (420 ms). Con "sala", los controles quedan sobre el vacío de los lados, como en Soul Knight.
- **Resultados:** quién te venció (`Player.lastHitBy`, a partir del `src` de balas, contacto y charcos) con un dato real, la build con iconos, récord personal (`Save.best`, también en el menú) y botón Compartir (`navigator.share` o copiar). Las listas se adaptan a la altura de la pantalla: menos filas de eliminados, células desbloqueadas en dos columnas y "+N más" (`moreN`) cuando no caben. Al vencer al jefe de una zona sale "¡Zona superada!" con fanfarria (`Sfx.victory`).
- **Selección de célula:** barra de avance hacia el desbloqueo (`unlock.progress`, `unlockProgress`).
- **Controles de PC:** WASD o flechas; clic o J para atacar (J apunta solo al enemigo más cercano o hacia donde miras); Espacio, K o clic derecho para la habilidad; Shift o L para esquivar. Abajo a la izquierda hay una barra de acciones con iconos, recarga y la tecla en una tapita (`drawKeys` en `UIScene`). El puntero es una mira en pixel art (`crosshairCursor`; vuelve el normal en pausa). En Ajustes, en PC no salen el joystick ni el tamaño de controles: en su lugar va la lista de teclas (`keysHelp`). El disparo automático también funciona en PC, y el cambio de cámara se aplica al volver de Ajustes (`viewMode`). **Menús con teclado** (`src/systems/kbnav.js`, `installKeyboardNav`): en cualquier escena que no sea la partida, flechas o WASD mueven un marco dorado entre los objetos interactivos (`scene.input._list`, por cercanía en esa dirección), Enter o Espacio les envían `pointerdown`/`pointerup` y Esc o Retroceso pulsan "Volver"/"Cerrar" (si la escena no tiene su propio Esc). Sirve sin tocar cada escena.
- **Controles táctiles:** joystick fijo o flotante y tamaño normal o grande (Ajustes). Estilo plano y sobrio (`flatButton` en `hud.js`): aro claro, relleno oscuro translúcido, perilla lisa, mira (`ui_cross`) o zarpazo en el ataque y la recarga como una cuña que se abre (`ui_cd_skill`/`ui_cd_dodge`, `CD_FRAMES`); sin ATP, el aro de la habilidad se vuelve ámbar. Un toque entre la habilidad y la esquiva va al botón más cercano. **Disparo** en Ajustes → Juego: "mantener" (por defecto, como Soul Knight) o "auto" (ataca solo cuando hay un enemigo a tiro y a la vista, `Save.settings.fire`).
- **Primer minuto:** en la primera partida, la médula solo tiene el portal, la diana y las cápsulas (las tiendas y la enciclopedia aparecen al terminarla; texto `tut_marrow_first`). Con el tutorial, el portal de la médula no se abre hasta su paso; la célula aparece lejos del letrero de las cápsulas; la ficha de "nuevo en la enciclopedia" espera a que acabe el tutorial; el termómetro de Sepsis solo aparece tras la primera victoria.
- **Fluidez y estabilidad:**
  - La cámara sigue a la célula sin redondear a píxeles del mundo; solo se redondean los vértices a píxeles de pantalla (`renderRoundPixels`). No vuelvas a usar `roundPixels` en la cámara principal: con zoom 4 el desplazamiento iba a saltos. El `preRender` de la cámara ajusta el desplazamiento a píxeles **enteros de pantalla**: a medio píxel (cámara detenida en el borde de una sala alta), el redondeo abría una línea negra entre filas de baldosas.
  - La física usa paso variable (`fixedStep: false`); el truco de velocidad se aplica en `world.update`.
  - `src/systems/guard.js`: un error en un fotograma ya no congela el juego (Phaser deja de pedir fotogramas si uno falla). Los errores se guardan en `localStorage['inmune.errors']`. Si se repiten, o se pierde el contexto WebGL, aparece un aviso con "Seguir", "Menú" y "Recargar".
  - El HUD y el minimapa solo se redibujan cuando cambian.
  - Las puertas cerradas son baldosas sólidas para la célula (`setDoorTiles`), así no tiembla al empujarlas.
- **Audio:** música y efectos por separado (`Save.settings.music` y `Save.settings.sfx`). Las pistas están en `TRACKS` de `sfx.js` (menú, médula, exploración y jefe por zona) y se programan con el reloj de audio.
- **Iconos de mejoras:** `src/gfx/icons.js` (texturas `up_<id>`); se ven en las cartas de elección y en la cuadrícula de la pausa, junto con los acompañantes.
- **Autoría y créditos:** `src/data/about.js` guarda el autor (El-Mizra), el año y la versión (`VERSION`, la que sale en el menú; súbela en cada versión). El menú muestra "© año autor" y un botón Créditos (`CreditsScene`: autoría, licencias de Phaser (MIT) y de las fuentes (OFL) y aviso educativo). `index.html` lleva `meta author`/`copyright`.
- **Build para celular:** `npm run build:single` genera `dist-single/index.html`, el juego completo en un solo archivo.
- **Arte:**
  - Contorno selectivo (`Painter.outline`: más claro en el lado iluminado) y tramado en las esferas grandes (`blob`). Los colores aceptan alfa (`#rrggbbaa`).
  - Células jugables con 8 cuadros (`CELL_FRAMES`, `cellBody` en `sprites.js`): 0-3 reposo y 4-7 migración con lamelipodio y urópodo. Animaciones `<texture>_idle` y `<texture>_move`; `GameScene.animateCell` las elige y voltea con `flipX`.
  - Sombras de las células dibujadas en `postupdate` (no se quedan atrás) y sombras de los muros (`drawWallShadows`).
  - Halo aditivo (`glowAt`, textura `glow`) en el portal, la vesícula y los destellos de `burstFx`. Portal en espiral de 6 cuadros.
  - Decoración de la dermis (`decor`) solo con giros rectos, partículas ambientales, viñeta y anillo de lisis.
  - `Painter.rod` (bacilo con sombreado cilíndrico) y `Painter.flagellum` (flagelo ondulado); cápsulas translúcidas con `capsule()` en `brain.js`.
  - La enciclopedia pagina la lista cuando no caben las entradas; lo no descubierto se ve como silueta.
  - Puertas propias de cada zona (`DOOR_FRAME`), `Painter.rim` (luz de borde), proyectiles propios con `shot()` (borde claro, mezcla aditiva) y enemigos con `orb()` (contorno oscuro), partículas ambientales por zona (`AMBIENT_TINT`).
  - Paneles biselados y botones con 2 px de grosor que se hunden al pulsarlos (`drawPanel`, `button` en `ui.js`).

## Próximos pasos sugeridos

La hoja de ruta completa está en `docs/ROADMAP.md`.

Pendientes:
1. Eventos y salas de riesgo y recompensa. Las salas de combate ya tienen 4 formas (`COMBAT_SHAPES` en `dungeon.js`: normal 21×15, pequeña 15×11 con 2 enemigos menos de presupuesto, ancha 25×13 y alta 17×19; medidas impares para que los pasillos queden alineados) y solo usan las distribuciones de obstáculos que caben.
2. Partida diaria con semilla fija (la semilla solo fija los mapas; las mejoras usan `Math.random`).
3. Más mejoras raras y épicas, y más sinergias.

Contenido:
1. Microglía (célula del cerebro) y jefe secreto lupus (autoinmunidad).
2. Empaquetado con Capacitor para Android.
