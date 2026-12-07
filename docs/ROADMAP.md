# Hoja de ruta: Inmune en móvil y PC

Objetivo: un juego estilo *Soul Knight* que se juegue igual de bien en **celular (Android/iOS)** y en **PC**, con la misma base de código (Phaser + Vite).

## Fase 1. Jugable y publicable en web (corto plazo)
- [ ] Publicar la versión web gratis en **itch.io** o **GitHub Pages** (`npm run build` → subir `dist/`). Así cualquiera la prueba desde un enlace.
- [ ] Convertirla en **PWA instalable**: añadir íconos (192 y 512 px) y un *service worker* (`vite-plugin-pwa`) para que funcione sin conexión y se pueda "instalar" en el celular.
- [ ] Probar en celulares reales: rendimiento (60 fps), tamaño de los botones táctiles, vibración al recibir daño (`navigator.vibrate`) y que no se vean barras negras.
- [ ] Mando o gamepad en PC (la API Gamepad de Phaser).

## Fase 2. Contenido para runs de 15 a 20 minutos
- [x] **Zona 2, el intestino:** *Salmonella*, *E. coli* O157:H7, rotavirus y *Giardia*; jefes Giardia gigante y *C. difficile*.
- [x] **Zona 3, el sistema nervioso:** meningococo (cápsula), *Cryptococcus* (nubes que frenan, célula titán), *Toxoplasma* (se desliza e invade neuronas) y *Naegleria fowleri* (ameba y forma flagelada), más herpes (encefalitis); jefes **rabia** (embestidas, axones, saliva, viriones) y **glioblastoma** (infiltración, empalizada, TGF-β, células satélite).
- [x] **Eosinófilo** como célula nueva (v0.9): gránulos de MBP con área y bomba de ECP; +60% contra parásitos.
- [ ] **Microglía** como célula nueva (la célula inmune residente del cerebro).
- [ ] **Zona del pulmón:** *S. pneumoniae*, influenza y *Aspergillus*; como jefes, tuberculosis (granuloma) y cáncer de pulmón. Mecánica de zona: el moco ralentiza.
- [ ] **Zona 4, la sangre:** el flujo arrastra; sepsis y leucemia.
- [ ] **Zona 5, el ganglio linfático:** VIH (convierte aliados en enemigos) y linfoma.
- [ ] Idea del equipo pendiente: **sistema circulatorio** (jefe: lupus y autoinmunidad, donde tus propias células te atacan). Detalle en `GDD.md`.
- [ ] **Armas intercambiables** dentro de la partida (como en Soul Knight): distintos gránulos, anticuerpos IgM o IgA, etc.
- [ ] **Sala de tienda** con "antígenos" como moneda y **eventos especiales** (vacuna, fiebre, antibiótico).

## Fase 3. Calidad
- [ ] Arte hecho a mano: hojas de sprites con animación de caminar, atacar y morir (Aseprite o LibreSprite) que reemplacen las texturas generadas en `src/gfx/sprites.js` usando la misma clave.
- [x] Música por zona y por jefe (procedural, `TRACKS` en `sfx.js`) y música y efectos por separado en Ajustes.
- [x] Tutorial opcional (pasos guiados en la médula y el primer piso, más consejos durante la partida).
- [x] Movimiento fluido en pantallas de 60, 90 y 120 Hz; red de seguridad contra congelamientos (`guard.js`).
- [x] Iconos de mejoras en las cartas y en la pausa; HUD con valores numéricos.
- [x] Sprites con más detalle (v0.7): bacilos con sombreado cilíndrico (`Painter.rod`), flagelos ondulados (`Painter.flagellum`), cápsulas translúcidas y patógenos del intestino rehechos.
- [x] Movimiento de las células un 18% más rápido (`MOVE_PACE` en `Player.js`).
- [x] Sinergias entre mejoras (v0.9): 7 combinaciones, rarezas común/rara/épica y una épica propia por célula.
- [x] Esquiva con ATP para todas las células y ataque propio por célula (v0.9).
- [x] Dificultad **Sepsis 1-10** tras ganar (v0.9), con una regla nueva por nivel basada en la sepsis real.
- [x] Sala inicial (médula ósea) con cápsulas para cambiar de célula caminando, diana de práctica con daño por segundo, enciclopedia y termómetro de dificultad (v0.9).
- [x] Cámara que encuadra la sala completa y controles táctiles planos con recarga en cuña; disparo automático opcional (v0.9.1, panel de críticos).
- [ ] Panel de críticos v0.9.1, pendientes por orden:
  1. Primera partida más limpia: puestos de la médula que se abren poco a poco y de 28 a unos 12 consejos.
  2. Acompañantes: seguir con 2 huecos, pero comprar uno repetido lo sube de nivel (máx. 3) y, con los huecos llenos, comprar otro sustituye al más viejo. Contorno de aliado para distinguirlos. La plaqueta cura 1 cada 2 salas.
  3. Legibilidad con zoom 2: balas enemigas y cocos pequeños 1 px más grandes o con más contorno; esferas del complemento que no parezcan objetos.
  4. Cartas: el párrafo científico detrás de un "?" (o en la enciclopedia); números de daño solo en críticos y jefes (opcional).
  5. Fusionar las vacunas con la célula madre; llamar "Genes" a las mejoras permanentes.
- [ ] Partida diaria con semilla fija (que también fije `rollUpgrades`) y tabla de récords del día.
- [ ] Guardado en la nube (opcional, más adelante).

## Fase 4. Apps nativas
- **Android/iOS: Capacitor**
  ```bash
  npm install @capacitor/core @capacitor/cli @capacitor/android
  npx cap init Inmune com.mizra.inmune --web-dir=dist
  npm run build && npx cap add android && npx cap sync
  npx cap open android   # abre Android Studio para generar el APK/AAB
  ```
  Bloquear la orientación horizontal, quitar la barra de estado y publicar en Google Play (cuenta de desarrollador de 25 USD, pago único). iOS requiere una Mac y la cuenta de Apple (99 USD al año).
- **PC: Electron o Tauri** para generar un `.exe` y publicar en **Steam** o itch.io.

## Fase 5. Comunidad y lanzamiento
- [ ] Página en itch.io con capturas y GIFs; probarlo con estudiantes de medicina y biología (su lado educativo es un gran atractivo).
- [ ] Recoger opiniones, ajustar dificultad y balance.
- [ ] Modelo de negocio: gratis con un pago opcional (por ejemplo, desbloquear zonas), o un precio único bajo.

## Cómo usar este archivo con Claude
Sube `CLAUDE.md`, `docs/GDD.md` y este `docs/ROADMAP.md` a tu proyecto de Claude. Para programar, abre la carpeta del repositorio con Claude Code y pide, por ejemplo:
> "Lee CLAUDE.md y docs/ROADMAP.md. Hagamos la primera tarea pendiente de la Fase 1. Dime el plan antes de cambiar nada."
