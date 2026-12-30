import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, test } from 'node:test';
import './loader.mjs';
import { loadPlugin, MP4, startAscent } from './harness.mjs';

let ascent;
beforeEach(async () => { ascent = await startAscent(); });
afterEach(() => ascent.close());
const paid = () => ascent.state.submissions.length;

test('清单和工具名符合要求', async () => {
  const manifest = JSON.parse(readFileSync('claw.plugin.json', 'utf8'));
  const { plugin, tools } = await loadPlugin(ascent.url);
  assert.equal(plugin.id, manifest.id);
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  assert.equal(manifest.configSchema.scope, 'agent');
  assert.equal(manifest.configSchema.fields.find((field) => field.key === 'apiToken').type, 'secret');
  assert.deepEqual([...tools.keys()].sort(), ['avid_generate', 'avid_history', 'avid_models', 'avid_result']);
  for (const tool of tools.values()) assert.equal(tool.parameters.type, 'object');
});

test('视频：默认规格、直链下载，直链失效时改用 content', async () => {
  const p = await loadPlugin(ascent.url);
  const first = await p.run('avid_generate', { prompt: '海浪', images: ['files/uploads/a.png'] });
  assert.match(first.result, /files\/aigc\/avid-[0-9a-f]{8}\.mp4/);
  assert.deepEqual(first.saved, [MP4]);
  assert.ok(!ascent.state.calls.some((call) => call.endsWith('/content')));
  const { duration, ratio, resolution } = ascent.state.submissions[0].body;
  assert.deepEqual({ duration, ratio, resolution }, { duration: 5, ratio: '16:9', resolution: '720p' });
  ascent.state.directLinks = false;
  assert.match((await p.run('avid_generate', { prompt: '海浪' })).result, /已生成/);
  assert.ok(ascent.state.storage.every((call) => call.auth === undefined));
  assert.match((await p.run('avid_generate', { prompt: '换人', model: 'scail2-replacement' })).result, /现在不能用/);
});

test('等待超时后先返回编号，稍后取回', async () => {
  ascent.state.pollsBeforeDone = 3;
  const p = await loadPlugin(ascent.url, { waitMinutes: 0.01 });
  const { result } = await p.run('avid_generate', { prompt: '海浪' });
  assert.match(result, /还在生成.*avid_result.*不要重新生成/);
  ascent.state.pollsBeforeDone = 0;
  assert.match((await p.run('avid_result')).result, /已生成/);
  assert.equal(paid(), 1);
});

test('用户点停止：立即停下，任务仍可取回', async () => {
  ascent.state.pollsBeforeDone = 1e9;
  const p = await loadPlugin(ascent.url);
  const stop = new AbortController();
  const running = p.run('avid_generate', { prompt: '海浪' }, { abortSignal: stop.signal });
  while (paid() === 0) await new Promise((r) => setImmediate(r));
  stop.abort();
  await assert.rejects(running, { name: 'AbortError' });
  ascent.state.pollsBeforeDone = 0;
  assert.match((await p.run('avid_result')).result, /已生成/);
  assert.equal(paid(), 1);
});
