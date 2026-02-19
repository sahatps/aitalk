import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';

export async function POST(req: NextRequest) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
        return NextResponse.json({ error: 'Server API key not configured' }, { status: 500 });
    }

    const { audioBase64, mimeType } = await req.json();

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash-lite' });

    const result = await model.generateContent([
        {
            inlineData: {
                mimeType: mimeType || 'audio/webm',
                data: audioBase64,
            }
        },
        { text: 'Transcribe this audio exactly as spoken. Output ONLY the transcribed text in the SAME language that was spoken — do NOT translate to English or any other language. Preserve the original language.' }
    ]);

    const transcription = result.response.text().trim();
    return NextResponse.json({ transcription });
}
