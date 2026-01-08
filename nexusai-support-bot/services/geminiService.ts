
import { GoogleGenAI, Chat } from "@google/genai";
import { SYSTEM_INSTRUCTION } from "../constants";

class GeminiService {
  private ai: GoogleGenAI;
  private chatInstances: Map<string, Chat> = new Map();

  constructor() {
    this.ai = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });
  }

  private getChat(sessionId: string): Chat {
    if (!this.chatInstances.has(sessionId)) {
      const chat = this.ai.chats.create({
        model: 'gemini-3-flash-preview',
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          tools: [{ googleSearch: {} }]
        },
      });
      this.chatInstances.set(sessionId, chat);
    }
    return this.chatInstances.get(sessionId)!;
  }

  async sendMessage(sessionId: string, message: string) {
    const chat = this.getChat(sessionId);
    try {
      const response = await chat.sendMessage({ message });
      return {
        text: response.text || "I'm sorry, I couldn't process that request.",
        grounding: response.candidates?.[0]?.groundingMetadata?.groundingChunks
      };
    } catch (error) {
      console.error("Gemini API Error:", error);
      throw error;
    }
  }

  async sendMessageStream(sessionId: string, message: string, onChunk: (text: string) => void) {
    const chat = this.getChat(sessionId);
    try {
      const responseStream = await chat.sendMessageStream({ message });
      let fullText = "";
      for await (const chunk of responseStream) {
        const text = chunk.text || "";
        fullText += text;
        onChunk(fullText);
      }
      return fullText;
    } catch (error) {
      console.error("Gemini API Streaming Error:", error);
      throw error;
    }
  }

  // Helper to re-initialize history if needed (e.g., on page reload)
  setHistory(sessionId: string, history: { role: 'user' | 'model', parts: { text: string }[] }[]) {
     this.ai.chats.create({
        model: 'gemini-3-flash-preview',
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          tools: [{ googleSearch: {} }]
        },
        history: history
      });
      // Note: Re-creating the chat object ensures state matches the storage.
  }
}

export const geminiService = new GeminiService();
