import { createClient } from '@supabase/supabase-js';

declare const process: {
  env: {
    SUPABASE_URL?: string;
    SUPABASE_SERVICE_ROLE_KEY?: string;
    ADMIN_EMAIL?: string;
    OPENROUTER_API_KEY?: string;
    GITHUB_TOKEN?: string;
    GITHUB_REPO?: string;
  };
};

declare const Buffer: {
  from(str: string, encoding?: string): { toString(encoding?: string): string };
};

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  const { adminEmail, action, targetUserId, devPrompt, targetFile } = req.body;

  if (!process.env.ADMIN_EMAIL || adminEmail !== process.env.ADMIN_EMAIL) {
    return res.status(403).json({ error: 'Accès refusé : vous n’êtes pas administrateur.' });
  }

  const supabaseAdmin = createClient(
    process.env.SUPABASE_URL || '',
    process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  );

  const repo = (process.env.GITHUB_REPO || '').trim();
  const token = (process.env.GITHUB_TOKEN || '').trim();
  const ghApi = 'https://github.com' + `/repos/${repo}`;
  const ghHeaders = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github.v3+json',
    'Content-Type': 'application/json',
  };

  try {
    // 1. Lister tous les comptes
    if (action === 'LIST_USERS') {
      const { data, error } = await supabaseAdmin.auth.admin.listUsers();
      if (error) throw error;
      return res.status(200).json({
        users: data.users.map((u) => ({
          id: u.id,
          email: u.email,
          created_at: u.created_at,
        })),
      });
    }

    // 2. Voir la bibliothèque d'un utilisateur
    if (action === 'GET_USER_BOOKS' && targetUserId) {
      const { data, error } = await supabaseAdmin
        .from('books')
        .select('*')
        .eq('user_id', targetUserId)
        .order('added_at', { ascending: false });
      if (error) throw error;
      return res.status(200).json({ books: data });
    }

    // 3. Supprimer un compte utilisateur
    if (action === 'DELETE_USER' && targetUserId) {
      await supabaseAdmin.from('books').delete().eq('user_id', targetUserId);
      const { error } = await supabaseAdmin.auth.admin.deleteUser(targetUserId);
      if (error) throw error;
      return res.status(200).json({ success: true });
    }

    // 4. Lister les fichiers du projet sur GitHub (détecte automatiquement la branche principale)
    if (action === 'LIST_FILES') {
      if (!token || !repo) {
        return res.status(200).json({ files: [], error: 'GITHUB_TOKEN ou GITHUB_REPO manquant sur Vercel.' });
      }
      const repoInfoRes = await fetch(ghApi, { headers: ghHeaders });
      const repoInfo = await repoInfoRes.json();
      if (!repoInfoRes.ok) {
        return res.status(200).json({ files: [], error: `Erreur GitHub (${repo}): ${repoInfo.message}` });
      }
      const branch = repoInfo.default_branch || 'main';
      const treeRes = await fetch(`${ghApi}/git/trees/${branch}?recursive=1`, { headers: ghHeaders });
      const treeData = await treeRes.json();
      const files = (treeData.tree || [])
        .filter((f: any) => f.type === 'blob')
        .map((f: any) => f.path);
      return res.status(200).json({ files });
    }

    // 5. IA Copilote Dev connectée à GitHub
    if (action === 'DEV_AI' && devPrompt) {
      if (!token || !repo) {
        return res.status(200).json({ reply: 'Erreur : GITHUB_TOKEN ou GITHUB_REPO manquant sur Vercel.' });
      }

      let fileContent = '';
      let fileSha = '';
      if (targetFile) {
        const fileRes = await fetch(`${ghApi}/contents/${targetFile}`, { headers: ghHeaders });
        if (fileRes.ok) {
          const fileData = await fileRes.json();
          fileSha = fileData.sha;
          fileContent = Buffer.from(fileData.content, 'base64').toString('utf-8');
        } else {
          const err = await fileRes.json();
          return res.status(200).json({ reply: `Impossible de lire ${targetFile} sur GitHub : ${err.message}` });
        }
      }

      // On utilise un séparateur unique plutôt que du JSON pour éviter les erreurs d'échappement de code
      const systemPrompt = `
Tu es l'architecte IA autonome de "Rayonnage" connecté au dépôt GitHub (${repo}).
${targetFile ? `Fichier sélectionné : "${targetFile}"\nContenu actuel :\n${fileContent}` : 'Aucun fichier sélectionné.'}

Si l'utilisateur demande de modifier ou créer le fichier sélectionné, réponds EXACTEMENT avec cette structure :
EXPLICATION: [Ton explication courte en français]
===CODE_START===
[LE CODE COMPLET DU FICHIER MIS À JOUR, SANS BALISES MARKDOWN]
===CODE_END===

Sinon, réponds simplement avec ton conseil technique.
`;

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
            { role: 'system', content: systemPrompt },
            { role: 'user', content: devPrompt },
          ],
        }),
      });

      const aiData = await aiRes.json();
      if (!aiRes.ok || aiData.error) {
        return res.status(200).json({ reply: `Erreur OpenRouter : ${aiData.error?.message || aiRes.statusText}` });
      }

      const rawText = aiData.choices?.[0]?.message?.content || '';
      const codeMatch = rawText.match(/===CODE_START===([\s\S]*?)===CODE_END===/);

      if (codeMatch && targetFile) {
        let newCode = codeMatch[1].trim();
        // Retire d'éventuelles balises ```tsx ou ``` au début et à la fin
        newCode = newCode.replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/i, '').trim();

        const explication = rawText.split('===CODE_START===')[0].replace('EXPLICATION:', '').trim();

        const encodedContent = Buffer.from(newCode, 'utf-8').toString('base64');
        const commitRes = await fetch(`${ghApi}/contents/${targetFile}`, {
          method: 'PUT',
          headers: ghHeaders,
          body: JSON.stringify({
            message: `IA Admin: mise à jour de ${targetFile}`,
            content: encodedContent,
            sha: fileSha || undefined,
          }),
        });

        const commitData = await commitRes.json();
        if (commitRes.ok) {
          return res.status(200).json({
            reply: `✅ Fichier "${targetFile}" modifié et poussé sur GitHub !\n\n${explication}`,
          });
        } else {
          return res.status(200).json({
            reply: `❌ Échec du push GitHub (${commitRes.status}) : ${commitData.message}`,
          });
        }
      }

      return res.status(200).json({ reply: rawText });
    }

    return res.status(400).json({ error: 'Action invalide' });
  } catch (err: any) {
    return res.status(200).json({ reply: `Erreur technique : ${err.message}` });
  }
}

