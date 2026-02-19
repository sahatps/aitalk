"use client";

import React, { useState, useEffect } from 'react';
import { Lock, Loader2, ShieldCheck } from 'lucide-react';
import { Input } from './ui/input';
import { Button } from './ui/button';

export function PasswordGate({ children }: { children: React.ReactNode }) {
    const [authenticated, setAuthenticated] = useState(false);
    const [checked, setChecked] = useState(false);
    const [password, setPassword] = useState('');
    const [status, setStatus] = useState<'idle' | 'checking' | 'error'>('idle');

    useEffect(() => {
        if (sessionStorage.getItem('authenticated') === 'true') {
            setAuthenticated(true);
        }
        setChecked(true);
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!password) return;
        setStatus('checking');

        const res = await fetch('/api/auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password }),
        });

        if (res.ok) {
            sessionStorage.setItem('authenticated', 'true');
            setAuthenticated(true);
        } else {
            setStatus('error');
            setPassword('');
        }
    };

    if (!checked) return null;

    if (authenticated) return <>{children}</>;

    return (
        <div className="flex h-screen items-center justify-center bg-[#050505]">
            <div className="w-full max-w-sm space-y-6 p-8 glass rounded-3xl border border-white/5 shadow-2xl">
                <div className="flex flex-col items-center gap-3 text-center">
                    <div className="w-12 h-12 rounded-2xl bg-primary/20 flex items-center justify-center">
                        <Lock className="w-6 h-6 text-primary" />
                    </div>
                    <h1 className="text-xl font-bold tracking-tight">Access Required</h1>
                    <p className="text-sm text-muted-foreground">Enter the password to continue</p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-3">
                    <Input
                        type="password"
                        placeholder="Enter password..."
                        value={password}
                        onChange={(e) => {
                            setPassword(e.target.value);
                            if (status === 'error') setStatus('idle');
                        }}
                        autoFocus
                        className={status === 'error' ? 'border-red-500/50' : ''}
                    />
                    {status === 'error' && (
                        <p className="text-xs text-red-400">Incorrect password. Try again.</p>
                    )}
                    <Button
                        type="submit"
                        className="w-full"
                        disabled={status === 'checking' || !password}
                    >
                        {status === 'checking' ? (
                            <Loader2 className="w-4 h-4 animate-spin mr-2" />
                        ) : (
                            <ShieldCheck className="w-4 h-4 mr-2" />
                        )}
                        {status === 'checking' ? 'Checking...' : 'Unlock'}
                    </Button>
                </form>
            </div>
        </div>
    );
}
