import assert from 'node:assert/strict';
import test from 'node:test';
import { crc32, createZipBytes } from '../src/lib/zip.ts';
import {
  MAX_FILE_SIZE_BYTES,
  detectImageFormatFromBuffer,
  isValidResourceId,
  removeTagFromList,
  renameTagInList,
  sanitizeAlbumName,
  sanitizeFilename,
  sanitizeTags,
  validateImageUpload,
} from '../src/server/validation.ts';

const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const JPEG_HEADER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const WEBP_HEADER = Buffer.from('RIFF1234WEBP', 'ascii');
const GIF_HEADER = Buffer.from('GIF89a123456', 'ascii');

test('detectImageFormatFromBuffer recognizes valid signatures', () => {
  assert.equal(detectImageFormatFromBuffer(PNG_HEADER)?.mimeType, 'image/png');
  assert.equal(detectImageFormatFromBuffer(JPEG_HEADER)?.mimeType, 'image/jpeg');
  assert.equal(detectImageFormatFromBuffer(WEBP_HEADER)?.mimeType, 'image/webp');
  assert.equal(detectImageFormatFromBuffer(GIF_HEADER)?.mimeType, 'image/gif');
});

test('validateImageUpload rejects spoofed executable disguised as PNG', () => {
  const exeBytes = Buffer.from('MZ\x90\x00\x03\x00\x00\x00\x04\x00\x00\x00', 'binary');
  const result = validateImageUpload({
    buffer: exeBytes,
    declaredMimeType: 'image/png',
    filename: 'payload.png',
  });
  assert.equal(result.valid, false);
  if (!result.valid) {
    assert.equal(result.status, 415);
  }
});

test('validateImageUpload rejects MIME mismatch', () => {
  const result = validateImageUpload({
    buffer: PNG_HEADER,
    declaredMimeType: 'image/jpeg',
    filename: 'photo.jpg',
  });
  assert.equal(result.valid, false);
  if (!result.valid) {
    assert.equal(result.status, 415);
  }
});

test('validateImageUpload rejects files over 10 MB limit', () => {
  const result = validateImageUpload({
    buffer: PNG_HEADER,
    declaredMimeType: 'image/png',
    filename: 'huge.png',
    totalSizeBytes: MAX_FILE_SIZE_BYTES + 1,
  });
  assert.equal(result.valid, false);
  if (!result.valid) {
    assert.equal(result.status, 413);
  }
});

test('validateImageUpload accepts valid PNG and sanitizes path traversal filenames', () => {
  const result = validateImageUpload({
    buffer: PNG_HEADER,
    declaredMimeType: 'image/png',
    filename: '../../etc/my photo?.png',
    width: 1200,
    height: 900,
  });
  assert.equal(result.valid, true);
  if (result.valid) {
    assert.equal(result.filename, 'my-photo.png');
    assert.equal(result.extension, 'png');
    assert.equal(result.width, 1200);
    assert.equal(result.height, 900);
  }
});

test('sanitizeFilename and isValidResourceId guard path safety', () => {
  assert.equal(sanitizeFilename('../secret/test image.jpg'), 'test-image.jpg');
  assert.equal(isValidResourceId('img_123-abc'), true);
  assert.equal(isValidResourceId('../etc/passwd'), false);
});

test('sanitizeAlbumName normalizes unsafe characters and defaults empty names to Unsorted', () => {
  assert.equal(sanitizeAlbumName(''), 'Unsorted');
  assert.equal(sanitizeAlbumName(null), 'Unsorted');
  assert.equal(sanitizeAlbumName('  Studio / Shots <2026>  '), 'Studio Shots 2026');
  assert.equal(sanitizeAlbumName('A'.repeat(90)).length, 60);
});

test('sanitizeTags deduplicates, lowercases, strips # prefixes, and caps at 10 tags', () => {
  const tags = sanitizeTags([
    '#Camera',
    'camera',
    '  Studio Shot ',
    't3',
    't4',
    't5',
    't6',
    't7',
    't8',
    't9',
    't10',
    't11',
  ]);
  assert.deepEqual(tags, ['camera', 'studio-shot', 't3', 't4', 't5', 't6', 't7', 't8', 't9', 't10']);
  assert.deepEqual(sanitizeTags('#Hero, DARK, #hero'), ['hero', 'dark']);
});

test('renameTagInList and removeTagFromList rename, merge-deduplicate, and delete tags safely', () => {
  const renamed = renameTagInList(['camera', 'dark'], 'camera', '#Studio Gear');
  assert.equal(renamed.changed, true);
  assert.deepEqual(renamed.nextTags, ['studio-gear', 'dark']);

  // Merging when target already exists deduplicates without leaving duplicates
  const merged = renameTagInList(['camera', 'featured', 'dark'], 'camera', 'featured');
  assert.equal(merged.changed, true);
  assert.deepEqual(merged.nextTags, ['featured', 'dark']);

  // Unrelated tag list stays unchanged
  const untouched = renameTagInList(['portrait'], 'camera', 'gear');
  assert.equal(untouched.changed, false);
  assert.deepEqual(untouched.nextTags, ['portrait']);

  const removed = removeTagFromList(['camera', 'dark'], 'camera');
  assert.equal(removed.changed, true);
  assert.deepEqual(removed.nextTags, ['dark']);
});

test('crc32 and createZipBytes produce a valid ZIP archive with deduplicated filenames', () => {
  // Standard IEEE 802.3 CRC-32 check vector: "123456789" -> 0xcbf43926
  const checkVector = new TextEncoder().encode('123456789');
  assert.equal(crc32(checkVector), 0xcbf43926);

  const zipBytes = createZipBytes([
    { name: 'shot.png', data: new Uint8Array(PNG_HEADER), modifiedAt: new Date('2026-01-15T10:00:00Z') },
    { name: 'shot.png', data: new Uint8Array(WEBP_HEADER), modifiedAt: new Date('2026-01-15T10:05:00Z') },
  ]);

  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  // Local File Header signature PK\x03\x04
  assert.equal(view.getUint32(0, true), 0x04034b50);
  // End of Central Directory signature PK\x05\x06 at tail (22 bytes)
  const eocdOffset = zipBytes.length - 22;
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50);
  assert.equal(view.getUint16(eocdOffset + 8, true), 2);
  assert.equal(view.getUint16(eocdOffset + 10, true), 2);

  // Verify deduplicated filename appears in archive
  const archiveText = new TextDecoder().decode(zipBytes);
  assert.equal(archiveText.includes('shot.png'), true);
  assert.equal(archiveText.includes('shot (2).png'), true);
});

