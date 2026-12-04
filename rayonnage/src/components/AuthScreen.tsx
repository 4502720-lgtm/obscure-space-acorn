import React, { useState } from 'react';
import { supabase } from '../supabaseClient';

export const AuthScreen: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    const cleanEmail = email.replace(/["'\s]/g, '');

    const { error } = isSignUp
      ? await supabase.auth.signUp({ email: cleanEmail, password })
      : await supabase.auth.signInWithPassword({ email: cleanEmail, password });

    setLoading(false);
    if (error) {
      setErrorMsg(error.message);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center p-4">
      <div className="bg-white p-8 rounded-2xl shadow-sm border border-stone-200 max-w-sm w-full">
        <p className="text-xs uppercase tracking-widest text-stone-400">Bibliothèque personnelle</p>
        <h1 className="text-3xl font-serif font-bold text-stone-900 mb-6">Rayonnage</h1>
        <form onSubmit={handleAuth} noValidate className="space-y-4">
          <input
            type="text"
            placeholder="Email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value.replace(/["'\s]/g, ''))}
            className="w-full border border-stone-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-stone-800"
          />
          <input
            type="password"
            placeholder="Mot de passe"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full border border-stone-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-stone-800"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-stone-900 text-white py-2.5 rounded-xl text-sm font-medium hover:bg-stone-800 transition"
          >
            {loading ? 'Chargement...' : isSignUp ? 'Créer un compte' : 'Se connecter'}
          </button>
        </form>
        {errorMsg && (
          <p className="text-xs text-red-600 bg-red-50 p-2.5 rounded-lg mt-3 text-center">
            {errorMsg}
          </p>
        )}
        <button
          type="button"
          onClick={() => setIsSignUp(!isSignUp)}
          className="w-full text-xs text-stone-500 mt-4 hover:underline"
        >
          {isSignUp ? 'Déjà un compte ? Se connecter' : 'Pas encore de compte ? S’inscrire'}
        </button>
      </div>
    </div>
  );
};
