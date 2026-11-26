// terrain.js — langit, laut, dan kepulauan Langit Nusantara.
// Semua bentuk digambar dari kanvas (gradasi, jalur, lingkaran); tidak ada gambar luar.
// Terrain dibuat dari seed per misi supaya rutenya sama setiap kali dimainkan.

(function (global) {
  'use strict';

  // PRNG kecil yang bisa di-seed (mulberry32) untuk terrain yang konsisten.
  function seededRandom(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Satu bukit/pulau: posisi x dunia, lebar, tinggi, dan jenisnya.
  function makeIslands(rand, worldLength, count) {
    var islands = [];
    var gap = worldLength / (count + 1);
    for (var i = 0; i < count; i++) {
      var cx = gap * (i + 1) + (rand() - 0.5) * gap * 0.4;
      var w = 420 + rand() * 420;
      var h = 90 + rand() * 190;
      var kind = 'hill';
      if (rand() < 0.22) kind = 'volcano';
      else if (rand() < 0.45) kind = 'palms';
      islands.push({ x: cx, w: w, h: h, kind: kind, seed: rand() * 1000 });
    }
    return islands;
  }

  // Profil tanah: jumlahkan kontribusi bukit (kurva cosinus halus).
  // Mengembalikan y permukaan tanah pada koordinat dunia x (dalam piksel layar).
  function groundHeightAt(terrain, x) {
    var sea = terrain.seaY;
    var y = sea;
    for (var i = 0; i < terrain.islands.length; i++) {
      var isl = terrain.islands[i];
      var d = (x - isl.x) / (isl.w / 2);
      if (d > -1 && d < 1) {
        var bump = (Math.cos(d * Math.PI) + 1) / 2;
        y = Math.min(y, sea - isl.h * bump);
      }
    }
    return y;
  }

  function Terrain(cfg) {
    this.worldLength = cfg.worldLength; // panjang rute dalam piksel dunia
    this.seaY = 600;                    // garis permukaan laut (koordinat layar)
    this.skyTop = 0;
    var rand = seededRandom(cfg.seed || 7);
    this.islands = makeIslands(rand, this.worldLength, cfg.islandCount || 9);
    this.clouds = [];
    for (var i = 0; i < 26; i++) {
      this.clouds.push({
        x: rand() * this.worldLength,
        y: 50 + rand() * 220,
        s: 0.6 + rand() * 1.1,
        v: 4 + rand() * 7
      });
    }
    this.birds = [];
    for (var b = 0; b < 8; b++) {
      this.birds.push({
        x: rand() * this.worldLength, y: 120 + rand() * 180,
        v: 18 + rand() * 22, phase: rand() * 6.28
      });
    }
    // Landasan awal dan akhir: strip datar di pulau pertama dan terakhir.
    this.startRunway = { x: 120, w: 260 };
    this.endRunway = { x: this.worldLength - 380, w: 300 };
    // Ratakan tanah di bawah kedua landasan.
    this.flatZones = [
      { x0: this.startRunway.x - 40, x1: this.startRunway.x + this.startRunway.w + 40, y: this.seaY - 46 },
      { x0: this.endRunway.x - 40, x1: this.endRunway.x + this.endRunway.w + 40, y: this.seaY - 46 }
    ];
    this.sun = { x: this.worldLength * 0.62, y: 92, r: 44 };
  }

  Terrain.prototype.groundAt = function (x) {
    for (var i = 0; i < this.flatZones.length; i++) {
      var z = this.flatZones[i];
      if (x >= z.x0 && x <= z.x1) return z.y;
    }
    return groundHeightAt(this, x);
  };

  Terrain.prototype.drawSky = function (ctx, camX, W, H, time) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#7ec3e8');
    g.addColorStop(0.45, '#a8d4ec');
    g.addColorStop(0.72, '#f6d9a0');
    g.addColorStop(1, '#f2b880');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Matahari pagi dengan halo.
    var sx = this.sun.x - camX;
    var sy = this.sun.y;
    var halo = ctx.createRadialGradient(sx, sy, 10, sx, sy, 130);
    halo.addColorStop(0, 'rgba(255, 236, 170, 0.95)');
    halo.addColorStop(0.35, 'rgba(255, 214, 120, 0.45)');
    halo.addColorStop(1, 'rgba(255, 214, 120, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sx - 140, sy - 140, 280, 280);
    ctx.fillStyle = '#ffdf8a';
    ctx.beginPath();
    ctx.arc(sx, sy, this.sun.r, 0, Math.PI * 2);
    ctx.fill();
    // Awan: bergerak pelan, parallax ringan.
    for (var i = 0; i < this.clouds.length; i++) {
      var c = this.clouds[i];
      var cx = (c.x + time * c.v * 0.4 - camX * 0.92) % (this.worldLength + 400);
      if (cx < -260) cx += this.worldLength + 400;
      if (cx > W + 160) continue;
      drawCloud(ctx, cx, c.y, c.s);
    }
  };

  function drawCloud(ctx, x, y, s) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.arc(x, y, 26 * s, 0, Math.PI * 2);
    ctx.arc(x + 24 * s, y + 6 * s, 20 * s, 0, Math.PI * 2);
    ctx.arc(x - 26 * s, y + 8 * s, 18 * s, 0, Math.PI * 2);
    ctx.arc(x + 4 * s, y - 12 * s, 20 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fillRect(x - 46 * s, y + 10 * s, 96 * s, 10 * s);
  }

  Terrain.prototype.drawSea = function (ctx, camX, W, H, time) {
    var seaY = this.seaY;
    var g = ctx.createLinearGradient(0, seaY, 0, H);
    g.addColorStop(0, '#2e7fa8');
    g.addColorStop(0.25, '#1f6a92');
    g.addColorStop(1, '#12455f');
    ctx.fillStyle = g;
    ctx.fillRect(0, seaY, W, H - seaY);
    // Garis ombak yang bergerak.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 2;
    for (var row = 0; row < 3; row++) {
      var y = seaY + 14 + row * 26;
      ctx.beginPath();
      for (var x = 0; x <= W; x += 16) {
        var wx = x + camX;
        var wy = y + Math.sin(wx * 0.02 + time * 1.6 + row * 2.1) * 3;
        if (x === 0) ctx.moveTo(x, wy); else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    // Kilau matahari di laut.
    ctx.fillStyle = 'rgba(255, 220, 130, 0.20)';
    var sx = this.sun.x - camX;
    ctx.fillRect(sx - 26, seaY + 4, 52, H - seaY - 4);
  };

  Terrain.prototype.drawIslands = function (ctx, camX, W, H, time) {
    // Gambar tanah dari kiri ke kanan layar dengan sampling tiap 8 piksel.
    ctx.beginPath();
    ctx.moveTo(-4, H + 4);
    for (var sx = -4; sx <= W + 8; sx += 8) {
      var wx = sx + camX;
      ctx.lineTo(sx, this.groundAt(wx));
    }
    ctx.lineTo(W + 4, H + 4);
    ctx.closePath();
    var g = ctx.createLinearGradient(0, 380, 0, H);
    g.addColorStop(0, '#5d8a4a');
    g.addColorStop(0.5, '#3f6b34');
    g.addColorStop(1, '#2c4f26');
    ctx.fillStyle = g;
    ctx.fill();
    // Pantai berpasir di tepi air.
    ctx.strokeStyle = '#e8d29a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (var px = -4; px <= W + 8; px += 8) {
      var wx2 = px + camX;
      var gy = this.groundAt(wx2);
      if (px === -4) ctx.moveTo(px, gy + 2); else ctx.lineTo(px, gy + 2);
    }
    ctx.stroke();
    // Detail tiap pulau: gunung berapi, palem, rumah kecil.
    for (var i = 0; i < this.islands.length; i++) {
      var isl = this.islands[i];
      var ix = isl.x - camX;
      if (ix < -isl.w || ix > W + isl.w) continue;
      var top = this.seaY - isl.h;
      if (isl.kind === 'volcano') {
        drawVolcano(ctx, ix, top, isl.w, isl.h, time, isl.seed);
      } else if (isl.kind === 'palms') {
        drawPalm(ctx, ix - isl.w * 0.18, top + isl.h * 0.42, 1.1);
        drawPalm(ctx, ix + isl.w * 0.22, top + isl.h * 0.5, 0.9);
        drawHut(ctx, ix + isl.w * 0.05, top + isl.h * 0.62);
      } else {
        drawPalm(ctx, ix + isl.w * 0.1, top + isl.h * 0.55, 0.8);
      }
    }
    // Burung-burung yang terbang.
    ctx.strokeStyle = 'rgba(40, 50, 60, 0.8)';
    ctx.lineWidth = 2;
    for (var b = 0; b < this.birds.length; b++) {
      var bird = this.birds[b];
      var bx = (bird.x + time * bird.v - camX) % (this.worldLength + 200);
      if (bx < -40) bx += this.worldLength + 200;
      if (bx > W + 40) continue;
      var flap = Math.sin(time * 6 + bird.phase) * 5;
      ctx.beginPath();
      ctx.moveTo(bx - 9, bird.y + flap);
      ctx.quadraticCurveTo(bx, bird.y - 4, bx, bird.y);
      ctx.quadraticCurveTo(bx, bird.y - 4, bx + 9, bird.y + flap);
      ctx.stroke();
    }
  };

  function drawVolcano(ctx, x, top, w, h, time, seed) {
    // Kerucut ramping dengan lereng hijau di kaki dan kawah berasap di puncak.
    var grad = ctx.createLinearGradient(0, top, 0, top + h);
    grad.addColorStop(0, '#5b4a52');
    grad.addColorStop(0.45, '#6b5158');
    grad.addColorStop(0.75, '#4a6b3a');
    grad.addColorStop(1, '#3f6b34');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.22, top + h * 0.95);
    ctx.lineTo(x - w * 0.05, top + h * 0.08);
    ctx.lineTo(x + w * 0.05, top + h * 0.08);
    ctx.lineTo(x + w * 0.22, top + h * 0.95);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7a4a3a';
    ctx.beginPath();
    ctx.ellipse(x, top + h * 0.1, w * 0.05, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Asap: tiga lingkaran yang naik dan membesar mengikuti waktu.
    for (var i = 0; i < 3; i++) {
      var ph = ((time * 0.35 + i * 0.33 + seed) % 1);
      var ay = top - ph * 70;
      var ar = 8 + ph * 20;
      ctx.fillStyle = 'rgba(220, 220, 220,' + (0.55 * (1 - ph)) + ')';
      ctx.beginPath();
      ctx.arc(x + Math.sin(ph * 5 + seed) * 12, ay, ar, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPalm(ctx, x, y, s) {
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 4 * s, y - 26 * s, x + 12 * s, y - 34 * s);
    ctx.stroke();
    ctx.strokeStyle = '#2f7d3a';
    ctx.lineWidth = 3 * s;
    for (var i = 0; i < 5; i++) {
      var a = -Math.PI * (0.15 + i * 0.17);
      ctx.beginPath();
      ctx.moveTo(x + 12 * s, y - 34 * s);
      ctx.quadraticCurveTo(
        x + 12 * s + Math.cos(a) * 20 * s, y - 34 * s + Math.sin(a) * 14 * s,
        x + 12 * s + Math.cos(a) * 30 * s, y - 34 * s + Math.sin(a) * 22 * s + 6 * s);
      ctx.stroke();
    }
    ctx.fillStyle = '#7a5a2e';
    ctx.beginPath();
    ctx.arc(x + 10 * s, y - 30 * s, 4 * s, 0, Math.PI * 2);
    ctx.arc(x + 15 * s, y - 28 * s, 4 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawHut(ctx, x, y) {
    ctx.fillStyle = '#8a6b45';
    ctx.fillRect(x - 14, y - 12, 28, 14);
    ctx.fillStyle = '#a34a2e';
    ctx.beginPath();
    ctx.moveTo(x - 18, y - 12);
    ctx.lineTo(x, y - 26);
    ctx.lineTo(x + 18, y - 12);
    ctx.closePath();
    ctx.fill();
  }

  Terrain.prototype.drawRunways = function (ctx, camX) {
    drawRunway(ctx, this.startRunway.x - camX, this.seaY - 46, this.startRunway.w, '01');
    drawRunway(ctx, this.endRunway.x - camX, this.seaY - 46, this.endRunway.w, '02');
  };

  function drawRunway(ctx, x, y, w, label) {
    ctx.fillStyle = '#3a3f46';
    ctx.fillRect(x, y, w, 10);
    ctx.fillStyle = '#e8e8e8';
    for (var i = 0; i < 6; i++) {
      ctx.fillRect(x + 14 + i * (w - 28) / 6, y + 3, (w - 28) / 12, 4);
    }
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 13px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('RUNWAY ' + label, x + 6, y - 8);
    // Lampu landasan yang menyala.
    ctx.fillStyle = '#7CFC9A';
    for (var j = 0; j <= 8; j++) {
      ctx.beginPath();
      ctx.arc(x + (w * j) / 8, y + 12, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  global.LangitTerrain = Terrain;
})(window);
