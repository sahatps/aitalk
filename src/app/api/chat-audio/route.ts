import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';

export async function POST(req: NextRequest) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
        return NextResponse.json({ error: 'Server API key not configured' }, { status: 500 });
    }

    const { audioBase64, mimeType, history, contextItems, systemPrompt } = await req.json();

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
        model: 'gemini-2.5-flash-lite',
        systemInstruction: systemPrompt,
    });

    let contextPrefix = "";
    if (contextItems && contextItems.length > 0) {
        contextPrefix = "Additional Context:\n" +
            contextItems.map((item: { name: string; type: string; content: string }) =>
                `--- ${item.name} (${item.type}) ---\n${item.content}`
            ).join("\n\n") + "\n\n";
    }

    const historyParts = (history || []).map((m: { role: string; content: string }) => ({
        role: m.role === 'user' ? 'user' : 'model',
        parts: [{ text: m.content }],
    }));

    const chat = model.startChat({ history: historyParts });

    const result = await chat.sendMessage([
        ...(contextPrefix ? [{ text: contextPrefix }] : []),
        {
            inlineData: {
                mimeType: mimeType || 'audio/webm',
                data: audioBase64,
            }
        },
        { text: 'Listen to the audio and respond. Return your answer as JSON with exactly this structure:\n{"transcript": "exact words spoken in original language", "response": "your helpful response in same language"}\n\nOutput ONLY valid JSON, nothing else.' }
    ]);

    const fullText = result.response.text();

    let transcript = '🎤 Voice message';
    let response = fullText;

    try {
        const cleaned = fullText.replace(/^```json\s*\n?/i, '').replace(/\n?```\s*$/i, '').trim();
        const parsed = JSON.parse(cleaned);
        if (parsed.transcript) transcript = parsed.transcript;
        if (parsed.response) response = parsed.response;
    } catch {
        // fallback to raw text
    }

    return NextResponse.json({ transcript, response });
}
