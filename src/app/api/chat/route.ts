import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';

export async function POST(req: NextRequest) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
        return NextResponse.json({ error: 'Server API key not configured' }, { status: 500 });
    }

    const { messages, systemPrompt, contextItems, userMessage } = await req.json();

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
        model: 'gemini-2.5-flash-lite',
        systemInstruction: systemPrompt,
    });

    let fullMessage = userMessage;
    if (contextItems && contextItems.length > 0) {
        const ctx = "Additional Context:\n" +
            contextItems.map((item: { name: string; type: string; content: string }) =>
                `--- ${item.name} (${item.type}) ---\n${item.content}`
            ).join("\n\n") + "\n\nUser Question: ";
        fullMessage = ctx + userMessage;
    }

    const chat = model.startChat({
        history: messages.map((m: { role: string; content: string }) => ({
            role: m.role === 'user' ? 'user' : 'model',
            parts: [{ text: m.content }],
        })),
    });

    const result = await chat.sendMessage(fullMessage);
    const responseText = result.response.text();

    return NextResponse.json({ response: responseText });
}
