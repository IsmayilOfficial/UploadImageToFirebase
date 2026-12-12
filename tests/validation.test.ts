import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_FILE_SIZE_BYTES,
  detectImageFormatFromBuffer,
  isValidResourceId,
  sanitizeFilename,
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
