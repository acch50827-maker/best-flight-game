// main.ts — program hand-in "Langit Nusantara" untuk bounty make.fun
// "Make the best flight game" (best-flight-game-20261126-0057).
//
// Tugasnya: menyalin game/ dan screenshots/ dari repository ini ke direktori
// output (MAKEFUN_OUTPUT_DIR, atau /output di grader), lalu menulis
// /output/dossier.json dengan buildDossier dari vendor/makefun-game.ts.
// Node 22 standard library saja; tidak ada network, tidak ada install.

import { buildDossier } from './vendor/makefun-game.ts';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Akar repository: folder yang memuat main.ts ini.
function repoRoot(): string {
  return dirname(fileURLToPath(import.meta.url));
}

// Direktori output: yang diminta lingkungan, atau /output di grader.
function pickOutputDir(): string {
  const fromEnv = process.env.MAKEFUN_OUTPUT_DIR;
  if (fromEnv && fromEnv.length > 0) return fromEnv;
  return '/output';
}

function bootLog(root: string, out: string): void {
  console.log(`Langit Nusantara hand-in: repo=${root} out=${out}`);
}

// Pastikan entrypoint game ada sebelum menyalin apa pun.
function requireGameEntrypoint(root: string): void {
  const index = join(root, 'game', 'index.html');
  if (!existsSync(index) || !statSync(index).isFile()) {
    throw new Error(`game/index.html tidak ditemukan di ${root}`);
  }
}

// Hitung file (bukan direktori) di bawah satu folder, rekursif.
function countFiles(dir: string): number {
  let total = 0;
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) total += countFiles(path);
    else total += 1;
  }
  return total;
}

// Salin satu folder secara rekursif (timpa bila sudah ada).
function copyFolder(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
}

// Validasi screenshot: harus ada 3-4 gambar, masing-masing <= 256 KiB,
// dan yang pertama menurut urutan nama adalah gambar sampul (1-*.jpg).
function requireScreenshots(root: string): string[] {
  const dir = join(root, 'screenshots');
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    throw new Error(`screenshots/ tidak ditemukan di ${root}`);
  }
  const names = readdirSync(dir)
    .filter((n) => /\.(png|jpe?g)$/i.test(n))
    .sort();
  if (names.length < 3 || names.length > 4) {
    throw new Error(`screenshots/ harus berisi 3-4 gambar, ditemukan ${names.length}`);
  }
  if (!/^1-/.test(names[0])) {
    throw new Error(`gambar sampul harus bernama 1-*, ditemukan ${names[0]}`);
  }
  for (const name of names) {
    const size = statSync(join(dir, name)).size;
    console.log(`screenshot ${name}: ${size} byte`);
    if (size > 262144) {
      throw new Error(`screenshot ${name} melebihi 256 KiB (${size} byte)`);
    }
  }
  return names;
}

function main(): void {
  const root = repoRoot();
  const out = pickOutputDir();
  bootLog(root, out);
  requireGameEntrypoint(root);
  const shotNames = requireScreenshots(root);

  mkdirSync(out, { recursive: true });
  // Bersihkan hasil hand-in sebelumnya di direktori yang sama.
  for (const name of ['game', 'screenshots', 'dossier.json']) {
    const target = join(out, name);
    if (existsSync(target)) rmSync(target, { recursive: true, force: true });
  }

  const gameFiles = countFiles(join(root, 'game'));
  console.log(`menyalin game/ (${gameFiles} file) dan screenshots/ (${shotNames.length} file)`);
  copyFolder(join(root, 'game'), join(out, 'game'));
  copyFolder(join(root, 'screenshots'), join(out, 'screenshots'));

  const dossier = buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`dossier.json ditulis (${dossier.length} byte)`);
  console.log('hand-in selesai');
}

main();
