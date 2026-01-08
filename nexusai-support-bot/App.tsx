
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';
import Sidebar from './components/Sidebar';
import ChatMessage from './components/ChatMessage';
import ChatInput from './components/ChatInput';
import { AppState, ChatSession, Message } from './types';
import { STORAGE_KEY, INITIAL_WELCOME_MESSAGE } from './constants';
import { geminiService } from './services/geminiService';

const App: React.FC = () => {
  const [state, setState] = useState<AppState>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    const sessions = saved ? JSON.parse(saved) : [];
    return {
      sessions,
      currentSessionId: sessions.length > 0 ? sessions[0].id : null,
      isSidebarOpen: false,
      isLoading: false,
    };
  });

  const chatEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom
  const scrollToBottom = useCallback(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [state.currentSessionId, state.sessions, scrollToBottom]);

  // Persist sessions
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.sessions));
  }, [state.sessions]);

  const currentSession = state.sessions.find(s => s.id === state.currentSessionId);

  const handleNewChat = () => {
    const newSession: ChatSession = {
      id: uuidv4(),
      title: 'New Support Ticket',
      messages: [
        {
          id: uuidv4(),
          role: 'model',
          text: INITIAL_WELCOME_MESSAGE,
          timestamp: Date.now(),
        }
      ],
      createdAt: Date.now(),
      lastUpdatedAt: Date.now(),
    };
    setState(prev => ({
      ...prev,
      sessions: [newSession, ...prev.sessions],
      currentSessionId: newSession.id,
    }));
  };

  const handleSelectSession = (id: string) => {
    setState(prev => ({ ...prev, currentSessionId: id }));
  };

  const handleDeleteSession = (id: string) => {
    setState(prev => {
      const newSessions = prev.sessions.filter(s => s.id !== id);
      return {
        ...prev,
        sessions: newSessions,
        currentSessionId: prev.currentSessionId === id 
          ? (newSessions.length > 0 ? newSessions[0].id : null)
          : prev.currentSessionId
      };
    });
  };

  const handleSendMessage = async (text: string) => {
    if (!state.currentSessionId) return;

    const userMessage: Message = {
      id: uuidv4(),
      role: 'user',
      text,
      timestamp: Date.now(),
    };

    // Update session title on first user message
    const updatedSessions = state.sessions.map(s => {
      if (s.id === state.currentSessionId) {
        const isFirstUserMessage = s.messages.filter(m => m.role === 'user').length === 0;
        return {
          ...s,
          title: isFirstUserMessage ? text.slice(0, 30) + (text.length > 30 ? '...' : '') : s.title,
          messages: [...s.messages, userMessage],
          lastUpdatedAt: Date.now(),
        };
      }
      return s;
    });

    setState(prev => ({ ...prev, sessions: updatedSessions, isLoading: true }));

    try {
      const botMessageId = uuidv4();
      let streamBuffer = "";

      // Start streaming response
      await geminiService.sendMessageStream(state.currentSessionId, text, (fullText) => {
        streamBuffer = fullText;
        setState(prev => ({
          ...prev,
          sessions: prev.sessions.map(s => {
            if (s.id === state.currentSessionId) {
              const existingBotMsg = s.messages.find(m => m.id === botMessageId);
              if (existingBotMsg) {
                return {
                  ...s,
                  messages: s.messages.map(m => m.id === botMessageId ? { ...m, text: fullText } : m)
                };
              } else {
                return {
                  ...s,
                  messages: [...s.messages, { id: botMessageId, role: 'model', text: fullText, timestamp: Date.now() }]
                };
              }
            }
            return s;
          })
        }));
      });

      setState(prev => ({ ...prev, isLoading: false }));
    } catch (error) {
      console.error("Chat Failed:", error);
      setState(prev => ({ 
        ...prev, 
        isLoading: false,
        sessions: prev.sessions.map(s => {
          if (s.id === state.currentSessionId) {
            return {
              ...s,
              messages: [...s.messages, {
                id: uuidv4(),
                role: 'model',
                text: "I apologize, but I'm having trouble connecting to the Nexus server. Please try again later.",
                timestamp: Date.now(),
              }]
            };
          }
          return s;
        })
      }));
    }
  };

  // If no sessions, create one automatically
  useEffect(() => {
    if (state.sessions.length === 0) {
      handleNewChat();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      <Sidebar 
        sessions={state.sessions}
        currentSessionId={state.currentSessionId}
        onSelectSession={handleSelectSession}
        onNewChat={handleNewChat}
        onDeleteSession={handleDeleteSession}
        isOpen={state.isSidebarOpen}
        onToggle={() => setState(prev => ({ ...prev, isSidebarOpen: !prev.isSidebarOpen }))}
      />

      <main className="flex-1 flex flex-col relative">
        {/* Header */}
        <header className="h-16 flex items-center justify-between px-6 bg-white border-b border-gray-100 shadow-sm z-10">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setState(prev => ({ ...prev, isSidebarOpen: true }))}
              className="md:hidden p-2 text-gray-500 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
              </svg>
            </button>
            <div className="flex flex-col">
              <h1 className="text-sm font-bold text-gray-900 truncate max-w-[200px] md:max-w-md">
                {currentSession?.title || 'Nexus Support Chat'}
              </h1>
              <div className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                <span className="text-[10px] text-gray-400 font-bold tracking-widest uppercase">Agent Online</span>
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            <button className="hidden sm:flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-full transition-colors">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3.5 h-3.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 7.5h-.75A2.25 2.25 0 004.5 9.75v7.5a2.25 2.25 0 002.25 2.25h7.5a2.25 2.25 0 002.25-2.25v-7.5a2.25 2.25 0 00-2.25-2.25h-.75m-6 3.75l3 3m0 0l3-3m-3 3V1.5m6 9h.75a2.25 2.25 0 012.25 2.25v7.5a2.25 2.25 0 01-2.25 2.25h-7.5a2.25 2.25 0 01-2.25-2.25v-.75" />
              </svg>
              Export Chat
            </button>
          </div>
        </header>

        {/* Chat Area */}
        <div className="flex-1 overflow-y-auto p-4 md:p-8 scrollbar-hide">
          <div className="max-w-4xl mx-auto">
            {currentSession?.messages.map(message => (
              <ChatMessage key={message.id} message={message} />
            ))}
            {state.isLoading && !currentSession?.messages.some(m => m.role === 'model' && m.text === "") && (
              <div className="flex justify-start mb-6">
                <div className="flex items-center gap-3 px-4 py-3 bg-white border border-gray-100 rounded-2xl rounded-tl-none shadow-sm">
                  <div className="flex space-x-1">
                    <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                    <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                    <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                  </div>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>
        </div>

        {/* Input area */}
        <ChatInput 
          onSendMessage={handleSendMessage}
          disabled={state.isLoading}
        />
      </main>
    </div>
  );
};

export default App;
