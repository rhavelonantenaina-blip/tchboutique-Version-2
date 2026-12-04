import assert from 'node:assert/strict';
import test from 'node:test';
import { buildMadaConnectShipmentPayload, normalizeCarrierStatus, resolveMadaConnectConfig } from '../shared/carrier-adapters.ts';

test('MadaConnect only accepts an HTTPS endpoint and builds a minimal shipment payload', () => {
  assert.equal(resolveMadaConnectConfig({ TB_MADACONNECT_API_URL: 'http://carrier.example', TB_MADACONNECT_API_TOKEN: 'token' }), null);
  const config = resolveMadaConnectConfig({ TB_MADACONNECT_API_URL: 'https://carrier.example/api', TB_MADACONNECT_API_TOKEN: 'token' });
  assert.deepEqual(config, { baseUrl: 'https://carrier.example/api', apiToken: 'token' });
  assert.deepEqual(buildMadaConnectShipmentPayload({ trackingNumber: 'TB-001', externalReference: 'CMD-001', recipientName: 'Client', recipientPhone: '+261340000000', destination: 'Antananarivo' }), {
    reference: 'TB-001', merchant_reference: 'CMD-001', recipient: { name: 'Client', phone: '+261340000000', address: 'Antananarivo' },
  });
});

test('MadaConnect carrier statuses map to internal shipment states', () => {
  assert.equal(normalizeCarrierStatus('mada_connect', 'picked_up'), 'handed_to_carrier');
  assert.equal(normalizeCarrierStatus('mada_connect', 'out_for_delivery'), 'in_transit');
});
