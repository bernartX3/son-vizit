import assert from 'node:assert/strict';
import { test } from 'node:test';

// Modül, tarayıcının çıkış seçmeyi destekleyip desteklemediğine yüklenirken bakar.
globalThis.AudioContext = class {
  state = 'running';
  sinkId = '';
  calls = [];
  async setSinkId(id) {
    this.calls.push(id);
    if (id === 'çıkarılmış') throw new DOMException('yok', 'NotFoundError');
    this.sinkId = id;
  }
};
const { canChooseOutput, routeOutput } = await import('../client/src/audio/output.js');

test('ses seçilen aygıta gider, aygıt yoksa varsayılana döner', async () => {
  const ctx = new AudioContext();
  assert.equal(canChooseOutput, true);
  await routeOutput(ctx, 'kulaklık');
  await routeOutput(ctx, 'kulaklık');
  assert.deepEqual(ctx.calls, ['kulaklık'], 'aynı aygıt yeniden seçilmemeli');
  await routeOutput(ctx, 'çıkarılmış');
  assert.equal(ctx.sinkId, '');
  ctx.state = 'closed';
  await routeOutput(ctx, 'kulaklık');
  await routeOutput(null, 'kulaklık');
  assert.equal(ctx.sinkId, '');
});
