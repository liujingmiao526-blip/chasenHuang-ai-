import { useState, useRef, useEffect } from 'react';
import { Send, Bot, User, Loader2, Sparkles, RefreshCcw, Key, X } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { GoogleGenAI, GenerateContentResponse } from '@google/genai';
import { motion, AnimatePresence } from 'motion/react';

type Message = {
  id: string;
  role: 'user' | 'model';
  content: string;
  isStreaming?: boolean;
};

export default function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [customApiKey, setCustomApiKey] = useState(() => {
    try {
      return window.localStorage.getItem('omni_api_key') || '';
    } catch (e) {
      console.warn('localStorage is not available:', e);
      return '';
    }
  });
  const [tempKey, setTempKey] = useState('');

  const chatRef = useRef<any>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const getAiInstance = (keyOverride?: string) => {
    const key = keyOverride !== undefined ? keyOverride : customApiKey;
    const finalKey = key || process.env.GEMINI_API_KEY || 'MISSING_API_KEY';
    return new GoogleGenAI({ apiKey: finalKey });
  };

  const initChat = (keyOverride?: string) => {
    try {
      const aiInstance = getAiInstance(keyOverride);
      chatRef.current = aiInstance.chats.create({
        model: 'gemini-3.1-pro-preview',
        config: {
          systemInstruction:
            'You are Omni, a high-performance, versatile AI assistant. Your goal is to complete any request precisely and efficiently. You have access to the powerful Gemini 3.1 Pro model. Provide clear, accurate, and structured responses.',
        },
      });
    } catch (error) {
      console.error('Failed to initialize AI instance or chat:', error);
      chatRef.current = null;
    }
  };

  // Initialize Chat
  useEffect(() => {
    if (!chatRef.current) {
      initChat();
    }
  }, []);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isGenerating) return;

    const userMessage = inputValue.trim();
    setInputValue('');
    setIsGenerating(true);

    const messageId = Date.now().toString();
    const newUserMsg: Message = { id: messageId, role: 'user', content: userMessage };
    
    setMessages((prev) => [...prev, newUserMsg]);

    const modelMsgId = (Date.now() + 1).toString();
    setMessages((prev) => [
      ...prev,
      { id: modelMsgId, role: 'model', content: '', isStreaming: true },
    ]);

    try {
      if (!chatRef.current) initChat();
      
      if (!chatRef.current) {
        throw new Error('API key is missing or invalid. Please configure it by clicking the key icon.');
      }

      const streamResponse = await chatRef.current.sendMessageStream({ message: userMessage });
      
      let fullContent = '';
      for await (const chunk of streamResponse) {
        const c = chunk as GenerateContentResponse;
        if (c.text) {
          fullContent += c.text;
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === modelMsgId ? { ...msg, content: fullContent } : msg
            )
          );
        }
      }
      
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === modelMsgId ? { ...msg, isStreaming: false } : msg
        )
      );

    } catch (error: any) {
      console.error('Error generating response:', error);
      let errorMsg = error.message || String(error);
      if (errorMsg.includes('API key') || error.status === 401 || error.status === 403) {
        errorMsg = 'Invalid or missing API key. Please click the key icon (🔑) at the top of the chat to configure your Gemini API Key.';
      }
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 2).toString(),
          role: 'model',
          content: `**Error:** An issue occurred while connecting to Omni.\n\n\`${errorMsg}\``,
        },
      ]);
    } finally {
      setIsGenerating(false);
    }
  };

  const clearChat = () => {
    if (!isGenerating) {
      setMessages([]);
      initChat();
    }
  };

  const saveApiKey = () => {
    const newKey = tempKey.trim();
    try {
      if (newKey) {
        window.localStorage.setItem('omni_api_key', newKey);
      } else {
        window.localStorage.removeItem('omni_api_key');
      }
    } catch (e) {
      console.warn('localStorage is not available for saving:', e);
    }
    setCustomApiKey(newKey);
    setShowKeyModal(false);
    setMessages([]);
    initChat(newKey);
  };

  return (
    <div className="flex flex-col h-screen bg-[#f8fafc] text-slate-900 font-sans">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 bg-white border-b border-slate-200 shrink-0 shadow-sm z-10">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 flex items-center justify-center bg-indigo-600 rounded-lg text-white shadow-md">
            <Sparkles size={18} />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-slate-800 leading-none">Omni</h1>
            <p className="text-xs text-slate-500 font-medium tracking-wide">Gemini 3.1 Pro Assistant</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setTempKey(customApiKey);
              setShowKeyModal(true);
            }}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full transition-colors"
            title="Set API Key"
          >
            <Key size={18} />
          </button>
          <button
            onClick={clearChat}
            disabled={isGenerating}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full transition-colors disabled:opacity-50"
            title="New Chat"
          >
            <RefreshCcw size={18} />
          </button>
        </div>
      </header>

      {/* Chat Area */}
      <main className="flex-1 overflow-y-auto w-full flex flex-col relative px-4 py-6 scroll-smooth">
        <div className="max-w-3xl w-full mx-auto flex flex-col gap-6">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full min-h-[50vh] text-center px-4">
              <motion.div 
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.5, ease: "easeOut" }}
                className="w-16 h-16 bg-white border border-slate-200 rounded-2xl shadow-sm flex items-center justify-center text-indigo-600 mb-6"
              >
                <Bot size={32} />
              </motion.div>
              <h2 className="text-2xl font-semibold text-slate-800 mb-2 tracking-tight">How can I help you today?</h2>
              <p className="text-slate-500 max-w-md">
                I am ready to assist with writing, coding, analysis, problem-solving, and more.
              </p>
              {!customApiKey && (
                 <p className="text-xs text-slate-400 mt-8 flex items-center gap-1.5 cursor-pointer hover:text-indigo-600 transition-colors" onClick={() => setShowKeyModal(true)}>
                   <Key size={12} /> Using System API Key. Click to configure a custom API Key.
                 </p>
              )}
            </div>
          ) : (
            <AnimatePresence>
              {messages.map((msg) => (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex w-full gap-4 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {msg.role === 'model' && (
                    <div className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-indigo-600 shrink-0 shadow-sm mt-1">
                      <Bot size={16} />
                    </div>
                  )}

                  <div
                    className={`relative max-w-[85%] sm:max-w-[75%] px-5 py-4 rounded-2xl shadow-sm ${
                      msg.role === 'user'
                        ? 'bg-indigo-600 text-white rounded-tr-sm'
                        : 'bg-white border border-slate-200 text-slate-800 rounded-tl-sm'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      <div className="whitespace-pre-wrap text-[0.95rem] leading-relaxed">
                        {msg.content}
                      </div>
                    ) : (
                      <div className="markdown-body">
                        {msg.content ? (
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>
                            {msg.content}
                          </ReactMarkdown>
                        ) : (
                          <div className="flex items-center gap-2 h-6 text-slate-400">
                            <span className="w-2 h-2 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                            <span className="w-2 h-2 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                            <span className="w-2 h-2 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: '300ms' }} />
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {msg.role === 'user' && (
                    <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 shrink-0 shadow-sm mt-1">
                      <User size={16} />
                    </div>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
          )}
          <div ref={messagesEndRef} className="h-4" />
        </div>
      </main>

      {/* Input Area */}
      <footer className="bg-white border-t border-slate-200 px-4 py-5 shrink-0 z-10 w-full shadow-md">
        <div className="max-w-3xl w-full mx-auto relative">
          <form
            ref={formRef}
            onSubmit={handleSubmit}
            className="flex items-end gap-2 bg-[#f1f5f9] border border-slate-200 rounded-2xl p-2 shadow-inner focus-within:ring-2 focus-within:ring-indigo-500/20 focus-within:border-indigo-400 transition-all"
          >
            <textarea
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if (inputValue.trim() && !isGenerating) {
                    formRef.current?.requestSubmit();
                  }
                }
              }}
              placeholder="Message Omni..."
              className="flex-1 bg-transparent border-0 outline-none resize-none max-h-48 min-h-[44px] py-3 px-3 text-slate-800 placeholder-slate-400"
              rows={1}
              style={{ height: 'auto', minHeight: '44px' }}
              onInput={(e) => {
                const target = e.target as HTMLTextAreaElement;
                target.style.height = 'auto';
                target.style.height = `${Math.min(target.scrollHeight, 200)}px`;
              }}
            />
            <button
              type="submit"
              disabled={!inputValue.trim() || isGenerating}
              className={`p-3 rounded-xl shrink-0 flex items-center justify-center transition-all ${
                inputValue.trim() && !isGenerating
                  ? 'bg-indigo-600 text-white shadow-md hover:bg-indigo-700 hover:shadow-lg'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            >
              {isGenerating ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} className="ml-0.5" />}
            </button>
          </form>
          <div className="text-center mt-3 text-[11px] text-slate-400 font-medium">
            Omni uses Gemini 3.1 Pro. Verify important information.
          </div>
        </div>
      </footer>

      {/* API Key Modal */}
      <AnimatePresence>
        {showKeyModal && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-slate-200"
            >
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
                <h3 className="font-semibold text-slate-800 flex items-center gap-2">
                  <Key size={18} className="text-indigo-600" />
                  API Configuration
                </h3>
                <button
                  onClick={() => setShowKeyModal(false)}
                  className="text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-100 transition-colors"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="p-6">
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Custom Gemini API Key
                </label>
                <input
                  type="password"
                  value={tempKey}
                  onChange={(e) => setTempKey(e.target.value)}
                  placeholder="Enter your API key..."
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-slate-800 placeholder-slate-400"
                />
                <p className="text-[13px] text-slate-500 mt-3 leading-relaxed">
                  If left empty, Omni will use the default system API key. Your custom key is stored securely in your browser's local storage.
                </p>
              </div>
              <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-3">
                <button
                  onClick={() => setShowKeyModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-200/50 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={saveApiKey}
                  className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-sm"
                >
                  Save Settings
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
