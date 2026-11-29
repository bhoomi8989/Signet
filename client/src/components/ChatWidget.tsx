import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { HelpCircle, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext.tsx';
import { getAuthToken } from '../services/api.ts';
import { getErrorMessage } from '../utils/format.ts';
import { SignetWaxSeal } from './SignetLogo.tsx';

let chatMsgSeq = 0;
function createChatMsgId(prefix: string): string {
  chatMsgSeq += 1;
  return `${prefix}-${chatMsgSeq}`;
}

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: Date;
  isFallback?: boolean;
}

const ROLE_SUGGESTIONS: Record<string, string[]> = {
  candidate: [
    'How does OCR pre-fill work?',
    'How do I control who sees my CTC?',
    'How is in-hand pay estimated?',
    'Give me ATS resume tips',
  ],
  hr: [
    'How do I issue a QR-sealed offer?',
    'How do consent requests work?',
    'What does the match score mean?',
    'How do I verify candidate submissions?',
  ],
  company_admin: [
    'How do I issue a QR-sealed offer?',
    'How do I approve HR team members?',
    'How do bulk CSV offers work?',
    'How does company domain verification work?',
  ],
  platform_admin: [
    'When can an entity be blacklisted?',
    'How do blacklist appeals work?',
    'How is audit & ledger integrity checked?',
    'How are fraud reports investigated?',
  ],
};

export function ChatWidget() {
  const { user } = useAuth();

  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const roleKey = user?.role || 'candidate';
  const suggestions = ROLE_SUGGESTIONS[roleKey] || ROLE_SUGGESTIONS.candidate;

  // Initialize greeting on first open or user change
  useEffect(() => {
    if (messages.length === 0 && user) {
      setMessages([
        {
          id: 'initial-greeting',
          role: 'assistant',
          text: `Greetings, ${user.name}. I am Signet Assistant, your notarized recruitment advisor. How may I assist you with offer verification, privacy consent, or compensation insights today?`,
          timestamp: new Date(),
        },
      ]);
    }
  }, [user, messages.length]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      inputRef.current?.focus();
    }
  }, [isOpen, messages, loading]);

  const handleSendMessage = async (textToSend?: string) => {
    const raw = textToSend || input;
    const messageText = raw.trim();
    if (!messageText || loading) return;

    const userMessage: Message = {
      id: createChatMsgId('usr'),
      role: 'user',
      text: messageText,
      timestamp: new Date(),
    };

    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);

    try {
      const token = getAuthToken();
      const historyPayload = nextMessages.slice(-8).map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        text: m.text,
      }));

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message: messageText,
          history: historyPayload,
        }),
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(data?.message || `Request failed with status ${res.status}`);
      }

      const botMessage: Message = {
        id: createChatMsgId('ast'),
        role: 'assistant',
        text: data?.reply || 'I am currently unable to provide a response. Please try again.',
        timestamp: new Date(),
        isFallback: Boolean(data?.isFallback),
      };

      setMessages((prev) => [...prev, botMessage]);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Signet Assistant is temporarily unavailable.'));
      setMessages((prev) => [
        ...prev,
        {
          id: createChatMsgId('ast-err'),
          role: 'assistant',
          text: "I am currently unable to reach the neural notary service. Please ask regarding Signet's Offer Verification, Consent Vault, or Offer Comparison features, and I will gladly guide you.",
          timestamp: new Date(),
          isFallback: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleClearChat = () => {
    if (user) {
      setMessages([
        {
          id: `greeting-${Date.now()}`,
          role: 'assistant',
          text: `Chat cleared. Welcome, ${user.name}. How can I assist you today?`,
          timestamp: new Date(),
        },
      ]);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {/* Floating Toggle Button */}
      <motion.button
        type="button"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={isOpen ? 'Close Signet Assistant' : 'Open Signet Assistant'}
        title="Signet Assistant"
        className="relative group flex items-center justify-center w-14 h-14 rounded-full bg-[#7A1F2B] dark:bg-[#A83342] text-[#F5EFE0] shadow-xl border-2 border-[#B8913F] dark:border-[#D4AF63] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF63] select-none"
      >
        <div className="absolute inset-0 rounded-full border border-[#B8913F]/50 animate-ping opacity-25 pointer-events-none" />
        <SignetWaxSeal size={30} />
        {!isOpen && (
          <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#B8913F] opacity-75" />
            <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-[#4F6F52] border border-[#FBF7EC]" />
          </span>
        )}
      </motion.button>

      {/* Chat Panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            className="absolute bottom-16 right-0 w-[calc(100vw-2.5rem)] sm:w-96 max-h-[82vh] h-[520px] rounded-lg notary-card shadow-2xl flex flex-col overflow-hidden z-50 border border-[#B8913F]/60 bg-[#FBF7EC] dark:bg-[#1E1712]"
          >
            {/* Header */}
            <div className="px-4 py-3 bg-[#ECE3CE]/80 dark:bg-[#292019]/90 border-b border-[#B8913F]/35 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <SignetWaxSeal size={24} />
                <div className="min-w-0">
                  <h3 className="font-display text-sm font-bold text-[#1B2A41] dark:text-[#F5EFE0] truncate flex items-center gap-1.5">
                    Signet Assistant
                    <Sparkles className="w-3.5 h-3.5 text-[#B8913F] dark:text-[#D4AF63]" />
                  </h3>
                  <p className="font-stamp text-[10px] uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63] truncate">
                    {user?.role.replace('_', ' ')} Advisor
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleClearChat}
                  title="Clear conversation"
                  aria-label="Clear conversation"
                  className="p-1.5 rounded text-[#4B5568] dark:text-[#C7B99E] hover:bg-[#B8913F]/15 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  title="Close Assistant"
                  aria-label="Close Assistant"
                  className="p-1.5 rounded text-[#4B5568] dark:text-[#C7B99E] hover:bg-[#B8913F]/15 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Messages Area */}
            <div className="flex-1 p-4 overflow-y-auto space-y-3.5 text-xs">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-lg p-3 leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-[#7A1F2B] text-[#F5EFE0] rounded-br-none shadow-xs'
                        : 'bg-[#F5EFE0] dark:bg-[#15100C] border border-[#B8913F]/35 text-[#1B2A41] dark:text-[#F5EFE0] rounded-bl-none shadow-xs'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{m.text}</p>
                  </div>
                  <span className="text-[10px] text-[#4B5568] dark:text-[#C7B99E] mt-1 px-1 tabular-nums font-stamp">
                    {m.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))}

              {loading && (
                <div className="flex flex-col items-start space-y-1">
                  <div className="rounded-lg p-3 bg-[#F5EFE0] dark:bg-[#15100C] border border-[#B8913F]/35 text-[#1B2A41] dark:text-[#F5EFE0] rounded-bl-none shadow-xs flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#7A1F2B] dark:bg-[#D4AF63] animate-pulse" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#7A1F2B] dark:bg-[#D4AF63] animate-pulse delay-100" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#7A1F2B] dark:bg-[#D4AF63] animate-pulse delay-200" />
                    <span className="font-stamp text-[10px] text-[#8E6C27] dark:text-[#D4AF63] ml-1">
                      Consulting notary ledger...
                    </span>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Suggested Chips Bar */}
            <div className="px-3 pt-2 pb-1 border-t border-[#B8913F]/25 bg-[#ECE3CE]/40 dark:bg-[#15100C]/40">
              <p className="font-stamp text-[10px] uppercase tracking-wider text-[#8E6C27] dark:text-[#D4AF63] mb-1.5 flex items-center gap-1">
                <HelpCircle className="w-3 h-3" />
                Suggested Queries
              </p>
              <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    disabled={loading}
                    onClick={() => handleSendMessage(suggestion)}
                    className="whitespace-nowrap px-2.5 py-1 rounded border border-[#B8913F]/40 bg-[#FBF7EC] dark:bg-[#1E1712] hover:border-[#7A1F2B] dark:hover:border-[#D4AF63] text-[11px] text-[#1B2A41] dark:text-[#F5EFE0] transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>

            {/* Input Bar */}
            <div className="p-3 bg-[#FBF7EC] dark:bg-[#1E1712] border-t border-[#B8913F]/35 flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask Signet Assistant..."
                disabled={loading}
                className="flex-1 px-3 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-xs text-[#1B2A41] dark:text-[#F5EFE0] placeholder:text-[#4B5568]/60 focus:outline-none focus:ring-1 focus:ring-[#B8913F]"
              />
              <button
                type="button"
                disabled={loading || !input.trim()}
                onClick={() => handleSendMessage()}
                aria-label="Send message"
                className="p-2 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] transition-colors cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
