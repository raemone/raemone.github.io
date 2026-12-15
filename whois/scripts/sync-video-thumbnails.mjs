/**
 * Downloads a poster image for each video in src/data/videos.json and stores
 * a resized copy under public/images/videos/<youtubeId>.webp.
 *
 * The speaking and home pages show this local copy behind the play button,
 * so the poster loads no image from YouTube: nothing is fetched from YouTube
 * until the visitor presses play. Run after adding a video:
 *
 *   npm run sync:video-thumbnails
 *
 * Existing posters are kept; pass --force to download them again.
 */
import { mkdir, readFile, readdir, stat, unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const videosFile = resolve(root, 'src/data/videos.json');
const outDir = resolve(root, 'public/images/videos');
const force = process.argv.includes('--force');

// Largest first. maxresdefault is missing on some videos, and YouTube then
// answers 404, so the next size is tried.
const SIZES = ['maxresdefault', 'sddefault', 'hqdefault'];
const WIDTH = 960;
const HEIGHT = 540;

async function fetchWithTimeout(url, ms = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

async function downloadThumbnail(youtubeId) {
  for (const size of SIZES) {
    const response = await fetchWithTimeout(`https://i.ytimg.com/vi/${youtubeId}/${size}.jpg`);
    if (response.ok) return Buffer.from(await response.arrayBuffer());
  }
  throw new Error(`No thumbnail found for ${youtubeId}`);
}

const videos = JSON.parse(await readFile(videosFile, 'utf8'));
await mkdir(outDir, { recursive: true });

const wanted = new Set();
for (const video of videos) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(video.youtubeId)) throw new Error(`Invalid youtubeId: ${video.youtubeId}`);
  const file = `${video.youtubeId}.webp`;
  wanted.add(file);
  const target = resolve(outDir, file);
  if (!force && (await exists(target))) {
    console.log(`kept   ${file}`);
    continue;
  }
  const source = await downloadThumbnail(video.youtubeId);
  // Cover-crop to 16:9: hqdefault and sddefault are 4:3 with letterbox bars.
  const image = await sharp(source).resize(WIDTH, HEIGHT, { fit: 'cover' }).webp({ quality: 74 }).toBuffer();
  await writeFile(target, image);
  console.log(`wrote  ${file} (${Math.round(image.length / 1024)} KB)`);
}

// Remove posters for videos no longer listed.
for (const file of await readdir(outDir)) {
  if (file.endsWith('.webp') && !wanted.has(file)) {
    await unlink(resolve(outDir, file));
    console.log(`removed ${file}`);
  }
}
