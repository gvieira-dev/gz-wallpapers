#!/usr/bin/env node
'use strict';

/**
 * GZ Wallpapers — catalog generator.
 *
 * Scans wallpapers/{anime,minimalist,nature}, reads the real dimensions of
 * every JPG/JPEG/PNG/WEBP file (no external dependencies) and writes
 * wallpapers.json at the repository root.
 *
 * The output is deterministic and the file is only rewritten when its
 * content actually changes, so CI never creates empty commits.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const WALLPAPERS_DIR = path.join(ROOT, 'wallpapers');
const OUTPUT_FILE = path.join(ROOT, 'wallpapers.json');

const CATEGORIES = [
  { slug: 'anime', dir: 'anime', label: 'Anime' },
  { slug: 'minimalist', dir: 'minimalist', label: 'Minimalist' },
  { slug: 'nature', dir: 'nature', label: 'Nature' },
];

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const FORMAT_BY_EXTENSION = {
  '.jpg': 'JPG',
  '.jpeg': 'JPEG',
  '.png': 'PNG',
  '.webp': 'WEBP',
};

/* -------------------------------------------------------------------------- */
/* Image dimension readers (pure JS, header parsing only)                     */
/* -------------------------------------------------------------------------- */

function parsePng(buffer) {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buffer.length < 24) return null;
  for (let i = 0; i < signature.length; i++) {
    if (buffer[i] !== signature[i]) return null;
  }
  if (buffer.toString('ascii', 12, 16) !== 'IHDR') return null;
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  if (!width || !height) return null;
  return { width, height };
}

function parseJpeg(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return null;

  let offset = 2;
  while (offset + 3 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }

    let marker = buffer[offset + 1];
    while (marker === 0xff) {
      offset += 1;
      marker = buffer[offset + 1];
    }
    offset += 2;

    // Markers without a payload.
    if (marker === 0x01 || marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) break; // EOI / start of scan
    if (offset + 2 > buffer.length) break;

    const length = buffer.readUInt16BE(offset);
    if (length < 2) break;

    const isStartOfFrame =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);

    if (isStartOfFrame) {
      if (offset + 7 > buffer.length) return null;
      const height = buffer.readUInt16BE(offset + 3);
      const width = buffer.readUInt16BE(offset + 5);
      if (!width || !height) return null;
      return { width, height };
    }

    offset += length;
  }

  return null;
}

function parseWebp(buffer) {
  if (buffer.length < 16) return null;
  if (buffer.toString('ascii', 0, 4) !== 'RIFF') return null;
  if (buffer.toString('ascii', 8, 12) !== 'WEBP') return null;

  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const dataStart = offset + 8;

    if (chunkId === 'VP8X' && dataStart + 10 <= buffer.length) {
      const width = buffer.readUIntLE(dataStart + 4, 3) + 1;
      const height = buffer.readUIntLE(dataStart + 7, 3) + 1;
      if (width && height) return { width, height };
      return null;
    }

    if (chunkId === 'VP8 ' && dataStart + 10 <= buffer.length) {
      const startCode = buffer.readUIntLE(dataStart + 3, 3);
      if (startCode === 0x2a019d) {
        const width = buffer.readUInt16LE(dataStart + 6) & 0x3fff;
        const height = buffer.readUInt16LE(dataStart + 8) & 0x3fff;
        if (width && height) return { width, height };
      }
      return null;
    }

    if (chunkId === 'VP8L' && dataStart + 5 <= buffer.length) {
      if (buffer[dataStart] !== 0x2f) return null;
      const bits = buffer.readUInt32LE(dataStart + 1);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >>> 14) & 0x3fff) + 1;
      if (width && height) return { width, height };
      return null;
    }

    offset = dataStart + chunkSize + (chunkSize % 2);
  }

  return null;
}

function readDimensions(filePath, extension) {
  const buffer = fs.readFileSync(filePath);
  switch (extension) {
    case '.png':
      return parsePng(buffer);
    case '.jpg':
    case '.jpeg':
      return parseJpeg(buffer);
    case '.webp':
      return parseWebp(buffer);
    default:
      return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Catalog generation                                                         */
/* -------------------------------------------------------------------------- */

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

function listCategoryFiles(category) {
  const dirPath = path.join(WALLPAPERS_DIR, category.dir);
  if (!fs.existsSync(dirPath)) {
    console.warn(`[catalog] Pasta nao encontrada, ignorando: wallpapers/${category.dir}`);
    return [];
  }

  return fs
    .readdirSync(dirPath, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((name) => ALLOWED_EXTENSIONS.has(path.extname(name).toLowerCase()))
    .sort((a, b) => collator.compare(a, b));
}

function buildCatalog() {
  const seenPaths = new Set();
  const wallpapers = [];

  for (const category of CATEGORIES) {
    const filenames = listCategoryFiles(category);

    for (const filename of filenames) {
      const extension = path.extname(filename).toLowerCase();
      const baseName = filename.slice(0, filename.length - path.extname(filename).length);
      const absolutePath = path.join(WALLPAPERS_DIR, category.dir, filename);
      const relativePath = `wallpapers/${category.dir}/${filename}`;
      const dedupeKey = relativePath.toLowerCase();

      if (seenPaths.has(dedupeKey)) continue;

      let dimensions = null;
      try {
        dimensions = readDimensions(absolutePath, extension);
      } catch (error) {
        console.warn(`[catalog] Falha ao ler ${relativePath}: ${error.message}`);
      }

      if (!dimensions) {
        console.warn(`[catalog] Dimensoes nao reconhecidas, ignorando: ${relativePath}`);
        continue;
      }

      seenPaths.add(dedupeKey);
      wallpapers.push({
        name: baseName,
        path: relativePath,
        category: category.slug,
        format: FORMAT_BY_EXTENSION[extension],
        width: dimensions.width,
        height: dimensions.height,
        resolution: `${dimensions.width} × ${dimensions.height}`,
      });
    }
  }

  return {
    total: wallpapers.length,
    categories: CATEGORIES.map((category) => category.slug),
    wallpapers,
  };
}

function main() {
  const catalog = buildCatalog();
  const json = `${JSON.stringify(catalog, null, 2)}\n`;

  let previous = '';
  if (fs.existsSync(OUTPUT_FILE)) {
    previous = fs.readFileSync(OUTPUT_FILE, 'utf8');
  }

  if (previous === json) {
    console.log(`[catalog] Sem alteracoes (${catalog.total} wallpapers).`);
    return;
  }

  fs.writeFileSync(OUTPUT_FILE, json, 'utf8');
  console.log(`[catalog] wallpapers.json atualizado com ${catalog.total} wallpapers.`);
}

main();
