<?php

namespace App\Ai;

use App\Models\Article;
use Illuminate\Support\Facades\Cache;

// The rights reviewer's text similarity (owner's request, 2026-12-12): how much of a text is found word for word in
// the community's published articles. Computed here, never by the model: the text is cut into runs of five words
// (after removing marks, diacritics and letter variants), and each article is scored by the share of the text's
// runs it contains. Only articles readers can already open (open or registered) are compared, so no title of a
// restricted article is ever shown.
final class Similarity
{
    public const WORDS = 5;

    // Articles below this share are not reported.
    public const MIN_PERCENT = 10;

    // The most recent published articles compared, and how many matches are listed.
    public const MAX_ARTICLES = 500;

    public const MAX_MATCHES = 5;

    /**
     * The published articles of `$community` that share text with `$text`, highest share first:
     * [{id, title, percent, excerpt}]. `$except`: article ids left out (the article itself).
     */
    public static function matches(string $text, string $community, array $except = []): array
    {
        $runs = self::runs($text);
        if (! $runs) {
            return [];
        }

        $articles = Article::where('status', 'published')->whereIn('access_level', ['open', 'registered'])
            ->where('language', $community)->whereNotIn('id', array_filter($except))
            ->orderByDesc('published_at')->limit(self::MAX_ARTICLES)
            ->select(['id', 'cuid', 'title'])->selectRaw("MD5(CONCAT(title, CHAR(10), COALESCE(body, ''))) AS text_hash")->get();

        $matches = [];
        foreach (self::fingerprints($articles) as $id => $hashes) {
            $shared = array_intersect_key($runs, $hashes);
            $percent = (int) round(count($shared) / count($runs) * 100);
            if ($percent >= self::MIN_PERCENT) {
                $article = $articles->firstWhere('id', $id);
                $matches[] = [
                    'id' => $article->cuid,
                    'title' => $article->title,
                    'percent' => $percent,
                    'excerpt' => self::excerpt($runs, $shared),
                ];
            }
        }

        usort($matches, fn ($a, $b) => $b['percent'] <=> $a['percent']);

        return array_slice($matches, 0, self::MAX_MATCHES);
    }

    /**
     * Each article's run hashes as [id => [hash => true]]. Working them out takes about 2 s for 500 long articles,
     * so they are kept in the cache per article text (a hash the database works out) and only new or edited
     * articles are read and cut again.
     */
    private static function fingerprints($articles): array
    {
        $keys = $articles->mapWithKeys(fn (Article $a) => [$a->id => "similarity:runs:{$a->id}:{$a->text_hash}"])->all();
        $stored = $keys ? Cache::many(array_values($keys)) : [];

        $fresh = [];
        $missing = array_keys(array_filter($keys, fn ($key) => ! is_string($stored[$key] ?? null)));
        foreach (array_chunk($missing, 100) as $ids) {
            Article::whereIn('id', $ids)->get(['id', 'title', 'body'])->each(function (Article $a) use ($keys, &$fresh, &$stored) {
                $packed = pack('N*', ...array_keys(self::runs($a->title."\n".$a->body)));
                $fresh[$keys[$a->id]] = $stored[$keys[$a->id]] = $packed;
            });
        }
        if ($fresh) {
            Cache::putMany($fresh, now()->addDays(30));
        }

        $hashes = [];
        foreach ($keys as $id => $key) {
            if (is_string($stored[$key] ?? null)) {
                $hashes[$id] = $stored[$key] === '' ? [] : array_fill_keys(unpack('N*', $stored[$key]), true);
            }
        }

        return $hashes;
    }

    // The text's runs of five words, keyed by a hash of the normalized run, with the run as value.
    private static function runs(string $text): array
    {
        $words = preg_split('/\s+/u', self::normalize($text), -1, PREG_SPLIT_NO_EMPTY);
        $runs = [];
        for ($i = 0, $last = count($words) - self::WORDS; $i <= $last; $i++) {
            $run = $words[$i].' '.$words[$i + 1].' '.$words[$i + 2].' '.$words[$i + 3].' '.$words[$i + 4];
            $runs[crc32($run)] = $run;
        }

        return $runs;
    }

    private static function normalize(string $text): string
    {
        $text = mb_strtolower(strip_tags($text));
        // Links, picture and video lines and their urls say nothing about the words.
        $text = preg_replace(['/!\[[^\]]*\]\([^)]*\)/u', '/@\[video\]\([^)]*\)/u', '/\]\([^)]*\)/u', '/https?:\/\/\S+/u'], ' ', $text);
        // Arabic diacritics and tatweel go; alef, yaa and taa marbuta variants become one letter.
        $text = preg_replace('/[\x{064B}-\x{065F}\x{0670}\x{0640}]/u', '', $text);
        $text = strtr($text, ['أ' => 'ا', 'إ' => 'ا', 'آ' => 'ا', 'ى' => 'ي', 'ة' => 'ه']);

        return preg_replace('/[^\p{L}\p{N}]+/u', ' ', $text);
    }

    // The longest stretch of the text found in the article (consecutive shared runs), at most 30 words, so the
    // writer can see which passage it is.
    private static function excerpt(array $runs, array $shared): string
    {
        $best = $streak = [];
        foreach ($runs as $hash => $run) {
            if (! isset($shared[$hash])) {
                $streak = [];

                continue;
            }
            $streak = $streak ? [...$streak, mb_substr($run, mb_strrpos($run, ' ') + 1)] : explode(' ', $run);
            if (count($streak) > count($best)) {
                $best = $streak;
            }
        }

        return implode(' ', array_slice($best, 0, 30)).(count($best) > 30 ? '…' : '');
    }
}
