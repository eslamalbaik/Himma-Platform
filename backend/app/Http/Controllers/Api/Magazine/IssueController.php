<?php

namespace App\Http\Controllers\Api\Magazine;

use App\Http\Controllers\Controller;
use App\Http\Requests\Magazine\IssueFormRequest;
use App\Http\Requests\Magazine\IssuePdfRequest;
use App\Models\Issue;
use App\Support\Audit;
use App\Support\Community;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class IssueController extends Controller
{
    public function index(Request $request)
    {
        $query = Community::scope(Issue::withCount(['articles', 'comments']), $request);

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(fn ($q) => $q->where('title_ar', 'like', "%{$search}%")
                ->orWhere('title_en', 'like', "%{$search}%")
                ->orWhere('number', $search));
        }
        if (in_array($status = $request->query('status'), Issue::STATUSES, true)) {
            $query->where('status', $status);
        }

        return $this->paginated(
            $query->orderByDesc('number')->paginate($this->perPage($request)),
            fn (Issue $issue) => $issue->toPublicArray()
        );
    }

    public function store(IssueFormRequest $request)
    {
        $issue = Issue::create($request->fields() + ['status' => 'draft', 'community' => Community::current($request)]);
        $this->audit($request, 'created', $issue);

        return $this->item($issue->toPublicArray(), 201);
    }

    public function update(IssueFormRequest $request, Issue $issue)
    {
        $issue->update($request->fields());
        $this->audit($request, 'updated', $issue);

        return $this->item($issue->loadCount('articles')->toPublicArray());
    }

    // An issue is published once all of its articles are published.
    public function publish(Request $request, Issue $issue)
    {
        if ($issue->status === 'published') {
            return $this->error('issue_already_published', 409);
        }
        if (! $issue->articles()->exists()) {
            return $this->error('issue_empty', 409);
        }
        if ($issue->articles()->where('status', '!=', 'published')->exists()) {
            return $this->error('issue_has_unpublished_articles', 409);
        }

        $issue->update(['status' => 'published', 'published_at' => now()]);
        $this->audit($request, 'published', $issue);

        return $this->item($issue->loadCount('articles')->toPublicArray());
    }

    // The issue's PDF goes to the private disk: readers get it only through the signed-in download route.
    public function uploadPdf(IssuePdfRequest $request, Issue $issue)
    {
        $file = $request->file('file');
        $old = $issue->pdf_path;
        $issue->forceFill([
            'pdf_path' => $file->store('issues', 'local'),
            'pdf_name' => mb_substr($file->getClientOriginalName(), 0, 250),
            'pdf_size' => $file->getSize(),
        ])->save();
        $old && Storage::disk('local')->delete($old);
        $this->audit($request, 'pdf_uploaded', $issue);

        return $this->item($issue->loadCount(['articles', 'comments'])->toPublicArray());
    }

    public function destroyPdf(Request $request, Issue $issue)
    {
        if ($issue->pdf_path) {
            Storage::disk('local')->delete($issue->pdf_path);
            $issue->forceFill(['pdf_path' => null, 'pdf_name' => null, 'pdf_size' => null])->save();
            $this->audit($request, 'pdf_removed', $issue);
        }

        return $this->item($issue->loadCount(['articles', 'comments'])->toPublicArray());
    }

    // An issue that holds articles cannot be deleted; move the articles out first.
    public function destroy(Request $request, Issue $issue)
    {
        if ($issue->articles()->exists()) {
            return $this->error('issue_in_use', 409);
        }

        $issue->pdf_path && Storage::disk('local')->delete($issue->pdf_path);
        $issue->delete();
        $this->audit($request, 'deleted', $issue);

        return $this->ok();
    }

    private function audit(Request $request, string $what, Issue $issue): void
    {
        Audit::log($request, [
            'action' => "issue.$what",
            'actor' => $request->user(),
            'entity_type' => 'issue',
            'entity_id' => $issue->cuid,
            'metadata' => ['number' => $issue->number],
        ]);
    }
}
