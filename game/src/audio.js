// audio.js — semua suara Langit Nusantara disintesis dengan WebAudio.
// Tidak ada file suara: mesin, angin, lonceng cincin, tabrakan, dan musik menu
// dibuat dari osilator dan noise yang dibentuk di sini.

(function (global) {
  'use strict';

  // Satu sumber noise putih yang dipakai ulang untuk angin dan ledakan.
  function makeNoiseBuffer(ctx) {
    var len = ctx.sampleRate * 2;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  // Nada sederhana: frekuensi, durasi, jenis gelombang, volume, dan slide.
  function tone(ctx, out, freq, dur, type, vol, slideTo, delay) {
    var t0 = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(out);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function SoundEngine() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.windSrc = null;
    this.windGain = null;
    this.windFilter = null;
    this.noiseBuf = null;
    this.musicTimer = null;
    this.musicStep = 0;
  }

  // Dipanggil dari gestur pengguna pertama (klik / tombol) agar AudioContext diizinkan.
  SoundEngine.prototype.unlock = function () {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this.noiseBuf = makeNoiseBuffer(this.ctx);

    // Dengung mesin: dua osilator sawtooth yang sedikit detune + lowpass.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc2.type = 'sawtooth';
    this.engineOsc.frequency.value = 62;
    this.engineOsc2.frequency.value = 62 * 1.007;
    var engineFilter = this.ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 320;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(engineFilter);
    this.engineOsc2.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.engineOsc2.start();

    // Angin: noise putih melalui bandpass yang frekuensinya mengikuti kecepatan.
    this.windSrc = this.ctx.createBufferSource();
    this.windSrc.buffer = this.noiseBuf;
    this.windSrc.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 420;
    this.windFilter.Q.value = 0.8;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    this.windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    this.windSrc.start();
  };

  SoundEngine.prototype.setMuted = function (muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  };

  // Dipanggil tiap frame saat terbang: throttle 0..1, speedKmh, dan apakah mesin hidup.
  SoundEngine.prototype.updateFlight = function (throttle, speedKmh, engineOn) {
    if (!this.ctx) return;
    var t = this.ctx.currentTime;
    var hum = engineOn ? 0.05 + throttle * 0.075 : 0;
    this.engineGain.gain.setTargetAtTime(hum, t, 0.1);
    var freq = engineOn ? 52 + throttle * 46 : 40;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.1);
    this.engineOsc2.frequency.setTargetAtTime(freq * 1.007, t, 0.1);
    var wind = Math.min(0.16, Math.max(0, (speedKmh - 60) / 900));
    this.windGain.gain.setTargetAtTime(engineOn ? wind : wind * 0.4, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(320 + speedKmh * 2.2, t, 0.15);
  };

  SoundEngine.prototype.ring = function () {
    if (!this.ctx) return;
    tone(this.ctx, this.master, 880, 0.16, 'sine', 0.22);
    tone(this.ctx, this.master, 1318, 0.28, 'sine', 0.18, null, 0.07);
  };

  SoundEngine.prototype.star = function () {
    if (!this.ctx) return;
    tone(this.ctx, this.master, 1174, 0.1, 'triangle', 0.16);
    tone(this.ctx, this.master, 1568, 0.14, 'triangle', 0.14, null, 0.05);
  };

  SoundEngine.prototype.fuel = function () {
    if (!this.ctx) return;
    tone(this.ctx, this.master, 392, 0.12, 'square', 0.08);
    tone(this.ctx, this.master, 523, 0.16, 'square', 0.08, null, 0.08);
  };

  SoundEngine.prototype.crash = function () {
    if (!this.ctx) return;
    var t0 = this.ctx.currentTime;
    var src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    var filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(900, t0);
    filt.frequency.exponentialRampToValueAtTime(90, t0 + 0.5);
    var g = this.ctx.createGain();
    g.gain.setValueAtTime(0.5, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + 0.6);
    tone(this.ctx, this.master, 110, 0.5, 'sine', 0.3, 38);
  };

  SoundEngine.prototype.land = function () {
    if (!this.ctx) return;
    var notes = [523, 659, 784, 1046];
    for (var i = 0; i < notes.length; i++) {
      tone(this.ctx, this.master, notes[i], 0.22, 'triangle', 0.2, null, i * 0.11);
    }
  };

  SoundEngine.prototype.click = function () {
    if (!this.ctx) return;
    tone(this.ctx, this.master, 660, 0.06, 'square', 0.07);
  };

  SoundEngine.prototype.warning = function () {
    if (!this.ctx) return;
    tone(this.ctx, this.master, 220, 0.18, 'square', 0.09, 180);
  };

  // Musik menu: arpeggio pentatonik pelan, dijadwalkan dengan setInterval.
  var MENU_NOTES = [262, 294, 330, 392, 440, 392, 330, 294];
  SoundEngine.prototype.startMenuMusic = function () {
    if (!this.ctx || this.musicTimer) return;
    var self = this;
    this.musicTimer = setInterval(function () {
      if (self.muted) return;
      var n = MENU_NOTES[self.musicStep % MENU_NOTES.length];
      tone(self.ctx, self.master, n, 0.5, 'triangle', 0.05);
      tone(self.ctx, self.master, n / 2, 0.5, 'sine', 0.04);
      self.musicStep++;
    }, 320);
  };

  SoundEngine.prototype.stopMenuMusic = function () {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  };

  global.LangitAudio = SoundEngine;
})(window);
