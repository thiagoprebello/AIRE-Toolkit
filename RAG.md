# Local knowledge retrieval

Markdown and JSONL remain the source of truth. SQLite FTS5 provides lexical ranking. The optional multilingual E5 small q8 encoder provides local cosine retrieval. Hybrid search fuses those rankings and can fall back to lexical search. Content hashes drive incremental indexing and retain evidence references. Metadata can scope retrieval by project, version, build and hardware. JSONL can mark a record superseded within its scope.

For local embeddings, run `Install.cmd --semantic`. To provision them manually, copy the package and lock files from `config/semantic/` into `runtime/semantic/` and provision them with the portable npm using `ci --prefix runtime/semantic --ignore-scripts`. Download the four model files from the revision recorded in `config/intelligence.json` into `runtime/semantic/models/multilingual-e5-small/`. Verify model and native runtime checksums from that manifest. The encoder disables remote model loading.

Run `scripts/benchmark-knowledge.js` and `scripts/evaluate-context.js` using portable Node on the generic fixture corpora. Results are local and depend on the host. The context cutoff was calibrated on a small corpus, and it can reject relevant evidence.
