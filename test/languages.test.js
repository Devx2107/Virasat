import test from 'node:test';
import assert from 'node:assert/strict';
import { languages, languageCode, translationRequest, speechRequest } from '../public/languages.js';

test('Every displayed language can be used for translation and spoken playback', () => {
  for (const [code] of languages) {
    assert.equal(translationRequest('A memory', code).target_language_code, code);
    assert.equal(speechRequest('A memory', code).language_code, code);
  }
});

test('Saaras short codes and Odia are normalized before playback', () => {
  assert.equal(languageCode('hi'), 'hi-IN');
  assert.equal(languageCode('or-IN'), 'od-IN');
  assert.equal(languageCode('pa-IN'), 'pa-IN');
  assert.equal(languageCode('unknown'), '');
  assert.throws(() => speechRequest('text', 'unknown'), /supported language/);
});

test('Requests enforce model-specific limits and current Sarvam field names', () => {
  assert.throws(() => translationRequest('x'.repeat(1001), 'hi-IN'), /1,000/);
  assert.throws(() => translationRequest('hello', 'invalid'), /supported language/);
  assert.deepEqual(speechRequest(' नमस्ते ', 'hi'), {
    text: 'नमस्ते', language_code: 'hi-IN', model: 'bulbul:v3', speaker: 'shubh',
  });
});
