import { useEffect, useState, useMemo } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Plus, BookOpen, LogOut, Star, Shield } from 'lucide-react';
import { supabase } from './supabaseClient';
import { fetchBookByISBN } from './services/bookService';
import { BarcodeScanner } from './components/BarcodeScanner';
import { AuthScreen } from './components/AuthScreen';
import { BookDetailModal, type Book } from './components/BookDetailModal';
import { AddBookModal } from './components/AddBookModal';
import { ChatWidget } from './components/ChatWidget';
import { ToolbarActions } from './components/ToolbarActions';
import { SharedLibraryView } from './components/SharedLibraryView';
import { AdminPanel } from './components/AdminPanel';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [filter, setFilter] = useState<'all' | Book['status']>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'color' | 'title'>('recent');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [isAdminOpen, setIsAdminOpen] = useState(false);

  const shareParam = new URLSearchParams(window.location.search).get('share');
  const isAdmin = session?.user?.email === 'edgamer3013@gmail.com';

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => setSession(session));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) return;
    fetchBooks();

    const channel = supabase
      .channel('books-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'books' }, () => fetchBooks())
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [session]);

  async function fetchBooks() {
    const { data } = await supabase.from('books').select('*').order('added_at', { ascending: false });
    if (data) setBooks(data);
  }

  async function handleScanSuccess(isbn: string) {
    setIsScanning(false);
    const metadata = await fetchBookByISBN(isbn);
    if (metadata) {
      await supabase.from('books').insert([{ ...metadata, status: 'to_read', rating: 0 }]);
    } else {
      alert('Livre introuvable via code-barres. Utilisez l’ajout manuel.');
    }
  }

  const displayedBooks = useMemo(() => {
    const list = filter === 'all' ? books : books.filter((b) => b.status === filter);
    return [...list].sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'color') return (a.dominant_color || '').localeCompare(b.dominant_color || '');
      return new Date(b.added_at).getTime() - new Date(a.added_at).getTime();
    });
  }, [books, filter, sortBy]);

  if (shareParam) {
    return (
      <SharedLibraryView
        encodedData={shareParam}
        onExitShare={() => {
          window.history.replaceState({}, '', window.location.pathname);
          window.location.reload();
        }}
      />
    );
  }

  if (!session) return <AuthScreen />;

  const counts = {
    all: books.length,
    to_read: books.filter((b) => b.status === 'to_read').length,
    reading: books.filter((b) => b.status === 'reading').length,
    finished: books.filter((b) => b.status === 'finished').length,
    wishlist: books.filter((b) => b.status === 'wishlist').length,
  };

return (
    <div className={`min-h-screen transition-colors ${darkMode ? 'bg-stone-950 text-stone-100' : 'bg-[#FAF9F6] text-stone-800'}`}>
      <header className="max-w-5xl mx-auto px-6 pt-10 pb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-stone-400 mb-1">Bibliothèque personnelle</p>
          <h1 className={`text-4xl font-serif font-bold ${darkMode ? 'text-white' : 'text-stone-900'}`}>Rayonnage</h1>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          {isAdmin && (
            <button
              onClick={() => setIsAdminOpen(true)}
              title="Mode Administrateur"
              className="p-2.5 rounded-full bg-amber-100 text-amber-800 hover:bg-amber-200 transition-colors"
            >
              <Shield size={18} />
            </button>
          )}
          <ToolbarActions
            books={books}
            darkMode={darkMode}
            onToggleDark={() => setDarkMode(!darkMode)}
          />
          <button
            onClick={() => setIsAddOpen(true)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-medium ${
              darkMode
                ? 'bg-white text-stone-900 hover:bg-stone-200'
                : 'bg-stone-900 text-white hover:bg-stone-800'
            }`}
          >
            <Plus size={18} />
            <span>Ajouter</span>
          </button>
          <button
            onClick={() => supabase.auth.signOut()}
            title="Déconnexion"
            className={`p-2.5 rounded-full transition-colors ${
              darkMode
                ? 'text-stone-400 hover:text-white hover:bg-stone-800'
                : 'text-stone-500 hover:text-stone-900 hover:bg-stone-200/60'
            }`}
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>

      <div className={`max-w-5xl mx-auto px-6 pb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b ${darkMode ? 'border-stone-800' : 'border-stone-200/80'}`}>
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: 'Tous', count: counts.all },
            { id: 'to_read', label: 'À lire', count: counts.to_read },
            { id: 'reading', label: 'En cours', count: counts.reading },
            { id: 'finished', label: 'Lu', count: counts.finished },
            { id: 'wishlist', label: 'Envies', count: counts.wishlist },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id as any)}
              className={`px-3.5 py-1.5 rounded-full text-sm flex items-center gap-1.5 ${
                filter === tab.id
                  ? darkMode
                    ? 'bg-white text-stone-900 font-medium'
                    : 'bg-stone-800 text-white font-medium'
                  : darkMode
                  ? 'bg-stone-800 text-stone-300'
                  : 'bg-stone-200/60 text-stone-600'
              }`}
            >
              <span>{tab.label}</span>
              <span className="text-xs opacity-75">{tab.count}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-sm text-stone-500">
          {[
            { id: 'recent', label: 'Récents' },
            { id: 'color', label: 'Couleur' },
            { id: 'title', label: 'Titre' },
          ].map((sort) => (
            <button
              key={sort.id}
              onClick={() => setSortBy(sort.id as any)}
              className={`px-2.5 py-1 rounded-md ${
                sortBy === sort.id
                  ? darkMode
                    ? 'bg-stone-800 text-white font-medium'
                    : 'bg-stone-200/80 text-stone-900 font-medium'
                  : ''
              }`}
            >
              {sort.label}
            </button>
          ))}
        </div>
      </div>

      <main className="max-w-5xl mx-auto px-6 py-8 pb-24">
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-6">
          {displayedBooks.map((book) => (
            <div
              key={book.id}
              onClick={() => setSelectedBook(book)}
              className="group cursor-pointer flex flex-col"
            >
              <div
                className="relative aspect-[2/3] rounded-lg overflow-hidden shadow-md transition-transform duration-300 group-hover:-translate-y-1.5"
                style={{ backgroundColor: book.dominant_color || '#e7e5e4' }}
              >
                {book.cover_url ? (
                  <img src={book.cover_url} alt={book.title} className="w-full h-full object-cover" loading="lazy" />
                ) : (
                  <div className="w-full h-full p-3 flex flex-col justify-between text-white">
                    <BookOpen size={20} className="opacity-60" />
                    <span className="text-xs font-serif font-semibold line-clamp-3">{book.title}</span>
                  </div>
                )}
                {book.rating > 0 && (
                  <div className="absolute bottom-1.5 right-1.5 bg-black/70 text-amber-400 text-[10px] px-1.5 py-0.5 rounded flex items-center gap-0.5">
                    <Star size={10} className="fill-amber-400" />
                    <span>{book.rating}</span>
                  </div>
                )}
              </div>
              <h3 className={`mt-2.5 text-sm font-medium line-clamp-1 ${darkMode ? 'text-stone-100' : 'text-stone-900'}`}>
                {book.title}
              </h3>
              <p className="text-xs text-stone-500 line-clamp-1">{book.authors?.join(', ')}</p>
            </div>
          ))}
        </div>
      </main>

      {isAddOpen && (
        <AddBookModal
          userId={session.user.id}
          onClose={() => setIsAddOpen(false)}
          onStartScan={() => {
            setIsAddOpen(false);
            setIsScanning(true);
          }}
        />
      )}

      {isScanning && (
        <BarcodeScanner
          onScanSuccess={handleScanSuccess}
          onClose={() => setIsScanning(false)}
        />
      )}

      {selectedBook && (
        <BookDetailModal
          book={selectedBook}
          onClose={() => setSelectedBook(null)}
          onUpdated={fetchBooks}
        />
      )}

      {isAdmin && isAdminOpen && session.user.email && (
        <AdminPanel
          adminEmail={session.user.email}
          onClose={() => setIsAdminOpen(false)}
        />
      )}

      <ChatWidget
        userId={session.user.id}
        books={books}
        onRefresh={fetchBooks}
        onFilterChange={setFilter}
      />
    </div>
  );
}