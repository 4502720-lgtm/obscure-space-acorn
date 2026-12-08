import { useEffect, useState, useRef } from 'react';
import {
  Shield,
  Trash2,
  BookOpen,
  Code2,
  X,
  Send,
  Users,
  FileCode,
  Mic,
  MicOff,
  Sparkles,
  RefreshCw,
  Wand2,
} from 'lucide-react';

interface AdminPanelProps {
  adminEmail: string;
  onClose: () => void;
}

interface DevIdea {
  titre: string;
  description: string;
  promptTechnique: string;
}

export function AdminPanel({ adminEmail, onClose }: AdminPanelProps) {
  const [tab, setTab] = useState<'users' | 'dev'>('users');
  const [users, setUsers] = useState<any[]>([]);
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const [userBooks, setUserBooks] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // États pour l'IA Dev + Idées auto + Voix
  const [repoFiles, setRepoFiles] = useState<string[]>([]);
  const [targetFile, setTargetFile] = useState<string>('ALL');
  const [devInput, setDevInput] = useState('');
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);

  const [currentIdea, setCurrentIdea] = useState<DevIdea | null>(null);
  const [loadingIdea, setLoadingIdea] = useState(false);

  const [devMessages, setDevMessages] = useState<{ role: 'user' | 'ai'; text: string }[]>([
    {
      role: 'ai',
      text: 'IA connectée à GitHub ! Clique sur « Faire » pour exécuter l’idée proposée, ou dicte/écris ta propre demande.',
    },
  ]);

  useEffect(() => {
    loadUsers();
    loadFiles();
    fetchNextIdea();
  }, []);

  async function callAdminApi(payload: any) {
    const res = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminEmail, ...payload }),
    });
    return res.json();
  }

  async function loadUsers() {
    setLoading(true);
    const data = await callAdminApi({ action: 'LIST_USERS' });
    if (data.users) setUsers(data.users);
    setLoading(false);
  }

  async function loadFiles() {
    const data = await callAdminApi({ action: 'LIST_FILES' });
    if (data.files) setRepoFiles(data.files);
  }

  async function fetchNextIdea() {
    setLoadingIdea(true);
    try {
      const data = await callAdminApi({ action: 'SUGGEST_IDEA' });
      if (data.idea) setCurrentIdea(data.idea);
    } catch {
      // Ignore silencieusement
    } finally {
      setLoadingIdea(false);
    }
  }

  async function handleInspectUser(user: any) {
    setSelectedUser(user);
    setUserBooks([]);
    const data = await callAdminApi({ action: 'GET_USER_BOOKS', targetUserId: user.id });
    if (data.books) setUserBooks(data.books);
  }

  async function handleDeleteUser(user: any) {
    if (!confirm(`Supprimer définitivement le compte ${user.email} et tous ses livres ?`)) return;
    const data = await callAdminApi({ action: 'DELETE_USER', targetUserId: user.id });
    if (data.success) {
      if (selectedUser?.id === user.id) setSelectedUser(null);
      loadUsers();
    } else {
      alert(data.error || 'Erreur lors de la suppression');
    }
  }

  function toggleVoice() {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert("La reconnaissance vocale n'est pas supportée sur ce navigateur.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'fr-FR';
    recognition.interimResults = false;

    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      if (transcript) {
        executeDevPrompt(transcript);
      }
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);

    recognitionRef.current = recognition;
    recognition.start();
  }

  async function executeDevPrompt(promptText: string, displayTitle?: string) {
    if (!promptText.trim() || loading) return;
    setDevInput('');
    setDevMessages((prev) => [...prev, { role: 'user', text: displayTitle || promptText }]);
    setLoading(true);

    const data = await callAdminApi({
      action: 'DEV_AI',
      devPrompt: promptText,
      targetFile: targetFile || 'ALL',
    });

    setDevMessages((prev) => [
      ...prev,
      { role: 'ai', text: data.reply || data.error || 'Erreur IA.' },
    ]);
    setLoading(false);

    // Dès que la modification est terminée (par bouton ou chat), on génère une nouvelle idée !
    await loadFiles();
    await fetchNextIdea();
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    executeDevPrompt(devInput);
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white text-stone-900 w-full max-w-4xl h-[85vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="bg-stone-900 text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Shield size={20} className="text-amber-400" />
            <h2 className="font-serif font-bold text-lg">Administration Rayonnage</h2>
          </div>
          <button onClick={onClose} className="text-stone-400 hover:text-white">
            <X size={20} />
          </button>
        </div>

        <div className="flex border-b border-stone-200 bg-stone-50 px-6 gap-4">
          <button
            onClick={() => setTab('users')}
            className={`py-3 text-sm font-medium flex items-center gap-2 border-b-2 ${
              tab === 'users' ? 'border-stone-900 text-stone-900' : 'border-transparent text-stone-500'
            }`}
          >
            <Users size={16} />
            <span>Comptes ({users.length})</span>
          </button>
          <button
            onClick={() => setTab('dev')}
            className={`py-3 text-sm font-medium flex items-center gap-2 border-b-2 ${
              tab === 'dev' ? 'border-stone-900 text-stone-900' : 'border-transparent text-stone-500'
            }`}
          >
            <Code2 size={16} />
            <span>IA Copilote GitHub</span>
          </button>
        </div>

        {tab === 'users' && (
          <div className="flex-1 grid grid-cols-1 md:grid-cols-2 overflow-hidden">
            <div className="border-r border-stone-200 overflow-y-auto p-4 space-y-2">
              {users.map((u) => (
                <div
                  key={u.id}
                  onClick={() => handleInspectUser(u)}
                  className={`p-3 rounded-xl border cursor-pointer flex items-center justify-between ${
                    selectedUser?.id === u.id ? 'border-stone-900 bg-stone-100' : 'border-stone-200'
                  }`}
                >
                  <div className="overflow-hidden">
                    <p className="text-sm font-medium truncate">{u.email}</p>
                    <p className="text-[11px] text-stone-400">
                      {new Date(u.created_at).toLocaleDateString('fr-FR')}
                    </p>
                  </div>
                  {u.email !== adminEmail && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteUser(u);
                      }}
                      className="p-2 text-red-500 hover:bg-red-50 rounded-lg"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="overflow-y-auto p-4 bg-[#FAF9F6]">
              {selectedUser ? (
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold mb-3">
                    {selectedUser.email} ({userBooks.length} livres)
                  </h3>
                  {userBooks.map((b) => (
                    <div key={b.id} className="bg-white p-2.5 rounded-lg border border-stone-200 flex items-center gap-3">
                      <BookOpen size={16} className="text-stone-400 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">{b.title}</p>
                        <p className="text-xs text-stone-500 truncate">{b.authors?.join(', ')}</p>
                      </div>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-stone-100">{b.status}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-stone-400 text-center mt-12">Sélectionne un compte à gauche.</p>
              )}
            </div>
          </div>
        )}

                {tab === 'dev' && (
          <div className="flex-1 flex flex-col overflow-hidden bg-[#FAF9F6]">
            <div className="px-4 py-2 bg-white border-b border-stone-200 flex items-center gap-2">
              <FileCode size={15} className="text-stone-500 shrink-0" />
              <select
                value={targetFile}
                onChange={(e) => setTargetFile(e.target.value)}
                className="flex-1 text-xs bg-stone-100 border border-stone-200 rounded-lg px-2.5 py-1.5 font-medium"
              >
                <option value="ALL">🌐 Tous les fichiers (Mode Autonome)</option>
                {repoFiles.map((f) => (
                  <option key={f} value={f}>
                    📄 {f}
                  </option>
                ))}
              </select>
            </div>

            <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                  <Sparkles size={13} className="text-amber-600 shrink-0" />
                  <span className="truncate">
                    {loadingIdea ? 'Recherche d’une idée...' : currentIdea ? currentIdea.titre : 'Boîte à idées IA'}
                  </span>
                </p>
                {currentIdea && !loadingIdea && (
                  <p className="text-[11px] text-amber-800/80 line-clamp-1 mt-0.5">{currentIdea.description}</p>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={loading || loadingIdea}
                  onClick={fetchNextIdea}
                  className="p-1.5 rounded-lg bg-white border border-amber-300 text-amber-800 hover:bg-amber-100"
                >
                  <RefreshCw size={14} className={loadingIdea ? 'animate-spin' : ''} />
                </button>
                {currentIdea && (
                  <button
                    type="button"
                    disabled={loading || loadingIdea}
                    onClick={() => {
                      setTargetFile('ALL');
                      executeDevPrompt(currentIdea.promptTechnique, `✨ Faire : ${currentIdea.titre}`);
                    }}
                    className="flex items-center gap-1 bg-stone-900 text-white text-xs font-medium px-3 py-1.5 rounded-lg hover:bg-stone-800"
                  >
                    <Wand2 size={13} className="text-amber-300" />
                    <span>Faire</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {devMessages.map((m, idx) => (
                <div
                  key={idx}
                  className={`text-sm p-3.5 rounded-2xl max-w-[85%] whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-stone-900 text-white self-end ml-auto'
                      : 'bg-white border border-stone-200 text-stone-800 shadow-sm text-xs'
                  }`}
                >
                  {m.text}
                </div>
              ))}
              {loading && <p className="text-xs text-amber-700 font-medium">Codage et déploiement en cours...</p>}
              {isListening && <p className="text-xs text-red-600 font-medium">🎙️ Parle maintenant...</p>}
            </div>

            <form onSubmit={handleFormSubmit} className="p-3 bg-white border-t border-stone-200 flex gap-2 items-center">
              <button
                type="button"
                onClick={toggleVoice}
                disabled={loading}
                className={`p-2.5 rounded-full ${
                  isListening ? 'bg-red-600 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                {isListening ? <MicOff size={16} /> : <Mic size={16} />}
              </button>
              <input
                type="text"
                value={devInput}
                onChange={(e) => setDevInput(e.target.value)}
                placeholder="Écris ou dicte une fonctionnalité..."
                className="flex-1 text-sm bg-stone-100 rounded-full px-4 py-2 focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading}
                className="bg-stone-900 text-white p-2.5 rounded-full hover:bg-stone-800"
              >
                <Send size={16} />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
