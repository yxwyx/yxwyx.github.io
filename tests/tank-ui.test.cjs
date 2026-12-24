/* DOM integration checks; canvas and browser dialogs are mocked, not visual QA. */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {JSDOM}=require('jsdom');
const root=path.resolve(__dirname,'..');
const build=process.env.SITE_BUILD_DIR||path.join(root,'_site');
function boot(t,route=''){
  const dom=new JSDOM(fs.readFileSync(path.join(build,'terminal/index.html'),'utf8'),{url:'http://localhost/terminal/'+route,runScripts:'outside-only'});
  t.after(()=>dom.window.close());
  const w=dom.window,d=w.document;let frame,world;
  w.matchMedia=()=>({matches:false});w.HTMLElement.prototype.scrollIntoView=function(){};
  w.HTMLCanvasElement.prototype.getContext=()=>new Proxy({},{get:()=>()=>{},set:()=>true});
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
  w.requestAnimationFrame=f=>{frame=f;return 1;};w.cancelAnimationFrame=()=>{frame=null;};
  w.eval(fs.readFileSync(path.join(root,'assets/js/tank-engine.js'),'utf8'));
  const World=w.TankEngine.World;
  w.TankEngine.World=function(seed){world=new World(seed);return world;};
  for(const name of ['tank-game','portfolio-catalog','terminal-fs','terminal'])w.eval(fs.readFileSync(path.join(root,'assets/js/'+name+'.js'),'utf8'));
  return {w,d,world:()=>world,frame:time=>frame(time),run(value){d.getElementById('command-input').value=value;d.getElementById('command-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));}};
}
test('homepage launches only on request, Escape returns focus, terminal entry and clear toggle choices',t=>{
  const b=boot(t),choices=b.d.getElementById('home-actions'),play=b.d.getElementById('home-play-tank');
  assert.equal(choices.hidden,false);assert.equal(b.d.querySelector('.tank-dialog'),null);
  play.focus();play.click();
  const game=b.d.querySelector('.tank-dialog');assert(game.open);assert.equal(b.world().state,'playing');
  assert(game.querySelector('.tank-overlay').hidden);assert.equal(b.d.activeElement.tagName,'CANVAS');
  b.frame(100);b.w.dispatchEvent(new b.w.Event('blur'));assert.equal(b.world().state,'paused');
  game.dispatchEvent(new b.w.Event('cancel',{cancelable:true}));assert.equal(game.open,false);assert.equal(b.d.activeElement,play);
  assert.equal(b.d.getElementById('transcript').children.length,0);
  b.run('help');assert(choices.hidden);assert.match(b.d.getElementById('transcript').textContent,/Background & teaching/);
  b.run('clear');assert.equal(choices.hidden,false);assert.equal(b.d.getElementById('transcript').children.length,0);
});
test('victory reveals research links, restart and loss remove reward, command launch keeps ready screen',t=>{
  const b=boot(t);b.d.getElementById('home-play-tank').click();const game=b.d.querySelector('.tank-dialog'),reward=game.querySelector('.tank-reward');
  assert(reward.hidden);
  // Isolate the UI transition; deterministic engine tests cover the win mechanics.
  b.world().step=function(){this.state='won';this.reason='SECTOR CLEARED';this.kills=this.total;};b.frame(100);
  assert.equal(reward.hidden,false);assert.match(reward.textContent,/RESEARCH ACCESS GRANTED/);
  assert.deepEqual(Array.from(reward.querySelectorAll('a'),a=>a.getAttribute('href')),['/research.html','/publications.html']);
  game.querySelector('[aria-label="Restart game"]').click();assert(reward.hidden);assert.equal(b.world().state,'playing');
  b.world().step=function(){this.state='lost';this.reason='BASE DESTROYED';};b.frame(200);assert(reward.hidden);
  game.dispatchEvent(new b.w.Event('cancel',{cancelable:true}));b.w.openTankGame();
  assert.equal(b.world().state,'ready');assert.equal(game.querySelector('.tank-overlay').hidden,false);assert(reward.hidden);
  assert.equal(b.d.querySelectorAll('.tank-dialog').length,1);
});
test('deep links bypass the homepage choices',t=>{
  const b=boot(t,'#about');assert(b.d.getElementById('home-actions').hidden);assert(b.d.getElementById('transcript').children.length>0);
});
function key(b,code,type='keydown',repeat=false) {
  b.d.activeElement.dispatchEvent(new b.w.KeyboardEvent(type,{code,repeat,bubbles:true,cancelable:true}));
}
test('keyboard and touch support simultaneous steering, shooting and EMP',t=>{
  const b=boot(t);b.d.getElementById('home-play-tank').click();
  const w=b.world(),game=b.d.querySelector('.tank-dialog'),emp=game.querySelector('.tank-emp');
  b.frame(0);key(b,'KeyW');key(b,'Space');key(b,'Space','keyup');b.frame(50);
  assert(w.player.y<400);assert.equal(w.bullets.length,1);
  key(b,'KeyW','keyup');key(b,'KeyE');b.frame(100);
  assert(emp.disabled);assert(w.freeze>0);assert.match(emp.textContent,/Freeze/);
  key(b,'KeyP');assert.equal(w.state,'paused');
  const remaining=w.freeze;b.frame(9000);assert.equal(w.freeze,remaining);
  key(b,'KeyP');b.frame(9100);assert.equal(w.freeze,remaining);
  game.querySelector('[aria-label="Restart game"]').click();b.frame(9200);
  const fire=game.querySelector('.tank-fire'),up=game.querySelector('.pad-up');
  for(const control of [up,fire]){
    control.setPointerCapture=()=>{};
    control.dispatchEvent(new b.w.Event('pointerdown',{cancelable:true}));
    assert(control.classList.contains('is-held'));
  }
  emp.click();b.frame(9250);
  assert(b.world().freeze>0);assert.equal(b.world().bullets.length,1);assert(b.world().player.y<400);
  up.dispatchEvent(new b.w.Event('pointercancel'));fire.dispatchEvent(new b.w.Event('lostpointercapture'));
  assert.equal(game.querySelector('.is-held'),null);
  const y=b.world().player.y;b.frame(9300);assert.equal(b.world().player.y,y);
});
test('sector transitions freeze controls, support both upgrade inputs and reset cleanly',t=>{
  const b=boot(t);b.d.getElementById('home-play-tank').click();
  const w=b.world(),game=b.d.querySelector('.tank-dialog'),choices=game.querySelector('.tank-choices');
  b.frame(0);key(b,'Space');w.kills=w.spawned=6;b.frame(50);
  assert(!choices.hidden);assert.match(choices.textContent,/Railgun/);
  assert(game.querySelector('.tank-emp').disabled);assert.equal(w.state,'upgrade');
  key(b,'Digit2');assert.equal(w.mods[0],'rail');assert.equal(b.d.activeElement.tagName,'CANVAS');
  b.frame(3000);b.frame(3050);assert.equal(w.bullets.length,0);
  assert.match(game.querySelector('.tank-map').textContent,/Switchyard/);
  w.kills=w.spawned=12;b.frame(3100);
  assert.match(choices.textContent,/Fortify/);choices.lastElementChild.click();
  assert.equal(w.base.armor,2);assert.equal(w.lives,4);
  w.spawned=w.kills=17;w.spawn();b.frame(3200);
  assert.match(game.querySelector('.tank-remaining').textContent,/Warden16 HP/);
  w.score=1700;game.querySelector('[aria-label="Restart game"]').click();
  assert.equal(b.w.localStorage.getItem('yw-tank-best'),'1700');
  assert.equal(b.world().sector,0);assert.equal(b.world().mods.length,0);
  assert.equal(game.querySelector('.tank-remaining strong').textContent,'6 / 6');
});
test('terminal help explains the new controls and the tank link opens the ready screen',async t=>{
  const b=boot(t,'?play=tank');
  await new Promise(resolve=>b.w.setTimeout(resolve,10));
  assert.equal(b.world().state,'ready');
  const game=b.d.querySelector('.tank-dialog');
  assert.match(game.querySelector('.tank-overlay').textContent,/Warden/);
  game.querySelector('[aria-label="Exit tank game"]').click();
  b.run('man tank');assert.match(b.d.getElementById('transcript').textContent,/EMP/);
  b.run('cat ~/games/tank.txt');assert.match(b.d.getElementById('transcript').textContent,/5×/);
});
