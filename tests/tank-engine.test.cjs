const test = require('node:test');
const assert = require('node:assert/strict');
const {World} = require('../assets/js/tank-engine.js');
function bullet(x,y,dy,enemy){return {x,y,dx:0,dy,enemy,r:3,dead:false};}
function clear(world){world.grid=world.grid.map(row=>row.map(()=>0));}
function enemy(world){const e={x:80,y:80,r:12,dir:2,cooldown:10,turn:10,hp:1,speed:0};world.enemies=[e];return e;}

test('seeded simulation is reproducible and never spawns overlapping tanks',()=>{
 const a=new World(42),b=new World(42);
 for(let i=0;i<1200;i++){const c={dir:i%4,fire:i%5===0};a.step(1/60,c);b.step(1/60,c);}
 assert.equal(JSON.stringify(a),JSON.stringify(b));
 const w=new World(9);w.spawn();w.spawn();w.spawn();assert.equal(w.enemies.length,3);assert.equal(w.spawn(),false);
});
test('walls stop movement and bullets break brick but not steel',()=>{
 const w=new World(1);w.player.x=80;w.player.y=112;
 assert.equal(w.move(w.player,1,5),false);assert.equal(w.player.x,80);
 w.bullets=[bullet(48,30,1,false)];w.step(.03,{});assert.equal(w.grid[1][1],0);assert.equal(w.bullets.length,0);
 w.bullets=[bullet(112,62,1,false)];w.step(.03,{});assert.equal(w.grid[2][3],2);assert.equal(w.bullets.length,0);
});
test('player shots score exactly once when destroying an enemy',()=>{
 const w=new World(2);clear(w);enemy(w);w.bullets=[bullet(80,100,-1,false),bullet(80,101,-1,false)];w.step(.08,{});
 assert.equal(w.kills,1);assert.equal(w.score,100);assert.equal(w.enemies.length,0);
});
test('damage consumes a life, respawn shield blocks repeated damage, exhaustion ends game',()=>{
 const w=new World(3);clear(w);w.player.shield=0;
 w.bullets=[bullet(144,380,1,true)];w.step(.08,{});assert.equal(w.lives,2);assert(w.player.shield>1);
 w.bullets=[bullet(144,380,1,true)];w.step(.08,{});assert.equal(w.lives,2);
 w.lives=1;w.player.shield=0;w.bullets=[bullet(144,380,1,true)];w.step(.08,{});assert.equal(w.state,'lost');assert.equal(w.reason,'OUT OF LIVES');
});
test('base destruction ends the game; friendly shots cannot destroy it',()=>{
 const w=new World(4);w.bullets=[bullet(208,386,1,false)];w.step(.03,{});assert.equal(w.state,'playing');
 w.bullets=[bullet(208,386,1,true)];w.step(.03,{});assert.equal(w.state,'lost');assert.equal(w.reason,'BASE DESTROYED');
});
test('clearing the final enemy wins, and restart restores the level',()=>{
 const w=new World(5);clear(w);enemy(w);w.kills=17;w.spawned=18;w.bullets=[bullet(80,100,-1,false)];w.step(.08,{});assert.equal(w.state,'won');
 w.reset();assert.equal(w.state,'playing');assert.equal(w.kills,0);assert.equal(w.lives,3);assert.equal(w.grid[1][1],1);
});
test('paused simulation freezes; projectiles expire outside battlefield',()=>{
 const w=new World(6);w.state='paused';const before=JSON.stringify(w);w.step(.1,{dir:0,fire:true});assert.equal(JSON.stringify(w),before);
 w.state='playing';w.bullets=[bullet(16,1,-1,false)];w.step(.03,{});assert.equal(w.bullets.length,0);
});

function advance(w,seconds,controls={}) {
  for(let i=0;i<Math.round(seconds*60);i++)w.step(1/60,controls);
}
test('a near miss turns into a narrow lane without crossing adjacent walls',()=>{
  const w=new World(7);
  Object.assign(w.player,{x:89,y:144});
  advance(w,.35,{dir:0});
  assert(w.player.y<126);
  assert(Math.abs(w.player.x-80)<=4.01);
  assert.equal(w.blocked(w.player.x,w.player.y,w.player),false);
});
test('EMP removes hostile rounds only, stops the clock for enemies and recharges on kills',()=>{
  const w=new World(10);
  w.spawn();
  const e=w.enemies[0],before=[e.x,e.y,e.cooldown,w.spawnTimer];
  w.bullets=[bullet(16,400,-1,false),bullet(208,386,1,true)];
  assert(w.pulse());assert.equal(w.pulse(),false);
  assert.equal(w.bullets.length,1);assert.equal(w.bullets[0].enemy,false);
  advance(w,.5,{dir:0});
  assert.deepEqual([e.x,e.y,e.cooldown,w.spawnTimer],before);
  assert(w.player.y<400);
  w.bullets=[bullet(e.x,e.y,1,false)];
  w.step(.01,{});
  assert.equal(w.kills,1);assert(w.empDelay>9.4&&w.empDelay<9.5);
  w.state='paused';const snapshot=JSON.stringify(w);
  advance(w,3);assert.equal(w.pulse(),false);assert.equal(JSON.stringify(w),snapshot);
  w.state='playing';w.spawnTimer=100;
  advance(w,10);assert(w.pulse());
});
test('kill chains score up to 5x and expire without a new hit',()=>{
  const w=new World(11);clear(w);w.spawnTimer=100;
  function kill(){
    enemy(w);w.bullets=[bullet(80,80,-1,false)];w.step(.01,{});
  }
  kill();kill();assert.equal(w.score,300);assert.equal(w.combo,2);
  advance(w,4.1);assert.equal(w.combo,0);kill();assert.equal(w.score,400);
  w.reset();clear(w);
  for(let i=0;i<6;i++)kill();
  assert.equal(w.combo,5);assert.equal(w.score,2000);
});
test('all sectors can be cleared, choices carry over, and restart clears upgrades',()=>{
  const w=new World(999),maps=new Set();
  w.lives=2;
  assert.equal(w.choose(0),false);
  for(let sector=0;sector<3;sector++){
    maps.add(JSON.stringify(w.grid));
    assert.equal(w.sector,sector);
    assert.equal(w.blocked(w.player.x,w.player.y,w.player),false);
    assert.equal(w.bullets.length,0);
    for(let i=0;i<6;i++){
      assert(w.spawn());const e=w.enemies[0];
      if(w.spawned===18)assert.equal(e.type,'warden');
      w.bullets=Array.from({length:e.hp},()=>bullet(e.x,e.y,1,false));
      w.step(.01,{});
      assert.equal(w.kills,sector*6+i+1);
    }
    if(sector===2)break;
    assert.equal(w.state,'upgrade');assert.equal(w.spawn(),false);
    const snapshot=JSON.stringify(w);
    advance(w,.5,{dir:0,fire:true});assert.equal(w.choose(9),false);assert.equal(w.pulse(),false);
    assert.equal(JSON.stringify(w),snapshot);
    assert(w.choose(sector));assert.equal(w.choose(0),false);
  }
  assert.equal(maps.size,3);assert.deepEqual(w.mods,['fan','guard']);
  assert.equal(w.lives,3);assert.equal(w.state,'won');assert.equal(w.kills,w.total);
  w.reset();assert.deepEqual(w.mods,[]);assert.equal(w.sector,0);assert.equal(w.score,0);assert.equal(w.base.armor,0);
});
test('fan shot spreads, overdrive doubles cadence, railgun penetrates bricks and stops at steel',()=>{
  const w=new World(8);
  w.mods=['fan'];w.fire(w.player,false);
  assert.deepEqual(w.bullets.map(b=>Math.sign(b.dx)),[-1,0,1]);
  const cooldown=w.player.cooldown;
  w.mods.push('rapid');w.player.cooldown=0;w.fire(w.player,false);
  assert.equal(w.player.cooldown,cooldown/2);
  w.reset();w.mods=['rail'];Object.assign(w.player,{x:112,y:144});
  advance(w,.18,{fire:true});
  assert.equal(w.grid[3][3],0);assert.equal(w.grid[2][3],2);assert.equal(w.bullets.length,0);
  clear(w);w.player.cooldown=0;w.player.x=80;enemy(w).hp=2;
  advance(w,.2,{fire:true});assert.equal(w.kills,1);
});
test('base warnings require a clear lane and the guard absorbs exactly two shots',()=>{
  const w=new World(9);w.mods=['fan','guard'];w.enter(2);
  assert.equal(w.exposed(208,100,0,1),false);
  clear(w);assert(w.exposed(208,100,0,1));assert(!w.exposed(208,100,0,-1));
  assert(!w.exposed(240,100,0,1));assert(w.exposed(320,400,-1,0));
  w.spawnTimer=100;
  const e=enemy(w);Object.assign(e,{x:208,y:368,speed:38,cooldown:0,travel:0,type:'heavy'});
  w.step(.02,{});assert(e.aim>0);assert.equal(w.bullets.length,0);
  advance(w,1);assert.equal(w.base.armor,1);
  w.bullets=[bullet(208,386,1,true)];w.step(.01,{});assert.equal(w.base.armor,0);assert.equal(w.state,'playing');
  w.bullets=[bullet(208,386,1,true)];w.step(.01,{});assert.equal(w.reason,'BASE DESTROYED');
});
test('Warden waits for the last escort and telegraphs volleys that EMP can interrupt',()=>{
  const w=new World(42);w.enter(2);w.spawned=17;w.kills=16;enemy(w);
  assert.equal(w.spawn(),false);w.enemies=[];w.kills++;w.player.x=208;
  assert(w.spawn());const e=w.enemies[0];
  w.step(.01,{});assert.deepEqual(e.lanes,[176,208,240]);
  const countdown=e.charge;w.pulse();advance(w,1.9);
  assert.equal(e.charge,countdown);assert.equal(w.bullets.length,0);
  advance(w,1.25);assert.equal(e.salvo,1);assert.deepEqual(w.bullets.map(b=>b.x),[176,208,240]);
  e.hp=e.maxHp/2;advance(w,.35);assert.equal(e.lanes.length,5);
});
