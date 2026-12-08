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
  const ghBase = ['https://', 'api.', 'github.com'].join('');
  const ghApi = `${ghBase}/repos/${repo}`;
  const branch = 'codespace-obscure-space-acorn-vp7g6x67656q3pxq';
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

    // 4. Lister les fichiers du projet sur GitHub
    if (action === 'LIST_FILES') {
      if (!token || !repo) {
        return res.status(200).json({ files: [], error: 'GITHUB_TOKEN ou GITHUB_REPO manquant sur Vercel.' });
      }
      const repoInfoRes = await fetch(ghApi, { headers: ghHeaders });
      const repoInfo = await repoInfoRes.json();
      if (!repoInfoRes.ok) {
        return res.status(200).json({ files: [], error: `Erreur GitHub (${repo}): ${repoInfo.message}` });
      }
      const branch = 'codespace-obscure-space-acorn-vp7g6x67656q3pxq';
      const treeRes = await fetch(`${ghApi}/git/trees/${branch}?recursive=1`, { headers: ghHeaders });
      const treeData = await treeRes.json();
      const files = (treeData.tree || [])
        .filter((f: any) => f.type === 'blob' && !f.path.includes('node_modules') && !f.path.includes('package-lock.json'))
        .map((f: any) => f.path);
      return res.status(200).json({ files });
    }

    // 4 bis. Générer automatiquement une idée d'amélioration basée sur le code actuel
    if (action === 'SUGGEST_IDEA') {
      if (!token || !repo) {
        return res.status(200).json({ idea: null });
      }
      const treeRes = await fetch(`${ghApi}/git/trees/${branch}?recursive=1`, { headers: ghHeaders });
      const treeData = await treeRes.json();
      const fileList = (treeData.tree || [])
        .filter((f: any) => f.type === 'blob' && f.path.startsWith('rayonnage/src/'))
        .map((f: any) => f.path);

      const openrouterUrl = ['https://', 'openrouter.ai', '/api/v1/chat/completions'].join('');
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
              content: `Tu es le Product Manager et Lead Dev de l'application "Rayonnage" (gestionnaire de bibliothèque personnelle).
Voici les fichiers actuels du projet : ${fileList.join(', ')}.
Propose UNE SEULE nouvelle idée de fonctionnalité utile, concrète et réalisable en React/Tailwind/Supabase qui n'existe pas encore dans l'app.
Réponds UNIQUEMENT au format JSON strict suivant :
{
  "titre": "Titre court et accrocheur (max 6 mots)",
  "description": "Explication en 1 phrase de ce que ça apporte à l'utilisateur",
  "promptTechnique": "Instruction précise et complète pour que le développeur IA code cette fonctionnalité dans les fichiers du projet"
}`,
            },
            { role: 'user', content: 'Donne-moi une nouvelle idée originale pour améliorer Rayonnage.' },
          ],
        }),
      });

      const aiData = await aiRes.json();
      let raw = aiData.choices?.[0]?.message?.content || '';
      raw = raw.replace(/```json/gi, '').replace(/```/g, '').trim();
      const idea = JSON.parse(raw);
      return res.status(200).json({ idea });
    }

    if (action === 'DEV_AI' && devPrompt) {
      if (!token || !repo) {
        return res.status(200).json({ reply: 'Erreur : GITHUB_TOKEN ou GITHUB_REPO manquant sur Vercel.' });
      }

      let contextCode = '';
      const shaMap: Record<string, string> = {};

      if (targetFile === 'ALL') {
        // Récupère l'arbre complet et lit tous les fichiers de code du dossier rayonnage
        const repoInfoRes = await fetch(ghApi, { headers: ghHeaders });
        const repoInfo = await repoInfoRes.json();
        const branch = repoInfo.default_branch || 'main';
        const treeRes = await fetch(`${ghApi}/git/trees/${branch}?recursive=1`, { headers: ghHeaders });
        const treeData = await treeRes.json();

        const codeFiles = (treeData.tree || [])
          .filter(
            (f: any) =>
              f.type === 'blob' &&
              f.path.startsWith('rayonnage/') &&
              /\.(tsx?|css|json|html)$/.test(f.path) &&
              !f.path.includes('package-lock.json')
          )
          .slice(0, 15); // Limite de sécurité pour ne pas dépasser la mémoire du modèle gratuit

        for (const f of codeFiles) {
          const fRes = await fetch(`${ghApi}/contents/${f.path}`, { headers: ghHeaders });
          if (fRes.ok) {
            const fData = await fRes.json();
            shaMap[f.path] = fData.sha;
            const decoded = Buffer.from(fData.content, 'base64').toString('utf-8');
            contextCode += `\n--- FICHIER: ${f.path} ---\n${decoded}\n`;
          }
        }
      } else if (targetFile) {
        const fileRes = await fetch(`${ghApi}/contents/${targetFile}`, { headers: ghHeaders });
        if (fileRes.ok) {
          const fileData = await fileRes.json();
          shaMap[targetFile] = fileData.sha;
          const decoded = Buffer.from(fileData.content, 'base64').toString('utf-8');
          contextCode = `\n--- FICHIER: ${targetFile} ---\n${decoded}\n`;
        } else {
          const err = await fileRes.json();
          return res.status(200).json({ reply: `Impossible de lire ${targetFile} : ${err.message}` });
        }
      }

      const systemPrompt = `
Tu es l'architecte IA autonome de "Rayonnage" connecté directement au dépôt GitHub (${repo}).
${contextCode ? `Voici le code source actuel du projet :\n${contextCode}` : 'Aucun fichier sélectionné.'}

Si l'utilisateur demande de modifier ou créer un ou plusieurs fichiers, réponds EXACTEMENT avec ce format (tu peux inclure plusieurs blocs ===FILE:...=== si plusieurs fichiers doivent être modifiés ou créés) :

EXPLICATION: [Ton explication claire en français des changements effectués]
===FILE: chemin/exact/du/fichier.tsx===
[CODE COMPLET DU FICHIER SANS BALISES MARKDOWN]
===END_FILE===

Si c'est une simple question sans modification de code, réponds normalement en français.
`;

      const openrouterUrl = ['https://', 'openrouter.ai', '/api/v1/chat/completions'].join('');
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
      const fileRegex = /===FILE:\s*([^\n=]+)===\n([\s\S]*?)===END_FILE===/g;
      const matches = [...rawText.matchAll(fileRegex)];

      if (matches.length > 0) {
        const updatedFiles: string[] = [];
        const errors: string[] = [];

        for (const match of matches) {
          const filePath = match[1].trim();
          let newCode = match[2].trim();
          newCode = newCode.replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/i, '').trim();

          // Récupère le SHA si c'est un fichier existant non encore dans shaMap
          let currentSha = shaMap[filePath];
          if (!currentSha) {
            const checkRes = await fetch(`${ghApi}/contents/${filePath}`, { headers: ghHeaders });
            if (checkRes.ok) {
              const checkData = await checkRes.json();
              currentSha = checkData.sha;
            }
          }

          const encodedContent = Buffer.from(newCode, 'utf-8').toString('base64');
          const commitRes = await fetch(`${ghApi}/contents/${filePath}`, {
            method: 'PUT',
            headers: ghHeaders,
            body: JSON.stringify({
              message: `IA Admin: mise à jour de ${filePath}`,
              content: encodedContent,
              sha: currentSha || undefined,
            }),
          });

          if (commitRes.ok) {
            updatedFiles.push(filePath);
          } else {
            const errData = await commitRes.json();
            errors.push(`${filePath}: ${errData.message}`);
          }
        }

        const explication = rawText.split('===FILE:')[0].replace('EXPLICATION:', '').trim();
        let summary = '';
        if (updatedFiles.length > 0) {
          summary += `✅ Fichiers mis à jour sur GitHub :\n• ${updatedFiles.join('\n• ')}\n\n`;
        }
        if (errors.length > 0) {
          summary += `❌ Erreurs :\n• ${errors.join('\n• ')}\n\n`;
        }
        return res.status(200).json({ reply: `${summary}${explication}` });
      }

      return res.status(200).json({ reply: rawText });
    }

    return res.status(400).json({ error: 'Action invalide' });
  } catch (err: any) {
    return res.status(200).json({ reply: `Erreur technique : ${err.message}` });
  }
}
