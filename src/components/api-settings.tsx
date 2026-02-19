"use client";

import React, { useState, useEffect } from 'react';
import { Key, ShieldCheck, ShieldAlert, Loader2, Server } from 'lucide-react';
import { Input } from './ui/input';
import { Button } from './ui/button';
import { cn } from '@/lib/utils';
import { validateApiKey } from '@/lib/gemini';
import { storage } from '@/lib/storage';

interface ApiSettingsProps {
    onKeyValid: (key: string) => void;
}

export function ApiSettings({ onKeyValid }: ApiSettingsProps) {
    const [apiKey, setApiKey] = useState('');
    const [status, setStatus] = useState<'idle' | 'validating' | 'live' | 'invalid'>('idle');
    const [usingServerKey, setUsingServerKey] = useState(false);

    useEffect(() => {
        // First, check if server has a key configured
        fetch('/api/validate-key')
            .then(r => r.json())
            .then(data => {
                if (data.valid) {
                    setUsingServerKey(true);
                    setStatus('live');
                    onKeyValid('server');
                } else {
                    // No server key — fall back to saved user key
                    const savedKey = storage.get('gemini_api_key');
                    if (savedKey) {
                        setApiKey(savedKey);
                        handleValidateUserKey(savedKey);
                    }
                }
            })
            .catch(() => {
                // If validate-key fails, fall back to saved user key
                const savedKey = storage.get('gemini_api_key');
                if (savedKey) {
                    setApiKey(savedKey);
                    handleValidateUserKey(savedKey);
                }
            });
    }, []);

    const handleValidateUserKey = async (keyToValidate?: string) => {
        const key = keyToValidate || apiKey;
        if (!key) return;

        setStatus('validating');
        const isValid = await validateApiKey(key);

        if (isValid) {
            setStatus('live');
            setUsingServerKey(false);
            storage.set('gemini_api_key', key);
            onKeyValid(key);
        } else {
            setStatus('invalid');
        }
    };

    const handleUseServerKey = async () => {
        setStatus('validating');
        const res = await fetch('/api/validate-key');
        const data = await res.json();
        if (data.valid) {
            setUsingServerKey(true);
            setStatus('live');
            onKeyValid('server');
        } else {
            setStatus('invalid');
        }
    };

    return (
        <div className="p-4 glass rounded-2xl border border-white/5 space-y-4">
            <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                    <Key className="w-4 h-4 text-primary" /> API Management
                </h3>
                <div className="flex items-center gap-2">
                    <span className={cn(
                        "w-2 h-2 rounded-full",
                        status === 'live' ? "bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]" :
                            status === 'invalid' ? "bg-red-500" :
                                status === 'validating' ? "bg-yellow-500 animate-pulse" : "bg-zinc-600"
                    )} />
                    <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-tighter">
                        {status === 'idle' ? 'Not Set' :
                            status === 'live' ? (usingServerKey ? 'Server Key' : 'Your Key') :
                                status}
                    </span>
                </div>
            </div>

            {usingServerKey && status === 'live' ? (
                // Server key is active — show info + option to override
                <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs text-green-400 bg-green-500/10 border border-green-500/20 rounded-lg px-3 py-2">
                        <Server className="w-3.5 h-3.5 shrink-0" />
                        <span>Server API key is active. Chat is ready.</span>
                    </div>
                    <p className="text-[10px] text-muted-foreground">
                        You can override with your own Gemini key below:
                    </p>
                    <div className="relative">
                        <Input
                            type="password"
                            placeholder="Enter your Gemini API Key to override..."
                            value={apiKey}
                            onChange={(e) => setApiKey(e.target.value)}
                        />
                    </div>
                    <Button
                        className="w-full"
                        onClick={() => handleValidateUserKey()}
                        disabled={status === 'validating' || !apiKey}
                        variant="secondary"
                    >
                        {status === 'validating' ? (
                            <Loader2 className="w-4 h-4 animate-spin mr-2" />
                        ) : (
                            <ShieldCheck className="w-4 h-4 mr-2" />
                        )}
                        Use My Key
                    </Button>
                </div>
            ) : (
                // No server key or user has their own key active
                <div className="space-y-3">
                    <div className="relative">
                        <Input
                            type="password"
                            placeholder="Enter Gemini API Key..."
                            value={apiKey}
                            onChange={(e) => setApiKey(e.target.value)}
                            className="pr-10"
                        />
                        <div className="absolute right-3 top-1/2 -translate-y-1/2">
                            {status === 'live' && <ShieldCheck className="w-4 h-4 text-green-500" />}
                            {status === 'invalid' && <ShieldAlert className="w-4 h-4 text-red-500" />}
                        </div>
                    </div>
                    <Button
                        className="w-full"
                        onClick={() => handleValidateUserKey()}
                        disabled={status === 'validating' || !apiKey}
                        variant={status === 'live' ? 'secondary' : 'primary'}
                    >
                        {status === 'validating' ? (
                            <Loader2 className="w-4 h-4 animate-spin mr-2" />
                        ) : (
                            <ShieldCheck className="w-4 h-4 mr-2" />
                        )}
                        {status === 'live' ? 'Re-Validate' : 'Validate & Save'}
                    </Button>
                    <Button
                        className="w-full"
                        onClick={handleUseServerKey}
                        disabled={status === 'validating'}
                        variant="secondary"
                    >
                        <Server className="w-4 h-4 mr-2" />
                        Use Server Key
                    </Button>
                </div>
            )}
        </div>
    );
}
