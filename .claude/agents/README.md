# Agents spécialisés (.claude/agents/)

Cette équipe remplace l'ancienne répartition en 7 domaines fonctionnels.

| Fichier | Rôle | Mode |
| --- | --- | --- |
| `architecte.md` | Schéma Prisma, migrations, `packages/shared`, contrats d'API | Écriture (seul sur ces fichiers) |
| `backend.md` | NestJS, droits, jobs BullMQ, module `ai`, tests API (`apps/api`) | Écriture |
| `frontend.md` | Next.js, PWA, appels API (`apps/web` sauf `components/ui` et `globals.css`) | Écriture |
| `design.md` | `docs/DESIGN.md`, `globals.css`, `components/ui`, page `/design`, revue UX/UI | Écriture |
| `securite.md` | Audit failles (isolation, RBAC, sessions, fichiers, fuites, injection IA) | **Lecture seule** |
| `tests.md` | Playwright, parcours E2E, cas d'échec, réseau lent | Écriture (tests uniquement) |
| `metier.md` | Cahier des charges, oublis indispensables, vocabulaire, droit sourcé | **Lecture seule** |

## Compatibilité Cursor

Dans Claude Code, la restriction de `securite` et `metier` passe par le champ frontmatter `tools` (uniquement lecture). Pour Cursor, configurer l'équivalent `readonly: true` sur ces deux agents. Aucun agent n'a accès à l'outil `Agent`/`Task` : aucun sous-agent ne peut en créer d'autres.
