import fs from 'fs';

const PNG_HEADER = Buffer.from('89504e470d0a1a0a', 'hex');
const IHDR_DATA = Buffer.concat([
  Buffer.from('0000000d49484452', 'hex'),
  Buffer.from('0802000000', 'hex'), // width=2 height=2
  Buffer.from('0806000000', 'hex'), // bitDepth=8 colorType=6
  Buffer.from('0000000000', 'hex'), // compression, filter, interlace
]);
const IHDR_CRC = 0x7db8920f;
const IHDR_CHUNK = Buffer.concat([
  Buffer.from('00000009', 'hex'),
  IHDR_DATA,
  Buffer.from((IHDR_CRC >>> 24).toString(16).padStart(2, '0'), 'hex'),
]);

console.log('Generate placeholders:', JSON.stringify({pngHeader: PNG_HEADER.length, ihdr: IHDR_CHUNK.length}));
