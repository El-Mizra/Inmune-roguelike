// Utilidades compartidas por las pruebas.
import { test as base, expect } from '@playwright/test';

// `renderer` es una opción de proyecto (webgl | canvas) que se añade a la URL.
export const test = base.extend({
  renderer: ['webgl', { option: true }],
  // errores de JavaScript de la página: cualquier prueba falla si aparece alguno
  errors: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
    });
    await use(errors);
  },
  open: async ({ page, renderer }, use) => {
    await use(async (params = '') => {
      const q = new URLSearchParams(params);
      q.set('renderer', renderer);
      if (!q.has('mute')) q.set('mute', '1');
      await page.goto(`/?${q}`);
      await page.waitForFunction(() => window.__game?.scene?.isActive('Menu'), null, { timeout: 30_000 });
    });
  },
});
export { expect };

// Errores capturados por guard.js (los errores de un fotograma no llegan a pageerror).
export async function guardErrors(page) {
  return page.evaluate(() => {
    try {
      return JSON.parse(localStorage.getItem('inmune.errors') || '[]');
    } catch {
      return [];
    }
  });
}

export async function expectNoErrors(page, errors) {
  const guarded = await guardErrors(page);
  expect([...errors, ...guarded.map((e) => `guard: ${e.msg || e.message || JSON.stringify(e)}`)]).toEqual([]);
}

// Hace clic de verdad (ratón) sobre el botón de Phaser cuyo texto coincide.
export async function clickButton(page, sceneKey, pattern, { click = true } = {}) {
  const src = pattern instanceof RegExp ? pattern.source : pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const flags = pattern instanceof RegExp ? pattern.flags : '';
  const pt = await page.waitForFunction(
    ({ sceneKey, src, flags }) => {
      const g = window.__game;
      const s = g.scene.getScene(sceneKey);
      if (!s || !s.sys.isActive()) return null;
      const re = new RegExp(src, flags);
      const stack = [...s.children.list];
      while (stack.length) {
        const o = stack.pop();
        if (o.list) stack.push(...o.list);
        if (o.type === 'Text' && re.test(o.text) && o.visible) {
          const c = o.parentContainer || o;
          const m = c.getWorldTransformMatrix ? c.getWorldTransformMatrix() : null;
          const x = m ? m.tx : c.x;
          const y = m ? m.ty : c.y;
          const r = g.canvas.getBoundingClientRect();
          return { x: r.left + (x * r.width) / g.scale.width, y: r.top + (y * r.height) / g.scale.height };
        }
      }
      return null;
    },
    { sceneKey, src, flags },
    { timeout: 15_000 },
  );
  const { x, y } = await pt.jsonValue();
  if (!click) return { x, y };
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(40);
  await page.mouse.up();
}

export const gameState = (page) =>
  page.evaluate(() => {
    const s = window.__game.scene.getScene('Game');
    if (!s || !s.sys.isActive() || !s.player) return null;
    const p = s.player;
    return {
      floor: s.floorIndex,
      hub: !!s.isHub,
      x: p.x,
      y: p.y,
      hp: p.hp,
      atp: p.atp,
      dodges: p.dodges,
      bullets: s.playerBullets.countActive(),
      room: (s.activeRoom || s.currentRoom)?.type ?? null,
      enemies: s.enemies.getChildren().filter((e) => e.active && !e.dying).length,
    };
  });

// Mantiene pulsadas teclas de dirección hasta acercarse a (tx, ty) en el mundo.
export async function walkTo(page, tx, ty, { timeout = 15_000, near = 10 } = {}) {
  const t0 = Date.now();
  const held = new Set();
  const set = async (key, on) => {
    if (on && !held.has(key)) {
      await page.keyboard.down(key);
      held.add(key);
    } else if (!on && held.has(key)) {
      await page.keyboard.up(key);
      held.delete(key);
    }
  };
  try {
    while (Date.now() - t0 < timeout) {
      const s = await gameState(page);
      if (!s) return false;
      const dx = tx - s.x;
      const dy = ty - s.y;
      if (Math.hypot(dx, dy) < near) return true;
      await set('KeyD', dx > 4);
      await set('KeyA', dx < -4);
      await set('KeyS', dy > 4);
      await set('KeyW', dy < -4);
      await page.waitForTimeout(60);
    }
    return false;
  } finally {
    for (const k of held) await page.keyboard.up(k);
  }
}
