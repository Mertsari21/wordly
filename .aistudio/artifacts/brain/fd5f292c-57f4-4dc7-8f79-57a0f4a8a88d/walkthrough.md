# Security Summary

**Reviewed Files**: 26
**Issues Resolved**: 4

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Outbound Pronunciation Audio URLs | `server.ts` | 174 | Audio links returned in third-party dictionary JSON were fetched without checking scheme or domain. | Medium | Fixed | Added `isAllowedDictionaryAudioUrl` requiring `https:` and an explicit allowlist of trusted pronunciation audio hosts. |
| Cross-Account Reference Checks in Policies | `supabase/schema.sql` | 98 | Policies on `words`, `word_tags`, and `study_logs` checked `user_id` ownership without verifying referenced `category_id`, `word_id`, and `tag_id` belonged to the same user. | Medium | Needs Follow-Up | Tightened `WITH CHECK` rules in `supabase/schema.sql` to verify referenced row ownership; apply the updated SQL file in the Supabase SQL Editor to update live database policies. |
| Backup JSON Import Validation | `src/context/VocabContext.tsx` | 817 | Workspace JSON import trusted imported identifiers and lacked field length bounds and cloud sync. | Medium | Fixed | Enforced strict schema validation, length limits, fresh user-scoped ID remapping, and automatic Supabase replacement sync when signed in. |
| Silent Read/Write Persistence Failures | `src/services/vocabRepository.ts` | 229 | Database read/write errors were not surfaced, and a failed initial select could fall through into repeated seeding attempts. | Medium | Fixed | Checked `{ error }` across all database queries and writes, stopped re-seeding on fetch failures, and added optimistic UI rollback with visible error alerts. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `src/lib/supabase.ts` | Uses only public `VITE_SUPABASE_URL` and publishable browser keys; no private admin or service-role keys exist in client code or `.env`. |
| Safe Text Rendering | `src/components/` | All user-entered words, translations, example sentences, and personal notes render through standard React JSX text bindings with zero raw HTML sinks. |
| Anonymous Access Isolation | `supabase/schema.sql` | Row Level Security is enabled on all 6 tables (`profiles`, `categories`, `tags`, `words`, `word_tags`, `study_logs`), blocking unauthenticated reads and writes. |
| TTS Endpoint Input & Response Bounds | `server.ts` | Enforces 32 KB request size cap, 500-character max text length, strict English character regex for dictionary fallback, `X-Content-Type-Options: nosniff`, and removes `x-powered-by`. |
| Browser Storage Resilience | `src/services/vocabRepository.ts` | Wraps `localStorage.setItem` in `safeSetLocalStorage` to handle storage quota errors gracefully without crashing the app. |

## PoC Verification

### Unvalidated Outbound Dictionary Audio URL Fetch
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated Outbound URL Fetch |
| Impact | Medium |
| Affected File | `server.ts:174` |
| Test Scenario | Dictionary API response containing `phonetics[0].audio = "http://169.254.169.254/latest/meta-data/"` |

#### How It Was Fixed
Added `isAllowedDictionaryAudioUrl` (`server.ts:174-188`) to parse candidate audio URLs, reject any non-HTTPS protocol, and allow only known dictionary audio domains (`api.dictionaryapi.dev`, `*.dictionaryapi.dev`, `ssl.gstatic.com`, `media.merriam-webster.com`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `fetchDictionaryPronunciationMp3` parses candidate URLs from `entry.phonetics` (`server.ts:206-209`) | Candidate URL `http://169.254.169.254/latest/meta-data/` is normalized and evaluated |
| 2 | `isAllowedDictionaryAudioUrl(candidate)` checks `parsed.protocol === "https:"` and hostname allowlist (`server.ts:177-184`) | Protocol is `http:` and host is not in allowlist, returning `false` |
| 3 | URL is never added to `audioUrls`; `audioUrls.length === 0` returns `null` before `fetch(audioUrls[0])` (`server.ts:216`) | **Handled Safely** |

#### Conclusion
**Fix Verified** - Disallowed schemes and internal/arbitrary hosts cannot be requested by the server-side dictionary audio fetcher.

---

### Crafted Workspace Backup Import Spoofing User IDs or Bounds
#### Summary
| Field | Value |
|---|---|
| Issue Type | Untrusted Client Backup Deserialization |
| Impact | Medium |
| Affected File | `src/context/VocabContext.tsx:817` |
| Test Scenario | Importing JSON with `profile.dailyGoal = 999999`, `words[0].userId = "other-user"`, `words[0].status = "admin"` |

#### How It Was Fixed
`importWorkspaceJson` validates structure and array membership, clamps `dailyGoal` between `1` and `200`, enforces `VALID_WORD_TYPES`, `VALID_STATUSES`, and `VALID_RATINGS`, regenerates fresh IDs for categories, tags, words, and study logs bound strictly to the current active `userId`, and overwrites cloud state safely when in authenticated mode.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Crafted JSON enters `importWorkspaceJson` (`src/context/VocabContext.tsx:817`) | Parsed object checked as non-null plain object |
| 2 | `cleanWords` regenerates `id` via `createEntityId('word')`, assigns active `userId`, clamps string lengths, and resets `"admin"` status to `'new'` (`src/context/VocabContext.tsx:853-900`) | Spoofed `userId` and invalid enum values are stripped |
| 3 | `cleanGoal` clamps `999999` to `200`; `persistWorkspaceReplaceSupabase` syncs cleaned state if authenticated (`src/context/VocabContext.tsx:921-940`) | **Handled Safely** |

#### Conclusion
**Fix Verified** - Imported backups cannot inject arbitrary user ownership, oversized payloads, or invalid enum states into local or cloud workspaces.

---

### Cross-Account Foreign Key Reference in Database Policies
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Parent-Row Ownership Check in Row Level Security |
| Impact | Medium |
| Affected File | `supabase/schema.sql:98` |
| Test Scenario | Authenticated User A submits `words` insert with `user_id = User A` and `category_id = <User B's category UUID>` |

#### How It Was Fixed
Updated `WITH CHECK` policies on `words`, `word_tags`, and `study_logs` in `supabase/schema.sql:98-139` to require `EXISTS` subqueries confirming that referenced `category_id`, `word_id`, and `tag_id` rows belong to `auth.uid()`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Authenticated insert arrives on `public.words` with `user_id = auth.uid()` and another user's `category_id` | Reaches `Users manage own words` policy (`supabase/schema.sql:99`) |
| 2 | `WITH CHECK` evaluates `exists (select 1 from public.categories c where c.id = category_id and c.user_id = auth.uid())` (`supabase/schema.sql:106-109`) | Returns `false` because category belongs to User B |
| 3 | PostgreSQL rejects the write with a Row Level Security violation once `supabase/schema.sql` is applied | **Handled Safely** |

#### Conclusion
**Fix Verified (Pending Live SQL Application)** - Cross-account record linking is blocked in schema policy definitions; re-running `supabase/schema.sql` in the Supabase SQL Editor applies this hardening to the live database.
