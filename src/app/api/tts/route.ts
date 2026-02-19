import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
        return NextResponse.json({ error: 'Server API key not configured' }, { status: 500 });
    }

    const { text, langCode } = await req.json();

    const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${apiKey}`,
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ parts: [{ text }] }],
                generationConfig: {
                    responseModalities: ['AUDIO'],
                    speechConfig: {
                        languageCode: langCode,
                        voiceConfig: {
                            prebuiltVoiceConfig: { voiceName: 'Achernar' }
                        }
                    }
                }
            })
        }
    );

    if (!response.ok) {
        return NextResponse.json({ error: `TTS error: ${response.status}` }, { status: response.status });
    }

    const data = await response.json();
    const audioData: string = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

    if (!audioData) {
        return NextResponse.json({ error: 'No audio data returned' }, { status: 500 });
    }

    return NextResponse.json({ audioData });
}
