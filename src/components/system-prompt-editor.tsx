"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Settings2,
  RotateCcw,
  Save,
  History,
  Trash2,
  X,
} from "lucide-react";
import { Textarea } from "./ui/textarea";
import { Button } from "./ui/button";
import { cn } from "@/lib/utils";
import {
  DEFAULT_SYSTEM_CONFIG,
  configToPrompt,
  STORAGE_KEYS,
} from "@/lib/default-system-config";
import { storage } from "@/lib/storage";

interface ConfigHistoryEntry {
  id: string;
  label: string;
  config: string; // JSON string
  savedAt: string; // ISO date
}

interface SystemPromptEditorProps {
  onPromptChange: (prompt: string) => void;
}

const DEFAULT_JSON = configToPrompt(DEFAULT_SYSTEM_CONFIG);

export function SystemPromptEditor({ onPromptChange }: SystemPromptEditorProps) {
  const [configText, setConfigText] = useState(DEFAULT_JSON);
  const [isValid, setIsValid] = useState(true);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<ConfigHistoryEntry[]>([]);
  const [hasUnsaved, setHasUnsaved] = useState(false);

  // Load saved config + history on mount
  useEffect(() => {
    const savedConfig = storage.get(STORAGE_KEYS.CURRENT_CONFIG);
    const savedHistory = storage.get(STORAGE_KEYS.CONFIG_HISTORY) || [];

    if (savedConfig) {
      setConfigText(savedConfig);
      onPromptChange(savedConfig);
    } else {
      onPromptChange(DEFAULT_JSON);
    }
    setHistory(savedHistory);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Validate JSON on change
  const handleChange = (value: string) => {
    setConfigText(value);
    setHasUnsaved(true);

    try {
      JSON.parse(value);
      setIsValid(true);
    } catch {
      setIsValid(false);
    }

    onPromptChange(value);
  };

  // Save current config — automatically archives the previous version
  const handleSave = useCallback(() => {
    if (!isValid) return;

    // Archive the previously-saved config (if different from current)
    const previouslySaved = storage.get(STORAGE_KEYS.CURRENT_CONFIG);
    if (previouslySaved && previouslySaved !== configText) {
      const entry: ConfigHistoryEntry = {
        id: Date.now().toString(),
        label: getConfigLabel(previouslySaved),
        config: previouslySaved,
        savedAt: new Date().toISOString(),
      };
      const updated = [entry, ...history].slice(0, 20); // keep max 20
      setHistory(updated);
      storage.set(STORAGE_KEYS.CONFIG_HISTORY, updated);
    }

    // Save new current
    storage.set(STORAGE_KEYS.CURRENT_CONFIG, configText);
    setHasUnsaved(false);
  }, [configText, history, isValid]);

  // Reset to factory default — saves current as old default first
  const handleReset = useCallback(() => {
    if (configText !== DEFAULT_JSON) {
      const entry: ConfigHistoryEntry = {
        id: Date.now().toString(),
        label: getConfigLabel(configText),
        config: configText,
        savedAt: new Date().toISOString(),
      };
      const updated = [entry, ...history].slice(0, 20);
      setHistory(updated);
      storage.set(STORAGE_KEYS.CONFIG_HISTORY, updated);
    }

    setConfigText(DEFAULT_JSON);
    onPromptChange(DEFAULT_JSON);
    storage.set(STORAGE_KEYS.CURRENT_CONFIG, DEFAULT_JSON);
    setHasUnsaved(false);
  }, [configText, history, onPromptChange]);

  // Load a history entry
  const loadFromHistory = (entry: ConfigHistoryEntry) => {
    // Save current before loading
    if (configText !== entry.config) {
      const archiveEntry: ConfigHistoryEntry = {
        id: Date.now().toString(),
        label: getConfigLabel(configText),
        config: configText,
        savedAt: new Date().toISOString(),
      };
      const updated = [archiveEntry, ...history].slice(0, 20);
      setHistory(updated);
      storage.set(STORAGE_KEYS.CONFIG_HISTORY, updated);
    }

    setConfigText(entry.config);
    onPromptChange(entry.config);
    storage.set(STORAGE_KEYS.CURRENT_CONFIG, entry.config);
    setShowHistory(false);
    setHasUnsaved(false);
  };

  // Delete a history entry
  const deleteHistoryEntry = (id: string) => {
    const updated = history.filter((h) => h.id !== id);
    setHistory(updated);
    storage.set(STORAGE_KEYS.CONFIG_HISTORY, updated);
  };

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
          <Settings2 className="w-3 h-3" /> System Instructions
        </label>

        <div className="flex items-center gap-1">
          {/* History */}
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-[10px] gap-1 px-2 border border-white/5"
            onClick={() => setShowHistory(!showHistory)}
          >
            <History className="w-3 h-3 text-yellow-400" />
            <span className="hidden sm:inline">History</span>
            {history.length > 0 && (
              <span className="ml-0.5 bg-yellow-400/20 text-yellow-400 text-[9px] px-1 rounded-full">
                {history.length}
              </span>
            )}
          </Button>

          {/* Save */}
          <Button
            variant="ghost"
            size="sm"
            className={cn(
              "h-7 text-[10px] gap-1 px-2 border border-white/5",
              hasUnsaved && isValid && "border-green-500/30 text-green-400"
            )}
            onClick={handleSave}
            disabled={!isValid || !hasUnsaved}
          >
            <Save className="w-3 h-3" /> Save
          </Button>

          {/* Reset */}
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-[10px] gap-1 px-2 border border-white/5"
            onClick={handleReset}
            title="Reset to factory default"
          >
            <RotateCcw className="w-3 h-3 text-orange-400" />
          </Button>
        </div>
      </div>

      {/* JSON Validity Indicator */}
      <div className="flex items-center gap-2 text-[10px]">
        <div
          className={cn(
            "w-2 h-2 rounded-full",
            isValid ? "bg-green-500" : "bg-red-500"
          )}
        />
        <span className={cn("text-muted-foreground", !isValid && "text-red-400")}>
          {isValid ? "Valid JSON" : "Invalid JSON — fix before saving"}
        </span>
        {hasUnsaved && isValid && (
          <span className="text-yellow-400 ml-auto">Unsaved changes</span>
        )}
      </div>

      {/* Editor */}
      <Textarea
        value={configText}
        onChange={(e) => handleChange(e.target.value)}
        placeholder="Enter system instruction JSON config..."
        className={cn(
          "min-h-[200px] bg-muted/20 border-white/5 focus-visible:ring-primary/30 font-mono text-[11px] leading-relaxed",
          !isValid && "border-red-500/40 focus-visible:ring-red-500/30"
        )}
      />

      {/* History Panel */}
      {showHistory && (
        <div className="glass rounded-xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200 max-h-[300px] overflow-y-auto">
          <div className="flex items-center justify-between px-3 py-2 border-b border-white/5">
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
              Saved Versions
            </span>
            <button
              onClick={() => setShowHistory(false)}
              className="text-muted-foreground hover:text-white"
            >
              <X className="w-3 h-3" />
            </button>
          </div>

          {history.length === 0 ? (
            <div className="px-3 py-4 text-center text-[11px] text-muted-foreground">
              No saved versions yet. Changes are archived automatically when you save or reset.
            </div>
          ) : (
            history.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center gap-2 px-3 py-2 hover:bg-white/5 transition-colors group"
              >
                <button
                  onClick={() => loadFromHistory(entry)}
                  className="flex-1 text-left text-[11px] truncate"
                >
                  <span className="text-foreground">{entry.label}</span>
                  <span className="text-muted-foreground ml-2">
                    {formatDate(entry.savedAt)}
                  </span>
                </button>
                <button
                  onClick={() => deleteHistoryEntry(entry.id)}
                  className="opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-300 transition-all"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

// Helpers

function getConfigLabel(jsonStr: string): string {
  try {
    const obj = JSON.parse(jsonStr);
    const lang = obj?.bot_settings?.language || "custom";
    const client = obj?.appointment_details?.client?.name || "";
    return client ? `${lang} — ${client}` : lang;
  } catch {
    return "Custom config";
  }
}

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("th-TH", {
      day: "numeric",
      month: "short",
      year: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}
