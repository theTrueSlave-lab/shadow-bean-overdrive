import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdtemp, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { startServer as startLanServer } from '../lan-server.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const html = await readFile(join(root, 'index.html'), 'utf8');
const results = [];
const bundle=html.slice(html.indexOf('    const THREE='),html.indexOf('    const $ ='));
assert.equal(createHash('sha256').update(bundle).digest('hex'),(await readFile(join(root,'scripts/three-bundle.sha256'),'utf8')).trim(),'Bundled Three.js stays byte-for-byte identical to Step 3');
console.log('PASS original bundled Three.js SHA-256');
for (const [index, match] of [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)].entries()) {
  const result = spawnSync(process.execPath, ['--check', '--input-type=module'], { input: match[1], encoding: 'utf8' });
  assert.equal(result.status, 0, `Inline script ${index}: ${result.stderr}`);
  console.log(`PASS inline script ${index}: node --check`);
}
// Expose lexical references only in the test server's response, never in index.html.
const hook = `window.__smoke={combatFeedback,updateCombatFeedback,clearCombatFeedback,cameraImpulse,impactFeedback,arenaBounds,planInfantryGoal,startKick,resolveKickContact,selectWeapon,startRoll,toggleBeanTime,targetLockRing,explosionFx,showExplosion,updateExplosionFX,motionEchoes,updateMotionEchoes,campaignSurface,coverSurface,setPaused,setRngSeed(seed){rngState=seed;},MAX_ACTIVE_ENEMIES,spawnQueue,activeEnemyCount,updateSpawnQueue,applyEnemyArchetype,resetEnemy,updateCombo,updateCoopRevives,updateReviveVisuals,inviteFriend,inviteChallenge,calculateStageResult,get combo(){return combo;},THREE,PLAYER_RADIUS,ENEMY_RADIUS,CHARACTER_VISUAL_SCALE,INTERACTIVE_VISUAL_SCALE,beanDrops,updateBeanDrops,dropAmmo,pointVehicle,cameraTarget,clearArenaEffects,clearLine,cameraFocus,pose,updatePlayer,moveActor,vehicleRadius,updateTouchUI,updateTouchAim,updateAim,aimTouch,scene,get WORLD(){return WORLD;},get stagePlatforms(){return stagePlatforms;},get stageRoot(){return stageRoot;},spawnSurvivalWave,survivalLiving,updateSurvivalWatchdog,updateSurvival,get survival(){return survival;},get survivalStageNumber(){return survivalStageNumber;},get score(){return score;},BOSS_CLEAR_RADIUS,bossArenaHasClearance,bossArenaProps,bossHomePoint,reserveBossSpawn,revealBoss,syncBossPilot,bossPositionInvalid,liveBossEntity,bossAimTarget,bossAtPointer,moveVehicle,cameraOffset,clearInput,touch,touchReady,lightingRig,startSurvival,sampleArenaBrightness(){for(const actor of [player1,player2])actor.root.visible=false;for(const e of enemies)e.root.visible=false;for(const v of vehicles)v.root.visible=false;for(const h of hazards)h.root.visible=false;for(const b of bullets)b.mesh.visible=false;for(const p of particles)p.mesh.visible=false;camera.position.set(0,34,38);camera.lookAt(0,0,0);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);renderer.render(scene,camera);const gl=renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,x=Math.floor(w*.35),y=Math.floor(h*.35),width=Math.floor(w*.3),height=Math.floor(h*.4),pixels=new Uint8Array(width*height*4);gl.readPixels(x,y,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);let sum=0,lit=0;for(let i=0;i<pixels.length;i+=4){const l=pixels[i]*.2126+pixels[i+1]*.7152+pixels[i+2]*.0722;sum+=l;if(l>=45)lit++;}return {mean:sum/(pixels.length/4),litFraction:lit/(pixels.length/4),width:w,height:h,error:gl.getError()};},player1,player2,activePlayers,asPlayer,hazards,weaponSpawns,pvpScore,STAGES,makeStageWorld,createSaveBackup,restoreSaveBackup,saveProgress,pulseHaptic,BossPatternController,setEnemyState,updateMission,livingMissionEnemies,missionEnemyPosition,footHeightAt,missionGuidance,missionTarget,showObjectiveBriefing,updateMissionVisuals,updateMissionWatchdog,missionPointWalkable,nearestMissionNavPoint,net,activateMissionSwitch,enterBossZone,recordStageDeath,retryCheckpoint,skipStageIntro,missionCamera,makeNetSnapshot,applyNetSnapshot,get mission(){return mission;},setControlSetting,resetControlDefaults,spawnHazard,damageHazard,hazardBlast,updateHazards,damageActor,updateBoss,updateCampaignHUD,completeMissionZone,spawnGauntlet,spawnCampaignWave,completeStage,awardBeans,applyUpgrades,beanCapacity,updateLocalPlayers,pollGamepads,localCamera,clearStage,get boss(){return boss;},get progress(){return progress;},player,enemies,vehicles,bullets,particles,seaMines,oceanRoot,obstacles,sound,renderer,camera,aimPoint,keys,medkits,ammoPickups,resetGame,switchMap,damageVehicle,hurtPlayer,hitEnemy,updateHUD,emitBullet,fireVehicleProjectile,updateBullets,updateEnemy,updateVehicles,updateEnemyVehicleSpawns,assignEnemyPilot,bailPilot,updatePickups,dropMedkit,footSpawnClear,oceanIslandAt,nearestVehicle,circleFree,findPath,enterVehicle,exitVehicle,pointerAimForTest(x,y){pointer.set(x/innerWidth*2-1,1-y/innerHeight*2);pointerKnown=true;updateAim();},setAim(x,z){pointerKnown=false;aimPoint.set(x,0,z);},release(){resetTouch();keys.clear();player2.controls.clear();player2.shooting=false;mouseDown=shotQueued=rollQueued=rocketQueued=false;}};`;
assert.equal(html.split('clock.start();frame();').length, 2, 'Unique smoke-test insertion point');
const served = html.replace('clock.start();frame();', hook + 'clock.start();frame();');
const externalRequests = [];
const server = createServer((request, response) => {
  if (request.url === '/favicon.ico') { response.writeHead(204).end(); return; }
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  response.end(request.url.includes('smoke=1') ? served : html);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}/?smoke=1`;
const candidates = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean);
let executable;
for (const candidate of candidates) { try { await access(candidate); executable = candidate; break; } catch {} }
assert.ok(executable, 'Chrome is installed (or set CHROME_PATH)');
const profile = await mkdtemp(join(tmpdir(), 'shadow-bean-chrome-'));
const artifacts = await mkdtemp(join(tmpdir(), 'shadow-bean-smoke-'));
// Windows software rendering can fall below 1 FPS; retain an explicit software override for CI.
const angle = process.env.SMOKE_ANGLE || (process.platform === 'win32' ? 'd3d11' : 'swiftshader');
const chrome = spawn(executable, ['--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion', `--use-angle=${angle}`, '--enable-unsafe-swiftshader', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--window-size=1100,760', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
let chromeLog = '';
chrome.stderr.on('data', data => { chromeLog = (chromeLog + data).slice(-16000); });
let socket;
const runtimeErrors = [];
const browserErrors = [];
let nextId = 1;
const pending = new Map();
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn, label, timeout = 45000) {
  const deadline = Date.now() + timeout;
  let last;
  while (Date.now() < deadline) {
    try { last = await fn(); if (last) return last; } catch (error) { last = error.message; }
    if (runtimeErrors.length) throw new Error(`${label}: ${JSON.stringify(runtimeErrors)}`);
    await sleep(60);
  }
  throw new Error(`Timed out: ${label}; last=${JSON.stringify(last)}; Chrome=${chromeLog.slice(-2000)}`);
}
function cdp(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 45000);
    pending.set(id, { resolve, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const response = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
  return response.result.value;
}
async function state() { return evaluate('window.shadowBean.state'); }
async function advance(seconds) {
  const initial = (await state()).time;
  await until(async () => (await state()).time >= initial + seconds, `${seconds}s of game simulation`);
}
async function press(code, held = 0) {
  await down(code);
  if (held) await advance(held);
  await up(code);
}
async function down(code) { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', code, key: ({ Escape: 'Escape', Space: ' ', ShiftLeft: 'Shift' })[code] || code.replace(/^Key/, '').replace(/^Digit/, '').toLowerCase() }); }
async function up(code) { await cdp('Input.dispatchKeyEvent', { type: 'keyUp', code, key: code }); }
async function click(selector) {
  await until(()=>evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)}),r=e?.getBoundingClientRect();return !!r&&r.width>0&&r.height>0;})()`),`${selector} is visible`);
  await evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})`);
  await until(()=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)}),r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return el===hit||el.contains(hit);})()`),`${selector} accepts pointer input`);
  const point = await evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)}),r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
  await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
  await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...point });
  await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...point });
}
async function selectTrainingMap(map){
  const desktop=await evaluate('document.getElementById("mapButton").getClientRects().length>0');
  await click(desktop?'#mapButton':'#pauseButton');
  await click(`${desktop?'#mapPanel':'#pauseMenu'} [data-map="${map}"]`);
}
async function fire(seconds = .12, button = 'left') {
  // Close framing can project a fixed world target offscreen or onto HUD buttons.
  const point = await evaluate(`(()=>{const s=__smoke,p=s.player.vehicle?s.player.vehicle.root.position:s.player.root.position,preferred=p.z<-15?0:Math.PI,angles=[preferred,Math.atan2(-p.x,-p.z),...Array.from({length:32},(_,i)=>i*Math.PI/16)],targets=[...s.hazards.filter(h=>h.active&&['barrel','turret','mine','console'].includes(h.type)),...s.enemies.filter(e=>!e.dead&&!e.inVehicle),...s.vehicles.filter(v=>v.map===shadowBean.state.map&&!v.destroyed&&v!==s.player.vehicle)],blocked=(tx,tz)=>targets.some(o=>{const q=o.root.position,dx=tx-p.x,dz=tz-p.z,t=Math.max(0,Math.min(1,((q.x-p.x)*dx+(q.z-p.z)*dz)/(dx*dx+dz*dz)));return Math.hypot(q.x-p.x-dx*t,q.z-p.z-dz*t)<(o.type&&['car','tank','heli','boat'].includes(o.type)?s.vehicleRadius(o)+.3:1.1);});for(const distance of [12,10,8])for(const angle of angles){const tx=p.x+Math.sin(angle)*distance,tz=p.z+Math.cos(angle)*distance;if(Math.abs(tx)>29||Math.abs(tz)>29||!s.clearLine(p.x,p.z,tx,tz,.3)||blocked(tx,tz))continue;const t=new s.THREE.Vector3(tx,0,tz).project(s.camera),point={x:(t.x*.5+.5)*innerWidth,y:(-t.y*.5+.5)*innerHeight};if(t.z>-1&&t.z<1&&document.elementFromPoint(point.x,point.y)===document.getElementById('game'))return point;}throw Error('No clear visible arena target for mouse firing');})()`);
  await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', button, clickCount: 1, ...point });
  await advance(seconds);
  await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', button, clickCount: 1, ...point });
}
async function check(name, fn) {
  if(process.env.SMOKE_FILTER&&!new RegExp(process.env.SMOKE_FILTER,'i').test(name))return;
  try { await fn(); results.push({ name, passed: true }); console.log(`PASS ${name}`); }
  catch (error) {
    const diagnostic=await evaluate(`(()=>{const active=document.activeElement;return {viewport:[innerWidth,innerHeight],mode:shadowBean.state.mode,menuPage:[...document.querySelectorAll('[data-page]')].find(e=>!e.hidden)?.dataset.page,active:active?.outerHTML.slice(0,250),controls:['startTraining','menuButton','difficultyButton'].map(id=>{const e=document.getElementById(id),r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {id,rect:r.toJSON(),hit:hit?.outerHTML.slice(0,250)};})};})()`).catch(()=>null);
    const failure=await cdp('Page.captureScreenshot',{format:'png'}).catch(()=>null);if(failure)await writeFile(join(artifacts,`failure-${results.length+1}.png`),Buffer.from(failure.data,'base64'));
    results.push({ name, passed: false, error: error.stack, diagnostic });console.error(`FAIL ${name}: ${error.message}; state=${JSON.stringify(diagnostic)}`);
  }
  finally { await cdp('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]}).catch(()=>{});await evaluate('window.__smoke?.release()').catch(() => {}); }
}
async function arrange(map) {
  await evaluate(`(()=>{const s=__smoke;s.switchMap(${JSON.stringify(map)},true);s.player.hp=s.player.maxHp;s.player.spawnProtection=0;s.player.invulnerable=9999;for(const e of s.enemies){e.cooldown=999;e.windup=0;}for(const h of s.hazards)h.cooldown=999;for(const v of s.vehicles)v.fireCooldown=999;})()`);
}
async function board(type, map, enemy = false) {
  await arrange(map);
  await evaluate(`(()=>{const s=__smoke,v=s.vehicles.find(v=>v.map===${JSON.stringify(map)}&&v.type===${JSON.stringify(type)}&&${enemy ? "v.driver==='enemy'" : '!v.driver'});if(!v)throw Error('Vehicle missing');s.player.root.position.set(v.root.position.x+2.8,0,v.root.position.z);s.camera.position.copy(s.player.root.position).add(s.cameraOffset);s.camera.lookAt(s.player.root.position);window.__testedVehicle=v;})()`);
  await until(() => evaluate('getComputedStyle(document.getElementById("vehiclePrompt")).display!=="none"'), `${type} interaction prompt`);
  if (enemy) assert.match(await evaluate('document.getElementById("vehiclePrompt").textContent'), /Hijack/);
  await press('KeyE');
  await until(async () => (await state()).vehicle?.type === type, `${type} boarded with E`);
  await advance(.38);
  assert.equal(await evaluate('__smoke.player.root.visible'), false, 'Bean hides after entering');
  assert.equal(await evaluate('document.getElementById("vehicleHUD").classList.contains("active")'), true);
  await until(() => evaluate('__smoke.sound.engines.has(__smoke.player.vehicle)'), `${type} procedural engine`);
}
try {
  const port = await until(async () => (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0], 'Chrome debug port');
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const task = pending.get(message.id);
      if (!task) return;
      clearTimeout(task.timer); pending.delete(message.id);
      if (message.error) task.reject(new Error(JSON.stringify(message.error))); else task.resolve(message.result);
    } else if (message.method === 'Runtime.exceptionThrown') runtimeErrors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') browserErrors.push(message.params.args.map(arg => arg.value || arg.description).join(' '));
    else if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') browserErrors.push(message.params.entry.text);
    else if (message.method === 'Network.requestWillBeSent' && !message.params.request.url.startsWith('http://127.0.0.1:') && !message.params.request.url.startsWith('data:')) externalRequests.push(message.params.request.url);
  });
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
  await cdp('Runtime.enable'); await cdp('Page.enable'); await cdp('Log.enable'); await cdp('Network.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1100, height: 760, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.navigate', { url });
  await until(() => evaluate('window.shadowBeanReady===true'), 'game initialized');
  { const initial=await state(); console.log(`Chrome ready: ${initial.map}, ${initial.vehicles.length} vehicles, ${initial.enemies.length} enemies, ${initial.drawCalls} draw calls`); }
  if (!process.argv.includes('--probe')) {
    await click('#startTraining');
    await until(async () => (await state()).started, 'click to engage');
    await runTests();
  }
  assert.deepEqual(runtimeErrors, [], 'Zero uncaught runtime errors');
  assert.deepEqual(browserErrors, [], 'Zero browser console errors');
  assert.deepEqual(externalRequests, [], 'Game uses no external assets');
  const screenshot = await cdp('Page.captureScreenshot', { format: 'png' });
  await writeFile(join(artifacts, 'final.png'), Buffer.from(screenshot.data, 'base64'));
} catch (error) {
  results.push({ name: 'browser session', passed: false, error: error.stack });
  console.error(error.stack);
} finally {
  const report = { passed: results.every(result => result.passed), results, runtimeErrors, browserErrors, externalRequests };
  await writeFile(join(artifacts, 'report.json'), JSON.stringify(report, null, 2));
  console.log(`RESULT ${results.filter(result => result.passed).length}/${results.length} checks passed; ${runtimeErrors.length} runtime errors; ${browserErrors.length} console errors`);
  console.log(`Artifacts: ${artifacts}`);
  socket?.close(); chrome.kill(); server.close();
  await sleep(500);
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 }).catch(() => {});
  if (!report.passed) process.exitCode = 1;
}

async function runTests() {
  await check('Persistent scene lighting and bright palettes cover all six campaign stages and Survival Wave 1',async()=>{
    const luminance=hex=>{const value=typeof hex==='number'?hex:parseInt(String(hex).replace(/^0x/,''),16),r=value>>16&255,g=value>>8&255,b=value&255;return .2126*r+.7152*g+.0722*b;};
    const samples=[];
    try{
      for(let stage=1;stage<=6;stage++){
        const palette=await evaluate(`(()=>{const s=__smoke;shadowBean.edition.startStage(${stage});const r=s.lightingRig,p=s.STAGES[${stage-1}].palette,l=r.children;return {root:r.visible&&r.parent===s.scene,hemisphere:l.some(x=>x.isHemisphereLight&&x.visible),ambient:l.some(x=>x.isAmbientLight&&x.visible),directional:l.some(x=>x.isDirectionalLight&&x.visible&&x.castShadow),bounds:s.lightingRig.userData.sun.shadow.camera.left<=-80&&s.lightingRig.userData.sun.shadow.camera.right>=80&&s.lightingRig.userData.sun.shadow.camera.top>=80&&s.lightingRig.userData.sun.shadow.camera.bottom<=-80&&s.lightingRig.userData.sun.shadow.camera.far>=200,ground:p.ground,cover:p.cover};})()`);
        for(const field of ['root','hemisphere','ambient','directional','bounds'])assert.equal(palette[field],true,`Stage ${stage} persistent ${field} light`);
        assert.ok(luminance(palette.ground)>100,`Stage ${stage} floor palette is bright enough`);assert.ok(luminance(palette.cover)>115,`Stage ${stage} cover palette is bright enough`);assert.ok(Math.abs(luminance(palette.cover)-luminance(palette.ground))>15,`Stage ${stage} cover remains distinguishable`);
        if(stage===1||stage===2){const brightness=await evaluate('__smoke.sampleArenaBrightness()');samples.push({stage,...brightness});}
      }
      await evaluate('shadowBean.edition.startStage(1,true);document.querySelector("#pauseButton").click();document.querySelector("#restartButton").click()');const restartState=await evaluate('({visible:__smoke.lightingRig.visible,attached:__smoke.lightingRig.parent===__smoke.scene,mode:shadowBean.state.mode})');assert.deepEqual(restartState,{visible:true,attached:true,mode:'coop'});samples.push({restart:'Co-op Stage 1',...(await evaluate('__smoke.sampleArenaBrightness()'))});
      await evaluate('__smoke.startSurvival(1)');const survival=await evaluate('__smoke.sampleArenaBrightness()');samples.push({survivalWave:1,...survival});
      for(const sample of samples){assert.equal(sample.error,0,`Stage ${sample.stage??'Survival'} rendered readback is clean`);assert.ok(sample.width>0&&sample.height>0);assert.ok(sample.mean>45,`Rendered arena mean luminance is readable: ${JSON.stringify(sample)}`);assert.ok(sample.litFraction>.55,`Most arena pixels remain visible: ${JSON.stringify(sample)}`);}
      console.log('  Rendered brightness samples:',JSON.stringify(samples));
    }finally{await evaluate('shadowBean.edition.startTraining("warehouse")');}
  });
  for(const map of ['warehouse','ocean']){
    await check(`${map}: on-foot KeyW and KeyD change actual 3D coordinates`,async()=>{
      await arrange(map);
      const initial=await state(),before=initial.player;
      assert.equal(initial.started,true);assert.equal(initial.paused,false);assert.equal(initial.gameOver,false);
      assert.equal(await evaluate('__smoke.player.inVehicle===null&&__smoke.player.vehicle===null'),true,'On foot uses strictly null vehicle state');
      assert.equal(await evaluate('__smoke.footSpawnClear(__smoke.player.root.position.x,__smoke.player.root.position.z)'),true,'Clear spawn, away from props, vehicles and water edges');
      await down('KeyW');await down('KeyD');await advance(.3);await up('KeyW');await up('KeyD');
      const after=(await state()).player;
      assert.ok(after.x>before.x+.5,`D changes x: ${before.x} -> ${after.x}`);
      assert.ok(after.z<before.z-.5,`W changes z: ${before.z} -> ${after.z}`);
      assert.equal((await state()).vehicle,null);
      console.log(`  ${map}: (${before.x.toFixed(2)}, ${before.z.toFixed(2)}) -> (${after.x.toFixed(2)}, ${after.z.toFixed(2)})`);
      await arrange(map);const arrows=(await state()).player;
      await down('ArrowUp');await down('ArrowRight');await advance(.3);await up('ArrowUp');await up('ArrowRight');
      const moved=(await state()).player;assert.ok(moved.x>arrows.x+.5&&moved.z<arrows.z-.5,'Arrow keys move both axes');
    });
    await check(`${map}: on-foot key-only events work without KeyboardEvent.code`,async()=>{
      await arrange(map);const before=(await state()).player;
      await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'W',bubbles:true}));window.dispatchEvent(new KeyboardEvent('keydown',{key:'d',bubbles:true}));`);
      await advance(.3);
      await evaluate(`window.dispatchEvent(new KeyboardEvent('keyup',{key:'W',bubbles:true}));window.dispatchEvent(new KeyboardEvent('keyup',{key:'d',bubbles:true}));`);
      const after=(await state()).player;
      assert.ok(after.x>before.x+.5&&after.z<before.z-.5,'key fallback must move both axes');
    });
  }
  await check('HUD focus, Space dodge-roll, blur cleanup and resumed movement',async()=>{
    await arrange('warehouse');
    await evaluate('document.getElementById("mapButton").focus()');const before=(await state()).player;
    await press('KeyW',.2);assert.equal(await evaluate('document.activeElement.id'),'game');
    assert.ok((await state()).player.z<before.z-.3,'Movement blurs focused HUD button');
    const difficulty=(await state()).difficulty,muted=(await state()).muted;
    await evaluate('document.getElementById("difficultyButton").focus();__smoke.player.rollCooldown=0');
    await press('Space');await advance(.04);assert.ok((await state()).player.rollTimer>0,'Space rolls from HUD focus');
    assert.equal((await state()).difficulty,difficulty,'Space does not click a HUD button');assert.equal((await state()).muted,muted);
    await down('KeyD');await evaluate('window.dispatchEvent(new Event("blur"))');
    assert.equal(await evaluate('__smoke.keys.size'),0);assert.equal((await state()).paused,true);await up('KeyD');
    await press('Escape');assert.equal((await state()).paused,false);await advance(.5);
    const resumed=(await state()).player;await press('KeyD',.25);assert.ok((await state()).player.x>resumed.x+.3,'Movement works after resuming');
    await evaluate('document.getElementById("mapButton").focus()');await click('#game');assert.equal(await evaluate('document.activeElement.id'),'game','Canvas click takes keyboard focus');
  });
  await check('150 HP and 2.5 seconds of spawn protection on both maps',async()=>{
    for(const map of ['warehouse','ocean']){
      await evaluate(`(()=>{const s=__smoke;s.switchMap(${JSON.stringify(map)},true);s.resetGame();for(const v of s.vehicles)if(v.driver==='enemy')s.bailPilot(v);for(const e of s.enemies){e.dead=true;e.hp=0;e.root.visible=false;e.cooldown=999;e.windup=0;}for(const h of s.hazards){h.active=false;h.root.visible=false;}s.player.spawnProtection=2.5;s.player.invulnerable=2.5;})()`);
      const initial=await state();assert.equal(initial.player.maxHp,150);assert.equal(initial.player.hp,150);
      assert.ok(initial.player.spawnProtection>2.35&&initial.player.spawnProtection<=2.5);
      assert.equal(await evaluate('__smoke.player.inVehicle'),null);
      assert.ok(await evaluate('__smoke.footSpawnClear(__smoke.player.root.position.x,__smoke.player.root.position.z)'),'Spawn avoids obstacles, water edges and parked vehicles');
      await evaluate('__smoke.hurtPlayer(20,0,0)');assert.equal((await state()).player.hp,150,'Protected immediately');
      let protection=await evaluate('__smoke.player.spawnProtection');await advance(Math.max(0,protection-.7));
      protection=await evaluate('__smoke.player.spawnProtection');assert.ok(protection>.5,`Protection remains active (${protection.toFixed(2)}s)`);await evaluate('__smoke.hurtPlayer(20,0,0)');assert.equal((await state()).player.hp,150,'Still protected before 2.5s');
      protection=await evaluate('__smoke.player.spawnProtection');await advance(protection+.15);await evaluate('__smoke.hurtPlayer(20,0,0)');assert.equal((await state()).player.hp,130,'Damage applies after protection ends');
    }
  });
  await check('Health regenerates 5 HP/sec after four damage-free seconds and resets on damage',async()=>{
    await arrange('warehouse');
    await evaluate('(()=>{const s=__smoke;for(const v of s.vehicles)if(v.driver==="enemy")s.bailPilot(v);for(const e of s.enemies){e.cooldown=999;e.windup=0;}s.player.invulnerable=0;s.hurtPlayer(50,0,0);})()');
    const hurt=await state();assert.equal(hurt.player.hp,100);await advance(3.7);assert.equal((await state()).player.hp,100,'No early regeneration');
    await advance(1.35);const healed=await state();const expected=100+5*Math.max(0,healed.time-hurt.player.lastDamageTime-4);
    assert.ok(Math.abs(healed.player.hp-expected)<.15,`Regeneration rate: ${healed.player.hp} vs ${expected}`);
    await evaluate('__smoke.player.invulnerable=0;__smoke.hurtPlayer(10,0,0)');const hitAgain=(await state()).player.hp;
    await advance(.35);assert.equal((await state()).player.hp,hitAgain,'New damage restarts delay');
  });
  await check('Enemy drops green +30 HP medkits alongside ammo; healing caps at 150',async()=>{
    await arrange('warehouse');
    const drops=await evaluate('(()=>{const s=__smoke,e=s.enemies.find(e=>!e.inVehicle);e.root.position.set(4,0,1);s.hitEnemy(e,999,0,0);const kit=s.medkits.find(p=>p.active);return {ammo:s.ammoPickups.filter(p=>p.active).length,kits:s.medkits.filter(p=>p.active).length,green:kit.icon.children[0].material.color.getHex()};})()');
    assert.ok(drops.ammo>=1);assert.equal(drops.kits,1);assert.equal(drops.green,0x48eb83);
    const healed=await evaluate('(()=>{const s=__smoke,p=s.medkits.find(p=>p.active);s.player.hp=80;s.player.root.position.set(p.x,0,p.z);s.updatePickups(0);return s.player.hp;})()');assert.equal(healed,110);
    const capped=await evaluate('(()=>{const s=__smoke;s.dropMedkit(s.enemies.find(e=>e.dead));const p=s.medkits.find(p=>p.active);s.player.hp=150;s.player.root.position.set(p.x,0,p.z);s.updatePickups(0);const saved=p.active;s.player.hp=140;s.updatePickups(0);return {saved,hp:s.player.hp,consumed:!p.active};})()');
    assert.equal(capped.saved,true,'Full-health players leave medkits available');assert.equal(capped.hp,150);assert.equal(capped.consumed,true);
    await evaluate('__smoke.switchMap("ocean",true)');assert.equal((await state()).activeMedkits,0,'Map switch removes old medkits');
  });
  await check('Difficulty cycles Action / Hardcore / Chill and immediately scales damage and firing rates',async()=>{
    assert.equal((await state()).difficulty,'Action');
    for(const [name,damage,rate] of [['Hardcore',14,1.3],['Chill',6,.7],['Action',10,1]]){
      await arrange('warehouse');
      await evaluate('(()=>{const s=__smoke,e=s.enemies.find(e=>!e.inVehicle);s.player.root.position.set(0,0,0);s.player.invulnerable=0;e.root.position.set(0,0,-4);e.yaw=0;e.root.rotation.y=0;for(const b of s.bullets){b.active=false;b.mesh.visible=false;}s.emitBullet(e,true);const b=s.bullets.find(b=>b.active&&b.enemy);b.x=0;b.z=-2;b.dx=b.dz=0;window.__enemyBullet=b;})()');
      await click('#difficultyButton');if(name==='Chill'){assert.equal((await state()).difficulty,'Insane (1-Hit)');await click('#difficultyButton');}assert.equal((await state()).difficulty,name);
      const result=await evaluate('(()=>{const s=__smoke,e=s.enemies.find(e=>!e.inVehicle),v=s.vehicles.find(v=>v.driver==="enemy");__enemyBullet.dz=8.4;const speed=Math.hypot(__enemyBullet.dx,__enemyBullet.dz);s.updateBullets(.3,1);e.cooldown=2;s.updateEnemy(e,.1);v.fireCooldown=2;s.updateVehicles(.1);return {hp:s.player.hp,speed,baseDamage:__enemyBullet.damage,infantryCooldown:e.cooldown,vehicleCooldown:v.fireCooldown};})()');
      assert.equal(result.hp,150-damage,`${name} changes a projectile already in flight`);assert.equal(result.baseDamage,10);assert.equal(result.speed,8.4,'Infantry bullets are 30% slower');
      assert.ok(Math.abs(result.infantryCooldown-(2-.1*rate))<1e-6,'Infantry firing rate applies immediately');
      assert.ok(Math.abs(result.vehicleCooldown-(2-.1*rate))<1e-6,'Vehicle firing rate applies immediately');
    }
  });
  await check('Infantry laser warning lasts 0.65 seconds before a 10-damage shot',async()=>{
    await arrange('warehouse');
    const warning=await evaluate('(()=>{const s=__smoke,e=s.enemies.find(e=>!e.inVehicle);s.player.root.position.set(0,0,0);e.root.position.set(0,0,-6);e.alert=6;e.disarmed=0;e.cooldown=0;e.windup=0;s.updateEnemy(e,0);const duration=e.windup;s.updateEnemy(e,.3);const telegraph=e.laser.visible;s.updateEnemy(e,.3);const remaining=e.windup;for(const b of s.bullets){b.active=false;b.mesh.visible=false;}s.updateEnemy(e,.051);const b=s.bullets.find(b=>b.active&&b.enemy&&!b.ownerVehicle);return {duration,telegraph,remaining,fired:!!b,damage:b?.damage,speed:b&&Math.hypot(b.dx,b.dz)};})()');
    assert.equal(warning.duration,.65);assert.equal(warning.telegraph,true);assert.ok(warning.remaining>.049&&warning.remaining<.051);
    assert.equal(warning.fired,true);assert.equal(warning.damage,10);assert.ok(Math.abs(warning.speed-8.4)<1e-6);
  });
  await check('Ocean island characters and laser warnings stay above the raised floor',async()=>{
    await arrange('ocean');
    const floor=await evaluate('(()=>{const s=__smoke,e=s.enemies.find(e=>!e.inVehicle);s.player.root.position.set(-18,.47,-18);e.root.position.set(-22,0,-18);e.alert=6;e.disarmed=0;e.cooldown=0;e.windup=0;s.updateEnemy(e,0);s.updateEnemy(e,.01);const a=e.laser.geometry.attributes.position.array;return {height:e.root.position.y,startY:a[1],endY:a[4],visible:e.laser.visible};})()');
    assert.equal(floor.height,.47);assert.equal(floor.visible,true);assert.ok(floor.startY>.47&&floor.endY>.47,'Laser is above the island surface');
  });
  await check('Infantry and enemy vehicles respawn after 15 seconds; one vehicle remains the maximum',async()=>{
    for(const map of ['warehouse','ocean']){
      await arrange(map);
      const timing=await evaluate('(()=>{const s=__smoke,e=s.enemies.find(e=>!e.inVehicle);s.hitEnemy(e,999,0,0);const duration=e.deathTimer;s.updateEnemy(e,14.9,14.9);const deadBefore=e.dead;s.updateEnemy(e,.11,.11);const aliveAfter=!e.dead;s.updateEnemyVehicleSpawns(0);const v=s.vehicles.find(v=>v.driver==="enemy");s.damageVehicle(v,9999);s.updateEnemyVehicleSpawns(14.9);const early=s.vehicles.filter(v=>v.driver==="enemy"&&!v.destroyed).length;s.updateEnemyVehicleSpawns(.11);const active=s.vehicles.filter(v=>v.driver==="enemy"&&!v.destroyed),before=active.length;s.updateEnemyVehicleSpawns(30);return {duration,deadBefore,aliveAfter,early,after:before,cap:s.vehicles.filter(v=>v.driver==="enemy"&&!v.destroyed).length,pilot:s.enemies.filter(e=>e.inVehicle).length};})()');
      assert.equal(timing.duration,15);assert.equal(timing.deadBefore,true);assert.equal(timing.aliveAfter,true);
      assert.equal(timing.early,0);assert.equal(timing.after,1);assert.equal(timing.cap,1);assert.equal(timing.pilot,1);
    }
  });
  await check('Warehouse and Crimson Ocean: live map selector and pause-menu switching', async () => {
    await click('#mapButton'); await click('#mapPanel [data-map="ocean"]');
    assert.equal((await state()).map, 'ocean');
    assert.equal(await evaluate('__smoke.oceanRoot.visible'), true);
    assert.ok((await state()).vehicles.every(v => v.visible === (v.map === 'ocean')));
    assert.equal((await state()).obstacles, 0);
    await press('Escape'); assert.equal((await state()).paused, true);
    const time = (await state()).time; await sleep(180); assert.equal((await state()).time, time);
    await click('#pauseMenu [data-map="warehouse"]');
    assert.equal((await state()).map, 'warehouse'); assert.equal((await state()).paused, false);
    assert.equal((await state()).obstacles, 6);
    assert.equal(await evaluate('document.getElementById("pauseMenu").classList.contains("active")'), false);
  });
  for (const [type, map, hijack] of [['car','warehouse',false], ['tank','warehouse',false], ['heli','warehouse',false], ['boat','ocean',false], ['heli','ocean',false]]) {
    await check(`${map} / ${type}: E entry, controls, weapons, hull HUD, engine audio, E exit`, async () => {
      await board(type, map, hijack);
      const initial = await evaluate('({x:__testedVehicle.root.position.x,z:__testedVehicle.root.position.z,y:__testedVehicle.root.position.y,yaw:__testedVehicle.yaw})');
      await down('KeyW'); await advance(.3); await down('KeyD'); await advance(.2); await up('KeyD'); await up('KeyW');
      const moved = await evaluate('({x:__testedVehicle.root.position.x,z:__testedVehicle.root.position.z,y:__testedVehicle.root.position.y,yaw:__testedVehicle.yaw})');
      assert.ok(Math.hypot(moved.x-initial.x,moved.z-initial.z)>.15, 'Vehicle moves');
      if (type === 'heli') {
        assert.ok(moved.z < initial.z, 'W flies north');
        await press('ShiftLeft',.18); const altitude=(await state()).vehicle.altitude;
        assert.ok(altitude>moved.y+.8, 'Shift ascends');
        await advance(.12); assert.ok(Math.abs((await state()).vehicle.altitude-altitude)<.05, 'Releasing Shift stops ascent');
        await press('KeyC',.18); assert.ok((await state()).vehicle.altitude<altitude-.8, 'C descends');
      } else assert.ok(Math.abs(moved.yaw-initial.yaw)>.01, 'Vehicle steers');
      const ammo=(await state()).player.ammo;
      await evaluate('__testedVehicle.fireCooldown=0;__testedVehicle.rocketCooldown=0;for(const b of __smoke.bullets){b.active=false;b.mesh.visible=false;b.ownerVehicle=null;}');
      await fire(.12);
      // Collision can retire a shot before the next CDP read; ownership still records its emission.
      if(type==='car') assert.ok((await state()).player.ammo<ammo, 'Drive-by consumes gun ammunition');
      else assert.ok(await evaluate('__smoke.bullets.some(b=>b.ownerVehicle===__testedVehicle&&!b.enemy)'), 'Vehicle fires projectiles');
      if(type==='tank') assert.ok(await evaluate('__smoke.bullets.some(b=>b.ownerVehicle===__testedVehicle&&b.rocket)'), 'Tank fires explosive shells');
      if(type==='heli') {
        await press('KeyQ'); await advance(.035);
        assert.ok((await state()).vehicle.rocketCooldown>0, 'Q launches a rocket');
        const cooldown=(await state()).vehicle.rocketCooldown;
        await press('KeyQ'); await advance(.035);
        assert.ok((await state()).vehicle.rocketCooldown<cooldown, 'Rocket cooldown prevents repeat spam');
        await advance(.9); await fire(.035,'right');
        assert.ok((await state()).vehicle.rocketCooldown>.5, 'RMB launches a rocket');
      }
      const hp=(await state()).player.hp;
      await evaluate('__testedVehicle.hp=__testedVehicle.maxHp;__testedVehicle.hitCooldown=0;__smoke.paused=false;__smoke.damageVehicle(__testedVehicle,__testedVehicle.maxHp*.2);__smoke.paused=true;__smoke.updateHUD()');
      assert.equal((await state()).player.hp,hp,'Hull absorbs damage');
      assert.equal(await evaluate('document.getElementById("vehicleHPText").textContent'),'80%');
      assert.equal(await evaluate('document.getElementById("vehicleHPBar").style.width'),'80%');
      await evaluate('__smoke.paused=false');await press('KeyE'); await advance(.36);
      assert.equal((await state()).vehicle,null); assert.equal(await evaluate('__smoke.player.root.visible'),true);
      assert.equal(await evaluate('__smoke.player.inVehicle'),null,'Exit clears the canonical vehicle state');
      assert.equal(await evaluate('__smoke.player.root.scale.x'),1);
      assert.equal(await evaluate('__smoke.sound.engines.has(__testedVehicle)'),false);
      assert.equal(await evaluate('document.getElementById("vehicleHUD").classList.contains("active")'),false);
    });
  }
  await check('Enemy speedboat: full-health E hijack ejects and disarms its pilot', async () => {
    await board('boat','ocean',true);
    assert.equal(await evaluate('__testedVehicle.driver'),'player');
    assert.equal(await evaluate('__testedVehicle.pilot'),null);
    assert.ok(await evaluate('__smoke.enemies.some(e=>!e.inVehicle&&e.disarmed>0&&!e.dead)'), 'Pilot bails out disarmed');
    assert.ok(await evaluate('__smoke.enemies.filter(e=>e.inVehicle).every(e=>!e.root.visible)'), 'Other pilots stay hidden');
  });
  for (const map of ['warehouse','ocean']) {
    await check(`${map}: enemy vehicle pursuit and armed AI`, async () => {
      for(const type of map==='warehouse'?['car','tank','heli']:['boat','heli']){
        await arrange(map);
        await evaluate(`(()=>{const s=__smoke;for(const v of s.vehicles)if(v.driver==='enemy')s.bailPilot(v);const v=s.vehicles.find(v=>v.map===${JSON.stringify(map)}&&v.type===${JSON.stringify(type)}&&v.initialPilotIndex>=0);if(!s.assignEnemyPilot(v,s.enemies[v.initialPilotIndex]))throw Error('Pilot assignment failed');v.fireCooldown=999;window.__testedVehicle=v;})()`);
        const before=await evaluate('({x:__testedVehicle.root.position.x,z:__testedVehicle.root.position.z})');await advance(.5);
        assert.ok(await evaluate(`Math.hypot(__testedVehicle.root.position.x-(${before.x}),__testedVehicle.root.position.z-(${before.z}))>.1`),`${type} pursues player`);
        assert.equal((await state()).vehicles.filter(v=>v.driver==='enemy'&&!v.destroyed).length,1,'At most one active enemy vehicle');
        await evaluate(`(()=>{const s=__smoke,v=__testedVehicle;s.player.root.position.set(0,0,0);v.root.position.set(0,v.type==='heli'?4.5:0,v.type==='boat'?-20:-10);v.yaw=0;v.fireCooldown=0;v.windup=0;for(const e of s.enemies){e.cooldown=999;e.windup=0;}for(const b of s.bullets){b.active=false;b.ownerVehicle=null;b.mesh.visible=false;}})()`);
        await advance(.25);
        assert.equal(await evaluate('__smoke.bullets.some(b=>b.ownerVehicle===__testedVehicle&&b.enemy)'),false,'No shot during telegraph');
        assert.ok(await evaluate('__testedVehicle.windup>0&&__testedVehicle.pilot.laser.visible'),'Visible vehicle aim telegraph');
        await advance(.5);
        assert.ok(await evaluate('__smoke.bullets.some(b=>b.ownerVehicle===__testedVehicle&&b.enemy)'),`${type} fires after warning`);
        const speed=await evaluate('(()=>{const b=__smoke.bullets.find(b=>b.ownerVehicle===__testedVehicle&&b.enemy);return Math.hypot(b.dx,b.dz);})()');
        assert.ok(Math.abs(speed-({car:48,tank:30,heli:28,boat:38}[type]*.7))<1e-6,'Enemy vehicle projectiles are 30% slower');
        assert.ok(await evaluate('__smoke.enemies.filter(e=>e.inVehicle).every(e=>!e.root.visible&&e.vehicle.pilot===e)'),'Pilot ownership stays consistent');
      }
    });
  }
  await check('Projectile collision damages vehicle hulls and excludes the firing vehicle', async () => {
    await arrange('warehouse');
    await evaluate(`(()=>{const s=__smoke,v=s.vehicles.find(v=>v.type==='car'&&!v.driver&&v.map==='warehouse');v.root.position.set(0,0,0);s.player.root.position.set(0,0,6);s.player.yaw=Math.PI;s.player.root.rotation.y=Math.PI;s.player.weapon=0;s.player.magazines[0]=12;s.player.fireCooldown=0;s.setAim(0,0);s.emitBullet(s.player);})()`);
    await advance(.2);
    assert.ok(await evaluate('__smoke.vehicles.find(v=>v.type==="car"&&!v.driver&&v.map==="warehouse").hp<320'), 'On-foot bullets hit hulls');
    await board('tank','warehouse');
    await evaluate(`(()=>{const s=__smoke,v=s.player.vehicle,target=s.vehicles.find(v=>v.type==='car'&&!v.driver&&v.map==='warehouse');v.root.position.set(0,0,12);target.root.position.set(0,0,0);s.setAim(0,0);s.fireVehicleProjectile(v,true);})()`);
    await advance(.35);
    assert.ok(await evaluate('__smoke.vehicles.find(v=>v.type==="car"&&!v.driver&&v.map==="warehouse").hp<320'), 'Tank shell splash damages hull');
    assert.equal((await state()).vehicle.hp,850,'Projectile does not hit its source');
  });
  await check('Tank crushes destructible warehouse cover and refreshes navigation', async () => {
    await board('tank','warehouse');
    await evaluate('__testedVehicle.root.position.set(-8,0,-3.7);__testedVehicle.yaw=Math.PI');
    const count=(await state()).obstacles; await press('KeyW',.4);
    assert.ok((await state()).obstacles<count,'Cover is destroyed');
    assert.equal(await evaluate('__smoke.obstacles.some(o=>o.x===-8&&o.z===-7)'),false);
    assert.ok(await evaluate('__smoke.circleFree(-8,-7,.8)'), 'Destroyed cover no longer blocks navigation');
  });
  await check('Crimson Ocean water preserves X/Z geometry; mines damage the occupied hull', async () => {
    await board('boat','ocean');
    const geometry=await evaluate(`(()=>{const a=__smoke.oceanRoot.userData.water.geometry.attributes.position;let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity,minY=Infinity,maxY=-Infinity;for(let i=0;i<a.count;i++){minX=Math.min(minX,a.getX(i));maxX=Math.max(maxX,a.getX(i));minZ=Math.min(minZ,a.getZ(i));maxZ=Math.max(maxZ,a.getZ(i));minY=Math.min(minY,a.getY(i));maxY=Math.max(maxY,a.getY(i));}return {minX,maxX,minZ,maxZ,minY,maxY};})()`);
    assert.equal(geometry.minX,-30); assert.equal(geometry.maxX,30); assert.equal(geometry.minZ,-30); assert.equal(geometry.maxZ,30); assert.ok(geometry.maxY-geometry.minY>.1);
    const hp=(await state()).vehicle.hp;
    await evaluate('__testedVehicle.root.position.set(0,0,-14);__testedVehicle.speed=0'); await advance(.05);
    assert.equal((await state()).activeMines,5); assert.equal((await state()).vehicle.hp,hp-120);
  });
  await check('Vehicle destruction ejects the player; map changes and restart clear stale state', async () => {
    await board('car','warehouse');
    await evaluate('__smoke.damageVehicle(__testedVehicle,9999,1,0)'); await advance(.05);
    assert.equal((await state()).vehicle,null); assert.equal(await evaluate('__testedVehicle.destroyed'),true);
    assert.equal(await evaluate('__smoke.player.root.visible'),true); assert.equal((await state()).player.hp,102);
    assert.equal(await evaluate('__smoke.sound.engines.has(__testedVehicle)'),false);
    await click('#mapButton'); await click('#mapPanel [data-map="ocean"]');
    await board('boat','ocean');
    await click('#mapButton'); await click('#mapPanel [data-map="warehouse"]');
    assert.equal((await state()).vehicle,null); assert.equal((await state()).activeBullets,0);
    assert.ok((await state()).vehicles.every(v=>!v.destroyed&&v.hp===v.maxHp));
    await arrange('ocean');
    await evaluate('__smoke.player.invulnerable=0;__smoke.hurtPlayer(200,1,0)');
    assert.equal((await state()).gameOver,true); await click('#gameOver');
    assert.equal((await state()).gameOver,false); assert.equal((await state()).player.hp,150); assert.equal((await state()).map,'ocean');
    assert.equal((await state()).activeMines,6); assert.equal((await state()).vehicle,null);
    assert.ok(await evaluate('__smoke.enemies.filter(e=>e.inVehicle).every(e=>!e.root.visible&&e.vehicle.driver==="enemy")'));
  });
  await check('Step 1–2 regression: five weapons, reload, Bean Time, dodge roll and kick', async () => {
    await arrange('warehouse');
    await evaluate('__smoke.player.root.position.set(0,0,4);__smoke.player.fireCooldown=0;__smoke.player.magazines=[12,6,40,4,1];__smoke.player.reserves=[Infinity,30,160,16,6]');
    for(let slot=0;slot<5;slot++){
      await press(`Digit${slot+1}`); assert.equal((await state()).weapon,slot);
      await fire(.055); assert.ok((await state()).magazines[slot]<[12,6,40,4,1][slot], `Weapon ${slot+1} fires`);
    }
    await press('Digit2'); await evaluate('__smoke.player.reload=0;__smoke.player.magazines[1]=2');
    await press('KeyR'); assert.equal((await state()).player.reloading,true); await advance(1.5); assert.equal((await state()).magazines[1],6);
    await press('KeyQ'); assert.equal((await state()).beanTime,true); await advance(.12); assert.ok((await state()).beanEnergy<100); await press('KeyQ'); assert.equal((await state()).beanTime,false);
    await evaluate('__smoke.player.rollCooldown=0'); await press('Space'); await advance(.035); assert.ok((await state()).player.rollTimer>0); await advance(.5);
    await press('KeyF'); await advance(.035); assert.ok((await state()).player.kickTimer>0);
    await press('KeyM'); assert.equal((await state()).muted,true); await press('KeyM'); assert.equal((await state()).muted,false);
  });
  await check('Mobile HUD and map selector fit the viewport', async () => {
    await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
    try{
    await arrange('ocean'); await advance(.05);
    assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
    assert.deepEqual(await evaluate('[...document.querySelectorAll(".map-control button")].filter(b=>b.getClientRects().length).map(b=>b.id)'),['pauseButton'],'Only PAUSE occupies the mobile top-right group');
    await selectTrainingMap('warehouse');assert.equal((await state()).map,'warehouse','Training maps are reachable through Pause');
    await click('#pauseButton');await click('#controlsFeelButton');
    for(const name of ['Hardcore','Insane (1-Hit)','Chill','Action']){await click('#settingsDifficulty');assert.equal((await state()).difficulty,name,'Mobile difficulty selection works through Pause and Settings');}
    await click('[data-page="settings"] [data-page-link="main"]');
    // A quick scroll after navigation must survive the next render frame's menu focus.
    assert.equal(await evaluate(`new Promise(resolve=>{shadowBean.edition.showPage('settings');document.querySelector('[data-page="settings"] [data-page-link="main"]').click();const e=document.getElementById('startTraining');e.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});requestAnimationFrame(()=>{const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);resolve(e===hit||e.contains(hit));});})`),true,'Menu focus must not undo scrolling to Training');
    await click('#startTraining');
    const mobile=await cdp('Page.captureScreenshot',{format:'png'});await writeFile(join(artifacts,'mobile.png'),Buffer.from(mobile.data,'base64'));
    }finally{await cdp('Emulation.setDeviceMetricsOverride',{width:1100,height:760,deviceScaleFactor:1,mobile:false});}
    await until(()=>evaluate('!document.body.classList.contains("mobile-hud")'),'desktop HUD restored after resize');
    assert.equal(await evaluate('[...document.querySelectorAll(".map-control button")].filter(b=>b.getClientRects().length).length'),5,'Desktop keeps all five controls');
  });
  await runStep4Tests();
  await check('LAN room relay accepts a host and guest and forwards guest input',async()=>{
    const lan=startLanServer(0,'127.0.0.1');await new Promise(resolve=>lan.once('listening',resolve));const endpoint=`ws://127.0.0.1:${lan.address().port}/room`;let host,guest;
    try{
      host=new WebSocket(endpoint);const roomPromise=new Promise((resolve,reject)=>{host.onmessage=e=>{const m=JSON.parse(e.data);if(m.type==='room')resolve(m.code);};setTimeout(()=>reject(Error('host room timeout')),3000);});await new Promise((resolve,reject)=>{host.onopen=()=>{host.send(JSON.stringify({type:'host'}));resolve();};host.onerror=reject;});const room=await roomPromise;
      guest=new WebSocket(endpoint);await new Promise((resolve,reject)=>{guest.onopen=()=>guest.send(JSON.stringify({type:'join',code:room}));guest.onerror=reject;guest.onmessage=e=>{if(JSON.parse(e.data).type==='peer-ready')resolve();};});
      const received=new Promise((resolve,reject)=>{host.onmessage=e=>{const m=JSON.parse(e.data);if(m.type==='input')resolve(m);};setTimeout(()=>reject(Error('relay timeout')),3000);});guest.send(JSON.stringify({type:'input',match:1,seq:1,keys:['KeyW']}));assert.deepEqual(await received,{type:'input',match:1,seq:1,keys:['KeyW']});const departed=new Promise(resolve=>{guest.onmessage=e=>{const m=JSON.parse(e.data);if(m.type==='peer-left')resolve(m.type);};});host.close();assert.equal(await departed,'peer-left');guest.close();
    }finally{host?.close();guest?.close();await new Promise(resolve=>lan.close(resolve));}
  });
  await runTouchTests();
  await runIteration6Tests();
  await runCompactHudTests();
  await runIteration7Tests();
  await runBossArenaTests();
  await runIteration9Tests();
  await runIteration10Tests();
  await runIteration11Tests();
  await runIteration12Tests();
  await check('Unmodified index.html boots offline and runs both maps without test hooks', async () => {
    await cdp('Page.navigate',{url:url.replace('?smoke=1','')});
    await until(()=>evaluate('window.shadowBeanReady===true'),'production page initialized');
    assert.equal(await evaluate('typeof window.__smoke'),'undefined');
    assert.equal((await state()).map,'warehouse');
    const initial=await state();assert.equal(initial.difficulty,'Action');assert.equal(initial.player.hp,150+25*initial.progress.tiers.armor);assert.equal(initial.player.inVehicle,null);
    assert.equal(await evaluate('document.getElementById("editionMenu").hidden'),false,'Main menu appears on startup');await click('#startTraining');
    const start=(await state()).player;await press('KeyW',.3);await press('KeyD',.3);
    assert.equal((await state()).started,true);assert.equal((await state()).paused,false);assert.equal((await state()).gameOver,false);
    assert.ok((await state()).player.x>start.x+.5&&(await state()).player.z<start.z-.5,'WASD starts the intro and moves the unmodified production player');
    const warehouse=await cdp('Page.captureScreenshot',{format:'png'});
    await writeFile(join(artifacts,'warehouse.png'),Buffer.from(warehouse.data,'base64'));
    await selectTrainingMap('ocean');
    await advance(.15); assert.equal((await state()).map,'ocean');
    const oceanStart=(await state()).player;await press('KeyW',.3);await press('KeyD',.3);
    assert.ok((await state()).player.x>oceanStart.x+.5&&(await state()).player.z<oceanStart.z-.5,'Production ocean on-foot movement');
    assert.equal(await evaluate('document.getElementById("loading").hidden'),true);
    const ocean=await cdp('Page.captureScreenshot',{format:'png'});
    await writeFile(join(artifacts,'ocean.png'),Buffer.from(ocean.data,'base64'));
  });
}


async function reachBoss(advanceIntro=true){
  await evaluate(`window.prepareBoss=()=>{const s=__smoke,m=s.mission;let guard=0;m.introRemaining=0;m.initialWave=[];m.reinforcementsTriggered=true;const kill=()=>{for(const e of s.livingMissionEnemies()){e.dead=true;e.hp=0;e.root.visible=false;if(e.inVehicle&&e.vehicle){e.vehicle.destroyed=true;e.vehicle.driver=null;}}};kill();s.completeMissionZone();if(m.zone===1)s.spawnGauntlet();while(m.zone===2&&guard++<8){kill();for(const relay of m.relays){relay.active=false;relay.root.visible=false;}s.completeMissionZone();}if(m.zone!==2||!m.gates[1].open)throw Error('Campaign waves or relays did not clear');s.player1.root.position.set(m.beacon.x,0,m.beacon.z);s.updateMission(0);s.player1.root.position.set(0,0,m.gates[1].z-2);s.updateMission(0);};prepareBoss();`);
  await until(()=>evaluate('__smoke.mission.zone===3'),'Zone 3 encounter entered');
  await evaluate('__smoke.updateCampaignHUD()');
  await until(()=>evaluate('!document.getElementById("bossHUD").hidden'),'Zone 3 boss HUD rendered');
  if(advanceIntro)await evaluate('__smoke.updateBoss(__smoke.boss.controller.timer)');
}
async function freezeCombat(){
  await evaluate(`(()=>{const s=__smoke;s.skipStageIntro();for(const e of s.enemies){e.cooldown=999;e.windup=0;}for(const h of s.hazards)h.cooldown=999;
    for(const v of s.vehicles){v.fireCooldown=999;v.speed=0;}for(const b of s.bullets){b.active=false;b.mesh.visible=false;}for(const p of s.activePlayers()){p.hp=p.maxHp;p.spawnProtection=0;p.invulnerable=9999;}})()`);
}
async function runTouchTests(){
  await check('Pause HUD button freezes simulation and Continue resumes the exact match',async()=>{
    await evaluate('shadowBean.edition.startTraining("warehouse")');await arrange('warehouse');await click('#pauseButton');assert.equal((await state()).isPaused,true);assert.equal(await evaluate('document.getElementById("pauseMenu").classList.contains("active")'),true);const time=(await state()).time;await sleep(280);assert.equal((await state()).time,time,'paused game clock does not advance');await click('#resumeButton');assert.equal((await state()).isPaused,false);await advance(.12);
  });
  await check('Pause restart, sound toggle and Main Menu preserve the selected game mode',async()=>{
    await evaluate('shadowBean.edition.startStage(2,true)');await freezeCombat();await click('#pauseButton');const muted=(await state()).muted;await click('#soundModeButton');assert.equal((await state()).muted,!muted);assert.equal(await evaluate('document.getElementById("mute").getAttribute("aria-pressed")'),String(!muted));await click('#soundModeButton');await click('#restartButton');assert.equal((await state()).stage,2);assert.equal((await state()).mode,'coop');assert.equal((await state()).paused,false);assert.equal((await state()).players[0].hp,(await state()).players[0].maxHp);await evaluate('shadowBean.edition.startPvp("ocean")');await click('#pauseButton');await click('#restartButton');assert.equal((await state()).mode,'pvp');assert.equal((await state()).arena,'ocean');await click('#pauseButton');await click('#pauseMainMenu');assert.equal(await evaluate('document.querySelector("[data-page=main]").hidden'),false);assert.equal((await state()).engines,0);await click('#startTraining');
  });
  await check('Touch UI exposes one movement stick and complete action controls without a second stick',async()=>{
    await click('#pauseButton');await click('#touchModeButton');assert.equal(await evaluate('document.body.classList.contains("touch-ui")'),true);assert.equal(await evaluate('document.querySelectorAll(".touch-stick").length'),1);assert.equal(await evaluate('document.querySelectorAll(".touch-stick").length===1&&document.querySelectorAll(".touch-aim,.right-stick").length===0'),true);for(const name of ['FIRE','ROLL','KICK','SLOW-MO','RIDE','RELOAD'])assert.equal(await evaluate(`!![...document.querySelectorAll(".touch-action")].find(b=>b.textContent.trim()==${JSON.stringify(name)}||b.dataset.touch==${JSON.stringify(name.toLowerCase()==='slow-mo'?'slow':name.toLowerCase())})`),true,`${name} button exists`);await click('#resumeButton');
  });
  await check('Touch stick movement, FIRE, and simultaneous laptop WASD remain active',async()=>{
    await cdp('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true});await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});await evaluate('shadowBean.edition.startTraining("warehouse")');await arrange('warehouse');await evaluate('(()=>{const s=__smoke;s.player.root.position.set(0,0,0);s.player.spawnProtection=0;s.player.fireCooldown=0;s.player.invulnerable=9999;for(const e of s.enemies)e.cooldown=999;})()');await sleep(120);
    const stick=await evaluate('(()=>{const r=document.querySelector("#touchStick").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()'),start=(await state()).player;
    assert.equal(await evaluate('getComputedStyle(document.getElementById("touchStick")).touchAction'),'none','browser gestures cannot cancel a stick drag');
    await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...stick,id:11}]});await cdp('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:stick.x+36,y:stick.y,id:11}]});await advance(.2);
    assert.ok(await evaluate('__smoke.player1.touchAxis[0]>.5'),'drag holds movement axis until the finger lifts');
    await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});const moved=(await state()).player;assert.ok(moved.x>start.x+.3,`stick changes x (${start.x} to ${moved.x})`);
    const before=(await state()).magazines[0],firePoint=await evaluate('(()=>{const r=document.querySelector("[data-touch=fire]").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...stick,id:11}]});await cdp('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:stick.x+36,y:stick.y,id:11}]});await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:stick.x+36,y:stick.y,id:11},{...firePoint,id:12}]});await advance(.08);assert.ok((await state()).magazines[0]<before,'FIRE consumes ammunition while the movement finger stays down');await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[{...firePoint,id:12}]});assert.ok(await evaluate('__smoke.player1.touchAxis[0]>.5&&!__smoke.player1.touchFire'),'lifting FIRE does not release the movement stick: '+JSON.stringify(await evaluate('({axis:__smoke.player1.touchAxis,fire:__smoke.player1.touchFire,stick:__smoke.touch.stickId,buttons:[...__smoke.touch.buttons]})')));await cdp('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});assert.equal(await evaluate('__smoke.player1.touchAxis.every(n=>n===0)&&!__smoke.player1.touchFire'),true,'cancel clears held touch input');
    const x=(await state()).player.x;await down('KeyD');await advance(.14);await up('KeyD');assert.ok((await state()).player.x>x+.2,'WASD remains live while touch UI is enabled');await evaluate('__smoke.player.fireCooldown=0');const ammo=(await state()).magazines[0];await fire(.055);assert.ok((await state()).magazines[0]<ammo,'mouse aiming and left-click firing remain live');const sample=async distance=>{await evaluate('__smoke.player.root.position.set(0,0,0);__smoke.player.vx=__smoke.player.vz=0');await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...stick,id:20}]});await cdp('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:stick.x+distance,y:stick.y,id:20}]});await advance(.25);const x=(await state()).player.x;await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});return x;};const weak=await sample(14),strong=await sample(42);assert.ok(weak>0&&weak<strong*.65,`analog speed follows deflection (${weak.toFixed(2)} vs ${strong.toFixed(2)})`);
    for(const size of ['small','medium','large'])for(const dead of [.05,.3]){
      await evaluate(`__smoke.setControlSetting('buttonSize',${JSON.stringify(size)},false);__smoke.setControlSetting('stickDeadZone',${dead},false)`);
      const bounds=await evaluate('(()=>{const r=document.getElementById("touchStick").getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,radius:Math.min(r.width,r.height)*.36,width:r.width}})()');
      assert.ok(Math.abs(bounds.width-120*({small:.82,medium:1,large:1.22}[size]))<.1,`${size}: landscape stick scales`);
      const sampleAxis=async fraction=>{
        await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:bounds.x,y:bounds.y,id:21}]});
        await cdp('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:bounds.x+bounds.radius*fraction,y:bounds.y,id:21}]});
        await advance(.06);const axis=await evaluate('__smoke.player1.touchAxis');
        await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});return axis;
      };
      assert.deepEqual(await sampleAxis(dead/2),[0,0],`${size}/${dead}: inside dead zone`);
      const quarter=await sampleAxis(dead+(1-dead)*.25);assert.ok(Math.abs(quarter[0]-.25)<.001&&Math.abs(quarter[1])<.001,`${size}/${dead}: smooth normalized deflection ${quarter}`);
      const full=await sampleAxis(1.3);assert.ok(Math.abs(full[0]-1)<.001&&Math.abs(full[1])<.001,`${size}/${dead}: captured drag clamps at full speed`);
    }
    await evaluate('__smoke.resetControlDefaults()');await cdp('Emulation.setTouchEmulationEnabled',{enabled:false});await cdp('Emulation.setDeviceMetricsOverride',{width:1100,height:760,deviceScaleFactor:1,mobile:false});
  });
  await check('Touch action buttons, smart aim and direct arena aiming work on foot',async()=>{
    await arrange('warehouse');await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
    const tap=async selector=>{const p=await evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,id:31}})()`);await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});};
    await evaluate('(()=>{const s=__smoke;s.player.root.position.set(0,0,2);for(const e of s.enemies){e.dead=true;e.deathTimer=999;e.root.visible=false;}s.obstacles.length=0;const e=s.enemies[0];e.inVehicle=e.vehicle=null;e.dead=false;e.root.visible=true;e.hp=100;e.root.position.set(3,0,-3);e.cooldown=999;for(const h of s.hazards)h.active=false;for(const v of s.vehicles)v.driver=null;})()');
    await tap('[data-touch=reload]');await advance(.03);assert.equal(await evaluate('__smoke.player1.aim.distanceTo(__smoke.enemies[0].root.position)<.6'),true,'touch smart aim tracks a living enemy: '+JSON.stringify(await evaluate('({active:__smoke.touch.active,aim:__smoke.player1.aim.toArray(),enemy:__smoke.enemies[0].root.position.toArray(),inVehicle:!!__smoke.enemies[0].inVehicle})')));
    await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:500,y:310,id:33}]});await cdp('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:560,y:330,id:33}]});await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});assert.equal(await evaluate('__smoke.player1.aim.distanceTo(__smoke.enemies[0].root.position)>1'),true,'arena drag overrides auto aim');
    await tap('[data-touch=slow]');assert.equal((await state()).beanTime,true);assert.equal(await evaluate('document.querySelector("[data-touch=slow]").classList.contains("active")'),true);await tap('[data-touch=slow]');
    await tap('[data-touch=roll]');assert.ok((await state()).player.rollTimer>0);await advance(.6);await tap('[data-touch=kick]');assert.ok((await state()).player.kickTimer>0);await advance(.6);await tap('[data-weapon="1"]');assert.equal((await state()).weapon,1);await evaluate('__smoke.player.magazines[1]=2');await tap('[data-touch=reload]');assert.equal((await state()).player.reloading,true);await advance(1.5);assert.equal((await state()).magazines[1],6);await cdp('Emulation.setTouchEmulationEnabled',{enabled:false});
  });
  await check('Touch vehicle ride/exit, chopper altitude and rockets, and pause engine suspension',async()=>{
    await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});await board('heli','warehouse');assert.equal(await evaluate('document.getElementById("touchUp").hidden'),false);assert.equal(await evaluate('document.getElementById("touchRide").textContent'),'EXIT');const h=(await state()).vehicle.altitude;const point=await evaluate('(()=>{const r=document.querySelector("#touchUp").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,id:41}})()');await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});await advance(.18);await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});assert.ok((await state()).vehicle.altitude>h+.5,'ALT up changes chopper height');await click('[data-touch=slow]');await advance(.04);assert.ok((await state()).vehicle.rocketCooldown>0,'contextual ROCKET fires');
    await click('#pauseButton');assert.equal((await state()).engines,0,'engine sources stop as soon as pause opens');const frozen=await evaluate('JSON.stringify({time:shadowBean.state.time,vehicles:shadowBean.state.vehicles,bullets:__smoke.bullets.filter(b=>b.active).map(b=>[b.x,b.z,b.life]),hazards:__smoke.hazards.map(h=>[h.phase,h.cooldown])})');await sleep(200);assert.equal(await evaluate('JSON.stringify({time:shadowBean.state.time,vehicles:shadowBean.state.vehicles,bullets:__smoke.bullets.filter(b=>b.active).map(b=>[b.x,b.z,b.life]),hazards:__smoke.hazards.map(h=>[h.phase,h.cooldown])})'),frozen,'pause freezes world timers and moving entities');await click('#resumeButton');await until(()=>evaluate('__smoke.sound.engines.has(__testedVehicle)'),'engine resumes');await click('[data-touch=ride]');await advance(.4);assert.equal((await state()).vehicle,null);assert.equal(await evaluate('document.getElementById("touchUp").hidden'),true);await cdp('Emulation.setTouchEmulationEnabled',{enabled:false});
  });
  await check('Portrait and landscape menus, pause buttons and touch HUD have no horizontal overflow',async()=>{
    for(const [width,height]of [[390,844],[844,390]]){await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});await evaluate('shadowBean.edition.showPage("main")');await sleep(80);assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,`${width}x${height} document width`);const issue=await evaluate(`(()=>{const c=document.querySelector(".edition-card"),bad=[...c.querySelectorAll("button")].some(b=>{const r=b.getBoundingClientRect();return r.width>innerWidth||r.left<-1||r.right>innerWidth+1});return {bad,scroll:c.scrollHeight>c.clientHeight};})()`);assert.equal(issue.bad,false,`${width}x${height} menu buttons fit horizontally`);assert.equal(await evaluate('getComputedStyle(document.querySelector(".edition-card")).overflowY'), 'auto','menu allows scrolling when content exceeds the viewport');for(const page of ['main','levels','shop','settings','arenas','clear','result','lobby-rtc','lobby-lan']){await evaluate(`shadowBean.edition.showPage(${JSON.stringify(page.startsWith('lobby-')?'lobby':page)});if(${JSON.stringify(page)}.startsWith('lobby-')){document.getElementById('openLobby').click();const c=document.getElementById('lobbyConnection');c.value=${JSON.stringify(page.slice(6))};c.dispatchEvent(new Event('change'))}`);await sleep(60);const bad=await evaluate(`(()=>{const c=document.querySelector('.edition-card'),bad=[];for(const b of c.querySelectorAll('button,input,select,textarea')){if(!b.getClientRects().length)continue;b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect(),cr=c.getBoundingClientRect();if(r.left<-1||r.right>innerWidth+1||r.top<Math.max(0,cr.top)-1||r.bottom>Math.min(innerHeight,cr.bottom)+1)bad.push(b.id||b.textContent);}return bad})()`);assert.deepEqual(bad,[],`${width}x${height} ${page} controls are reachable by scrolling`);}await evaluate('shadowBean.edition.startTraining("warehouse")');await sleep(80);assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,`${width}x${height} HUD width`);const r=await evaluate('(()=>{const a=document.querySelector("[data-touch=fire]").getBoundingClientRect(),b=document.querySelector("#touchStick").getBoundingClientRect();return [a.left>=0,a.right<=innerWidth,b.left>=0,b.right<=innerWidth]})()');assert.ok(r.every(Boolean),`${width}x${height} touch controls fit`);const hudClipped=await evaluate('(()=>[...document.querySelectorAll(".map-control button,.weapon-slot,.touch-action")].filter(b=>b.getClientRects().length).map(b=>({id:b.id||b.dataset.touch||b.dataset.weapon,r:b.getBoundingClientRect()})).filter(({r})=>r.left<-1||r.right>innerWidth+1||r.top<-1||r.bottom>innerHeight+1).map(({id})=>id))()');assert.deepEqual(hudClipped,[],`${width}x${height} all action, weapon and HUD buttons fit`);const shot=await cdp('Page.captureScreenshot',{format:'png'});await writeFile(join(artifacts,`touch-${width}x${height}.png`),Buffer.from(shot.data,'base64'));await click('#pauseButton');const clipped=await evaluate('(()=>{const c=document.querySelector(".pause-card");return [...c.querySelectorAll("button")].filter(b=>b.getClientRects().length).some(b=>{b.scrollIntoView({block:"nearest"});const r=b.getBoundingClientRect();return r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight})})()');assert.equal(clipped,false,`${width}x${height} pause buttons scroll into view`);await click('#resumeButton');}
    await cdp('Emulation.setTouchEmulationEnabled',{enabled:false});await cdp('Emulation.setDeviceMetricsOverride',{width:1100,height:760,deviceScaleFactor:1,mobile:false});
  });
}


async function chooseControl(key,value){
  await evaluate(`(()=>{const c=document.querySelector('[data-control=${key}]');if(!c)throw Error('Missing control: ${key}');c.value=${JSON.stringify(value)};c.dispatchEvent(new Event(c.type==='range'?'input':'change',{bubbles:true}));})()`);
}
async function touchPoint(selector,id){
  return evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,id:${id}};})()`);
}
async function touchEvent(type,touchPoints=[]){try{await cdp('Input.dispatchTouchEvent',{type,touchPoints});}catch(error){if(type!=='touchCancel'||!error.message.includes('Must send a TouchStart first'))throw error;}}
async function prepareIteration6(){
  await touchEvent('touchCancel');
  await cdp('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true});
  await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await until(()=>evaluate('innerWidth===844&&innerHeight===390'),'landscape viewport settled');
  await cdp('Runtime.evaluate',{expression:'shadowBean.edition.startTraining("warehouse")',userGesture:true});
  await evaluate('__smoke.resetControlDefaults();__smoke.touch.mode="on";__smoke.touch.uiKey="";__smoke.updateTouchUI();__smoke.player.root.position.set(0,0,0);__smoke.player.vx=__smoke.player.vz=0');
  await freezeCombat();
  await until(()=>evaluate('document.getElementById("editionMenu").hidden&&!shadowBean.state.paused&&document.getElementById("pauseButton").getClientRects().length>0&&document.querySelector("[data-touch=fire]").getBoundingClientRect().height>0'),'training controls visible');
}
async function runIteration6Tests(){
  await check('Iteration 6: original inline action SVGs are accessible and FIRE has primary emphasis',async()=>{
    await prepareIteration6();
    const controls=await evaluate(`(()=>[...document.querySelectorAll('[data-touch]')].map(b=>({action:b.dataset.touch,label:b.getAttribute('aria-label'),svg:[...b.querySelectorAll('svg')].map(s=>({box:s.getAttribute('viewBox'),hidden:s.getAttribute('aria-hidden'),focus:s.getAttribute('focusable'),external:!!s.querySelector('image,use')})),text:b.querySelector('.touch-label')?.textContent})))()`);
    assert.equal(controls.length,8);
    for(const b of controls){assert.ok(b.label,`${b.action}: accessible name`);assert.ok(b.text,`${b.action}: compact label`);assert.ok(b.svg.length>0,`${b.action}: inline SVG`);for(const svg of b.svg){assert.equal(svg.box,'0 0 24 24');assert.equal(svg.hidden,'true');assert.equal(svg.focus,'false');assert.equal(svg.external,false);}}
    assert.equal(controls.find(b=>b.action==='up').label,'Ascend');assert.equal(controls.find(b=>b.action==='down').label,'Descend');
    const primary=await evaluate(`(()=>{const fire=document.querySelector('[data-touch=fire]'),roll=document.querySelector('[data-touch=roll]'),a=fire.getBoundingClientRect(),b=roll.getBoundingClientRect(),f=getComputedStyle(fire),r=getComputedStyle(roll);fire.classList.add('pressed');const p=getComputedStyle(fire),flash=getComputedStyle(fire,'::after'),pressed={background:p.backgroundColor,color:p.color,border:p.borderColor,animation:flash.animationName};fire.classList.remove('pressed');return {primary:a.width*a.height,secondary:b.width*b.height,border:f.borderColor!==r.borderColor,glow:f.boxShadow!=='none',icon:fire.querySelector('svg').getBoundingClientRect().width,fireHeight:a.height,expectedHeight:innerHeight<=510?64:76,pressed};})()`);
    assert.ok(primary.primary>primary.secondary*1.4);assert.equal(primary.border,true);assert.equal(primary.glow,true);assert.equal(primary.icon,36);assert.equal(primary.fireHeight,primary.expectedHeight);assert.equal(primary.pressed.background,'rgb(246, 198, 91)');assert.equal(primary.pressed.animation,'fire-inner-flash');
  });
  await check('Iteration 6: Icons Only and Icons + Labels apply through settings and survive reload',async()=>{
    await prepareIteration6();await click('#pauseButton');await click('#controlsFeelButton');
    for(const value of ['icons','labels']){
      await chooseControl('buttonLabels',value);
      assert.equal(await evaluate('JSON.parse(localStorage.getItem("shadow-bean-step4")).controls.buttonLabels'),value);
      await cdp('Page.reload');await until(()=>evaluate('window.shadowBeanReady===true'),`${value} labels reloaded`);
      const result=await evaluate(`(()=>{const b=document.querySelector('[data-touch=fire]');return {saved:shadowBean.edition.controls.buttonLabels,form:document.getElementById('controlButtonLabels').value,label:getComputedStyle(b.querySelector('.touch-label')).display,svg:!!b.querySelector('svg'),aria:b.getAttribute('aria-label')};})()`);
      assert.equal(result.saved,value);assert.equal(result.form,value);assert.equal(result.label==='none',value==='icons');assert.equal(result.svg,true);assert.equal(result.aria,'Fire');
      if(value==='icons')await evaluate('shadowBean.edition.showPage("settings")');
    }
  });
  await check('Iteration 6: vehicle and mission context update icons, sub-labels and accessible names',async()=>{
    await prepareIteration6();
    const icon=selector=>evaluate(`(()=>{const b=document.querySelector(${JSON.stringify(selector)});return {icon:b.querySelector('svg:not([hidden])')?.dataset.icon,label:b.getAttribute('aria-label'),text:b.querySelector('.touch-label').textContent,count:b.querySelectorAll('svg:not([hidden])').length};})()`);
    assert.deepEqual(await icon('#touchRide'),{icon:'ride',label:'Enter vehicle',text:'RIDE',count:1});
    await evaluate('shadowBean.edition.startStage(1);__smoke.skipStageIntro();__smoke.player1.root.position.copy(__smoke.mission.console.root.position);__smoke.updateTouchUI()');
    assert.deepEqual(await icon('#touchRide'),{icon:'use',label:'Use console for supplies',text:'USE',count:1});
    await evaluate('shadowBean.edition.startTraining("warehouse")');await board('heli','warehouse');await evaluate('__smoke.updateTouchUI()');
    assert.deepEqual(await icon('#touchRide'),{icon:'exit',label:'Exit vehicle',text:'EXIT',count:1});
    assert.deepEqual(await icon('[data-touch=slow]'),{icon:'rocket',label:'Fire helicopter rocket',text:'ROCKET',count:1});
    assert.equal(await evaluate('!document.getElementById("touchUp").hidden&&!document.getElementById("touchDown").hidden'),true);
    await press('KeyE');await advance(.4);await evaluate('__smoke.updateTouchUI()');
    assert.deepEqual(await icon('[data-touch=slow]'),{icon:'slow',label:'Toggle slow motion',text:'SLOW-MO',count:1});
    assert.equal(await evaluate('document.getElementById("touchUp").hidden&&document.getElementById("touchDown").hidden'),true);
  });
  await check('Iteration 6: D-pad selection renders four arrows, persists and restores the analog stick',async()=>{
    await prepareIteration6();assert.equal(await evaluate('getComputedStyle(document.getElementById("touchStick")).display'),'grid');
    await chooseControl('movementControl','dpad');
    assert.equal(await evaluate('JSON.parse(localStorage.getItem("shadow-bean-step4")).controls.movementControl'),'dpad');
    await cdp('Page.reload');await until(()=>evaluate('window.shadowBeanReady===true'),'D-pad preference reloaded');await evaluate('shadowBean.edition.startTraining("warehouse");__smoke.touch.mode="on";__smoke.touch.uiKey="";__smoke.updateTouchUI()');
    const arrows=await evaluate('({mode:shadowBean.edition.controls.movementControl,form:document.getElementById("controlMovementControl").value,stick:getComputedStyle(document.getElementById("touchStick")).display,pad:getComputedStyle(document.getElementById("touchDpad")).display,arrows:[...document.querySelectorAll("[data-direction]")].map(b=>b.getAttribute("aria-label"))})');
    assert.equal(arrows.mode,'dpad');assert.equal(arrows.form,'dpad');assert.equal(arrows.stick,'none');assert.equal(arrows.pad,'grid');assert.deepEqual(arrows.arrows,['Move up','Move left','Move right','Move down']);
    await chooseControl('movementControl','analog');assert.equal(await evaluate('getComputedStyle(document.getElementById("touchDpad")).display'),'none');assert.equal(await evaluate('getComputedStyle(document.getElementById("touchStick")).display'),'grid');
  });
  await check('Iteration 6: two real D-pad touches move diagonally while FIRE stays held independently',async()=>{
    await prepareIteration6();await chooseControl('movementControl','dpad');
    const up=await touchPoint('[data-direction=up]',61),right=await touchPoint('[data-direction=right]',62),fire=await touchPoint('[data-touch=fire]',63),before=(await state()).player;
    await touchEvent('touchStart',[up]);await touchEvent('touchStart',[up,right]);
    let axis=await evaluate('__smoke.player1.touchAxis');assert.ok(Math.abs(axis[0]-Math.SQRT1_2)<1e-9&&Math.abs(axis[1]+Math.SQRT1_2)<1e-9);assert.equal(await evaluate('document.querySelectorAll("[data-direction].pressed").length'),2);
    await advance(.22);const moved=(await state()).player;assert.ok(moved.x>before.x+.4&&moved.z<before.z-.4,`real diagonal displacement ${JSON.stringify({before,moved})}`);
    await evaluate('__smoke.player.magazines[0]=12;__smoke.player.fireCooldown=0;__smoke.player.reload=0');await touchEvent('touchStart',[up,right,fire]);await advance(.55);
    assert.ok((await state()).magazines[0]<=9,'held FIRE repeatedly shoots while both movement fingers stay down');
    await touchEvent('touchEnd',[fire]);await until(()=>evaluate('!__smoke.player1.touchFire'),'FIRE pointer release');assert.equal(await evaluate('__smoke.player1.touchFire'),false);axis=await evaluate('__smoke.player1.touchAxis');assert.ok(axis[0]>.7&&axis[1]<-.7,'lifting FIRE keeps both directions held');
    await touchEvent('touchEnd',[up]);await until(()=>evaluate('__smoke.player1.touchAxis[0]===1&&__smoke.player1.touchAxis[1]===0'),'Up pointer release');assert.deepEqual(await evaluate('__smoke.player1.touchAxis'),[1,0],'lifting Up keeps Right held');
    await touchEvent('touchEnd');assert.deepEqual(await evaluate('__smoke.player1.touchAxis'),[0,0]);assert.equal(await evaluate('document.querySelectorAll("[data-direction].pressed").length'),0);
  });
  await check('Iteration 6: one captured thumb slides through eight directions at normalized analog speed',async()=>{
    await prepareIteration6();await chooseControl('movementControl','dpad');
    const pad=await evaluate('(()=>{const r=document.getElementById("touchDpad").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,r:r.width/2};})()');
    const point=(x,z)=>({x:pad.x+x*pad.r*.7,y:pad.y+z*pad.r*.7,id:65});
    await touchEvent('touchStart',[point(0,-1)]);
    for(const [x,z]of [[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]]){
      await touchEvent('touchMove',[point(x,z)]);const length=Math.hypot(x,z);await until(()=>evaluate(`Math.abs(__smoke.player1.touchAxis[0]-(${x/length}))<1e-9&&Math.abs(__smoke.player1.touchAxis[1]-(${z/length}))<1e-9`),`slide reaches (${x},${z})`);const a=await evaluate('__smoke.player1.touchAxis');assert.ok(Math.abs(a[0]-x/length)<1e-9&&Math.abs(a[1]-z/length)<1e-9,`slide (${x},${z}) -> ${a}`);
    }
    await touchEvent('touchEnd');
    const speeds=await evaluate(`(()=>{const s=__smoke,p=s.player,measure=axis=>{p.root.position.set(0,0,0);p.vx=p.vz=p.knockX=p.knockZ=0;p.rollTimer=p.kickTimer=0;p.touchAxis=axis;s.updatePlayer(.1);return Math.hypot(p.root.position.x,p.root.position.z);};return [measure([1,0]),measure([Math.SQRT1_2,-Math.SQRT1_2])];})()`);
    assert.ok(speeds[0]>.4);assert.ok(Math.abs(speeds[0]-speeds[1])<1e-9,`cardinal and diagonal speed: ${speeds}`);
    const right=await touchPoint('[data-direction=right]',66);await touchEvent('touchStart',[right]);await down('KeyW');await advance(.14);assert.equal(await evaluate('__smoke.keys.has("KeyW")&&__smoke.player.touchAxis[0]===1'),true,'WASD and D-pad coexist');await up('KeyW');await touchEvent('touchEnd');
    await evaluate('__smoke.player.fireCooldown=0');const ammo=(await state()).magazines[0];await fire(.06);assert.ok((await state()).magazines[0]<ammo,'mouse aim and fire coexist with D-pad mode');
  });
  await check('Iteration 6: D-pad cancel, leave, capture loss, pause and mode changes release held input',async()=>{
    await prepareIteration6();await chooseControl('movementControl','dpad');
    const held=async()=>{const p=await touchPoint('[data-direction=right]',67);await touchEvent('touchStart',[p]);assert.equal(await evaluate('__smoke.player.touchAxis[0]'),1);};
    const released=async label=>{assert.deepEqual(await evaluate('__smoke.player.touchAxis'),[0,0],label);assert.equal(await evaluate('__smoke.touch.directions.size'),0);assert.equal(await evaluate('document.querySelectorAll("[data-direction].pressed").length'),0);await touchEvent('touchCancel');};
    await held();await touchEvent('touchCancel');await released('pointercancel releases directions');
    for(const event of ['pointerleave','lostpointercapture']){await held();await evaluate(`document.getElementById('touchDpad').dispatchEvent(new PointerEvent(${JSON.stringify(event)},{pointerId:[...__smoke.touch.directions.keys()][0]}))`);await released(event);}
    await held();const outside=await evaluate('(()=>{const r=document.getElementById("touchDpad").getBoundingClientRect();return {x:r.right+20,y:r.top+r.height/2,id:67};})()');await touchEvent('touchMove',[outside]);await released('captured drag outside pad releases directions');
    await held();await chooseControl('movementControl','analog');await released('switching movement control releases capture');await chooseControl('movementControl','dpad');
    await held();await click('#pauseButton');await released('pause clears directions');await click('#resumeButton');
    await held();await evaluate('window.dispatchEvent(new Event("blur"))');await released('blur clears directions');await click('#resumeButton');
  });
  await check('Iteration 6: all button sizes, labels and D-pad layouts fit portrait and landscape',async()=>{
    await prepareIteration6();await chooseControl('movementControl','dpad');
    for(const [width,height]of [[390,844],[844,390]]){
      await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
      for(const size of ['small','medium','large'])for(const labels of ['labels','icons']){
        await chooseControl('buttonSize',size);await chooseControl('buttonLabels',labels);await chooseControl('buttonOpacity','55');
        const result=await evaluate(`(()=>{const elements=[...document.querySelectorAll('[data-touch],[data-direction]')].filter(b=>b.getClientRects().length),bad=elements.filter(b=>{const r=b.getBoundingClientRect();return r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight;}).map(b=>b.dataset.touch||b.dataset.direction),pad=document.getElementById('touchDpad'),pr=pad.getBoundingClientRect(),fr=document.querySelector('[data-touch=fire]').getBoundingClientRect(),sr=document.querySelector('[data-touch=roll]').getBoundingClientRect(),svg=document.querySelector('[data-touch=kick] svg').getBoundingClientRect();return {bad,width:pr.width,opacity:getComputedStyle(pad).opacity,gap:fr.left-pr.right,primary:fr.width*fr.height,secondary:sr.width*sr.height,icon:svg.width,overflow:document.documentElement.scrollWidth>innerWidth};})()`);
        const scale={small:.82,medium:1,large:1.22}[size];assert.deepEqual(result.bad,[],`${width}/${size}/${labels}: reachable arrows and actions`);assert.ok(Math.abs(result.width-148*scale)<.1);assert.equal(result.opacity,'0.55');assert.ok(result.gap>0,'movement and action hit areas are separate');assert.ok(result.primary>result.secondary*1.4);assert.ok(Math.abs(result.icon-24*scale)<.1);assert.equal(result.overflow,false);
        if(size==='medium'&&labels===(width===390?'labels':'icons')){const shot=await cdp('Page.captureScreenshot',{format:'png'});await writeFile(join(artifacts,`iteration6-${width}x${height}-${labels}.png`),Buffer.from(shot.data,'base64'));}
      }
      await board('heli','warehouse');
      const clipped=await evaluate('(()=>[...document.querySelectorAll("[data-touch]")].filter(b=>{const r=b.getBoundingClientRect();return r.width&&(r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight);}).map(b=>b.dataset.touch))()');assert.deepEqual(clipped,[],`${width}: large helicopter controls fit`);
      await press('KeyE');await advance(.4);
    }
  });
await check('Iteration 8: independent thumb offsets persist, clamp to viewport and never alter control hit targets',async()=>{
    await prepareIteration6();await chooseControl('movementControl','dpad');
    const hitboxes=await evaluate(`(()=>{const a=document.querySelector('[data-touch=fire]').getBoundingClientRect(),s=document.querySelector('#touchStick').getBoundingClientRect(),d=document.querySelector('#touchDpad').getBoundingClientRect(),r=document.querySelector('#touchActions').getBoundingClientRect();return {fire:[a.width,a.height],stick:[s.width,s.height],pad:[d.width,d.height],actions:[r.width,r.height]};})()`);
    for(const [width,height]of [[390,844],[844,390]]){
      await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});const hitboxes=await evaluate(`(()=>{const a=document.querySelector('[data-touch=fire]').getBoundingClientRect(),s=document.querySelector('#touchStick').getBoundingClientRect(),d=document.querySelector('#touchDpad').getBoundingClientRect(),r=document.querySelector('#touchActions').getBoundingClientRect();return {fire:[a.width,a.height],stick:[s.width,s.height],pad:[d.width,d.height],actions:[r.width,r.height]};})()`);
      for(const [left,right]of [[-24,-24],[24,24]]){
        await evaluate(`__smoke.setControlSetting('leftThumbOffset',${left});__smoke.setControlSetting('rightThumbOffset',${right})`);
        const result=await evaluate(`(()=>{const s=document.querySelector('#touchStick').getBoundingClientRect(),d=document.querySelector('#touchDpad').getBoundingClientRect(),a=document.querySelector('#touchActions').getBoundingClientRect(),f=document.querySelector('[data-touch=fire]').getBoundingClientRect(),c=shadowBean.edition.controls;return {left:c.leftThumbOffset,right:c.rightThumbOffset,cssLeft:getComputedStyle(document.documentElement).getPropertyValue('--left-thumb-offset').trim(),cssRight:getComputedStyle(document.documentElement).getPropertyValue('--right-thumb-offset').trim(),bounds:[s,d,a,f].map(r=>[r.left,r.top,r.right,r.bottom]),controls:[f.width,f.height,s.width,s.height,d.width,d.height,a.width,a.height],saved:JSON.parse(localStorage.getItem('shadow-bean-step4')).controls};})()`);
        assert.equal(result.left,left);assert.equal(result.right,right);assert.equal(result.cssLeft,`${left}px`);assert.equal(result.cssRight,`${right}px`);for(const [l,t,r,b]of result.bounds)assert.ok(l>=0&&t>=0&&r<=width&&b<=height,`${width}x${height}: control bounds ${JSON.stringify(result.bounds)}`);assert.deepEqual(result.controls,hitboxes.fire.concat(hitboxes.stick,hitboxes.pad,hitboxes.actions));assert.equal(result.saved.leftThumbOffset,left);assert.equal(result.saved.rightThumbOffset,right);
      }
      await evaluate('__smoke.setControlSetting("leftThumbOffset",99);__smoke.setControlSetting("rightThumbOffset",-99)');assert.deepEqual(await evaluate('[shadowBean.edition.controls.leftThumbOffset,shadowBean.edition.controls.rightThumbOffset]'),[24,-24]);
    }
    await evaluate('__smoke.resetControlDefaults()');await cdp('Page.reload');await until(()=>evaluate('window.shadowBeanReady===true'),'thumb offsets reset and reload');assert.deepEqual(await evaluate('[shadowBean.edition.controls.leftThumbOffset,shadowBean.edition.controls.rightThumbOffset]'),[0,0]);
  });
  await check('Iteration 8: WebView root and WebGL canvas cover the full edge-to-edge viewport',async()=>{
    for(const [width,height]of [[2460,1080],[844,390],[390,844]]){
      await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
      await until(()=>evaluate(`(()=>{const r=document.querySelector('#game').getBoundingClientRect();return innerWidth===${width}&&innerHeight===${height}&&r.right===${width}&&r.bottom===${height}})()`),`viewport and canvas ${width}x${height} applied`);
      const result=await evaluate(`(()=>{const root=getComputedStyle(document.documentElement),body=getComputedStyle(document.body),canvas=getComputedStyle(document.querySelector('#game')),r=document.querySelector('#game').getBoundingClientRect();return {viewport:[innerWidth,innerHeight],root:[root.width,root.height,root.margin,root.padding,root.overflow,root.backgroundColor],body:[body.width,body.height,body.margin,body.padding,body.overflow,body.backgroundColor],canvas:[canvas.width,canvas.height,canvas.position,canvas.left,canvas.top],rect:[r.left,r.top,r.right,r.bottom]};})()`);
      assert.deepEqual(result.viewport,[width,height]);assert.deepEqual(result.rect,[0,0,width,height]);assert.equal(result.canvas[2],'fixed');assert.equal(result.root[2],'0px');assert.equal(result.root[3],'0px');assert.equal(result.body[2],'0px');assert.equal(result.body[3],'0px');assert.equal(result.root[4],'hidden');assert.equal(result.body[4],'hidden');
    }
  });
  await check('Iteration 6: all camera framing distances persist across reload, resize, restart and maps',async()=>{
    await prepareIteration6();await chooseControl('cameraShake','off');
    for(const [framing,y,z]of [['close',12,11],['standard',18,16],['wide',24,20.5]]){
      await chooseControl('cameraFraming',framing);
      assert.equal(await evaluate('JSON.parse(localStorage.getItem("shadow-bean-step4")).controls.cameraFraming'),framing);
      await cdp('Page.reload');await until(()=>evaluate('window.shadowBeanReady===true'),`${framing} camera preference reloaded`);
      await evaluate('shadowBean.edition.startTraining("warehouse")');
      for(const [width,height,map]of [[390,844,'warehouse'],[844,390,'ocean']]){
        await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});await evaluate(`__smoke.switchMap(${JSON.stringify(map)},true);__smoke.resetGame()`);
        const r=await evaluate('({offset:__smoke.cameraOffset.toArray(),distance:__smoke.camera.position.distanceTo(__smoke.cameraFocus),saved:shadowBean.edition.controls.cameraFraming,form:document.getElementById("controlCameraFraming").value,radius:__smoke.PLAYER_RADIUS,enemyRadius:__smoke.ENEMY_RADIUS,root:__smoke.player.root.scale.toArray()})');
        assert.deepEqual(r.offset,[0,y,z]);assert.ok(Math.abs(r.distance-Math.hypot(y,z))<1e-8);assert.equal(r.saved,framing);assert.equal(r.form,framing);assert.equal(r.radius,.57);assert.equal(r.enemyRadius,.57);assert.deepEqual(r.root,[1,1,1]);
      }
    }
    await evaluate('__smoke.resetControlDefaults()');assert.deepEqual(await evaluate('__smoke.cameraOffset.toArray()'),[0,12,11]);assert.equal(await evaluate('JSON.parse(localStorage.getItem("shadow-bean-step4")).controls.cameraFraming'),'close');
    await assertCameraLead();
  });
  await check('Iteration 6: co-op camera honors framing and retains separation overview',async()=>{
    await prepareIteration6();await evaluate('shadowBean.edition.startStage(1,true)');await freezeCombat();await click('#pauseButton');
    for(const [framing,y,z]of [['close',12,11],['standard',18,16],['wide',24,20.5]]){
      await chooseControl('cameraFraming',framing);
      const r=await evaluate(`(()=>{const s=__smoke,a=s.player1.root.position,b=s.player2.root.position;a.set(0,0,0);b.set(0,0,0);const t=a.clone();s.localCamera(t,10);const near=s.cameraOffset.toArray();a.x=-10;b.x=10;s.localCamera(t,10);return {near,far:s.cameraOffset.toArray(),target:t.toArray()};})()`);
      assert.ok(Math.abs(r.near[1]-y)<1e-8&&Math.abs(r.near[2]-z)<1e-8);assert.ok(r.far[1]>35&&r.far[2]>r.near[2]);assert.deepEqual(r.target,[0,0,0]);
    }
  });
  await check('Iteration 6: 1.42x foot-anchored visuals preserve rings, grips and every muzzle transform',async()=>{
    await prepareIteration6();await click('#pauseButton');
    const result=await evaluate(`(()=>{const s=__smoke,V=s.THREE.Vector3,actors=[s.player1,s.player2,s.enemies.find(e=>!e.inVehicle)],results=[];for(const p of actors){p.root.scale.setScalar(1);p.root.position.set(0,0,0);p.root.rotation.set(0,0,0);p.pivot.position.set(0,1.1,0);p.pivot.quaternion.identity();p.body.position.set(0,-1.1,0);p.recoil=[.6,.4];s.pose(p,0,0);p.root.updateMatrixWorld(true);const muzzles=p.weaponModels.flatMap(hand=>hand.map(model=>model.userData.muzzle)).filter(Boolean).concat(p.muzzles),before=muzzles.map(m=>m.getWorldPosition(new V())),ring=p.ring.getWorldPosition(new V()),anchor=p.visual.getWorldPosition(new V()),scale=p.visual.scale.toArray(),capsule=p.visual.children[0],large=new s.THREE.Box3().setFromObject(capsule).getSize(new V()).y;p.visual.scale.setScalar(1);p.root.updateMatrixWorld(true);const small=new s.THREE.Box3().setFromObject(capsule).getSize(new V()).y,maxDrift=Math.max(...muzzles.map((m,i)=>m.getWorldPosition(new V()).distanceTo(before[i])));p.visual.scale.setScalar(1.42);p.root.updateMatrixWorld(true);const gripDrift=Math.max(...p.arms.map((arm,i)=>{const grip=p.visualArms[i].userData.grip;return arm.localToWorld(grip.clone()).distanceTo(p.visualArms[i].localToWorld(grip.clone()));}));results.push({scale,ratio:large/small,maxDrift,gripDrift,anchor:anchor.toArray(),root:p.root.scale.toArray(),ringDrift:p.ring.getWorldPosition(new V()).distanceTo(ring),separate:p.ring.parent===p.root&&p.arms.every(a=>a.parent===p.body)});}return results;})()`);
    for(const p of result){assert.deepEqual(p.scale,[1.42,1.42,1.42]);assert.ok(Math.abs(p.ratio-1.42)<1e-9);assert.equal(p.maxDrift,0);assert.ok(p.gripDrift<1e-9);assert.deepEqual(p.anchor,[0,0,0]);assert.deepEqual(p.root,[1,1,1]);assert.equal(p.ringDrift,0);assert.equal(p.separate,true);}
    await assertInteractiveVisualScale();
  });
  await check('Iteration 6: live projectile origins, .57 collision and vehicle boarding bounds stay exact',async()=>{
    await prepareIteration6();await click('#pauseButton');
    const result=await evaluate(`(()=>{const s=__smoke,p=s.player,V=s.THREE.Vector3,shots=[];p.root.position.set(0,0,0);p.root.rotation.set(0,0,0);p.yaw=0;p.hand=0;p.recoil=[0,0];s.pose(p,0,0);for(let slot=0;slot<5;slot++){p.weapon=slot;const hand=slot===0||slot===2?p.hand:1,model=p.weaponModels[hand][slot],muzzle=model.userData.muzzle||p.muzzles[hand];p.root.updateMatrixWorld(true);const origin=muzzle.getWorldPosition(new V());for(const b of s.bullets){b.active=false;b.mesh.visible=false;}const fired=s.emitBullet(p),b=s.bullets.find(b=>b.active&&!b.enemy);shots.push({slot,fired,drift:b?Math.hypot(origin.x-b.x,origin.z-b.z):null});}p.root.position.set(0,0,0);s.moveActor(p,100,0,s.PLAYER_RADIUS);const playerEdge=p.root.position.x;const e=s.enemies.find(e=>!e.inVehicle);e.root.position.set(0,0,0);s.moveActor(e,100,0,s.ENEMY_RADIUS);const enemyEdge=e.root.position.x;const bounds=s.vehicles.map(v=>s.vehicleRadius(v));p.visual.scale.setScalar(1);const unchanged=s.vehicles.every((v,i)=>s.vehicleRadius(v)===bounds[i]);p.visual.scale.setScalar(1.42);return {shots,playerEdge,enemyEdge,unchanged};})()`);
    for(const shot of result.shots){assert.equal(shot.fired,true,`weapon ${shot.slot} fires`);assert.equal(shot.drift,0,`weapon ${shot.slot} starts exactly at the muzzle`);}assert.equal(result.playerEdge,30-.57);assert.equal(result.enemyEdge,30-.57);assert.equal(result.unchanged,true);
    await evaluate('shadowBean.edition.startTraining("warehouse")');await board('car','warehouse');assert.equal(await evaluate('__smoke.player.root.visible'),false);await press('KeyE');await advance(.4);assert.equal(await evaluate('__smoke.player.root.visible&&__smoke.player.root.scale.x===1&&__smoke.player.visual.scale.x===1.42'),true,'vehicle exit restores the original root and enlarged visuals');
  });
  await touchEvent('touchCancel');await evaluate('__smoke.resetControlDefaults()');await cdp('Emulation.setTouchEmulationEnabled',{enabled:false});await cdp('Emulation.setDeviceMetricsOverride',{width:1100,height:760,deviceScaleFactor:1,mobile:false});
}

async function assertCameraLead(){
  await evaluate('shadowBean.edition.startTraining("warehouse")');await freezeCombat();await click('#pauseButton');
  for(const [width,height]of [[390,844],[844,390]]){
    await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
    const lead=await evaluate(`(()=>{const s=__smoke,p=s.player;p.root.position.set(0,0,0);p.aim.set(0,0,-20);p.vx=0;p.vz=-7.1;const forward=s.cameraTarget();p.vx=7.1;p.vz=0;p.aim.set(20,0,0);const side=s.cameraTarget();s.camera.position.copy(side).add(s.cameraOffset);s.camera.lookAt(side);s.camera.updateMatrixWorld(true);const screen=p.root.position.clone().setY(1.5).project(s.camera);p.aim.copy(p.root.position);const movement=s.cameraTarget();p.root.position.set(29,0,29);p.aim.set(39,0,39);const edge=s.cameraTarget();return {forward:forward.z,side:side.x,movement:movement.x,screen:[screen.x,screen.y],edge:edge.toArray(),fov:s.camera.fov};})()`);
    assert.ok(lead.forward<-3.5,'camera looks farther ahead of forward aim and movement');assert.ok(lead.side>0&&Math.abs(lead.screen[0])<.85&&Math.abs(lead.screen[1])<.85,`${width}: close camera keeps the player in frame while leading sideways`);assert.ok(lead.movement>.8,'movement provides lead when aim is centered');assert.ok(lead.edge[0]<=28&&lead.edge[2]<=28,'edge lead respects arena bounds');assert.equal(lead.fov,50);
  }
}

async function assertInteractiveVisualScale(){
  const result=await evaluate(`(()=>{const s=__smoke,V=s.THREE.Vector3,scale=s.INTERACTIVE_VISUAL_SCALE,models=s.player.weaponModels.flatMap(h=>h),weapons=models.map((model,i)=>{const muzzle=model.userData.muzzle||s.player.muzzles[Math.floor(i/5)],visual=model.userData.visual;s.player.root.updateMatrixWorld(true);return {scale:visual.scale.toArray(),drift:visual.localToWorld(muzzle.position.clone()).distanceTo(muzzle.getWorldPosition(new V())),independent:muzzle.parent===model};}),vehicles=s.vehicles.map(v=>({type:v.type,scale:v.visual.scale.toArray(),root:v.root.scale.toArray(),radius:s.vehicleRadius(v),attached:v.visual.parent===v.root,anchorDrift:(()=>{const rig=v.type==='tank'?v.turret:v.root,visual=rig.userData.visual,anchor=new V(0,v.type==='tank'?.2:0,s.vehicleRadius(v)+.55);v.root.updateMatrixWorld(true);return visual.localToWorld(anchor.clone()).distanceTo(rig.localToWorld(anchor.clone()));})()})),cover=s.obstacles.filter(o=>o.group).map(o=>{const bounds=JSON.stringify([o.minX,o.maxX,o.minZ,o.maxZ]),path=JSON.stringify(s.findPath(0,0,0,3)),before=s.circleFree(o.maxX+.6,o.z,.57);o.group.scale.y=1;const same=before===s.circleFree(o.maxX+.6,o.z,.57)&&path===JSON.stringify(s.findPath(0,0,0,3))&&bounds===JSON.stringify([o.minX,o.maxX,o.minZ,o.maxZ]);o.group.scale.y=scale;return {same,scale:o.group.scale.toArray(),anchor:o.group.position.y};}),pickups=[...s.medkits,...s.ammoPickups].map(p=>({scale:p.icon.scale.toArray(),ring:p.ring.scale.toArray()})),hazards=s.hazards.filter(h=>['barrel','turret'].includes(h.type)).map(h=>({scale:h.visual.scale.toArray(),root:h.root.scale.toArray(),anchor:h.visual.position.y,scanner:h.type!=='turret'||h.scanner.parent===h.head}));const before=s.progress.beans;s.awardBeans(5,s.player.root.position);const drop=s.beanDrops.find(d=>d.active),reward={amount:s.progress.beans-before,saved:JSON.parse(localStorage.getItem('shadow-bean-step4')).beans===s.progress.beans,visible:drop.root.visible,scale:drop.visual.scale.toArray()};s.updateBeanDrops(2);reward.expired=!drop.active&&!drop.root.visible;reward.once=s.progress.beans===before+5;const shots=[];for(const type of ['car','tank','heli','boat']){const v=s.vehicles.find(v=>v.type===type);v.yaw=0;s.setAim(v.root.position.x,v.root.position.z+10);for(const b of s.bullets)b.active=b.mesh.visible=false;s.fireVehicleProjectile(v,type==='tank'||type==='heli');const b=s.bullets.find(b=>b.active),origin=s.pointVehicle(v);shots.push({type,distance:Math.hypot(b.x-origin.x,b.z-origin.z),expected:s.vehicleRadius(v)+.55,height:b.mesh.position.y,expectedHeight:origin.y,owner:b.ownerVehicle===v});}return {weapons,vehicles,cover,pickups,hazards,reward,shots};})()`);
  for(const w of result.weapons){assert.deepEqual(w.scale,[1.3,1.3,1.3]);assert.ok(w.drift<1e-9,'enlarged weapon barrel meets the unchanged muzzle');assert.equal(w.independent,true);}
  for(const v of result.vehicles){assert.deepEqual(v.scale,[1.3,1.3,1.3]);assert.deepEqual(v.root,[1,1,1]);assert.equal(v.attached,true);assert.ok(v.anchorDrift<1e-9,'vehicle visual scaling preserves its original firing plane');assert.equal(v.radius,({car:1.3,tank:1.65,heli:1.45,boat:1.4})[v.type]);}
  for(const c of result.cover){assert.equal(c.same,true,'visual cover height leaves collision and pathfinding unchanged');assert.deepEqual(c.scale,[1,1.3,1]);assert.equal(c.anchor,0);}
  for(const p of result.pickups){assert.deepEqual(p.scale,[1.3,1.3,1.3]);assert.deepEqual(p.ring,[1,1,1]);}
  assert.ok(result.hazards.length>=2);for(const h of result.hazards){assert.deepEqual(h.scale,[1.3,1.3,1.3]);assert.deepEqual(h.root,[1,1,1]);assert.equal(h.anchor,0);assert.equal(h.scanner,true);}
  assert.deepEqual(result.reward,{amount:5,saved:true,visible:true,scale:[1.3,1.3,1.3],expired:true,once:true});
  for(const b of result.shots){assert.ok(Math.abs(b.distance-b.expected)<1e-8,`${b.type}: original firing offset remains exact`);assert.equal(b.height,b.expectedHeight);assert.equal(b.owner,true);}
  await evaluate('shadowBean.edition.startPvp("warehouse")');
  assert.equal(await evaluate('__smoke.weaponSpawns.length===4&&__smoke.weaponSpawns.every(w=>w.root.scale.x===1&&w.root.userData.visual.scale.x===1.3)'),true,'weapon pickups enlarge independently of their collection roots');
}

async function runIteration5BTests(){
  await check('Iteration 5B: all six missions unlock gates, activate checkpoints and seal boss arenas',async()=>{
    for(let level=1;level<=6;level++){
      await evaluate(`shadowBean.edition.startStage(${level})`);await freezeCombat();
      const result=await evaluate(`(()=>{const s=__smoke,m=s.mission,b=s.boss,e=b.entity,p=s.player1;const before=e.hp;s.hitEnemy(e,1,0,0);if(b.vehicle)s.damageVehicle(e,1);s.updateBoss(1);const dormant=e.hp===before&&b.controller.phase==='INTRO',blocked=!s.circleFree(0,m.gates[0].z,.5);p.root.position.copy(m.console.root.position);const switched=s.activateMissionSwitch(p),consoleClear=!m.console.active;for(const guard of m.initialWave.slice(0,-2)){guard.dead=true;guard.hp=0;guard.root.visible=false;}s.updateMission(0);const reinforcements=m.wave.filter(e=>!m.initialWave.includes(e)).length;for(const guard of s.livingMissionEnemies()){guard.dead=true;guard.hp=0;guard.root.visible=false;}s.updateMission(0);const first=m.gates[0].open,banner=m.message;p.root.position.set(0,0,24);s.updateMission(0);const zone=m.zone,firstWave=m.wave.length;while(m.waveIndex<s.STAGES[${level-1}].zones[1].waves.length){for(const guard of s.livingMissionEnemies()){guard.dead=true;guard.hp=0;guard.root.visible=false;}s.updateMission(0);}for(const guard of s.livingMissionEnemies()){guard.dead=true;guard.hp=0;guard.root.visible=false;}for(const relay of m.relays)s.damageHazard(relay,9999);s.updateMission(0);const second=m.gates[1].open;p.root.position.copy(m.beacon.root.position);s.updateMission(0);const checkpoint=m.checkpoint,checkpointBanner=m.message;p.root.position.set(0,0,m.gates[1].z-2);s.updateMission(0);return {dormant,blocked,switched,consoleClear,reinforcements,first,banner,zone,firstWave,second,checkpoint,checkpointBanner,final:m.zone,sealed:m.gates[1].sealed,phase:b.controller.phase,arrow:!!m.arrow.geometry.attributes.position,par:s.STAGES[${level-1}].parTimeMs};})()`);
      assert.equal(result.dormant,true);assert.equal(result.blocked,true);assert.equal(result.switched,true);assert.equal(result.consoleClear,true);assert.equal(result.reinforcements,7);assert.equal(result.first,true);assert.equal(result.banner,'ZONE CLEARED — GATE UNLOCKED!');assert.ok(result.firstWave>=3);assert.equal(result.zone,2);assert.equal(result.second,true);assert.equal(result.checkpoint,true);assert.equal(result.checkpointBanner,'CHECKPOINT REACHED');assert.equal(result.final,3);assert.equal(result.sealed,true);assert.equal(result.phase,'INTRO');assert.equal(result.arrow,true);assert.ok(result.par>=270000&&result.par<=450000);
    }
  });
  await check('Iteration 5B: checkpoint death and retry preserve run costs and reset the boss',async()=>{
    await evaluate('shadowBean.edition.startStage(1)');await reachBoss();await freezeCombat();
    const before=(await state()).progress.records['1']?.deaths||0;
    await evaluate('__smoke.mission.run.elapsedMs=123000;__smoke.player1.spawnProtection=__smoke.player1.invulnerable=0;__smoke.damageActor(__smoke.player1,9999,1,0)');
    const deathState=await state();assert.equal(deathState.gameOver,true);assert.equal(await evaluate('document.getElementById("checkpointRetry").hidden'),false);assert.equal(deathState.progress.records['1'].deaths,before+1);
    await evaluate('document.getElementById("checkpointRetry").click();for(const e of __smoke.enemies){e.cooldown=999;e.windup=0;}for(const h of __smoke.hazards)h.cooldown=999;__smoke.player1.invulnerable=9999;');const retry=await state();assert.equal(retry.gameOver,false);assert.equal(retry.mission.zone,2);assert.equal(retry.mission.checkpoint,true);assert.equal(retry.mission.run.deaths,deathState.mission.run.deaths);assert.ok(retry.mission.run.elapsedMs>=123000);assert.equal(retry.player.hp,retry.player.maxHp);assert.equal(retry.boss.hp,retry.boss.maxHp);
    await evaluate('__smoke.player1.root.position.set(0,0,__smoke.mission.gates[1].z-2);__smoke.updateMission(0)');assert.equal((await state()).mission.zone,3);
    await evaluate('__smoke.player1.spawnProtection=__smoke.player1.invulnerable=0;__smoke.damageActor(__smoke.player1,9999,1,0)');await click('#matchReplay');assert.equal((await state()).mission.zone,1);assert.equal((await state()).mission.run.deaths,0);assert.equal((await state()).mission.checkpoint,false);
    await evaluate('shadowBean.edition.startStage(1,true)');await reachBoss();await freezeCombat();await evaluate('for(const p of __smoke.activePlayers()){p.spawnProtection=p.invulnerable=0;__smoke.damageActor(p,9999,1,0)}');assert.equal(await evaluate('document.getElementById("checkpointRetry").hidden'),true,'checkpoint retry is solo campaign only');
  });
  await check('Iteration 5B: stage records persist best time, score, deaths and independent star goals',async()=>{
    await evaluate('shadowBean.edition.startStage(2);delete __smoke.progress.records[2]');
    const first=await evaluate(`(()=>{const s=__smoke,m=s.mission;m.run.elapsedMs=320000;s.recordStageDeath();for(const e of s.livingMissionEnemies()){e.dead=true;e.hp=0;}s.completeStage();const saved=JSON.parse(localStorage.getItem('shadow-bean-step4')).records[2];return {saved,tips:document.getElementById('clearTips').textContent,stats:document.getElementById('clearStats').textContent};})()`);
    assert.equal(first.saved.bestTimeMs,320000);assert.equal(first.saved.bestScore,500);assert.equal(first.saved.deaths,1);assert.equal(first.saved.stars,1);assert.deepEqual(first.saved.goals,[true,false,false]);assert.match(first.tips,/Finish without dying/);assert.match(first.tips,/Clear \d+s faster/);assert.match(first.stats,/NEW BEST!/);
    await evaluate('shadowBean.edition.startStage(2);__smoke.mission.run.elapsedMs=310000;for(const e of __smoke.livingMissionEnemies()){e.dead=true;e.hp=0;}__smoke.completeStage()');let r=(await state()).progress.records['2'];assert.equal(r.stars,2);assert.equal(r.bestTimeMs,310000);assert.equal(r.deaths,1);assert.deepEqual(r.goals,[true,true,false]);assert.doesNotMatch(await evaluate('document.getElementById("clearTips").textContent'),/Star 2:/);
    await evaluate('shadowBean.edition.startStage(2);Object.assign(__smoke.mission.run,{elapsedMs:200000,kills:20,styleKills:8,shots:10,hits:8});__smoke.recordStageDeath();for(const e of __smoke.livingMissionEnemies()){e.dead=true;e.hp=0;}__smoke.completeStage()');r=(await state()).progress.records['2'];assert.equal(r.stars,3);assert.equal(r.bestTimeMs,200000);assert.equal(r.bestScore,4500);assert.equal(r.deaths,2);assert.deepEqual(r.goals,[true,true,true]);
    await evaluate('shadowBean.edition.startStage(2);__smoke.mission.run.elapsedMs=80000;for(const e of __smoke.livingMissionEnemies()){e.dead=true;e.hp=0;}__smoke.completeStage();shadowBean.edition.showPage("levels")');assert.match(await evaluate(`document.querySelector('[data-level="2"]').textContent`),/★★★.*1:20.0/);r=(await state()).progress.records['2'];assert.equal(r.bestTimeMs,80000);assert.equal(r.bestScore,4500);
    const saved=(await state()).progress;await cdp('Page.reload');await until(()=>evaluate('window.shadowBeanReady===true'),'records survive reload');assert.deepEqual((await state()).progress,saved);
  });
  await check('Iteration 5B: boss thresholds pulse for 0.6 seconds and unlock faster combined patterns',async()=>{
    for(const level of [1,3,6]){
      await evaluate(`shadowBean.edition.startStage(${level})`);await reachBoss();await freezeCombat();
      const result=await evaluate(`(()=>{const s=__smoke,b=s.boss,e=b.entity,c=b.controller,hit=()=>b.vehicle?s.damageVehicle(e,99999):s.hitEnemy(e,99999,0,0);hit();s.updateBoss(0);const phase=b.phase,pulse=c.shiftRemaining,ring=c.shiftRing.visible,message=s.mission.message,hp=e.hp;hit();const immune=e.hp===hp;s.updateBoss(.3);const halfway=c.shiftRemaining,scale=c.shiftRing.scale.x;s.updateBoss(.3);const released=!c.invulnerable&&!c.shiftRing.visible;hit();s.updateBoss(0);const final=b.phase,finalMessage=s.mission.message;s.updateBoss(.6);s.updateBoss(0);const stable=b.phase;s.updateBoss(c.timer/(1+(c.tier-1)*.18));const attack=c.phase;s.updateBoss(.6);return {phase,pulse,ring,message,immune,halfway,scale,released,final,finalMessage,stable,tier:c.tier,attack,combined:c.data.comboShots};})()`);
      assert.equal(result.phase,2);assert.equal(result.pulse,.6);assert.equal(result.ring,true);assert.equal(result.message,'PHASE 2 — OVERDRIVE!');assert.equal(result.immune,true);assert.ok(Math.abs(result.halfway-.3)<1e-9);assert.ok(result.scale>1);assert.equal(result.released,true);assert.equal(result.final,3);assert.equal(result.finalMessage,'FINAL PHASE — DESPERATE ASSAULT!');assert.equal(result.stable,3);assert.equal(result.tier,3);assert.equal(result.attack,'ATTACK');assert.ok(result.combined>0);
    }
  });
  await check('Iteration 5B: legacy saves migrate, malformed records normalize and camera intro skips',async()=>{
    const original=(await state()).progress;
    await evaluate(`localStorage.setItem('shadow-bean-step4',JSON.stringify({beans:17,unlocked:4,tiers:{armor:1,core:2,weapon:0,chassis:0},controls:{buttonSize:'small'},records:{2:{bestTimeMs:-2,bestScore:-99,deaths:3.9,stars:9},7:{stars:3}}}))`);await cdp('Page.reload');await until(()=>evaluate('window.shadowBeanReady===true'),'save migration');let p=(await state()).progress;assert.equal(p.beans,17);assert.equal(p.tiers.core,2);assert.equal(p.controls.buttonSize,'small');assert.deepEqual(p.records['2'],{bestTimeMs:null,bestScore:0,deaths:3,stars:3,goals:[true,true,true]});assert.equal(p.records['7'],undefined);
    await evaluate(`localStorage.setItem('shadow-bean-step4',${JSON.stringify(JSON.stringify(original))})`);await cdp('Page.reload');await until(()=>evaluate('window.shadowBeanReady===true'),'restore progress');
    await evaluate('shadowBean.edition.startStage(6)');const camera=await evaluate(`(()=>{const s=__smoke,target=s.player1.root.position.clone();s.missionCamera(target,0);const pan=target.z;s.skipStageIntro();const skipped=s.mission.introRemaining;return {pan,skipped};})()`);assert.ok(camera.pan>=55.9&&camera.pan<56.1);assert.equal(camera.skipped,0);
    await reachBoss();const orbit=await evaluate(`(()=>{const s=__smoke;s.boss.entity.dead=true;s.updateBoss(.01);s.updateMission(.5);const t=s.player1.root.position.clone();s.missionCamera(t,.5);return {height:s.cameraOffset.y,x:s.cameraOffset.x,target:t.distanceTo(s.boss.entity.root.position),phase:s.boss.controller.phase};})()`);assert.equal(orbit.phase,'FINISHING');assert.equal(orbit.height,18);assert.ok(orbit.x>0);assert.equal(orbit.target,0);
  });
  await check('Iteration 5B: wireless snapshots reproduce mission gates, checkpoint and boss phase',async()=>{
    await evaluate('shadowBean.edition.startStage(3,true)');await reachBoss();
    const result=await evaluate(`(()=>{const s=__smoke,m=s.mission;s.boss.entity.hp=s.boss.maxHp*.6;s.updateBoss(0);const snap=s.makeNetSnapshot();m.zone=1;m.checkpoint=false;s.boss.phase=1;s.applyNetSnapshot(snap);return {zone:m.zone,checkpoint:m.checkpoint,sealed:m.gates[1].sealed,phase:s.boss.phase,shift:s.boss.controller.shiftRemaining,enemies:s.enemies.length,snapshotEnemies:snap.e.length};})()`);assert.equal(result.zone,3);assert.equal(result.checkpoint,true);assert.equal(result.sealed,true);assert.equal(result.phase,2);assert.equal(result.shift,.6);assert.equal(result.enemies,result.snapshotEnemies);
  });
}

async function prepareBossRegression(level,coop=false){
  await evaluate('shadowBean.edition.startStage('+level+','+coop+')');await freezeCombat();await reachBoss(false);await freezeCombat();
}
async function runBossArenaTests(){
  await check('Boss arena: all six Zone 3 encounters reveal bosses and crews inside five-unit clear spawn areas',async()=>{
    await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    for(let level=1;level<=6;level++){
      await evaluate('shadowBean.edition.startStage('+level+')');await freezeCombat();
      const before=await evaluate(`(()=>{const s=__smoke,e=s.boss.entity,p=s.boss.spawnPoint.clone(),group=new s.THREE.Group(),mesh=new s.THREE.Mesh(new s.THREE.BoxGeometry(3,3,3),new s.THREE.MeshBasicMaterial({color:0x334455}));group.position.copy(p);mesh.position.y=1.5;group.add(mesh);s.scene.add(group);s.obstacles.push({minX:p.x-1.5,maxX:p.x+1.5,minZ:p.z-1.5,maxZ:p.z+1.5,x:p.x,z:p.z,w:3,d:3,h:3,group});window.__bossSpawnCover=group;return {hp:e.hp,phase:s.boss.phase,beans:s.progress.beans,dormant:!s.boss.active&&!e.root.visible};})()`);
      await reachBoss(false);
      const result=await evaluate(`(()=>{const s=__smoke,b=s.boss,e=b.entity,p=e.root.position,circle=o=>(p.x-Math.max(o.minX,Math.min(p.x,o.maxX)))**2+(p.z-Math.max(o.minZ,Math.min(p.z,o.maxZ)))**2,visualProps=s.bossArenaProps().filter(o=>o.visible&&!o.isLight).map(o=>new s.THREE.Box3().setFromObject(o)).filter(box=>!box.isEmpty()&&box.max.y>.15),pilot=b.vehicle?e.pilot:null;const visible={root:e.root.visible,model:e.visual.visible,active:e.active,boss:b.active,pilot:!pilot||pilot.root.visible&&pilot.visual.visible&&pilot.body.visible&&pilot.active};s.updateMissionVisuals(0);s.player1.aim.copy(p);s.cameraFocus.copy(s.cameraTarget());s.camera.position.copy(s.cameraFocus).add(s.cameraOffset);s.camera.lookAt(s.cameraFocus);s.camera.updateMatrixWorld(true);const body=new s.THREE.Vector3(p.x,p.y+(b.vehicle?1.2:1.8),p.z).project(s.camera);return {visible,clear:s.bossArenaHasClearance(p),radius:s.BOSS_CLEAR_RADIUS,solid:s.obstacles.every(o=>circle(o)>=25),props:visualProps.every(box=>circle({minX:box.min.x,maxX:box.max.x,minZ:box.min.z,maxZ:box.max.z})>=25),bounds:Math.abs(p.x)+5<72&&p.z-5>-72&&p.z+5<-30,removed:!window.__bossSpawnCover.visible,beacon:s.mission.beacons.boss.root.visible,screen:Math.abs(body.x)<1&&Math.abs(body.y)<1&&body.z>-1&&body.z<1,hp:e.hp,phase:b.phase,beans:s.progress.beans,boat:b.vehicle&&e.type==='boat'?s.footHeightAt(p.x,p.z)===0:true};})()`);
      assert.equal(before.dormant,true);for(const [name,value]of Object.entries(result.visible))assert.equal(value,true,'Level '+level+': '+name+' is visible/active');for(const key of ['clear','solid','props','bounds','removed','beacon','screen','boat'])assert.equal(result[key],true,'Level '+level+': '+key);assert.ok(result.radius>=5);assert.equal(result.hp,before.hp);assert.equal(result.phase,before.phase);assert.equal(result.beans,before.beans);
      if([2,4,5].includes(level))await saveHudScreenshot('boss-arena-stage-'+level+'-portrait');
      await evaluate('window.__bossSpawnCover.removeFromParent();window.__bossSpawnCover.children[0].geometry.dispose();window.__bossSpawnCover.children[0].material.dispose()');
    }
  });
  await check('Boss arena: smart aim prioritizes bosses and native mouse/touch aiming lands projectile hits on all six types',async()=>{
    await cdp('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true});
    for(let level=1;level<=6;level++){
      await prepareBossRegression(level);
      const result=await evaluate(`(()=>{const s=__smoke,b=s.boss,e=b.entity,p=s.player1;s.updateBoss(b.controller.timer);p.root.position.set(e.root.position.x,s.footHeightAt(e.root.position.x,e.root.position.z+4.2),e.root.position.z+4.2);p.yaw=Math.PI;p.root.rotation.y=Math.PI;p.weapon=0;p.hand=0;p.aim.copy(e.root.position);s.touch.mode='on';s.touch.active=true;s.touch.aimId=null;s.touch.overrideUntil=0;s.setControlSetting('aimAssist','on');const decoy=s.spawnHazard('barrel',p.root.position.x+1.6,p.root.position.z+.5);s.updateTouchAim();const locked=s.touch.bossLocked&&p.aim.distanceTo(e.root.position)<1e-9;s.updateMissionVisuals(0);const ring=s.mission.beacons.boss.ring.material.color.getHex();s.cameraFocus.copy(s.cameraTarget());s.camera.position.copy(s.cameraFocus).add(s.cameraOffset);s.camera.lookAt(s.cameraFocus);s.camera.updateMatrixWorld(true);e.root.updateWorldMatrix(true,true);const center=new s.THREE.Box3().setFromObject(e.visual).getCenter(new s.THREE.Vector3()).project(s.camera),screen={x:(center.x*.5+.5)*innerWidth,y:(-center.y*.5+.5)*innerHeight};s.pointerAimForTest(screen.x,screen.y);const mouse=p.aim.distanceTo(e.root.position)<1e-9;s.clearArenaEffects();const before=e.hp,mouseFired=s.emitBullet(p);s.updateBullets(.12);const mouseHit=e.hp<before;s.aimTouch({clientX:screen.x,clientY:screen.y});const touch=p.aim.distanceTo(e.root.position)<1e-9;s.clearArenaEffects();const next=e.hp,touchFired=s.emitBullet(p);s.updateBullets(.12);const touchHit=e.hp<next;s.touch.active=false;s.touch.overrideUntil=0;decoy.active=false;decoy.root.visible=false;return {locked,ring,mouse,mouseFired,mouseHit,touch,touchFired,touchHit,phase:b.phase,beacon:s.mission.beacons.boss.root.visible};})()`);
      for(const key of ['locked','mouse','mouseFired','mouseHit','touch','touchFired','touchHit','beacon'])assert.equal(result[key],true,'Level '+level+': '+key);assert.equal(result.ring,0x80ffd2);assert.equal(result.phase,1,'Normal projectile hits preserve boss phase thresholds');
      if([2,4,5].includes(level))await saveHudScreenshot('boss-arena-stage-'+level+'-landscape');
    }
    await prepareBossRegression(2);
    const blocked=await evaluate(`(()=>{const s=__smoke,b=s.boss,e=b.entity,p=s.player1;s.updateBoss(b.controller.timer);p.root.position.set(e.root.position.x,0,e.root.position.z+5);p.yaw=Math.PI;p.root.rotation.y=Math.PI;const z=e.root.position.z+2.5,obstacle={minX:-4,maxX:4,minZ:z-.2,maxZ:z+.2,x:0,z,w:8,d:.4,h:3};s.obstacles.push(obstacle);const hp=e.hp;s.clearArenaEffects();s.emitBullet(p);s.updateBullets(.15);s.obstacles.splice(s.obstacles.indexOf(obstacle),1);return e.hp===hp;})()`);
    assert.equal(blocked,true,'Boss priority never makes bullets pass through cover');
  });
  await check('Boss arena: the watchdog smoothly rescues wedged, hidden and out-of-bounds bosses after 2.5 seconds',async()=>{
    for(let level=1;level<=6;level++){
      await prepareBossRegression(level);
      const result=await evaluate(`(()=>{const s=__smoke,b=s.boss,e=b.entity,m=s.mission,before={hp:e.hp,phase:b.phase,beans:s.progress.beans,timer:b.controller.timer},states=[];for(const kind of ['cover','hidden','bounds']){m.watchdogAccumulator=0;m.bossInvalidFor=m.bossStalledFor=0;e.root.position.set(kind==='bounds'?90:7,e.type==='heli'?3.5:0,kind==='bounds'?80:-22);s.syncBossPilot(false);let group=null;if(kind==='cover'){group=new s.THREE.Group();group.position.copy(e.root.position);const mesh=new s.THREE.Mesh(new s.THREE.BoxGeometry(4,4,4),new s.THREE.MeshBasicMaterial({color:0x445566}));mesh.position.y=2;group.add(mesh);s.scene.add(group);s.obstacles.push({minX:5,maxX:9,minZ:-24,maxZ:-20,x:7,z:-22,w:4,d:4,h:4,group});}if(kind==='hidden'){e.root.visible=e.visual.visible=false;if(b.vehicle&&e.pilot)e.pilot.root.visible=false;}s.updateMissionWatchdog(2);const early=!m.bossRecovery;s.updateMissionWatchdog(1);const recovery=m.bossRecovery,queued=!!recovery,from=e.root.position.clone(),to=recovery?.to.clone();s.updateMissionWatchdog(.225);const half=!!to&&e.root.position.distanceTo(from)>0&&e.root.position.distanceTo(to)>0,pos=e.root.position.clone();s.updateVehicles(.1);s.updateEnemy(e,.1);s.updateBoss(.1);const held=e.root.position.distanceTo(pos)<1e-9;s.updateMissionWatchdog(.225);s.updateMissionVisuals(0);states.push({kind,early,queued,half,held,finished:!m.bossRecovery,open:s.bossArenaHasClearance(e.root.position),visible:e.root.visible&&e.visual.visible,pilot:!b.vehicle||!e.pilot||e.pilot.root.visible&&Math.hypot(e.pilot.root.position.x-e.root.position.x,e.pilot.root.position.z-e.root.position.z)<1e-9,beacon:m.beacons.boss.root.visible&&Math.hypot(m.beacons.boss.root.position.x-e.root.position.x,m.beacons.boss.root.position.z-e.root.position.z)<1e-9});if(group){const index=s.obstacles.findIndex(o=>o.group===group);if(index>=0)s.obstacles.splice(index,1);group.removeFromParent();group.children[0].geometry.dispose();group.children[0].material.dispose();}}return {states,hp:e.hp===before.hp,phase:b.phase===before.phase,beans:s.progress.beans===before.beans,timer:b.controller.timer===before.timer,recoveries:m.bossRecoveries};})()`);
      for(const state of result.states)for(const [key,value]of Object.entries(state))if(key!=='kind')assert.equal(value,true,'Level '+level+' / '+state.kind+': '+key);for(const key of ['hp','phase','beans','timer'])assert.equal(result[key],true,'Recovery preserves '+key);assert.equal(result.recoveries,3);
    }
  });
  await check('Boss arena: blocked movement recovers while intentional stationary attacks, pause and dormant bosses stay intact',async()=>{
    await prepareBossRegression(2);
    const movement=await evaluate(`(()=>{const s=__smoke,e=s.boss.entity,m=s.mission;s.boss.controller.phase='RECOVERY';s.boss.controller.timer=100;s.player1.root.position.set(0,0,-30);e.root.position.set(0,0,-48);m.watchdogAccumulator=0;m.bossLastPosition=e.root.position.clone();s.updateMissionWatchdog(5);const stationary=m.bossRecoveries===0;e.root.position.set(0,0,-50);const obstruction={minX:-4,maxX:4,minZ:-48.6,maxZ:-48.2,x:0,z:-48.4,w:8,d:.4,h:3};s.obstacles.push(obstruction);s.moveVehicle(e,0,.6);m.watchdogAccumulator=0;m.bossLastPosition=e.root.position.clone();m.bossInvalidFor=m.bossStalledFor=0;s.updateMissionWatchdog(3);const blocked=!!m.bossRecovery;const index=s.obstacles.indexOf(obstruction);if(index>=0)s.obstacles.splice(index,1);s.updateMissionWatchdog(.45);return {stationary,blocked,finished:!m.bossRecovery};})()`);
    assert.deepEqual(movement,{stationary:true,blocked:true,finished:true});
    await click('#pauseButton');assert.equal(await evaluate('(()=>{const s=__smoke,e=s.boss.entity;e.root.visible=false;s.mission.bossInvalidFor=0;s.mission.watchdogAccumulator=0;const n=s.mission.bossRecoveries;s.updateMissionWatchdog(10);return n===s.mission.bossRecoveries&&s.mission.bossInvalidFor===0})()'),true,'Pause stops boss recovery timers');await evaluate('__smoke.revealBoss()');await click('#resumeButton');
    const authority=await evaluate(`(()=>{const s=__smoke,m=s.mission,e=s.boss.entity,old={role:s.net.role,connected:s.net.connected,playing:s.net.playing};m.watchdogAccumulator=0;m.bossInvalidFor=0;e.root.visible=false;let guest;try{Object.assign(s.net,{role:'guest',connected:true,playing:true});s.updateMissionWatchdog(10);guest=m.bossInvalidFor===0&&!m.bossRecovery;}finally{Object.assign(s.net,old);s.revealBoss();}shadowBean.edition.startStage(2);s.mission.watchdogAccumulator=0;s.updateMissionWatchdog(10);return {guest,dormant:s.mission.bossRecoveries===0&&!s.boss.active&&!s.boss.entity.root.visible};})()`);
    assert.deepEqual(authority,{guest:true,dormant:true});
  });
  await check('Boss arena: snapshots restore visible bosses, beacons and seated crews without breaking hijacks or cleanup',async()=>{
    await prepareBossRegression(2,true);
    const result=await evaluate(`(()=>{const s=__smoke,b=s.boss,e=b.entity,pilot=e.pilot,original=b.pilotPresentation.scale.toArray(),hp=e.hp;s.updateMissionVisuals(0);const snapshot=s.makeNetSnapshot();e.root.visible=e.visual.visible=pilot.root.visible=false;s.applyNetSnapshot(snapshot);s.updateMissionVisuals(0);const restored=e.root.visible&&e.visual.visible&&pilot.root.visible&&pilot.active&&s.mission.beacons.boss.root.visible,spawn=!!snapshot.mission.boss.spawn&&b.spawnPoint.distanceTo(new s.THREE.Vector3(...snapshot.mission.boss.spawn))<1e-9;s.player1.root.position.set(e.root.position.x+2.8,0,e.root.position.z);s.enterVehicle(e);const hijacked=s.player1.vehicle===e,scaleRestored=pilot.root.scale.toArray().every((v,i)=>v===original[i]);const sameHealth=e.hp===hp;let disposed=false;const root=s.mission.root;s.mission.beacons.boss.beam.geometry.addEventListener('dispose',()=>disposed=true);shadowBean.edition.startTraining('warehouse');return {restored,spawn,hijacked,scaleRestored,hp:sameHealth,cleared:root.parent===null&&disposed,boss:s.boss===null};})()`);
    for(const [key,value]of Object.entries(result))assert.equal(value,true,key);
    await cdp('Emulation.setDeviceMetricsOverride',{width:1100,height:760,deviceScaleFactor:1,mobile:false});await cdp('Emulation.setTouchEmulationEnabled',{enabled:false});
  });
}

async function runIteration9Tests(){
  await check('Iteration 9: FIRE control respects portrait and short-landscape heights',async()=>{
    await prepareIteration6();
    for(const [width,height,expected]of [[844,390,64],[390,844,76]]){
      await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
      await until(()=>evaluate('innerWidth==='+width+'&&innerHeight==='+height),'FIRE viewport settled');
      const measured=await evaluate(`(()=>{window.dispatchEvent(new Event('resize'));__smoke.updateTouchUI();return Math.round(document.querySelector('[data-touch=fire]').getBoundingClientRect().height);})()`);
      assert.equal(measured,expected,`${width}x${height} FIRE height`);
    }
    await cdp('Emulation.setDeviceMetricsOverride',{width:1100,height:760,deviceScaleFactor:1,mobile:false});await cdp('Emulation.setTouchEmulationEnabled',{enabled:false});
  });
  await check('Iteration 9: all six campaign stages use their distinct visual palettes',async()=>{
    const palettes=await evaluate('(()=>__smoke.STAGES.map(s=>s.palette))()');
    assert.equal(palettes.length,6);assert.equal(new Set(palettes.map(p=>p.sky)).size,6);assert.ok(palettes.every(p=>p.name&&p.ground&&p.cover&&p.accent));
    for(let i=1;i<=6;i++){
      await evaluate(`shadowBean.edition.startStage(${i})`);
      const visual=await evaluate('({stage:shadowBean.state.stage,map:shadowBean.state.map,sky:__smoke.scene.background.getHex(),fog:__smoke.scene.fog.color.getHex(),palette:__smoke.STAGES[shadowBean.state.stage-1].palette})');
      assert.equal(visual.stage,i);assert.equal(visual.map,i===5?'ocean':'warehouse');assert.equal(visual.sky,visual.palette.sky);assert.equal(visual.fog,visual.palette.fog);
    }
  });
  await check('Iteration 9: three onboarding tips can be dismissed and stay dismissed',async()=>{
    await evaluate('localStorage.removeItem("shadow-bean-onboarding-dismissed")');await cdp('Page.reload');await until(()=>evaluate('window.shadowBeanReady===true'),'onboarding reload');
    assert.equal(await evaluate('document.getElementById("onboardingTips").hidden'),false);assert.equal(await evaluate('document.querySelectorAll("#onboardingTips li").length'),3);
    await click('#dismissOnboarding');assert.equal(await evaluate('document.getElementById("onboardingTips").hidden'),true);
    await cdp('Page.reload');await until(()=>evaluate('window.shadowBeanReady===true'),'dismissed onboarding reload');assert.equal(await evaluate('document.getElementById("onboardingTips").hidden'),true);await evaluate('localStorage.removeItem("shadow-bean-onboarding-dismissed")');
  });
  await check('Iteration 9: save backups validate and restore beans, upgrades, settings and records',async()=>{
    await evaluate('shadowBean.edition.showPage("settings");(()=>{const s=__smoke,p=s.progress;p.beans=4321;p.unlocked=5;p.tiers={armor:2,core:1,weapon:3,chassis:4};p.controls={...p.controls,buttonSize:"large",buttonOpacity:.7,cameraFraming:"wide"};p.records={2:{bestTimeMs:90000,bestScore:2400,deaths:1,stars:2,goals:[true,false,true]}};s.saveProgress();})()');
    await click('#createSaveBackup');const backup=await evaluate('document.getElementById("saveBackupData").value');assert.match(backup,/^SBO1:/);
    await evaluate('(()=>{const s=__smoke;s.progress.beans=3;s.progress.unlocked=1;s.progress.tiers={armor:0,core:0,weapon:0,chassis:0};s.progress.records={};s.saveProgress();document.getElementById("saveBackupData").value='+JSON.stringify(backup)+';})()');
    await click('#restoreSaveBackup');
    const restored=await evaluate('({progress:__smoke.progress,status:document.getElementById("saveBackupStatus").textContent})');
    assert.equal(restored.progress.beans,4321);assert.equal(restored.progress.unlocked,5);assert.deepEqual(restored.progress.tiers,{armor:2,core:1,weapon:3,chassis:4});assert.equal(restored.progress.controls.buttonSize,'large');assert.equal(restored.progress.controls.cameraFraming,'wide');assert.equal(restored.progress.records[2].bestTimeMs,90000);assert.match(restored.status,/restored/);
    await evaluate('document.getElementById("saveBackupData").value="SBO1:invalid"');await click('#restoreSaveBackup');
    const rejected=await evaluate('({beans:__smoke.progress.beans,status:document.getElementById("saveBackupStatus").textContent})');assert.equal(rejected.beans,4321);assert.match(rejected.status,/rejected/);await evaluate('localStorage.removeItem("shadow-bean-step4")');
  });
  await check('Iteration 9: mobile damage haptics and low-health warning are deterministic',async()=>{
    await evaluate('shadowBean.edition.startTraining("warehouse")');
    const haptics=await evaluate(`(()=>{const s=__smoke,p=s.player,d=Object.getOwnPropertyDescriptor(navigator,'vibrate'),mode=s.touch.mode,calls=[];try{Object.defineProperty(navigator,'vibrate',{configurable:true,value:n=>{calls.push(n);return true;}});s.touch.mode='on';p.hp=120;p.spawnProtection=0;p.invulnerable=0;s.hurtPlayer(1,1,0);s.touch.mode='off';p.invulnerable=0;s.hurtPlayer(1,1,0);return calls;}finally{if(d)Object.defineProperty(navigator,'vibrate',d);else delete navigator.vibrate;s.touch.mode=mode;}})()`);
    assert.deepEqual(haptics,[18]);
    const health=await evaluate(`(()=>{const s=__smoke,p=s.player,v=document.getElementById('vitals'),bar=document.querySelector('#healthBar');p.hp=Math.round(p.maxHp*.24);s.updateHUD();const low={class:v.classList.contains('critical'),animation:getComputedStyle(bar).animationName};p.hp=Math.round(p.maxHp*.26);s.updateHUD();const above=v.classList.contains('critical');p.hp=0;s.updateHUD();const dead=v.classList.contains('critical');p.hp=p.maxHp;s.updateHUD();return {low,above,dead};})()`);
    assert.equal(health.low.class,true);assert.equal(health.low.animation,'low-health-pulse');assert.equal(health.above,false);assert.equal(health.dead,false);
    await evaluate('shadowBean.edition.startTraining("warehouse")');
    const flash=await evaluate(`(()=>{const s=__smoke,e=s.enemies.find(q=>!q.dead&&!q.boss);e.hp=e.maxHp=100;s.hitEnemy(e,1,1,0);const hit=e.hit>0;s.pose(e,.01,0);const bright=e.skin.emissiveIntensity;s.pose(e,.2,0);return {hit,bright,dark:e.skin.emissiveIntensity};})()`);
    assert.equal(flash.hit,true);assert.equal(flash.bright,1.8);assert.equal(flash.dark,0);
  });
  await cdp('Emulation.setDeviceMetricsOverride',{width:1100,height:760,deviceScaleFactor:1,mobile:false});await cdp('Emulation.setTouchEmulationEnabled',{enabled:false});
}

async function runIteration12Tests(){
  await check('Iteration 12: full-map patrol, flanking and sniper relocation use playable bounds across six stages',async()=>{
    const rows=await evaluate(`(()=>{const s=__smoke,rows=[];for(let stage=1;stage<=6;stage++){shadowBean.edition.startStage(stage);s.skipStageIntro();const e=s.mission.initialWave.find(e=>!e.inVehicle),p=s.player1;let point=null;for(let z=65;z>35&&!point;z-=3)for(let x=65;x>25;x-=3)if(s.missionPointWalkable(x,z,e)&&s.missionPointWalkable(x-3,z-2,e)&&s.clearLine(x,z,x-3,z-2,.9)){point=[x,z];break;}if(!point)throw Error('Missing outer navigation test point '+stage);const roles=[];for(const role of ['rusher','gunner','sniper','heavy']){s.applyEnemyArchetype(e,role);s.resetEnemy(e,...point);e.encounterZone=1;e.cooldown=999;e.alert=10;e.aiState='PATROL';e.patrolTimer=0;s.planInfantryGoal(e,p.root.position,false,1,0,10);const patrol=[e.goalX,e.goalZ],patrolWalk=s.missionPointWalkable(...patrol,e);e.aiState='ATTACK';p.root.position.set(point[0]-3,0,point[1]-2);s.planInfantryGoal(e,p.root.position,true,-3,-2,Math.sqrt(13));const goal=[e.goalX,e.goalZ],walk=s.missionPointWalkable(...goal,e),before=e.root.position.clone();e.windup=0;e.navTimer=1;s.updateEnemy(e,.2);roles.push({role,goal,walk,patrol,patrolWalk,moved:e.root.position.distanceTo(before)});}rows.push({stage,bounds:s.arenaBounds(),roles});}return rows;})()`);
    assert.equal(rows.length,6);for(const row of rows){assert.ok(row.bounds.maxX>70);for(const r of row.roles){assert.ok(Math.max(...r.goal.map(Math.abs))>18,`${row.stage}/${r.role}: outer goal`);assert.equal(r.walk,true);assert.equal(r.patrolWalk,true);assert.ok(Math.max(...r.patrol.map(Math.abs))>18);assert.ok(r.moved>.01,`${row.stage}/${r.role}: can move outside center`);}}
  });
  await check('Iteration 12: kick anticipation, 140ms contact, single damage/disarm and recovery preserve real timers',async()=>{
    await evaluate('shadowBean.edition.startTraining("warehouse")');
    const r=await evaluate(`(()=>{const s=__smoke,p=s.player,e=s.enemies[0];for(const q of s.enemies){q.dead=true;q.root.visible=false;}s.resetEnemy(e,0,-2);s.applyEnemyArchetype(e,'heavy');e.hp=e.maxHp=1000;p.root.position.set(0,0,0);p.yaw=Math.PI;p.aim.set(0,0,-8);p.rollTimer=p.kickCooldown=0;p.invulnerable=2;s.clearCombatFeedback();s.startKick();const initial=e.hp;s.updatePlayer(.139);const before=e.hp;s.updatePlayer(.002);const contact={hp:e.hp,disarmed:e.disarmed,extended:p.feet[1].position.z,hit:p.kickHitFrame,dip:s.combatFeedback.dip};s.updatePlayer(.2);const once=e.hp,invulnerable=p.invulnerable;s.updateCombatFeedback(.046);s.updatePlayer(.25);return {initial,before,contact,once,invulnerable,dipEnded:s.combatFeedback.dip,scale:s.combatFeedback.motionScale,recovered:p.kickTimer};})()`);
    assert.equal(r.initial,1000);assert.equal(r.before,1000);assert.equal(r.contact.hp,940);assert.equal(r.contact.disarmed,2.6);assert.ok(r.contact.extended>.9);assert.equal(r.contact.hit,true);assert.ok(r.contact.dip>=.025&&r.contact.dip<=.045);assert.equal(r.once,940);assert.ok(Math.abs(r.invulnerable-1.659)<.001);assert.equal(r.dipEnded,0);assert.equal(r.scale,1);assert.equal(r.recovered,0);
  });
  await check('Iteration 12: target lock hysteresis, nearer threat switch and immediate manual release',async()=>{
    await evaluate('shadowBean.edition.startTraining("warehouse")');
    const r=await evaluate(`(()=>{const s=__smoke,p=s.player;for(const e of s.enemies){e.dead=true;e.root.visible=false;}for(const v of s.vehicles)v.root.visible=false;for(const h of s.hazards)h.active=false;p.root.position.set(0,0,0);const a=s.enemies[0],b=s.enemies[1];s.resetEnemy(a,0,-6);s.resetEnemy(b,.5,-6.3);s.touch.mode='on';s.touch.active=true;s.touch.overrideUntil=0;s.setControlSetting('aimAssist','on',false);s.updateTouchAim();const first=s.touch.lockTarget===a,ring=s.targetLockRing.visible;b.root.position.set(.3,0,-5.9);s.updateTouchAim();const stable=s.touch.lockTarget===a;b.root.position.set(0,0,-3);s.updateTouchAim();const switched=s.touch.lockTarget===b;s.touch.aimId=9;s.updateTouchAim();const manual=!s.targetLockRing.visible&&!s.touch.lockTarget;s.touch.aimId=null;s.touch.overrideUntil=0;b.dead=true;b.root.visible=false;a.queued=true;a.root.visible=false;s.updateTouchAim();return {first,ring,stable,switched,manual,cleared:!s.targetLockRing.visible};})()`);
    assert.deepEqual(r,{first:true,ring:true,stable:true,switched:true,manual:true,cleared:true});
  });
  await check('Iteration 12: pooled solid blast core, ground shock ring and smoke stay bounded and retire',async()=>{
    await evaluate('shadowBean.edition.startTraining("warehouse")');
    const r=await evaluate(`(()=>{const s=__smoke;s.clearArenaEffects();for(let i=0;i<30;i++)s.showExplosion(i%5-2,-5,1,0);const capacity=s.explosionFx.length,active=s.explosionFx.filter(f=>f.life>0).length;let wire=false;s.explosionFx.forEach(f=>f.mesh.traverse(o=>{if(o.material?.wireframe)wire=true;}));s.updateExplosionFX(.12);const f=s.explosionFx[0],visible={core:f.core.visible,ring:f.ring.material.opacity>0,smoke:f.smoke.some(p=>p.material.opacity>0),direction:s.combatFeedback.direction.x};s.updateCombatFeedback(.2);s.updateExplosionFX(2);return {capacity,active,wire,visible,retired:s.explosionFx.every(f=>f.life===0&&!f.mesh.visible)};})()`);
    assert.equal(r.capacity,10);assert.equal(r.active,10);assert.equal(r.wire,false);assert.equal(r.visible.core,true);assert.equal(r.visible.ring,true);assert.equal(r.visible.smoke,true);assert.equal(r.visible.direction,1);assert.equal(r.retired,true);
  });
  await check('Iteration 12: shotgun pellets aggregate heavy reactions; sniper and camera impulse retain direction',async()=>{
    await evaluate('shadowBean.edition.startTraining("warehouse")');
    const r=await evaluate(`(()=>{const s=__smoke,e=s.enemies[0];s.resetEnemy(e,0,-3);s.applyEnemyArchetype(e,'heavy');e.hp=e.maxHp=2000;s.player.root.position.set(0,0,0);s.clearCombatFeedback();for(let i=0;i<7;i++)s.hitEnemy(e,18,0,-1,1,false,81,true);const shot={hp:e.hp,force:e.knockZ,stagger:e.meleeStagger,hits:s.combatFeedback.hits};s.hitEnemy(e,18,0,-1,1,false,82,true);const nextShotForce=e.knockZ;s.updateCombatFeedback(.2);e.knockX=e.knockZ=0;s.hitEnemy(e,150,1,0,3);const sniper={x:e.knockX,z:e.knockZ,dip:s.combatFeedback.dip};s.clearCombatFeedback();s.cameraImpulse(1,0,.2);s.updateCombatFeedback(.016);const direction=s.combatFeedback.offset.toArray();s.updateCombatFeedback(.2);return {shot,nextShotForce,sniper,direction};})()`);
    assert.equal(r.shot.hp,1874);assert.equal(r.shot.force,-7);assert.equal(r.nextShotForce,-14);assert.ok(r.shot.stagger>=.3);assert.equal(r.sniper.x,8);assert.equal(r.sniper.z,0);assert.ok(r.sniper.dip>=.025);assert.ok(r.direction[0]>0);assert.equal(r.direction[2],0);
  });
  await check('Iteration 12: all Campaign/Survival palettes reuse detailed surfaces and preserve lighting across rebuilds',async()=>{
    const r=await evaluate(`(()=>{const s=__smoke,rows=[];for(let stage=1;stage<=6;stage++){shadowBean.edition.startStage(stage);let floor=false,cover=false,detail=0;s.stageRoot.traverse(o=>{if(o.material?.map===s.campaignSurface)floor=true;if(o.material?.map===s.coverSurface)cover=true;if(o.userData.detailed)detail++;});rows.push({stage,floor,cover,detail,lights:s.lightingRig.visible});}s.startSurvival(1);return {rows,survival:s.stageRoot.userData.surfaceDetail};})()`);
    for(const row of r.rows){assert.equal(row.floor,true);assert.equal(row.cover,true);assert.equal(row.lights,true);if(row.stage!==5)assert.ok(row.detail>0);}assert.equal(r.survival,true);
  });
  await check('Iteration 12: haptics opt-out survives save migration and Bean Time echoes use a bounded pool',async()=>{
    await evaluate('shadowBean.edition.startTraining("warehouse")');
    const r=await evaluate(`(()=>{const s=__smoke,old=navigator.vibrate,calls=[];Object.defineProperty(navigator,'vibrate',{configurable:true,value:value=>{calls.push(value);return true;}});s.touch.mode='on';s.setControlSetting('haptics','off');s.pulseHaptic(9,0);const silent=calls.length===0;s.setControlSetting('haptics','on');s.pulseHaptic([5,12,5],0);s.player.beanTime=true;s.player.vx=5;s.player.vz=0;for(let i=0;i<30;i++)s.updateMotionEchoes(.02);const active=s.motionEchoes.filter(a=>a.life>0).length;s.player.beanTime=false;s.updateMotionEchoes(1);Object.defineProperty(navigator,'vibrate',{configurable:true,value:old});return {silent,calls,saved:JSON.parse(localStorage.getItem('shadow-bean-step4')).controls.haptics,active,capacity:s.motionEchoes.length,retired:s.motionEchoes.every(a=>a.life===0)};})()`);
    assert.equal(r.silent,true);assert.deepEqual(r.calls,[[5,12,5]]);assert.equal(r.saved,true);assert.ok(r.active>0&&r.active<=r.capacity);assert.equal(r.capacity,12);assert.equal(r.retired,true);
  });
}

async function runIteration11Tests(){
  await check('Iteration 11: campaign density, co-op scaling and shared side-gate queue preserve encounter completion',async()=>{
    for(let level=1;level<=6;level++){
      await evaluate(`shadowBean.edition.startStage(${level},false)`);await click('#pauseButton');
      const r=await evaluate(`(()=>{const s=__smoke,m=s.mission,c=s.STAGES[${level-1}];const initial=m.initialWave.length;for(const e of m.initialWave.slice(2)){e.dead=true;e.hp=0;}s.updateMission(0);const total=initial+m.wave.filter(e=>!m.initialWave.includes(e)).length;for(const e of s.livingMissionEnemies()){e.dead=true;e.hp=0;}s.updateMission(0);s.spawnGauntlet();s.spawnCampaignWave(22,0);const queued=s.spawnQueue.filter(e=>!e.dead).length,before=s.activeEnemyCount(),gate=s.completeMissionZone();for(const e of s.livingMissionEnemies().filter(e=>!e.queued)){e.dead=true;e.hp=0;}const pendingBlocks=!s.completeMissionZone()&&!m.gates[1].open;const pending=s.spawnQueue.filter(e=>!e.dead);s.updateSpawnQueue(.35);const one=s.activeEnemyCount(),entry=pending.find(e=>!e.queued);s.updateSpawnQueue(.1);const smooth=s.activeEnemyCount()===one;let peak=one;for(let i=0;i<100;i++){s.updateSpawnQueue(.35);peak=Math.max(peak,s.activeEnemyCount());for(const e of s.livingMissionEnemies().filter(e=>!e.queued)){e.dead=true;e.hp=0;}}for(const h of m.relays)s.damageHazard(h,9999);s.updateMission(0);return {initial,total,zone2:c.zones[1].waves.reduce((a,b)=>a+b,0),queued,before,pendingBlocks,one,smooth,peak,entry:entry?{x:entry.root.position.x,walkable:s.missionPointWalkable(entry.root.position.x,entry.root.position.z,entry)}:null};})()`);
      assert.equal(r.initial,9);assert.equal(r.total,16);assert.equal(r.zone2,19);assert.ok(r.queued>0);assert.equal(r.before,14);assert.equal(r.pendingBlocks,true);assert.equal(r.one,1);assert.equal(r.smooth,true);assert.ok(r.peak<=14);assert.ok(Math.abs(r.entry.x)>30);assert.equal(r.entry.walkable,true);
    }
    await evaluate('shadowBean.edition.startStage(2,true)');await click('#pauseButton');
    const coop=await evaluate(`(()=>{const s=__smoke,m=s.mission;const initial=m.initialWave.length;for(const e of m.initialWave.slice(2)){e.dead=true;e.hp=0;}s.updateMission(0);const total=initial+m.wave.filter(e=>!m.initialWave.includes(e)).length;const beans=s.progress.beans;s.awardBeans(100);Object.assign(m.run,{kills:10,styleKills:0,comboScore:500,shots:10,hits:10});s.player1.hp=s.player1.maxHp;s.player2.hp=s.player2.maxHp;return {initial,total,beans:s.progress.beans-beans,style:s.calculateStageResult().stageScore};})()`);
    assert.equal(coop.initial,12);assert.equal(coop.total,21);assert.equal(coop.beans,125);assert.equal(coop.style,3438);
  });
  await check('Iteration 11: sniper red laser lasts 1.1 seconds and heavy frontal armor has working counters',async()=>{
    await evaluate('shadowBean.edition.startStage(2,false)');await click('#pauseButton');
    const r=await evaluate(`(()=>{const s=__smoke,e=s.mission.initialWave[0],p=s.player1;s.applyEnemyArchetype(e,'sniper');s.resetEnemy(e,0,62);p.root.position.set(0,0,66);e.encounterZone=1;e.cooldown=0;e.alert=10;e.aiState='ATTACK';e.yaw=0;s.updateEnemy(e,0);const windup=e.windup,red=e.laser.material.color.getHex(),visible=e.laser.visible;for(const b of s.bullets){b.active=false;b.mesh.visible=false;}s.updateEnemy(e,1.09);const noEarly=!s.bullets.some(b=>b.active&&b.enemy);s.updateEnemy(e,.011);const fired=s.bullets.some(b=>b.active&&b.enemy);s.applyEnemyArchetype(e,'heavy');e.hp=e.maxHp=1000;e.meleeStagger=0;e.yaw=0;e.dead=false;const damage=(weapon,dx,dz,melee=false)=>{const before=e.hp;s.hitEnemy(e,100,dx,dz,weapon,melee);return Math.round(before-e.hp);};const front=damage(0,0,-1),smg=damage(2,0,-1),flank=damage(0,0,1),shotgun=damage(1,0,-1),sniper=damage(3,0,-1),rpg=damage(4,0,-1),kick=damage(0,0,-1,true),stagger=damage(0,0,-1);return {windup,red,visible,noEarly,fired,front,smg,flank,shotgun,sniper,rpg,kick,stagger,shield:e.roleShield.visible};})()`);
    assert.equal(r.windup,1.1);assert.equal(r.red,0xff172e);assert.equal(r.visible,true);assert.equal(r.noEarly,true);assert.equal(r.fired,true);assert.equal(r.front,14);assert.equal(r.smg,14);for(const key of ['flank','shotgun','sniper','rpg','kick','stagger'])assert.equal(r[key],100,key);assert.equal(r.shield,true);
  });
  await check('Iteration 11: kill chains reach OVERDRIVE, award style and expire after 4.5 seconds',async()=>{
    await evaluate('shadowBean.edition.startStage(1,false)');await click('#pauseButton');
    const r=await evaluate(`(()=>{const s=__smoke,before=s.score,counts=[];s.setRngSeed(42);for(const e of s.mission.initialWave.slice(0,6)){s.hitEnemy(e,99999,0,0,4);counts.push(s.combo.count);}const badge=document.getElementById('comboBadge').textContent,points=s.combo.stylePoints,run=s.mission.run.comboScore;s.updateCombo(4.49);const alive=s.combo.count;s.updateCombo(.011);return {counts,badge,points,run,score:s.score-before,ammo:s.ammoPickups.filter(p=>p.active).length,health:s.medkits.filter(p=>p.active).length,alive,expired:s.combo.count,hidden:document.getElementById('comboBadge').hidden};})()`);
    assert.deepEqual(r.counts,[1,2,3,4,5,5]);assert.equal(r.badge,'5x OVERDRIVE!');assert.equal(r.points,2000);assert.equal(r.run,2000);assert.equal(r.score,2000);assert.ok(r.ammo>=6&&r.health>=6&&r.ammo+r.health>12,'Seeded combo kills add bonus supplies: '+JSON.stringify(r));assert.equal(r.alive,5);assert.equal(r.expired,0);assert.equal(r.hidden,true);
  });
  await check('Iteration 11: co-op partners revive only within 2.5 units for 2.5 seconds',async()=>{
    await evaluate('shadowBean.edition.startStage(1,true)');await click('#pauseButton');
    const r=await evaluate(`(()=>{const s=__smoke,p=s.player1,q=s.player2;p.root.position.set(0,0,65);q.root.position.set(3,0,65);q.hp=0;q.root.visible=false;s.updateCoopRevives(3);const outside=q.hp===0&&q.reviveProgress===0;p.root.position.set(1,0,65);s.updateCoopRevives(1.25);s.updateReviveVisuals();const half=q.reviveProgress,bar=document.getElementById('reviveBar').style.width,ring=q.reviveRing.visible;p.root.position.set(-3,0,65);s.updateCoopRevives(.01);const reset=q.reviveProgress===0;p.root.position.set(1,0,65);s.updateCoopRevives(2.49);const waiting=q.hp===0;s.updateCoopRevives(.011);s.updateReviveVisuals();return {outside,half,bar,ring,reset,waiting,hp:q.hp,max:q.maxHp,protection:q.spawnProtection,visible:q.root.visible,ringHidden:!q.reviveRing.visible};})()`);
    assert.equal(r.outside,true);assert.equal(r.half,1.25);assert.equal(r.bar,'50%');assert.equal(r.ring,true);assert.equal(r.reset,true);assert.equal(r.waiting,true);assert.equal(r.hp,Math.ceil(r.max*.5));assert.equal(r.protection,2.5);assert.equal(r.visible,true);assert.equal(r.ringHidden,true);
  });
  await check('Iteration 11: Survival density grows 3–4, adds early heavies, vehicles and guarded fifth-wave bosses under cap',async()=>{
    await evaluate('__smoke.startSurvival(2)');await click('#pauseButton');
    const waves=await evaluate(`(()=>{const s=__smoke,out=[];for(let n=1;n<=6;n++){s.survival.wave=n;s.spawnSurvivalWave();out.push({wave:n,count:s.survivalLiving().length,active:s.activeEnemyCount(),pending:s.spawnQueue.length,heavy:s.survivalLiving().some(e=>e.archetype==='heavy'),turret:s.hazards.some(h=>h.type==='turret'&&h.active),boss:s.survival.bossWave});if(n===4){for(const e of s.survivalLiving().filter(e=>!e.queued)){e.dead=true;e.hp=0;}s.setPaused(false);s.updateSurvival(.01);out.at(-1).pendingBlocks=s.survival.waveClearRemaining===0&&s.survival.wave===4;s.setPaused(true);}}return out;})()`);
    assert.deepEqual(waves.slice(0,4).map(w=>w.count),[8,11,15,18]);assert.ok(waves.every(w=>w.active<=14));assert.equal(waves[1].heavy,true);assert.equal(waves[1].turret,true);assert.ok(waves[3].pending>0);assert.equal(waves[3].pendingBlocks,true);assert.equal(waves[4].boss,true);assert.ok(waves[4].count>=22);
    await evaluate('shadowBean.edition.startStage(6,false)');await reachBoss();await click('#pauseButton');
    const phases=await evaluate(`(()=>{const s=__smoke,out=[];for(let i=0;i<2;i++){const before=s.enemies.length;s.hitEnemy(s.boss.entity,999999,0,0,4);s.updateBoss(0);out.push({phase:s.boss.phase,guards:s.enemies.length-before,active:s.activeEnemyCount()});s.updateBoss(.6);}return out;})()`);
    assert.deepEqual(phases.map(p=>p.phase),[2,3]);assert.ok(phases.every(p=>p.guards===5&&p.active<=14));
  });
  await check('Iteration 11: friend menu navigation and contextual native share / clipboard / manual invite fallbacks',async()=>{
    await evaluate('shadowBean.edition.showPage("main")');
    assert.equal(await evaluate('document.querySelectorAll("[data-friend]").length'),3);for(const id of ['inviteMain','inviteClear','inviteResult'])assert.equal(await evaluate(`document.getElementById('${id}').textContent.trim()`),'INVITE FRIEND');
    await click('[data-friend="coop"]');assert.equal((await state()).mode,'coop');
    await evaluate('shadowBean.edition.showPage("main")');await click('[data-friend="pvp"]');assert.equal(await evaluate('document.querySelector("[data-page=arenas]").hidden'),false);
    await evaluate('shadowBean.edition.showPage("main")');await click('[data-friend="wireless"]');assert.equal(await evaluate('document.querySelector("[data-page=lobby]").hidden'),false);
    const result=await evaluate(`(async()=>{const s=__smoke,share=Object.getOwnPropertyDescriptor(navigator,'share'),clip=Object.getOwnPropertyDescriptor(navigator,'clipboard'),copy=document.execCommand;let payload,copied;try{document.getElementById('lobbyConnection').value='lan';document.getElementById('lanCode').value='BEAN42';Object.defineProperty(navigator,'share',{configurable:true,value:async p=>{payload=p;}});const native=await s.inviteFriend();Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{throw Error('unavailable');}});Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{copied=t;}}});const fallback=await s.inviteFriend();Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('denied');}}});document.execCommand=()=>false;const manual=await s.inviteFriend();return {native,fallback,manual,payload,copied,toast:document.getElementById('inviteToast').textContent,visible:!document.getElementById('inviteToast').hidden};}finally{if(share)Object.defineProperty(navigator,'share',share);else delete navigator.share;if(clip)Object.defineProperty(navigator,'clipboard',clip);else delete navigator.clipboard;document.execCommand=copy;}})()`);
    assert.equal(result.native,'shared');assert.equal(result.fallback,'copied');assert.equal(result.manual,'manual');assert.equal(result.payload.title,'Shadow Bean Overdrive');assert.match(result.copied,/High score.*Survival best Wave.*BEAN42/);assert.match(result.toast,/COPY INVITE:/);assert.equal(result.visible,true);
  });
}

async function runIteration10Tests(){
  await check('Iteration 10: six campaign sectors use expanded terrain, 25–40 minute pacing and stage-specific arenas',async()=>{
    const plans=await evaluate('(()=>__smoke.STAGES.map((s,i)=>({map:s.map,hp:s.hp,ride:s.ride,par:s.parTimeMs,style:s.styleTarget,zones:s.zones,waves:s.zones[1].waves,escort:s.zones[1].escort,guard:s.zones[0].guardCount,reinforcements:s.zones[0].reinforcements})))()');
    assert.equal(plans.length,6);assert.ok(plans.every((s,i)=>s.par===(270+i*36)*1000&&s.style===3800+i*850));
    assert.ok(plans.every(s=>s.guard+s.reinforcements>=14&&s.guard+s.reinforcements<=17));
    assert.deepEqual(plans.map(s=>s.waves),[[10,9],[10,9],[10,9],[10,9],[10,9],[10,9]]);
    assert.deepEqual(plans.map(s=>s.escort),[null,'car',null,'heli','boat',null]);assert.deepEqual(plans.map(s=>s.hp),[750,1180,1760,2040,2600,3200]);
    for(let i=1;i<=6;i++){
      await evaluate(`shadowBean.edition.startStage(${i})`);
      const r=await evaluate(`(()=>{const s=__smoke,mission=s.mission,player=s.player1,kind=(s.stageRoot?.children||[]).map(c=>c.userData?.tacticalKind).filter(Boolean),platforms=s.stagePlatforms.map(p=>p.group?.userData?.tacticalKind);return {world:s.WORLD,z:player.root.position.z,foot:s.footHeightAt(player.root.position.x,player.root.position.z),safe:s.footSpawnClear(player.root.position.x,player.root.position.z),guards:mission.initialWave.length,bossHP:s.boss.maxHp,map:shadowBean.state.map,platforms,kind,bossType:s.boss.entity.type,bossZ:s.boss.entity.root.position.z};})()`);
      assert.equal(r.world,72);assert.equal(r.z,66);assert.equal(r.guards,plans[i-1].guard);assert.equal(r.bossHP,plans[i-1].hp);assert.equal(r.safe,true,`Stage ${i} start is a valid spawn`);
      if(i===4)assert.ok(r.platforms.includes('sniper-ridge'),'Canyon sniper ridges');
      if(i===5){assert.equal(r.map,'ocean');assert.ok(r.foot>.4,'Ocean player stands on a dock');assert.equal(r.bossType,'boat');assert.ok(r.bossZ< -40,'Naval boss reserves open water');assert.ok(r.platforms.includes('archipelago-island'));}
      if(i===1)assert.ok(r.kind.includes('shipping-container'));
      if(i===2)assert.ok(r.kind.includes('convoy-truck'));
      if(i===3)assert.ok(r.kind.includes('fortress-perimeter'));
      if(i===6){assert.ok(r.kind.includes('reactor-security-wing'));assert.ok(r.kind.includes('grand-boss-arena'));}
    }
  });
  await check('Iteration 10: hacking, seven reinforcements, sequential gauntlet waves, relays and checkpoint gate work',async()=>{
    await evaluate('shadowBean.edition.startStage(1)');
    const r=await evaluate(`(()=>{const s=__smoke,m=s.mission,p=s.player1;const initial=m.initialWave.slice();p.root.position.set(0,0,58);const hacked=s.activateMissionSwitch(p),securityDisabled=s.hazards.filter(h=>['laser','turret'].includes(h.type)).every(h=>!h.active),supplies=s.ammoPickups.some(q=>q.active)&&s.medkits.some(q=>q.active);for(const e of initial.slice(2)){e.dead=true;e.hp=0;e.root.visible=false;}s.updateMission(0);const reinforcementCount=s.enemies.filter(e=>!initial.includes(e)&&e.encounterZone===1&&!e.dead).length;for(const e of s.livingMissionEnemies()){e.dead=true;e.hp=0;e.root.visible=false;}s.updateMission(0);const firstGate=m.gates[0].open;p.root.position.set(0,0,24);s.updateMission(0);const firstWave=m.wave.length,relayCount=m.relays.filter(x=>x.active).length;s.damageHazard(m.relays[0],999);s.damageHazard(m.relays[1],999);for(const e of s.livingMissionEnemies()){e.dead=true;e.hp=0;e.root.visible=false;}s.updateMission(0);const secondWave=m.wave.length,secondIndex=m.waveIndex;for(const e of s.livingMissionEnemies()){e.dead=true;e.hp=0;e.root.visible=false;}s.updateMission(0);const finalGate=m.gates[1].open;p.root.position.set(0,0,m.beacon.z);s.updateMission(0);const checkpoint=m.checkpoint;p.root.position.set(0,0,m.gates[1].z-2);s.updateMission(0);return {hacked,securityDisabled,supplies,reinforcementCount,firstGate,firstWave,relayCount,secondWave,secondIndex,finalGate,checkpoint,zone:m.zone,boss:s.boss.entity.root.visible};})()`);
    assert.deepEqual(r,{hacked:true,securityDisabled:true,supplies:true,reinforcementCount:7,firstGate:true,firstWave:10,relayCount:2,secondWave:9,secondIndex:2,finalGate:true,checkpoint:true,zone:3,boss:true});
  });
  await check('Iteration 10: Endless Survival escalates roles, recovers stragglers, awards persistent wave rewards and restarts',async()=>{
    await evaluate('(()=>{__smoke.progress.unlocked=6;__smoke.saveProgress();})()');await evaluate('shadowBean.edition.showPage("main")');await click('[data-page-link="survival"]');
    assert.equal(await evaluate('document.querySelectorAll("#survivalChoices button:not(:disabled)").length'),6);
    await click('[data-survival="5"]');
    let r=await evaluate(`(()=>{const s=__smoke,q=s.survival;return {mode:shadowBean.state.mode,stage:s.survivalStageNumber,wave:q.wave,count:s.survivalLiving().length,hud:!document.getElementById('survivalHUD').hidden,foot:s.footHeightAt(s.player1.root.position.x,s.player1.root.position.z),safe:s.footSpawnClear(s.player1.root.position.x,s.player1.root.position.z),walkable:q.livingEnemies.every(e=>s.missionPointWalkable(e.root.position.x,e.root.position.z,e,0))};})()`);
    assert.deepEqual(r,{mode:'survival',stage:5,wave:1,count:8,hud:true,foot:.48,safe:true,walkable:true});
    const base=await evaluate('__smoke.progress.beans');
    await evaluate(`(()=>{const s=__smoke;for(const e of s.survival.livingEnemies){e.dead=true;e.hp=0;}s.updateSurvival(.01);s.updateSurvival(3.5);})()`);
    assert.equal((await evaluate('__smoke.survival.wave')),1,'Four-second clear banner remains visible');
    assert.equal(await evaluate('__smoke.progress.beans'),base+35,'Wave one pays 25 + 10 beans');
    await evaluate('__smoke.updateSurvival(.72)');assert.equal(await evaluate('__smoke.survival.wave'),2);
    await evaluate('(()=>{const s=__smoke;s.survival.wave=3;s.spawnSurvivalWave();})()');
    assert.ok(await evaluate('__smoke.survival.livingEnemies.some(e=>e.archetype==="sniper")'),'Wave 3 adds snipers');
    await evaluate('(()=>{const s=__smoke;for(const e of s.survival.livingEnemies){e.dead=true;e.hp=0;}s.survival.wave=6;s.spawnSurvivalWave();})()');
    assert.ok(await evaluate('__smoke.survival.livingEnemies.some(e=>e.archetype==="heavy")'),'Wave 6 adds heavy enemies');
    const watchdog=await evaluate(`(()=>{const s=__smoke,e=s.survival.livingEnemies.find(q=>!q.inVehicle),before=s.survival.watchdogChecks;e.root.position.set(1000,0,1000);s.updateSurvivalWatchdog(1);return {checks:s.survival.watchdogChecks-before,x:e.root.position.x,z:e.root.position.z,world:s.WORLD};})()`);
    assert.ok(watchdog.checks>=1);assert.ok(Math.abs(watchdog.x)<watchdog.world&&Math.abs(watchdog.z)<watchdog.world,'One-second watchdog recovers a lost enemy: '+JSON.stringify(watchdog));
    await evaluate('(()=>{const s=__smoke;for(const e of s.survival.livingEnemies){e.dead=true;e.hp=0;}s.survival.wave=5;s.spawnSurvivalWave();})()');
    const boss=await evaluate(`(()=>{const s=__smoke,b=s.boss;return {bossWave:s.survival.bossWave,vehicle:b.vehicle,boat:b.entity.type==='boat',home:b.entity.root.position.z,count:s.survivalLiving().length,listed:s.survival.livingEnemies.includes(b.entity.pilot)};})()`);
    assert.equal(boss.bossWave,true);assert.equal(boss.vehicle,true);assert.equal(boss.boat,true);assert.ok(boss.home< -40,'Wave-five naval boss spawns in open water');assert.ok(boss.count>=9);assert.equal(boss.listed,true);
    await evaluate(`(()=>{const s=__smoke,b=s.boss;for(const e of s.survival.livingEnemies)if(e!==b.entity.pilot){e.dead=true;e.hp=0;}b.entity.destroyed=true;b.entity.hp=0;if(b.entity.pilot){b.entity.pilot.dead=true;b.entity.pilot.hp=0;}s.updateBoss(1.3);s.updateBoss(1.3);s.updateSurvival(.01);})()`);
    assert.equal(await evaluate('__smoke.progress.beans'),base+35+225,'Boss wave adds its +150 bonus to 25 + 10 × wave');
    assert.equal(await evaluate('__smoke.survival.wave'),5);assert.ok((await evaluate('__smoke.survival.waveClearRemaining'))>3.9);
    await evaluate('(()=>{const s=__smoke,p=s.player1;p.hp=1;p.spawnProtection=p.invulnerable=0;s.damageActor(p,999,1,0);})()');
    assert.equal((await state()).gameOver,true);await click('#matchReplay');
    assert.equal((await state()).mode,'survival');assert.equal(await evaluate('__smoke.survival.wave'),1,'Replay restarts at wave one');
    await click('#pauseButton');await click('#pauseMainMenu');assert.equal(await evaluate('__smoke.survival===null'),true);assert.equal(await evaluate('document.getElementById("survivalHUD").hidden'),true);
  });
}

async function runIteration7Tests(){
  await check('Iteration 7: readable action counters and distance fit portrait and landscape without truncation',async()=>{
    for(const [width,height]of [[320,568],[390,844],[844,390]]){
      await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
      await evaluate('shadowBean.edition.startStage(1);__smoke.touch.mode="on";__smoke.touch.uiKey="";__smoke.updateTouchUI()');await freezeCombat();
      const result=await evaluate(`(()=>{const s=__smoke,m=s.mission,guards=s.livingMissionEnemies();for(const e of guards.slice(3)){e.dead=true;e.hp=0;e.root.visible=false;}const sample=()=>{s.updateCampaignHUD();const o=document.getElementById('objective'),r=o.getBoundingClientRect();return {text:document.getElementById('objectiveText').textContent,zone:document.getElementById('objectiveTitle').textContent,distance:document.getElementById('objectiveDistance').textContent,expected:s.missionGuidance().distance+'m',top:r.top,fit:o.scrollWidth<=o.clientWidth&&[...o.children].every(e=>e.scrollWidth<=e.clientWidth+1),ellipsis:[...o.children].some(e=>getComputedStyle(e).textOverflow==='ellipsis'),calloutsOverlap:!document.getElementById('objectiveBriefing').hidden&&!document.getElementById('encounterBanner').hidden};};const three=sample();s.hitEnemy(guards[0],99999,0,0);const two=sample(),config=s.STAGES[0].zones[0],completion=config.completion;let consoleObjective,gate;try{config.completion='console';s.hitEnemy(guards[1],99999,0,0);s.hitEnemy(guards[2],99999,0,0);s.updateMission(0);for(const e of s.livingMissionEnemies()){e.dead=true;e.hp=0;e.root.visible=false;}s.updateMission(0);consoleObjective=sample();s.player1.root.position.copy(m.console.root.position);s.activateMissionSwitch(s.player1);gate=sample();}finally{config.completion=completion;}return {three,two,consoleObjective,gate};})()`);
      assert.equal(result.three.text,'DEFEAT VANGUARD (3 LEFT)');assert.equal(result.two.text,'DEFEAT VANGUARD (2 LEFT)');assert.equal(result.consoleObjective.text,'HACK CONSOLE FOR SUPPLIES');assert.equal(result.gate.text,'ENTER OPEN GATE');
      for(const state of Object.values(result)){assert.equal(state.zone,'ZONE 1/3');assert.equal(state.top,8);assert.equal(state.distance,state.expected);assert.equal(state.fit,true,width+'px: '+state.text+' fits completely');assert.equal(state.ellipsis,false,'Objective instructions are never ellipsized');assert.equal(state.calloutsOverlap,false,'Briefings and gate notices never overlap');}
      await saveHudScreenshot('iteration7-'+width+'x'+height+'-objectives');
    }
  });
  await check('Iteration 7: nearby security console turns RIDE into glowing USE and a real tap unlocks the gate',async()=>{
    await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
    await evaluate('shadowBean.edition.startStage(1);__smoke.touch.mode="on";__smoke.touch.uiKey="";__smoke.updateTouchUI()');await freezeCombat();
    assert.equal(await evaluate('document.querySelector("#touchRide .touch-label").textContent'),'RIDE');
    await evaluate(`(()=>{const s=__smoke,p=s.player1;p.root.position.copy(s.mission.console.root.position);s.cameraFocus.copy(s.cameraTarget());s.camera.position.copy(s.cameraFocus).add(s.cameraOffset);s.camera.lookAt(s.cameraFocus);s.camera.updateMatrixWorld(true);s.updateTouchUI();s.updateMissionVisuals(0);})()`);
    const use=await evaluate(`(()=>{const b=document.getElementById('touchRide'),prompt=document.getElementById('objectivePrompt');return {label:b.querySelector('.touch-label').textContent,icon:b.querySelector('svg:not([hidden])').dataset.icon,aria:b.getAttribute('aria-label'),glow:b.classList.contains('objective-use')&&getComputedStyle(b).boxShadow!=='none',prompt:prompt.textContent,visible:!prompt.hidden};})()`);
    assert.deepEqual(use,{label:'USE',icon:'use',aria:'Use console for supplies',glow:true,prompt:'TAP USE FOR SUPPLIES',visible:true});
    await saveHudScreenshot('iteration7-use-console');
    const point=await evaluate('(()=>{const r=document.getElementById("touchRide").getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()');
    await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...point,id:71,radiusX:4,radiusY:4,force:1}]});await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await until(()=>evaluate('__smoke.mission.console.active===false'),'USE tap disables security');
    await evaluate('__smoke.updateTouchUI();__smoke.updateMissionVisuals(0)');assert.equal(await evaluate('document.querySelector("#touchRide .touch-label").textContent'),'RIDE');assert.equal(await evaluate('document.getElementById("objectivePrompt").hidden'),true);assert.equal(await evaluate('__smoke.mission.gates[0].open'),false,'Console disables security but combat still controls the gate');
    await cdp('Emulation.setTouchEmulationEnabled',{enabled:false});
  });
  await check('Iteration 7: all 18 zones show a 2.2-second briefing and tapping the strip recalls the full instruction',async()=>{
    await cdp('Emulation.setDeviceMetricsOverride',{width:1100,height:760,deviceScaleFactor:1,mobile:false});
    for(let level=1;level<=6;level++){
      await evaluate('shadowBean.edition.startStage('+level+')');await freezeCombat();
      const result=await evaluate(`(()=>{const s=__smoke,m=s.mission,shown=[],sample=()=>{s.updateMissionVisuals(0);shown.push({zone:m.zone,text:document.getElementById('objectiveBriefing').textContent,expected:s.STAGES[${level-1}].zones[m.zone-1].instruction,visible:!document.getElementById('objectiveBriefing').hidden});};sample();s.showObjectiveBriefing();const duration=m.briefingRemaining;s.updateMissionVisuals(2.19);const before=!document.getElementById('objectiveBriefing').hidden;s.updateMissionVisuals(.011);const expired=document.getElementById('objectiveBriefing').hidden;m.zone=2;s.showObjectiveBriefing();sample();m.zone=3;s.showObjectiveBriefing();sample();s.updateMissionVisuals(2.21);return {shown,duration,before,expired};})()`);
      assert.equal(result.duration,2.2);assert.equal(result.before,true);assert.equal(result.expired,true);assert.deepEqual(result.shown.map(v=>v.zone),[1,2,3]);for(const zone of result.shown){assert.equal(zone.text,zone.expected);assert.equal(zone.visible,true);assert.match(zone.text,/^OBJECTIVE:/);}
      await click('#objective');assert.equal(await evaluate('document.getElementById("objectiveBriefing").hidden'),false,'Tap recalls the full zone instruction');assert.equal(await evaluate('document.getElementById("encounterBanner").hidden'),true,'Recalled briefing replaces any earlier encounter notice');assert.equal(await evaluate('document.getElementById("objectiveBriefing").textContent===__smoke.STAGES['+(level-1)+'].zones[2].instruction'),true);
    }
  });
  await check('Iteration 7: pooled 3D beams mark consoles, final enemies and open gates with exact arrow priorities',async()=>{
    await evaluate('shadowBean.edition.startStage(1)');await freezeCombat();
    const result=await evaluate(`(()=>{const s=__smoke,m=s.mission,guards=s.livingMissionEnemies();for(const e of guards.slice(2)){e.dead=true;e.hp=0;e.root.visible=false;}s.updateCampaignHUD();s.updateMissionVisuals(0);const guide=s.missionGuidance(),nearest=[...guide.living].sort((a,b)=>s.missionEnemyPosition(a).distanceToSquared(s.player1.root.position)-s.missionEnemyPosition(b).distanceToSquared(s.player1.root.position))[0];const enemy={kind:guide.kind,nearest:s.missionTarget()===nearest.root.position,count:m.beacons.enemies.filter(b=>b.root.visible).length,console:m.beacons.console.root.visible,distance:document.getElementById('objectiveDistance').textContent===guide.distance+'m',yaw:m.arrow.rotation.y===Math.atan2(guide.target.x-s.player1.root.position.x,guide.target.z-s.player1.root.position.z),models:m.beacons.enemies.map(b=>({beam:b.beam.geometry.type,ring:b.ring.geometry.type,transparent:b.beam.material.transparent,depth:b.beam.material.depthTest,ground:b.root.position.y===s.footHeightAt(b.root.position.x,b.root.position.z)}))};const config=s.STAGES[0].zones[0],completion=config.completion;let consoleTarget;try{config.completion='console';for(const e of s.livingMissionEnemies()){e.dead=true;e.hp=0;e.root.visible=false;}s.updateMissionVisuals(0);consoleTarget=s.missionGuidance().kind==='console'&&s.missionTarget()===m.console.root.position;}finally{config.completion=completion;}let chimes=0,gate;const originalChime=s.sound.gate;try{s.sound.gate=(...args)=>{chimes++;return originalChime.apply(s.sound,args);};s.updateMission(0);for(const e of s.livingMissionEnemies()){e.dead=true;e.hp=0;e.root.visible=false;}s.updateMission(0);s.updateCampaignHUD();s.updateMissionVisuals(0);m.gatePulse.remaining=.42;const target=new s.THREE.Vector3(0,0,40);s.missionCamera(target,0);gate={open:m.gates[0].open,kind:s.missionGuidance().kind,beam:m.beacons.gates[0].root.visible,color:m.arrow.material.color.getHex(),pulse:target.z<40,chimes,enemyBeams:m.beacons.enemies.filter(b=>b.root.visible).length};}finally{s.sound.gate=originalChime;}const root=m.root;let disposed=false;m.beacons.console.beam.geometry.addEventListener('dispose',()=>disposed=true);shadowBean.edition.startTraining('warehouse');return {enemy,consoleTarget,gate,released:root.parent===null&&disposed};})()`);
    assert.equal(result.enemy.kind,'enemy');assert.equal(result.enemy.nearest,true);assert.equal(result.enemy.count,2);assert.equal(result.enemy.console,true);assert.equal(result.enemy.distance,true);assert.equal(result.enemy.yaw,true);for(const b of result.enemy.models){assert.equal(b.beam,'CylinderGeometry');assert.equal(b.ring,'RingGeometry');assert.equal(b.transparent,true);assert.equal(b.depth,false);assert.equal(b.ground,true);}
    assert.equal(result.consoleTarget,true);assert.deepEqual(result.gate,{open:true,kind:'gate',beam:true,color:0x42efaa,pulse:true,chimes:1,enemyBeams:0});assert.equal(result.released,true,'Mission beam resources are released on mode changes');
  });
  await check('Iteration 7: all six stages unlock empty combat zones, ignore ghost escorts and cannot miss the checkpoint',async()=>{
    for(let level=1;level<=6;level++){
      const result=await evaluate(`(()=>{const s=__smoke;shadowBean.edition.startStage(${level});s.skipStageIntro();const m=s.mission,initial=s.livingMissionEnemies(),initialCount=initial.length,guardCount=s.STAGES[${level-1}].zones[0].guardCount,bossPilotExcluded=!s.boss.vehicle||!m.wave.includes(s.boss.entity.pilot),valid=initial.every(e=>{const p=e.inVehicle?e.vehicle.root.position:e.root.position;return s.missionPointWalkable(p.x,p.z,e);}),before={beans:s.progress.beans,hp:s.player1.hp};m.initialWave=[];m.reinforcementsTriggered=true;m.watchdogAccumulator=0;for(const e of initial){e.dead=true;e.hp=0;e.root.visible=false;}s.updateMissionWatchdog(1);const first=m.gates[0].open&&!m.console.active;s.player1.root.position.set(0,0,3);s.updateMission(0);const zone=m.zone,guards=s.livingMissionEnemies();m.wave=[];s.updateMissionWatchdog(1);const liveBlocks=!m.gates[1].open;for(const e of guards){e.dead=true;e.hp=0;e.root.visible=false;}if(m.escort){m.escort.driver='enemy';m.escort.pilot=guards.at(-1);}m.waveIndex=s.STAGES[${level-1}].zones[1].waves.length;for(const relay of m.relays){relay.active=false;relay.root.visible=false;}s.updateMissionWatchdog(1);const second=m.gates[1].open,ghost=!m.escort||m.escort.driver==='enemy';s.player1.root.position.copy(m.beacon.root.position);s.updateMission(0);const checkpoint=m.checkpoint;s.player1.root.position.set(0,0,m.gates[1].z-2);s.updateMission(0);return {initialCount,guardCount,bossPilotExcluded,valid,first,zone,liveBlocks,second,ghost,checkpoint,final:m.zone,sealed:m.gates[1].sealed,unchanged:before.beans===s.progress.beans&&before.hp===s.player1.hp};})()`);
      assert.equal(result.initialCount,result.guardCount,'Level '+level+' starts with the configured guard count');assert.equal(result.bossPilotExcluded,true);assert.equal(result.valid,true,'Every initial target is in walkable combat space');assert.equal(result.first,true);assert.equal(result.zone,2);assert.equal(result.liveBlocks,true,'A stale empty wave list cannot skip living guards');assert.equal(result.second,true);assert.equal(result.ghost,true);assert.equal(result.checkpoint,true);assert.equal(result.final,3);assert.equal(result.sealed,true);assert.equal(result.unchanged,true,'Recovery awards no currency and changes no health');
    }
    const required=await evaluate(`(()=>{const s=__smoke;function probe(field,value){shadowBean.edition.startStage(1);const config=s.STAGES[0].zones[0],oldCompletion=config.completion,oldRequired=config.requiredConsole;try{config.completion=field==='completion'?value:'enemies';config.requiredConsole=field==='requiredConsole'?value:false;s.mission.initialWave=[];s.mission.reinforcementsTriggered=true;for(const e of s.livingMissionEnemies()){e.dead=true;e.hp=0;}s.updateMission(0);const blocked=!s.mission.gates[0].open;s.player1.root.position.copy(s.mission.console.root.position);const used=s.activateMissionSwitch(s.player1);return {blocked,used,opened:s.mission.gates[0].open};}finally{config.completion=oldCompletion;config.requiredConsole=oldRequired;}}return {completion:probe('completion','console'),requiredConsole:probe('requiredConsole',true)};})()`);
    const expectedRequired={blocked:true,used:true,opened:true};assert.deepEqual(required,{completion:expectedRequired,requiredConsole:expectedRequired},'Required-console rules remain authoritative');
  });
  await check('Iteration 7: the one-second watchdog smoothly repairs enemies stuck for over three seconds in every stage',async()=>{
    for(let level=1;level<=6;level++){
      const result=await evaluate(`(()=>{const s=__smoke;shadowBean.edition.startStage(${level});s.skipStageIntro();const m=s.mission,e=s.livingMissionEnemies().find(e=>!e.inVehicle),hp=e.hp,beans=s.progress.beans;e.root.position.set(80,0,20);m.watchdogAccumulator=0;s.updateMissionWatchdog(.99);const none=m.watchdogChecks===0;s.updateMissionWatchdog(.01);s.updateMissionWatchdog(2);const protectedForThree=m.recoveries===0;s.updateMissionWatchdog(1);const recovery=m.relocations.get(e),started=!!recovery,from=e.root.position.clone(),destination=recovery?.to.clone();s.updateMissionWatchdog(.225);const half=destination&&e.root.position.distanceTo(from)>0&&e.root.position.distanceTo(destination)>0,beforeAI=e.root.position.clone();s.updateEnemy(e,.1);const held=e.root.position.distanceTo(beforeAI)<1e-9;s.updateMissionWatchdog(.225);return {none,protectedForThree,started,half,held,finished:!m.relocations.has(e),walkable:s.missionPointWalkable(e.root.position.x,e.root.position.z,e),exact:!!destination&&e.root.position.distanceTo(destination)<1e-9,hp:e.hp===hp,beans:s.progress.beans===beans,zone:m.zone};})()`);
      for(const [name,value]of Object.entries(result))if(name!=='zone')assert.equal(value,true,'Level '+level+': '+name);assert.equal(result.zone,1);
    }
    const cover=await evaluate(`(()=>{const s=__smoke;shadowBean.edition.startStage(1);const e=s.livingMissionEnemies()[0],box=s.obstacles.find(o=>o.z>8&&o.z<26)||s.obstacles[0];e.root.position.set(box.x,0,box.z);s.mission.watchdogAccumulator=0;s.updateMissionWatchdog(4);const queued=s.mission.relocations.has(e);s.updateMissionWatchdog(.45);return {queued,clear:s.missionPointWalkable(e.root.position.x,e.root.position.z,e)};})()`);
    assert.deepEqual(cover,{queued:true,clear:true},'Cover-embedded enemies recover onto reachable nav cells');
  });
  await check('Iteration 7: watchdog pauses with gameplay, remains host-authoritative and resets cleanly',async()=>{
    await evaluate('shadowBean.edition.startStage(1)');await freezeCombat();await click('#pauseButton');
    assert.equal(await evaluate('(()=>{const s=__smoke;s.mission.watchdogAccumulator=0;const n=s.mission.watchdogChecks;s.updateMissionWatchdog(5);return n===s.mission.watchdogChecks&&s.mission.watchdogAccumulator===0})()'),true);
    await click('#resumeButton');
    const result=await evaluate(`(()=>{const s=__smoke;shadowBean.edition.startStage(1);s.mission.watchdogAccumulator=0;for(const e of s.livingMissionEnemies()){e.dead=true;e.hp=0;}const old={role:s.net.role,connected:s.net.connected,playing:s.net.playing};let guest;try{Object.assign(s.net,{role:'guest',connected:true,playing:true});s.updateMissionWatchdog(5);guest=!s.mission.gates[0].open&&s.mission.watchdogChecks===0;}finally{Object.assign(s.net,old);}s.updateMissionWatchdog(1);const host=s.mission.gates[0].open;shadowBean.edition.startStage(2);const reset=s.mission.watchdogChecks===0&&s.mission.relocations.size===0&&s.mission.stuckTimers.size===0;return {guest,host,reset};})()`);
    assert.deepEqual(result,{guest:true,host:true,reset:true});
  });
  await check('Iteration 7: wireless snapshots preserve crew counts, target positions and actionable guidance',async()=>{
    const result=await evaluate(`(()=>{const s=__smoke;shadowBean.edition.startStage(2,true);const initial=s.livingMissionEnemies().length,pilot=s.livingMissionEnemies().find(e=>e.inVehicle),snapshot=s.makeNetSnapshot(),index=s.enemies.indexOf(pilot),serialized=!!pilot&&snapshot.e[index].v>=0;for(const e of s.livingMissionEnemies()){e.dead=true;e.hp=0;}s.applyNetSnapshot(snapshot);s.updateCampaignHUD();const restored=s.livingMissionEnemies().length,guide=s.missionGuidance();return {initial,restored,serialized,pilot:!!pilot&&pilot.inVehicle&&pilot.vehicle.pilot===pilot,distance:document.getElementById('objectiveDistance').textContent===guide.distance+'m',count:document.getElementById('objectiveText').textContent.includes('('+initial+' LEFT)')};})()`);
    assert.equal(result.initial,12);assert.equal(result.restored,12);assert.equal(result.serialized,true);assert.equal(result.pilot,true);assert.equal(result.distance,true);assert.equal(result.count,true);
    await cdp('Emulation.setDeviceMetricsOverride',{width:1100,height:760,deviceScaleFactor:1,mobile:false});await cdp('Emulation.setTouchEmulationEnabled',{enabled:false});
  });
}

async function runCompactHudTests(){
  await check('Mobile HUD: Zones 1-2 hide the boss bar; Zone 3 and active encounters reveal it',async()=>{
    for(const coop of [false,true]){
      await evaluate('shadowBean.edition.startStage(1,'+coop+')');await freezeCombat();await click('#pauseButton');
      const phases=await evaluate('(()=>{const s=__smoke,m=s.mission,b=s.boss,phases=[],sample=()=>{s.updateCampaignHUD();const h=document.getElementById("bossHUD");phases.push({zone:m.zone,active:!!b.active,hidden:h.hidden,display:getComputedStyle(h).display});};sample();m.zone=2;sample();sample();m.zone=3;b.active=true;sample();b.active=false;sample();m.zone=2;b.active=true;sample();b.active=false;sample();return phases;})()');
      assert.deepEqual(phases.map(p=>[p.zone,p.active,p.hidden]),[[1,false,true],[2,false,true],[2,false,true],[3,true,false],[3,false,false],[2,true,false],[2,false,true]],coop?'Co-op encounter visibility':'Solo encounter visibility');
      for(const p of phases)assert.equal(p.display==='none',p.hidden,'Hidden attribute also removes the bar from layout');
    }
    for(const mode of ['startTraining','startPvp']){await evaluate('shadowBean.edition.'+mode+'("warehouse")');assert.equal(await evaluate('document.getElementById("bossHUD").hidden'),true,'Non-campaign modes hide the boss bar');}
  });
  await check('Mobile HUD: portrait and landscape objective and boss bar stay in the top 70px',async()=>{
    for(const [width,height]of [[320,568],[390,844],[844,390]]){
      await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
      await evaluate('shadowBean.edition.startStage(1);__smoke.touch.mode="on";__smoke.touch.uiKey="";__smoke.updateTouchUI();__smoke.mission.messageTimer=0');await freezeCombat();await sleep(100);
      assert.equal(await evaluate('document.getElementById("bossHUD").getClientRects().length'),0,'Zone 1 reserves no boss-bar space');
      await saveHudScreenshot('hud-'+width+'x'+height+'-zone1');
      await reachBoss();await evaluate('__smoke.updateBoss(__smoke.boss.controller.timer);__smoke.mission.messageTimer=0;__smoke.updateCampaignHUD()');await sleep(80);
      const layout=await evaluate('(()=>{const rect=id=>{const r=document.getElementById(id).getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,height:r.height};};return {objective:rect("objective"),title:rect("objectiveTitle"),text:rect("objectiveText"),boss:rect("bossHUD"),pause:rect("pauseButton"),vitals:rect("vitals"),buttons:[...document.querySelectorAll(".map-control button")].filter(b=>b.getClientRects().length).map(b=>b.id),overflow:document.documentElement.scrollWidth>innerWidth};})()');
      assert.equal(layout.objective.top,8);assert.ok(layout.objective.height<=26,'Objective is a single compact line');assert.equal(layout.title.top,layout.text.top,'Stage and zone share one line');
      assert.ok(layout.boss.top>=layout.objective.bottom&&layout.boss.bottom<=70,'Boss bar sits just below the objective in the top band');
      assert.equal(layout.overflow,false);assert.deepEqual(layout.buttons,['pauseButton']);
      for(const id of ['objective','boss']){const r=layout[id];assert.ok(r.left>=0&&r.right<=width,id+' fits horizontally');for(const other of ['pause','vitals'])assert.ok(r.right<=layout[other].left||r.left>=layout[other].right||r.bottom<=layout[other].top||r.top>=layout[other].bottom,id+' does not overlap '+other);}
      await saveHudScreenshot('hud-'+width+'x'+height+'-zone3');
    }
    await cdp('Emulation.setDeviceMetricsOverride',{width:1100,height:760,deviceScaleFactor:1,mobile:false});
    await evaluate('__smoke.touch.mode="off";__smoke.touch.uiKey="";__smoke.updateTouchUI()');
    assert.equal(await evaluate('[...document.querySelectorAll(".map-control button")].filter(b=>b.getClientRects().length).length'),5,'Desktop controls remain complete');
  });
  await check('Mobile HUD: top-level Pause and Settings stack above every gameplay banner',async()=>{
    for(const [width,height]of [[390,844],[844,390]]){
      await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
      await evaluate('shadowBean.edition.startStage(1);__smoke.touch.mode="on";__smoke.touch.uiKey="";__smoke.updateTouchUI()');await reachBoss(false);await freezeCombat();await click('#pauseButton');
      assert.equal(await evaluate('document.getElementById("pauseMenu").parentElement===document.body'),true,'Pause escapes the HUD stacking context');
      await assertModalAboveBanners('pauseMenu',120);
      assert.equal(await evaluate('(()=>{const b=document.getElementById("resumeButton");b.scrollIntoView({block:"nearest"});const r=b.getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2).closest("button")===b;})()'),true,'CONTINUE is the topmost clickable element');
      await saveHudScreenshot('hud-'+width+'x'+height+'-paused');
      await click('#controlsFeelButton');assert.equal(await evaluate('document.querySelector("[data-page=settings]").hidden'),false,'Pause opens Settings');
      await assertModalAboveBanners('editionMenu',130);
      assert.ok(await evaluate('parseInt(getComputedStyle(document.getElementById("editionMenu")).zIndex)>parseInt(getComputedStyle(document.getElementById("pauseMenu")).zIndex)'),'Settings is above the Pause layer');
      await saveHudScreenshot('hud-'+width+'x'+height+'-settings');
    }
    await cdp('Emulation.setDeviceMetricsOverride',{width:1100,height:760,deviceScaleFactor:1,mobile:false});
  });
}
async function saveHudScreenshot(name){
  const shot=await cdp('Page.captureScreenshot',{format:'png'});await writeFile(join(artifacts,name+'.png'),Buffer.from(shot.data,'base64'));
}
async function assertModalAboveBanners(id,minimum){
  const result=await evaluate('(()=>{const modal=document.getElementById('+JSON.stringify(id)+'),z=parseInt(getComputedStyle(modal).zIndex),banners=["objective","bossHUD","bossBanner","encounterBanner"];return {z,topLevel:modal.parentElement===document.body,checks:banners.map(id=>{const e=document.getElementById(id),css=e.style.cssText,hidden=e.hidden;try{e.hidden=false;e.style.display="block";e.style.pointerEvents="auto";e.style.opacity="1";const r=e.getBoundingClientRect(),top=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {id,above:z>parseInt(getComputedStyle(e).zIndex),hit:r.width>0&&r.height>0&&(top===modal||modal.contains(top))};}finally{e.style.cssText=css;e.hidden=hidden;}})};})()');
  assert.ok(result.z>=minimum);assert.equal(result.topLevel,true);for(const c of result.checks){assert.equal(c.above,true,id+' is above '+c.id);assert.equal(c.hit,true,id+' wins actual hit-testing over '+c.id);}
}

async function runStep4Tests(){
  await check('Step 4: main menu, locked level select and settings navigation',async()=>{
    await click('#menuButton');const before=(await state()).time;await down('KeyW');await sleep(120);await up('KeyW');assert.equal((await state()).time,before,'Focused menu buttons do not start gameplay');await click('[data-page="main"] [data-page-link="levels"]');
    assert.equal(await evaluate('document.querySelectorAll("#levelChoices button").length'),6);
    assert.equal(await evaluate('document.querySelector("[data-level=\\"6\\"]").disabled'),true);
    await click('[data-page="levels"] [data-page-link="main"]');await click('[data-page-link="settings"]');
    assert.equal(await evaluate('document.querySelector("[data-page=settings]").hidden'),false);
    await click('[data-page="settings"] [data-page-link="main"]');
  });
  for(let level=1;level<=6;level++){
    await check(`Step 4 campaign level ${level}: menu navigation, objective, boss and stage clear`,async()=>{
      if(level===1){await evaluate('shadowBean.edition.showPage("main")');await click('#startCampaign');}
      else await click('#nextStage');
      await reachBoss();await freezeCombat();const current=await state();assert.equal(current.mode,'campaign');assert.equal(current.stage,level);assert.ok(current.boss.hp>=400);assert.equal(current.players.length,1);
      assert.equal(await evaluate('document.getElementById("objective").hidden'),false);assert.equal(await evaluate('document.getElementById("bossHUD").hidden'),false);
      assert.ok(current.hazards.length>=2);assert.equal(current.map,level===5?'ocean':'warehouse');
      if([2,3,4,5].includes(level))assert.equal(current.boss.vehicle,true);
      if(level===3)assert.ok(current.enemies.some(e=>e.hp===220),'Fortress armored squad');
      if(level===4)assert.ok(await evaluate('__smoke.enemies.slice(0,5).filter(e=>e.sniper).length===2'),'Two elevated sniper nests');
      if(level===6){
        const phases=await evaluate(`(()=>{const s=__smoke,b=s.boss,e=b.entity,phases=[];for(let n=0;n<2;n++){s.hitEnemy(e,99999,0,0);s.updateBoss(0);phases.push({phase:b.phase,alive:!e.dead,enemies:s.enemies.length});s.updateBoss(.6);}return phases;})()`);
        assert.deepEqual(phases.map(p=>p.phase),[2,3]);assert.ok(phases.every(p=>p.alive));assert.ok(phases[1].enemies>phases[0].enemies,'Reinforcement waves spawn at phase transitions');
      }
      const before=(await state()).progress.beans;
      await evaluate(`(()=>{const s=__smoke;if(s.boss.vehicle){for(let i=0;i<3;i++){s.damageVehicle(s.boss.entity,99999);s.updateBoss(0);s.updateBoss(.6);}}else if(s.boss.phase<3){for(let i=0;i<2;i++){s.hitEnemy(s.boss.entity,99999,0,0);s.updateBoss(0);s.updateBoss(.6);}}for(const v of s.vehicles)if(v.driver==='enemy')s.damageVehicle(v,99999);for(let pass=0;pass<100;pass++){s.updateSpawnQueue(.35);for(const e of s.enemies)s.hitEnemy(e,99999,0,0,4);if(!s.livingMissionEnemies().length)break;}s.updateBoss(0);})()`);
      const cleared=await state();assert.equal(cleared.stageCleared,true);assert.equal(cleared.paused,true);assert.ok(cleared.progress.beans>before);assert.equal(cleared.progress.unlocked,Math.min(6,level+1));
      assert.equal(await evaluate('document.querySelector("[data-page=clear]").hidden'),false);
      if(level===1){await click('[data-page="clear"] [data-page-link="shop"]');await click('#shopBack');assert.equal(await evaluate('document.querySelector("[data-page=clear]").hidden'),false,'Shop returns to stage clear');}
    });
  }
  await check('Step 4: explosive barrels take bullets, chain-react and damage actors and hulls',async()=>{
    await evaluate('shadowBean.edition.startStage(1)');await freezeCombat();
    const result=await evaluate(`(()=>{const s=__smoke;for(const h of s.hazards){h.active=false;h.root.visible=false;}const a=s.spawnHazard('barrel',0,0),b=s.spawnHazard('barrel',2,0),e=s.enemies.find(e=>!e.inVehicle);e.root.position.set(3,0,1);const v=s.vehicles.find(v=>v.type==='car'&&!v.driver);v.root.position.set(0,0,-2);const before=v.hp;s.player.root.position.set(0,0,2);s.player.invulnerable=s.player.spawnProtection=0;s.player.yaw=Math.PI;s.player.root.rotation.y=Math.PI;s.emitBullet(s.player);s.updateBullets(.03);return {a:a.active,b:b.active,enemyHP:e.hp,playerHP:s.player.hp,hull:v.hp,before,shots:s.bullets.filter(b=>b.active).map(b=>({x:b.x,z:b.z,dx:b.dx,dz:b.dz}))};})()`);
    assert.equal(result.a,false,JSON.stringify(result));assert.equal(result.b,false,JSON.stringify(result));assert.ok(result.enemyHP<100);assert.ok(result.playerHP<150);assert.ok(result.hull<result.before);
  });
  await check('Step 4: kick and vehicle impacts detonate red barrels',async()=>{
    await evaluate('shadowBean.edition.startStage(1)');await freezeCombat();
    const result=await evaluate(`(()=>{const s=__smoke;s.player.root.position.set(0,0,0);s.player.yaw=0;const h=s.spawnHazard('barrel',0,2);window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyF',key:'f'}));s.updatePlayer(.141);const kick=!h.active;const b=s.spawnHazard('barrel',20,20),v=s.vehicles.find(v=>v.type==='tank'&&!v.driver);v.root.position.set(20,0,20);v.speed=5;s.updateHazards(0);return {kick,vehicle:!b.active};})()`);
    assert.deepEqual(result,{kick:true,vehicle:true});
  });
  await check('Step 4: laser grids cycle 2.5s ON/OFF and inflict damage with knockback',async()=>{
    await evaluate('shadowBean.edition.startStage(3)');await freezeCombat();
    const r=await evaluate(`(()=>{const s=__smoke,h=s.hazards.find(h=>h.type==='laser');s.player.root.position.set(h.x,0,h.z);s.player.invulnerable=s.player.spawnProtection=0;h.phase=0;s.updateHazards(0);const hp=s.player.hp,knock=s.player.knockZ,on=h.on;h.phase=2.5;s.player.invulnerable=0;s.updateHazards(0);return {hp,knock,on,off:!h.on,hpOff:s.player.hp};})()`);
    assert.equal(r.on,true);assert.ok(r.hp<150);assert.ok(Math.abs(r.knock)>0);assert.equal(r.off,true);assert.equal(r.hpOff,r.hp);
  });
  await check('Step 4: spike plates warn for 0.8s before extending and hurting the player',async()=>{
    await evaluate('shadowBean.edition.startStage(1)');await freezeCombat();
    const r=await evaluate(`(()=>{const s=__smoke,h=s.hazards.find(h=>h.type==='spike');s.player.root.position.set(h.x,0,h.z);s.player.invulnerable=s.player.spawnProtection=0;h.phase=2;s.updateHazards(0);const before=s.player.hp,retracted=h.spikes.scale.y<.01;s.updateHazards(.79);const warned=s.player.hp===before;s.updateHazards(.02);return {retracted,warned,extended:h.spikes.scale.y===1,hp:s.player.hp};})()`);
    assert.equal(r.retracted,true);assert.equal(r.warned,true);assert.equal(r.extended,true);assert.ok(r.hp<150);
  });
  await check('Step 4: rotating sentry scanner fires a burst and is destructible by gunfire',async()=>{
    await evaluate('shadowBean.edition.startStage(3)');await freezeCombat();
    const r=await evaluate(`(()=>{const s=__smoke,h=s.spawnHazard('turret',10,10);s.player.root.position.set(10,0,15);h.cooldown=0;s.updateHazards(.01);const scanner=h.scanner.visible,burst=h.burst,fired=s.bullets.some(b=>b.active&&b.enemy&&b.damage===14);s.player.invulnerable=0;s.updateBullets(.25);const hp=s.player.hp;s.player.invulnerable=999;s.player.yaw=Math.PI;s.player.root.rotation.y=Math.PI;s.player.weapon=3;s.emitBullet(s.player);s.updateBullets(.08);return {scanner,burst,fired,hp,destroyed:!h.active};})()`);
    assert.equal(r.scanner,true);assert.equal(r.burst,2);assert.equal(r.fired,true);assert.ok(r.hp<150);assert.equal(r.destroyed,true);
  });
  await check('Step 4: Crimson Ocean mines detonate from projectiles',async()=>{
    await evaluate('shadowBean.edition.startStage(5)');await freezeCombat();
    const r=await evaluate(`(()=>{const s=__smoke,m=s.seaMines[0];s.player.root.position.set(m.x,0,m.z+4);s.player.yaw=Math.PI;s.player.root.rotation.y=Math.PI;s.player.weapon=0;s.emitBullet(s.player);s.updateBullets(.12);return !m.active;})()`);assert.equal(r,true);
  });
  await check('Step 4: all four upgrade purchases change stats, costs and localStorage',async()=>{
    await evaluate('shadowBean.edition.startTraining();__smoke.awardBeans(5000);shadowBean.edition.showPage("shop")');
    const before=(await state()).progress.beans;
    for(const key of ['armor','core','weapon','chassis'])await click(`[data-buy="${key}"]`);
    const r=await evaluate(`(()=>{const s=__smoke;s.player.invulnerable=999;s.player.weapon=0;s.player.root.position.set(0,0,0);s.player.yaw=0;s.player.root.rotation.y=0;s.emitBullet(s.player);const b=s.bullets.find(b=>b.active&&!b.enemy);s.player.magazines[0]=1;return {hp:s.player.maxHp,capacity:s.beanCapacity(),damage:b.damage,hull:s.vehicles.find(v=>v.type==='car').maxHp,tiers:s.progress.tiers,beans:s.progress.beans,saved:JSON.parse(localStorage.getItem('shadow-bean-step4'))};})()`);
    assert.equal(r.hp,175);assert.equal(r.capacity,120);assert.ok(Math.abs(r.damage-34*1.15)<1e-6);assert.equal(r.hull,400);assert.deepEqual(r.tiers,{armor:1,core:1,weapon:1,chassis:1});assert.equal(r.beans,before-135);assert.deepEqual(r.saved.tiers,r.tiers);
    await click('#shopBack');await evaluate('shadowBean.edition.startTraining();__smoke.player.magazines[0]=1');await press('KeyR');const reloading=await evaluate('__smoke.player.reload');assert.ok(reloading>0&&reloading<.9/1.15+.01,'Reload is faster');
  });
  await check('Step 4: upgraded currency, tiers and all unlocked levels survive reload',async()=>{
    const before=(await state()).progress;await cdp('Page.reload');await until(()=>evaluate('window.shadowBeanReady===true'),'saved page reload');
    const after=await state();assert.deepEqual(after.progress,before);assert.equal(after.player.maxHp,175);assert.equal(after.progress.unlocked,6);
    await click('[data-page="main"] [data-page-link="levels"]');assert.equal(await evaluate('document.querySelectorAll("#levelChoices button:disabled").length'),0);await click('[data-level="4"]');assert.equal((await state()).stage,4);await freezeCombat();
  });
  await check('Step 4: local Co-Op initializes two Beans with shared purchased upgrades',async()=>{
    await click('#menuButton');await click('#startCoop');await freezeCombat();const s=await state();assert.equal(s.mode,'coop');assert.equal(s.players.length,2);assert.ok(s.players.every(p=>p.active&&p.maxHp===175));assert.equal(s.stage,1);assert.equal(await evaluate('document.getElementById("p2HUD").hidden'),false);
  });
  await check('Step 4: split keyboard moves P2 independently and supports aim, fire, roll and kick',async()=>{
    await freezeCombat();const initial=await state();assert.equal(initial.mode,'coop','Co-op startup must complete before P2 input');assert.equal(initial.players.length,2,'Co-op exposes both initialized player positions');await press('ArrowRight',.23);const moved=await state();assert.ok(moved.players[1].x>initial.players[1].x+.4);assert.ok(Math.abs(moved.players[0].x-initial.players[0].x)<.1,'P1 does not receive P2 arrows');
    await down('KeyL');await press('Enter',.05);await up('KeyL');assert.ok(await evaluate('__smoke.bullets.some(b=>b.ownerActor===__smoke.player2&&!b.enemy)'),'P2 owns its gunfire');
    await press('ShiftRight');assert.ok(await evaluate('__smoke.player2.rollTimer>0'));await advance(.5);await press('KeyP');assert.ok(await evaluate('__smoke.player2.kickTimer>0'));
    await press('BracketRight');assert.equal((await state()).players[1].weapon,1);
  });
  await check('Step 4: P2 enters, drives, fires and exits a ride without changing P1 ownership',async()=>{
    await evaluate('shadowBean.edition.startStage(1,true)');await freezeCombat();
    await evaluate(`(()=>{const s=__smoke,v=s.vehicles.find(v=>v.map==='warehouse'&&v.type==='car'&&!v.driver);v.root.position.set(0,0,60);s.player2.root.position.set(1.2,0,60);window.__p2Ride=v;})()`);
    await press('KeyO');assert.equal((await state()).players[1].vehicle,'car',await evaluate('JSON.stringify({p:__smoke.player2.root.position.toArray(),v:__p2Ride.root.position.toArray(),near:__smoke.nearestVehicle()?.type})'));assert.equal((await state()).vehicle,null);await advance(.4);
    const before=await evaluate('__p2Ride.root.position.z');await press('ArrowUp',.3);assert.ok(Math.abs(await evaluate('__p2Ride.root.position.z')-before)>.1);await evaluate('for(const b of __smoke.bullets){b.ownerActor=null;b.ownerVehicle=null;}window.__p2ShotsBefore=__smoke.mission.run.shots;__p2Ride.fireCooldown=0;__p2Ride.yaw=Math.PI;__smoke.player2.fireCooldown=0');await press('Slash',.25);assert.ok(await evaluate('__smoke.mission.run.shots>__p2ShotsBefore&&__smoke.bullets.some(b=>b.ownerActor===__smoke.player2&&b.ownerVehicle===__p2Ride)'),await evaluate(`JSON.stringify({ride:__smoke.player2.vehicle?.type,shooting:__smoke.player2.shooting,fireCooldown:__p2Ride.fireCooldown,bullets:__smoke.bullets.filter(b=>b.active).map(b=>({id:b.ownerId,vehicle:b.ownerVehicle?.type,actor:b.ownerActor?.id}))})`));
    await press('ControlRight');await advance(.4);assert.equal((await state()).players[1].vehicle,null);assert.equal(await evaluate('__smoke.player2.root.visible'),true);
  });
  await check('Step 4: Co-Op damage downs P2, partner revives and distant living P2 is recalled',async()=>{
    await evaluate('shadowBean.edition.startStage(1,true)');await freezeCombat();
    const r=await evaluate(`(()=>{const s=__smoke;s.player2.spawnProtection=s.player2.invulnerable=0;s.damageActor(s.player2,999,1,0);const down=s.player2.hp===0,over=shadowBean.state.gameOver;s.player1.root.position.copy(s.player2.root.position).add(new s.THREE.Vector3(1,0,0));s.updateLocalPlayers(2.51);const back=s.player2.hp===Math.ceil(s.player2.maxHp*.5);s.player1.root.position.set(-20,0,-20);s.player2.root.position.set(25,0,25);s.updateLocalPlayers(.01);return {down,over,back,distance:s.player1.root.position.distanceTo(s.player2.root.position)};})()`);
    assert.equal(r.down,true);assert.equal(r.over,false);assert.equal(r.back,true);assert.ok(r.distance<6);
  });
  await check('Step 4: Co-Op bullets spare the partner, enemy shots hit P2 and both down ends the mission',async()=>{
    await evaluate('shadowBean.edition.startStage(1,true)');await freezeCombat();
    const r=await evaluate(`(()=>{const s=__smoke;s.player1.root.position.set(0,0,0);s.player2.root.position.set(0,0,4);s.player1.yaw=0;s.player1.root.rotation.y=0;s.player2.invulnerable=0;s.emitBullet(s.player1);s.updateBullets(.1);const friendly=s.player2.hp;s.player2.invulnerable=0;const e=s.enemies.find(e=>!e.inVehicle);e.root.position.set(0,0,8);e.yaw=Math.PI;e.root.rotation.y=Math.PI;s.emitBullet(e,true);s.updateBullets(.5);const hostile=s.player2.hp;for(const p of s.activePlayers()){p.spawnProtection=p.invulnerable=0;s.damageActor(p,999,0,1);}return {friendly,hostile,max:s.player2.maxHp,over:shadowBean.state.gameOver};})()`);
    assert.equal(r.friendly,r.max);assert.ok(r.hostile<r.max);assert.equal(r.over,true);assert.equal(await evaluate('document.getElementById("matchTitle").textContent'),'SQUAD ELIMINATED');
  });
  await check('Step 4: smart camera frames both players and expands with separation',async()=>{
    const r=await evaluate(`(()=>{const s=__smoke,a=s.player1.root.position,b=s.player2.root.position;a.set(-10,0,0);b.set(10,0,0);const t=a.clone();s.localCamera(t,1);return {x:t.x,z:t.z,height:s.cameraOffset.y};})()`);assert.ok(Math.abs(r.x)<.01&&Math.abs(r.z)<.01);assert.ok(r.height>35);
  });
  await check('Step 4: Gamepad API assigns a connected controller to P2 automatically',async()=>{
    const r=await evaluate(`(()=>{const s=__smoke,original=navigator.getGamepads;Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[{connected:true,index:0,axes:[1,0,0,-1],buttons:Array.from({length:16},()=>({pressed:false}))}]});s.pollGamepads();const moving=s.player2.controls.has('KeyD')||s.player2.padKeys.has('KeyD'),aim=s.player2.aim.z<s.player2.root.position.z;Object.defineProperty(navigator,'getGamepads',{configurable:true,value:original.bind(navigator)});s.player2.controls.clear();return {moving,aim};})()`);assert.deepEqual(r,{moving:true,aim:true});
  });
  for(const arena of ['warehouse','ocean','chaos'])await check(`Step 4: Bean Brawl initializes both players in ${arena} arena with weapon and vehicle spawns`,async()=>{
    await evaluate('shadowBean.edition.showPage("main")');await click('[data-page-link="arenas"]');await click(`[data-arena="${arena}"]`);await freezeCombat();const s=await state();assert.equal(s.mode,'pvp');assert.equal(s.arena,arena);assert.equal(s.players.length,2);assert.ok(s.players.every(p=>p.active));assert.equal(await evaluate('__smoke.weaponSpawns.length'),4);assert.ok(s.vehicles.some(v=>v.visible&&!v.driver&&!v.destroyed));assert.ok(s.enemies.every(e=>e.dead));
  });
  await check('Step 4: PvP bullets hurt the opponent, respawns work and first-to-five wins',async()=>{
    await evaluate('shadowBean.edition.startPvp("warehouse")');await freezeCombat();
    const r=await evaluate(`(()=>{const s=__smoke;s.player1.root.position.set(0,0,0);s.player1.yaw=0;s.player1.root.rotation.y=0;s.player2.root.position.set(0,0,4);s.player2.spawnProtection=s.player2.invulnerable=0;s.emitBullet(s.player1);s.updateBullets(.1);return {hp:s.player2.hp,max:s.player2.maxHp};})()`);assert.ok(r.hp<r.max);
    await evaluate(`(()=>{const s=__smoke;for(let i=0;i<5;i++){s.player2.hp=s.player2.maxHp;s.player2.spawnProtection=s.player2.invulnerable=0;s.damageActor(s.player2,999,0,1,s.player1);if(i<4)s.updateLocalPlayers(2);}})()`);
    assert.deepEqual(await evaluate('__smoke.pvpScore'),[5,0]);assert.equal((await state()).gameOver,true);assert.equal(await evaluate('document.getElementById("matchTitle").textContent'),'PLAYER 1 WINS');await click('#matchReplay');assert.deepEqual(await evaluate('__smoke.pvpScore'),[0,0]);
  });
  await check('Step 4: Insane difficulty makes one unprotected hit lethal',async()=>{
    await evaluate('shadowBean.edition.startTraining()');await freezeCombat();for(let n=0;(await state()).difficulty!=='Insane (1-Hit)'&&n<4;n++)await click('#difficultyButton');
    await evaluate('__smoke.player.invulnerable=__smoke.player.spawnProtection=0;__smoke.hurtPlayer(1,1,0)');assert.equal((await state()).player.hp,0);assert.equal((await state()).gameOver,true);await click('#gameOver');
    for(let n=0;(await state()).difficulty!=='Action'&&n<4;n++)await click('#difficultyButton');
  });
  await check('Step 4: upgrade tiers cap at five and unavailable storage preserves session progress',async()=>{
    await evaluate('shadowBean.edition.startTraining();__smoke.awardBeans(5000);shadowBean.edition.showPage("shop")');
    for(let n=1;n<5;n++)await click('[data-buy="armor"]');assert.equal(await evaluate('document.querySelector("[data-buy=armor]").disabled'),true);const before=(await state()).progress.beans;assert.equal(await evaluate('shadowBean.edition.buyUpgrade("armor")'),false);assert.equal((await state()).progress.beans,before);assert.equal((await state()).player.maxHp,275);
    const r=await evaluate(`(()=>{const old=Storage.prototype.setItem,before=__smoke.progress.beans;try{Storage.prototype.setItem=()=>{throw Error('blocked storage');};__smoke.awardBeans(1);return {beans:__smoke.progress.beans,before,status:document.getElementById('saveStatus').textContent};}finally{Storage.prototype.setItem=old;__smoke.awardBeans(1);}})()`);assert.equal(r.beans,r.before+1);assert.match(r.status,/unavailable/);
  });
  await check('Wireless lobby offers same-device, WebRTC and LAN selection',async()=>{
    await evaluate('shadowBean.edition.showPage("main")');await click('#openLobby');assert.equal(await evaluate('document.querySelector("[data-page=lobby]").hidden'),false);assert.deepEqual(await evaluate('[...document.querySelector("#lobbyConnection").options].map(o=>o.value)'),['local','rtc','lan']);assert.equal(await evaluate('document.querySelector("#lobbyStart").disabled'),false);await click('#lobbyStart');assert.equal((await state()).mode,'coop');
  });
  await check('Iteration 5A: control and camera settings update layout and persist locally',async()=>{
    await evaluate('shadowBean.edition.startTraining("warehouse");shadowBean.edition.showPage("settings")');
    const result=await evaluate(`(()=>{const s=__smoke;s.setControlSetting('buttonSize','large');s.setControlSetting('buttonOpacity',35);s.setControlSetting('stickDeadZone',30);s.setControlSetting('aimAssist','off');s.setControlSetting('cameraShake','high');document.body.classList.add('touch-ui');document.body.classList.remove('controls-hidden');const saved=JSON.parse(localStorage.getItem('shadow-bean-step4'));const stick=document.getElementById('touchStick').getBoundingClientRect(),fire=document.querySelector('[data-touch=fire]').getBoundingClientRect();return {controls:saved.controls,scale:getComputedStyle(document.documentElement).getPropertyValue('--touch-scale').trim(),opacity:getComputedStyle(document.documentElement).getPropertyValue('--touch-opacity').trim(),stick:stick.width,fire:fire.width,aim:document.documentElement.dataset.aimAssist,shake:document.documentElement.dataset.cameraShake};})()`);
    assert.deepEqual(result.controls,{buttonSize:'large',buttonOpacity:.35,stickDeadZone:.3,aimAssist:false,haptics:true,cameraShake:'high',buttonLabels:'labels',movementControl:'analog',cameraFraming:'close',leftThumbOffset:0,rightThumbOffset:0});assert.equal(result.scale,'1.22');assert.equal(result.opacity,'0.35');assert.equal(result.aim,'off');assert.equal(result.shake,'high');assert.ok(result.stick>136&&result.fire>64,'Large preset changes touch layout');
    const defaults=await evaluate('shadowBean.edition.resetControlDefaults()');assert.deepEqual(defaults,{buttonSize:'medium',buttonOpacity:.85,stickDeadZone:.12,aimAssist:true,haptics:true,cameraShake:'normal',buttonLabels:'labels',movementControl:'analog',cameraFraming:'close',leftThumbOffset:0,rightThumbOffset:0});assert.deepEqual((await state()).progress.controls,defaults);
  });
  await check('Iteration 5A: enemies expose perception transitions, cones and three archetypes',async()=>{
    await evaluate('shadowBean.edition.startTraining("warehouse")');
    const result=await evaluate(`(()=>{const s=__smoke,e=s.enemies.find(e=>!e.inVehicle),cover=s.obstacles.splice(0);try{s.player.root.position.set(0,0,0);s.player.lastShot=-99;e.dead=false;e.disarmed=0;e.root.position.set(0,0,-8);e.yaw=e.fov*.75;e.root.rotation.y=e.yaw;e.alert=0;e.aiState='PATROL';e.suspicion=0;e.cooldown=999;e.windup=0;s.updateEnemy(e,.02);const suspicious=e.aiState;e.yaw=0;e.root.rotation.y=0;s.updateEnemy(e,.02);const attack=e.aiState;return {suspicious,attack,archetypes:[...new Set(s.enemies.slice(0,5).map(x=>x.archetype))].sort(),cones:s.enemies.slice(0,5).every(x=>x.visionCone&&x.visionCone.visible)};}finally{s.obstacles.push(...cover);}})()`);
    assert.equal(result.suspicious,'SUSPICIOUS',JSON.stringify(result));assert.equal(result.attack,'ATTACK');assert.deepEqual(result.archetypes,['gunner','rusher','sniper']);assert.equal(result.cones,true);
  });
  await check('Iteration 5A: boss pattern controller telegraphs, attacks and recovers',async()=>{
    await evaluate('shadowBean.edition.startStage(6)');await reachBoss(false);await click('#pauseButton');await freezeCombat();
    const result=await evaluate(`(()=>{const s=__smoke,c=s.boss.controller,cycles=[],intro={phase:c.phase,invulnerable:c.invulnerable};s.updateBoss(c.timer);for(let i=0;i<4;i++){const phases=[c.phase],pattern=c.pattern,invulnerable=c.invulnerable;s.updateCampaignHUD();const warning=document.getElementById('bossBannerText').textContent;s.updateBoss(c.timer);phases.push(c.phase);s.updateBoss(c.timer);phases.push(c.phase);s.updateCampaignHUD();cycles.push({pattern,phases,invulnerable,banner:document.getElementById('bossBanner').textContent,staggered:document.getElementById('bossBanner').classList.contains('staggered'),warning});s.updateBoss(c.timer);}return {intro,cycles};})()`);
    assert.deepEqual(result.intro,{phase:'INTRO',invulnerable:true});assert.deepEqual(result.cycles.map(c=>c.pattern),['SLAM','BARRAGE','SWEEP','SPIRAL']);
    for(const cycle of result.cycles){assert.deepEqual(cycle.phases,['TELEGRAPH','ATTACK','RECOVERY']);assert.equal(cycle.invulnerable,false);assert.equal(cycle.staggered,true);assert.equal(cycle.warning,`WARNING · ${cycle.pattern}`);assert.match(cycle.banner,/BOSS STAGGERED/);assert.match(cycle.banner,/OVERHEATED/);}
    const timing=await evaluate(`(()=>{const s=__smoke,run=steps=>{shadowBean.edition.startStage(6);prepareBoss();for(const dt of steps)s.updateBoss(dt);const c=s.boss.controller;return {phase:c.phase,timer:c.timer,pattern:c.pattern,count:c.attackCount,invulnerable:c.invulnerable};};const large=run([6.75]),small=run(Array(675).fill(.01));return {large,small};})()`);
    assert.equal(timing.large.phase,'TELEGRAPH');assert.equal(timing.large.pattern,'BARRAGE');assert.equal(timing.large.count,1);assert.equal(timing.large.invulnerable,false);assert.ok(Math.abs(timing.large.timer-.8)<1e-9);assert.ok(Math.abs(timing.large.timer-timing.small.timer)<1e-9);assert.deepEqual({...timing.large,timer:0},{...timing.small,timer:0});
    const finishing=await evaluate(`(()=>{const s=__smoke;s.boss.entity.dead=true;s.updateBoss(.02);const phase=s.boss.controller.phase;s.updateBoss(s.boss.controller.timer);return {phase,done:s.boss.finishingDone,title:document.getElementById('clearTitle').textContent};})()`);
    assert.deepEqual(finishing,{phase:'FINISHING',done:true,title:'CAMPAIGN COMPLETE'});
  });
  await runIteration5BTests();
  await check('Step 4: Settings resets persisted Golden Beans, upgrades and level unlocks',async()=>{
    await evaluate('shadowBean.edition.showPage("settings")');await click('#resetProgress');const p=(await state()).progress;assert.deepEqual(p,{beans:0,unlocked:1,tiers:{armor:0,core:0,weapon:0,chassis:0},controls:{buttonSize:'medium',buttonOpacity:.85,stickDeadZone:.12,aimAssist:true,haptics:true,cameraShake:'normal',buttonLabels:'labels',movementControl:'analog',cameraFraming:'close',leftThumbOffset:0,rightThumbOffset:0},records:{},survivalBestWave:0,survivalBestScore:0});assert.equal((await state()).player.maxHp,150);assert.deepEqual(await evaluate('JSON.parse(localStorage.getItem("shadow-bean-step4"))'),p);
  });
}
