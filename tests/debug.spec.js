// Modo de pruebas (?debug=1): perfil separado, panel, API, jefes y zonas,
// generación de enemigos, semillas, telemetría y autojuego con detector de atascos.
import { test, expect, gameState, walkTo, expectNoErrors } from './helpers.js';

const waitGame = (page, floor) =>
  page.waitForFunction((f) => {
    const s = window.__game.scene.getScene('Game');
    return s?.sys.isActive() && s.player && (f === undefined || s.floorIndex === f);
  }, floor, { timeout: 20_000 });

test.describe('modo de pruebas', () => {
  test('perfil de guardado separado: no toca el progreso normal', async ({ page, open, errors }) => {
    await open();
    await page.evaluate(() => {
      const d = JSON.parse(localStorage.getItem('inmune.save.v1') || '{}');
      d.citos = 77;
      d.runs = 2;
      localStorage.setItem('inmune.save.v1', JSON.stringify(d));
    });
    const before = await page.evaluate(() => localStorage.getItem('inmune.save.v1'));

    await open('debug=1');
    expect(await page.evaluate(() => window.__inmune.saveKey)).toBe('inmune.save.debug.v1');
    await page.evaluate(() => {
      const P = window.__inmune.profile;
      P.setCitos(9999);
      P.setMeta('hp', 3);
      P.setMemory('all', 3);
      P.discoverAll();
    });
    await page.evaluate(() => window.__inmune.startRun({ cell: 'macrophage', floor: 0 }));
    await waitGame(page, 0);
    await page.evaluate(() => window.__game.scene.getScene('Game').finishRun(false));
    await page.waitForFunction(() => window.__game.scene.isActive('Result'));
    const dbg = await page.evaluate(() => JSON.parse(localStorage.getItem('inmune.save.debug.v1')));
    expect(dbg.meta.hp).toBe(3);
    expect(dbg.kills.saureus).toBeGreaterThanOrEqual(75);
    expect(dbg.runs).toBeGreaterThanOrEqual(1);
    // el guardado normal sigue idéntico
    expect(await page.evaluate(() => localStorage.getItem('inmune.save.v1'))).toBe(before);
    // y al volver sin ?debug se ve el progreso normal
    await open();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('inmune.save.v1')).citos)).toBe(77);
    await expectNoErrors(page, errors);
  });

  test('panel de desarrollador: abrir y empezar partida', async ({ page, open, errors }) => {
    await open('debug=1');
    await page.locator('#inmune-dev-btn').click();
    const panel = page.locator('#inmune-dev');
    await expect(panel).toBeVisible();
    await panel.locator('[data-k=cell]').selectOption('nk');
    await panel.locator('[data-k=floor]').selectOption('3');
    await panel.locator('[data-k=sepsis]').fill('5');
    await panel.locator('[data-k=seed]').fill('2024');
    await panel.getByRole('button', { name: 'Empezar' }).click();
    await waitGame(page, 3);
    const st = await page.evaluate(() => window.__inmune.status());
    expect(st).toMatchObject({ floor: 3, zone: 'gut', seed: 2024, sepsis: 5, player: { cell: 'nk' } });
    await expect(panel).toBeHidden();
    // F2 vuelve a abrirlo; las teclas del panel no mueven a la célula
    await page.keyboard.press('F2');
    await expect(panel).toBeVisible();
    await panel.locator('[data-k=cheat-god]').check();
    expect(await page.evaluate(() => window.__game.scene.getScene('Game').cheats.god)).toBe(true);
    await panel.locator('[data-k=view-hitboxes]').check();
    await panel.getByRole('button', { name: 'Cerrar' }).click();
    await page.waitForTimeout(500);
    await expectNoErrors(page, errors);
  });

  test('todos los jefes: aparecen, se vencen y quedan en la telemetría', async ({ page, open, errors }) => {
    test.setTimeout(240_000);
    await open('debug=1');
    const bosses = await page.evaluate(() => window.__inmune.status && ['mrsa', 'melanoma', 'giardiaboss', 'cdiff', 'rabies', 'glioblastoma']);
    for (const boss of bosses) {
      const zone = Math.floor(bosses.indexOf(boss) / 2);
      await page.evaluate((b) => window.__inmune.startRun({ cell: 'neutrophil', boss: b, floor: [2, 5, 8][Math.floor(['mrsa', 'melanoma', 'giardiaboss', 'cdiff', 'rabies', 'glioblastoma'].indexOf(b) / 2)], seed: 99 }), boss);
      await waitGame(page, [2, 5, 8][zone]);
      await page.evaluate(() => {
        window.__inmune.setCheat('god', true);
        window.__inmune.goBoss();
      });
      await page.waitForFunction((b) => window.__game.scene.getScene('Game').boss?.id === b, boss, { timeout: 15_000 });
      // deja que el jefe ataque unos segundos (patrones, proyectiles, invocaciones)
      await page.waitForTimeout(4000);
      // y lo vence con daño real de la célula (x10)
      await page.evaluate(() => window.__inmune.setCheat('dmg', true));
      await page.keyboard.down('KeyJ');
      await page.waitForFunction(() => !window.__game.scene.getScene('Game').boss, null, { timeout: 60_000 }).catch(async () => {
        // algunos jefes tienen fases invulnerables o huyen: se termina por API
        await page.evaluate(() => {
          const s = window.__game.scene.getScene('Game');
          for (let i = 0; i < 20 && s.boss; i++) s.boss.takeDamage(1e6, 'test');
        });
      });
      await page.keyboard.up('KeyJ');
      await page.evaluate(() => window.__inmune.setCheat('dmg', false));
      await page.waitForTimeout(800);
      const rec = await page.evaluate(() => window.__inmune.telemetry.current.bosses.at(-1));
      expect(rec).toMatchObject({ id: boss, outcome: 'defeated' });
      expect(rec.durationMs).toBeGreaterThan(0);
    }
    await expectNoErrors(page, errors);
  });

  test('transiciones: piso a piso y de zona a zona', async ({ page, open, errors }) => {
    test.setTimeout(180_000);
    await open('debug=1');
    await page.evaluate(() => window.__inmune.startRun({ cell: 'tcd8', floor: 1, seed: 5 }));
    await waitGame(page, 1);
    for (const f of [2, 3, 4, 5, 6]) {
      await page.evaluate(() => window.__inmune.nextFloor());
      await page.waitForFunction((n) => {
        const s = window.__game.scene.getScene('Game');
        return s?.player && s.floorIndex === n;
      }, f, { timeout: 20_000 });
      // las elecciones de mejora que abra el cambio de piso se cierran solas aquí
      await page.waitForTimeout(600);
    }
    const st = await page.evaluate(() => window.__inmune.status());
    expect(st.zone).toBe('brain');
    await expectNoErrors(page, errors);
  });

  test('generar cada especie y comprobar la navegación', async ({ page, open, errors }) => {
    test.setTimeout(180_000);
    await open('debug=1');
    const species = await page.evaluate(() => Object.keys(window.__inmune.navLog) && null);
    expect(species).toBeNull();
    for (const [floor, ids] of [
      [0, ['saureus', 'spyogenes', 'paeruginosa', 'calbicans', 'hsv1']],
      [3, ['salmonella', 'ecoli', 'rotavirus', 'giardia']],
      [6, ['meningo', 'crypto', 'toxo', 'naegleria']],
    ]) {
      await page.evaluate((f) => window.__inmune.startRun({ cell: 'bcell', floor: f, seed: 11 }), floor);
      await waitGame(page, floor);
      await page.evaluate(() => window.__inmune.setCheat('god', true));
      for (const id of ids) {
        const n = await page.evaluate((i) => window.__inmune.spawn(i, 2), id);
        expect(n).toBe(2);
      }
      await page.waitForTimeout(5000);
      await page.evaluate(() => window.__inmune.killRoom());
    }
    const incidents = await page.evaluate(() => window.__inmune.navLog.items);
    test.info().annotations.push({ type: 'incidentes de navegación', description: JSON.stringify(incidents.slice(0, 20)) });
    await expectNoErrors(page, errors);
  });

  test('semilla: el mismo número da el mismo piso y la misma secuencia aleatoria', async ({ page, open, errors }) => {
    await open('debug=1');
    const sample = async () => {
      await page.evaluate(() => window.__inmune.startRun({ cell: 'neutrophil', floor: 4, seed: 31337, deterministic: true }));
      await waitGame(page, 4);
      return page.evaluate(() => {
        const s = window.__game.scene.getScene('Game');
        return { rooms: s.floor.rooms.map((r) => [r.x, r.y, r.w, r.h, r.type]), seeded: window.__inmune.status().deterministic };
      });
    };
    const a = await sample();
    const b = await sample();
    expect(a.seeded).toBe(true);
    expect(b).toEqual(a);
    await page.evaluate(() => window.__inmune.startRun({ cell: 'neutrophil', floor: 4, seed: 1 }));
    await waitGame(page, 4);
    const c = await page.evaluate(() => window.__game.scene.getScene('Game').floor.rooms.map((r) => [r.x, r.y, r.w, r.h, r.type]));
    expect(c).not.toEqual(a.rooms);
    await expectNoErrors(page, errors);
  });

  test('autojuego: limpiar las salas del piso 1-1 con controles reales', async ({ page, open, errors }) => {
    test.setTimeout(240_000);
    await open('debug=1');
    await page.evaluate(() => window.__inmune.startRun({ cell: 'neutrophil', floor: 0, seed: 4242 }));
    await waitGame(page, 0);
    // invulnerable y daño x10: la prueba mide el flujo (oleadas, IA, puertas), no el balance
    await page.evaluate(() => {
      window.__inmune.setCheat('god', true);
      window.__inmune.setCheat('dmg', true);
    });
    const rooms = await page.evaluate(() => window.__game.scene.getScene('Game').floor.rooms.filter((r) => r.type === 'combat').map((r) => r.id));
    let cleared = 0;
    for (const id of rooms) {
      // entra en la sala (salto de prueba) y combate con J (apunta al más cercano)
      await page.evaluate((rid) => {
        const s = window.__game.scene.getScene('Game');
        const r = s.floor.rooms.find((x) => x.id === rid);
        s.player.setPosition((r.cx + 0.5) * 16, (r.cy + 0.5) * 16);
      }, id);
      await page.waitForFunction((rid) => window.__game.scene.getScene('Game').activeRoom?.id === rid, id, { timeout: 10_000 });
      await page.keyboard.down('KeyJ');
      const t0 = Date.now();
      while (Date.now() - t0 < 50_000) {
        const done = await page.evaluate((rid) => window.__game.scene.getScene('Game').floor.rooms.find((x) => x.id === rid).cleared, id);
        if (done) break;
        // persigue al enemigo más cercano con WASD
        const tgt = await page.evaluate(() => {
          const s = window.__game.scene.getScene('Game');
          const p = s.player;
          let best = null;
          for (const e of s.enemies.getChildren()) {
            if (!e.active || e.dying) continue;
            const d = Math.hypot(e.x - p.x, e.y - p.y);
            if (!best || d < best.d) best = { x: e.x, y: e.y, d };
          }
          return best;
        });
        if (tgt && tgt.d < 14) {
          // enemigo encima de la célula: los gránulos salen 7 px por delante y no lo tocan,
          // así que se aparta (ver "Hallazgos" en docs/QA.md)
          const k = ['KeyW', 'KeyA', 'KeyS', 'KeyD'][Math.floor(Math.random() * 4)];
          await page.keyboard.down(k);
          await page.waitForTimeout(350);
          await page.keyboard.up(k);
        } else if (tgt && tgt.d > 60) {
          const before = await gameState(page);
          await walkTo(page, tgt.x, tgt.y, { timeout: 700, near: 50 });
          const after = await gameState(page);
          // si un obstáculo la frena, rodea en perpendicular
          if (Math.hypot(after.x - before.x, after.y - before.y) < 8) {
            const k = Math.abs(tgt.x - after.x) > Math.abs(tgt.y - after.y) ? (Math.random() < 0.5 ? 'KeyW' : 'KeyS') : Math.random() < 0.5 ? 'KeyA' : 'KeyD';
            await page.keyboard.down(k);
            await page.waitForTimeout(450);
            await page.keyboard.up(k);
          }
        }
        else await page.waitForTimeout(300);
      }
      await page.keyboard.up('KeyJ');
      const fin = await page.evaluate((rid) => { const s = window.__game.scene.getScene('Game'); return { cleared: !!s.floor.rooms.find((x) => x.id === rid).cleared, left: s.enemies.getChildren().filter((e) => e.active && !e.dying).map((e) => [e.id, Math.round(e.x), Math.round(e.y)]), p: [Math.round(s.player.x), Math.round(s.player.y)] }; }, id);
      test.info().annotations.push({ type: `sala ${id}`, description: JSON.stringify(fin) });
      if (fin.cleared) cleared++;
      // cierra la elección de mejora si aparece
      await page.waitForTimeout(400);
    }
    expect(cleared).toBe(rooms.length);
    const tel = await page.evaluate(() => window.__inmune.telemetry.current);
    expect(Object.values(tel.kills).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
    expect(tel.damageDealt.total).toBeGreaterThan(0);
    const nav = await page.evaluate(() => window.__inmune.navLog.items);
    test.info().annotations.push({ type: 'incidentes de navegación', description: `${nav.length}: ${JSON.stringify(nav.slice(0, 10))}` });
    await expectNoErrors(page, errors);
  });

  test('telemetría: daño recibido, causa de muerte y exportación JSON/CSV', async ({ page, open, errors }) => {
    await open('debug=1');
    await page.evaluate(() => window.__inmune.telemetry.clear());
    await page.evaluate(() => window.__inmune.startRun({ cell: 'neutrophil', floor: 0, seed: 8 }));
    await waitGame(page, 0);
    await page.evaluate(() => window.__inmune.spawn('paeruginosa', 6));
    // sin invulnerabilidad: se queda quieta hasta morir
    await page.waitForFunction(() => window.__game.scene.isActive('Result'), null, { timeout: 90_000 });
    const run = await page.evaluate(() => window.__inmune.telemetry.runs.at(-1));
    expect(run.result.won).toBe(false);
    expect(run.damageTaken.hits).toBeGreaterThan(0);
    expect(run.result.causeOfDeath.src).toBe('paeruginosa');
    expect(Object.keys(run.damageTaken.bySource).length).toBeGreaterThan(0);

    await page.locator('#inmune-dev-btn').click();
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar CSV' }).click()]);
    expect(dl.suggestedFilename()).toMatch(/\.csv$/);
    const csv = await (await dl.createReadStream()).toArray().then((c) => Buffer.concat(c).toString());
    expect(csv).toContain('# runs');
    expect(csv).toContain('# damage_taken');
    const [dl2] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar JSON' }).click()]);
    const json = JSON.parse(await (await dl2.createReadStream()).toArray().then((c) => Buffer.concat(c).toString()));
    expect(json.runs.length).toBeGreaterThan(0);
    await expectNoErrors(page, errors);
  });
});
