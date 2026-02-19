"use client";

import { useState } from 'react';
import { ApiSettings } from '@/components/api-settings';
import { MultimodalHub } from '@/components/multimodal-hub';
import { SystemPromptEditor } from '@/components/system-prompt-editor';
import { ChatInterface } from '@/components/chat-interface';
import { PasswordGate } from '@/components/password-gate';
import { getGeminiModel } from '@/lib/gemini';
import { Zap, Globe, FileText } from 'lucide-react';
import { DEFAULT_SYSTEM_CONFIG, configToPrompt } from '@/lib/default-system-config';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

interface ContextItem {
  name: string;
  type: 'url' | 'file';
  content: string;
}

export default function Home() {
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [systemPrompt, setSystemPrompt] = useState(configToPrompt(DEFAULT_SYSTEM_CONFIG));
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [contextItems, setContextItems] = useState<ContextItem[]>([]);

  const handleSendMessage = async (text: string) => {
    if (!apiKey) {
      alert("Please validate your API Key first.");
      return;
    }
    if (isLoading) return;

    const newUserMessage: Message = { role: 'user', content: text };
    const updatedMessages = [...messages, newUserMessage];
    setMessages(updatedMessages);
    setIsLoading(true);

    try {
      let responseText: string;

      if (apiKey === 'server') {
        // Use server-side route (env var key)
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages, systemPrompt, contextItems, userMessage: text }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Server error');
        responseText = data.response;
      } else {
        // Use user's own key directly (original logic)
        let fullContext = "";
        if (contextItems.length > 0) {
          fullContext = "Additional Context:\n" + contextItems.map(item => `--- ${item.name} (${item.type}) ---\n${item.content}`).join("\n\n") + "\n\nUser Question: ";
        }
        const model = getGeminiModel(apiKey, 'gemini-2.5-flash-lite', systemPrompt);
        const chat = model.startChat({
          history: messages.map(m => ({
            role: m.role === 'user' ? 'user' : 'model',
            parts: [{ text: m.content }],
          })),
        });
        const result = await chat.sendMessage(fullContext + text);
        responseText = result.response.text();
      }

      setMessages([...updatedMessages, { role: 'assistant', content: responseText }]);
    } catch (error) {
      console.error("Gemini Error:", error);
      setMessages([...updatedMessages, { role: 'assistant', content: "Sorry, I encountered an error. Please check your API key and connection." }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendAudioMessage = async (audioBlob: Blob, transcript: string) => {
    if (!apiKey) return;
    if (isLoading) return;

    const newUserMessage: Message = { role: 'user', content: transcript };
    const updatedMessages = [...messages, newUserMessage];
    setMessages(updatedMessages);
    setIsLoading(true);

    try {
      let displayTranscript = '🎤 Voice message';
      let actualResponse = '';

      if (apiKey === 'server') {
        // Convert blob to base64 for server route
        const base64Audio = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
          reader.onerror = reject;
          reader.readAsDataURL(audioBlob);
        });

        const res = await fetch('/api/chat-audio', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64: base64Audio,
            mimeType: audioBlob.type || 'audio/webm',
            history: messages.map(m => ({ role: m.role, content: m.content })),
            contextItems,
            systemPrompt,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Server error');
        displayTranscript = data.transcript;
        actualResponse = data.response;
      } else {
        // Original logic with user's own key
        const base64Audio = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
          reader.onerror = reject;
          reader.readAsDataURL(audioBlob);
        });

        let contextPrefix = "";
        if (contextItems.length > 0) {
          contextPrefix = "Additional Context:\n" + contextItems.map(item => `--- ${item.name} (${item.type}) ---\n${item.content}`).join("\n\n") + "\n\n";
        }

        const historyParts = messages.map(m => ({
          role: m.role === 'user' ? 'user' : 'model',
          parts: [{ text: m.content }],
        }));

        const model = getGeminiModel(apiKey, 'gemini-2.5-flash-lite', systemPrompt);
        const chat = model.startChat({ history: historyParts });

        const result = await chat.sendMessage([
          ...(contextPrefix ? [{ text: contextPrefix }] : []),
          { inlineData: { mimeType: audioBlob.type || 'audio/webm', data: base64Audio } },
          { text: 'Listen to the audio and respond. Return your answer as JSON with exactly this structure:\n{"transcript": "exact words spoken in original language", "response": "your helpful response in same language"}\n\nOutput ONLY valid JSON, nothing else.' }
        ]);

        const fullText = result.response.text();
        actualResponse = fullText;

        try {
          const cleaned = fullText.replace(/^```json\s*\n?/i, '').replace(/\n?```\s*$/i, '').trim();
          const parsed = JSON.parse(cleaned);
          if (parsed.transcript) displayTranscript = parsed.transcript;
          if (parsed.response) actualResponse = parsed.response;
        } catch {
          // fallback to raw text
        }
      }

      setMessages([
        ...messages,
        { role: 'user', content: displayTranscript },
        { role: 'assistant', content: actualResponse }
      ]);
    } catch (error) {
      console.error("Gemini Audio Error:", error);
      setMessages([...updatedMessages, { role: 'assistant', content: "Sorry, I encountered an error processing your audio." }]);
    } finally {
      setIsLoading(false);
    }
  };

  const addContext = (content: string, type: 'url' | 'file', name: string) => {
    setContextItems(prev => [...prev, { name, type, content }]);
  };

  const removeContext = (index: number) => {
    setContextItems(prev => prev.filter((_, i) => i !== index));
  };

  return (
    <PasswordGate>
      <main className="flex h-screen bg-[#050505] text-foreground overflow-hidden">
        {/* Sidebar */}
        <div className="w-[380px] border-r border-white/5 bg-[#0a0a0a] flex flex-col shrink-0">
          <div className="p-6 space-y-8 overflow-y-auto flex-1 custom-scrollbar">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
                <Zap className="w-5 h-5 text-white" />
              </div>
              <h1 className="text-xl font-bold tracking-tight gradient-text">Gemini Hub</h1>
            </div>

            <ApiSettings onKeyValid={setApiKey} />

            <div className="space-y-6">
              <SystemPromptEditor onPromptChange={setSystemPrompt} />

              <div className="pt-2 border-t border-white/5" />

              <MultimodalHub onContentAdd={addContext} />

              {/* Context Chips */}
              {contextItems.length > 0 && (
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Active Context</label>
                  <div className="flex flex-wrap gap-2">
                    {contextItems.map((item, i) => (
                      <div key={i} className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-full px-3 py-1 text-[11px] group animate-in zoom-in-50 duration-200">
                        {item.type === 'url' ? <Globe className="w-3 h-3 text-blue-400" /> : <FileText className="w-3 h-3 text-purple-400" />}
                        <span className="max-w-[100px] truncate">{item.name}</span>
                        <button onClick={() => removeContext(i)} className="text-muted-foreground hover:text-white transition-colors">
                          <span className="sr-only">Remove</span>
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Sidebar Footer */}
          <div className="p-4 bg-muted/20 border-t border-white/5 mt-auto">
            <div className="flex items-center justify-between text-[10px] text-muted-foreground uppercase font-bold tracking-tighter">
              <span>v1.0.0 Stable</span>
              <div className="flex gap-4">
                <a href="#" className="hover:text-primary transition-colors">Docs</a>
                <a href="#" className="hover:text-primary transition-colors">Support</a>
              </div>
            </div>
          </div>
        </div>

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0 bg-[#050505] p-4">
          <ChatInterface
            messages={messages}
            onSendMessage={handleSendMessage}
            onSendAudioMessage={handleSendAudioMessage}
            isLoading={isLoading}
            onClear={() => setMessages([])}
            apiKey={apiKey}
          />
        </div>
      </main>
    </PasswordGate>
  );
}
