/* Seeded arcade simulation. All timers run on the game clock, including the EMP. */
(function(root) {
  'use strict';
  const SIZE = 416, TILE = 32, RADIUS = 12, EMP_DELAY = 12, CHAIN_TIME = 4;
  const dirs = [[0,-1],[1,0],[0,1],[-1,0]];
  const gates = [16,208,400];
  const sectors = [
    {
      name: 'Brickworks',
      units: ['patrol','patrol','scout','patrol','scout','heavy'],
      tiles: [
        '.............',
        '.#.#.#.#.#.#.',
        '.#.=.#.#.=.#.',
        '.#.#.#.#.#.#.',
        '.............',
        '##.##...##.##',
        '...=..=..=...',
        '.............',
        '.##.#...#.##.',
        '.#..#...#..#.',
        '.............',
        '.....###.....',
        '.....#.#.....'
      ]
    },
    {
      name: 'Switchyard',
      units: ['scout','heavy','patrol','scout','heavy','scout'],
      tiles: [
        '.............',
        '..##.....##..',
        '.#...#.#...#.',
        '.=.#.#.#.#.=.',
        '...#.....#...',
        '.#...===...#.',
        '.###.....###.',
        '.....#.#.....',
        '#..=.#.#.=..#',
        '.............',
        '..##..#..##..',
        '.....###.....',
        '.....#.#.....'
      ]
    },
    {
      name: 'Citadel',
      units: ['heavy','scout','heavy','scout','heavy','warden'],
      tiles: [
        '.............',
        '.............',
        '.............',
        '.##..#.#..##.',
        '..=..#.#..=..',
        '....#...#....',
        '#.#...#...#.#',
        '....=...=....',
        '.##..###..##.',
        '.............',
        '..=..#.#..=..',
        '.....###.....',
        '.....#.#.....'
      ]
    }
  ];
  const upgrades = [
    [
      {id:'fan', name:'Fan shot', detail:'Fire three shells in a spread.'},
      {id:'rail', name:'Railgun', detail:'Pierce brick and deal double damage.'}
    ],
    [
      {id:'rapid', name:'Overdrive', detail:'Fire twice as fast.'},
      {id:'guard', name:'Fortify', detail:'Gain a life and block two base hits.'}
    ]
  ];
  const units = {
    patrol: {hp:1, speed:48, points:100},
    scout:  {hp:1, speed:81, points:150},
    heavy:  {hp:2, speed:38, points:200},
    warden: {hp:16, speed:120, points:1000}
  };

  function overlap(a,b) {
    const reach = (a.r || RADIUS) + (b.r || RADIUS);
    return Math.abs(a.x-b.x) < reach && Math.abs(a.y-b.y) < reach;
  }
  function center(n) { return Math.floor(n/TILE)*TILE + TILE/2; }
  function countdown(t,dt) { return Math.max(0,t-dt); }

  function World(seed) {
    this.seed = (seed || 1) >>> 0;
    this.reset();
  }
  World.prototype.random = function() {
    this.seed = (1664525*this.seed+1013904223) >>> 0;
    return this.seed/4294967296;
  };
  World.prototype.reset = function() {
    this.score = this.kills = this.spawned = this.elapsed = 0;
    this.total = sectors.reduce((n,s) => n+s.units.length,0);
    this.lives = 3;
    this.mods = [];
    this.enter(0);
  };
  World.prototype.enter = function(index) {
    const level = sectors[index];
    this.sector = index;
    this.sectorStart = sectors.slice(0,index).reduce((n,s) => n+s.units.length,0);
    this.sectorEnd = this.sectorStart + level.units.length;
    this.grid = level.tiles.map(row => Array.from(row, c => c === '#' ? 1 : c === '=' ? 2 : 0));
    this.player = {x:144,y:400,r:RADIUS,dir:0,cooldown:0,shield:2};
    this.base = {x:208,y:400,r:14,armor:this.mods.includes('guard') ? 2 : 0};
    this.enemies = [];
    this.bullets = [];
    this.effects = [];
    this.combo = this.chainTime = this.empDelay = this.freeze = 0;
    this.spawnTimer = .8;
    this.gate = Math.floor(this.random()*3);
    this.state = 'playing';
    this.reason = '';
  };
  World.prototype.choose = function(index) {
    if (this.state !== 'upgrade' || !upgrades[this.sector][index]) return false;
    const mod = upgrades[this.sector][index];
    this.mods.push(mod.id);
    if (mod.id === 'guard') this.lives++;
    this.enter(this.sector+1);
    return true;
  };
  World.prototype.blocked = function(x,y,tank) {
    const r = tank.r || RADIUS;
    if (x<r || y<r || x>SIZE-r || y>SIZE-r) return true;
    for (let row=Math.floor((y-r+.01)/TILE); row<=Math.floor((y+r-.01)/TILE); row++) {
      for (let col=Math.floor((x-r+.01)/TILE); col<=Math.floor((x+r-.01)/TILE); col++) {
        if (this.grid[row][col]) return true;
      }
    }
    const box = {x,y,r};
    return overlap(box,this.base) || (tank!==this.player && overlap(box,this.player)) ||
      this.enemies.some(t => t!==tank && overlap(box,t));
  };
  World.prototype.move = function(tank,dir,distance) {
    tank.dir = dir;
    const d = dirs[dir], x = tank.x+d[0]*distance, y = tank.y+d[1]*distance;
    if (!this.blocked(x,y,tank)) {
      tank.x = x;
      tank.y = y;
      return true;
    }
    // Guide near misses into a narrow lane, without sliding along a solid wall.
    if (tank === this.player) {
      const axis = d[0] ? 'y' : 'x', delta = center(tank[axis])-tank[axis];
      const cx = d[0] ? x : center(x), cy = d[0] ? center(y) : y;
      if (Math.abs(delta)<=10 && !this.blocked(cx,cy,tank)) {
        const shift = Math.sign(delta)*Math.min(Math.abs(delta),distance);
        if (!this.blocked(tank.x+Math.abs(d[1])*shift,tank.y+Math.abs(d[0])*shift,tank)) {
          tank[axis] += shift;
          return true;
        }
      }
    }
    return false;
  };
  World.prototype.fire = function(tank,enemy) {
    if (tank.cooldown>0) return;
    const [dx,dy] = dirs[tank.dir];
    const fan = !enemy && this.mods.includes('fan'), rail = !enemy && this.mods.includes('rail');
    for (const offset of (fan ? [-.23,0,.23] : [0])) {
      this.bullets.push({
        x:tank.x+dx*14, y:tank.y+dy*14, dx:dx-dy*offset, dy:dy+dx*offset,
        r:3, enemy, rail
      });
    }
    tank.cooldown = enemy ? 1.05+this.random()*.65 : (fan ? .34 : .26)*(this.mods.includes('rapid') ? .5 : 1);
    tank.flash = .08;
  };
  World.prototype.burst = function(x,y,color,label) {
    this.effects.push({x,y,color,label,time:label ? .65 : .28});
  };
  World.prototype.pulse = function() {
    if (this.state!=='playing' || this.empDelay>0) return false;
    for (const b of this.bullets) if (b.enemy) this.burst(b.x,b.y,'#71f2e1');
    this.bullets = this.bullets.filter(b => !b.enemy);
    this.empDelay = EMP_DELAY;
    this.freeze = 2;
    return true;
  };
  World.prototype.finish = function(state,reason) {
    this.state = state;
    this.reason = reason;
  };
  World.prototype.nextUnit = function() {
    const level = sectors[this.sector];
    return level.units[this.spawned-this.sectorStart];
  };
  World.prototype.spawn = function() {
    const type = this.nextUnit();
    if (!type || (type==='warden' && this.enemies.length)) return false;
    const spec = units[type], boss = type==='warden';
    for (let i=0; i<3; i++) {
      const x = boss ? [208,48,368][i] : gates[(this.gate+i)%3];
      const e = {type,x,y:boss ? 48 : 16,r:boss ? 23 : RADIUS,dir:2,cooldown:.85,
        hp:spec.hp,maxHp:spec.hp,speed:spec.speed,travel:0};
      if (this.blocked(e.x,e.y,e)) continue;
      if (boss) {
        e.target = center(this.player.x);
        e.salvo = 0;
        e.charge = 0;
      }
      this.enemies.push(e);
      this.spawned++;
      this.gate = (this.gate+1+Math.floor(this.random()*2))%3;
      return true;
    }
    return false;
  };

  // Only warn about a direct shot. Intact walls can still absorb a shell.
  World.prototype.exposed = function(x,y,dx,dy) {
    const vx = this.base.x-x, vy = this.base.y-y;
    if (vx*dx+vy*dy<=0 || Math.abs(vx*dy-vy*dx)>=this.base.r+3) return false;
    const tiles = dx ? Math.abs(Math.floor(x/TILE)-Math.floor(this.base.x/TILE))
                     : Math.abs(Math.floor(y/TILE)-Math.floor(this.base.y/TILE));
    for (let i=0; i<tiles; i++) {
      if (this.grid[Math.floor(y/TILE)+dy*i][Math.floor(x/TILE)+dx*i]) return false;
    }
    return true;
  };

  // Choose a lane at intersections. Scouts hunt the player, heavies bulldoze brick.
  World.prototype.steer = function(e) {
    const aim = e.type==='scout' ? this.player : this.base;
    let best = -Infinity, dir = e.dir, siege = false;
    dirs.forEach(([dx,dy],i) => {
      const x = e.x+dx*TILE, y = e.y+dy*TILE;
      const brick = this.grid[Math.floor(y/TILE)]?.[Math.floor(x/TILE)]===1;
      const blocked = this.blocked(x,y,e);
      const aligned = Math.abs((this.player.x-x)*dy-(this.player.y-y)*dx) < this.player.r+3;
      const attack = overlap({x,y},this.base) || (aligned && overlap({x,y},this.player));
      if (blocked && !attack && !(brick && e.type==='heavy')) return;
      let weight = this.random()*3;
      if (i===e.dir) weight += 1;
      if (i===(e.dir+2)%4) weight -= 2;
      if ((aim.x-e.x)*dx+(aim.y-e.y)*dy>0) weight += 1.2;
      if (attack) weight += 5;
      if (weight>best) { best = weight; dir = i; siege = blocked; }
    });
    e.dir = dir;
    e.siege = siege;
    e.travel = TILE;
  };
  World.prototype.drive = function(e,dt) {
    if (!e.speed) return;
    if (e.aim>0) {
      e.aim = countdown(e.aim,dt);
      if (!e.aim) this.fire(e,true);
      return;
    }
    if (e.travel<=0) this.steer(e);
    if (!e.siege) {
      const distance = Math.min(e.travel,e.speed*dt);
      if (this.move(e,e.dir,distance)) {
        e.travel -= distance;
      } else {
        // Return to the last intersection if another vehicle blocks the lane.
        e.dir = (e.dir+2)%4;
        e.travel = TILE-e.travel;
      }
    }
    e.cooldown -= dt;
    if (e.cooldown>0) return;
    if (e.siege) e.travel = 0;
    if (this.exposed(e.x,e.y,...dirs[e.dir])) e.aim = .9;
    else this.fire(e,true);
  };

  // The Warden stops and paints its firing lanes before every volley.
  World.prototype.driveBoss = function(e,dt) {
    if (e.charge>0) {
      e.charge = countdown(e.charge,dt);
      if (e.charge>0) return;
      for (const x of e.lanes) this.bullets.push({x,y:e.y+24,dx:0,dy:1,r:4,enemy:true});
      e.flash = .12;
      e.salvo++;
      const aim = e.salvo%3===2 ? this.base.x : center(this.player.x);
      // Change lanes even if the player camps directly under a gun.
      e.target = Math.abs(aim-e.x)<24 ? aim+(aim<208 ? 32 : -32) : aim;
      e.lanes = null;
      return;
    }
    e.target = Math.min(SIZE-48,Math.max(48,e.target));
    const dx = e.target-e.x, step = Math.sign(dx)*Math.min(Math.abs(dx),e.speed*dt);
    if (step && !this.blocked(e.x+step,e.y,e)) {
      e.x += step;
      return;
    }
    const enraged = e.hp<=e.maxHp/2;
    e.charge = enraged ? .8 : 1.1;
    e.lanes = (enraged ? [-64,-32,0,32,64] : [-32,0,32]).map(d => e.x+d).filter(x => x>=0 && x<SIZE);
  };
  World.prototype.hitEnemy = function(e,b) {
    e.hp = Math.max(0,e.hp-(b.rail ? 2 : 1));
    e.hit = .09;
    if (e.hp) {
      this.burst(b.x,b.y,'#fff4c2');
      return;
    }
    this.kills++;
    if (this.kills===this.total-1) this.spawnTimer = 1.25;
    this.combo = Math.min(this.combo+1,5);
    this.chainTime = CHAIN_TIME;
    this.empDelay = countdown(this.empDelay,2);
    const points = (units[e.type] || units.patrol).points*this.combo;
    this.score += points;
    this.burst(e.x,e.y,'#ff895f','+'+points);
  };
  World.prototype.hitPlayer = function() {
    if (this.player.shield>0) return;
    this.lives--;
    this.combo = this.chainTime = 0;
    this.burst(this.player.x,this.player.y,'#ffcf63');
    if (!this.lives) return this.finish('lost','OUT OF LIVES');
    // Leave the spawn clear even when a scout has reached the back line.
    for (const x of [144,272,80,336,16,400]) {
      if (this.blocked(x,400,this.player)) continue;
      Object.assign(this.player,{x,y:400,dir:0,shield:2,cooldown:0});
      break;
    }
  };
  World.prototype.advance = function(b,dt) {
    const speed = b.enemy ? 172 : b.rail ? 410 : 290;
    b.x += b.dx*speed*dt;
    b.y += b.dy*speed*dt;
    if (b.x<0 || b.y<0 || b.x>=SIZE || b.y>=SIZE) { b.dead = true; return; }
    const col = Math.floor(b.x/TILE), row = Math.floor(b.y/TILE), tile = this.grid[row][col];
    if (tile===1) {
      this.grid[row][col] = 0;
      this.burst(b.x,b.y,'#ca855c');
      if (b.rail) return;
    }
    if (tile) { b.dead = true; return; }
    if (overlap(b,this.base)) {
      b.dead = true;
      if (!b.enemy) return;
      if (this.base.armor>0) {
        this.base.armor--;
        this.burst(this.base.x,this.base.y,'#71f2e1','BLOCK');
      } else {
        this.burst(this.base.x,this.base.y,'#ef8d64');
        this.finish('lost','BASE DESTROYED');
      }
    } else if (b.enemy) {
      if (overlap(b,this.player)) { b.dead = true; this.hitPlayer(); }
    } else {
      const target = this.enemies.find(e => e.hp>0 && overlap(b,e));
      if (target) { b.dead = true; this.hitEnemy(target,b); }
    }
  };
  World.prototype.step = function(dt,controls) {
    dt = Math.max(0,Math.min(.1,dt));
    while (dt>0 && this.state==='playing') {
      const slice = Math.min(dt,1/120);
      this.tick(slice,controls || {});
      dt -= slice;
    }
  };
  World.prototype.tick = function(dt,c) {
    this.elapsed += dt;
    this.empDelay = countdown(this.empDelay,dt);
    this.freeze = countdown(this.freeze,dt);
    this.chainTime = countdown(this.chainTime,dt);
    if (!this.chainTime) this.combo = 0;
    const p = this.player;
    p.cooldown = countdown(p.cooldown,dt);
    p.shield = countdown(p.shield,dt);
    p.flash = countdown(p.flash || 0,dt);
    if (c.dir>=0 && c.dir<4) this.move(p,c.dir,114*dt);
    if (c.fire) this.fire(p,false);
    if (!this.freeze) {
      this.spawnTimer -= dt;
      if (this.spawnTimer<=0 && this.nextUnit() && this.enemies.length<3) {
        this.spawnTimer = this.spawn() ? 1.9-.2*this.sector : .35;
      }
      for (const e of this.enemies) {
        e.flash = countdown(e.flash || 0,dt);
        if (e.type==='warden') this.driveBoss(e,dt);
        else this.drive(e,dt);
      }
    }
    for (const e of this.enemies) e.hit = countdown(e.hit || 0,dt);
    for (const b of this.bullets) {
      if (!b.dead && this.state==='playing') this.advance(b,dt);
    }
    // Opposing shots cancel, allowing a well-timed shot to defend the base.
    for (let i=0; i<this.bullets.length; i++) {
      const a = this.bullets[i];
      for (let j=i+1; j<this.bullets.length && !a.dead; j++) {
        const b = this.bullets[j];
        if (!b.dead && a.enemy!==b.enemy && overlap(a,b)) {
          a.dead = b.dead = true;
          this.burst(a.x,a.y,'#ffe7a9');
        }
      }
    }
    this.enemies = this.enemies.filter(e => e.hp>0);
    this.bullets = this.bullets.filter(b => !b.dead);
    for (const e of this.effects) e.time -= dt;
    this.effects = this.effects.filter(e => e.time>0);
    if (this.state!=='playing') return;
    if (this.kills===this.total) this.finish('won','BASE SECURED');
    else if (this.kills===this.sectorEnd) this.finish('upgrade','SECTOR CLEAR');
  };
  const api = {World,SIZE,TILE,sectors,upgrades,gates,EMP_DELAY,CHAIN_TIME};
  if (typeof module==='object' && module.exports) module.exports = api;
  else root.TankEngine = api;
})(typeof window!=='undefined' ? window : globalThis);
