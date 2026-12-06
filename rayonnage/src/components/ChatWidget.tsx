import { useState, useRef } from 'react';
import { Sparkles, Send, X, Mic, MicOff } from 'lucide-react';
import { supabase } from '../supabaseClient';
import type { Book } from './BookDetailModal';

interface ChatWidgetProps {
  userId: string;
  books: Book[];
  onRefresh: () => Promise<void>;
  onFilterChange: (filter: 'all' | Book['status']) => void;
}

export function ChatWidget({ userId, books, onRefresh, onFilterChange }: ChatWidgetProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);

  const [messages, setMessages] = useState<{ role: 'user' | 'assistant'; text: string }[]>([
    {
      role: 'assistant',
      text: 'Bonjour ! Je connais tes statistiques et tes coups de cœur. Tu peux aussi utiliser le micro pour me parler !',
    },
  ]);

  function toggleVoice() {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert("La reconnaissance vocale n'est pas supportée sur ce navigateur (essaie Chrome ou Safari).");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'fr-FR';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setIsListening(true);

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      if (transcript) {
        sendMessage(transcript);
      }
    };

    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);

    recognitionRef.current = recognition;
    recognition.start();
  }

  async function sendMessage(textToSend: string) {
    if (!textToSend.trim() || loading) return;

    const userMsg = textToSend.trim();
    const currentHistory = [...messages];
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text: userMsg }]);
    setLoading(true);

    try {
      const livresSimplifies = books.map((b) => ({
        id: b.id,
        title: b.title,
        authors: b.authors,
        status: b.status,
        rating: b.rating,
      }));

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMsg,
          livres: livresSimplifies,
          historique: currentHistory,
        }),
      });

      const data = await res.json();
      setMessages((prev) => [...prev, { role: 'assistant', text: data.reponse || 'Action effectuée.' }]);

      if (data.action === 'AJOUTER' && data.donnees?.title) {
        await supabase.from('books').insert([
          {
            user_id: userId,
            title: data.donnees.title,
            authors: data.donnees.authors || [],
            status: data.donnees.status || 'to_read',
            rating: data.donnees.rating || 0,
            cover_url: data.donnees.cover_url || null,
            dominant_color: data.donnees.dominant_color || '#57534e',
          },
        ]);
        await onRefresh();
      } else if (data.action === 'MODIFIER' && data.donnees?.id) {
        const updates: Partial<Book> = {};
        if (data.donnees.status) updates.status = data.donnees.status;
        if (typeof data.donnees.rating === 'number' && data.donnees.rating > 0) {
          updates.rating = data.donnees.rating;
        }
        await supabase.from('books').update(updates).eq('id', data.donnees.id);
        await onRefresh();
      } else if (data.action === 'SUPPRIMER' && data.donnees?.id) {
        await supabase.from('books').delete().eq('id', data.donnees.id);
        await onRefresh();
      } else if (data.action === 'FILTRER' && data.donnees?.filtre) {
        onFilterChange(data.donnees.filtre);
      }
    } catch {
      setMessages((prev) => [...prev, { role: 'assistant', text: "Impossible de joindre l'assistant." }]);
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    sendMessage(input);
  }

  const quickPrompts = [
    { label: '📊 Mes stats', prompt: 'Fais-moi un résumé complet de mes statistiques de lecture.' },
    { label: '💡 Recommandations', prompt: 'Recommande-moi 3 livres selon mes livres les mieux notés.' },
    { label: '📖 En cours', prompt: 'Affiche uniquement mes livres en cours de lecture.' },
  ];

  return (
    <div className="fixed bottom-6 right-6 z-50">
      {isOpen ? (
        <div className="w-80 sm:w-96 bg-white rounded-2xl shadow-2xl border border-stone-200 overflow-hidden flex flex-col">
          <div className="bg-stone-900 text-white px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles size={16} className="text-amber-300" />
              <span className="font-medium text-sm">Assistant Rayonnage</span>
            </div>
            <button onClick={() => setIsOpen(false)} className="text-stone-400 hover:text-white">
              <X size={18} />
            </button>
          </div>

          <div className="p-4 h-72 overflow-y-auto flex flex-col gap-3 bg-[#FAF9F6]">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`text-sm px-3.5 py-2.5 rounded-2xl max-w-[85%] whitespace-pre-line ${
                  m.role === 'user'
                    ? 'bg-stone-900 text-white self-end rounded-br-sm'
                    : 'bg-white border border-stone-200 text-stone-800 self-start rounded-bl-sm shadow-sm'
                }`}
              >
                {m.text}
              </div>
            ))}
            {loading && <div className="text-xs text-stone-400 italic">Réflexion en cours...</div>}
            {isListening && (
              <div className="text-xs text-red-600 font-medium animate-pulse">
                🎙️ Parle maintenant, je t'écoute...
              </div>
            )}
          </div>

          <div className="px-3 py-2 bg-[#FAF9F6] border-t border-stone-200/70 flex gap-1.5 overflow-x-auto">
            {quickPrompts.map((qp, idx) => (
              <button
                key={idx}
                type="button"
                disabled={loading}
                onClick={() => sendMessage(qp.prompt)}
                className="text-xs whitespace-nowrap bg-white border border-stone-200 text-stone-700 px-2.5 py-1 rounded-full hover:bg-stone-100 disabled:opacity-50"
              >
                {qp.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleFormSubmit} className="p-2.5 bg-white border-t border-stone-200 flex gap-1.5 items-center">
            <button
              type="button"
              onClick={toggleVoice}
              disabled={loading}
              title="Dicter un message"
              className={`p-2 rounded-full transition-colors ${
                isListening
                  ? 'bg-red-600 text-white animate-pulse'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              {isListening ? <MicOff size={16} /> : <Mic size={16} />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={isListening ? 'Écoute en cours...' : 'Écris ou dicte ta demande...'}
              className="flex-1 text-sm bg-stone-100 rounded-full px-3.5 py-2 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="bg-stone-900 text-white p-2 rounded-full hover:bg-stone-800 disabled:opacity-50"
            >
              <Send size={16} />
            </button>
          </form>
        </div>
      ) : (
        <button
          onClick={() => setIsOpen(true)}
          className="flex items-center gap-2 bg-stone-900 text-white px-4 py-3 rounded-full shadow-lg hover:bg-stone-800 transition-transform hover:scale-105"
        >
          <Sparkles size={18} className="text-amber-300" />
          <span className="text-sm font-medium">Assistant</span>
        </button>
      )}
    </div>
  );
}
