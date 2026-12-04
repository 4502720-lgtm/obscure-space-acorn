import React, { useState } from 'react';
import { Star, Trash2, X } from 'lucide-react';
import { supabase } from '../supabaseClient';

export interface Book {
  id: string;
  isbn: string;
  title: string;
  authors: string[];
  cover_url: string;
  page_count: number;
  description: string;
  status: 'to_read' | 'reading' | 'finished' | 'wishlist';
  rating: number;
  dominant_color: string;
  personal_notes: string;
  added_at: string;
}

interface Props {
  book: Book;
  onClose: () => void;
  onUpdated: () => void;
}

export const BookDetailModal: React.FC<Props> = ({ book, onClose, onUpdated }) => {
  const [status, setStatus] = useState(book.status);
  const [rating, setRating] = useState(book.rating || 0);
  const [notes, setNotes] = useState(book.personal_notes || '');
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    setSaving(true);
    await supabase
      .from('books')
      .update({ status, rating, personal_notes: notes })
      .eq('id', book.id);
    setSaving(false);
    onUpdated();
    onClose();
  }

  async function handleDelete() {
    if (!confirm('Supprimer ce livre de votre bibliothèque ?')) return;
    await supabase.from('books').delete().eq('id', book.id);
    onUpdated();
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-xl">
        <div className="flex justify-between items-start gap-4 mb-4">
          <div className="flex gap-4">
            {book.cover_url && (
              <img src={book.cover_url} alt={book.title} className="w-20 h-28 object-cover rounded-lg shadow" />
            )}
            <div>
              <h2 className="text-xl font-serif font-bold text-stone-900">{book.title}</h2>
              <p className="text-sm text-stone-600">{book.authors?.join(', ')}</p>
              <p className="text-xs text-stone-400 mt-1">
                ISBN : {book.isbn} {book.page_count > 0 && `• ${book.page_count} pages`}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-stone-400 hover:text-stone-700">
            <X size={20} />
          </button>
        </div>

        <div className="mb-4">
          <label className="block text-xs font-medium text-stone-500 mb-1.5">Statut</label>
          <div className="grid grid-cols-4 gap-2">
            {[
              { id: 'to_read', label: 'À lire' },
              { id: 'reading', label: 'En cours' },
              { id: 'finished', label: 'Lu' },
              { id: 'wishlist', label: 'Envies' },
            ].map((s) => (
              <button
                key={s.id}
                onClick={() => setStatus(s.id as any)}
                className={`py-1.5 rounded-lg text-xs font-medium border transition ${
                  status === s.id
                    ? 'bg-stone-900 text-white border-stone-900'
                    : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-4">
          <label className="block text-xs font-medium text-stone-500 mb-1">Note personnelle</label>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <button key={star} onClick={() => setRating(star)} type="button">
                <Star
                  size={22}
                  className={star <= rating ? 'fill-amber-400 text-amber-400' : 'text-stone-300'}
                />
              </button>
            ))}
          </div>
        </div>

        <div className="mb-4">
          <label className="block text-xs font-medium text-stone-500 mb-1">Notes personnelles</label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Citations, avis, prêté à..."
            className="w-full border border-stone-300 rounded-xl p-2.5 text-sm focus:outline-none focus:border-stone-800"
          />
        </div>

        {book.description && (
          <div className="mb-5">
            <label className="block text-xs font-medium text-stone-500 mb-1">Résumé</label>
            <p className="text-xs text-stone-600 leading-relaxed line-clamp-4">{book.description}</p>
          </div>
        )}

        <div className="flex items-center justify-between pt-3 border-t border-stone-100">
          <button
            onClick={handleDelete}
            className="flex items-center gap-1.5 text-xs text-red-600 hover:text-red-700"
          >
            <Trash2 size={15} /> Supprimer
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="bg-stone-900 text-white px-5 py-2 rounded-xl text-sm font-medium hover:bg-stone-800"
          >
            {saving ? 'Enregistrement...' : 'Enregistrer'}
          </button>
        </div>
      </div>
    </div>
  );
};
