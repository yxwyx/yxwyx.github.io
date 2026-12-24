(function() {
  'use strict';
  const {SIZE,TILE,sectors,upgrades,gates,EMP_DELAY,CHAIN_TIME} = TankEngine;
  const moveKeys = {ArrowUp:0,KeyW:0,ArrowRight:1,KeyD:1,ArrowDown:2,KeyS:2,ArrowLeft:3,KeyA:3};
  const keys = new Set(), touch = new Set(), hud = {};
  const gold = '#ffce68', mint = '#76e9ca', red = '#ff786c';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let dialog, canvas, ctx, world, previousFocus, raf, last, best = 0, fireTap = false;
  let overlay, message, detail, startButton, pauseButton, empButton, reward, choices;

  function node(tag,text,cls) {
    const n = document.createElement(tag);
    if (text) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  }
  function button(text,label,action) {
    const b = node('button',text);
    b.type = 'button';
    b.setAttribute('aria-label',label);
    b.addEventListener('click',action);
    return b;
  }
  function resetInput() {
    keys.clear();
    touch.clear();
    fireTap = false;
    dialog.querySelectorAll('[data-control]').forEach(b => b.classList.remove('is-held'));
  }
  function saveBest() {
    if (world.score<=best) return;
    best = world.score;
    try { localStorage.setItem('yw-tank-best',String(best)); } catch (e) {}
  }
  function show(title,description,action) {
    resetInput();
    message.textContent = title;
    detail.textContent = description;
    startButton.textContent = action;
    startButton.hidden = !action;
    choices.hidden = !!action;
    reward.hidden = world.state!=='won';
    overlay.hidden = false;
    pauseButton.disabled = world.state!=='paused';
    empButton.disabled = true;
    if (action) startButton.focus({preventScroll:true});
  }
  function play() {
    resetInput();
    overlay.hidden = reward.hidden = true;
    pauseButton.textContent = 'Pause';
    pauseButton.disabled = false;
    last = null;
    draw();
    canvas.focus({preventScroll:true});
  }
  function start() {
    saveBest();
    world = new TankEngine.World(Date.now());
    play();
  }
  function pause() {
    if (world.state==='playing') {
      world.state = 'paused';
      show('PAUSED','Protect the green beacon. EMP clears enemy fire and freezes tanks for two seconds.','Resume');
      pauseButton.textContent = 'Resume';
    } else if (world.state==='paused') {
      world.state = 'playing';
      play();
    }
  }
  function choose(i) {
    if (world.choose(i)) play();
  }
  function betweenSectors() {
    show('SECTOR 0'+(world.sector+1)+' CLEAR','Choose an upgrade for the rest of this run.','');
    choices.replaceChildren();
    upgrades[world.sector].forEach((upgrade,i) => {
      const b = button('',upgrade.name+'. '+upgrade.detail,() => choose(i));
      b.append(node('kbd',String(i+1)),node('strong',upgrade.name),node('span',upgrade.detail));
      choices.append(b);
    });
    choices.firstChild.focus({preventScroll:true});
  }
  function close() {
    if (!dialog.open) return;
    saveBest();
    dialog.close();
  }
  function hold(b,value) {
    b.type = 'button';
    b.dataset.control = String(value);
    function press() {
      if (world.state!=='playing') return;
      if (value==='fire') fireTap = true;
      touch.add(value);
      b.classList.add('is-held');
    }
    function release() { touch.delete(value); b.classList.remove('is-held'); }
    b.addEventListener('pointerdown',e => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      press();
    });
    for (const event of ['pointerup','pointercancel','lostpointercapture','blur']) b.addEventListener(event,release);
    for (const event of ['keydown','keyup']) b.addEventListener(event,e => {
      if (e.code==='Space' || e.code==='Enter') {
        e.preventDefault();
        e.stopPropagation();
        if (event==='keydown') press(); else release();
      }
    });
  }
  function keydown(e) {
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code==='KeyP') {
      e.preventDefault();
      if (!e.repeat) pause();
    } else if (world.state==='upgrade' && (e.code==='Digit1' || e.code==='Digit2')) {
      e.preventDefault();
      if (!e.repeat) choose(e.code==='Digit1' ? 0 : 1);
    } else if (e.code==='KeyE') {
      e.preventDefault();
      if (!e.repeat) world.pulse();
    } else if (Object.hasOwn(moveKeys,e.code) || e.code==='Space' || e.code==='KeyJ') {
      if (e.target.tagName==='BUTTON' && e.code==='Space' && !e.repeat) return;
      e.preventDefault();
      if (world.state==='playing' && !e.repeat) {
        keys.add(e.code);
        if (e.code==='Space' || e.code==='KeyJ') fireTap = true;
      }
    }
  }
  function build() {
    dialog = node('dialog',null,'tank-dialog');
    dialog.setAttribute('aria-labelledby','tank-title');
    const header = node('header',null,'tank-header');
    const title = node('h2','TANK','tank-title');
    title.id = 'tank-title';
    title.append(node('span','/ BASE DEFENSE'));
    pauseButton = button('Pause','Pause or resume game',pause);
    header.append(title,pauseButton,button('Restart','Restart game',start),button('Esc ×','Exit tank game',close));
    dialog.append(header);

    const board = node('div',null,'tank-console'), stage = node('div',null,'tank-stage');
    canvas = node('canvas');
    canvas.width = canvas.height = SIZE;
    canvas.tabIndex = 0;
    canvas.setAttribute('aria-label','Tank battlefield. Defend the green beacon through three sectors.');
    canvas.setAttribute('aria-describedby','tank-instructions');
    canvas.textContent = 'This game requires a browser with canvas support.';
    ctx = canvas.getContext('2d');
    overlay = node('div',null,'tank-overlay');
    message = node('h3');
    message.setAttribute('role','status');
    detail = node('p');
    startButton = button('Start game','Start or resume tank game',() => world.state==='paused' ? pause() : start());
    choices = node('div',null,'tank-choices');
    reward = node('div',null,'tank-reward');
    reward.append(node('p','RESEARCH ACCESS GRANTED'));
    for (const [name,url] of [['Explore research','/research.html'],['Read papers','/publications.html']]) {
      const a = node('a',name);
      a.href = url;
      reward.append(a);
    }
    overlay.append(message,detail,startButton,choices,reward);
    stage.append(canvas,overlay);
    board.append(stage);

    const stats = node('div',null,'tank-hud');
    for (const [key,label,extra] of [['sector','Sector','map'],['remaining','Hostiles','meter'],
      ['lives','Lives','armor'],['score','Score','combo'],['best','Best'],['mods','Loadout']]) {
      const cell = node('div',null,'tank-'+key);
      hud[key] = node('strong');
      cell.append(node('span',label),hud[key]);
      if (extra) {
        hud[extra] = node('small',null,'tank-'+extra);
        cell.append(hud[extra]);
      }
      stats.append(cell);
    }
    board.append(stats);
    const controls = node('div',null,'tank-controls'), pad = node('div',null,'tank-dpad');
    for (const [name,glyph,dir] of [['up','↑',0],['left','←',3],['down','↓',2],['right','→',1]]) {
      const b = node('button',glyph,'pad-'+name);
      b.setAttribute('aria-label','Move '+name);
      hold(b,dir);
      pad.append(b);
    }
    empButton = button('EMP','EMP — clear enemy fire and freeze tanks for two seconds',() => {
      world.pulse();
      if (world.state==='playing') canvas.focus({preventScroll:true});
    });
    empButton.className = 'tank-emp';
    hud.emp = node('span');
    hud.charge = node('small');
    empButton.append(hud.emp,hud.charge);
    const fire = node('button','FIRE','tank-fire');
    fire.setAttribute('aria-label','Fire tank cannon');
    hold(fire,'fire');
    controls.append(pad,empButton,fire);
    board.append(controls);
    const instructions = node('p',null,'tank-instructions');
    instructions.id = 'tank-instructions';
    instructions.append(node('span','WASD / ↑↓←→ move · Space / J fire · E EMP · P pause'),
      node('span','Defend the beacon · EMP clears shots and freezes tanks'));
    dialog.append(board,instructions);
    document.body.append(dialog);

    dialog.addEventListener('keydown',keydown);
    dialog.addEventListener('keyup',e => keys.delete(e.code));
    dialog.addEventListener('cancel',e => { e.preventDefault(); close(); });
    dialog.addEventListener('close',() => {
      cancelAnimationFrame(raf);
      resetInput();
      document.body.classList.remove('tank-open');
      if (previousFocus && previousFocus.isConnected) previousFocus.focus({preventScroll:true});
    });
    window.addEventListener('blur',() => { if (dialog.open && world.state==='playing') pause(); });
    document.addEventListener('visibilitychange',() => { if (document.hidden && dialog.open && world.state==='playing') pause(); });
  }

  // Keep the battlefield on a 416px pixel grid, independent of CSS zoom.
  function rect(color,x,y,w,h) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x),Math.round(y),w,h);
  }
  function corners(x,y,r,color) {
    for (const dx of [-1,1]) for (const dy of [-1,1]) {
      rect(color,x+r*dx,y+r*dy,-dx*7,-dy*2);
      rect(color,x+r*dx,y+r*dy,-dx*2,-dy*7);
    }
  }
  function tile(kind,x,y) {
    rect('#0b1319',x+1,y+2,31,31);
    if (kind===1) {
      for (let row=0; row<4; row++) {
        const top = y+row*8;
        for (let col=row%2 ? -8 : 0; col<32; col+=16) {
          const left = x+Math.max(0,col)+1, width = col<0 || col>16 ? 7 : 15;
          rect('#713e32',left,top+1,width,7);
          rect((row+x/TILE+y/TILE)%3 ? '#b56144' : '#a9563b',left,top+1,width,5);
          rect('#d4865c',left,top+1,width-2,1);
        }
      }
    } else {
      rect('#435868',x+1,y+1,30,30);
      rect('#8196a5',x+1,y+1,29,27);
      rect('#b7c6ca',x+2,y+2,27,2);
      rect('#576d7b',x+7,y+7,18,17);
      rect('#304452',x+8,y+8,16,14);
      for (let j=0; j<3; j++) rect('#637b87',x+10,y+10+j*4,12,2);
      for (const dx of [4,26]) for (const dy of [4,25]) rect('#243541',x+dx,y+dy,2,2);
    }
  }
  function ground() {
    rect(['#101e24','#131c2c','#211b29'][world.sector],0,0,SIZE,SIZE);
    for (let i=0; i<13; i++) {
      rect('#97dfff0b',i*TILE,0,1,SIZE);
      rect('#97dfff0b',0,i*TILE,SIZE,1);
      for (let j=0; j<13; j++) {
        rect('#82c8dd20',i*TILE-2,j*TILE,5,1);
        rect('#82c8dd20',i*TILE,j*TILE-2,1,5);
        rect('#7bb9b815',i*TILE+(i*5+j*13)%29,j*TILE+(i*17+j*7)%29,2,2);
        if (world.grid[j][i]) tile(world.grid[j][i],i*TILE,j*TILE);
      }
    }
    if (world.nextUnit() && world.spawnTimer<.85 && world.enemies.length<3 && !world.freeze) {
      const boss = world.nextUnit()==='warden';
      if (!boss || !world.enemies.length) {
        const x = boss ? 208 : gates[world.gate], y = boss ? 48 : 16;
        corners(x,y,boss ? 28 : 14,red);
        rect(red,x-2,y-8,4,9);
        rect(red,x-2,y+4,4,4);
      }
    }
    // Four luminous brackets identify the beacon even after its brick cover is gone.
    const danger = world.enemies.some(e => e.aim>0 || e.lanes?.some(x => world.exposed(x,e.y,0,1))) ||
      world.bullets.some(b => b.enemy && world.exposed(b.x,b.y,b.dx,b.dy));
    const base = danger || world.reason==='BASE DESTROYED' ? red : mint;
    if (danger) {
      corners(208,400,19,red);
      rect('#471d21',184,364,48,16);
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffb2a4';
      ctx.fillText('BASE!',208,376);
    }
    corners(208,400,15,base);
    rect('#245e56',197,389,22,22);
    rect('#0c272b',200,392,16,16);
    rect(base,206,394,4,12);
    rect(base,202,398,12,4);
    if (world.base.armor) {
      ctx.strokeStyle = mint;
      ctx.lineWidth = 2;
      ctx.strokeRect(193,385,30,30);
    }
  }
  function tank(t) {
    const player = t===world.player, heavy = t.type==='heavy', scout = t.type==='scout';
    const color = player ? gold : world.freeze ? mint : t.hit ? '#fff' : heavy ? '#bda5ff' : scout ? '#ff9562' : red;
    const dark = player ? '#b17124' : heavy ? '#695094' : '#843f42';
    const x = Math.round(t.x), y = Math.round(t.y);
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(t.dir*Math.PI/2);
    rect('#080e13',-13,-11,26,25);
    for (const side of [-12,6]) {
      rect('#43515a',side,-12,6,24);
      for (let i=-11; i<12; i+=6) rect(color,side+1,i,4,3);
    }
    rect(dark,-7,-9,14,21);
    rect(color,-7,-10,14,18);
    rect('#172329',-6,-6,12,13);
    rect(color,-4,-5,8,9);
    if (scout) {
      rect('#ffe3b4',-3,6,6,2);
      rect('#ffe3b4',-3,10,6,2);
    }
    if (heavy && t.hp===2) rect('#e2dbff',-11,-11,22,4);
    rect(dark,-3,-17,6,14);
    rect(color,-2,-17,4,14);
    rect('#fff1c9',-3,-4,3,3);
    if (t.flash && !reducedMotion.matches) rect('#fff2b5',-3,-20,6,4);
    ctx.restore();
    if (t.aim>0) {
      corners(x,y,15,red);
      ctx.strokeStyle = red;
      ctx.lineWidth = 2;
      ctx.setLineDash([5,8]);
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.lineTo(world.base.x,world.base.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (t.shield>0 || (!player && world.freeze)) corners(x,y,15,player ? '#fff3b9' : mint);
  }
  function warden(e) {
    const x = Math.round(e.x), y = Math.round(e.y);
    const color = world.freeze ? mint : e.hit ? '#ffffff' : red;
    if (e.lanes) {
      for (const lane of e.lanes) {
        rect(color+'22',lane-5,y+22,10,SIZE);
        for (let j=y+24; j<SIZE; j+=14) rect(color,lane-1,j,2,6);
      }
    }
    rect('#111019',x-26,y-22,52,46);
    rect('#733445',x-35,y-10,70,24);
    for (const side of [-24,14]) {
      rect('#4e4d64',x+side,y-21,10,42);
      for (let i=-20; i<=18; i+=7) rect('#aea0b8',x+side+1,y+i,8,4);
    }
    rect(color,x-14,y-18,28,34);
    rect('#361e35',x-11,y-12,22,23);
    for (const side of [-9,1]) rect(color,x+side,y-4,8,4);
    for (const barrel of [-32,0,32]) {
      rect('#251828',x+barrel-5,y+5,10,18);
      rect(color,x+barrel-3,y+6,6,17);
    }
    rect('#341828',x-33,y-31,66,6);
    rect(color,x-32,y-30,e.hp*4,4);
  }
  function effects() {
    for (const b of world.bullets) {
      const c = b.enemy ? red : b.rail ? mint : gold;
      rect(c+'55',b.x-b.dx*6-2,b.y-b.dy*6-2,4,4);
      rect(c,b.x-3,b.y-3,6,6);
      rect(b.enemy ? '#9e2931' : '#fff7d7',b.x-1,b.y-1,3,3);
    }
    if (world.freeze>1.4 && !reducedMotion.matches) {
      ctx.strokeStyle = mint;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(world.player.x,world.player.y,(2-world.freeze)*1000,0,Math.PI*2);
      ctx.stroke();
    }
    for (const e of world.effects) {
      const age = (e.label ? .65 : .28)-e.time;
      if (age<.28 && !reducedMotion.matches) {
        for (let i=0; i<8; i++) {
          const a = i*Math.PI/4;
          rect(e.color,e.x+Math.cos(a)*age*62-2,e.y+Math.sin(a)*age*62-2,4,4);
        }
      }
      if (e.label) {
        const x = Math.max(24,Math.min(392,e.x)), y = Math.max(16,e.y-8-(reducedMotion.matches ? 0 : age*26));
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#090f13';
        ctx.fillText(e.label,x+1,y+1);
        ctx.fillStyle = gold;
        ctx.fillText(e.label,x,y);
      }
    }
  }
  function updateHud() {
    const boss = world.enemies.find(e => e.type==='warden');
    const level = sectors[world.sector], left = world.sectorEnd-world.kills;
    const values = {
      sector:'0'+(world.sector+1)+' / 0'+sectors.length, map:level.name,
      remaining:boss ? boss.hp+' HP' : left+' / '+level.units.length,
      lives:'× '+world.lives, armor:world.base.armor ? 'Base +'+world.base.armor : '',
      score:String(world.score).padStart(5,'0'), best:String(Math.max(best,world.score)).padStart(5,'0'),
      combo:world.combo>1 ? '×'+world.combo : '',
      mods:world.mods.map((id,i) => upgrades[i].find(u => u.id===id).name).join(' + ') || 'Cannon',
      emp:world.freeze ? 'Freeze '+Math.ceil(world.freeze)+'s' : world.empDelay ? Math.ceil(world.empDelay)+'s' : 'Ready'
    };
    const label = hud.remaining.previousSibling;
    const enemy = boss ? 'Warden' : 'Hostiles';
    if (label.textContent!==enemy) label.textContent = enemy;
    for (const [key,text] of Object.entries(values)) {
      if (hud[key].textContent!==text) hud[key].textContent = text;
    }
    hud.meter.style.transform = 'scaleX('+(boss ? boss.hp/boss.maxHp : left/level.units.length)+')';
    if (world.combo>1) hud.combo.style.setProperty('--time',world.chainTime/CHAIN_TIME);
    hud.charge.style.transform = 'scaleX('+(1-world.empDelay/EMP_DELAY)+')';
    empButton.disabled = world.state!=='playing' || world.empDelay>0;
  }
  function draw() {
    ctx.imageSmoothingEnabled = false;
    ground();
    for (const e of world.enemies) {
      if (e.type==='warden') warden(e);
      else tank(e);
    }
    if (world.lives) tank(world.player);
    effects();
    updateHud();
  }
  function frame(time) {
    if (!dialog.open) return;
    if (world.state==='playing') {
      let dir = -1;
      for (const k of keys) if (moveKeys[k]!==undefined) dir = moveKeys[k];
      for (const k of touch) if (typeof k==='number') dir = k;
      const dt = last===null ? 0 : (time-last)/1000;
      world.step(dt,{dir,fire:fireTap || keys.has('Space') || keys.has('KeyJ') || touch.has('fire')});
      if (dt>0) fireTap = false;
      last = time;
      draw();
      if (world.state==='upgrade') betweenSectors();
      if (world.state==='won' || world.state==='lost') {
        saveBest();
        show(world.reason,'Score '+world.score+' · '+world.kills+' / '+world.total+' hostiles cleared','Play again');
      }
    }
    raf = requestAnimationFrame(frame);
  }
  window.openTankGame = function(options) {
    if (!dialog) build();
    if (dialog.open) return;
    previousFocus = document.activeElement;
    if (previousFocus) previousFocus.blur();
    try { best = Math.max(0,parseInt(localStorage.getItem('yw-tank-best'),10) || 0); } catch (e) {}
    world = new TankEngine.World(Date.now());
    dialog.showModal();
    document.body.classList.add('tank-open');
    if (options && options.start) play();
    else {
      world.state = 'ready';
      pauseButton.textContent = 'Pause';
      draw();
      show('BASE DEFENSE','Defend the green beacon. Upgrade your tank after each sector and take down the Warden.','Start game');
    }
    raf = requestAnimationFrame(frame);
  };
})();
