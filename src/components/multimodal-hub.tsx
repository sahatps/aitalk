"use client";

import React, { useState, useCallback } from 'react';
import { Upload, Link as LinkIcon, FileText, X, CheckCircle, Loader2 } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { cn } from '@/lib/utils';
import * as XLSX from 'xlsx';

interface MultimodalHubProps {
    onContentAdd: (content: string, type: 'url' | 'file', name: string) => void;
}

export function MultimodalHub({ onContentAdd }: MultimodalHubProps) {
    const [url, setUrl] = useState('');
    const [isScraping, setIsScraping] = useState(false);
    const [dragActive, setDragActive] = useState(false);

    const handleUrlSubmit = async () => {
        if (!url) return;
        setIsScraping(true);
        try {
            // In a real app, this would call a server-side scraping route
            // For this demo, we'll simulate it or use a simple fetch if CORS allows
            const response = await fetch(`/api/scrape?url=${encodeURIComponent(url)}`);
            if (response.ok) {
                const data = await response.json();
                onContentAdd(data.text, 'url', url);
                setUrl('');
            } else {
                alert('Failed to scrape URL. Make sure it is accessible.');
            }
        } catch (e) {
            console.error(e);
            alert('Error scraping URL');
        } finally {
            setIsScraping(false);
        }
    };

    const handleFile = async (file: File) => {
        if (!file) return;

        if (file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' || file.name.endsWith('.csv') || file.name.endsWith('.xlsx')) {
            const reader = new FileReader();
            reader.onload = (e) => {
                const data = e.target?.result;
                const workbook = XLSX.read(data, { type: 'binary' });
                let text = "";
                workbook.SheetNames.forEach(sheetName => {
                    const sheet = workbook.Sheets[sheetName];
                    text += `Sheet: ${sheetName}\n${XLSX.utils.sheet_to_csv(sheet)}\n\n`;
                });
                onContentAdd(text, 'file', file.name);
            };
            reader.readAsBinaryString(file);
        } else if (file.type === 'image/png' || file.type === 'image/jpeg') {
            // Images could be sent to Gemini directly as base64
            // For now, we'll just indicate an image was added
            const reader = new FileReader();
            reader.onload = (e) => {
                const base64 = e.target?.result as string;
                onContentAdd(base64, 'file', file.name); // Pass the base64
            };
            reader.readAsDataURL(file);
        } else if (file.type === 'application/pdf') {
            // PDF parsing is easier on server, but we can use a library if needed
            // For this session, we'll assume a basic text reader or server help
            const reader = new FileReader();
            reader.onload = (e) => {
                // Mocking PDF text extraction for now as full PDF.js is large
                onContentAdd(`[PDF Content Placeholder for ${file.name}]`, 'file', file.name);
            };
            reader.readAsText(file);
        } else {
            const text = await file.text();
            onContentAdd(text, 'file', file.name);
        }
    };

    const handleDrag = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.type === "dragenter" || e.type === "dragover") {
            setDragActive(true);
        } else if (e.type === "dragleave") {
            setDragActive(false);
        }
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActive(false);
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            handleFile(e.dataTransfer.files[0]);
        }
    };

    return (
        <div className="space-y-4">
            <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Web Scraper</label>
                <div className="flex gap-2">
                    <Input
                        placeholder="Enter URL to analyze..."
                        value={url}
                        onChange={(e) => setUrl(e.target.value)}
                        className="flex-1"
                    />
                    <Button size="icon" variant="secondary" onClick={handleUrlSubmit} disabled={isScraping || !url}>
                        {isScraping ? <Loader2 className="w-4 h-4 animate-spin" /> : <LinkIcon className="w-4 h-4" />}
                    </Button>
                </div>
            </div>

            <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">File Uploader</label>
                <div
                    onDragEnter={handleDrag}
                    onDragLeave={handleDrag}
                    onDragOver={handleDrag}
                    onDrop={handleDrop}
                    className={cn(
                        "border-2 border-dashed rounded-xl p-6 transition-all cursor-pointer flex flex-col items-center justify-center gap-2 text-center",
                        dragActive ? "border-primary bg-primary/5" : "border-border hover:border-muted-foreground/50 bg-muted/30"
                    )}
                    onClick={() => document.getElementById('file-upload')?.click()}
                >
                    <Upload className="w-8 h-8 text-muted-foreground" />
                    <div className="text-sm">
                        <span className="font-semibold text-primary">Click to upload</span> or drag and drop
                    </div>
                    <div className="text-xs text-muted-foreground">PDF, Excel, Images (Max 10MB)</div>
                    <input
                        id="file-upload"
                        type="file"
                        className="hidden"
                        onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
                        accept=".pdf,.xlsx,.csv,.png,.jpg,.jpeg"
                    />
                </div>
            </div>
        </div>
    );
}
