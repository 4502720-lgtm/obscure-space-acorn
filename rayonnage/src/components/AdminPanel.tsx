import { useEffect, useState } from 'react';
import { Shield, Trash2, BookOpen, Code2, X, Send, Users } from 'lucide-react';

interface AdminPanelProps {
  adminEmail: string;
  onClose: () => void;
}

export function AdminPanel({ adminEmail, onClose }: AdminPanelProps) {
  const [tab, setTab] = useState<'users' | 'dev'>('users');
  const [users, setUsers] = useState<any[]>([]);
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const [userBooks, setUserBooks] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // États pour l'IA Dev
  const [devInput, setDevInput] = useState('');
  const [devMessages, setDevMessages] = useState<{ role: 'user' | 'ai'; text: string }[]>([
    {
      role: 'ai',
      text: 'Mode Développeur actif. Demande-moi du code React, des requêtes SQL Supabase ou des idées d’architecture pour Rayonnage !',
    },
  ]);

  useEffect(() => {
    loadUsers();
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
    else if (data.error) alert(data.error);
    setLoading(false);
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

  async function handleAskDevAi(e: React.FormEvent) {
    e.preventDefault();
    if (!devInput.trim() || loading) return;
    const prompt = devInput.trim();
    setDevInput('');
    setDevMessages((prev) => [...prev, { role: 'user', text: prompt }]);
    setLoading(true);

    const data = await callAdminApi({ action: 'DEV_AI', devPrompt: prompt });
    setDevMessages((prev) => [
      ...prev,
      { role: 'ai', text: data.reply || data.error || 'Erreur IA.' },
    ]);
    setLoading(false);
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white text-stone-900 w-full max-w-4xl h-[85vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* En-tête */}
        <div className="bg-stone-900 text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Shield size={20} className="text-amber-400" />
            <h2 className="font-serif font-bold text-lg">Administration Rayonnage</h2>
          </div>
          <button onClick={onClose} className="text-stone-400 hover:text-white">
            <X size={20} />
          </button>
        </div>

        {/* Onglets */}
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
            <span>IA Copilote Dev</span>
          </button>
        </div>

        {/* Contenu */}
        {tab === 'users' ? (
          <div className="flex-1 grid grid-cols-1 md:grid-cols-2 overflow-hidden">
            {/* Liste des comptes */}
            <div className="border-r border-stone-200 overflow-y-auto p-4 space-y-2">
              <p className="text-xs uppercase tracking-wider text-stone-400 mb-3">Utilisateurs inscrits</p>
              {users.map((u) => (
                <div
                  key={u.id}
                  onClick={() => handleInspectUser(u)}
                  className={`p-3 rounded-xl border cursor-pointer flex items-center justify-between ${
                    selectedUser?.id === u.id ? 'border-stone-900 bg-stone-100' : 'border-stone-200 hover:bg-stone-50'
                  }`}
                >
                  <div className="overflow-hidden">
                    <p className="text-sm font-medium truncate">{u.email}</p>
                    <p className="text-[11px] text-stone-400">
                      Inscrit le {new Date(u.created_at).toLocaleDateString('fr-FR')}
                    </p>
                  </div>
                  {u.email !== adminEmail && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteUser(u);
                      }}
                      title="Supprimer ce compte"
                      className="p-2 text-red-500 hover:bg-red-50 rounded-lg"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Bibliothèque de l'utilisateur sélectionné */}
            <div className="overflow-y-auto p-4 bg-[#FAF9F6]">
              {selectedUser ? (
                <>
                  <h3 className="text-sm font-semibold mb-3">
                    Bibliothèque de {selectedUser.email} ({userBooks.length} livres)
                  </h3>
                  <div className="space-y-2">
                    {userBooks.map((b) => (
                      <div key={b.id} className="bg-white p-2.5 rounded-lg border border-stone-200 flex items-center gap-3">
                        <BookOpen size={16} className="text-stone-400 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium truncate">{b.title}</p>
                          <p className="text-xs text-stone-500 truncate">{b.authors?.join(', ')}</p>
                        </div>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">
                          {b.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-sm text-stone-400 text-center mt-12">
                  Clique sur un compte à gauche pour inspecter sa bibliothèque.
                </p>
              )}
            </div>
          </div>
        ) : (
          /* Onglet IA Dev */
          <div className="flex-1 flex flex-col overflow-hidden bg-[#FAF9F6]">
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {devMessages.map((m, idx) => (
                <div
                  key={idx}
                  className={`text-sm p-3.5 rounded-2xl max-w-[85%] whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-stone-900 text-white self-end ml-auto'
                      : 'bg-white border border-stone-200 text-stone-800 shadow-sm font-mono text-xs'
                  }`}
                >
                  {m.text}
                </div>
              ))}
              {loading && <p className="text-xs text-stone-400 italic">Génération du code...</p>}
            </div>
            <form onSubmit={handleAskDevAi} className="p-3 bg-white border-t border-stone-200 flex gap-2">
              <input
                type="text"
                value={devInput}
                onChange={(e) => setDevInput(e.target.value)}
                placeholder="Ex: Donne-moi le SQL pour ajouter une colonne 'notes_perso' sur Supabase..."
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
