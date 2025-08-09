/* Tap Runner - eenvoudige endless runner voor mobiel */
(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const W = () => canvas.clientWidth * devicePixelRatio;
  const H = () => canvas.clientHeight * devicePixelRatio;
  function resize() {
    const ratio = 540/920;
    const w = canvas.clientWidth;
    const h = Math.round(w/ratio);
    canvas.style.height = h + 'px';
    canvas.width = W();
    canvas.height = H();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  const hudScore = document.getElementById('score');
  const hudBest = document.getElementById('best');
  const cta = document.getElementById('cta');
  const title = document.getElementById('title');
  const btnPlay = document.getElementById('btnPlay');
  const btnMute = document.getElementById('btnMute');

  let audioOn = true;
  let started = false, gameOver = false;
  let t = 0, score = 0, best = +localStorage.getItem('taprunner_best') || 0;
  hudBest.textContent = '🏆 ' + best;

  const sfx = {
    jump: new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABYAAABhYXVh...'),
    coin: new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABYAAABhYXVh...'),
    hit:  new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABYAAABhYXVh...')
  };
  // Tiny dummy beeps (short silence-safe if data trimmed)
  Object.values(sfx).forEach(a => { a.volume = 0.4; a.playbackRate = 1; });

  function play(name){
    if(!audioOn) return;
    const a = sfx[name];
    try { a.currentTime = 0; a.play(); } catch {}
  }

  btnMute.addEventListener('click', () => {
    audioOn = !audioOn;
    btnMute.textContent = audioOn ? '🔊' : '🔈';
  });

  const rand = (min, max) => Math.random()*(max-min)+min;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  const state = {
    gravity: 0.0024,
    speed: 0.35,
    jumpVel: -0.9,
    holdBoost: -0.0015,
    groundY: () => H() * 0.85,
    player: {x: 0, y: 0, w: 36, h: 36, vx: 0, vy: 0, onGround: false},
    obstacles: [],
    stars: []
  };
  function reset(){
    score = 0; t = 0; gameOver = false;
    state.obstacles.length = 0;
    state.stars.length = 0;
    state.player.x = W()*0.25;
    state.player.y = state.groundY()-state.player.h;
    state.player.vx = 0; state.player.vy = 0; state.player.onGround = true;
  }
  reset();

  let input = {down:false};
  function pointer(e, down){
    e.preventDefault();
    input.down = down;
  }
  canvas.addEventListener('pointerdown', e => pointer(e,true));
  window.addEventListener('pointerup', e => pointer(e,false));
  window.addEventListener('keydown', e => { if(e.code==='Space') input.down=true; if(e.code==='Enter'&&gameOver) start(); });
  window.addEventListener('keyup', e => { if(e.code==='Space') input.down=false; });

  function spawn(){
    // Obstacles
    if(t % 1400 < 16){
      const h = rand(28, 64);
      state.obstacles.push({x: W()+40, y: state.groundY()-h, w: rand(28, 50), h, passed:false});
    }
    // Stars (coins)
    if(t % 900 < 16){
      state.stars.push({x: W()+40, y: state.groundY()-rand(90, 180), r: 10, taken:false});
    }
  }

  function physics(dt){
    const p = state.player;
    // Jump
    if(p.onGround && input.down){
      p.vy = state.jumpVel * H()/920; // scale with height
      p.onGround = false;
      play('jump');
    } else if(!p.onGround && input.down){
      p.vy += state.holdBoost * dt;
    }

    // Gravity
    p.vy += state.gravity * dt * (H()/920);
    p.y += p.vy * dt;
    // Ground collision
    const gy = state.groundY() - p.h;
    if(p.y >= gy){ p.y = gy; p.vy = 0; p.onGround = true; }

    // Move obstacles & stars
    const spd = state.speed * W()/540 * dt;
    state.obstacles.forEach(o => o.x -= spd);
    state.stars.forEach(s => s.x -= spd);

    // Cleanup off-screen
    state.obstacles = state.obstacles.filter(o => o.x + o.w > -20);
    state.stars = state.stars.filter(s => s.x + s.r > -20);

    // Score and collisions
    state.obstacles.forEach(o => {
      if(!o.passed && o.x + o.w < p.x){ o.passed = true; score++; }
      if(rectsOverlap(p, o)){ die(); }
    });
    state.stars.forEach(s => {
      if(!s.taken && circleRectOverlap(s.x, s.y, s.r, p)){ s.taken = true; score += 3; play('coin'); }
    });
  }

  function rectsOverlap(a,b){
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }
  function circleRectOverlap(cx, cy, r, rect){
    const nx = clamp(cx, rect.x, rect.x + rect.w);
    const ny = clamp(cy, rect.y, rect.y + rect.h);
    const dx = cx - nx, dy = cy - ny;
    return (dx*dx + dy*dy) <= r*r;
  }

  function die(){
    if(gameOver) return;
    gameOver = true;
    play('hit');
    best = Math.max(best, score);
    localStorage.setItem('taprunner_best', best);
    hudBest.textContent = '🏆 ' + best;
    title.textContent = 'Game over! 🎮';
    btnPlay.textContent = 'Nog een keer';
    cta.hidden = false;
  }

  let last = performance.now();
  function loop(now){
    const dt = Math.min(32, now - last); // cap delta
    last = now;
    if(started && !gameOver){
      t += dt;
      spawn();
      physics(dt);
      draw();
      hudScore.textContent = score;
    } else {
      draw();
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  function draw(){
    const w = W(), h = H();
    ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0);
    ctx.clearRect(0,0,w,h);

    // Parallax sky
    for(let i=0;i<3;i++){
      const y = h*0.2 + i*40;
      ctx.globalAlpha = 0.15 + i*0.08;
      ctx.fillStyle = '#8ab4f8';
      ctx.fillRect(0, y, w, 2);
    }
    ctx.globalAlpha = 1;

    // Ground
    ctx.fillStyle = '#0d1421';
    ctx.fillRect(0, state.groundY(), w, h - state.groundY());

    // Player
    const p = state.player;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = '#00d38e';
    roundRect(ctx, 0, 0, p.w, p.h, 8, true);
    // eyes
    ctx.fillStyle = '#071a13';
    ctx.fillRect(10,10,6,6);
    ctx.fillRect(22,10,6,6);
    ctx.restore();

    // Obstacles
    ctx.fillStyle = '#e85d75';
    state.obstacles.forEach(o => roundRect(ctx, o.x, o.y, o.w, o.h, 6, true));

    // Stars
    ctx.fillStyle = '#ffd166';
    state.stars.forEach(s => {
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI*2); ctx.fill();
      ctx.globalAlpha = 0.3;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r+8, 0, Math.PI*2); ctx.stroke();
      ctx.globalAlpha = 1;
    });

    // Instruction hint
    if(!started){
      ctx.font = '24px system-ui, -apple-system, Segoe UI, Roboto, Arial';
      ctx.fillStyle = 'rgba(255,255,255,.8)';
      ctx.textAlign = 'center';
      ctx.fillText('Tik om te springen', w/2, h*0.55);
    }
  }

  function roundRect(ctx, x, y, w, h, r, fill){
    ctx.beginPath();
    ctx.moveTo(x+r, y);
    ctx.arcTo(x+w, y, x+w, y+h, r);
    ctx.arcTo(x+w, y+h, x, y+h, r);
    ctx.arcTo(x, y+h, x, y, r);
    ctx.arcTo(x, y, x+w, y, r);
    if(fill) ctx.fill();
  }

  function start(){
    started = true;
    cta.hidden = true;
    reset();
  }
  btnPlay.addEventListener('click', start);
  canvas.addEventListener('pointerdown', () => { if(!started || gameOver) return; });

  // Show start CTA once loaded
  window.addEventListener('load', () => {
    title.textContent = 'Klaar?';
    btnPlay.textContent = 'Speel';
    cta.hidden = false;
  });
})();