import test from 'node:test';
import assert from 'node:assert/strict';
import { languages, languageCode, translationRequest, speechRequest, cleanSpeechText } from '../public/languages.js';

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

test('Bulbul preflight sanitizer strips markup and provenance brackets without harming Indian scripts', () => {
  assert.equal(
    cleanSpeechText('[Document · wedding-invite-1978.pdf] ## **12 February 1978** <b>Delhi</b> — नमस्ते <>'),
    '12 February 1978 Delhi — नमस्ते',
  );
  assert.equal(
    speechRequest('[Document · scan.pdf] दादी का **नीम** पेड़', 'hi').text,
    'दादी का नीम पेड़',
  );
  assert.equal(
    cleanSpeechText('Read [Dadi note](https://example.com) aloud'),
    'Read Dadi note aloud',
  );
  assert.throws(() => speechRequest('<b></b> ## ***', 'en-IN'), /up to 500/);
});

test('Requests enforce model-specific limits and current Sarvam field names', () => {
  assert.throws(() => translationRequest('x'.repeat(1001), 'hi-IN'), /1,000/);
  assert.throws(() => translationRequest('hello', 'invalid'), /supported language/);
  assert.deepEqual(speechRequest(' नमस्ते ', 'hi'), {
    text: 'नमस्ते', language_code: 'hi-IN', model: 'bulbul:v3', speaker: 'shubh',
  });
});
