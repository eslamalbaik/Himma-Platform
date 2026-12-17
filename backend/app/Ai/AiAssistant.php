<?php

namespace App\Ai;

use App\Models\AiUsage;
use App\Models\Article;
use App\Models\MagazineSection;
use App\Models\Setting;
use App\Models\Tag;
use App\Models\User;

// The AI Center (REQUIREMENTS.md §8, §11.2) on Google Gemini. Each task is one prompt and one JSON schema;
// the answer is written in the community's language. AI assists, people decide (AI policy, §8.7): nothing here
// changes an article, it only suggests. Every run, answered or failed, is kept in `ai_usages` (AI-P-02).
class AiAssistant
{
    // The writer's assistant (§8.1), the quiz (§11.2) and the pre-review check (§8.2), then the owner's additions of
    // 2026-12-12: the educational assistant's activities and worksheet, the content reviewer (repetition,
    // contradiction, errors) and the rights reviewer (quotes, sources and real text similarity). Members may use
    // these from their editor too.
    public const WRITER_TASKS = ['titles', 'improve', 'summary', 'tags', 'questions', 'quiz', 'worksheet', 'precheck', 'review', 'rights'];

    // For editors in the dashboard: compliance detection (§8.3), the smart editor's report (§8.4) and the
    // monthly issue draft (§8.5).
    public const EDITOR_TASKS = ['compliance', 'editor_report', 'issue_draft'];

    public const TASKS = [...self::WRITER_TASKS, ...self::EDITOR_TASKS];

    // The knowledge repository's assistant (`/library`): any signed-in reader asks a question, answered from the
    // repository's published articles only (App\Http\Controllers\Api\Site\RepositoryController::ask).
    public const KNOWLEDGE_TASK = 'knowledge';

    // The multilingual assistant: a published article translated into the other community's language, as a new
    // draft there (App\Support\ArticleTranslation). On whenever AI is, like the knowledge assistant.
    public const TRANSLATE_TASK = 'translate';

    // Models the owner can pick in Settings → AI (checked against the key on 2026-12-05, 3.1 lite added 2026-12-17).
    // Measured 2026-12-17: 3.1 lite answered a summary in about 2 s every time, 3.5 lite in 2 to 8 s or was busy,
    // `gemini-3.5-flash` took 60 to 120 s and `gemini-flash-latest` did not answer within 120 s.
    public const MODELS = ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest', 'gemini-pro-latest'];

    // The model used until the owner picks one (owner's request, 2026-12-17: answers as fast as possible).
    public const DEFAULT_MODEL = 'gemini-3.1-flash-lite';

    // The ten items of the pre-review check, in the order of §8.2.
    public const PRECHECK_ITEMS = [
        'source', 'originality', 'similarity', 'image_rights', 'language',
        'claims', 'privacy', 'sensitive', 'advertising', 'conflict_of_interest',
    ];

    public const PRECHECK_RESULTS = ['ready', 'human_review', 'needs_changes'];

    // The content reviewer's findings and overall result.
    public const REVIEW_TYPES = ['repetition', 'contradiction', 'error'];

    public const REVIEW_RESULTS = ['clean', 'minor', 'major'];

    // The rights reviewer's result; a text largely found in another article is at least a warning.
    public const RIGHTS_RESULTS = ['pass', 'warn', 'fail'];

    public const RIGHTS_WARN_PERCENT = 30;

    public const RIGHTS_FAIL_PERCENT = 60;

    // The kinds of worksheet question.
    public const WORKSHEET_TYPES = ['fill_blank', 'true_false', 'short_answer'];

    public const CONTENT_TYPES = ['news', 'opinion', 'research', 'advertisement', 'other'];

    public const NOMINATIONS = ['best_article', 'most_impactful', 'most_read', 'best_writer', 'best_academic', 'best_emirati'];

    public const MAX_TEXT = 30000;

    public static function settingsDefaults(): array
    {
        return [
            'enabled' => true,
            'model' => self::DEFAULT_MODEL,
            'membersEnabled' => true,
            'dailyLimit' => 50,
            'tasks' => self::TASKS,
        ];
    }

    public static function settings(): array
    {
        $settings = Setting::group('ai', self::settingsDefaults());
        if (! in_array($settings['model'], self::MODELS, true)) {
            $settings['model'] = self::DEFAULT_MODEL;
        }
        $settings['tasks'] = array_values(array_intersect(self::TASKS, (array) $settings['tasks']));

        return $settings;
    }

    // What the dashboard and the writer's editor need to know before showing the assistant.
    public static function status(): array
    {
        $settings = self::settings();

        return [
            'configured' => Gemini::configured(),
            'enabled' => (bool) $settings['enabled'],
            'membersEnabled' => (bool) $settings['membersEnabled'],
            'model' => $settings['model'],
            'tasks' => $settings['tasks'],
            'dailyLimit' => (int) $settings['dailyLimit'],
        ];
    }

    /**
     * Runs one task and logs it. $input: title, body (plain text), language (`ar|en`), article (optional),
     * community, source (`admin|member`). `$onText` receives the answer's JSON text as it is written (see
     * App\Ai\Gemini::json); `$fresh` asks the model again instead of reusing the same request's answer.
     *
     * @throws AiException
     */
    public static function run(User $user, string $task, array $input, ?callable $onText = null, bool $fresh = false): array
    {
        $settings = self::settings();

        if (! Gemini::configured()) {
            throw new AiException('ai_not_configured', 503);
        }
        if (! $settings['enabled'] || ($input['source'] === 'member' && ! $settings['membersEnabled'])) {
            throw new AiException('ai_disabled', 403);
        }
        // The knowledge assistant and the translation are on whenever AI is (they are not in the task list).
        if (! in_array($task, [self::KNOWLEDGE_TASK, self::TRANSLATE_TASK], true) && ! in_array($task, $settings['tasks'], true)) {
            throw new AiException('ai_task_disabled', 403);
        }
        $limit = (int) $settings['dailyLimit'];
        if ($limit > 0 && AiUsage::where('user_id', $user->id)->where('created_at', '>=', now()->startOfDay())->count() >= $limit) {
            throw new AiException('ai_limit_reached', 429);
        }

        // The rights reviewer compares the text with published articles here, not in the model.
        if ($task === 'rights') {
            $input['matches'] = Similarity::matches($input['body'], $input['language'], [$input['article']?->id]);
        }

        [$prompt, $schema] = self::prompt($task, $input);
        $started = microtime(true);
        $usage = [
            'community' => $input['community'],
            'user_id' => $user->id,
            'article_id' => $input['article']?->id,
            'task' => $task,
            'source' => $input['source'],
            'model' => $settings['model'],
            'input_chars' => mb_strlen($input['title'].$input['body']),
        ];

        try {
            $answer = Gemini::json($settings['model'], self::system($input['language']), $prompt, $schema, $onText, $fresh);
        } catch (AiException $e) {
            AiUsage::create($usage + [
                'status' => 'failed', 'error_code' => $e->errorCode, 'duration_ms' => self::since($started),
            ]);
            throw $e;
        }

        $result = self::clean($task, $answer['data'], $input);
        // Another model answers when the chosen one is busy (App\Ai\Gemini::FALLBACK_MODELS).
        $row = AiUsage::create(['model' => $answer['model']] + $usage + [
            'status' => 'ok',
            'prompt_tokens' => $answer['promptTokens'],
            'output_tokens' => $answer['outputTokens'],
            'duration_ms' => self::since($started),
            'result' => $result,
        ]);

        return [
            'id' => $row->cuid,
            'task' => $task,
            'model' => $answer['model'],
            'language' => $input['language'],
            'readingMinutes' => self::readingMinutes($input['body']),
            // The same request was answered a moment ago: no new model run (and no tokens).
            'cached' => $answer['cached'],
            'result' => $result,
        ];
    }

    // AI-W-05: reading time needs no model. About 200 words a minute, at least one minute for any text.
    public static function readingMinutes(string $text): int
    {
        $words = count(preg_split('/\s+/u', trim($text), -1, PREG_SPLIT_NO_EMPTY));

        return $words ? max(1, (int) ceil($words / 200)) : 0;
    }

    // HTML from the editors becomes plain text, cut at MAX_TEXT characters.
    public static function plain(?string $html): string
    {
        $text = html_entity_decode(strip_tags(preg_replace('/<(br|\/p|\/h\d|\/li|\/blockquote)[^>]*>/i', "\n", (string) $html)));

        return trim(preg_replace("/\n{3,}/", "\n\n", $text));
    }

    private static function since(float $started): int
    {
        return (int) round((microtime(true) - $started) * 1000);
    }

    private static function system(string $language): string
    {
        $lang = $language === 'en' ? 'English' : 'Modern Standard Arabic';

        return 'You are the editorial AI assistant of Hinnah (هينه), a digital publishing platform for writers, researchers '
            .'and organizations in the UAE. You help writers and editors; you never replace human editorial responsibility. '
            ."Write every value of your answer in {$lang}, except fixed codes listed in the schema. Do not invent facts, "
            .'sources, names or figures. Base your answer only on the text you are given. Answer with JSON that follows the schema.';
    }

    private static function article(array $input): string
    {
        return "Title: {$input['title']}\n\nText:\n{$input['body']}";
    }

    private static function strings(string $description, ?int $max = null): array
    {
        return ['type' => 'ARRAY', 'description' => $description, 'items' => ['type' => 'STRING']] + ($max ? ['maxItems' => $max] : []);
    }

    // A list of at most $max items: the bound keeps the answer, and so the wait, short.
    private static function list(int $max, array $items): array
    {
        return ['type' => 'ARRAY', 'items' => $items, 'maxItems' => $max];
    }

    private static function object(array $properties): array
    {
        return ['type' => 'OBJECT', 'properties' => $properties, 'required' => array_keys($properties)];
    }

    private static function enum(array $values): array
    {
        return ['type' => 'STRING', 'enum' => $values];
    }

    // [prompt, schema] for each task.
    private static function prompt(string $task, array $input): array
    {
        $text = self::article($input);

        return match ($task) {
            'titles' => [
                "Suggest five strong titles, each with a subtitle, for this article. Keep them accurate to its content.\n\n$text",
                self::object(['titles' => self::list(5, self::object(['title' => ['type' => 'STRING'], 'subtitle' => ['type' => 'STRING']]))]),
            ],
            'improve' => [
                'Improve the language of this text: grammar, spelling, punctuation, word choice and flow. Keep the meaning, the '
                .'voice and the paragraphs (separated by a blank line). Keep these marks exactly as they are: "## " subheadings, '
                .'"> " quotes, **bold**, *italic*, [links](url), picture lines ![...](...) and video lines @[video](...). '
                ."Return the whole improved text and a short list of the main changes.\n\n$text",
                self::object(['improvedText' => ['type' => 'STRING'], 'changes' => self::strings('The main changes', 10)]),
            ],
            'summary' => [
                "Summarize this article in one paragraph of 60 to 90 words, then list its key points.\n\n$text",
                self::object(['summary' => ['type' => 'STRING'], 'keyPoints' => self::strings('Key points', 6)]),
            ],
            'tags' => [
                "Suggest up to three magazine sections for this article, chosen only from this list:\n"
                .implode("\n", self::sectionNames($input['language']))
                ."\n\nThen suggest five to eight short tags. Prefer existing tags when they fit: "
                .implode(', ', self::tagNames($input['language']))."\n\n$text",
                self::object(['sections' => self::strings('Section names copied exactly from the list', 3), 'tags' => self::strings('Tags', 8)]),
            ],
            'questions' => [
                "Suggest five open questions that invite readers to discuss this article.\n\n$text",
                self::object(['questions' => self::strings('Discussion questions', 6)]),
            ],
            'quiz' => [
                'Write five multiple-choice questions that check a reader understood this article. Each has four options, '
                ."the index (0 to 3) of the right one, and a one-sentence explanation.\n\n$text",
                self::object(['questions' => self::list(5, self::object([
                    'question' => ['type' => 'STRING'],
                    'options' => self::strings('Four options', 4),
                    'answerIndex' => ['type' => 'INTEGER'],
                    'explanation' => ['type' => 'STRING'],
                ]))]),
            ],
            'precheck' => [
                'Check this article before it is sent to a human editor. For each item give pass, warn or fail with a short '
                .'note: source (are sources named), originality, similarity (does it look copied), image_rights (images or '
                .'material that may need rights), language, claims (claims that need evidence), privacy (personal data), '
                .'sensitive (sensitive content), advertising (hidden advertising), conflict_of_interest. Then the overall '
                .'result: ready (send to the editor), human_review (send with a warning) or needs_changes (back to the '
                ."writer), and a one-sentence summary.\n\n$text",
                self::object([
                    'result' => self::enum(self::PRECHECK_RESULTS),
                    'items' => self::list(count(self::PRECHECK_ITEMS), self::object([
                        'item' => self::enum(self::PRECHECK_ITEMS),
                        'status' => self::enum(['pass', 'warn', 'fail']),
                        'note' => ['type' => 'STRING'],
                    ])),
                    'summary' => ['type' => 'STRING'],
                ]),
            ],
            'worksheet' => [
                'Prepare teaching material from this article for a teacher: the learners it suits (age or school level), '
                .'three or four learning objectives, two or three classroom activities (each with a title, numbered steps, '
                .'the minutes it takes and the materials needed), and a worksheet of six to eight questions mixing '
                .'fill_blank (a sentence with a blank shown as ____), true_false and short_answer, each with its answer. '
                ."Base everything on the article.\n\n$text",
                self::object([
                    'level' => ['type' => 'STRING'],
                    'objectives' => self::strings('Learning objectives', 4),
                    'activities' => self::list(3, self::object([
                        'title' => ['type' => 'STRING'],
                        'steps' => self::strings('Numbered steps', 6),
                        'minutes' => ['type' => 'INTEGER'],
                        'materials' => ['type' => 'STRING'],
                    ])),
                    'questions' => self::list(8, self::object([
                        'type' => self::enum(self::WORKSHEET_TYPES),
                        'question' => ['type' => 'STRING'],
                        'answer' => ['type' => 'STRING'],
                    ])),
                ]),
            ],
            'review' => [
                'Review this text as a careful content editor and list what needs fixing: repetition (sentences, ideas or '
                .'paragraphs said again without need), contradiction (two statements of the text that cannot both be true: '
                .'quote both in the excerpt) and error (spelling, grammar, wrong word, figures, dates or names that do not '
                .'agree, or a statement that is plainly wrong). For each finding give its type, the excerpt copied from the '
                .'text, why it is a problem and a suggested fix. Do not report matters of taste. Then the overall result: '
                ."clean (nothing to fix), minor or major, and a one-sentence summary.\n\n$text",
                self::object([
                    'findings' => self::list(15, self::object([
                        'type' => self::enum(self::REVIEW_TYPES),
                        'excerpt' => ['type' => 'STRING'],
                        'explanation' => ['type' => 'STRING'],
                        'suggestion' => ['type' => 'STRING'],
                    ])),
                    'result' => self::enum(self::REVIEW_RESULTS),
                    'summary' => ['type' => 'STRING'],
                ]),
            ],
            'rights' => [
                'Check the quotations and borrowed material of this text. List every quotation (words between quotation '
                .'marks such as « » or " ", or a line starting with "> "): a short part of the quote, whether the text says '
                .'who said it or where it comes from, that source as named, and a note. Then list passages that read as '
                .'taken from another work without saying so. Then the overall result: pass, warn or fail, and a one-sentence '
                ."summary. The sources the writer listed:\n".self::sourcesList($input)."\n\n$text",
                self::object([
                    'quotes' => self::list(15, self::object([
                        'quote' => ['type' => 'STRING'],
                        'attributed' => ['type' => 'BOOLEAN'],
                        'source' => ['type' => 'STRING'],
                        'note' => ['type' => 'STRING'],
                    ])),
                    'unattributed' => self::strings('Passages that read as borrowed without a source', 8),
                    'result' => self::enum(self::RIGHTS_RESULTS),
                    'summary' => ['type' => 'STRING'],
                ]),
            ],
            'compliance' => [
                'Media compliance check of this text: its content type (news, opinion, research, advertisement or other), '
                .'whether it looks sponsored and why, statements that need a source, personal names and personal data it '
                ."contains, images or material that may need rights, and a one-sentence summary.\n\n$text",
                self::object([
                    'contentType' => self::enum(self::CONTENT_TYPES),
                    'sponsored' => ['type' => 'BOOLEAN'],
                    'sponsoredNote' => ['type' => 'STRING'],
                    'claimsNeedingSource' => self::strings('Statements that need a source', 10),
                    'personalData' => self::strings('Names and personal data found', 10),
                    'rightsConcerns' => self::strings('Material that may need rights', 10),
                    'summary' => ['type' => 'STRING'],
                ]),
            ],
            'editor_report' => [
                'Write a report for the human editor before approval: a quality score from 0 to 100, strengths, what needs '
                ."improvement, and one concrete recommendation.\n\n$text",
                self::object([
                    'score' => ['type' => 'INTEGER'],
                    'strengths' => self::strings('Strengths', 6),
                    'improvements' => self::strings('Needs improvement', 6),
                    'recommendation' => ['type' => 'STRING'],
                ]),
            ],
            'issue_draft' => [
                "Propose the draft of this month's magazine issue from these published articles (one per line: id | title | "
                .'type | section | author | comments | summary). Nominate one article for each category you can support '
                .'(best_article, most_impactful, most_read, best_writer, best_academic, best_emirati), using comments as the '
                .'only reading figure. Then suggest the issue title, its theme, a short editorial introduction and the '
                ."articles in order. Use only the ids given. The final approval of the issue is always human.\n\n"
                .self::issueCandidates($input),
                self::object([
                    'title' => ['type' => 'STRING'],
                    'theme' => ['type' => 'STRING'],
                    'intro' => ['type' => 'STRING'],
                    'nominations' => self::list(count(self::NOMINATIONS), self::object([
                        'category' => self::enum(self::NOMINATIONS), 'articleId' => ['type' => 'STRING'], 'reason' => ['type' => 'STRING'],
                    ])),
                    'articles' => self::list(20, self::object(['articleId' => ['type' => 'STRING'], 'reason' => ['type' => 'STRING']])),
                ]),
            ],
            'translate' => [
                'Translate this article from '.($input['language'] === 'en' ? 'Arabic into English' : 'English into Arabic')
                .' for readers of that language. Translate faithfully: keep the meaning, the facts, the names and the figures, '
                .'add nothing and leave nothing out, and keep the paragraphs (separated by a blank line). Keep these marks exactly '
                .'as they are, translating only the words inside them: "## " subheadings, "> " quotes, **bold**, *italic*, the text '
                .'of [links](url) with the url unchanged, picture lines ![...](...) and video lines @[video](...). Return the '
                ."translated title, summary (empty when there is none) and text.\n\nTitle: {$input['title']}\n\n"
                ."Summary: {$input['summary']}\n\nText:\n{$input['body']}",
                self::object(['title' => ['type' => 'STRING'], 'summary' => ['type' => 'STRING'], 'body' => ['type' => 'STRING']]),
            ],
            'knowledge' => [
                "A reader of the knowledge repository asks: \"{$input['title']}\"\n\n"
                .'Answer in two to five short paragraphs using only these published articles (each starts with its id in '
                .'square brackets, then its title and summary). If they do not answer the question, say so plainly and '
                .'suggest what to search for instead. List the ids of the articles you used, and up to three follow-up '
                ."questions.\n\n{$input['body']}",
                self::object([
                    'answer' => ['type' => 'STRING'],
                    'articleIds' => self::strings('Ids of the articles used', 8),
                    'followUps' => self::strings('Follow-up questions', 3),
                ]),
            ],
        };
    }

    private static function sourcesList(array $input): string
    {
        $sources = collect($input['article']?->sources ?? [])
            ->map(fn ($source) => trim(($source['title'] ?? '').' '.($source['url'] ?? '')))->filter();

        return $sources->isEmpty() ? '(none)' : $sources->map(fn ($line) => "- $line")->implode("\n");
    }

    private static function sectionNames(string $language): array
    {
        return MagazineSection::where('is_active', true)->orderBy('sort_order')
            ->pluck($language === 'en' ? 'name_en' : 'name_ar')->filter()->values()->all();
    }

    private static function tagNames(string $language): array
    {
        return Tag::orderBy('id')->limit(100)->pluck($language === 'en' ? 'name_en' : 'name_ar')->filter()->values()->all();
    }

    // The community's articles published in the last 30 days (at most 60), for the issue draft (§8.5). Only those open
    // to everyone: an issue is public, and articles for members, an organization or a few people never go to Gemini.
    public static function issueArticles(string $community)
    {
        return Article::readable()->where('language', $community)
            ->where('published_at', '>=', now()->subDays(30))
            ->with('section')->withCount('comments')
            ->orderByDesc('published_at')->limit(60)->get();
    }

    private static function issueCandidates(array $input): string
    {
        $name = $input['language'] === 'en' ? 'name_en' : 'name_ar';

        return $input['candidates']->map(fn (Article $a) => implode(' | ', [
            $a->cuid, $a->title, $a->kind, $a->section?->{$name} ?? '-', $a->author_name ?? '-', $a->comments_count,
            mb_substr(str_replace("\n", ' ', (string) $a->summary), 0, 200),
        ]))->implode("\n");
    }

    // Keeps only what the schema allows and drops ids the model made up.
    private static function clean(string $task, array $data, array $input): array
    {
        $list = fn ($value) => array_values(array_filter(array_map(
            fn ($v) => is_string($v) ? trim($v) : null, is_array($value) ? $value : []
        )));

        switch ($task) {
            case 'tags':
                $sections = MagazineSection::where('is_active', true)->get();
                $name = $input['language'] === 'en' ? 'name_en' : 'name_ar';
                $data['sections'] = collect($list($data['sections'] ?? []))
                    ->map(fn ($n) => $sections->firstWhere($name, $n))->filter()->unique('id')
                    ->map(fn ($s) => ['id' => $s->cuid, 'name' => $s->{$name}])->values()->all();
                $data['tags'] = $list($data['tags'] ?? []);
                break;
            case 'precheck':
                $data['result'] = in_array($data['result'] ?? null, self::PRECHECK_RESULTS, true) ? $data['result'] : 'human_review';
                $data['items'] = collect($data['items'] ?? [])
                    ->filter(fn ($i) => in_array($i['item'] ?? null, self::PRECHECK_ITEMS, true))->unique('item')
                    ->sortBy(fn ($i) => array_search($i['item'], self::PRECHECK_ITEMS, true))->values()->all();
                break;
            case 'worksheet':
                $data['objectives'] = $list($data['objectives'] ?? []);
                $data['activities'] = collect($data['activities'] ?? [])->filter(fn ($a) => is_string($a['title'] ?? null))
                    ->map(fn ($a) => [
                        'title' => trim($a['title']),
                        'steps' => $list($a['steps'] ?? []),
                        'minutes' => max(0, (int) ($a['minutes'] ?? 0)),
                        'materials' => trim((string) ($a['materials'] ?? '')),
                    ])->values()->all();
                $data['questions'] = collect($data['questions'] ?? [])
                    ->filter(fn ($q) => in_array($q['type'] ?? null, self::WORKSHEET_TYPES, true) && is_string($q['question'] ?? null))
                    ->values()->all();
                break;
            case 'review':
                $data['findings'] = collect($data['findings'] ?? [])
                    ->filter(fn ($f) => in_array($f['type'] ?? null, self::REVIEW_TYPES, true))->values()->all();
                $data['result'] = in_array($data['result'] ?? null, self::REVIEW_RESULTS, true)
                    ? $data['result'] : ($data['findings'] ? 'minor' : 'clean');
                break;
            case 'rights':
                $data['quotes'] = collect($data['quotes'] ?? [])->filter(fn ($q) => is_string($q['quote'] ?? null))
                    ->map(fn ($q) => [
                        'quote' => trim($q['quote']),
                        'attributed' => (bool) ($q['attributed'] ?? false),
                        'source' => trim((string) ($q['source'] ?? '')),
                        'note' => trim((string) ($q['note'] ?? '')),
                    ])->values()->all();
                $data['unattributed'] = $list($data['unattributed'] ?? []);
                $data['matches'] = $input['matches'];
                // The measured similarity can only make the result stricter than the model's reading.
                $rank = array_flip(self::RIGHTS_RESULTS);
                $result = in_array($data['result'] ?? null, self::RIGHTS_RESULTS, true) ? $data['result'] : 'warn';
                $top = $input['matches'][0]['percent'] ?? 0;
                $measured = $top >= self::RIGHTS_FAIL_PERCENT ? 'fail' : ($top >= self::RIGHTS_WARN_PERCENT ? 'warn' : 'pass');
                $data['result'] = $rank[$measured] > $rank[$result] ? $measured : $result;
                break;
            case 'editor_report':
                $data['score'] = max(0, min(100, (int) ($data['score'] ?? 0)));
                break;
            case 'quiz':
                $data['questions'] = collect($data['questions'] ?? [])
                    ->filter(fn ($q) => is_array($q['options'] ?? null) && isset($q['options'][(int) ($q['answerIndex'] ?? -1)]))
                    ->values()->all();
                break;
            case 'issue_draft':
                $byId = $input['candidates']->keyBy('cuid');
                $ref = fn ($id) => $byId->has($id) ? ['id' => $id, 'title' => $byId[$id]->title] : null;
                $data['nominations'] = collect($data['nominations'] ?? [])
                    ->filter(fn ($n) => in_array($n['category'] ?? null, self::NOMINATIONS, true) && $ref($n['articleId'] ?? null))
                    ->map(fn ($n) => ['category' => $n['category'], 'article' => $ref($n['articleId']), 'reason' => $n['reason'] ?? ''])
                    ->unique('category')->values()->all();
                $data['articles'] = collect($data['articles'] ?? [])
                    ->filter(fn ($a) => $ref($a['articleId'] ?? null))
                    ->map(fn ($a) => ['article' => $ref($a['articleId']), 'reason' => $a['reason'] ?? ''])
                    ->unique(fn ($a) => $a['article']['id'])->values()->all();
                break;
            case 'translate':
                foreach (['title', 'summary', 'body'] as $key) {
                    $data[$key] = is_string($data[$key] ?? null) ? trim($data[$key]) : '';
                }
                break;
            case 'knowledge':
                $byId = $input['candidates']->keyBy('cuid');
                $data['answer'] = is_string($data['answer'] ?? null) ? trim($data['answer']) : '';
                $data['articles'] = collect($list($data['articleIds'] ?? []))->filter(fn ($id) => $byId->has($id))->unique()
                    ->map(fn ($id) => ['id' => $id, 'title' => $byId[$id]->title, 'language' => $byId[$id]->language])->values()->all();
                $data['followUps'] = $list($data['followUps'] ?? []);
                unset($data['articleIds']);
                break;
        }

        return $data;
    }
}
