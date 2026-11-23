/** Downloading public dataset files and extracting video frames. I/O only. */

import { execFile } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { DATASET_BASE } from './paths';

const run = promisify(execFile);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const exists = (p: string) => stat(p).then(() => true, () => false);

/**
 * Stream `url` to `dest` (atomically, via a temp file). Returns false on 404 so callers can skip missing files;
 * other failures are retried, then thrown.
 */
export async function downloadFile(url: string, dest: string, retries = 3): Promise<boolean> {
  if (await exists(dest)) return true;
  await mkdir(path.dirname(dest), { recursive: true });
  for (let attempt = 0; ; attempt++) {
    const tmp = `${dest}.${process.pid}.tmp`;
    try {
      const res = await fetch(url);
      if (res.status === 404 || res.status === 403) {
        await res.body?.cancel();
        return false;
      }
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} for ${url}`);
      await pipeline(Readable.fromWeb(res.body as never), createWriteStream(tmp));
      await rename(tmp, dest);
      return true;
    } catch (e) {
      await rm(tmp, { force: true });
      if (attempt >= retries) throw e;
      await sleep(500 * 2 ** attempt);
    }
  }
}

export const datasetUrl = (rel: string) => DATASET_BASE + rel;

export async function readDatasetText(cacheRoot: string, rel: string): Promise<string> {
  const dest = path.join(cacheRoot, rel);
  if (!(await downloadFile(datasetUrl(rel), dest))) throw new Error(`Dataset file not found: ${rel}`);
  return readFile(dest, 'utf8');
}

/** Frame count of a raw h264 stream (it has no duration), by decoding it. */
export async function countFrames(video: string, ffprobe = 'ffprobe'): Promise<number> {
  const { stdout } = await run(ffprobe, ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', video]);
  const n = Number(stdout.trim().split(/\s+/)[0]);
  if (!Number.isFinite(n) || n < 1) throw new Error(`Could not count frames in ${video}`);
  return n;
}

/** Extract the frame from the middle of a video as JPEG. */
export async function extractMiddleFrame(video: string, out: string, ffmpeg = 'ffmpeg', ffprobe = 'ffprobe'): Promise<void> {
  const mid = Math.floor((await countFrames(video, ffprobe)) / 2);
  await mkdir(path.dirname(out), { recursive: true });
  await run(ffmpeg, ['-v', 'error', '-y', '-i', video, '-vf', `select=eq(n\\,${mid})`, '-fps_mode', 'passthrough', '-frames:v', '1', '-q:v', '2', out]);
  if (!(await exists(out))) throw new Error(`ffmpeg produced no frame for ${video}`);
}

export async function writeJson(file: string, value: unknown): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(value, null, 2) + '\n');
  await rename(tmp, file);
}
