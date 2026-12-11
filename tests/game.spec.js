// Juego normal (sin ?debug): menús con clics reales, partida, controles,
// guardado y "Continuar", respaldo y errores de JavaScript.
import { test, expect, clickButton, gameState, walkTo, expectNoErrors } from './helpers.js';

test.describe('juego normal', () => {
  test('carga, menús, partida, controles, guardado y continuar', async ({ page, open, errors, renderer }) => {
    await open();
    // renderizador elegido por la URL (1 = Canvas, 2 = WebGL en Phaser)
    const type = await page.evaluate(() => window.__game.renderer.type);
    expect(type).toBe(renderer === 'canvas' ? 1 : 2);
    // el juego normal usa su clave de guardado y no tiene API de pruebas
    const info = await page.evaluate(() => ({ key: window.__inmune.saveKey, dev: window.__inmune.dev.on, api: typeof window.__inmune.startRun }));
    expect(info).toEqual({ key: 'inmune.save.v1', dev: false, api: 'undefined' });
    expect(await page.locator('#inmune-dev').count()).toBe(0);

    // Menú → Ajustes → Volver
    await clickButton(page, 'Menu', /^Ajustes$/);
    await page.waitForFunction(() => window.__game.scene.isActive('Settings'));
    await clickButton(page, 'Settings', /^Volver$/);
    await page.waitForFunction(() => window.__game.scene.isActive('Menu'));
    // Menú → Enciclopedia → Volver
    await clickButton(page, 'Menu', /^Enciclopedia$/);
    await page.waitForFunction(() => window.__game.scene.isActive('Codex'));
    await clickButton(page, 'Codex', /^Volver$/);
    await page.waitForFunction(() => window.__game.scene.isActive('Menu'));

    // Jugar → selección de célula → tutorial apagado → Comenzar
    await clickButton(page, 'Menu', /^Jugar$/);
    await page.waitForFunction(() => window.__game.scene.isActive('CellSelect'));
    await clickButton(page, 'CellSelect', /^Tutorial: Sí$/);
    await clickButton(page, 'CellSelect', /^Tutorial: No$/, { click: false }); // espera a que se reinicie con el tutorial apagado
    await clickButton(page, 'CellSelect', /^Comenzar$/);
    await page.waitForFunction(() => window.__game.scene.getScene('Game')?.player, null, { timeout: 15_000 });
    let s = await gameState(page);
    expect(s.hub).toBe(true);
    expect(s.floor).toBe(-1);

    // movimiento con teclado (D a la derecha)
    await page.waitForTimeout(600);
    const x0 = (await gameState(page)).x;
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(500);
    await page.keyboard.up('KeyD');
    expect((await gameState(page)).x).toBeGreaterThan(x0 + 20);

    // ataque (J), habilidad (Espacio) y esquiva (Shift)
    await page.keyboard.down('KeyJ');
    await page.waitForTimeout(400);
    await page.keyboard.up('KeyJ');
    const shots = await page.evaluate(() => window.__game.scene.getScene('Game').playerBullets.getChildren().length);
    expect(shots).toBeGreaterThan(0);
    const atp0 = (await gameState(page)).atp;
    await page.keyboard.down('Space');
    await page.waitForTimeout(100);
    await page.keyboard.up('Space');
    expect((await gameState(page)).atp).toBeLessThan(atp0);
    await page.waitForTimeout(1200);
    await page.keyboard.down('KeyA');
    await page.keyboard.down('ShiftLeft');
    await page.waitForTimeout(60);
    const dodged = await page.evaluate(() => { const g = window.__game.scene.getScene('Game'); return g.player.dodges > 0; });
    await page.keyboard.up('ShiftLeft');
    await page.keyboard.up('KeyA');
    expect(dodged).toBe(true);

    // pausa con Esc y volver
    await page.waitForTimeout(500);
    await page.keyboard.press('Escape', { delay: 80 });
    await page.waitForFunction(() => window.__game.scene.isActive('Pause'));
    await page.waitForTimeout(300);
    await page.keyboard.press('Escape', { delay: 80 });
    await page.waitForFunction(() => !window.__game.scene.isActive('Pause'));

    // transición: andar hasta el portal de la médula → piso 1-1
    const portal = await page.evaluate(() => {
      const p = window.__game.scene.getScene('Game').children.list.find((o) => o.texture?.key === 'portal');
      return { x: p.x, y: p.y };
    });
    await walkTo(page, portal.x, portal.y, { timeout: 20_000, near: 6 });
    await page.waitForFunction(() => window.__game.scene.getScene('Game')?.floorIndex === 0 && window.__game.scene.getScene('Game').player, null, { timeout: 15_000 });
    s = await gameState(page);
    expect(s.hub).toBe(false);

    // guardado al empezar el piso
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('inmune.save.v1')).savedRun);
    expect(saved?.floor).toBe(0);
    expect(await page.evaluate(() => localStorage.getItem('inmune.save.debug.v1'))).toBeNull();

    // recargar → "Continuar" retoma el piso guardado
    await expectNoErrors(page, errors);
    await open();
    await clickButton(page, 'Menu', /^Continuar/);
    await page.waitForFunction(() => window.__game.scene.getScene('Game')?.player && window.__game.scene.getScene('Game').floorIndex === 0, null, { timeout: 15_000 });
    expect((await gameState(page)).hub).toBe(false);
    await page.waitForTimeout(1000);
    await expectNoErrors(page, errors);
  });

  test('código de respaldo: exportar e importar en otro navegador', async ({ page, browser, open, errors }) => {
    // progreso de ejemplo en el perfil normal de este contexto (vacío y aislado)
    await open();
    await page.evaluate(() => {
      const d = JSON.parse(localStorage.getItem('inmune.save.v1') || '{}');
      d.citos = 321;
      d.runs = 4;
      d.kills = { saureus: 31 };
      localStorage.setItem('inmune.save.v1', JSON.stringify(d));
    });
    await open();
    await clickButton(page, 'Menu', /^Ajustes$/);
    await page.waitForFunction(() => window.__game.scene.isActive('Settings'));
    await clickButton(page, 'Settings', /^Respaldo$/);
    await expect(page.locator('#inmune-backup')).toBeVisible();
    const code = await page.locator('#inmune-backup textarea').inputValue();
    expect(code).toMatch(/^INMUNE1-/);
    await expectNoErrors(page, errors);

    // otro navegador (contexto vacío): un código alterado se rechaza y el bueno se acepta
    const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, locale: 'es-MX' });
    const p2 = await ctx.newPage();
    const errs2 = [];
    p2.on('pageerror', (e) => errs2.push(e.message));
    await p2.goto('/?mute=1');
    await p2.waitForFunction(() => window.__game?.scene?.isActive('Menu'));
    await clickButton(p2, 'Menu', /^Ajustes$/);
    await clickButton(p2, 'Settings', /^Respaldo$/);
    const area = p2.locator('#inmune-backup textarea');
    await area.fill(code.slice(0, -6) + 'AAAAAA');
    await p2.getByRole('button', { name: 'Cargar código' }).click();
    await expect.poll(() => p2.evaluate(() => JSON.parse(localStorage.getItem('inmune.save.v1') || '{}').citos || 0)).toBe(0);
    await area.fill(code);
    await p2.getByRole('button', { name: 'Cargar código' }).click();
    await expect.poll(() => p2.evaluate(() => JSON.parse(localStorage.getItem('inmune.save.v1') || '{}').citos)).toBe(321);
    expect(await p2.evaluate(() => JSON.parse(localStorage.getItem('inmune.save.v1')).kills.saureus)).toBe(31);
    expect(errs2).toEqual([]);
    await ctx.close();
  });
});
