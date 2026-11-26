// world.js — misi, cincin target, bintang, bahan bakar, dan awan badai.
// Tiga misi dengan tujuan berbeda, semuanya di atas rute kepulauan yang sama
// namun dengan penempatan rintangan dan jumlah bahan bakar yang berbeda.

(function (global) {
  'use strict';

  // Konfigurasi tiga misi. seed mengunci tata letak terrain dan rintangan.
  var MISSIONS = [
    {
      id: 1, name: 'Penerbangan Pagi', sub: '8 cincin · cuaca cerah · bahan bakar penuh',
      seed: 11, rings: 8, stars: 8, fuels: 3, storms: 2,
      fuel: 100, timeLimit: 150, stormDrift: 0
    },
    {
      id: 2, name: 'Badai Petir', sub: '10 cincin · badai di mana-mana · waspada turbulensi',
      seed: 29, rings: 10, stars: 10, fuels: 4, storms: 6,
      fuel: 100, timeLimit: 150, stormDrift: 14
    },
    {
      id: 3, name: 'Bahan Bakar Tipis', sub: '10 cincin · tangki setengah · jeriken bahan bakar adalah nyawa',
      seed: 47, rings: 10, stars: 8, fuels: 7, storms: 3,
      fuel: 55, timeLimit: 180, stormDrift: 8
    }
  ];

  function mulberry(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Cincin target emas: terbang tepat melalui tengahnya untuk poin penuh.
  function Ring(x, y, r) {
    this.x = x; this.y = y; this.r = r;
    this.passed = false;
    this.pulse = Math.random() * 6.28;
  }

  Ring.prototype.draw = function (ctx, camX, time) {
    var sx = this.x - camX;
    if (sx < -80 || sx > 1360) return;
    var glow = 0.5 + 0.5 * Math.sin(time * 3 + this.pulse);
    ctx.save();
    ctx.translate(sx, this.y);
    ctx.strokeStyle = this.passed
      ? 'rgba(90, 220, 130, 0.9)'
      : 'rgba(255, 210, 62, ' + (0.75 + glow * 0.25) + ')';
    ctx.lineWidth = this.passed ? 5 : 8;
    ctx.shadowColor = this.passed ? '#4ade80' : '#ffd23e';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.ellipse(0, 0, this.r, this.r * 1.15, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(0, 0, this.r - 7, (this.r - 7) * 1.15, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (this.passed) {
      ctx.fillStyle = '#4ade80';
      ctx.font = 'bold 26px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✓', 0, 9);
    } else {
      ctx.fillStyle = 'rgba(60, 40, 0, 0.85)';
      ctx.font = 'bold 13px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('RING', 0, -this.r - 10);
    }
    ctx.restore();
  };

  // Bintang koleksi kecil yang berputar.
  function Star(x, y) {
    this.x = x; this.y = y;
    this.taken = false;
    this.spin = Math.random() * 6.28;
  }

  Star.prototype.draw = function (ctx, camX, time) {
    var sx = this.x - camX;
    if (sx < -40 || sx > 1320 || this.taken) return;
    var s = 10 + Math.sin(time * 4 + this.spin) * 2;
    ctx.save();
    ctx.translate(sx, this.y);
    ctx.rotate(Math.sin(time * 2 + this.spin) * 0.4);
    ctx.fillStyle = '#ffe066';
    ctx.strokeStyle = '#e0a800';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (var i = 0; i < 5; i++) {
      var a = -Math.PI / 2 + i * (Math.PI * 2 / 5);
      var a2 = a + Math.PI / 5;
      ctx.lineTo(Math.cos(a) * s, Math.sin(a) * s);
      ctx.lineTo(Math.cos(a2) * s * 0.45, Math.sin(a2) * s * 0.45);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  // Jeriken bahan bakar merah.
  function FuelCan(x, y) {
    this.x = x; this.y = y;
    this.taken = false;
    this.bob = Math.random() * 6.28;
  }

  FuelCan.prototype.draw = function (ctx, camX, time) {
    var sx = this.x - camX;
    if (sx < -40 || sx > 1320 || this.taken) return;
    var y = this.y + Math.sin(time * 2.4 + this.bob) * 5;
    ctx.save();
    ctx.translate(sx, y);
    ctx.fillStyle = '#d63a2e';
    ctx.beginPath();
    ctx.roundRect(-13, -11, 26, 22, 4);
    ctx.fill();
    ctx.fillStyle = '#8f1d14';
    ctx.fillRect(-13, -4, 26, 3);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('F', 0, 5);
    ctx.strokeStyle = '#7a140c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-6, -11); ctx.lineTo(2, -18); ctx.lineTo(10, -18); ctx.lineTo(12, -11);
    ctx.stroke();
    ctx.restore();
  };

  // Awan badai: gelap, berkilat, dan mengguncang pesawat yang masuk.
  function Storm(x, y, r, drift) {
    this.x = x; this.y = y; this.r = r;
    this.drift = drift || 0;
    this.flash = 0;
    this.nextFlash = 1 + Math.random() * 3;
  }

  Storm.prototype.update = function (dt, time) {
    this.nextFlash -= dt;
    if (this.nextFlash <= 0) {
      this.flash = 0.22;
      this.nextFlash = 1.5 + Math.random() * 3.5;
    }
    if (this.flash > 0) this.flash -= dt;
    this.x += Math.sin(time * 0.3) * this.drift * dt;
  };

  Storm.prototype.draw = function (ctx, camX, time) {
    var sx = this.x - camX;
    if (sx < -this.r - 80 || sx > 1280 + this.r + 80) return;
    ctx.save();
    ctx.translate(sx, this.y);
    // Petir di dalam awan.
    if (this.flash > 0) {
      ctx.strokeStyle = 'rgba(255, 240, 120, 0.95)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-6, -10);
      ctx.lineTo(2, 12); ctx.lineTo(-4, 12); ctx.lineTo(8, 34);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(52, 58, 72, 0.92)';
    ctx.beginPath();
    ctx.arc(-this.r * 0.45, 0, this.r * 0.55, 0, Math.PI * 2);
    ctx.arc(0, -this.r * 0.18, this.r * 0.62, 0, Math.PI * 2);
    ctx.arc(this.r * 0.45, 0, this.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(30, 34, 46, 0.9)';
    ctx.beginPath();
    ctx.ellipse(0, this.r * 0.28, this.r * 0.95, this.r * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tanda bahaya.
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 15px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚡ BADAI', 0, -this.r - 12);
    ctx.restore();
  };

  // Dunia satu misi: menempatkan cincin, bintang, jeriken, dan badai
  // di sepanjang rute, dengan jarak aman dari tanah.
  // Semua objek dijepit agar selalu berada di udara terbuka (di atas tanah),
  // supaya tidak ada cincin atau badai yang mustahil dijangkau di dalam bukit.
  function World(mission, terrain) {
    this.mission = mission;
    this.terrain = terrain;
    var rand = mulberry(mission.seed * 101 + 5);
    var startX = terrain.startRunway.x + terrain.startRunway.w + 320;
    var endX = terrain.endRunway.x - 260;
    var span = endX - startX;
    // Batas atas sebuah objek pada posisi x: permukaan tanah dikurangi margin.
    function airCeiling(x, margin) {
      return Math.max(110, terrain.groundAt(x) - margin);
    }
    this.rings = [];
    for (var i = 0; i < mission.rings; i++) {
      var rx = startX + span * ((i + 0.5) / mission.rings) + (rand() - 0.5) * 140;
      var ry = Math.min(150 + rand() * 280, airCeiling(rx, 75));
      this.rings.push(new Ring(rx, ry, 42));
    }
    this.stars = [];
    for (var s = 0; s < mission.stars; s++) {
      var sx = startX + rand() * span;
      this.stars.push(new Star(sx, Math.min(130 + rand() * 320, airCeiling(sx, 55))));
    }
    this.fuels = [];
    for (var f = 0; f < mission.fuels; f++) {
      var fx = startX + span * ((f + 0.5) / mission.fuels) + (rand() - 0.5) * 160;
      this.fuels.push(new FuelCan(fx, Math.min(150 + rand() * 300, airCeiling(fx, 55))));
    }
    this.storms = [];
    for (var t = 0; t < mission.storms; t++) {
      var tx = startX + span * ((t + 0.5) / mission.storms) + (rand() - 0.5) * 200;
      var tr = 62 + rand() * 26;
      var ty = Math.min(160 + rand() * 260, airCeiling(tx, tr + 40));
      ty = Math.max(130, ty);
      this.storms.push(new Storm(tx, ty, tr, mission.stormDrift));
    }
  }

  World.prototype.update = function (dt, time) {
    for (var i = 0; i < this.storms.length; i++) this.storms[i].update(dt, time);
  };

  World.prototype.draw = function (ctx, camX, time) {
    for (var i = 0; i < this.rings.length; i++) this.rings[i].draw(ctx, camX, time);
    for (var s = 0; s < this.stars.length; s++) this.stars[s].draw(ctx, camX, time);
    for (var f = 0; f < this.fuels.length; f++) this.fuels[f].draw(ctx, camX, time);
    for (var t = 0; t < this.storms.length; t++) this.storms[t].draw(ctx, camX, time);
  };

  // Jarak pesawat ke pusat cincin (untuk tabrakan "masuk cincin").
  World.prototype.ringHit = function (plane) {
    for (var i = 0; i < this.rings.length; i++) {
      var r = this.rings[i];
      if (r.passed) continue;
      var dx = plane.x - r.x;
      var dy = plane.y - r.y;
      if (dx * dx + dy * dy < r.r * r.r * 0.72) return r;
    }
    return null;
  };

  global.LangitWorld = { MISSIONS: MISSIONS, World: World };
})(window);
