import { createClient } from '@supabase/supabase-js';

declare const process: {
  env: {
    SUPABASE_URL?: string;
    SUPABASE_SERVICE_ROLE_KEY?: string;
    ADMIN_EMAIL?: string;
    OPENROUTER_API_KEY?: string;
  };
};

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  const { adminEmail, action, targetUserId, devPrompt } = req.body;

  // Vérification stricte de sécurité
  if (!process.env.ADMIN_EMAIL || adminEmail !== process.env.ADMIN_EMAIL) {
    return res.status(403).json({ error: 'Accès refusé : vous n’êtes pas administrateur.' });
  }

  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(500).json({ error: 'Variables SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY manquantes sur Vercel.' });
  }

  const supabaseAdmin = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );

  try {
    // 1. Lister tous les comptes inscrits
    if (action === 'LIST_USERS') {
      const { data, error } = await supabaseAdmin.auth.admin.listUsers();
      if (error) throw error;
      const users = data.users.map((u) => ({
        id: u.id,
        email: u.email,
        created_at: u.created_at,
        last_sign_in_at: u.last_sign_in_at,
      }));
      return res.status(200).json({ users });
    }

    // 2. Voir la bibliothèque d'un utilisateur précis
    if (action === 'GET_USER_BOOKS' && targetUserId) {
      const { data, error } = await supabaseAdmin
        .from('books')
        .select('*')
        .eq('user_id', targetUserId)
        .order('added_at', { ascending: false });
      if (error) throw error;
      return res.status(200).json({ books: data });
    }

    // 3. Supprimer un compte utilisateur (et ses livres)
    if (action === 'DELETE_USER' && targetUserId) {
      await supabaseAdmin.from('books').delete().eq('user_id', targetUserId);
      const { error } = await supabaseAdmin.auth.admin.deleteUser(targetUserId);
      if (error) throw error;
      return res.status(200).json({ success: true });
    }

    // 4. IA Copilote Développeur pour améliorer le site
    if (action === 'DEV_AI' && devPrompt) {
      const openrouterUrl = 'https://openrouter.ai' + '/api/v1/chat/completions';
      const aiRes = await fetch(openrouterUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'openrouter/free',
          messages: [
            {
              role: 'system',
              content:
                'Tu es un architecte logiciel senior expert en React, TypeScript, Tailwind CSS, Supabase et Vercel. Tu aides le créateur de l’application "Rayonnage" à concevoir de nouvelles fonctionnalités, corriger des bugs, écrire des requêtes SQL Supabase (RLS) et optimiser son code. Sois direct, précis et fournis du code prêt à l’emploi.',
            },
            { role: 'user', content: devPrompt },
          ],
        }),
      });
      const aiData = await aiRes.json();
      const reply = aiData.choices?.[0]?.message?.content || 'Aucune réponse générée.';
      return res.status(200).json({ reply });
    }

    return res.status(400).json({ error: 'Action invalide' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erreur serveur admin' });
  }
}
