import { unstable_cache } from 'next/cache';
import { translate } from '@vitalets/google-translate-api';

// Google blocks us when it gets too many requests, so each text is translated
// once and the result is kept on the server for every visitor. Failures throw
// and are therefore never kept.
const translateOnce = unstable_cache(
  async (text, targetLang) => {
    const result = await translate(text, { to: targetLang });
    return {
      translatedText: result.text,
      detectedLanguage: result.raw?.src || 'unknown',
    };
  },
  ['translate-v1'],
  { revalidate: false }
);

export async function POST(request) {
  try {
    const { text, targetLang } = await request.json();

    if (!text || !targetLang) {
      return Response.json(
        { error: 'Missing text or targetLang parameter' },
        { status: 400 }
      );
    }

    if (!text.trim()) {
      return Response.json({ translatedText: text });
    }

    return Response.json(await translateOnce(text, targetLang));
  } catch (error) {
    console.error('Translation error:', error);
    return Response.json(
      { error: 'Translation failed', details: error.message },
      { status: 500 }
    );
  }
}
