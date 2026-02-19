import { GoogleGenerativeAI } from '@google/generative-ai';

export async function validateApiKey(apiKey: string) {
    try {
        const genAI = new GoogleGenerativeAI(apiKey);
        const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash-lite' });
        // Attempt a very small request to validate
        const result = await model.generateContent('ping');
        return result.response.text().length > 0;
    } catch (error) {
        console.error('API Key validation failed:', error);
        return false;
    }
}

export function getGeminiModel(apiKey: string, modelName: string = 'gemini-2.5-flash-lite', systemPrompt?: string) {
    const genAI = new GoogleGenerativeAI(apiKey);
    return genAI.getGenerativeModel({
        model: modelName,
        systemInstruction: systemPrompt
    });
}
