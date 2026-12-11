# Registro de cambios

## v0.9.10-qa: base reproducible para pruebas de calidad

Esta versión no cambia la jugabilidad. No se tocaron el balance, la dificultad, los precios, los desbloqueos ni los patrones de ataque, y no se añadieron enemigos, células ni zonas. Todo lo nuevo se activa solo con parámetros de URL o con la telemetría, que es voluntaria.

**Añadido**
- **Parámetros de URL** (`src/systems/devmode.js`):
  - `?debug=1`: modo de pruebas.
  - `?renderer=canvas|webgl`: fuerza el renderizador.
  - `?seed=N`: semilla fija.
  - `?telemetry=1|0`: activa o apaga la telemetría.
  - `?mute=1`: sin sonido.
- **Perfil de guardado separado** en el modo de pruebas (`inmune.save.debug.v1`). Las partidas de prueba no tocan el progreso, las estadísticas ni los desbloqueos normales (`inmune.save.v1`).
- **Panel de desarrollador** en HTML (`src/systems/devpanel.js`; botón "DEV" o F2):
  - Partida: célula, piso o zona, jefe, Sepsis 0-10 y semilla con RNG determinista opcional.
  - Combate: invulnerable, daño x10, ATP infinito y velocidad x1/x2/x4. También curar, eliminar sala, ir al jefe, siguiente piso, reiniciar piso, repetir combate, generar cualquier especie y añadir mejoras.
  - Visualización: hitboxes y caras sólidas del mapa, destino y velocidad de cada enemigo, sala activa y marcas de incidentes.
  - Perfil de pruebas: citocinas, mejoras permanentes, memoria inmunológica por especie, descubrir la enciclopedia y reiniciar.
- **API para automatizar pruebas**: `window.__inmune`, completa solo con `?debug=1`.
- **Detector de navegación** (`src/systems/devhooks.js`): registra enemigos atascados, dentro de un muro o fuera de su sala.
- **Telemetría local y voluntaria** (`src/systems/telemetry.js`), exportable en JSON o CSV. Nunca envía datos a ningún servidor.
- **Pruebas de extremo a extremo** con Playwright (`tests/`, `playwright.config.js`), en WebGL y en Canvas.
- **Servidor estático sin dependencias**: `scripts/serve.mjs`.
- **Documentación**: `docs/QA.md`, este registro y `LICENSES/`.

**Cambios técnicos menores (sin efecto en el juego normal)**
- `Player.hurt` recibe el tipo de ataque, que solo se usa para la telemetría.
- `Enemy.moveToward` guarda el destino (`navX`, `navY`) para dibujarlo en el modo de pruebas.
- La navegación con teclado de los menús ignora el panel de desarrollador.
- Versiones de las dependencias fijadas sin `^`.

## v0.9.9: respaldo del progreso con código
- Ajustes → Respaldo: exportar o importar todo el progreso con un código `INMUNE1-…`.
