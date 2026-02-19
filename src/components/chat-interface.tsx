"use client";

import React, { useState, useRef, useEffect } from 'react';
import { Send, Mic, MicOff, User, Bot, Loader2, Sparkles, Trash2, Headphones, Volume2, VolumeX } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Button } from './ui/button';
import { Textarea } from './ui/textarea';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { GoogleGenerativeAI } from '@google/generative-ai';

interface Message {
    role: 'user' | 'assistant';
    content: string;
}

interface ChatInterfaceProps {
    messages: Message[];
    onSendMessage: (message: string) => void;
    onSendAudioMessage?: (audioBlob: Blob, displayText: string) => void;
    isLoading: boolean;
    onClear: () => void;
    apiKey: string | null;
}

export function ChatInterface({ messages, onSendMessage, onSendAudioMessage, isLoading, onClear, apiKey }: ChatInterfaceProps) {
    const [input, setInput] = useState('');
    const [isListening, setIsListening] = useState(false);
    const [isTalkingMode, setIsTalkingMode] = useState(false);
    const currentAudioSourceRef = useRef<AudioBufferSourceNode | null>(null);
    const [audioLevel, setAudioLevel] = useState(0);
    const [isTranscribing, setIsTranscribing] = useState(false);
    const [isAiTalking, setIsAiTalking] = useState(false);
    const [requestCount, setRequestCount] = useState(0);
    const [countdown, setCountdown] = useState<number | null>(null);
    const [showCountdownNumbers, setShowCountdownNumbers] = useState(false); // hidden by default
    const [dbLevel, setDbLevel] = useState(-100);
    const [showDbLevel, setShowDbLevel] = useState(false);

    const scrollRef = useRef<HTMLDivElement>(null);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);
    const silenceTimerRef = useRef<NodeJS.Timeout | null>(null);
    const audioStreamRef = useRef<MediaStream | null>(null);
    const audioContextRef = useRef<AudioContext | null>(null);
    const analyserRef = useRef<AnalyserNode | null>(null);
    const animationFrameRef = useRef<number | null>(null);
    const ignoreNextTranscriptionRef = useRef(false);
    const silenceDetectionTimerRef = useRef<NodeJS.Timeout | null>(null);
    const isTalkingModeRef = useRef(isTalkingMode);

    useEffect(() => {
        isTalkingModeRef.current = isTalkingMode;
    }, [isTalkingMode]);

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [messages, isLoading]);

    // TTS Effect
    useEffect(() => {
        if (isTalkingMode && messages.length > 0) {
            const lastMessage = messages[messages.length - 1];
            if (lastMessage.role === 'assistant' && !isLoading) {
                speakWithGemini(lastMessage.content);
            }
        }
    }, [messages, isTalkingMode, isLoading]);

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            stopAudioLevel();
            if (audioStreamRef.current) {
                audioStreamRef.current.getTracks().forEach(track => track.stop());
            }
            if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
                mediaRecorderRef.current.stop();
            }
        };
    }, []);

    const detectTTSLanguage = (text: string): string => {
        if (/[\u0E00-\u0E7F]/.test(text)) return 'th-TH';   // Thai
        if (/[\u3040-\u30FF]/.test(text)) return 'ja-JP';   // Japanese
        if (/[\u4E00-\u9FFF]/.test(text)) return 'cmn-CN';  // Chinese
        if (/[\uAC00-\uD7AF]/.test(text)) return 'ko-KR';   // Korean
        return 'en-US';
    };

    const stopCurrentAudio = () => {
        if (currentAudioSourceRef.current) {
            try { currentAudioSourceRef.current.stop(); } catch (_) { }
            currentAudioSourceRef.current = null;
        }
        window.speechSynthesis.cancel();
    };

    const speakWithGemini = async (text: string) => {
        if (!apiKey) return;
        const plainText = text.replace(/[*_#`~>]/g, '').trim();
        if (!plainText) return;

        const langCode = detectTTSLanguage(plainText);

        // Stop recording while AI is speaking
        if (isListening) {
            ignoreNextTranscriptionRef.current = true;
            stopRecording();
        }
        setIsAiTalking(true);

        const onDone = () => {
            setIsAiTalking(false);
            if (isTalkingModeRef.current && !isLoading) {
                startRecording();
            }
        };

        try {
            let b64Audio: string;

            if (apiKey === 'server') {
                // Use server-side TTS route (key stays hidden)
                const res = await fetch('/api/tts', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ text: plainText, langCode }),
                });
                if (!res.ok) throw new Error(`TTS route error: ${res.status}`);
                const data = await res.json();
                b64Audio = data.audioData;
            } else {
                // Use user's own key directly (original logic)
                const response = await fetch(
                    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${apiKey}`,
                    {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            contents: [{ parts: [{ text: plainText }] }],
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
                if (!response.ok) throw new Error(`Gemini TTS error: ${response.status}`);
                const data = await response.json();
                b64Audio = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
            }

            if (!b64Audio) throw new Error('No audio data in response');

            // Decode base64 → raw 16-bit PCM (24kHz, mono)
            const binary = atob(b64Audio);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

            const pcm16 = new Int16Array(bytes.buffer);
            const float32 = new Float32Array(pcm16.length);
            for (let i = 0; i < pcm16.length; i++) float32[i] = pcm16[i] / 32768.0;

            const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
            const audioBuffer = audioCtx.createBuffer(1, float32.length, 24000);
            audioBuffer.copyToChannel(float32, 0);

            const source = audioCtx.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(audioCtx.destination);
            currentAudioSourceRef.current = source;

            source.onended = () => {
                currentAudioSourceRef.current = null;
                onDone();
            };
            source.start();
        } catch (err) {
            console.warn('Gemini TTS failed, falling back to browser TTS:', err);
            // Fallback: browser SpeechSynthesis
            const utterance = new SpeechSynthesisUtterance(plainText);
            utterance.lang = langCode;
            utterance.volume = 0.9;
            utterance.onend = onDone;
            utterance.onerror = onDone;
            window.speechSynthesis.speak(utterance);
        }
    };

    const handleSend = () => {
        if (!input.trim() || isLoading) return;
        setRequestCount(prev => prev + 1);
        console.log(`Request #${requestCount + 1}: Sending message...`);
        onSendMessage(input);
        setInput('');

        if (silenceTimerRef.current) {
            clearTimeout(silenceTimerRef.current);
            silenceTimerRef.current = null;
        }
    };

    // Audio level visualization
    const startAudioLevel = (stream: MediaStream) => {
        try {
            const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
            const analyser = audioContext.createAnalyser();
            const microphone = audioContext.createMediaStreamSource(stream);

            analyser.fftSize = 256;
            microphone.connect(analyser);

            audioContext.resume();
            audioContextRef.current = audioContext;
            analyserRef.current = analyser;

            const dataArray = new Uint8Array(analyser.frequencyBinCount);

            const updateLevel = () => {
                if (!analyserRef.current) return;

                analyserRef.current.getByteFrequencyData(dataArray);

                // Focus on speech frequencies (roughly 300Hz - 3400Hz)
                // Assuming 44.1kHz or 48kHz sample rate, bin size is ~172-187Hz
                // Bins 2 to 18 cover approximately 350Hz to 3400Hz
                let speechSum = 0;
                for (let i = 2; i <= 18; i++) {
                    speechSum += dataArray[i];
                }
                const speechAverage = speechSum / 17;

                // Total average for a small portion of the visualization
                const totalAverage = dataArray.reduce((prev, curr) => prev + curr, 0) / dataArray.length;

                // Weave speech-focused detection with total volume
                // This makes the detector much more responsive to voice than to floor noise
                const combinedAverage = (speechAverage * 0.85) + (totalAverage * 0.15);
                const normalizedLevel = Math.min(combinedAverage / 100, 1);

                // Calculate decibels (simplified)
                const db = combinedAverage > 0 ? Math.round(20 * Math.log10(combinedAverage / 255)) : -100;
                setDbLevel(db);
                setAudioLevel(normalizedLevel);

                animationFrameRef.current = requestAnimationFrame(updateLevel);
            };

            updateLevel();
        } catch (err) {
            console.error('Audio level visualization error:', err);
        }
    };

    const stopAudioLevel = () => {
        if (animationFrameRef.current) {
            cancelAnimationFrame(animationFrameRef.current);
            animationFrameRef.current = null;
        }
        if (audioContextRef.current) {
            audioContextRef.current.close();
            audioContextRef.current = null;
        }
        analyserRef.current = null;
        setAudioLevel(0);
        setDbLevel(-100);
    };

    // Silence detection effect (fixes closure staleness)
    useEffect(() => {
        if (!isTalkingMode || !isListening || isAiTalking || isLoading || isTranscribing) {
            if (silenceDetectionTimerRef.current) {
                clearInterval(silenceDetectionTimerRef.current as any);
                silenceDetectionTimerRef.current = null;
                setCountdown(null);
            }
            return;
        }

        const isSilent = dbLevel < -7; // Threshold changed to -7 dB as requested
        if (isSilent) {
            if (!silenceDetectionTimerRef.current) {
                setCountdown(2);
                let count = 2;
                silenceDetectionTimerRef.current = setInterval(() => {
                    count -= 1;
                    if (count > 0) {
                        setCountdown(count);
                    } else {
                        clearInterval(silenceDetectionTimerRef.current as any);
                        silenceDetectionTimerRef.current = null;
                        setCountdown(null);
                        stopRecording();
                    }
                }, 1000) as any;
            }
        } else {
            if (silenceDetectionTimerRef.current) {
                clearInterval(silenceDetectionTimerRef.current as any);
                silenceDetectionTimerRef.current = null;
                setCountdown(null);
            }
        }
    }, [audioLevel, dbLevel, isTalkingMode, isListening, isAiTalking, isLoading, isTranscribing]);

    // Transcribe audio using Gemini API
    const transcribeAudio = async (audioBlob: Blob) => {
        if (!apiKey) {
            alert('Please set your API key first');
            return '';
        }

        setIsTranscribing(true);
        try {
            // Convert blob to base64
            const base64Audio = await blobToBase64(audioBlob);
            const audioData = base64Audio.split(',')[1]; // Remove data:audio/webm;base64, prefix

            let transcription: string;

            if (apiKey === 'server') {
                // Use server-side transcription route (key stays hidden)
                const res = await fetch('/api/transcribe', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ audioBase64: audioData, mimeType: audioBlob.type }),
                });
                if (!res.ok) throw new Error(`Transcribe route error: ${res.status}`);
                const data = await res.json();
                transcription = data.transcription;
            } else {
                // Use user's own key directly (original logic)
                const genAI = new GoogleGenerativeAI(apiKey);
                const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash-lite' });

                const result = await model.generateContent([
                    {
                        inlineData: {
                            mimeType: audioBlob.type,
                            data: audioData,
                        }
                    },
                    { text: 'Transcribe this audio exactly as spoken. Output ONLY the transcribed text in the SAME language that was spoken — do NOT translate to English or any other language. Preserve the original language.' }
                ]);

                transcription = result.response.text().trim();
            }

            return transcription;
        } catch (error) {
            console.error('Transcription error:', error);
            return '';
        } finally {
            setIsTranscribing(false);
        }
    };

    // Detect hallucinated / junk transcriptions that Gemini sometimes returns
    // for very short, silent, or noisy audio clips.
    const isJunkTranscription = (text: string): boolean => {
        const t = text.trim();
        if (!t) return true;

        // Reject timestamp patterns like "00:00:01", "0:00", "00:00 Okay, um,"
        if (/^\d{1,2}:\d{2}(:\d{2})?/.test(t)) return true;

        // Reject if it's only punctuation / whitespace
        if (/^[\s.,!?;:'"()\-–—…]+$/.test(t)) return true;

        // Reject common English filler-only responses (hallucinations when Thai is spoken)
        const fillerOnly = /^(okay|ok|uh|um|hmm|ah|oh|er|right|sure|yeah|yes|no|hey|hi|hello|bye|thanks|thank you|alright|well|so|and|the|a|an)[.,!?…\s]*$/i;
        if (fillerOnly.test(t)) return true;

        // For Thai audio: if the result contains NO Thai characters AND is very short,
        // it's likely a hallucination (e.g. "Okay, um,")
        const hasThai = /[\u0E00-\u0E7F]/.test(t);
        const hasOtherCJK = /[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/.test(t);
        if (!hasThai && !hasOtherCJK && t.replace(/[^a-zA-Z]/g, '').length < 4) return true;

        return false;
    };

    const blobToBase64 = (blob: Blob): Promise<string> => {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
        });
    };

    const startRecording = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true
                }
            });

            audioStreamRef.current = stream;
            startAudioLevel(stream);

            const mediaRecorder = new MediaRecorder(stream);
            mediaRecorderRef.current = mediaRecorder;
            audioChunksRef.current = [];

            mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    audioChunksRef.current.push(event.data);
                }
            };

            mediaRecorder.onstop = async () => {
                const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
                audioChunksRef.current = [];

                if (ignoreNextTranscriptionRef.current) {
                    ignoreNextTranscriptionRef.current = false;
                    console.log('Ignoring transcription (stopped for AI speech or mode change)');
                    return;
                }

                if (audioBlob.size > 0) {
                    if (isTalkingModeRef.current && onSendAudioMessage) {
                        // Direct audio path: send blob to Gemini in one call
                        setRequestCount(prev => prev + 1);
                        console.log(`Request #${requestCount + 1} (Talking Mode): Sending audio directly...`);
                        onSendAudioMessage(audioBlob, '🎤 Voice message');
                    } else {
                        // Non-talking-mode: transcribe first, show in input box
                        const transcription = await transcribeAudio(audioBlob);
                        if (transcription && !isJunkTranscription(transcription)) {
                            setInput(transcription);
                        }
                    }
                }
            };

            mediaRecorder.start();
            setIsListening(true);
        } catch (error) {
            console.error('Error starting recording:', error);
            alert('Could not access microphone. Please check permissions.');
        }
    };

    const stopRecording = () => {
        if (silenceDetectionTimerRef.current) {
            clearInterval(silenceDetectionTimerRef.current as any);
            silenceDetectionTimerRef.current = null;
        }
        setCountdown(null);
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
        }
        if (audioStreamRef.current) {
            audioStreamRef.current.getTracks().forEach(track => track.stop());
            audioStreamRef.current = null;
        }
        stopAudioLevel();
        setIsListening(false);
    };

    const toggleTalkingMode = () => {
        if (isTalkingMode) {
            setIsTalkingMode(false);
            stopRecording();
            stopCurrentAudio();
        } else {
            setIsTalkingMode(true);
            startRecording();
        }
    };

    const toggleVoice = () => {
        if (isAiTalking) {
            stopCurrentAudio();
            setIsAiTalking(false);
            startRecording();
            return;
        }

        if (isListening) {
            stopRecording();
        } else {
            startRecording();
        }
    };

    return (
        <div className="flex flex-col h-full bg-background rounded-3xl overflow-hidden border border-white/5 shadow-2xl">
            <div className="p-4 border-b border-white/5 flex items-center justify-between bg-white/5 backdrop-blur-sm">
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                        <Sparkles className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                        <h2 className="text-sm font-semibold">Gemini Intelligence</h2>
                        <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-bold">2.5 Flash Lite Active</p>
                    </div>
                </div>
                <Button variant="ghost" size="icon" onClick={onClear} className="text-muted-foreground hover:text-destructive transition-colors">
                    <Trash2 className="w-4 h-4" />
                </Button>
            </div>

            <div className="flex-1 relative overflow-hidden">
                {/* Talking Mode Overlay */}
                <AnimatePresence>
                    {isTalkingMode && (
                        <motion.div
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.9 }}
                            className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-background/80 backdrop-blur-xl"
                        >
                            <div className="relative flex items-center justify-center">
                                {/* Ripple Layers */}
                                <motion.div
                                    className="absolute inset-0 rounded-full bg-primary/20"
                                    animate={{
                                        scale: isAiTalking ? [1, 1.5, 1] : (isListening ? [1, 1 + audioLevel * 2, 1] : 1),
                                        opacity: isAiTalking ? [0.2, 0.5, 0.2] : (isListening ? [0.2, 0.4, 0.2] : 0)
                                    }}
                                    transition={{ duration: 1.5, repeat: Infinity }}
                                />
                                <motion.div
                                    className="absolute inset-0 rounded-full bg-primary/10"
                                    animate={{
                                        scale: isAiTalking ? [1, 2, 1] : (isListening ? [1, 1 + audioLevel * 3, 1] : 1),
                                        opacity: isAiTalking ? [0.1, 0.3, 0.1] : (isListening ? [0.1, 0.2, 0.1] : 0)
                                    }}
                                    transition={{ duration: 2, repeat: Infinity, delay: 0.5 }}
                                />

                                {/* Main Orb */}
                                <motion.div
                                    onClick={toggleVoice}
                                    className={cn(
                                        "w-48 h-48 rounded-full flex items-center justify-center shadow-2xl relative z-10 cursor-pointer hover:scale-105 transition-transform active:scale-95",
                                        isAiTalking ? "bg-primary text-white" : (isListening ? "bg-red-500 text-white" : "bg-muted text-muted-foreground")
                                    )}
                                    animate={{
                                        scale: isAiTalking ? [1, 1.05, 1] : (isListening ? 1 + audioLevel * 0.5 : 1),
                                        y: isAiTalking ? [0, -10, 0] : 0
                                    }}
                                    transition={{
                                        duration: isAiTalking ? 2 : 0.1,
                                        repeat: isAiTalking ? Infinity : 0
                                    }}
                                >
                                    {isAiTalking ? (
                                        <Volume2 className="w-24 h-24" />
                                    ) : isListening ? (
                                        <Mic className="w-24 h-24" />
                                    ) : (
                                        <Headphones className="w-24 h-24" />
                                    )}
                                </motion.div>

                                {/* AI Thought Indicator */}
                                {(isLoading || isTranscribing) && (
                                    <motion.div
                                        className="absolute -top-4 -right-4 bg-primary rounded-full p-4 shadow-xl shadow-primary/40 z-20"
                                        animate={{
                                            rotate: 360,
                                            scale: [1, 1.2, 1]
                                        }}
                                        transition={{
                                            rotate: { duration: 4, repeat: Infinity, ease: "linear" },
                                            scale: { duration: 1, repeat: Infinity }
                                        }}
                                    >
                                        <Sparkles className="w-8 h-8 text-white" />
                                    </motion.div>
                                )}
                            </div>

                            <motion.div
                                className="mt-12 text-center space-y-4"
                                animate={{ opacity: [0.8, 1, 0.8] }}
                                transition={{ duration: 2, repeat: Infinity }}
                            >
                                <h3 className="text-2xl font-bold tracking-tight">
                                    {isAiTalking ? "Gemini is Speaking..." :
                                        isTranscribing ? "Sending to AI..." :
                                            isLoading ? "Thinking..." :
                                                countdown !== null ? `Sending in ${countdown}...` :
                                                    isListening ? "I'm Listening..." : "Talking Mode Active"}
                                </h3>

                                {countdown !== null && (
                                    <motion.div
                                        key={countdown}
                                        initial={{ scale: 1.5, opacity: 0 }}
                                        animate={{ scale: 1, opacity: showCountdownNumbers ? 1 : 0 }}
                                        className="text-6xl font-black text-primary"
                                    >
                                        {countdown}
                                    </motion.div>
                                )}

                                <p className="text-sm text-muted-foreground">
                                    {countdown !== null ? "Keep talking to cancel" :
                                        isTalkingMode ? "Say something or click the icon to stop" : "Voice interaction enabled"}
                                </p>

                                {showDbLevel && (
                                    <motion.div
                                        initial={{ opacity: 0, y: 10 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-[10px] font-mono font-bold text-primary italic"
                                    >
                                        <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                                        INPUT: {dbLevel} dB
                                    </motion.div>
                                )}
                            </motion.div>

                            <div className="mt-auto mb-12 flex flex-col items-center gap-6">
                                <div className="flex gap-3">
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => setShowCountdownNumbers(!showCountdownNumbers)}
                                        className="gap-2 text-[11px] uppercase tracking-wider font-bold text-muted-foreground hover:text-primary transition-all bg-white/5 hover:bg-white/10 px-4 rounded-full"
                                    >
                                        <Sparkles className="w-3 h-3" />
                                        {showCountdownNumbers ? "Hide Numbers" : "Show Numbers"}
                                    </Button>

                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => setShowDbLevel(!showDbLevel)}
                                        className={cn(
                                            "gap-2 text-[11px] uppercase tracking-wider font-bold transition-all bg-white/5 hover:bg-white/10 px-4 rounded-full",
                                            showDbLevel ? "text-primary bg-primary/10" : "text-muted-foreground"
                                        )}
                                    >
                                        <Volume2 className="w-3 h-3" />
                                        {showDbLevel ? "Hide dB" : "Show dB"}
                                    </Button>
                                </div>

                                <Button
                                    variant="outline"
                                    size="lg"
                                    onClick={toggleTalkingMode}
                                    className="rounded-full px-8 gap-2 border-white/10 hover:bg-destructive/10 hover:text-destructive hover:border-destructive/20 bg-background/50 backdrop-blur-sm"
                                >
                                    <MicOff className="w-4 h-4" />
                                    Exit Talking Mode
                                </Button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                <div
                    ref={scrollRef}
                    className={cn(
                        "h-full overflow-y-auto p-4 space-y-6 scroll-smooth",
                        isTalkingMode && "blur-sm pointer-events-none opacity-50"
                    )}
                >
                    {messages.length === 0 && (
                        <div className="h-full flex flex-col items-center justify-center text-center space-y-4 opacity-50">
                            <Bot className="w-12 h-12 text-primary/50" />
                            <div className="space-y-1">
                                <p className="font-medium">How can I help you today?</p>
                                <p className="text-sm">Upload files or paste URLs to get started.</p>
                            </div>
                        </div>
                    )}

                    <AnimatePresence initial={false}>
                        {messages.map((m, i) => (
                            <motion.div
                                key={i}
                                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                transition={{ duration: 0.2 }}
                                className={cn(
                                    "flex items-start gap-3",
                                    m.role === 'user' ? "flex-row-reverse" : "flex-row"
                                )}
                            >
                                <div className={cn(
                                    "w-8 h-8 rounded-full flex items-center justify-center shrink-0",
                                    m.role === 'user' ? "bg-primary" : "bg-muted shadow-lg border border-white/5"
                                )}>
                                    {m.role === 'user' ? <User className="w-4 h-4 text-white" /> : <Bot className="w-4 h-4 text-primary" />}
                                </div>
                                <div className={cn(
                                    "max-w-[85%] prose prose-invert prose-sm",
                                    m.role === 'user' ? "chat-bubble-user" : "chat-bubble-ai"
                                )}>
                                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                        {m.content}
                                    </ReactMarkdown>
                                </div>
                            </motion.div>
                        ))}
                    </AnimatePresence>

                    {(isLoading || isTranscribing) && (
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            className="flex items-center gap-2 text-muted-foreground text-xs"
                        >
                            <div className="flex gap-1">
                                <span className="w-1.5 h-1.5 bg-primary/50 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                                <span className="w-1.5 h-1.5 bg-primary/50 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                                <span className="w-1.5 h-1.5 bg-primary/50 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                            </div>
                            {isTranscribing ? 'Transcribing audio...' : 'Gemini is thinking...'}
                        </motion.div>
                    )}
                </div>
            </div>

            <div className="p-4 bg-muted/30 backdrop-blur-md border-t border-white/5">
                <div className="relative flex items-end gap-2 max-w-4xl mx-auto">
                    <div className="flex-1 relative">
                        <Textarea
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    handleSend();
                                }
                            }}
                            placeholder="Ask anything..."
                            className="pr-12 min-h-[56px] max-h-[200px] resize-none bg-background/50 border-white/10"
                        />
                        <div className="absolute right-2 bottom-2 flex gap-1">
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={toggleTalkingMode}
                                title="Talking Mode (Auto-send & TTS)"
                                className={cn(
                                    "h-8 w-8 rounded-full transition-all",
                                    isTalkingMode ? "bg-primary/20 text-primary" : "text-muted-foreground hover:text-primary"
                                )}
                            >
                                {isTalkingMode ? <Headphones className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                            </Button>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={toggleVoice}
                                className={cn(
                                    "h-8 w-8 rounded-full transition-all relative",
                                    isListening && !isTalkingMode && "bg-red-500/20 text-red-500",
                                    isAiTalking && "bg-primary/20 text-primary animate-pulse"
                                )}
                            >
                                {isListening && !isTalkingMode ? (
                                    <div className="relative">
                                        <MicOff className="w-4 h-4 animate-pulse" />
                                        {/* Audio level indicator */}
                                        <div
                                            className="absolute -inset-3 rounded-full border-4 border-red-500"
                                            style={{
                                                transform: `scale(${1 + audioLevel})`,
                                                opacity: Math.max(0.5, audioLevel * 0.8),
                                                transition: 'transform 0.05s ease-out'
                                            }}
                                        />
                                    </div>
                                ) : (
                                    <Mic className="w-4 h-4" />
                                )}
                            </Button>
                        </div>
                    </div>
                    <Button
                        size="icon"
                        className="h-10 w-10 shrink-0 rounded-full shadow-lg shadow-primary/20"
                        onClick={handleSend}
                        disabled={!input.trim() || isLoading}
                    >
                        {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    </Button>
                </div>
                <p className="text-[10px] text-center mt-3 text-muted-foreground opacity-50 uppercase tracking-tighter">
                    Powered by Google Gemini 2.5 Flash Lite • Context aware reasoning • <span className="text-primary/70">Total Requests: {requestCount}</span>
                </p>
            </div>
        </div>
    );
}
