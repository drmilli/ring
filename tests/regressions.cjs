const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
// Compile application TS with the installed compiler, preserving its @/ aliases.
const resolve = Module._resolveFilename;
Module._resolveFilename = function (id, ...args) {
  return resolve.call(this, id.startsWith('@/') ? path.join(__dirname, '../src', id.slice(2)) : id, ...args);
};
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText, filename);
const sharp = require('sharp');
const { DEFAULT_CONFIGURATION } = require('../src/lib/configurator/configuration.ts');
const { priceOf, demoPriceTable } = require('../src/lib/configurator/pricing.ts');
const { getPriceTable } = require('../src/lib/shopify/products.ts');
const { addConfiguredRing } = require('../src/lib/shopify/cart.ts');
const { normalizePng, MAX_IMAGE_BYTES } = require('../src/lib/engraving-images.ts');
const { readUploadForm, UploadTooLarge } = require('../src/lib/bounded-upload.ts');
const { POST } = require('../src/app/api/engraving-image/route.ts');
const originalFetch = global.fetch;
const originalEnv = { domain: process.env.SHOPIFY_STORE_DOMAIN, token: process.env.SHOPIFY_STOREFRONT_TOKEN };
after(() => {
  global.fetch = originalFetch;
  for (const [key, value] of [['SHOPIFY_STORE_DOMAIN', originalEnv.domain], ['SHOPIFY_STOREFRONT_TOKEN', originalEnv.token]]) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
});
const config = () => structuredClone(DEFAULT_CONFIGURATION);
const variant = (size, amount, availableForSale = true) => ({ id: `v${size}`, availableForSale,
  price: { amount: String(amount), currencyCode: 'EUR' },
  selectedOptions: [{ name: 'Coating', value: 'Palladium' }, { name: 'Size', value: String(size) }] });
const products = (service = { variants: { nodes: [variant(0, 25)] } }) => ({
  p3: { variants: { nodes: [variant(58, 150), variant(60, 190), variant(62, 200, false)] } }, p8: service,
});
function mockShopify(handler) {
  process.env.SHOPIFY_STORE_DOMAIN = 'test.myshopify.com';
  process.env.SHOPIFY_STOREFRONT_TOKEN = 'test';
  global.fetch = async (_url, init) => Response.json({ data: await handler(JSON.parse(init.body), init) });
}
const rawCart = { id: 'cart', checkoutUrl: 'https://example.com/checkout', totalQuantity: 2,
  cost: { subtotalAmount: { amount: '175', currencyCode: 'EUR' } } };

test('exact size prices and sold-out sizes, including engraving totals', async () => {
  mockShopify(() => products());
  const table = await getPriceTable();
  const c = config();
  assert.equal(priceOf(c, table).total, 150);
  c.size = 60;
  c.engraving.band.text = 'Hello';
  assert.equal(priceOf(c, table).total, 215);
  c.size = 62;
  assert.equal(priceOf(c, table).total, undefined);
});
test('missing or sold-out engraving blocks price only for engraved designs', async () => {
  for (const service of [null, { variants: { nodes: [variant(0, 25, false)] } }]) {
    mockShopify(() => products(service));
    const table = await getPriceTable();
    const c = config();
    assert.equal(priceOf(c, table).total, 150);
    c.engraving.band.text = 'Hello';
    assert.equal(priceOf(c, table).total, undefined);
    await assert.rejects(addConfiguredRing(c, 'https://example.com'), /Gravur/);
  }
});
test('Shopify outage never substitutes demo prices', async () => {
  mockShopify(() => { throw new Error('offline'); });
  const log = console.error;
  console.error = () => {};
  try {
    const table = await getPriceTable();
    assert.equal(table.source, 'unavailable');
    assert.equal(priceOf(config(), table).total, undefined);
  } finally { console.error = log; }
  delete process.env.SHOPIFY_STOREFRONT_TOKEN;
  assert.equal((await getPriceTable()).source, 'demo');
  assert.equal(typeof priceOf(config(), demoPriceTable('EUR')).total, 'number');
});
test('cart rechecks availability uncached and includes all engraving charges', async () => {
  const c = config();
  c.engraving.band.text = 'Hello';
  for (const zone of ['face', 'left', 'right']) c.engraving[zone].image = {
    url: 'https://cdn.shopify.com/test.png', invert: false, zoom: 1, x: 0, y: 0, rotate: 0,
  };
  let lines;
  mockShopify(({ query, variables }, init) => {
    if (query.includes('RingProducts')) { assert.equal(init.cache, 'no-store'); return products(); }
    lines = variables.lines;
    return { cartCreate: { cart: rawCart, userErrors: [] } };
  });
  await addConfiguredRing(c, 'https://example.com');
  assert.equal(lines.length, 2);
  assert.equal(lines[1].quantity, 4);
});
test('cart mutation errors are surfaced even with a returned cart', async () => {
  let creates = 0;
  mockShopify(({ query }) => {
    if (query.includes('RingProducts')) return products();
    if (query.includes('query Cart')) return { cart: rawCart };
    if (query.includes('cartLinesAdd')) return { cartLinesAdd: { cart: rawCart, userErrors: [{ message: 'Sold out' }] } };
    creates++;
    return { cartCreate: { cart: rawCart, userErrors: [{ message: 'Sold out' }] } };
  });
  await assert.rejects(addConfiguredRing(config(), 'https://example.com', 'old'), /Sold out/);
  assert.equal(creates, 0);
  await assert.rejects(addConfiguredRing(config(), 'https://example.com'), /Sold out/);
});
test('only a confirmed missing cart is replaced', async () => {
  mockShopify(({ query }) => {
    if (query.includes('RingProducts')) return products();
    if (query.includes('query Cart')) return { cart: null };
    assert.ok(query.includes('cartCreate'));
    return { cartCreate: { cart: rawCart, userErrors: [] } };
  });
  assert.equal((await addConfiguredRing(config(), 'https://example.com', 'expired')).id, 'cart');
});
test('PNG validation decodes pixels, rejects forged/truncated files, strips trailing data', async () => {
  const png = await sharp({ create: { width: 8, height: 8, channels: 4, background: '#fff' } }).png().toBuffer();
  const normalized = await normalizePng(Buffer.concat([png, Buffer.from('untrusted trailing data')]));
  assert.equal((await sharp(normalized).metadata()).width, 8);
  assert.equal(Buffer.from(normalized).includes(Buffer.from('untrusted trailing data')), false);
  await assert.rejects(normalizePng(png.subarray(0, 33)));
  const animationChunk = Buffer.alloc(20);
  animationChunk.writeUInt32BE(8, 0);
  animationChunk.write('acTL', 4);
  animationChunk.writeUInt32BE(2, 8);
  await assert.rejects(normalizePng(Buffer.concat([png.subarray(0, 33), animationChunk, png.subarray(33)])), /Animierte/);
  await assert.rejects(normalizePng(Buffer.alloc(MAX_IMAGE_BYTES + 1)));
  const wide = await sharp({ create: { width: 2401, height: 1, channels: 4, background: '#fff' } }).png().toBuffer();
  await assert.rejects(normalizePng(wide));
});
test('stream limit is enforced without or with misleading Content-Length', async () => {
  for (const headers of [{}, { 'content-length': '1' }]) {
    let cancelled = false;
    const body = new ReadableStream({ pull(controller) { controller.enqueue(new Uint8Array(64)); }, cancel() { cancelled = true; } });
    const req = new Request('https://example.com', { method: 'POST', body, duplex: 'half', headers });
    await assert.rejects(readUploadForm(req, 100), UploadTooLarge);
    assert.equal(cancelled, true);
  }
});
test('multipart parsing accepts bounded bodies; route rejects oversized/malformed uploads', async () => {
  const form = new FormData();
  form.append('image', new Blob(['small']), 'image.png');
  const request = () => new Request('https://example.com', { method: 'POST', body: form });
  assert.equal((await readUploadForm(request(), 4096)).get('image').size, 5);
  assert.equal((await POST(request())).status, 400);
  const oversized = new Request('https://example.com', { method: 'POST', headers: { 'content-length': String(MAX_IMAGE_BYTES * 2) }, body: 'x' });
  assert.equal((await POST(oversized)).status, 413);
});

test('size precedes selection; choosing a signet preserves size and opens customization', () => {
  const { useConfigurator, STEPS } = require('../src/lib/configurator/store.ts');
  const state = () => useConfigurator.getState();
  state().reset();
  assert.equal(state().step, 'size');
  assert.equal(state().modelSelected, false);
  state().setStep('metal');
  assert.equal(state().step, 'size');
  state().setModel('UN-0086');
  assert.equal(state().modelSelected, false);
  state().setSize(64);
  state().setStep(STEPS[1].id);
  state().setModel('UN-0086');
  assert.equal(state().config.size, 64);
  assert.equal(state().modelSelected, true);
  assert.equal(state().step, 'stones');
  state().setStep('model');
  state().setModel('UN-0088');
  assert.equal(state().config.size, 64);
  assert.equal(state().step, 'engraving');
  const saved = structuredClone(state().config);
  state().reset();
  assert.equal(state().step, 'size');
  assert.equal(state().modelSelected, false);
  state().load(saved);
  assert.equal(state().modelSelected, true);
  assert.equal(state().step, 'engraving');
  assert.equal(state().config.size, 64);
  state().reset();
});

test('Admin auth caches, renews and deduplicates expiring tokens, with legacy token support', async () => {
  const { adminAccessToken, adminConfigured } = require('../src/lib/shopify/admin-auth.ts');
  const keys = ['SHOPIFY_ADMIN_TOKEN', 'SHOPIFY_ADMIN_DOMAIN', 'SHOPIFY_CLIENT_ID', 'SHOPIFY_CLIENT_SECRET'];
  const env = keys.map(key => [key, process.env[key]]);
  const now = Date.now;
  let clock = now();
  let requests = 0;
  try {
    delete process.env.SHOPIFY_ADMIN_TOKEN;
    process.env.SHOPIFY_ADMIN_DOMAIN = 'test.myshopify.com';
    process.env.SHOPIFY_CLIENT_ID = 'client';
    process.env.SHOPIFY_CLIENT_SECRET = 'secret';
    Date.now = () => clock;
    global.fetch = async (url, init) => {
      requests++;
      assert.equal(url, 'https://test.myshopify.com/admin/oauth/access_token');
      assert.equal(init.body.get('grant_type'), 'client_credentials');
      assert.equal(init.cache, 'no-store');
      return Response.json({ access_token: `token-${requests}`, expires_in: 86399 });
    };
    assert.equal(adminConfigured(), true);
    assert.deepEqual(await Promise.all([adminAccessToken(), adminAccessToken()]), ['token-1', 'token-1']);
    assert.equal(requests, 1);
    clock += 86400 * 1000;
    assert.equal(await adminAccessToken(), 'token-2');
    process.env.SHOPIFY_ADMIN_TOKEN = 'existing';
    assert.equal(await adminAccessToken(), 'existing');
    assert.equal(requests, 2);
    delete process.env.SHOPIFY_ADMIN_TOKEN;
    process.env.SHOPIFY_CLIENT_SECRET = 'new-secret';
    global.fetch = async () => new Response('sensitive response', { status: 403 });
    await assert.rejects(adminAccessToken(), /authentication failed \(403\)/);
    global.fetch = async () => Response.json({ access_token: 'recovered', expires_in: 86399 });
    assert.equal(await adminAccessToken(), 'recovered');
  } finally {
    Date.now = now;
    for (const [key, value] of env) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});
