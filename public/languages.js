// Languages supported by both Mayura v1 and Bulbul v3.
export const languages = [
  ['en-IN', 'English'], ['hi-IN', 'Hindi'], ['pa-IN', 'Punjabi'],
  ['bn-IN', 'Bengali'], ['gu-IN', 'Gujarati'], ['kn-IN', 'Kannada'],
  ['ml-IN', 'Malayalam'], ['mr-IN', 'Marathi'], ['od-IN', 'Odia'],
  ['ta-IN', 'Tamil'], ['te-IN', 'Telugu'],
];

const aliases = { en: 'en-IN', hi: 'hi-IN', pa: 'pa-IN', bn: 'bn-IN', gu: 'gu-IN', kn: 'kn-IN', ml: 'ml-IN', mr: 'mr-IN', od: 'od-IN', or: 'od-IN', 'or-IN': 'od-IN', ta: 'ta-IN', te: 'te-IN' };

export function languageCode(value) {
  if (languages.some(([code]) => code === value)) return value;
  return aliases[value] || '';
}

export function translationRequest(text, target, source = 'auto') {
  const input = typeof text === 'string' ? text.trim() : '';
  const targetCode = languageCode(target);
  const sourceCode = source === 'auto' ? 'auto' : languageCode(source);
  if (!input || input.length > 1000) throw new Error('Enter text up to 1,000 characters.');
  if (!targetCode || !sourceCode) throw new Error('Choose a supported language.');
  return { input, source_language_code: sourceCode, target_language_code: targetCode, model: 'mayura:v1', mode: 'formal' };
}

export function cleanSpeechText(text) {
  return String(text ?? '')
    // Strip Document AI / bracketed provenance labels like "[Document · invite.pdf]"
    .replace(/\[(?:document|source|note|invitation card)\b[^\]]*\]/gi, ' ')
    // Unwrap markdown links [label](url) -> label
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Strip HTML/XML/empty angle-bracket tags that Bulbul may speak literally
    .replace(/<[^>]*>/g, ' ')
    // Strip markdown heading hashes, emphasis stars/underscores, and backticks
    .replace(/(^|\s)#{1,6}\s+/g, '$1')
    .replace(/[*_`~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function speechRequest(text, language) {
  const input = cleanSpeechText(text);
  const code = languageCode(language);
  if (!input || input.length > 500) throw new Error('Enter text up to 500 characters.');
  if (!code) throw new Error('Choose a supported language for speech.');
  return { text: input, language_code: code, model: 'bulbul:v3', speaker: 'shubh' };
}
