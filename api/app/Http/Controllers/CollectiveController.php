<?php

namespace App\Http\Controllers;

use App\Services\CollectiveService;
use Illuminate\Http\Request;

class CollectiveController extends Controller
{
    public function __construct(private readonly CollectiveService $collective) {}

    public function index(Request $request): array
    {
        if ($request->has('year')) {
            $year = $request->validate(['year' => 'required|integer|between:2000,9999'])['year'];
            return $this->collective->annual((int) $year);
        }

        $since = $request->query('since');
        if (is_string($since) && strlen($since) <= 40 && trim($since) !== '') {
            return $this->collective->incremental(trim($since));
        }
        return $this->collective->snapshot();
    }
}
