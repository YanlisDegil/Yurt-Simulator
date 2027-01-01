#!/usr/bin/env node
/**
 * PNG KODLAYICI / ÇÖZÜCÜ (r14) — sıfır bağımlılık, yalnız Node `zlib`.
 *
 * Neden var: NPC normal map'i GLB'nin içine **gömülü PNG** olarak yazılır
 * (`glTF` `images[].bufferView`). Harici doku dosyası yok kuralı korunur,
 * fakat harita artık gerçek bir görsel: Blender/başka araçlar da açabilir.
 * Testler aynı dosyayı çözüp piksel doğruluğunu denetler.
 *
 * Desteklenen alt küme: 8-bit RGBA (renk türü 6), filtre 0. Bu, üreticinin
 * yazdığı biçimdir; keyfî PNG okumak iddia edilmez.
 */

import { deflateSync, inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, payload) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(payload.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, payload])), 0);
  return Buffer.concat([length, typeBuffer, payload, crc]);
}

/**
 * RGBA8 pikselleri PNG'ye çevirir.
 * @param {number} width
 * @param {number} height
 * @param {Uint8Array|Buffer} rgba uzunluk = width * height * 4
 * @returns {Buffer}
 */
export function encodePng(width, height, rgba) {
  if (rgba.length !== width * height * 4) {
    throw new Error(`PNG piksel uzunluğu tutarsız: ${rgba.length} ≠ ${width * height * 4}`);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit derinliği
  header[9] = 6; // RGBA
  header[10] = 0; // deflate
  header[11] = 0; // filtre 0
  header[12] = 0; // interlace yok

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let row = 0; row < height; row += 1) {
    raw[row * (stride + 1)] = 0; // filtre tipi: none
    Buffer.from(rgba.buffer ?? rgba, rgba.byteOffset ?? 0, rgba.length).copy(
      raw,
      row * (stride + 1) + 1,
      row * stride,
      row * stride + stride
    );
  }

  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', header),
    // sRGB + gAMA: normal map lineer veridir; renk yönetimi karışmasın diye
    // yalnız sRGB işareti yazılmaz, ham piksel bırakılır.
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

/**
 * `encodePng` çıktısını çözer (8-bit RGBA, filtre 0).
 * @param {Buffer} buffer
 * @returns {{width: number, height: number, data: Uint8Array}}
 */
export function decodePng(buffer) {
  if (!buffer.subarray(0, 8).equals(SIGNATURE)) throw new Error('PNG imzası yanlış');
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idat = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const payload = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = payload.readUInt32BE(0);
      height = payload.readUInt32BE(4);
      bitDepth = payload[8];
      colorType = payload[9];
    } else if (type === 'IDAT') {
      idat.push(payload);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  if (bitDepth !== 8 || colorType !== 6) throw new Error(`Desteklenmeyen PNG biçimi: ${bitDepth}/${colorType}`);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  if (raw.length !== (stride + 1) * height) throw new Error('PNG veri uzunluğu tutarsız');
  const data = new Uint8Array(width * height * 4);
  for (let row = 0; row < height; row += 1) {
    const filter = raw[row * (stride + 1)];
    if (filter !== 0) throw new Error(`Desteklenmeyen PNG filtresi: ${filter}`);
    raw.copy(data, row * stride, row * (stride + 1) + 1, row * (stride + 1) + 1 + stride);
  }
  return { width, height, data };
}
