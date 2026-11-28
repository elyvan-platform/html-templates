import zlib from "node:zlib";
import { checkName, crc32, encodeZip, parseZip } from "./customizer/zip-core.mjs";

export { crc32 };

export function createZip(entries) {
  return Buffer.from(encodeZip(entries.map(({ name, data }) => {
    checkName(name);
    const bytes = Buffer.isBuffer(data) ? data : Buffer.from(data);
    return { name, data: bytes, deflated: zlib.deflateRawSync(bytes, { level: 9 }) };
  })));
}

export function readZip(buffer) {
  return parseZip(buffer).map(({ name, method, raw, crc, size }) => {
    let data;
    if (method === 0) data = Buffer.from(raw.buffer, raw.byteOffset, raw.byteLength);
    else if (method === 8) data = zlib.inflateRawSync(raw);
    else throw new Error(`Método de compressão não suportado: ${method}`);
    if (data.length !== size || crc32(data) !== crc) throw new Error(`CRC inválido: ${name}`);
    return { name, data };
  });
}
