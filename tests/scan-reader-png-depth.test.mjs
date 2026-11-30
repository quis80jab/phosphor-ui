// Capture-node recordings carry depth as a 16-bit PNG inside a JSON CompressedImage, with the intrinsics in
// an `arachnid.depth_intrinsics` metadata record and no CameraInfo channel. scan-reader must load them as
// depth frames, decode the PNG without losing precision, and deproject a flat wall at the recorded distance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {deflateSync} from 'node:zlib';

globalThis.self ??= globalThis;   // the vendored fzstd UMD publishes itself on `self`
const reader = await import('../dist/vendor/scan-reader/scan-viewer.js');

const W = 8, H = 6, FX = 6, WALL_MM = 1500;

const u8 = v => Uint8Array.of(v);
const u16 = v => { const b = new Uint8Array(2); new DataView(b.buffer).setUint16(0, v, true); return b; };
const u32 = v => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v, true); return b; };
const u64 = v => { const b = new Uint8Array(8); new DataView(b.buffer).setUint32(0, v, true); return b; };
const str = s => { const t = new TextEncoder().encode(s); return [u32(t.length), t]; };
const cat = list => { const flat = list.flat(), out = new Uint8Array(flat.reduce((n, b) => n + b.length, 0)); let o = 0; for (const b of flat) { out.set(b, o); o += b.length; } return out; };

/** A 16-bit greyscale PNG. Each row uses a different filter so all five unfilter paths run. */
function png16(samples, w, h) {
  const be32 = v => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v); return b; };
  const chunk = (type, body) => cat([be32(body.length), new TextEncoder().encode(type), body, be32(0)]);
  const stride = w * 2, raw = new Uint8Array(h * (stride + 1));
  let prev = new Uint8Array(stride);
  for (let y = 0; y < h; y++) {
    const row = new Uint8Array(stride);
    for (let x = 0; x < w; x++) { const v = samples[y * w + x]; row[2 * x] = v >> 8; row[2 * x + 1] = v & 0xff; }
    const filter = y % 5, o = y * (stride + 1);
    raw[o] = filter;
    for (let i = 0; i < stride; i++) {
      const a = i >= 2 ? row[i - 2] : 0, b = prev[i], c = i >= 2 ? prev[i - 2] : 0;
      const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
      raw[o + 1 + i] = (row[i] - pred) & 0xff;
    }
    prev = row;
  }
  const ihdr = cat([be32(w), be32(h), Uint8Array.of(16, 0, 0, 0, 0)]);
  return cat([Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), chunk('IHDR', ihdr), chunk('IDAT', new Uint8Array(deflateSync(raw))), chunk('IEND', new Uint8Array(0))]);
}

/** Magic, header, metadata, one CompressedImage schema, depth channel, messages, data end, footer, magic. */
function captureNodeMcap(meta, frames) {
  const parts = [];
  const record = (op, body) => { const content = cat(body); parts.push(u8(op), u64(content.length), content); };
  const magic = Uint8Array.of(0x89, 0x4d, 0x43, 0x41, 0x50, 0x30, 0x0d, 0x0a);
  parts.push(magic);
  record(0x01, [str(''), str('osdk_bridge_recorder/test')]);
  const pairs = Object.entries(meta).map(([k, v]) => cat([...str(k), ...str(String(v))]));
  const map = cat(pairs);
  record(0x0c, [str('arachnid.depth_intrinsics'), u32(map.length), map]);
  record(0x03, [u16(1), str('arachnid.sensor.CompressedImage'), str('jsonschema'), u32(0)]);
  record(0x04, [u16(1), u16(1), str('/d455/depth_raw'), str('json'), u32(0)]);
  frames.forEach((png, seq) => {
    const body = new TextEncoder().encode(JSON.stringify({timestamp: 100 + seq / 10, frame_id: 'd455_depth_raw', format: 'png', data: Buffer.from(png).toString('base64')}));
    record(0x05, [u16(1), u32(seq), u64(seq * 1e8), u64(seq * 1e8), body]);
  });
  record(0x0f, [u32(0)]);
  record(0x02, [u64(0), u64(0), u32(0)]);
  parts.push(magic);
  return cat(parts);
}

const META = {width: W, height: H, fx: FX, fy: FX, ppx: (W - 1) / 2, ppy: (H - 1) / 2, depth_scale: 0.001, depth_topic: '/d455/depth_raw', depth_encoding: 'png16', aligned_to_color: 'False'};
const fetchOf = bytes => async () => new Response(bytes);

test('decodePng16 returns little-endian Z16 with every sample intact', async () => {
  const samples = Array.from({length: W * H}, (_, i) => (i * 4099 + 17) & 0xffff);
  const img = await reader.decodePng16(png16(samples, W, H));
  assert.equal(img.width, W);
  assert.equal(img.height, H);
  for (let i = 0; i < samples.length; i++) assert.equal(img.data[2 * i] | (img.data[2 * i + 1] << 8), samples[i]);
});

test('a capture-node MCAP loads as depth frames with the metadata intrinsics', async () => {
  const wall = png16(new Array(W * H).fill(WALL_MM), W, H);
  const bytes = captureNodeMcap(META, [wall, wall, wall]);
  const scan = await reader.load('http://test/scan.mcap', {fetchImpl: fetchOf(bytes)});
  assert.equal(scan.frameCount, 3);
  assert.deepEqual(scan.intrinsics, {width: W, height: H, fx: FX, fy: FX, cx: (W - 1) / 2, cy: (H - 1) / 2});
  const pts = reader.deproject(scan._frames[0], scan.intrinsics, {maxPoints: W * H});
  const zs = (pts.positions ?? pts).filter((_, i) => i % 3 === 2);
  assert.ok(zs.length > 0);
  for (const z of zs) assert.ok(Math.abs(Math.abs(z) - WALL_MM / 1000) < 1e-6, `z=${z}`);
});

test('a corrupt PNG frame is dropped, the rest still load', async () => {
  const wall = png16(new Array(W * H).fill(WALL_MM), W, H);
  const broken = wall.slice(0, 40);
  const scan = await reader.load('http://test/scan.mcap', {fetchImpl: fetchOf(captureNodeMcap(META, [wall, broken, wall]))});
  assert.equal(scan.frameCount, 2);
});

test('without the metadata record the old error stands', async () => {
  const {depth_topic, ...rest} = META;
  const wall = png16(new Array(W * H).fill(WALL_MM), W, H);
  await assert.rejects(reader.load('http://test/scan.mcap', {fetchImpl: fetchOf(captureNodeMcap(rest, [wall]))}), /no arachnid\.sensor\.DepthImage channel/);
});
