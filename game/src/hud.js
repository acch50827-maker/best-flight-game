// hud.js — instrumen kokpit dan HUD Langit Nusantara.
// Semua instrumen digambar di kanvas: pita kecepatan, pita ketinggian,
// kompas heading, horizon buatan, pengukur bahan bakar, skor, dan lampu peringatan.
// Instrumen "menyala": angka dan jarum digambar terang di atas panel gelap.

(function (global) {
  'use strict';

  var W = 1280, H = 720;

  function panel(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(10, 18, 28, 0.82)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(140, 220, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function litText(ctx, text, x, y, size, color, align) {
    ctx.font = 'bold ' + size + 'px "Segoe UI", sans-serif';
    ctx.textAlign = align || 'left';
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.shadowBlur = 0;
  }

  // Pita vertikal: nilai tengah besar, tick di sekelilingnya.
  function tape(ctx, x, y, w, h, value, step, unit, color) {
    panel(ctx, x, y, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    var midY = y + h / 2;
    var pxPerUnit = h / (step * 6);
    var base = Math.floor(value / step) * step;
    ctx.font = '12px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    for (var v = base - step * 3; v <= base + step * 3; v += step) {
      var vy = midY - (v - value) * pxPerUnit;
      if (vy < y + 8 || vy > y + h - 8) continue;
      ctx.strokeStyle = 'rgba(180, 230, 255, 0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 6, vy);
      ctx.lineTo(x + 16, vy);
      ctx.stroke();
      ctx.fillStyle = 'rgba(200, 235, 255, 0.9)';
      ctx.fillText(String(v), x + 20, vy + 4);
    }
    ctx.restore();
    // Kotak nilai tengah.
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x - 4, midY - 15, w + 8, 30, 4);
    ctx.fill();
    ctx.fillStyle = '#06121d';
    ctx.font = 'bold 16px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(value)), x + w / 2, midY + 6);
    ctx.fillStyle = 'rgba(200, 235, 255, 0.9)';
    ctx.font = '11px "Segoe UI", sans-serif';
    ctx.fillText(unit, x + w / 2, y + h - 6);
  }

  // Horizon buatan: bola biru-cokelat yang miring mengikuti pitch dan bank.
  function artificialHorizon(ctx, cx, cy, r, pitch, bank) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(bank * 0.6);
    var offset = pitch * 60;
    ctx.fillStyle = '#3d8fd1';
    ctx.fillRect(-r - 4, -r - 4 + offset, r * 2 + 8, r + 4 - offset);
    ctx.fillStyle = '#8a5a34';
    ctx.fillRect(-r - 4, offset, r * 2 + 8, r + 4 - offset);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r, offset);
    ctx.lineTo(r, offset);
    ctx.stroke();
    ctx.restore();
    // Sayap tetap (simbol pesawat) dan ring luar.
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.62, cy);
    ctx.lineTo(cx - r * 0.18, cy);
    ctx.moveTo(cx + r * 0.18, cy);
    ctx.lineTo(cx + r * 0.62, cy);
    ctx.stroke();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(180, 230, 255, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Kompas horizontal: pita heading dengan 090° (Timur) di tengah saat terbang lurus.
  function compass(ctx, x, y, w, headingDeg) {
    panel(ctx, x, y, w, 44);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, 44);
    ctx.clip();
    var midX = x + w / 2;
    var pxPerDeg = 3;
    var base = Math.floor(headingDeg / 10) * 10;
    ctx.font = 'bold 12px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    for (var d = base - 40; d <= base + 40; d += 10) {
      var dx = midX + (d - headingDeg) * pxPerDeg;
      if (dx < x + 8 || dx > x + w - 8) continue;
      var norm = ((d % 360) + 360) % 360;
      var label = String(norm).padStart(3, '0');
      if (norm === 0) label = 'N';
      if (norm === 90) label = 'E';
      if (norm === 180) label = 'S';
      if (norm === 270) label = 'W';
      ctx.fillStyle = norm % 90 === 0 ? '#ffd23e' : 'rgba(200, 235, 255, 0.9)';
      ctx.fillText(label, dx, y + 18);
      ctx.strokeStyle = 'rgba(180, 230, 255, 0.6)';
      ctx.beginPath();
      ctx.moveTo(dx, y + 24);
      ctx.lineTo(dx, y + 32);
      ctx.stroke();
    }
    ctx.restore();
    // Penanda tengah.
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(midX, y + 2);
    ctx.lineTo(midX - 6, y + 12);
    ctx.lineTo(midX + 6, y + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#06121d';
    ctx.font = 'bold 13px "Segoe UI", sans-serif';
    ctx.fillText('HDG ' + String(Math.round(headingDeg)).padStart(3, '0') + '°', midX, y + 40);
  }

  function drawFuelGauge(ctx, x, y, w, fuel, lowFuel) {
    panel(ctx, x, y, w, 56);
    ctx.fillStyle = 'rgba(200, 235, 255, 0.9)';
    ctx.font = 'bold 12px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('FUEL', x + 10, y + 17);
    var barX = x + 10, barY = y + 24, barW = w - 20, barH = 12;
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 6);
    ctx.fill();
    var frac = Math.max(0, Math.min(1, fuel / 100));
    var col = frac > 0.5 ? '#4ade80' : (frac > 0.25 ? '#ffd23e' : '#ff5a4e');
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW * frac, barH, 6);
    ctx.fill();
    ctx.fillStyle = lowFuel ? '#ff5a4e' : 'rgba(200, 235, 255, 0.9)';
    ctx.font = 'bold 13px "Segoe UI", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(Math.round(fuel) + '%', x + w - 10, y + 17);
    if (lowFuel) {
      ctx.textAlign = 'left';
      litText(ctx, '⚠ LOW FUEL', x + 10, y + 52, 12, '#ff5a4e');
    }
  }

  function drawHud(ctx, s) {
    // Bar atas: misi, skor, cincin, waktu, nyawa.
    panel(ctx, 12, 10, W - 24, 46);
    litText(ctx, '✈ ' + s.mission.name.toUpperCase(), 26, 40, 17, '#8fe3ff');
    litText(ctx, 'SKOR ' + s.score, 330, 40, 17, '#ffd23e');
    litText(ctx, 'CINCIN ' + s.ringsPassed + '/' + s.ringsTotal, 520, 40, 17, '#8fe3ff');
    var t = Math.max(0, Math.ceil(s.timeLeft));
    var mm = Math.floor(t / 60), ss = String(t % 60).padStart(2, '0');
    litText(ctx, '⏱ ' + mm + ':' + ss, 700, 40, 17, t < 30 ? '#ff5a4e' : '#8fe3ff');
    // Nyawa: hati.
    for (var i = 0; i < 3; i++) {
      ctx.font = '20px "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = i < s.lives ? '#ff5a6e' : 'rgba(255,255,255,0.25)';
      ctx.fillText('♥', 1060 + i * 30, 42);
    }
    litText(ctx, 'MISI ' + s.mission.id + '/3', 1160, 40, 14, '#8fe3ff');

    // Pita kecepatan (kiri) dan ketinggian (kanan).
    tape(ctx, 12, 150, 86, 240, s.speedKmh, 20, 'km/h', '#35c4ff');
    tape(ctx, W - 98, 150, 86, 240, s.altitudeM, 50, 'meter', '#35c4ff');

    // Panel kokpit bawah: horizon, kompas, throttle, bahan bakar.
    panel(ctx, 12, H - 108, W - 24, 96);
    artificialHorizon(ctx, 120, H - 60, 36, s.pitch, s.bank);
    litText(ctx, 'ATTITUDE', 84, H - 14, 10, 'rgba(200,235,255,0.8)', 'center');
    compass(ctx, 200, H - 96, 300, s.headingDeg);
    // Throttle.
    ctx.fillStyle = 'rgba(200, 235, 255, 0.9)';
    ctx.font = 'bold 12px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('THR', 530, H - 78);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.beginPath();
    ctx.roundRect(530, H - 70, 150, 12, 6);
    ctx.fill();
    ctx.fillStyle = s.boost ? '#ff9f2e' : '#4ade80';
    ctx.beginPath();
    ctx.roundRect(530, H - 70, 150 * s.throttle, 12, 6);
    ctx.fill();
    litText(ctx, Math.round(s.throttle * 100) + '%' + (s.boost ? ' BOOST' : ''), 530, H - 38, 13, s.boost ? '#ff9f2e' : '#8fe3ff');
    litText(ctx, 'VERT ' + (s.vspeed >= 0 ? '+' : '') + s.vspeed + ' m/s', 530, H - 20, 12, '#8fe3ff');
    drawFuelGauge(ctx, 720, H - 96, 220, s.fuel, s.lowFuel);
    // Lampu peringatan.
    var warnY = H - 60;
    drawLamp(ctx, 980, warnY, 'STALL', s.stall, '#ff5a4e');
    drawLamp(ctx, 1060, warnY, 'BADAI', s.inStorm, '#ffd23e');
    drawLamp(ctx, 1140, warnY, 'MESIN', !s.engineOn, '#ff5a4e');
    litText(ctx, 'Langit Nusantara', 1210, H - 20, 11, 'rgba(200,235,255,0.6)', 'center');
  }

  function drawLamp(ctx, x, y, label, on, color) {
    ctx.fillStyle = on ? color : 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fill();
    if (on) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.fillStyle = on ? color : 'rgba(200,235,255,0.55)';
    ctx.font = 'bold 10px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y + 26);
  }

  // Teks tengah layar (pesan sementara seperti "CINCIN! +100").
  function drawToast(ctx, toast, time) {
    if (!toast) return;
    var age = time - toast.at;
    if (age > 1.6) return;
    var alpha = age < 0.2 ? age / 0.2 : (age > 1.1 ? (1.6 - age) / 0.5 : 1);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.font = 'bold 30px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = toast.color;
    ctx.shadowBlur = 16;
    ctx.fillStyle = toast.color;
    ctx.fillText(toast.text, W / 2, 150);
    ctx.restore();
  }

  global.LangitHud = { drawHud: drawHud, drawToast: drawToast };
})(window);
