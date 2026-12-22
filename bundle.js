// This editor uses a fixed ZIP layout: two UTF-8 files, stored without compression.
const names = ['changes.json', 'review.html'];
const limit = 20 * 1024 * 1024;
const encoder = new TextEncoder();
const tooLarge = 'Файл превышает 20 МБ. Разделите правки на несколько файлов.';
const invalidZip = 'Архив поврежден или имеет другой формат. Выберите исходный ZIP из редактора или файл changes.json.';

const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let i = 0; i < 8; i++) {
    value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  }
  return value;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosTimestamp(iso) {
  const date = new Date(iso);
  const year = date.getUTCFullYear();
  if (!(year >= 1980 && year <= 2107)) return 0x00210000;
  return ((year - 1980) << 25) | ((date.getUTCMonth() + 1) << 21)
    | (date.getUTCDate() << 16) | (date.getUTCHours() << 11)
    | (date.getUTCMinutes() << 5) | (date.getUTCSeconds() >>> 1);
}

function zipParts(files, timestamp) {
  const contents = [];
  const directory = [];
  let offset = 0;
  let directorySize = 0;
  files.forEach((data, index) => {
    const name = encoder.encode(names[index]);
    const local = new DataView(new ArrayBuffer(30 + name.length));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // UTF-8
    local.setUint32(10, timestamp, true);
    local.setUint32(14, crc32(data), true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    new Uint8Array(local.buffer, 30).set(name);
    contents.push(new Uint8Array(local.buffer), data);

    const entry = new DataView(new ArrayBuffer(46 + name.length));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    // Both headers share the fields from version needed to extra field length.
    new Uint8Array(entry.buffer, 6, 26).set(new Uint8Array(local.buffer, 4, 26));
    entry.setUint32(42, offset, true);
    new Uint8Array(entry.buffer, 46).set(name);
    directory.push(new Uint8Array(entry.buffer));
    directorySize += entry.byteLength;
    offset += local.byteLength + data.length;
  });

  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return [...contents, ...directory, new Uint8Array(end.buffer)];
}

function readZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  let offset = 0;
  const files = names.map(name => {
    const start = offset + 30 + name.length;
    if (start > bytes.length) throw new Error(invalidZip);
    const length = view.getUint32(offset + 18, true);
    offset = start + length;
    if (!length || offset > bytes.length) throw new Error(invalidZip);
    return bytes.subarray(start, offset);
  });

  // Only accept the exact headers and directory the editor would generate.
  // This checks both CRCs and rejects alternate paths, flags, extra data and entries.
  offset = 0;
  for (const part of zipParts(files, view.getUint32(10, true))) {
    if (part.buffer !== bytes.buffer && !part.every((byte, i) => byte === bytes[offset + i])) {
      throw new Error(invalidZip);
    }
    offset += part.length;
  }
  if (offset !== bytes.length) throw new Error(invalidZip);
  return files[0];
}

function escapeText(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function fieldValue(value) {
  return escapeText(value) || '<i>Поле пустое</i>';
}

function comment(value) {
  return value ? `<p class="comment"><b>Комментарий</b>${escapeText(value)}</p>` : '';
}

function review({ pages, createdAt, revision }) {
  const date = new Date(createdAt).toLocaleString('ru-RU', {
    timeZone: 'UTC', dateStyle: 'long', timeStyle: 'short',
  });
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Правки SEO для сайта Агропромцифры</title>
<style>
body{margin:0 auto;padding:clamp(16px,5vw,64px);max-width:1080px;color:#143a33;background:white;font:16px/1.5 system-ui,sans-serif;overflow-wrap:anywhere}
h1,h2,h3,p,dl,dd{margin:0}
h1,h2,h3{line-height:1.2}
h1{font-size:clamp(26px,4vw,36px);margin-bottom:10px}
header p,i{color:#48685f}
section{margin-top:42px}
h2{font-size:24px}
.url{font-size:18px;color:#006e65;margin:6px 0 16px}
article{border-top:1px solid #c9ded8;padding:18px 0;break-inside:avoid}
h3{font-size:18px;margin-bottom:12px}
dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px}
dt,b{display:block;color:#48685f;font-size:14px;font-weight:650;margin-bottom:4px}
dl div+div dt{color:#006e65}
dd,.comment{white-space:pre-wrap}
.comment{margin:12px 0}
@media screen and (max-width:640px){dl{grid-template-columns:minmax(0,1fr);gap:12px}}
@media print{body{padding:0;font-size:11pt}header,h2,.url,h3{break-after:avoid}}
</style>
</head>
<body>
<header>
<h1>Правки SEO для сайта Агропромцифры</h1>
<p>Дата выгрузки ${escapeText(date)} UTC</p>
<p>Версия сайта ${escapeText(revision)}</p>
</header>
<main>${pages.map(page => `
<section>
<h2>${escapeText(page.name)}</h2>
<p class="url">${escapeText(page.url)}</p>
${comment(page.comment)}
${page.changes.map(change => `
<article>
<h3>${escapeText(change.label || change.key)}</h3>
<dl>
<div><dt>Было</dt><dd>${fieldValue(change.before)}</dd></div>
<div><dt>Предложение</dt><dd>${fieldValue(change.after)}</dd></div>
</dl>
${comment(change.comment)}
</article>`).join('')}
</section>`).join('')}
</main>
</body>
</html>`;
}

export function makeBundle(payload) {
  const json = encoder.encode(JSON.stringify(payload, null, 2));
  if (json.length > limit) throw new Error(tooLarge);
  const html = encoder.encode(review(payload));
  const parts = zipParts([json, html], dosTimestamp(payload.createdAt));
  if (parts.reduce((sum, part) => sum + part.length, 0) > limit) throw new Error(tooLarge);
  return new Blob(parts, { type: 'application/zip' });
}

export async function readBundle(file) {
  if (!file?.size) throw new Error('Выберите непустой ZIP или JSON с правками.');
  if (file.size > limit) throw new Error(tooLarge);
  let bytes;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    throw new Error('Не удалось прочитать файл. Выберите его заново.');
  }
  const json = bytes[0] === 0x50 && bytes[1] === 0x4b ? readZip(bytes) : bytes;
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(json));
  } catch {
    throw new Error('Не удалось прочитать данные. Выберите ZIP из редактора или файл changes.json в кодировке UTF-8.');
  }
}
