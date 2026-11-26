// game.js — Langit Nusantara: loop utama, state, input, tabrakan, dan skor.
// Dimainkan dengan mouse dan keyboard, offline, tanpa aset luar.
// State: menu → playing ⇄ paused → crashed → (respawn / gameover) → landed.

(function (global) {
  'use strict';

  var W = 1280, H = 720;
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');

  var audio = new global.LangitAudio();
  var MISSIONS = global.LangitWorld.MISSIONS;

  // ---------- util ----------
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function dist(ax, ay, bx, by) {
    var dx = ax - bx, dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  }

  // ---------- state ----------
  var state = 'menu';           // menu | playing | paused | crashed | landed | gameover
  var missionIndex = 0;
  var mission = MISSIONS[0];
  var terrain = null;
  var world = null;
  var plane = null;
  var camX = 0;
  var time = 0;
  var score = 0;
  var ringsPassed = 0;
  var lives = 3;
  var fuel = 100;
  var timeLeft = 150;
  var airborne = false;
  var invulnerableUntil = 0;
  var crashTimer = 0;
  var shake = 0;
  var toast = null;
  var particles = [];
  var checkpoint = null;
  var bestScore = 0;
  var demoX = 0;
  var stormWarnAt = 0;
  var stallWarnAt = 0;
  var hintUntil = 0;
  var landedStats = null;
  var gameOverReason = '';

  var keys = {};
  var mouse = { x: W / 2, y: H / 2, down: false, active: false };

  // ---------- ukuran kanvas ----------
  function resize() {
    var scale = Math.min(window.innerWidth / W, window.innerHeight / H) * 0.98;
    canvas.style.width = Math.floor(W * scale) + 'px';
    canvas.style.height = Math.floor(H * scale) + 'px';
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------- input ----------
  window.addEventListener('keydown', function (e) {
    if (e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    keys[e.code] = true;
    audio.unlock();
    if (state === 'menu') audio.startMenuMusic();
    if (e.code === 'KeyM') audio.setMuted(!audio.muted);
    if (state === 'menu') {
      if (e.code === 'Digit1' || e.code === 'Numpad1') startMission(0);
      else if (e.code === 'Digit2' || e.code === 'Numpad2') startMission(1);
      else if (e.code === 'Digit3' || e.code === 'Numpad3') startMission(2);
      else if (e.code === 'Enter') startMission(missionIndex);
    } else if (state === 'playing') {
      if (e.code === 'KeyP' || e.code === 'Escape') pauseGame();
    } else if (state === 'paused') {
      if (e.code === 'KeyP' || e.code === 'Escape' || e.code === 'Enter') resumeGame();
    } else if (state === 'landed' || state === 'gameover') {
      if (e.code === 'Enter') {
        if (state === 'landed' && missionIndex < MISSIONS.length - 1) startMission(missionIndex + 1);
        else startMission(missionIndex);
      }
      if (e.code === 'KeyR') startMission(missionIndex);
      if (e.code === 'Escape') toMenu();
    }
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });

  canvas.addEventListener('mousemove', function (e) {
    var r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (W / r.width);
    mouse.y = (e.clientY - r.top) * (H / r.height);
    mouse.active = true;
  });
  canvas.addEventListener('mousedown', function (e) {
    audio.unlock();
    mouse.down = true;
    var r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (W / r.width);
    mouse.y = (e.clientY - r.top) * (H / r.height);
    if (state === 'menu') {
      var hit = menuMissionAt(mouse.x, mouse.y);
      if (hit >= 0) startMission(hit);
    } else if (state === 'landed' || state === 'gameover') {
      if (state === 'landed' && missionIndex < MISSIONS.length - 1) startMission(missionIndex + 1);
      else startMission(missionIndex);
    }
  });
  window.addEventListener('mouseup', function () { mouse.down = false; });
  window.addEventListener('blur', function () {
    if (state === 'playing') pauseGame();
  });

  function menuMissionAt(x, y) {
    for (var i = 0; i < MISSIONS.length; i++) {
      var bx = 190 + i * 300, by = 400, bw = 280, bh = 130;
      if (x >= bx && x <= bx + bw && y >= by && y <= by + bh) return i;
    }
    return -1;
  }

  function readInput() {
    var pitch = 0;
    if (keys.ArrowUp || keys.KeyW) pitch -= 1;
    if (keys.ArrowDown || keys.KeyS) pitch += 1;
    // Mouse: arahkan hidung ke posisi pointer relatif terhadap pesawat.
    if (mouse.active && !keys.ArrowUp && !keys.ArrowDown && !keys.KeyW && !keys.KeyS) {
      var planeScreenY = planeScreenYPos();
      var dy = mouse.y - planeScreenY;
      if (Math.abs(dy) > 24) pitch = clamp(dy / 160, -1, 1);
    }
    var throttleDelta = 0;
    if (keys.ArrowRight || keys.KeyD) throttleDelta += 0.55;
    if (keys.ArrowLeft || keys.KeyA) throttleDelta -= 0.55;
    return {
      pitch: pitch,
      throttleDelta: throttleDelta,
      boost: !!(keys.Space || mouse.down)
    };
  }

  function planeScreenYPos() {
    return plane.y - 0; // kamera hanya menggeser sumbu x; y layar = y dunia
  }

  // ---------- misi ----------
  function startMission(i) {
    missionIndex = i;
    mission = MISSIONS[i];
    terrain = new global.LangitTerrain({
      worldLength: 9200,
      islandCount: 9,
      seed: mission.seed * 7 + 3
    });
    world = new global.LangitWorld.World(mission, terrain);
    plane = new global.LangitPlane(terrain.startRunway.x + 40, terrain.seaY - 46);
    plane.throttle = 0.4;
    camX = 0;
    score = 0;
    ringsPassed = 0;
    lives = 3;
    fuel = mission.fuel;
    timeLeft = mission.timeLimit;
    airborne = false;
    invulnerableUntil = 0;
    particles = [];
    checkpoint = { x: plane.x, y: plane.y };
    toast = null;
    landedStats = null;
    hintUntil = time + 9;
    state = 'playing';
    audio.stopMenuMusic();
    audio.click();
    showToast('LEPAS LANDAS! Tahan ↑ / mouse ke atas', '#8fe3ff');
  }

  function toMenu() {
    state = 'menu';
    demoX = 0;
    audio.stopMenuMusic();
    audio.startMenuMusic();
  }

  function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    audio.updateFlight(0, 0, false);
  }

  function resumeGame() {
    if (state !== 'paused') return;
    state = 'playing';
  }

  function showToast(text, color) {
    toast = { text: text, color: color || '#ffd23e', at: time };
  }

  function burst(x, y, color, n, speed) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var v = (0.3 + Math.random() * 0.7) * (speed || 160);
      particles.push({
        x: x, y: y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: 0.5 + Math.random() * 0.6, age: 0,
        size: 2 + Math.random() * 4, color: color
      });
    }
  }

  function crashPlane(reason) {
    if (time < invulnerableUntil) return;
    lives -= 1;
    audio.crash();
    shake = 22;
    burst(plane.x, plane.y, '#ff8a3c', 26, 220);
    burst(plane.x, plane.y, '#5a5a5a', 18, 140);
    if (lives <= 0) {
      gameOverReason = reason;
      state = 'gameover';
      audio.updateFlight(0, 0, false);
      return;
    }
    state = 'crashed';
    crashTimer = 1.4;
    showToast('TABRAKAN! Nyawa tersisa: ' + lives, '#ff5a4e');
  }

  function respawn() {
    plane.x = checkpoint.x;
    plane.y = checkpoint.y - 60;
    plane.vx = 150;
    plane.vy = 0;
    plane.pitch = 0;
    plane.throttle = 0.5;
    plane.engineOn = fuel > 0;
    airborne = true;
    invulnerableUntil = time + 2.5;
    fuel = Math.max(fuel, 45);
    state = 'playing';
  }

  function landPlane() {
    var timeBonus = Math.round(timeLeft) * 5;
    var allBonus = ringsPassed === mission.rings ? 200 : 0;
    var total = score + 500 + timeBonus + allBonus;
    landedStats = {
      rings: ringsPassed, ringsTotal: mission.rings,
      score: score, landing: 500, timeBonus: timeBonus,
      allBonus: allBonus, total: total, fuelLeft: Math.round(fuel)
    };
    score = total;
    if (score > bestScore) bestScore = score;
    audio.land();
    burst(plane.x + 30, plane.y + 8, '#ffffff', 16, 90);
    state = 'landed';
    audio.updateFlight(0, 0, false);
  }

  // ---------- update ----------
  function update(dt) {
    time += dt;
    if (state === 'menu') {
      demoX += 55 * dt;
      if (demoX > 9200) demoX = 0;
      return;
    }
    if (state !== 'playing') {
      if (state === 'crashed') {
        crashTimer -= dt;
        updateParticles(dt);
        if (crashTimer <= 0) respawn();
      }
      return;
    }
    world.update(dt, time);
    var input = readInput();
    plane.update(dt, input);

    // Langit-langit: jangan terbang keluar layar atas.
    if (plane.y < 42) {
      plane.y = 42;
      if (plane.vy < 0) plane.vy = 0;
    }
    // Jangan mundur ke belakang garis start.
    if (plane.x < 40) { plane.x = 40; if (plane.vx < 0) plane.vx = 0; }

    // Bahan bakar.
    if (plane.engineOn) {
      var drain = (0.28 + plane.throttle * 0.55) * (input.boost ? 1.7 : 1);
      if (inStorm()) drain *= 2;
      fuel -= drain * dt;
      if (fuel <= 0) {
        fuel = 0;
        plane.engineOn = false;
        showToast('BAHAN BAKAR HABIS — meluncur!', '#ff5a4e');
      }
    }

    // Lepas landas: di darat, ikuti permukaan sampai cukup cepat + hidung naik.
    var groundY = terrain.groundAt(plane.x);
    if (!airborne) {
      plane.y = groundY;
      plane.vy = 0;
      plane.pitch = 0;
      var speed = Math.hypot(plane.vx, plane.vy);
      if ((speed > 150 && input.pitch < -0.1) || speed > 230) {
        airborne = true;
        plane.y -= 4;
        showToast('LEPAS LANDAS!', '#8fe3ff');
      }
      // Tergelincir ke laut sebelum lepas landas = kecelakaan.
      if (groundY >= terrain.seaY - 2 && plane.x > terrain.startRunway.x + terrain.startRunway.w + 120) {
        crashPlane('tergelincir ke laut');
      }
    } else {
      // Turbulensi di dalam badai.
      if (inStorm()) {
        plane.vy += (Math.random() - 0.5) * 260 * dt;
        plane.pitch += (Math.random() - 0.5) * 0.5 * dt;
        shake = Math.max(shake, 5);
        if (time - stormWarnAt > 2.5) {
          stormWarnAt = time;
          audio.warning();
          showToast('BADAI! Turbulensi kuat', '#ffd23e');
        }
      }
      // Stall: terlalu pelan.
      var spd = Math.hypot(plane.vx, plane.vy);
      if (spd < 70 && plane.engineOn && time - stallWarnAt > 3) {
        stallWarnAt = time;
        showToast('STALL! Tambah throttle', '#ff5a4e');
      }
      // Mendarat atau menabrak tanah/laut.
      if (plane.y + 10 >= groundY) {
        var inRunway = plane.x >= terrain.endRunway.x - 10 &&
          plane.x <= terrain.endRunway.x + terrain.endRunway.w + 40;
        if (inRunway && Math.abs(plane.vy) < 110 && plane.vx < 330) {
          plane.y = groundY;
          landPlane();
        } else {
          crashPlane(plane.y >= terrain.seaY - 4 ? 'jatuh ke laut' : 'menabrak tanah');
        }
      }
    }

    // Cincin.
    var ring = world.ringHit(plane);
    if (ring) {
      ring.passed = true;
      ringsPassed += 1;
      score += 100;
      checkpoint = { x: ring.x, y: ring.y };
      audio.ring();
      burst(ring.x, ring.y, '#ffd23e', 22, 180);
      showToast('CINCIN! +100', '#ffd23e');
    }
    // Bintang dan jeriken.
    for (var s = 0; s < world.stars.length; s++) {
      var st = world.stars[s];
      if (!st.taken && dist(plane.x, plane.y, st.x, st.y) < 40) {
        st.taken = true;
        score += 50;
        audio.star();
        burst(st.x, st.y, '#ffe066', 10, 120);
        showToast('BINTANG +50', '#ffe066');
      }
    }
    for (var f = 0; f < world.fuels.length; f++) {
      var fc = world.fuels[f];
      if (!fc.taken && dist(plane.x, plane.y, fc.x, fc.y) < 42) {
        fc.taken = true;
        fuel = Math.min(100, fuel + 25);
        plane.engineOn = true;
        score += 25;
        audio.fuel();
        showToast('BAHAN BAKAR +25', '#4ade80');
      }
    }

    // Kamera mengikuti pesawat.
    camX = clamp(plane.x - 380, 0, terrain.worldLength - W);
    if (shake > 0) shake = Math.max(0, shake - dt * 26);

    // Timer.
    timeLeft -= dt;
    if (timeLeft <= 0) {
      timeLeft = 0;
      gameOverReason = 'waktu habis';
      state = 'gameover';
      audio.updateFlight(0, 0, false);
    }

    // Suara mesin mengikuti throttle dan kecepatan.
    audio.updateFlight(plane.throttle, plane.speedKmh(), plane.engineOn && airborne);
    updateParticles(dt);
  }

  function inStorm() {
    for (var i = 0; i < world.storms.length; i++) {
      var st = world.storms[i];
      if (dist(plane.x, plane.y, st.x, st.y) < st.r * 0.85) return true;
    }
    return false;
  }

  function updateParticles(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 60 * dt;
      if (p.age >= p.life) particles.splice(i, 1);
    }
  }

  // ---------- gambar ----------
  function draw() {
    ctx.save();
    if (shake > 0) {
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    }
    if (state === 'menu') {
      drawMenuWorld();
      drawMenu();
      ctx.restore();
      return;
    }
    terrain.drawSky(ctx, camX, W, H, time);
    terrain.drawSea(ctx, camX, W, H, time);
    terrain.drawIslands(ctx, camX, W, H, time);
    terrain.drawRunways(ctx, camX);
    world.draw(ctx, camX, time);
    drawParticles();
    // Pesawat (berkedip saat invulnerable setelah respawn).
    var blink = time < invulnerableUntil && Math.floor(time * 10) % 2 === 0;
    if (!blink) plane.draw(ctx, plane.x - camX, plane.y, time);
    // HUD dan pesan.
    var headingDeg = 90 + plane.bank * 18;
    global.LangitHud.drawHud(ctx, {
      mission: mission,
      score: score,
      ringsPassed: ringsPassed,
      ringsTotal: mission.rings,
      timeLeft: timeLeft,
      lives: lives,
      speedKmh: plane.speedKmh(),
      altitudeM: plane.altitudeM(terrain.seaY),
      pitch: plane.pitch,
      bank: plane.bank,
      headingDeg: headingDeg,
      throttle: plane.throttle,
      boost: plane.boost,
      vspeed: Math.round(-plane.vy * 0.9),
      fuel: fuel,
      lowFuel: fuel < 25,
      stall: Math.hypot(plane.vx, plane.vy) < 70 && plane.engineOn,
      inStorm: state === 'playing' && inStorm(),
      engineOn: plane.engineOn
    });
    global.LangitHud.drawToast(ctx, toast, time);
    if (time < hintUntil && state === 'playing' && !airborne) {
      drawCenterText('Tahan ↑ / W atau gerakkan mouse ke atas untuk lepas landas', H - 150, '#ffffff', 20);
    }
    if (state === 'paused') drawOverlay('JEDA', 'P / Esc untuk lanjut · R untuk mulai ulang misi', 'rgba(6, 14, 24, 0.72)');
    if (state === 'crashed') drawOverlay('TABRAKAN!', 'Pesawat kembali ke cincin terakhir…', 'rgba(60, 8, 8, 0.55)');
    if (state === 'landed') drawLanded();
    if (state === 'gameover') drawGameOver();
    ctx.restore();
  }

  function drawParticles() {
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x - camX, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawCenterText(text, y, color, size) {
    ctx.font = 'bold ' + size + 'px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 6;
    ctx.fillStyle = color;
    ctx.fillText(text, W / 2, y);
    ctx.shadowBlur = 0;
  }

  function drawOverlay(title, sub, bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    drawCenterText(title, H / 2 - 10, '#ffffff', 46);
    drawCenterText(sub, H / 2 + 34, '#cfe8ff', 18);
  }

  function drawMenuWorld() {
    // Latar menu: terrain yang sama, pesawat demo terbang melintas.
    if (!terrain) {
      terrain = new global.LangitTerrain({ worldLength: 9200, islandCount: 9, seed: 11 * 7 + 3 });
    }
    var menuCam = clamp(demoX - 380, 0, terrain.worldLength - W);
    terrain.drawSky(ctx, menuCam, W, H, time);
    terrain.drawSea(ctx, menuCam, W, H, time);
    terrain.drawIslands(ctx, menuCam, W, H, time);
    terrain.drawRunways(ctx, menuCam);
    var demoPlane = new global.LangitPlane(0, 0);
    demoPlane.propAngle = time * 30;
    demoPlane.pitch = Math.sin(time * 0.8) * 0.12;
    var dy = 300 + Math.sin(time * 0.8) * 46;
    demoPlane.draw(ctx, 380, dy, time);
    // Cincin hiasan di jalur demo.
    ctx.strokeStyle = 'rgba(255, 210, 62, 0.85)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(760, dy - 10, 42, 48, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawMenu() {
    ctx.fillStyle = 'rgba(6, 14, 24, 0.45)';
    ctx.fillRect(0, 0, W, 210);
    drawCenterText('LANGIT NUSANTARA', 92, '#ffd23e', 58);
    drawCenterText('Terbang melintasi kepulauan · lewati cincin · mendarat dengan selamat', 132, '#ffffff', 20);
    drawCenterText('Pilih misi — klik atau tekan 1 / 2 / 3', 176, '#cfe8ff', 16);
    for (var i = 0; i < MISSIONS.length; i++) {
      var m = MISSIONS[i];
      var bx = 190 + i * 300, by = 400, bw = 280, bh = 130;
      var hover = mouse.x >= bx && mouse.x <= bx + bw && mouse.y >= by && mouse.y <= by + bh;
      ctx.fillStyle = hover ? 'rgba(20, 44, 66, 0.95)' : 'rgba(10, 22, 34, 0.88)';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 10);
      ctx.fill();
      ctx.strokeStyle = hover ? '#ffd23e' : 'rgba(140, 220, 255, 0.5)';
      ctx.lineWidth = hover ? 3 : 1.5;
      ctx.stroke();
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 15px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('MISI ' + m.id, bx + bw / 2, by + 28);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 19px "Segoe UI", sans-serif';
      ctx.fillText(m.name, bx + bw / 2, by + 56);
      ctx.fillStyle = '#cfe8ff';
      ctx.font = '13px "Segoe UI", sans-serif';
      wrapText(m.sub, bx + bw / 2, by + 80, bw - 24, 17);
    }
    drawCenterText('Kontrol: Mouse / ↑ ↓ untuk pitch · ← → throttle · Spasi boost · P jeda · M suara', 590, '#e8f4ff', 15);
    drawCenterText('Mendaratlah di RUNWAY 02 setelah melewati semua cincin — jangan sentuh laut atau gunung!', 616, '#e8f4ff', 15);
    if (bestScore > 0) drawCenterText('Skor terbaik sesi ini: ' + bestScore, 656, '#ffd23e', 16);
  }

  function wrapText(text, cx, y, maxW, lh) {
    var words = text.split(' ');
    var lines = [''];
    var li = 0;
    for (var i = 0; i < words.length; i++) {
      var test = lines[li] ? lines[li] + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxW && lines[li]) { li++; lines[li] = words[i]; }
      else lines[li] = test;
    }
    ctx.textAlign = 'center';
    for (var j = 0; j < lines.length; j++) ctx.fillText(lines[j], cx, y + j * lh);
  }

  function drawLanded() {
    var s = landedStats;
    ctx.fillStyle = 'rgba(6, 26, 14, 0.78)';
    ctx.fillRect(0, 0, W, H);
    drawCenterText('✈ MISI SELESAI — MENDARAT DENGAN SELAMAT!', 150, '#7CFC9A', 38);
    drawCenterText('Langit Nusantara · ' + mission.name, 190, '#ffffff', 20);
    var rows = [
      ['Cincin dilewati', s.rings + ' / ' + s.ringsTotal],
      ['Skor terbang', String(s.score)],
      ['Bonus mendarat', '+500'],
      ['Bonus waktu', '+' + s.timeBonus],
      ['Bonus semua cincin', s.allBonus ? '+' + s.allBonus : '—'],
      ['Bahan bakar tersisa', s.fuelLeft + '%'],
      ['SKOR AKHIR', String(s.total)]
    ];
    ctx.font = '18px "Segoe UI", sans-serif';
    for (var i = 0; i < rows.length; i++) {
      var y = 250 + i * 38;
      var last = i === rows.length - 1;
      ctx.textAlign = 'left';
      ctx.fillStyle = last ? '#ffd23e' : '#cfe8ff';
      ctx.font = (last ? 'bold 22px' : '18px') + ' "Segoe UI", sans-serif';
      ctx.fillText(rows[i][0], 440, y);
      ctx.textAlign = 'right';
      ctx.fillText(rows[i][1], 840, y);
    }
    drawCenterText(
      missionIndex < MISSIONS.length - 1
        ? 'Enter / klik untuk misi berikutnya · R ulangi · Esc ke menu'
        : 'Enter / klik untuk ulangi misi · Esc ke menu',
      560, '#ffffff', 17);
  }

  function drawGameOver() {
    ctx.fillStyle = 'rgba(40, 6, 6, 0.78)';
    ctx.fillRect(0, 0, W, H);
    drawCenterText('PENERBANGAN BERAKHIR', 200, '#ff8a7a', 44);
    drawCenterText(gameOverReason === 'waktu habis'
      ? 'Waktu misi habis.'
      : 'Pesawat kehabisan nyawa (' + gameOverReason + ').', 250, '#ffffff', 20);
    drawCenterText('Skor: ' + score + ' · Cincin: ' + ringsPassed + '/' + mission.rings, 300, '#ffd23e', 22);
    drawCenterText('R / Enter untuk coba lagi · Esc ke menu', 360, '#cfe8ff', 17);
  }

  // ---------- loop ----------
  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  // API kecil untuk play-test otomatis (dipakai skrip pengujian, bukan cheat gameplay).
  global.LANGIT = {
    get state() { return state; },
    get score() { return score; },
    get ringsPassed() { return ringsPassed; },
    get lives() { return lives; },
    get fuel() { return fuel; },
    get timeLeft() { return timeLeft; },
    get plane() { return plane; },
    get world() { return world; },
    get terrain() { return terrain; },
    get mission() { return mission; },
    start: startMission,
    toMenu: toMenu,
    warp: function (x, y) {
      if (!plane) return;
      plane.x = x; plane.y = y;
      plane.vx = 220; plane.vy = 0;
      airborne = true;
    },
    setAirborne: function (v) { airborne = v; },
    setFuel: function (v) { fuel = v; if (v > 0) plane.engineOn = true; }
  };

  audio.startMenuMusic();
  requestAnimationFrame(frame);
})(window);
