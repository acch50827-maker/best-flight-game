// plane.js — fisika dan gambar pesawat "Elang-1".
// Pesawat propeler bermesin tunggal dengan corak asli jingga-putih-teal.
// Fisika: throttle mengendalikan dorongan, pitch mengendalikan arah,
// kecepatan rendah membuat pesawat stall dan hidungnya jatuh.

(function (global) {
  'use strict';

  var GRAVITY = 46;      // tarikan ke bawah, piksel/detik^2
  var MAX_SPEED = 340;   // piksel/detik pada throttle penuh
  var MIN_SPEED = 60;    // kecepatan minimum sebelum stall
  var CLIMB_RATE = 150;  // seberapa cepat pitch mengubah ketinggian

  function Plane(x, y) {
    this.x = x;              // posisi dunia (piksel)
    this.y = y;
    this.vx = 0;             // kecepatan horizontal
    this.vy = 0;             // kecepatan vertikal
    this.throttle = 0.35;    // 0..1
    this.pitch = 0;          // sudut hidung, radian; negatif = menanjak
    this.pitchInput = 0;     // -1..1 dari kontrol
    this.boost = false;
    this.engineOn = true;
    this.propAngle = 0;
    this.bank = 0;           // kemiringan visual saat belok
  }

  Plane.prototype.speedKmh = function () {
    return Math.round(Math.hypot(this.vx, this.vy) * 0.9);
  };

  Plane.prototype.altitudeM = function (seaY) {
    return Math.max(0, Math.round((seaY - this.y) * 0.9));
  };

  // dt dalam detik. Mengembalikan true bila mesin menyala.
  Plane.prototype.update = function (dt, input) {
    this.pitchInput = input.pitch;
    this.boost = input.boost;
    if (input.throttleDelta) {
      this.throttle = Math.max(0, Math.min(1, this.throttle + input.throttleDelta * dt));
    }
    var thrust = this.engineOn ? (MAX_SPEED * (0.25 + this.throttle * 0.75)) : 0;
    if (this.boost && this.engineOn) thrust *= 1.35;
    // Dorongan mengikuti arah hidung; gravitasi menarik ke bawah.
    var targetVx = thrust * Math.cos(this.pitch);
    var targetVy = thrust * Math.sin(this.pitch) + GRAVITY * 0.55;
    this.vx += (targetVx - this.vx) * Math.min(1, dt * 1.6);
    this.vy += (targetVy - this.vy) * Math.min(1, dt * 1.6);
    // Pitch mengikuti input; tanpa input, pesawat perlahan meratakan diri.
    var pitchTarget = this.pitchInput * 0.55;
    this.pitch += (pitchTarget - this.pitch) * Math.min(1, dt * 3.2);
    // Stall: terlalu pelan, hidung jatuh dan pesawat kehilangan ketinggian.
    var speed = Math.hypot(this.vx, this.vy);
    if (speed < MIN_SPEED && this.engineOn) {
      this.vy += 130 * dt;
      this.pitch += (0.5 - this.pitch) * Math.min(1, dt * 1.2);
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.propAngle += dt * (this.engineOn ? (14 + this.throttle * 30) : 2);
    this.bank += ((this.pitchInput * 0.22) - this.bank) * Math.min(1, dt * 4);
  };

  // Gambar pesawat menghadap kanan, dengan baling-baling berputar.
  Plane.prototype.draw = function (ctx, sx, sy, time) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(this.pitch + this.bank * 0.35);
    // Bayangan lembut di bawah pesawat.
    ctx.fillStyle = 'rgba(20, 40, 60, 0.18)';
    ctx.beginPath();
    ctx.ellipse(2, 26, 46, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    // Sayap belakang (ekor) dan sayap utama.
    ctx.fillStyle = '#c65a1e';
    ctx.beginPath();
    ctx.moveTo(-34, -2); ctx.lineTo(-50, -16); ctx.lineTo(-40, -2); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e86a1e';
    ctx.beginPath();
    ctx.moveTo(-8, 2); ctx.lineTo(-2, -30); ctx.lineTo(10, -28); ctx.lineTo(8, 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d95f16';
    ctx.beginPath();
    ctx.moveTo(-8, 4); ctx.lineTo(2, 30); ctx.lineTo(12, 28); ctx.lineTo(8, 4);
    ctx.closePath();
    ctx.fill();
    // Badan pesawat: jingga dengan garis putih dan aksen teal.
    var body = ctx.createLinearGradient(0, -14, 0, 12);
    body.addColorStop(0, '#ff8a3c');
    body.addColorStop(0.55, '#f26d1d');
    body.addColorStop(1, '#c94f10');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-46, 0);
    ctx.quadraticCurveTo(-30, -13, 6, -11);
    ctx.quadraticCurveTo(38, -9, 48, -1);
    ctx.quadraticCurveTo(50, 3, 40, 6);
    ctx.quadraticCurveTo(0, 12, -38, 8);
    ctx.quadraticCurveTo(-48, 5, -46, 0);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-34, -4, 66, 4);
    ctx.fillStyle = '#0e7d7b';
    ctx.fillRect(-34, 1, 66, 2);
    // Kokpit: kaca biru dengan pantulan.
    ctx.fillStyle = '#bfe6f5';
    ctx.beginPath();
    ctx.moveTo(8, -10);
    ctx.quadraticCurveTo(24, -12, 34, -4);
    ctx.quadraticCurveTo(22, -2, 8, -4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(14, -10); ctx.lineTo(22, -5);
    ctx.stroke();
    // Nomor registrasi.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 9px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ELANG-1', -14, 2);
    // Baling-baling di hidung.
    var px = 48, py = -1;
    ctx.strokeStyle = 'rgba(40, 40, 46, 0.85)';
    ctx.lineWidth = 3;
    var a1 = this.propAngle;
    ctx.beginPath();
    ctx.moveTo(px + Math.cos(a1) * 16, py + Math.sin(a1) * 16);
    ctx.lineTo(px - Math.cos(a1) * 16, py - Math.sin(a1) * 16);
    ctx.moveTo(px + Math.cos(a1 + Math.PI / 2) * 16, py + Math.sin(a1 + Math.PI / 2) * 16);
    ctx.lineTo(px - Math.cos(a1 + Math.PI / 2) * 16, py - Math.sin(a1 + Math.PI / 2) * 16);
    ctx.stroke();
    ctx.fillStyle = '#e8e8e8';
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fill();
    // Lampu navigasi: merah kiri, hijau kanan, berkedip pelan.
    var blink = (Math.sin(time * 4) > 0) ? 1 : 0.25;
    ctx.globalAlpha = blink;
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath(); ctx.arc(-46, -2, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#34e07a';
    ctx.beginPath(); ctx.arc(46, 8, 3, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  };

  global.LangitPlane = Plane;
})(window);
