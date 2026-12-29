import { test } from 'node:test';
import assert from 'node:assert/strict';
import { geocodeAddress, parseCoords } from '../src/routes/geo.js';

test('parseCoords acepta objetos y cadenas lat,lng', () => {
  assert.deepEqual(parseCoords({ lat: 27.5, lng: -99.5 }), { lat: 27.5, lng: -99.5 });
  assert.deepEqual(parseCoords('27.5, -99.5'), { lat: 27.5, lng: -99.5 });
  assert.equal(parseCoords({ lat: 95, lng: 0 }), null);
  assert.equal(parseCoords('invalida'), null);
  assert.equal(parseCoords(null), null);
});

test('geocodeAddress interpreta correctamente las coordenadas GeoJSON de Photon', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    assert.match(String(url), /photon\.komoot\.io\/api/);
    return {
      ok: true,
      json: async () => ({ features: [{
        geometry: { coordinates: [-99.5, 27.5] },
        properties: { name: 'Calle Central', city: 'Nuevo Laredo' },
      }] }),
    };
  };
  try {
    const point = await geocodeAddress('Calle Central, Nuevo Laredo, test photon');
    assert.equal(point.lat, 27.5);
    assert.equal(point.lng, -99.5);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
