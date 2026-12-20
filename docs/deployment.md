# Deployment and privacy

Choose one trust boundary per process. Streamlit receives uploaded bytes on the **server**. Local processing means the machine running Python. On a hosted deployment this is the operator's server.

| Configuration | Intended audience | Lifetime |
| --- | --- | --- |
| `python run_local.py` | One trusted OS account on a personal computer. Forces 127.0.0.1 and TRACE_STORAGE=local. | SQLite under ~/.trace/projects.sqlite3 until user deletion or storage loss. |
| `streamlit run app.py` | Temporary guests. Default TRACE_STORAGE=session. | Separate SQLite memory database in each session. Assume refresh or disconnect loses work. Export first. |
| `TRACE_STORAGE=oidc streamlit run app.py` | One trusted, authenticated deployment with persistent local disk. | Projects expire 30 days after last write. Cleanup runs on authenticated store initialization. Stop-time, snapshots, backups and logs require separate operator policies. |

Never publish the single-user listener through a proxy, tunnel or shared desktop. Streamlit's address check cannot detect a proxy. Local mode has one owner. TRACE_DIR overrides the data directory and must be private, outside the repository and outside the static web root. Use distinct directories for different trust boundaries. Database files are plaintext. Restrict directory permissions and use encrypted volumes/backups where appropriate. Deletes are logical application deletes, not a promise of forensic erasure.

## Authenticated hosting

1. Follow [Streamlit authentication setup](https://docs.streamlit.io/develop/concepts/connections/authentication) with one OIDC provider. Register the HTTPS callback ending in /oauth2callback. Configure redirect_uri, cookie_secret, client_id, client_secret and server_metadata_url in the host secret manager, exposed through Streamlit's auth configuration. Never commit secrets.toml. These deployment credentials are distinct from user model and search keys.
2. Restrict sign-in to your intended accounts at the identity provider. Authentication alone does not impose an organization allowlist. Require valid issuer, subject and expiration claims. The owner key is derived from the issuer and subject. Project IDs in URLs only select records owned by that user.
3. Use one application instance with durable SQLite storage, HTTPS and websocket support. Keep Streamlit CORS and XSRF protections enabled. Set body limits, request rate limits, CPU and memory quotas at the deployment boundary. Run parsers as an unprivileged, isolated user. No shared cache of visitor documents.
4. Test with two independent accounts before accepting private material. Confirm A cannot open B's URL, save to B or retrieve B's project in the selector. Verify logout, token expiry and project expiry. There is no hosted login or load-test result in this repository.

For strict retention schedules use a scheduled database cleanup outside the interactive service. The in-app sweep alone is insufficient when there are no visits. Do not run a public untrusted upload service without process isolation, quotas and a retention policy covering backups.

## Data and recovery

- Raw uploads, identity tokens and provider keys are absent from the serialized Trace project. Original extracted text, file names and hashes, notes, source passages, submitted queries, model IDs and reading questions may be sensitive. Never put secrets into document text, titles, model names, prompts or notes. They are project content.
- Saving uses a row scoped by owner and random project ID. A revision check rejects competing writes to a stale version. Each completed file and AI batch is saved. A running request may need to be resubmitted, and its provider may still bill it. There is no durable background worker.
- Successful search reuse lasts 24 hours for the same claim, provider, query, mode and search version. The previous five completed checks are retained as history per claim when another request replaces them. A failed provider request stays unchecked. Historical and imported results are never used as fresh verification.
- A JSON export is a portable research snapshot. Import validates the schema, recreates the ledger from text units and restores associated review notes. Imported checks are historical and imported model caches are discarded. Imported data is not authenticated. Source hashes are identifiers of the original upload, not a signature on the exported text. Retain originals separately.
- Trace indexes up to 50 documents, 25 MiB each, 1,500 PDF pages per file, 40,000 units per file, two million extracted characters per project, 15,000 candidates per file and 20,000 per project. A single unbroken passage over 5,000 characters is rejected with a split request. Serialized workspace limit is 30 MiB. Office ZIP metadata is checked before parsing, with limits of 6,000 entries and 96 MiB uncompressed. These controls do not create a parser sandbox.
- Ordinary Trace parsing does not call model or search services. Explicit AI reading sends batched source sentences. Search sends the visible query to the selected endpoint. Europe PMC may use public article IDs with NCBI. Classic Live can send text and optional images. API keys are entered in password fields for those requests, not saved in project records. Review each provider's logging and retention terms before submitting sensitive data.
- Hosted demo data is synthetic. Do not add real research material to examples/, upload folders in the repository, logs or pull requests.
