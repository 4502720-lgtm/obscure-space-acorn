import React, { useState } from 'react';
import { Camera, Search, Upload, BookOpen, X, ArrowLeft } from 'lucide-react';
import { supabase } from '../supabaseClient';
import {
  fetchBookByISBN,
  searchBooksByQuery,
  extractDominantColor,
  cleanISBN,
  type BookMetadata,
} from '../services/bookService';

interface Props {
  userId: string;
  onClose: () => void;
  onStartScan: () => void;
}

export const AddBookModal: React.FC<Props> = ({ userId, onClose, onStartScan }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<BookMetadata[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [manualMode, setManualMode] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualAuthor, setManualAuthor] = useState('');
  const [manualFile, setManualFile] = useState<File | null>(null);

  async function saveBook(metadata: BookMetadata) {
    const { error } = await supabase
      .from('books')
      .insert([{ ...metadata, user_id: userId, status: 'to_read', rating: 0 }]);

    setLoading(false);
    if (error) {
      if (error.code === '23505') {
        setErrorMsg('Ce livre est déjà dans votre bibliothèque.');
      } else {
        setErrorMsg(`Erreur base de données : ${error.message}`);
      }
    } else {
      onClose();
    }
  }

  async function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSearchResults([]);
    setManualMode(false);

    const cleaned = cleanISBN(searchQuery);
    const isIsbn = /^(978|979)\d{10}$/.test(cleaned) || /^\d{9}[\dX]$/.test(cleaned);

    if (isIsbn) {
      setLoading(true);
      const metadata = await fetchBookByISBN(cleaned);
      if (!metadata) {
        setLoading(false);
        setManualMode(true);
        setErrorMsg('ISBN introuvable sur Open Library. Saisissez le livre manuellement.');
        return;
      }
      await saveBook(metadata);
    } else {
      setLoading(true);
      const results = await searchBooksByQuery(searchQuery);
      setLoading(false);
      if (results.length === 0) {
        setErrorMsg('Aucun livre trouvé. Essayez un autre terme ou ajoutez-le manuellement.');
      } else {
        setSearchResults(results);
      }
    }
  }

  async function handleSelectResult(bookMeta: BookMetadata) {
    setLoading(true);
    const color = await extractDominantColor(bookMeta.cover_url);
    await saveBook({ ...bookMeta, dominant_color: color });
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    let uploadedCoverUrl = '';

    // 1. Upload de l'image si sélectionnée
    if (manualFile) {
      const fileExt = manualFile.name.split('.').pop() || 'jpg';
      const fileName = `${userId}/${Date.now()}.${fileExt}`;
      const { data, error: uploadError } = await supabase.storage
        .from('covers')
        .upload(fileName, manualFile, { upsert: true });

      if (uploadError) {
        setLoading(false);
        setErrorMsg(`Erreur upload photo : ${uploadError.message}`);
        return;
      }

      if (data) {
        uploadedCoverUrl = supabase.storage.from('covers').getPublicUrl(data.path).data.publicUrl;
      }
    }

    // 2. Utilise l'ISBN uniquement s'il est valide (10 ou 13 chiffres), sinon génère un ID unique
    const cleaned = cleanISBN(searchQuery);
    const validIsbn = cleaned.length === 10 || cleaned.length === 13 ? cleaned : `MANUAL-${Date.now()}`;
    const color = uploadedCoverUrl ? await extractDominantColor(uploadedCoverUrl) : '#78716c';

    await saveBook({
      isbn: validIsbn,
      title: manualTitle.trim(),
      authors: [manualAuthor.trim() || 'Auteur inconnu'],
      cover_url: uploadedCoverUrl,
      page_count: 0,
      description: '',
      dominant_color: color,
    });
  }

  return (
    <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-2">
            {manualMode && (
              <button
                type="button"
                onClick={() => {
                  setManualMode(false);
                  setErrorMsg('');
                }}
                className="text-stone-400 hover:text-stone-700"
              >
                <ArrowLeft size={18} />
              </button>
            )}
            <h2 className="text-lg font-serif font-bold">
              {manualMode ? 'Ajout manuel' : 'Ajouter un livre'}
            </h2>
          </div>
          <button onClick={onClose} className="text-stone-400 hover:text-stone-700">
            <X size={20} />
          </button>
        </div>

        {!manualMode ? (
          <div className="space-y-4">
            <button
              onClick={onStartScan}
              className="w-full py-3 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl font-medium flex items-center justify-center gap-2"
            >
              <Camera size={18} />
              <span>Scanner le code-barres</span>
            </button>

            <div className="text-center text-xs text-stone-400">ou rechercher</div>

            <form onSubmit={handleSearchSubmit} className="flex gap-2">
              <input
                type="text"
                placeholder="Titre, auteur ou ISBN..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="flex-1 border border-stone-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-stone-800"
                required
              />
              <button
                type="submit"
                disabled={loading}
                className="bg-stone-900 text-white px-4 py-2 rounded-xl text-sm flex items-center gap-1"
              >
                <Search size={16} />
                <span>{loading ? '...' : 'Chercher'}</span>
              </button>
            </form>

            {searchResults.length > 0 && (
              <div className="space-y-2 max-h-60 overflow-y-auto pt-2 border-t border-stone-100">
                {searchResults.map((res, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleSelectResult(res)}
                    className="w-full flex items-center gap-3 p-2 hover:bg-stone-100 rounded-xl text-left transition"
                  >
                    {res.cover_url ? (
                      <img src={res.cover_url} alt={res.title} className="w-10 h-14 object-cover rounded shadow-xs" />
                    ) : (
                      <div className="w-10 h-14 bg-stone-200 rounded flex items-center justify-center">
                        <BookOpen size={14} className="text-stone-400" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-stone-900 truncate">{res.title}</p>
                      <p className="text-xs text-stone-500 truncate">{res.authors.join(', ')}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setManualMode(true);
              }}
              className="w-full text-center text-xs text-stone-400 hover:text-stone-700 underline pt-2"
            >
              Saisir un livre manuellement
            </button>
          </div>
        ) : (
          <form onSubmit={handleManualSubmit} className="space-y-3">
            <input
              type="text"
              placeholder="Titre *"
              required
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
              className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-stone-800"
            />
            <input
              type="text"
              placeholder="Auteur *"
              required
              value={manualAuthor}
              onChange={(e) => setManualAuthor(e.target.value)}
              className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-stone-800"
            />
            <label className="flex items-center justify-center gap-2 border border-dashed border-stone-300 rounded-xl p-3 cursor-pointer hover:bg-stone-50 text-xs text-stone-600">
              <Upload size={16} />
              <span>{manualFile ? manualFile.name : 'Uploader une couverture (optionnel)'}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setManualFile(e.target.files?.[0] || null)}
              />
            </label>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-stone-900 text-white py-2.5 rounded-xl text-sm font-medium hover:bg-stone-800"
            >
              {loading ? 'Enregistrement...' : 'Ajouter manuellement'}
            </button>
          </form>
        )}

        {errorMsg && <p className="mt-3 text-xs text-red-600 bg-red-50 p-2.5 rounded-lg">{errorMsg}</p>}
      </div>
    </div>
  );
};
