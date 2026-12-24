/*
 * Code generated from api/swagger.yaml by scripts/generate-api-types.mjs.
 * Do not edit manually. Run `npm run gen:api-types` inside ui/ to regenerate.
 */
export type paths = {
    "/artifacts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List migration artifacts with optional filtering
         * @description Lists stored migration artifacts filtered by `category` (`infra`, `software`, `data`),
         *     `stage` (`source`, `planning`, `target`), `schemaType` (e.g., `OnpremInfra`, `RecommendedInfra`),
         *     or `sourceGroupId`.
         */
        get: operations["ListArtifacts"];
        put?: never;
        /**
         * Create a migration artifact with automatic schema upcasting and lineage tracking
         * @description Creates and persists a migration artifact (`source`, `planning`, or `target`) across
         *     `infra`, `software`, or `data` categories. When `parentId` is provided, lineage fields
         *     (`sourceGroupId`, `sourceModelId`, `planningModelId`, `targetModelId`) are inherited automatically.
         *     Legacy JSON payloads are automatically normalized to the latest schema using reflect upcasting.
         */
        post: operations["CreateArtifact"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/artifacts/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get a migration artifact by ID
         * @description Retrieves a single migration artifact by its unique ID and ensures its payload is normalized to the latest schema.
         */
        get: operations["GetArtifact"];
        /**
         * Update an existing migration artifact in-place
         * @description Overwrites an existing migration artifact's metadata or payload by ID and normalizes the payload to the latest schema.
         */
        put: operations["UpdateArtifact"];
        post?: never;
        /**
         * Delete a migration artifact by ID
         * @description Removes a migration artifact file and its index entry by ID.
         */
        delete: operations["DeleteArtifact"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/artifacts/{id}/lineage": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get the derivation lineage chain and group artifacts for an artifact ID
         * @description Returns the connected `source`, `planning`, and `target` artifacts in the derivation chain
         *     along with all artifacts sharing the same `sourceGroupId`.
         */
        get: operations["GetArtifactLineage"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/artifacts/archives": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List masked archive snapshots of deleted artifacts
         * @description Lists sanitized snapshots persisted in artifact_archives upon artifact deletion, including adjacent DAG edge snapshots.
         */
        get: operations["ListArtifactArchives"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/httpVersion": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Check HTTP version of incoming request
         * @description Checks and returns the HTTP protocol version of the incoming request.
         *
         *     [Note]
         *     - The X-Request-Id header value (auto-generated if not provided) is propagated to Tumblebug when Beetle calls its APIs for distributed tracing.
         */
        get: operations["CheckHTTPVersion"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/data": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Migrate data from source to target (sync by default; async via Prefer: respond-async)
         * @description By default this API runs synchronously and returns the migration result directly.
         *
         *     [Async Operation (opt-in)]
         *     1. Send header `Prefer: respond-async` → Receive 202 Accepted with reqId
         *     2. Poll GET /request/{reqId} to check status
         *     3. Status flow: Handling → Success / Error
         *     * Only the "respond-async" preference token is recognized; other tokens (e.g. wait=N) are ignored.
         *     * If too many async jobs are already running, this returns 503 instead of 202; retry after the `Retry-After` seconds.
         *
         *     [Endpoint Requirements]
         *     * Both source and destination must be remote endpoints (SSH or object storage)
         *     * Local filesystem access is not allowed for security reasons
         *
         *     [Transfer Options]
         *     * Strategy: auto (default), direct, relay, ssh-agent-fwd-push, ssh-agent-fwd-pull
         *     * SSH: Supports PrivateKey content or PrivateKeyPath
         *
         *     [Encryption Support]
         *     * To encrypt sensitive fields, first call GET /migration/data/encryptionKey
         *     * Encrypted requests include `encryptionKeyId` field
         *     * Server automatically detects and decrypts encrypted requests
         *
         *     [Examples & Guides]
         *     * Data Transfer Feature Guide (hooks & workflows): https://github.com/cloud-barista/cm-beetle/blob/main/docs/feature-guide/data-transfer.md
         *     * Post-Migration Managed RDBMS Data Transfer (Public & Private): https://github.com/cloud-barista/cm-beetle/blob/main/docs/feature-guide/middleware-rdbms.md#post-migration-data-transfer-guide-public-vs-private-rdbms
         *     * Test results: https://github.com/cloud-barista/cm-beetle/blob/main/docs/test-results-data-migration.md
         */
        post: operations["MigrateData"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/data/encryptionKey": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get encryption public key for secure data migration
         * @description Generate and return a one-time RSA public key for encrypting sensitive fields in DataMigrationModel.
         *
         *     [Encryption Workflow]
         *     1. Client calls this API to get a public key bundle
         *     2. Client encrypts sensitive fields using the public key
         *     3. Client sends encrypted model to POST /migration/data
         *     4. Server decrypts using the stored private key (auto-deleted after use)
         *
         *     [Note]
         *     * **One-time key**: Automatically invalidated after first decryption use
         *     * **Key validity**: 30 minutes from generation (configurable in server)
         *     * **Encrypted fields**: SSH privateKey, S3 credentials, auth passwords/tokens
         *     * **Algorithm**: RSA-OAEP-256 (key exchange) + AES-256-GCM (data encryption)
         *
         *     [Client Example]
         *     See: https://github.com/cloud-barista/cm-beetle/blob/main/transx/README.md#usage-encrypted-transmission-recommended-for-production
         */
        get: operations["GetDataMigrationEncryptionKey"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/data/test/decrypt": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * [TEST ONLY] Test decryption of encrypted data migration model
         * @description **⚠️ FOR TESTING ONLY**: This API tests server-side decryption without executing migration.
         *     Use this to verify the encryption workflow before calling the actual migration API.
         *
         *     Receives an encrypted DataMigrationModel, decrypts it, and returns verification results.
         *     This API does NOT execute actual data migration.
         *
         *     [Test Workflow]
         *     1. Call GET /migration/data/encryptionKey to get a public key
         *     2. Encrypt your model using the public key (client-side), or use POST /migration/data/test/encrypt
         *     3. Call this API with the encrypted model
         *     4. Verify the decryption result shows expected fields
         *
         *     [Note]
         *     * The encryption key is consumed (deleted) after this test
         *     * You need to generate a new key for actual migration
         */
        post: operations["TestDecryptData"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/data/test/encrypt": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * [TEST ONLY] Encrypt sensitive fields in data migration model
         * @description **⚠️ FOR TESTING ONLY**: In production, encryption MUST be performed client-side.
         *     This API is provided solely for testing the encryption workflow without implementing client-side encryption.
         *
         *     Receives a plaintext DataMigrationModel and returns an encrypted version.
         *     The server generates a new key pair, encrypts sensitive fields, and returns the encrypted model.
         *
         *     [Security Warning]
         *     * Sending plaintext credentials to server defeats the purpose of encryption
         *     * Use this API only for development/testing environments
         *     * In production, use client-side encryption with GET /migration/data/encryptionKey
         *
         *     [Test Workflow]
         *     1. Call GET /migration/data/encryptionKey to get a public key bundle
         *     2. Call this API with the public key bundle and plaintext model
         *     3. Receive encrypted model with keyId
         *     4. Call POST /migration/data/test/decrypt to verify decryption
         */
        post: operations["TestEncryptData"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/middleware/ns/{nsId}/infra/{infraId}/nlb": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List NLBs in a cloud infra
         * @description Get the list of all NLBs in the specified namespace and infra
         */
        get: operations["ListNlbs"];
        put?: never;
        /**
         * Migrate NLBs to a cloud infra
         * @description Migrate NLBs to the target cloud infra based on recommendation results.
         *
         *     [Prerequisites]
         *     - The target Namespace (nsId) must exist.
         *     - The target Infra (infraId) must exist and have at least one NodeGroup in Running state.
         *     - Each `targetNlbList[].targetGroup.nodeGroupId` must reference an existing NodeGroup in the Infra.
         *
         *     [Note] Input should be the `targetNlbList` field from the POST /recommendation/infraWithNlb response.
         *     Ensure `targetGroup.nodeGroupId` matches the NodeGroup IDs created during infra migration.
         *
         *     [Note] All NLBs are attempted independently. Partial success is possible.
         *
         *     By default this API runs synchronously. Send header `Prefer: respond-async` to run it
         *     asynchronously instead: receive 202 Accepted with a reqId, then poll GET /request/{reqId}
         *     (status flow: Handling → Success / Error). Only the "respond-async" token is recognized.
         */
        post: operations["MigrateNlbs"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/middleware/ns/{nsId}/infra/{infraId}/nlb/{nlbId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get NLB details
         * @description Get details of a specific NLB
         */
        get: operations["GetNlb"];
        put?: never;
        post?: never;
        /**
         * Delete an NLB
         * @description Delete a specific NLB from the target infra.
         *
         *     [Note] Some CSPs delete NLBs asynchronously — the API returns success before ENIs are fully released.
         *     Deleting VNet/subnets immediately after NLB deletion may cause dependency errors (e.g., DependencyViolation on AWS).
         *     CM-Beetle waits a short period (e.g., 15s) after a successful deletion response to allow CSP-side cleanup to complete.
         *
         *     By default this API runs synchronously (always includes the 15s settle wait). Send header
         *     `Prefer: respond-async` to run it asynchronously instead: receive 202 Accepted with a reqId,
         *     then poll GET /request/{reqId} (status flow: Handling → Success / Error).
         */
        delete: operations["DeleteNlb"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/middleware/ns/{nsId}/infra/{infraId}/nlb/{nlbId}/healthz": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get NLB health status (live CSP check)
         * @description Perform a live health check on NLB backend targets via the CSP.
         *     Unlike GET /nlb/{nlbId} (which returns cached state), this endpoint queries the CSP directly
         *     to retrieve the current health status of VM targets in the NLB target group.
         */
        get: operations["GetNlbHealth"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/middleware/ns/{nsId}/objectStorage": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List object storages (buckets)
         * @description Get the list of all object storages (buckets) in the namespace
         */
        get: operations["ListObjectStorages"];
        put?: never;
        /**
         * Migrate object storages to cloud
         * @description Migrate object storages (buckets) to the target cloud based on recommendation results.
         *
         *     [Provisioning & Partial Success Behavior]
         *     - Each bucket in `targetObjectStorages` is attempted independently (input should be the `RecommendObjectStorage` output).
         *     - Connection name is derived automatically from `targetCloud.csp` and `targetCloud.region`.
         *     - If at least one bucket is created, returns `201 Created` with `MigratedObjectStorageResult` (`status: "created"` when all buckets and Versioning/CORS settings succeed, or `status: "partial"` with `warnings` if any bucket or feature configuration was skipped or failed).
         *     - If all target buckets fail (for example, `409 Conflict` when a bucket with the same `osId`/`name` already exists in the namespace), the corresponding error status code is returned.
         *
         *     [Late-Binding Naming (`nameSeed`)]
         *     - If `nameSeed` query param is set (e.g., `?nameSeed=my`), bucket names are prefixed at migration time (`my-os-01`).
         *     - If `nameSeed` is omitted, bucket names from `targetObjectStorages` are used as-is.
         *
         *     [Day-2 Operations Scope]
         *     - CM-Beetle covers target bucket provisioning, initial Versioning/CORS setup, and post-migration verification.
         *     - For post-creation configuration updates (CORS, Versioning), presigned URLs, or metadata reconcile/prune operations, use CB-Tumblebug (`/tumblebug/ns/{nsId}/resources/objectStorage/...`).
         *
         *     [Async Mode]
         *     - Send header `Prefer: respond-async` to execute asynchronously (`202 Accepted` with `reqId`, then poll `GET /request/{reqId}`).
         */
        post: operations["MigrateObjectStorage"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/middleware/ns/{nsId}/objectStorage/{osId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get object storage (bucket) details
         * @description Get details of a specific object storage (bucket)
         */
        get: operations["GetObjectStorage"];
        put?: never;
        post?: never;
        /**
         * Delete or empty object storage (bucket)
         * @description Delete a specific object storage (bucket) or empty all objects inside it.
         *
         *     By default this API runs synchronously. Send header `Prefer: respond-async` to run it
         *     asynchronously (RFC 7240). Check progress via `GET /request/{reqId}`
         *     (status flow: Handling -> Success / Error). Only the `"respond-async"` token is recognized.
         *
         *     Behavior is controlled by the `option` query parameter (mutually exclusive):
         *     - (omitted): Standard delete (fails if the bucket is not empty; returns 204 if already deleted).
         *     - `empty`: Empty all objects in the bucket while keeping the bucket itself (returns 404 if the bucket does not exist).
         *     - `force`: Empty all objects and force-delete the bucket and its metadata (passed to Spider as `force=true`; returns 204 if already deleted).
         */
        delete: operations["DeleteObjectStorage"];
        options?: never;
        /**
         * Check object storage (bucket) existence
         * @description Check if a specific object storage (bucket) exists
         *
         *     [Note]
         *     - Returns 200 OK if the bucket exists, 404 Not Found if it does not exist
         */
        head: operations["ExistObjectStorage"];
        patch?: never;
        trace?: never;
    };
    "/migration/middleware/ns/{nsId}/objectStorage/{osId}/object": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List objects in an object storage bucket
         * @description List objects stored in a specific object storage bucket for post-migration verification (proxies Tumblebug GET /ns/{nsId}/resources/objectStorage/{osId}/object).
         */
        get: operations["ListObjectStorageObjects"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/middleware/ns/{nsId}/objectStorage/{osId}/object/{objectKey}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Delete an object from an object storage bucket
         * @description Delete a specific object from an object storage bucket
         *     by proxying Tumblebug `DELETE /ns/{nsId}/resources/objectStorage/{osId}/object/{objectKey}`.
         *     Note: URL-encode `objectKey` when it contains slashes (e.g., `folder%2Ffile.txt`).
         */
        delete: operations["DeleteStorageObject"];
        options?: never;
        /**
         * Get metadata of an object in an object storage bucket
         * @description Retrieve metadata of a specific object via HTTP response headers (`ETag`, `Last-Modified`, `Content-Length`, `X-Storage-Class`)
         *     by proxying Tumblebug `HEAD /ns/{nsId}/resources/objectStorage/{osId}/object/{objectKey}`.
         *     Note: URL-encode `objectKey` when it contains slashes (e.g., `folder%2Ffile.txt`).
         */
        head: operations["GetStorageObject"];
        patch?: never;
        trace?: never;
    };
    "/migration/middleware/ns/{nsId}/rdbms": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List migrated Managed RDBMS (RDS) instances
         * @description Retrieve the list of all migrated managed RDBMS / RDS instances in the namespace
         */
        get: operations["ListRDBMS"];
        put?: never;
        /**
         * Migrate Managed RDBMS (RDS) instances to cloud
         * @description Provision and migrate managed RDBMS / RDS instances in target cloud based on recommendation results (supports AWS RDS, GCP Cloud SQL, Azure Database, NCP Cloud DB, NHN RDS, Alibaba ApsaraDB, TencentDB, IBM Databases)
         *
         *     [Note]
         *     - This API provisions managed RDBMS instances in the target cloud within the specified namespace.
         *     - Input should be the output from the RecommendRDBMS API with `adminUserName` and `adminUserPassword` set for each target instance.
         *     - Connection name is automatically resolved from CSP and region in the request body.
         *
         *     [Note] `nameSeed` enables dynamic naming via **Late Binding**.
         *     - If `nameSeed` query param is set (e.g., `?nameSeed=my`), instance names are prefixed: `my-rdbms-01`.
         *
         *     By default this API runs synchronously. Send header `Prefer: respond-async` to run it
         *     asynchronously instead (recommended due to CSP RDS provisioning time of 5-10 minutes, or 35-45+ minutes for IBM dedicated flavors): receive 202 Accepted with a reqId.
         *     - IBM Cloud Databases hosting note: 'multitenant' shared model provisions in ~10 minutes, whereas Dedicated flavors ('b3c.*') take 35-45+ minutes. Ensure client/proxy timeouts are configured for >= 50 minutes if calling synchronously with dedicated flavors.
         *     - Private RDBMS (`publicAccess=false`, requires CB-Tumblebug v0.13.9+): on SQL-only CSPs (AWS, IBM), remote logical database creation is skipped with a warning log. Perform schema/data transfer inside the target VPC/VNet via `POST /migration/data` (`transx` hooks) or CM-Centipede.
         *     - Guide (Private RDBMS & Post-Migration Data Transfer): https://github.com/cloud-barista/cm-beetle/blob/main/docs/feature-guide/middleware-rdbms.md#post-migration-data-transfer-guide-public-vs-private-rdbms
         */
        post: operations["MigrateRDBMS"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/middleware/ns/{nsId}/rdbms/{rdbmsId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get details of a migrated Managed RDBMS (RDS) instance
         * @description Retrieve details of a specific migrated managed RDBMS / RDS instance in the namespace
         */
        get: operations["GetRDBMS"];
        put?: never;
        post?: never;
        /**
         * Delete a migrated Managed RDBMS (RDS) instance
         * @description Delete a specific migrated managed RDBMS / RDS instance in the namespace
         */
        delete: operations["DeleteRDBMS"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/middleware/ns/{nsId}/rdbms/{rdbmsId}/database": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List logical databases inside a Managed RDBMS (RDS) instance
         * @description Retrieve the list of logical databases inside an existing managed RDBMS instance.
         *     Private RDBMS (publicAccess=false, requires CB-Tumblebug v0.13.9+): returns 422 Unprocessable Entity immediately for SQL-only CSPs (AWS, IBM) that have no native logical database API.
         *     See: https://github.com/cloud-barista/cm-beetle/blob/main/docs/feature-guide/middleware-rdbms.md#private-mode-publicaccessfalse-fast-fail-policy
         */
        get: operations["ListRDBMSDatabases"];
        put?: never;
        /**
         * Create a logical database inside a Managed RDBMS (RDS) instance
         * @description Create a new logical database inside an existing managed RDBMS instance.
         *     Private RDBMS (publicAccess=false, requires CB-Tumblebug v0.13.9+): returns 422 Unprocessable Entity immediately when the target CSP or charset/collation options require direct SQL access (AWS, IBM, Azure charset-only, Tencent collation, NCP/NHN charset or collation).
         *     See: https://github.com/cloud-barista/cm-beetle/blob/main/docs/feature-guide/middleware-rdbms.md#private-mode-publicaccessfalse-fast-fail-policy
         */
        post: operations["CreateRDBMSDatabase"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/middleware/ns/{nsId}/rdbms/{rdbmsId}/database/{dbName}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Delete a logical database inside a Managed RDBMS (RDS) instance
         * @description Delete a logical database inside an existing managed RDBMS instance.
         *     Private RDBMS (publicAccess=false, requires CB-Tumblebug v0.13.9+): returns 422 Unprocessable Entity immediately for SQL-only CSPs (AWS, IBM) that have no native logical database API.
         *     See: https://github.com/cloud-barista/cm-beetle/blob/main/docs/feature-guide/middleware-rdbms.md#private-mode-publicaccessfalse-fast-fail-policy
         */
        delete: operations["DeleteRDBMSDatabase"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/middleware/ns/{nsId}/rdbms/{rdbmsId}/secure-transport": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get secure transport status and server CA certificate of an RDBMS instance
         * @description Retrieve live TLS enforcement status, active cipher, and server CA certificate via CB-Tumblebug and CB-Spider.
         *     Private RDBMS (publicAccess=false, requires CB-Tumblebug v0.13.9+): returns 422 Unprocessable Entity immediately across all CSPs because TLS/SQL probing requires direct network reachability to the DB port.
         *     See: https://github.com/cloud-barista/cm-beetle/blob/main/docs/feature-guide/middleware-rdbms.md#post-migration-data-transfer-guide-public-vs-private-rdbms
         */
        get: operations["GetRDBMSSecureTransport"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/middleware/ns/{nsId}/rdbms/validate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Validate Managed RDBMS (RDS) creation request against target cloud
         * @description Validate managed RDBMS configuration against target cloud constraints before actual migration
         */
        post: operations["ValidateMigrateRDBMS"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/middleware/objectStorage/inspect": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * [TEST ONLY] Collect deep metadata from selected source object storage buckets
         * @description [WARNING - NON-PRODUCTION TEST HELPER] This endpoint is provided strictly for local testing, evaluation, and Beetle UX Lab prototyping.
         *     Do NOT send cloud credentials to this endpoint in production workflows; production clients must inspect source S3 buckets directly on the client side and submit the resulting `SourceObjectStorage` model to `POST /recommendation/middleware/objectStorage`.
         *
         *     Deeply inspects and extracts feature and usage metadata (totalSizeBytes, objectCount, versioning, encryption, CORS rules, policy, tags, creationDate) from selected buckets (supported CSPs: `aws`, `gcp`, `alibaba`, `tencent`, `ibm`, `ncp`).
         *
         *     [Note] Extracted fields conform to Beetle's Recommendation API input specification (`SourceObjectStorage`):
         *     - Versioning: Extracted via `GetBucketVersioning`. If disabled or unavailable, `versioningEnabled` is false.
         *     - Encryption: Extracted via `GetBucketEncryption`. If rules are absent or unavailable, `encryptionEnabled` is false.
         *     - CORS: Extracted via `GetBucketCors`. Active rules are mapped into `corsRule`; otherwise `corsEnabled` is false and `corsRule` is nil.
         *     - Public Access: Extracted via `GetBucketPolicy`. If a wildcard public principal statement is detected, `isPublic` is true.
         *     - Tags: Extracted via `GetBucketTagging`.
         *     - CreationDate: Extracted via bucket listing creation timestamp formatted in RFC 3339.
         *     - AccessFrequency: Defaults to `"frequent"` (Standard storage tier baseline for recommendation).
         */
        post: operations["InspectObjectStorage"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/middleware/objectStorage/scan": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * [TEST ONLY] Scan cloud account object storage buckets
         * @description [WARNING - NON-PRODUCTION TEST HELPER] This endpoint is provided strictly for local testing, evaluation, and Beetle UX Lab prototyping.
         *     Do NOT send cloud credentials to this endpoint in production workflows; production clients must scan S3 buckets directly on the client side.
         *
         *     Scans and lists object storage buckets in the specified cloud provider account and region via the MinIO S3 SDK (supported CSPs: `aws`, `gcp`, `alibaba`, `tencent`, `ibm`, `ncp`).
         */
        post: operations["ScanObjectStorage"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/ns/{nsId}/infra": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get the migrated multi-cloud infrastructure (Infra)
         * @description Get the migrated multi-cloud infrastructure (Infra)
         *
         *     **Rate limiting** — Calls to CB-Tumblebug are paced at **~1.6 req/s (one per 625 ms)** to stay
         *     under its **2 req/s per-client-IP** limit, and wait up to **8 s** for a slot. If none frees up
         *     in time the response is **`503`** with a **`Retry-After`** header in seconds. Those are the
         *     defaults; operators tune them via `BEETLE_TUMBLEBUG_RETRIEVAL_REQUESTS_PER_SEC` and `_MAX_WAIT_SEC`.
         */
        get: operations["ListInfra"];
        put?: never;
        /**
         * Migrate an infrastructure to the multi-cloud infrastructure (Infra) with defaults (sync by default; async via Prefer: respond-async)
         * @description Migrate an infrastructure to the multi-cloud infrastructure (Infra) with defaults.
         *
         *     **[Request Field: `nodeGroups[].cspImageName`]** Optional CSP-native image identifier.
         *     - **Non-empty**: TumbleBug sends this to Spider directly, bypassing the per-node image DB lookup (prevents stale image failures, e.g., Alibaba alibase images).
         *     - **Empty**: TumbleBug uses `imageId` for the standard DB lookup (may encounter stale images for some CSPs).
         *     - Recommended: pass the recommendation API response as-is to use the latest resolved image.
         *
         *     By default this API runs synchronously. Send header `Prefer: respond-async` to run it
         *     asynchronously instead: receive 202 Accepted with a reqId, then poll GET /request/{reqId}
         *     (status flow: Handling → Success / Error). Only the "respond-async" token is recognized.
         *
         *     **Rate limiting** — Calls to CB-Tumblebug are paced at **~1.6 req/s (one per 625 ms)** to stay
         *     under its **2 req/s per-client-IP** limit, and wait up to **8 s** for a slot. If none frees up
         *     in time the response is **`503`** with a **`Retry-After`** header in seconds. Those are the
         *     defaults; operators tune them via `BEETLE_TUMBLEBUG_RETRIEVAL_REQUESTS_PER_SEC` and `_MAX_WAIT_SEC`.
         */
        post: operations["MigrateInfra"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/ns/{nsId}/infra/{infraId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get the migrated multi-cloud infrastructure (Infra)
         * @description Get the migrated multi-cloud infrastructure (Infra)
         *
         *     **Rate limiting** — Calls to CB-Tumblebug are paced at **~1.6 req/s (one per 625 ms)** to stay
         *     under its **2 req/s per-client-IP** limit, and wait up to **8 s** for a slot. If none frees up
         *     in time the response is **`503`** with a **`Retry-After`** header in seconds. Those are the
         *     defaults; operators tune them via `BEETLE_TUMBLEBUG_RETRIEVAL_REQUESTS_PER_SEC` and `_MAX_WAIT_SEC`.
         */
        get: operations["GetInfra"];
        put?: never;
        post?: never;
        /**
         * Delete the migrated multi-cloud infrastructure (Infra) (sync by default; async via Prefer: respond-async)
         * @description Delete the migrated multi-cloud infrastructure (Infra).
         *
         *     This operation can take a long time (multiple settle-time waits and vNet-deletion
         *     retries). By default it runs synchronously. Send header `Prefer: respond-async` to run
         *     it asynchronously instead: receive 202 Accepted with a reqId, then poll GET /request/{reqId}
         *     (status flow: Handling → Success / Error). Only the "respond-async" token is recognized.
         *
         *     **Rate limiting** — Calls to CB-Tumblebug are paced at **~1.6 req/s (one per 625 ms)** to stay
         *     under its **2 req/s per-client-IP** limit. This operation allows its paced read up to **30 s**
         *     for a slot, rather than the usual 8 s, because deletion tolerates a longer wait. On timeout the
         *     response is **`503`** with a **`Retry-After`** header in seconds.
         */
        delete: operations["DeleteInfra"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/ns/{nsId}/infra/{infraId}/node/{nodeId}/dataDisk": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List available DataDisks for a Node
         * @description List DataDisks that can be attached to the target Node.
         */
        get: operations["ListAvailableNodeDataDisks"];
        /**
         * Attach or detach a DataDisk on a Node
         * @description Attach or detach an existing DataDisk to or from the target Node.
         */
        put: operations["AttachDetachNodeDataDisk"];
        /**
         * Provision and attach a new DataDisk to a Node
         * @description Dynamically create a new DataDisk and attach it to the target Node.
         */
        post: operations["ProvisionNodeDataDisk"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/ns/{nsId}/infra/{infraId}/ssh-ready": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Check SSH readiness for migrated infrastructure nodes
         * @description Check if all nodes in the migrated infrastructure are SSH-accessible.
         *
         *     "Running" status doesn't mean cloud-init (SSH user setup) is done; timing varies by
         *     CSP (IBM Cloud VPC: up to ~3 min in testing). Works for any CSP.
         *
         *     **Rate limiting**: At most **1 check per 30 seconds per infrastructure**, counted per
         *     `nsId:infraId` rather than per caller, because the protected resource is the nodes' own SSH
         *     servers. The window matches this API's own **30 s** runtime, so only one check per
         *     infrastructure runs at a time. An early or concurrent call is rejected with **`429`** plus a
         *     **`Retry-After`** header in seconds, and performs no SSH activity. A client that awaits each
         *     response is never rate limited: a not-ready check runs the full 30 s before answering.
         *
         *     **Check Method**: This API runs a lightweight command on each node via Tumblebug's
         *     remote command API (not a direct connection from CM-Beetle), so it reuses Tumblebug's
         *     existing SSH/bastion setup for the node's CSP. It re-probes every **10 s** for up to
         *     **30 s**, returning as soon as every node responds.
         *
         *     **Response Options**:
         *     - Default (no option): Returns summary information (ready, totalNodes, readyNodes, message)
         *     - option=detail: Returns summary + detailed node status array (nodeStatus) for troubleshooting (per-node SSH readiness)
         */
        get: operations["CheckSSHReady"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/ns/{nsId}/infraWithDefaults": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Migrate an infrastructure to the multi-cloud infrastructure (Infra) with defaults (sync by default; async via Prefer: respond-async)
         * @description Migrate an infrastructure to the multi-cloud infrastructure (Infra) with defaults.
         *
         *     By default this API runs synchronously. Send header `Prefer: respond-async` to run it
         *     asynchronously instead: receive 202 Accepted with a reqId, then poll GET /request/{reqId}
         *     (status flow: Handling → Success / Error). Only the "respond-async" token is recognized.
         */
        post: operations["MigrateInfraWithDefaults"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/ns/{nsId}/k8sCluster": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List all migrated K8s clusters
         * @description List all K8s clusters created in the namespace via cm-beetle migration.
         *
         *     Use `option=id` to get only the cluster IDs. The full listing refreshes every
         *     cluster's state through the CSP, so its cost grows with the cluster count; the
         *     ID listing reads stored metadata only and stays cheap.
         */
        get: operations["ListK8sClusters"];
        put?: never;
        /**
         * Migrate an on-premise K8s cluster to a K8s infra on the target CSP (sync by default; async via Prefer: respond-async)
         * @description Migrate an on-premise Kubernetes cluster to a managed K8s service (e.g., AWS EKS).
         *
         *     **Workflow**:
         *     1. Call POST /recommendation/k8sCluster to get a RecommendK8sInfraResponse.
         *     2. Pass the recommendation result as-is to this endpoint.
         *
         *     The optional `lineage` is recorded on the K8s cluster as labels, together with `cm-migrated-at`.
         *
         *     **Internal steps**: VNet → SSH Key → Security Group → K8s Cluster → Node Groups
         *
         *     **Long-running** — This API waits for the cluster to become Active, up to **40 min**
         *     (typically **~10-20 min** on EKS), then adds the node groups, so it can take longer still.
         *
         *     By default it runs synchronously, so configure your own HTTP client to wait that long —
         *     most client defaults cut the connection first. Send header `Prefer: respond-async` to run it
         *     asynchronously instead: receive 202 Accepted with a reqId, then poll GET /request/{reqId}
         *     (status flow: Handling → Success / Error). Only the "respond-async" token is recognized.
         *
         *     If a synchronous connection drops the migration keeps running on the server; poll
         *     GET /migration/ns/{nsId}/k8sCluster/{k8sClusterId} with the cluster name you supplied.
         */
        post: operations["MigrateK8sInfra"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/ns/{nsId}/k8sCluster/{k8sClusterId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get a migrated K8s cluster
         * @description Retrieve information about a specific K8s cluster created via cm-beetle migration.
         */
        get: operations["GetK8sCluster"];
        put?: never;
        post?: never;
        /**
         * Delete a migrated K8s cluster
         * @description Delete a K8s cluster created via cm-beetle migration. This removes the cluster and all its node groups.
         */
        delete: operations["DeleteK8sCluster"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/ns/{nsId}/resources/dataDisk": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List DataDisks
         * @description List all DataDisks in a namespace.
         */
        get: operations["ListDataDisks"];
        put?: never;
        /**
         * Create or register a DataDisk
         * @description Create or register a standalone DataDisk in the given namespace.
         */
        post: operations["CreateDataDisk"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/ns/{nsId}/resources/dataDisk/{dataDiskId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get DataDisk details
         * @description Retrieve details for a specific DataDisk in a namespace.
         */
        get: operations["GetDataDisk"];
        /**
         * Upsize a DataDisk
         * @description Expand a DataDisk to a larger size after CSP and size validation.
         */
        put: operations["UpsizeDataDisk"];
        post?: never;
        /**
         * Delete a DataDisk
         * @description Delete a DataDisk (blocks if attached unless force=true is supplied).
         */
        delete: operations["DeleteDataDisk"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/ns/{nsId}/resources/securityGroup": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List all migrated security groups
         * @description Get the list of all migrated security groups in the namespace
         */
        get: operations["ListMigratedSecurityGroups"];
        put?: never;
        /**
         * Create a migrated security group
         * @description Create a new migrated security group in the namespace
         */
        post: operations["CreateMigratedSecurityGroup"];
        /**
         * Delete multiple migrated security groups
         * @description Delete multiple migrated security groups in the namespace
         */
        delete: operations["DeleteMigratedSecurityGroups"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/ns/{nsId}/resources/securityGroup/{sgId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get a specific migrated security group
         * @description Get details of a specific migrated security group in the namespace
         */
        get: operations["GetMigratedSecurityGroup"];
        put?: never;
        post?: never;
        /**
         * Delete a migrated security group
         * @description Delete a specific migrated security group in the namespace
         */
        delete: operations["DeleteMigratedSecurityGroup"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/ns/{nsId}/resources/sshKey": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List all migrated SSH keys
         * @description Get the list of all migrated SSH keys in the namespace
         */
        get: operations["ListMigratedSSHKeys"];
        put?: never;
        /**
         * Create a migrated SSH key
         * @description Create a new migrated SSH key in the namespace
         */
        post: operations["CreateMigratedSSHKey"];
        /**
         * Delete multiple migrated SSH keys
         * @description Delete multiple migrated SSH keys in the namespace
         */
        delete: operations["DeleteMigratedSSHKeys"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/ns/{nsId}/resources/sshKey/{sshKeyId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get a specific migrated SSH key
         * @description Get details of a specific migrated SSH key in the namespace
         */
        get: operations["GetMigratedSSHKey"];
        put?: never;
        post?: never;
        /**
         * Delete a migrated SSH key
         * @description Delete a specific migrated SSH key in the namespace
         */
        delete: operations["DeleteMigratedSSHKey"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/ns/{nsId}/resources/vNet": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List all migrated virtual networks
         * @description Get the list of all migrated virtual networks in the namespace
         */
        get: operations["ListMigratedVNets"];
        put?: never;
        /**
         * Create a migrated virtual network
         * @description Create a new migrated virtual network in the namespace
         */
        post: operations["CreateVNet"];
        /**
         * Delete multiple migrated virtual networks
         * @description Delete multiple migrated virtual networks in the namespace
         */
        delete: operations["DeleteMigratedVNets"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/ns/{nsId}/resources/vNet/{vNetId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get a specific migrated virtual network
         * @description Get details of a specific virtual network in the namespace
         */
        get: operations["GetMigratedVNet"];
        put?: never;
        post?: never;
        /**
         * Delete a migrated virtual network
         * @description Delete a specific migrated virtual network in the namespace. Action options: withsubnets (delete with subnets), force (force-delete on CSP)
         */
        delete: operations["DeleteMigratedVNet"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/migration/security/publicKey": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * [TEST ONLY] Get RSA public key for credential encryption
         * @description [WARNING - NON-PRODUCTION TEST HELPER] This endpoint is provided strictly for local testing, evaluation, and Beetle UX Lab prototyping.
         *     Do NOT rely on this helper flow in production systems; production clients must discover source buckets client-side and encrypt data migration credentials via `/migration/data/encryptionKey` and the `transx/fieldsec` package.
         *
         *     Generates and returns a one-time RSA public key bundle for encrypting sensitive CSP access credentials before calling the test-only `/scan` or `/inspect` helper endpoints.
         */
        get: operations["GetSecurityPublicKey"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/naming/alignment": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Propagate a resource name change to all dependent child resources
         * @description When a parent/primary resource is renamed (e.g., VNet), this API updates all
         *     child/dependent references in the model (e.g., SecurityGroup.VNetId, NodeGroup.VNetId).
         *
         *     **Supported resourceType values** (cb-tumblebug convention):
         *     - `vNet` : Rename VNet → propagates to SecurityGroup.VNetId, NodeGroup.VNetId
         *     - `subnet` : Rename Subnet → propagates to NodeGroup.SubnetId
         *     - `sshKey` : Rename SSH Key → propagates to NodeGroup.SshKeyId
         *     - `securityGroup` : Rename SecurityGroup → propagates to NodeGroup.SecurityGroupIds
         *     - `infra` : Rename Infra (no child propagation)
         *
         *     After propagation, names are validated for referential integrity.
         *     The returned model uses **base names only** (NameSeed is applied at migration time via query param).
         *
         *     See also: [API Guide: Align Names](https://github.com/cloud-barista/cm-beetle/blob/main/docs/api-guide-align-names.md)
         */
        post: operations["AlignNames"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/naming/preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Preview resource names with NameSeed applied
         * @description Applies the `nameSeed` prefix to all resource names in the model and returns the result.
         *     No resources are created — this is a dry-run to verify final names before migration.
         *
         *     Example: if `nameSeed=blue` and `VNetName=vnet-01`, the preview returns `blue-vnet-01`.
         */
        post: operations["PreviewInfra"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/naming/validation": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Validate resource names and referential integrity
         * @description Validates that all internal references within a RecommendedInfra model
         *     are consistent and point to existing resources.
         *     NameSeed is NOT applied here; this validates the base names only.
         */
        post: operations["ValidateNames"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/readyz": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Check Beetle is ready
         * @description Check Beetle is ready
         */
        get: operations["GetReadyz"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recommendation/disk/specs/{specId}/options": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get spec-scoped disk options
         * @description Query CB-Tumblebug disk type and size options scoped to a specific VM spec and optional OS image.
         */
        get: operations["GetSpecDiskOptions"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recommendation/disk/support": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get CSP disk type and size support rules
         * @description Query CB-Tumblebug CSP disk support constraints (root disk and data disk types and size rules).
         */
        get: operations["GetDiskSupport"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recommendation/infra": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Recommend multiple infrastructure candidates for cloud migration
         * @description Recommend best-effort infrastructure (Infra) candidates for migrating on-premise workloads to cloud environments.
         *
         *     - See overview and examples on https://github.com/cloud-barista/cm-beetle/discussions/256
         *
         *     **[Required Parameters: `desiredCsp`, `desiredRegion`]** The desired cloud service provider and region for the recommended infrastructure.
         *     - if **desiredCsp** and **desiredRegion** are set on request body, the values in the query parameter will be ignored.
         *
         *     **[Optional Parameters: `limit`]** Maximum number of recommended infrastructures to return (default: 3)
         *
         *     **[Optional Parameters: `minMatchRate`]** Minimum match rate threshold for highly-matched classification (default: 85.0, range: 0-100)
         *
         *     **[Response Field: `status`]** Candidate status based on the match rate threshold
         *     - **highly-matched**: Candidates meet or exceed the match rate threshold
         *     - **partially-matched**: Valid candidates below the match rate threshold
         *
         *     **[Response Field: `description`]** Summary containing Candidate ID, status, match rate statistics (Min/Max/Avg), and VM counts
         *     - Example: "Candidate #1 | partially-matched | Overall Match Rate: Min=88.9% Max=100.0% Avg=98.7% | VMs: 3 total, 2 matched, 1 acceptable"
         *
         *     **[Response Field: `nodeGroups[].cspImageName`]** Set only when the spec-image review resolved a newer image than the DB cache.
         *     - **Non-empty**: TumbleBug sends this to Spider directly, bypassing the per-VM image DB lookup (prevents stale image failures, e.g., Alibaba alibase images).
         *     - **Empty**: TumbleBug uses `imageId` for the standard DB lookup path.
         *     - Pass the recommendation response as-is to the migration API to ensure the resolved image is used.
         */
        post: operations["RecommendInfraCandidates"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recommendation/infraWithDefaults": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * (To be updated) Recommend an appropriate infrastructure (i.e., Infra, multi-cloud infrastructure) with defaults for cloud migration
         * @description Recommend an appropriate infrastructure (i.e., Infra, multi-cloud infrastructure) with defaults for cloud migration
         *
         *     [Note] `desiredCsp` and `desiredRegion` are required.
         *     - `desiredCsp` and `desiredRegion` can set on the query parameter or the request body.
         *
         *     - If desiredCsp and desiredRegion are set on request body, the values in the query parameter will be ignored.
         *
         *     **[Response Field: `nodeGroups[].cspImageName`]** Set only when the spec-image review resolved a newer image than the DB cache.
         *     - **Non-empty**: TumbleBug sends this to Spider directly, bypassing the per-VM image DB lookup (prevents stale image failures, e.g., Alibaba alibase images).
         *     - **Empty**: TumbleBug uses `imageId` for the standard DB lookup path.
         */
        post: operations["RecommendInfraWithDefaults"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recommendation/infraWithNlb": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Recommend infrastructure candidates with NLB for cloud migration
         * @description Perform NLB-aware infrastructure recommendation and return multiple Pareto-optimal candidates.
         *
         *     The recommendation engine:
         *     1. Correlates NLB backend server IPs with source Node IPs
         *     2. Normalizes backend ports via majority vote when ports differ
         *     3. Assigns NLB-related nodes to shared NodeGroups (N:1), unrelated nodes to individual NodeGroups (1:1)
         *     4. Finds ranked compatible spec-image pairs per NodeGroup (representative node for NLB groups)
         *     5. Generates up to `limit` candidates — candidate i uses the i-th ranked pair per NodeGroup
         *     6. Maps source NLB configuration to target cloud NLB model (same for all candidates)
         *
         *     [Note] `sourceInfra.nlbs` must be populated (HAProxy frontend-backend pairs from cm-honeybee).
         *
         *     [Note] The returned `targetInfra.nodeGroups[].name` values are referenced by `targetNlbList[].targetGroup.nodeGroupId`.
         *     Use the same NodeGroup IDs when calling POST /migration/infra so that the NLB migration can reference them immediately.
         *
         *     ---
         *     ## CSP-Specific NLB Notes
         *
         *     AWS:
         *     - Port translation supported (e.g., listener 9999 → backend 8086).
         *     - DNS endpoint; allow ~5 min for propagation after creation.
         *     - [Auto] SG rule for backend port opened from 0.0.0.0/0.
         *
         *     Azure:
         *     - Port translation supported. DNS + static IP endpoint.
         *     - [Auto] Health check timeout omitted (not supported by Azure).
         *
         *     GCP:
         *     - Port translation NOT supported; traffic arrives at backend VMs on the listener port.
         *     - [Auto] Listener port is forced equal to the backend port — clients must connect on the application port (e.g., 8086, not 9999).
         *     - IP-only endpoint (no DNS name).
         *
         *     IBM:
         *     - Port translation supported.
         *     - Listener address is assigned asynchronously; re-query if the address is empty after migration.
         *     - [Auto] Health check timeout forced strictly less than the interval.
         *     ---
         */
        post: operations["RecommendInfraWithNlbCandidates"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recommendation/k8sCluster": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Recommend a K8s infra configuration for cloud migration
         * @description Recommend a complete K8s infra configuration based on on-premise infra data from cm-honeybee.
         *     Returns a RecommendK8sInfraResponse that can be passed directly to the K8s migration API.
         *
         *     **Required Parameters**: `desiredProvider`, `desiredRegion`
         *     **Input**: On-premise infra model (from honeybee /infra/refined) with K8s cluster info and node roles
         */
        post: operations["RecommendK8sInfra"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recommendation/middleware/objectStorage": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Recommend an object storage for cloud migration
         * @description Recommend an appropriate object storage configuration for cloud migration.
         *
         *     [Note] `desiredCsp` and `desiredRegion` are required.
         *     - `desiredCsp` and `desiredRegion` can be provided via query parameters or `desiredCloud` in the request body.
         *     - Query parameters take precedence over `desiredCloud` values in the request body when both are set.
         *
         *     [Note] The recommended bucket name uses the default base pattern (`os-01`, `os-02`, ...).
         *     - `bucketName` becomes the CB-Tumblebug `osId` (`name`) within the target namespace.
         *     - CB-Tumblebug internally generates a globally unique `uid` (`cspResourceName`) as the actual cloud bucket name.
         *     - To apply a deployment prefix via late binding, pass the `nameSeed` query parameter to `POST /migration/middleware/ns/{nsId}/objectStorage?nameSeed=xxx`.
         */
        post: operations["RecommendObjectStorage"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recommendation/middleware/objectStorage/support": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get CSP feature support map for object storage (Proxied to Tumblebug)
         * @description Forward object storage support request to CB-Tumblebug via Proxy (Returns ObjectStorageSupportResponse)
         */
        get: operations["GetObjectStorageSupport"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recommendation/middleware/rdbms": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Recommend Managed RDBMS (RDS) for cloud migration
         * @description Recommend optimal Managed RDBMS / RDS (MySQL, MariaDB) instance specs, engine versions, and storage configurations for target cloud migration (supports AWS RDS, GCP Cloud SQL, Azure Database, Alibaba ApsaraDB, TencentDB, IBM Databases, NCP Cloud DB, NHN RDS)
         *
         *     [Note] `desiredCsp` and `desiredRegion` are required.
         *     - `desiredCsp` and `desiredRegion` can be set in the query parameter or the request body.
         *     - If set in the request body, the query parameter values will be overridden.
         *
         *     [Note] The recommended instance names use default patterns (`mig-rdbms-01`, `mig-rdbms-02`, ...).
         *     - To apply a naming prefix at migration time, use the `nameSeed` query parameter on the migration API.
         *     - IBM Cloud Databases hosting note: defaults to 'multitenant' shared model for fast provisioning (~10 minutes). Dedicated host flavors ('b3c.*') take 35-45+ minutes.
         *     - Private RDBMS (`publicAccess=false`, requires CB-Tumblebug v0.13.9+): preserves original `charset`/`collation` for Tencent and Azure without silent mutation and emits `warnings` when direct SQL would trigger HTTP 422 (AWS, IBM, Tencent with collation, Azure charset-only).
         *     - Guide: https://github.com/cloud-barista/cm-beetle/blob/main/docs/feature-guide/middleware-rdbms.md#private-mode-publicaccessfalse-fast-fail-policy
         */
        post: operations["RecommendRDBMS"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recommendation/middleware/rdbms/capability": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get real-time capability and spec options for Managed RDBMS (RDS)
         * @description Retrieve real-time engine versions, DB instance specs, and storage options for Managed RDBMS / RDS (Amazon RDS, Cloud SQL, Azure Database, etc.) from CB-Tumblebug
         */
        get: operations["GetRDBMSCapability"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recommendation/middleware/rdbms/support": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get CSP support map for Managed RDBMS (RDS)
         * @description Retrieve CSP feature support matrix for managed RDBMS / RDS (Amazon RDS, Google Cloud SQL, Azure Database, NCP Cloud DB, etc.) via CB-Tumblebug
         */
        get: operations["GetRDBMSSupport"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recommendation/middleware/rdbms/validate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Validate Managed RDBMS (RDS) configuration against target cloud
         * @description Perform strict dry-run validation for a Managed RDBMS / RDS configuration against target cloud constraints
         */
        post: operations["ValidateRDBMSRecommendation"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recommendation/multiInfra": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Recommend the best-match infrastructure per target cloud, for cross-CSP comparison
         * @description Recommend a single best-effort infrastructure candidate for each of several target CSP/region pairs.
         *
         *     Use this API to compare candidate clouds before committing to one; once a target is chosen,
         *     use `POST /recommendation/infra` against that single CSP/region to explore multiple candidates.
         *
         *     **[Required Parameter: `desiredCspAndRegionPairs`]** 2 to 10 target CSP/region pairs.
         *     Duplicate pairs are rejected.
         *
         *     **[Response]** Always returns exactly one item per requested target, in request order
         *     (`len(data) == len(desiredCspAndRegionPairs)`), so items map back to targets via `targetCloud`
         *     without needing to be re-sorted or grouped. A target that fails validation or yields no
         *     compatible infrastructure still produces one item, with `status` set to `failed` or
         *     `nothing-to-recommend` and `targetInfra` left empty.
         *
         *     **[Optional Parameter: `minMatchRate`]** Minimum match rate threshold for highly-matched classification (default: 85.0, range: 0-100)
         *
         *     [Note] Each target costs roughly as much as one `/recommendation/infra` call; requests with
         *     several targets can take a while. `Prefer: respond-async` is strongly recommended.
         */
        post: operations["RecommendMultiInfraCandidates"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recommendation/multiInfraWithNlb": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Recommend the best-match NLB-aware infrastructure per target cloud, for cross-CSP comparison
         * @description NLB-aware counterpart of `POST /recommendation/multiInfra`. Recommends a single best-effort
         *     infrastructure candidate (including NLB mapping) for each of several target CSP/region pairs.
         *
         *     Use this API to compare candidate clouds before committing to one; once a target is chosen,
         *     use `POST /recommendation/infraWithNlb` against that single CSP/region to explore multiple candidates.
         *
         *     **[Required Parameter: `desiredCspAndRegionPairs`]** 2 to 10 target CSP/region pairs.
         *     Duplicate pairs are rejected.
         *
         *     [Note] `sourceInfra.nlbs` must be populated (HAProxy frontend-backend pairs from cm-honeybee).
         *
         *     **[Response]** Always returns exactly one item per requested target, in request order
         *     (`len(data) == len(desiredCspAndRegionPairs)`), so items map back to targets via `targetCloud`
         *     without needing to be re-sorted or grouped. A target that fails validation or yields no
         *     compatible infrastructure still produces one item, with `status` set to `failed` or
         *     `nothing-to-recommend` and `targetInfra` left empty.
         *
         *     **[Optional Parameter: `minMatchRate`]** Minimum match rate threshold for highly-matched classification (default: 85.0, range: 0-100)
         *
         *     [Note] Each target costs roughly as much as one `/recommendation/infraWithNlb` call; requests with
         *     several targets can take a while. `Prefer: respond-async` is strongly recommended.
         */
        post: operations["RecommendMultiInfraWithNlbCandidates"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recommendation/resources/k8sNodeGroupImages": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Recommend K8s worker node images for cloud migration
         * @description Recommend a node image for each worker node group derived from the source infrastructure.
         *
         *     Unlike VM OS image recommendation, K8s node images are selected from a provider-curated
         *     list (k8sclusterinfo.yaml) rather than the image DB. The selection is architecture-based:
         *     x86_64 groups receive "default"; arm64 groups receive the provider ARM image when
         *     NodeImageDesignation=true for the target provider.
         *
         *     [Note] Only nodes with `role=worker` are considered. `k8sCluster` is not required.
         *     [Note] Only `targetOsImage.id` is populated in each entry; other ImageInfo fields are empty.
         */
        post: operations["RecommendK8sNodeGroupImages"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recommendation/resources/k8sNodeGroupSpecs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Recommend K8s worker node specs for cloud migration
         * @description Recommend worker node specs for each node group derived from the source infrastructure.
         *
         *     Source workers are grouped by spec signature (vCPU/memory/architecture) because managed
         *     K8s node groups are homogeneous; one recommendation set is produced per group, and the
         *     group's source machines are listed in `sourceServers`.
         *
         *     [Note] Only nodes with `role=worker` are considered. `k8sCluster` is not required.
         *     [Note] Specs below the target's K8s node minimum are upscaled, and the adjustment is
         *     reported in the entry's `description`.
         */
        post: operations["RecommendK8sNodeGroupSpecs"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recommendation/resources/osImages": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Recommend an appropriate OS image for cloud migration
         * @description Recommend an appropriate OS image for cloud migration
         *
         *     [Note] `desiredProvider` and `desiredRegion` are required.
         *     - `desiredProvider` and `desiredRegion` can set on the query parameter or the request body.
         *
         *     - If desiredProvider and desiredRegion are set on request body, the values in the query parameter will be ignored.
         */
        post: operations["RecommendVmOsImages"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recommendation/resources/securityGroups": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Recommend an appropriate security group for cloud migration
         * @description Recommend an appropriate security group for cloud migration
         *
         *     [Note] `desiredProvider` and `desiredRegion` are required.
         *     - `desiredProvider` and `desiredRegion` can set on the query parameter or the request body.
         *
         *     - If desiredProvider and desiredRegion are set on request body, the values in the query parameter will be ignored.
         */
        post: operations["RecommendSecurityGroups"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recommendation/resources/specs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Recommend an appropriate VM specification for cloud migration
         * @description Recommend an appropriate VM specification for cloud migration
         *
         *     [Note] `desiredProvider` and `desiredRegion` are required.
         *     - `desiredProvider` and `desiredRegion` can set on the query parameter or the request body.
         *
         *     - If desiredProvider and desiredRegion are set on request body, the values in the query parameter will be ignored.
         *     - If `targetMachineId` is provided, only that specific machine will be processed.
         */
        post: operations["RecommendVmSpecs"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recommendation/resources/vNet": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Recommend an appropriate virtual network for cloud migration
         * @description Recommend an appropriate virtual network for cloud migration
         *
         *     [Note] `desiredProvider` and `desiredRegion` are required.
         *     - `desiredProvider` and `desiredRegion` can set on the query parameter or the request body.
         *
         *     - If desiredProvider and desiredRegion are set on request body, the values in the query parameter will be ignored.
         */
        post: operations["RecommendVNet"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/report/migration/ns/{nsId}/infra/{infraId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Generate migration report (with source-target correlation analysis)
         * @description Generate a comprehensive migration report comparing source infrastructure with target cloud VMs, including resource mappings, network/security analysis, cost summary, and recommendations in Markdown, HTML, or JSON format
         */
        post: operations["GenerateMigrationReport"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/report/migration/ns/{nsId}/k8sCluster/{clusterId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Generate K8s migration report (with worker consolidation & version analysis)
         * @description Generate a comprehensive Kubernetes migration report comparing on-premise nodes with target cloud managed K8s, including worker node group consolidation, sizing rationales, version differences, cost summary, and recommendations in Markdown, HTML, or JSON format
         */
        post: operations["GenerateK8sMigrationReport"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/request/{reqId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get request details
         * @description Retrieves the details of a specific API request tracked by Beetle, including correlated outbound CB-Tumblebug sub-requests.
         *
         *     [Note]
         *     - Request tracking is managed independently by Beetle using `reqId` (from `X-Request-Id`).
         *     - Outbound state-changing and recommendation calls to CB-Tumblebug are recorded in `subRequests[]` with `subReqId` (`{reqId}-{seq}`) and `tumblebugSource` (`cm-beetle:{reqId}`).
         *     - Use `brief=true` during high-frequency polling to omit large request/response bodies while still receiving `status`, `subRequestSummary`, and `subRequests`.
         *     - Set `withTumblebug=true` to enrich active (`Handling`) `subRequests[]` entries with live `upstreamStatus` and `upstreamProgress` from CB-Tumblebug `GET /request/{subReqId}`.
         *
         *     [Status Values]
         *     - Handling: Request is currently being processed
         *     - Success: Request completed successfully
         *     - Error: Request failed with an error
         *
         *     [Retry Information]
         *     - retry.retryable: Whether the failed request can be retried (present only for retriable errors)
         *     - retry.retryAfter: Suggested retry delay in seconds
         *     - retry.retryReason: Human-readable reason for retry requirement (e.g., "Rate Limit Exceeded")
         */
        get: operations["GetRequest"];
        put?: never;
        post?: never;
        /**
         * Delete a specific request's details
         * @description Deletes the tracking details of a specific API request from Beetle.
         *
         *     [Note]
         *     - This only removes the request tracking record from Beetle's memory.
         *     - It does NOT affect any data in Tumblebug or cancel any ongoing operations.
         */
        delete: operations["DeleteRequest"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/requests": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get all requests
         * @description Retrieves API requests tracked by Beetle sorted by `startTime` descending (newest first), with optional filters and payload projection.
         *
         *     [Note]
         *     - Request tracking is managed independently by Beetle.
         *     - Each entry includes `tumblebugSource` (`cm-beetle:{reqId}`) and `subRequestSummary` for cross-service correlation with CB-Tumblebug (`GET /tumblebug/requests?source=cm-beetle:{reqId}`).
         *
         *     [Status Values]
         *     - Handling: Request is currently being processed
         *     - Success: Request completed successfully
         *     - Error: Request failed with an error
         *
         *     [Retry Information]
         *     - retry.retryable: Whether the failed request can be retried (present only for retriable errors)
         *     - retry.retryAfter: Suggested retry delay in seconds
         *     - retry.retryReason: Human-readable reason for retry requirement (e.g., "Rate Limit Exceeded")
         */
        get: operations["GetAllRequests"];
        put?: never;
        post?: never;
        /**
         * Delete all requests' details
         * @description Deletes all API request tracking records from Beetle.
         *
         *     [Note]
         *     - This only clears Beetle's request tracking memory.
         *     - It does NOT affect any data in Tumblebug or cancel any ongoing operations.
         */
        delete: operations["DeleteAllRequests"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/summary/source": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Generate source infrastructure summary
         * @description Generate a comprehensive source infrastructure summary from on-premise data in multiple formats based on 'format' query parameter:
         *
         *     **Response Format by 'format' Parameter:**
         *     - `format=json`: Returns ApiResponse[SourceInfraSummary] with Content-Type: application/json
         *     - `format=md` (default): Returns markdown string with Content-Type: text/markdown; charset=utf-8
         *     - `format=html`: Returns HTML string with Content-Type: text/html; charset=utf-8
         *
         *     **Note:** API documentation shows JSON schema for reference, but actual default response is markdown format.
         *
         *     **Markdown example**: https://github.com/cloud-barista/cm-beetle/blob/main/cmd/test-cli/infra/testresult/beetle-summary-source.md
         *
         *     **Download Behavior:**
         *     - `download=false` (default): Content displayed inline (viewable in browser/Swagger UI)
         *     - `download=true`: Content downloaded as file (Content-Disposition: attachment)
         */
        post: operations["GenerateSourceInfraSummary"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/summary/source/dependencies": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Analyze source infrastructure node-to-node dependencies
         * @description Correlate each node's outboundPeers against known node IPs and listeningPorts to identify internal topology edges and external dependencies.
         */
        post: operations["AnalyzeSourceDependencies"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/summary/target/ns/{nsId}/infra/{infraId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Generate target infrastructure summary
         * @description Generate a comprehensive target infrastructure summary in multiple formats based on 'format' query parameter:
         *
         *     **Response Format by 'format' Parameter:**
         *     - `format=md` (default): Returns markdown string with Content-Type: text/markdown; charset=utf-8
         *     - `format=html`: Returns HTML string with Content-Type: text/html; charset=utf-8
         *     - `format=json`: Returns ApiResponse[TargetInfraSummary] with Content-Type: application/json
         *
         *     **Note:** API documentation shows JSON schema for reference, but actual default response is markdown format.
         *
         *     **Markdown example**: https://github.com/cloud-barista/cm-beetle/blob/main/cmd/test-cli/infra/testresult/beetle-summary-target-aws.md
         *
         *     **Download Behavior:**
         *     - `download=false` (default): Content displayed inline (viewable in browser/Swagger UI)
         *     - `download=true`: Content downloaded as file (Content-Disposition: attachment)
         */
        get: operations["GenerateTargetInfraSummary"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/summary/target/ns/{nsId}/k8sCluster/{clusterId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Generate target K8s infrastructure summary
         * @description Generate a comprehensive target K8s infrastructure summary in multiple formats based on 'format' query parameter:
         *
         *     **Response Format by 'format' Parameter:**
         *     - `format=md` (default): Returns markdown string with Content-Type: text/markdown; charset=utf-8
         *     - `format=html`: Returns HTML string with Content-Type: text/html; charset=utf-8
         *     - `format=json`: Returns ApiResponse[TargetK8sInfraSummary] with Content-Type: application/json
         *
         *     **Download Behavior:**
         *     - `download=false` (default): Content displayed inline (viewable in browser/Swagger UI)
         *     - `download=true`: Content downloaded as file (Content-Disposition: attachment)
         */
        get: operations["GenerateTargetK8sInfraSummary"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/test/auth": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Test authentication
         * @description Checks if the request is authenticated and returns the auth type
         */
        get: operations["TestAuth"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/test/streaming": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Test streaming response (JSON Lines)
         * @description Returns multiple JSON objects as newline-delimited JSON (JSON Lines format)
         */
        get: operations["TestStreamingResponse"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/test/tracing": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * @description Tests distributed tracing by calling Tumblebug's readyz endpoint.
         *
         *     [Note]
         *     - The 'traceparent' header (W3C Trace Context) is propagated to Tumblebug for distributed tracing.
         *     - The 'X-Request-Id' header is propagated for log correlation.
         *     - Use this API to verify that tracing works correctly between Beetle and Tumblebug.
         */
        get: operations["TestTracing"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/testing/issues": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List deduplicated 5W1H issue candidates
         * @description Lists deduplicated 5W1H issue drafts filtered by subsystem, category, triageStatus, csp, and limit.
         */
        get: operations["ListTestIssues"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/testing/issues/{fingerprint}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get a 5W1H test issue detail with linked failing cases
         * @description Retrieves a deduplicated 5W1H test issue by fingerprint along with all linked failing test cases.
         */
        get: operations["GetTestIssue"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * Update triage status and tracking metadata for a test issue
         * @description Updates triageStatus (draft, confirmed, filed, resolved, dismissed), externalIssueUrl, triageNote, or resolvedInVersion for a 5W1H issue.
         */
        patch: operations["UpdateTestIssueTriage"];
        trace?: never;
    };
    "/testing/runs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List recorded diversity test runs
         * @description Lists recorded test runs filtered by tier (`dry-run`, `live`), status (`running`, `completed`, `aborted`), and limit.
         */
        get: operations["ListTestRuns"];
        put?: never;
        /**
         * Record a diversity test run, its cases, and deduplicated 5W1H issue drafts
         * @description Persists a test run and its mutated cases into PostgreSQL, and upserts deduplicated 5W1H issue candidates by fingerprint.
         */
        post: operations["RecordTestRun"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/testing/runs/{runId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get a test run detail with its executed cases
         * @description Retrieves a recorded test run, all associated test cases, and pass/fail/skipped/orphan summary counts.
         */
        get: operations["GetTestRun"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/validation/ns/{nsId}/infra": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * (Preview) Validate a target infrastructure model before migration
         * @description Runs, without creating or modifying any resource, the same checks
         *     migration execution performs immediately before provisioning:
         *
         *     - **Naming & referential integrity**: names must be 3-63 alphanumeric/hyphen
         *     characters, and internal references must resolve within the submitted model
         *     (e.g. a NodeGroup's `securityGroupIds` must match a `name` in `targetSecurityGroupList`).
         *     - **Required fields**, which differ by `useExisting`:
         *     - `true`: each NodeGroup's `vNetId`, `sshKeyId`, `securityGroupIds` must be set.
         *     - `false`: `targetVNet.name`, `targetSshKey.name`, and each security group's `name` must be set.
         *     - **Resource name collision / availability** against Tumblebug, which also differs by `useExisting`:
         *     - `false`: the VNet/SSH key/security groups to be created must NOT already exist in the
         *     namespace (e.g. `targetVNet.name: "vnet-01"` fails if a VNet named `vnet-01` already exists).
         *     - `true`: an existing resource must be under the same CSP/region connection the NodeGroup
         *     requests (e.g. reusing a VNet provisioned under connection `aws-ap-northeast-2` while the
         *     NodeGroup's `connectionName` is `gcp-asia-northeast3` fails); a resource that doesn't exist
         *     yet must have enough data alongside it to create it instead (e.g. `targetVNet.cidrBlock`).
         *     - **VM spec/image compatibility** per NodeGroup: `specId`, `imageId`, and `connectionName` must
         *     be set, `connectionName` must be in `csp-region` format (e.g. `aws-ap-northeast-2`), and the
         *     resolved spec/image pair must be compatible for that CSP (e.g. an `x86_64` spec paired with
         *     an `arm64` image fails).
         *     - **Infra name collision**: `targetInfra.name` must not already exist in the namespace.
         *
         *     Always returns HTTP 200: the response body's `valid` field and
         *     `issues` list carry the outcome, since a failed check is a normal,
         *     successfully-answered result rather than a malformed request.
         *     400 is reserved for request body/parameter errors.
         *
         *     Because Tumblebug/CSP state can change afterward, a `valid: true`
         *     result is a best-effort snapshot, not a guarantee - the migration
         *     API re-runs this same validation immediately before provisioning.
         */
        post: operations["ValidateInfra"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/validation/ns/{nsId}/k8sCluster": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * (Preview) Validate a target Kubernetes infrastructure model before migration
         * @description Runs, without creating or modifying any resource, the same checks
         *     K8s migration execution performs immediately before provisioning:
         *
         *     - **Naming & referential integrity**: cluster and companion resource names
         *     - **Connection & provider metadata**: resolves CSP/region from connection
         *     - **K8s version compatibility**: verifies version is supported in target CSP/region
         *     - **Subnet count requirement**: verifies network meets CSP minimums (e.g. AWS >= 2)
         *     - **Node group constraints**: initial node group requirement and naming rules (e.g. Azure AKS <= 12 chars)
         *     - **Autoscaling sizing & root disk**: sizing bounds and CSP root disk minimums
         *     - **Worker spec viability**: enforces 2 vCPU / 4 GiB minimum and spec naming rules
         */
        post: operations["ValidateK8sInfra"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
};
export type webhooks = Record<string, never>;
export type components = {
    schemas: {
        "artifact.ArchivedArtifactRecord": {
            archivedAt?: string;
            archiveId?: string;
            artifactId?: string;
            category?: components["schemas"]["artifact.Category"];
            lineageSnapshot?: number[];
            maskedPayload?: number[];
            maskingVersion?: string;
            name?: string;
            schemaType?: string;
            schemaVersion?: string;
            stage?: components["schemas"]["artifact.Stage"];
        };
        "artifact.ArtifactRelation": {
            metadata?: number[];
            /** @example art-src-01 */
            parentId?: string;
            /**
             * @example derived_from
             * @enum {string}
             */
            relationType?: "derived_from" | "hosted_on" | "depends_on";
        };
        /** @enum {string} */
        "artifact.Category": "infra" | "software" | "data";
        "artifact.CreateReq": {
            /**
             * @example infra
             * @enum {unknown}
             */
            category: "infra" | "software" | "data";
            /** @example Extracted source infrastructure */
            description?: string;
            /** @example art-custom-01 */
            id?: string;
            lineage?: components["schemas"]["lineage.MigrationLineage"];
            /** @example ecommerce-source-infra */
            name: string;
            /** @example art-src-01 */
            parentId?: string;
            payload: number[];
            relations?: components["schemas"]["artifact.ArtifactRelation"][];
            /** @example OnpremInfra */
            schemaType?: string;
            /** @example sg-ecommerce-prod */
            sourceGroupId?: string;
            /**
             * @example source
             * @enum {unknown}
             */
            stage: "source" | "planning" | "target";
            /** @example 1.0.0 */
            version?: string;
        };
        "artifact.LineageEdge": {
            childId?: string;
            metadata?: number[];
            parentId?: string;
            relationType?: string;
        };
        "artifact.LineageGraph": {
            artifactId?: string;
            edges?: components["schemas"]["artifact.LineageEdge"][];
            groupArtifacts?: components["schemas"]["artifact.RawArtifact"][];
            lineage?: components["schemas"]["lineage.MigrationLineage"];
            nodes?: components["schemas"]["artifact.LineageNode"][];
            planningArtifact?: components["schemas"]["artifact.RawArtifact"];
            sourceArtifact?: components["schemas"]["artifact.RawArtifact"];
            sourceGroupId?: string;
            targetArtifact?: components["schemas"]["artifact.RawArtifact"];
        };
        "artifact.LineageNode": {
            category?: components["schemas"]["artifact.Category"];
            depth?: number;
            id?: string;
            name?: string;
            schemaType?: string;
            schemaVersion?: string;
            sourceGroupId?: string;
            stage?: components["schemas"]["artifact.Stage"];
        };
        "artifact.RawArtifact": {
            /**
             * @example infra
             * @enum {unknown}
             */
            category: "infra" | "software" | "data";
            conversionReport?: components["schemas"]["modelconv.ConversionReport"];
            /** @example 2026-10-23T12:00:00Z */
            createTime?: string;
            /** @example Refined migration artifact */
            description?: string;
            /** @example art-d0g535l40272926020g0 */
            id?: string;
            lineage?: components["schemas"]["lineage.MigrationLineage"];
            /** @example ecommerce-prod-plan */
            name: string;
            payload: number[];
            /** @example OnpremInfra */
            schemaType?: string;
            /** @example v0.1.18 */
            schemaVersion?: string;
            /**
             * @example planning
             * @enum {unknown}
             */
            stage: "source" | "planning" | "target";
            /** @example 2026-10-23T12:05:00Z */
            updateTime?: string;
            /** @example 1.0.0 */
            version?: string;
        };
        "artifact.RecordTestRunReq": {
            cases?: components["schemas"]["artifact.TestCase"][];
            issues?: components["schemas"]["artifact.TestIssue"][];
            run: components["schemas"]["artifact.TestRun"];
        };
        "artifact.RecordTestRunResp": {
            casesStored?: number;
            issuesUpserted?: number;
            runId?: string;
        };
        /** @enum {string} */
        "artifact.Stage": "source" | "planning" | "target";
        "artifact.TestCase": {
            /** @example case-001 */
            caseId: string;
            createdAt?: string;
            /** @example aws */
            csp: string;
            /** @example vertical */
            diversityAxis?: string;
            durationMs?: number;
            errorMessage?: string;
            inputArtifactId?: string;
            orphanCount?: number;
            outputArtifactId?: string;
            /** @example ap-northeast-2 */
            region: string;
            replayCommand?: string;
            /** @example 1791433816128745437 */
            requestId?: string;
            runId?: string;
            /**
             * @example fail
             * @enum {string}
             */
            status: "pass" | "fail" | "skipped";
            subrequestSummary?: number[];
            /** @example ap-northeast-2a */
            zone?: string;
        };
        "artifact.TestIssue": {
            affectedCsps?: string[];
            caseIds?: string[];
            /** @example code-bug */
            category: string;
            externalIssueUrl?: string;
            fingerprint: string;
            firstSeenAt?: string;
            issueMarkdown: string;
            lastSeenAt?: string;
            lastSeenVersion?: string;
            occurrenceCount?: number;
            reopenedCount?: number;
            resolvedInVersion?: string;
            /** @example cb-tumblebug */
            subsystem: string;
            title: string;
            triageNote?: string;
            /**
             * @example draft
             * @enum {string}
             */
            triageStatus?: "draft" | "confirmed" | "filed" | "resolved" | "dismissed";
        };
        "artifact.TestIssueDetail": {
            cases?: components["schemas"]["artifact.TestCase"][];
            issue?: components["schemas"]["artifact.TestIssue"];
        };
        "artifact.TestRun": {
            /** @example v0.6.7 */
            beetleVersion?: string;
            configSnapshot?: number[];
            finishedAt?: string;
            /** @example vertical,horizontal,random */
            modes?: string;
            /** @example run-20261209-1410 */
            runId: string;
            /** @example 20261209 */
            seed?: number;
            startedAt?: string;
            /**
             * @example completed
             * @enum {string}
             */
            status: "running" | "completed" | "aborted";
            /**
             * @example dry-run
             * @enum {string}
             */
            tier: "dry-run" | "live";
        };
        "artifact.TestRunCaseSummary": {
            fail?: number;
            orphans?: number;
            pass?: number;
            skipped?: number;
            total?: number;
        };
        "artifact.TestRunDetail": {
            cases?: components["schemas"]["artifact.TestCase"][];
            run?: components["schemas"]["artifact.TestRun"];
            summary?: components["schemas"]["artifact.TestRunCaseSummary"];
        };
        "artifact.UpdateReq": {
            /**
             * @example infra
             * @enum {unknown}
             */
            category?: "infra" | "software" | "data";
            /** @example Updated node spec */
            description?: string;
            lineage?: components["schemas"]["lineage.MigrationLineage"];
            /** @example ecommerce-plan-v2 */
            name?: string;
            parentId?: string;
            payload?: number[];
            relations?: components["schemas"]["artifact.ArtifactRelation"][];
            /** @example OnpremInfra */
            schemaType?: string;
            sourceGroupId?: string;
            /**
             * @example planning
             * @enum {unknown}
             */
            stage?: "source" | "planning" | "target";
            /** @example 1.1.0 */
            version?: string;
        };
        "artifact.UpdateTestIssueTriageReq": {
            externalIssueUrl?: string;
            resolvedInVersion?: string;
            triageNote?: string;
            /** @enum {string} */
            triageStatus: "draft" | "confirmed" | "filed" | "resolved" | "dismissed";
        };
        "cloudmodel.AvailabilityQuota": {
            /**
             * @description more instances of this type that fit
             * @example 320
             */
            fitCount?: number;
            /** @example 640 */
            limit?: number;
            /**
             * @description quota name as the CSP calls it
             * @example Running On-Demand Standard (A, C, D, H, I, M, R, T, Z) instances
             */
            name?: string;
            /**
             * @description what one instance of this type takes from the quota
             * @example 2
             */
            perInstance?: number;
            /**
             * @description region, or "zone <id>"
             * @example region
             */
            scope?: string;
            /** @example vCPU */
            unit?: string;
            /**
             * @description Used is omitted when the CSP did not report usage; FitCount then assumes nothing is in use
             * @example 0
             */
            used?: number;
        };
        /** @enum {string} */
        "cloudmodel.AvailabilityStatus": "Available" | "SoldOut" | "QuotaExceeded" | "Unsupported" | "Unverified";
        "cloudmodel.CloudProperty": {
            /** @example aws */
            csp?: string;
            /** @example ap-northeast-2 */
            region?: string;
        };
        /** @enum {string} */
        "cloudmodel.CommandExecutionStatus": "Queued" | "Handling" | "Completed" | "CompletedWithError" | "Failed" | "Timeout" | "Cancelled" | "Interrupted";
        "cloudmodel.CommandStatusInfo": {
            /**
             * @description CommandExecuted is the actual SSH command executed on the Node (may be adjusted)
             * @example ls -la
             */
            commandExecuted?: string;
            /**
             * @description CommandRequested is the original command as requested by the user
             * @example ls -la
             */
            commandRequested?: string;
            /**
             * @description CompletedTime is when the command execution completed (success or failure)
             * @example 2024-01-15 10:30:05
             */
            completedTime?: string;
            /**
             * @description ElapsedTime is the duration of command execution in seconds
             * @example 120
             */
            elapsedTime?: number;
            /**
             * @description ErrorMessage contains error details if the execution failed
             * @example SSH connection failed
             */
            errorMessage?: string;
            /**
             * @description Index is sequential identifier for this command execution (1, 2, 3, ...)
             * @example 1
             */
            index?: number;
            /**
             * @description LastOccurredTime is when the most recent repeat of this outcome happened.
             *     Only set once RepeatCount is greater than 0; StartedTime/CompletedTime keep
             *     referring to the first occurrence.
             * @example 2024-01-15T10:35:00Z
             */
            lastOccurredTime?: string;
            /**
             * @description RepeatCount is the number of times this exact command produced this exact
             *     outcome (same CommandRequested, Status, ResultSummary, and ErrorMessage) on
             *     consecutive attempts. Absent/0 means it has not repeated. Repeats are merged
             *     into a single record instead of appended, so retry storms (e.g. a failing
             *     install script retried repeatedly) do not grow this VM's history unbounded.
             * @example 3
             */
            repeatCount?: number;
            /**
             * @description ResultSummary provides a brief summary of the execution result
             * @example Command executed successfully
             */
            resultSummary?: string;
            /**
             * @description StartedTime is when the command execution started
             * @example 2024-01-15 10:30:00
             */
            startedTime?: string;
            /**
             * @description Status represents the current status of the command execution
             * @example Completed
             */
            status?: components["schemas"]["cloudmodel.CommandExecutionStatus"];
            /**
             * @description Stderr contains the standard error from command execution (truncated for history)
             * @example
             */
            stderr?: string;
            /**
             * @description Stdout contains the standard output from command execution (truncated for history)
             * @example total 8
             *     drwxr-xr-x 2 user user 4096 Jan 15 10:30 .
             */
            stdout?: string;
            /**
             * @description XRequestId is the request ID from X-Request-ID header when the command was executed
             * @example req-12345678-abcd-1234-efgh-123456789012
             */
            xRequestId?: string;
        };
        "cloudmodel.Condition": {
            lastTransitionTime?: string;
            message?: string;
            reason?: string;
            status?: string;
            type?: string;
        };
        "cloudmodel.ConnConfig": {
            configName?: string;
            credentialHolder?: string;
            credentialName?: string;
            driverName?: string;
            providerName?: string;
            regionDetail?: components["schemas"]["cloudmodel.RegionDetail"];
            regionRepresentative?: boolean;
            regionZoneInfo?: components["schemas"]["cloudmodel.RegionZoneInfo"];
            regionZoneInfoName?: string;
            verified?: boolean;
            /** @description VerifiedMessage explains why verification failed (empty when verified) */
            verifiedMessage?: string;
        };
        "cloudmodel.CreateNodeGroupDynamicReq": {
            /**
             * @description if ConnectionName is given, the Node tries to use associated credential.
             *     if not, it will use predefined ConnectionName in Spec objects
             * @example aws-ap-northeast-2
             */
            connectionName?: string;
            /** @example Created via CB-Tumblebug */
            description?: string;
            /**
             * @description DistributeSubnets, when true, spreads this NodeGroup's VMs across the VNet's subnets
             *     (round-robin), which spreads them across availability zones for multi-zone VNets.
             *     Best-effort: subnets whose zone lacks the requested spec are excluded so VMs consolidate
             *     to zones that have it. Ignored when Zone is set (that pins a single subnet) or when the
             *     VNet has a single subnet. Default false (all VMs land in the first subnet).
             * @example false
             */
            distributeSubnets?: boolean;
            /**
             * @description ImageId is field for id of a image in common namespace
             * @example ami-01f71f215b23ba262
             */
            imageId: string;
            /** @description InitScript overrides the Infra-level init script for this NodeGroup */
            initScript?: components["schemas"]["cloudmodel.InitScriptReq"];
            /**
             * @description Label is for describing the object by keywords
             * @example {
             *       "\"env\"": "\"test\"}",
             *       "{\"role\"": "\"worker\""
             *     }
             */
            label?: {
                [key: string]: string;
            };
            /**
             * @description NodeGroup name, actual Node name will be generated with -N postfix.
             * @example g1
             */
            name?: string;
            /**
             * @description NodeGroupSize is the number of Nodes to create in this NodeGroup. If > 0, nodeGroup will be generated. Default is 1.
             * @example 3
             */
            nodeGroupSize?: number;
            /**
             * @description Root disk size in GB. 0 = use CSP default.
             * @example 50
             */
            rootDiskSize?: number;
            /**
             * @description "", "default", "TYPE1", AWS: ["standard", "gp2", "gp3"], Azure: ["PremiumSSD", "StandardSSD", "StandardHDD"], GCP: ["pd-standard", "pd-balanced", "pd-ssd", "pd-extreme"], ALIBABA: ["cloud_efficiency", "cloud", "cloud_essd"], TENCENT: ["CLOUD_PREMIUM", "CLOUD_SSD"]
             * @default default
             * @example gp3
             */
            rootDiskType: string;
            /**
             * @description SgTemplateId overrides the Infra-level SgTemplateId for this NodeGroup.
             *     If empty, inherits the SgTemplateId from the parent InfraDynamicReq.
             * @example
             */
            sgTemplateId?: string;
            /**
             * @description SpecId is field for id of a spec in common namespace
             * @example aws+ap-northeast-2+t3.nano
             */
            specId: string;
            /**
             * @description VNetTemplateId overrides the Infra-level VNetTemplateId for this NodeGroup.
             *     If empty, inherits the VNetTemplateId from the parent InfraDynamicReq.
             * @example
             */
            vNetTemplateId?: string;
            /**
             * @description Zone is an optional field to specify the availability zone for Node placement.
             *     If specified, subnet will be created in this zone for resources like GPU Nodes
             *     that may only be available in specific zones. If empty, auto-selection applies.
             * @example ap-northeast-2a
             */
            zone?: string;
        };
        "cloudmodel.CreateNodeGroupReq": {
            /** @example testcloud01-seoul */
            connectionName: string;
            /**
             * @description CspImageName is the CSP-side image identifier pre-resolved by EnsureImageAvailable
             *     at nodegroup level (Alibaba/Azure latest-version resolution included). When non-empty
             *     and the image is not a custom image, CreateNode skips the redundant per-VM GetImage
             *     DB call, significantly reducing concurrent DB load during large infra creation.
             *     Custom images always go through the full GetImage path (this field stays empty for them).
             */
            cspImageName?: string;
            /**
             * @description CspResourceId is resource identifier managed by CSP (required for option=register)
             * @example i-014fa6ede6ada0b2c
             */
            cspResourceId?: string;
            dataDiskIds?: string[];
            /** @example Description */
            description?: string;
            /** @description ImageType        string   `json:"imageType"` */
            imageId: string;
            initScript?: components["schemas"]["cloudmodel.InitScriptReq"];
            /** @description Label is for describing the object by keywords */
            label?: {
                [key: string]: string;
            };
            /**
             * @description NodeGroup name of Nodes. Actual Node name will be generated with -N postfix.
             * @example g1-1
             */
            name: string;
            /**
             * @description NodeGroupSize is the number of Nodes to create in this NodeGroup. If > 0, nodeGroup will be generated.
             * @example 3
             */
            nodeGroupSize?: number;
            nodeUserName?: string;
            nodeUserPassword?: string;
            /**
             * @description Root disk size in GB. 0 = use CSP default.
             * @example 50
             */
            rootDiskSize?: number;
            /**
             * @description "", "default", "TYPE1", AWS: ["standard", "gp2", "gp3"], Azure: ["PremiumSSD", "StandardSSD", "StandardHDD"], GCP: ["pd-standard", "pd-balanced", "pd-ssd", "pd-extreme"], ALIBABA: ["cloud_efficiency", "cloud", "cloud_ssd"], TENCENT: ["CLOUD_PREMIUM", "CLOUD_SSD"]
             * @example default, TYPE1, ...
             */
            rootDiskType?: string;
            securityGroupIds: string[];
            specId: string;
            sshKeyId: string;
            subnetId: string;
            /**
             * @description SubnetIds, when non-empty, spreads this NodeGroup's VMs across these subnets
             *     (round-robin by VM index). SubnetId above is the primary/fallback (first subnet).
             *     Populated by dynamic provisioning when DistributeSubnets is requested; empty means
             *     all VMs use the single SubnetId (default behavior).
             */
            subnetIds?: string[];
            vNetId: string;
        };
        "cloudmodel.DataDiskInfo": {
            /**
             * @example [
             *       "/ns/default/infra/infra01/node/aws-ap-southeast-1-1"
             *     ]
             */
            associatedObjectList?: string[];
            conditions?: components["schemas"]["cloudmodel.Condition"][];
            connectionConfig?: components["schemas"]["cloudmodel.ConnConfig"];
            /** @example aws-ap-southeast-1 */
            connectionName?: string;
            /** @example 2022-10-12T05:09:51.05Z */
            createdTime?: string;
            /** @example csp-06eb41e14121c550a */
            cspResourceId?: string;
            /** @example we12fawefadf1221edcf */
            cspResourceName?: string;
            deletionRequestedAt?: string;
            /** @example Available */
            description?: string;
            /** @example 77 */
            diskSize?: number;
            /** @example standard */
            diskType?: string;
            /** @example aws-ap-southeast-1 */
            id?: string;
            isAutoGenerated?: boolean;
            keyValueList?: components["schemas"]["cloudmodel.KeyValue"][];
            /** @example aws-ap-southeast-1 */
            name?: string;
            resourceType?: string;
            /** @example Available */
            status?: components["schemas"]["cloudmodel.DiskStatus"];
            /** @example Managed by CB-Tumblebug */
            systemLabel?: string;
            /** @example Failed because ... */
            systemMessage?: string;
            /** @example wef12awefadf1221edcf */
            uid?: string;
            /** @example ap-northeast-2a */
            zone?: string;
        };
        "cloudmodel.DataDiskNodeReq": {
            description?: string;
            /** @example 77 */
            diskSize: number;
            /** @example default */
            diskType?: string;
            /** @example aws-ap-southeast-1-datadisk */
            name: string;
            /** @example ap-northeast-2a */
            zone?: string;
        };
        "cloudmodel.DataDiskReq": {
            /** @example aws-ap-southeast-1 */
            connectionName: string;
            cspResourceId?: string;
            description?: string;
            /** @example 77 */
            diskSize: number;
            /** @example default */
            diskType?: string;
            /** @example aws-ap-southeast-1-datadisk */
            name: string;
            /** @example ap-northeast-2a */
            zone?: string;
        };
        "cloudmodel.DataDiskUpsizeReq": {
            description?: string;
            diskSize: number;
        };
        /** @enum {string} */
        "cloudmodel.DiskStatus": "Creating" | "Available" | "Attached" | "Deleting" | "Error" | "Failed";
        "cloudmodel.FirewallRuleReq": {
            /**
             * @description CIDR is the allowed IP range (e.g. 0.0.0.0/0, 10.0.0/8)
             * @example 0.0.0.0/0
             */
            CIDR?: string;
            /**
             * @description Direction is the direction of the rule (inbound or outbound)
             * @example inbound
             * @enum {string}
             */
            Direction: "inbound" | "outbound";
            /**
             * @description Ports is to get multiple ports or port ranges as a string (e.g. "22,900-1000,2000-3000")
             *     This allows flexibility in specifying single ports or ranges in a comma-separated format.
             *     This field is used to handle both single ports and port ranges in a unified way.
             *     It can accept a single port (e.g. "22"), a range (e.g. "900-1000"), or multiple ports/ranges (e.g. "22,900-1000,2000-3000").
             * @example 22,900-1000,2000-3000
             */
            Ports?: string;
            /**
             * @description Protocol is the protocol type for the rule (TCP, UDP, ICMP). Don't use ALL here.
             * @example TCP
             * @enum {string}
             */
            Protocol: "TCP" | "UDP" | "ICMP";
        };
        "cloudmodel.IdList": {
            idList?: string[];
        };
        "cloudmodel.ImageInfo": {
            /** @description CommandHistory stores the status and history of remote commands executed on this VM */
            commandHistory?: components["schemas"]["cloudmodel.ImageSourceCommandHistory"][];
            connectionName?: string;
            creationDate?: string;
            /**
             * @description CspImageId is resource identifier managed by CSP
             * @example ami-0d399fba46a30a310
             */
            cspImageId?: string;
            /** @example csp-06eb41e14121c550a */
            cspImageName?: string;
            /**
             * @description DeletionRequestedAt (RFC3339) marks a deletion tombstone (customImage only):
             *     non-empty means the row is kept until CSP-side removal is confirmed
             */
            deletionRequestedAt?: string;
            description?: string;
            details?: components["schemas"]["cloudmodel.KeyValue"][];
            fetchedTime?: string;
            /** @example aws-ap-southeast-1 */
            id?: string;
            /**
             * @description Available, Deprecated, NA
             * @example Available
             */
            imageStatus?: components["schemas"]["cloudmodel.ImageStatus"];
            /** @description vm|k8s|kubernetes|container, etc. */
            infraType?: string;
            /** @default false */
            isBasicGpuImage: boolean;
            /** @default false */
            isBasicImage: boolean;
            /** @default false */
            isGPUImage: boolean;
            /** @default false */
            isKubernetesImage: boolean;
            /** @example aws-ap-southeast-1 */
            name?: string;
            /**
             * @description Composite primary key
             * @example default
             */
            namespace?: string;
            /**
             * @description arm64, x86_64 etc.
             * @example x86_64
             */
            osArchitecture?: components["schemas"]["cloudmodel.OSArchitecture"];
            /**
             * @description 10, 50, 100 etc.
             * @example 50
             */
            osDiskSizeGB?: number;
            /**
             * @description ebs, HDD, etc.
             * @example HDD
             */
            osDiskType?: string;
            /**
             * @description Ubuntu 22.04~, CentOS 8 etc.
             * @example Ubuntu 22.04~
             */
            osDistribution?: string;
            /**
             * @description Linux/UNIX, Windows, NA
             * @example Linux/UNIX
             */
            osPlatform?: components["schemas"]["cloudmodel.OSPlatform"];
            /** @example ubuntu 22.04 */
            osType?: string;
            providerName?: string;
            /** @description Array field for supporting multiple regions */
            regionList?: string[];
            /** @description ResourceType is the type of the resource */
            resourceType?: string;
            /**
             * @description SourceCspImageName is the name of the source CSP image from which this image was created
             * @example csp-06eb41e14121c550a
             */
            sourceCspImageName?: string;
            /**
             * @description SourceNodeUid is the UID of the source Node from which this image was created
             * @example wef12awefadf1221edcf
             */
            sourceNodeUid?: string;
            /** @example Managed by CB-Tumblebug */
            systemLabel?: string;
            systemMessage?: string;
            /** @example wef12awefadf1221edcf */
            uid?: string;
        };
        "cloudmodel.ImageSourceCommandHistory": {
            /**
             * @description CommandExecuted is the actual SSH command executed on the VM (may be adjusted)
             * @example ls -la
             */
            commandExecuted?: string;
            /**
             * @description Index is sequential identifier for this command execution (1, 2, 3, ...)
             * @example 1
             */
            index?: number;
        };
        /** @enum {string} */
        "cloudmodel.ImageStatus": "Creating" | "Available" | "Failed" | "Unavailable" | "Deleting" | "Deprecated" | "NA";
        "cloudmodel.ImageSummary": {
            /** @example ami-0123456789abcdef0 */
            cspImageName?: string;
            /** @example x86_64 */
            osArchitecture?: components["schemas"]["cloudmodel.OSArchitecture"];
            /** @example Ubuntu 22.04 */
            osDistribution?: string;
            /** @example ubuntu 22.04 */
            osType?: string;
            /** @example image */
            resourceType?: string;
        };
        "cloudmodel.InfraClusterInfo": {
            /** @description ConnectionNames are unique connection names included in this cluster. */
            connectionNames?: string[];
            /** @description Id is a deterministic cluster identifier generated from grouping attributes. */
            id?: string;
            /** @description InfraId is the parent Infra ID. */
            infraId?: string;
            /** @description Name is a human-readable cluster name. Currently same as Id. */
            name?: string;
            /** @description NodeCount is the number of Nodes in this cluster. */
            nodeCount?: number;
            /** @description NodeGroupCount is the number of NodeGroups in this cluster. */
            nodeGroupCount?: number;
            /** @description NodeGroupIds are NodeGroups that belong to this implicit cluster. */
            nodeGroupIds?: string[];
            /** @description NodeIds are Nodes that belong to this implicit cluster. */
            nodeIds?: string[];
            /** @description ProviderNames are unique CSP providers included in this cluster. */
            providerNames?: string[];
            /** @description RegionNames are unique regions included in this cluster. */
            regionNames?: string[];
            /** @description RepresentativeNodeGroupId is a representative NodeGroup ID for quick inspection. */
            representativeNodeGroupId?: string;
            /** @description RepresentativeNodeId is a representative Node ID for quick inspection. */
            representativeNodeId?: string;
            /** @description VNetId is the shared VNet boundary used for implicit clustering. */
            vNetId?: string;
        };
        "cloudmodel.InfraCreationErrors": {
            /** @description FailedNodeCount is the number of Nodes that failed to be created */
            failedNodeCount?: number;
            /** @description FailureHandlingStrategy indicates how failures were handled */
            failureHandlingStrategy?: string;
            /** @description NodeCreationErrors contains errors from actual Node creation phase */
            nodeCreationErrors?: components["schemas"]["cloudmodel.NodeCreationError"][];
            /** @description NodeObjectCreationErrors contains errors from Node object creation phase */
            nodeObjectCreationErrors?: components["schemas"]["cloudmodel.NodeCreationError"][];
            /** @description SuccessfulNodeCount is the number of Nodes that were successfully created */
            successfulNodeCount?: number;
            /** @description TotalNodeCount is the total number of Nodes that were supposed to be created */
            totalNodeCount?: number;
        };
        "cloudmodel.InfraDynamicReq": {
            /** @example Made in CB-TB */
            description?: string;
            /** @description InitScript is the default init script for all NodeGroups (overridable per NodeGroup) */
            initScript?: components["schemas"]["cloudmodel.InitScriptReq"];
            /** @description Label is for describing the object by keywords */
            label?: {
                [key: string]: string;
            };
            /** @example infra01 */
            name: string;
            /**
             * @description NodeGroups is array of Node requests for multi-cloud infrastructure
             *     Example: Multiple Node groups across different CSPs
             *     [
             *       {
             *         "name": "aws-group",
             *         "nodeGroupSize": "3",
             *         "specId": "aws+ap-northeast-2+t3.nano",
             *         "imageId": "ami-01f71f215b23ba262",
             *         "rootDiskSize": "50",
             *         "label": {"role": "worker", "csp": "aws"}
             *       },
             *       {
             *         "name": "azure-group",
             *         "nodeGroupSize": "2",
             *         "specId": "azure+koreasouth+standard_b1s",
             *         "imageId": "Canonical:0001-com-ubuntu-server-jammy:22_04-lts:22.04.202505210",
             *         "rootDiskSize": "50",
             *         "label": {"role": "head", "csp": "azure"}
             *       },
             *       {
             *         "name": "gcp-group",
             *         "nodeGroupSize": "1",
             *         "specId": "gcp+asia-northeast3+g1-small",
             *         "imageId": "https://www.googleapis.com/compute/v1/projects/ubuntu-os-cloud/global/images/ubuntu-2204-jammy-v20250712",
             *         "rootDiskSize": "50",
             *         "label": {"role": "test", "csp": "gcp"}
             *       }
             *     ]
             */
            nodeGroups: components["schemas"]["cloudmodel.CreateNodeGroupDynamicReq"][];
            /**
             * @description PolicyOnPartialFailure determines how to handle Node creation failures
             *     - "continue": Continue with partial Infra creation (default)
             *     - "rollback": Cleanup entire Infra when any Node fails
             *     - "refine": Mark failed Nodes for refinement
             * @default continue
             * @example continue
             * @enum {string}
             */
            policyOnPartialFailure: "continue" | "rollback" | "refine";
            /**
             * @description PostScript is the post-deployment script that bootstraps the Nodes once they are up.
             *     Its phases run sequentially; each may target a nodeGroupId, nodeId, or labelSelector.
             */
            postScript?: components["schemas"]["cloudmodel.PostScriptReq"];
            /**
             * @description SgTemplateId specifies the SecurityGroup template ID (from system namespace) to use
             *     when auto-creating shared SecurityGroup resources. Propagates to all NodeGroups unless
             *     overridden at the NodeGroup level. If empty, the default all-open behavior is used.
             * @example sg-default
             */
            sgTemplateId?: string;
            /**
             * @description SystemLabel is for describing the infra in a keyword (any string can be used) for special System purpose
             * @example
             */
            systemLabel?: string;
            /**
             * @description VNetTemplateId specifies the vNet template ID (from system namespace) to use when
             *     auto-creating shared vNet resources. Propagates to all NodeGroups unless overridden
             *     at the NodeGroup level. If empty, the default hard-coded CIDR behavior is used.
             * @example vnet-default
             */
            vNetTemplateId?: string;
        };
        "cloudmodel.InfraInfo": {
            /** @description Cluster is the list of implicit clusters synthesized at query-time from Nodes. */
            cluster?: components["schemas"]["cloudmodel.InfraClusterInfo"][];
            /**
             * @description ConfigureCloudAdaptiveNetwork is an option to configure Cloud Adaptive Network (CLADNet) ([yes/no] default:yes)
             * @default no
             * @example yes
             * @enum {string}
             */
            configureCloudAdaptiveNetwork: "yes" | "no";
            /** @description CreationErrors contains information about Node creation failures (if any) */
            creationErrors?: components["schemas"]["cloudmodel.InfraCreationErrors"];
            description?: string;
            /**
             * @description Id is unique identifier for the object
             * @example aws-ap-southeast-1
             */
            id?: string;
            /** @description Label is for describing the object by keywords */
            label?: {
                [key: string]: string;
            };
            /**
             * @description Name is human-readable string to represent the object
             * @example aws-ap-southeast-1
             */
            name?: string;
            /** @description List of IDs for new nodes. Return IDs if the nodes are newly added. This field should be used for return body only. */
            newNodeList?: string[];
            node?: components["schemas"]["cloudmodel.NodeInfo"][];
            placementAlgo?: string;
            /** @description PostScript echoes the requested post-deployment script */
            postScript?: components["schemas"]["cloudmodel.PostScriptReq"];
            /**
             * @description PostScriptRequestId is the streaming/tracking key of the post-deployment run
             *     (always set when a post-deployment script was requested, in both modes)
             * @example ps-infra01-1a2b3c
             */
            postScriptRequestId?: string;
            /** @description PostScriptResults holds per-phase outcomes */
            postScriptResults?: components["schemas"]["cloudmodel.PostScriptPhaseResult"][];
            /**
             * @description PostScriptStatus summarizes the post-deployment script outcome.
             *     "Running" means execution is still in progress (async mode): stream it with
             *     GET /ns/{nsId}/stream/cmd/infra/{infraId}?xRequestId={postScriptRequestId}
             *     or poll this object until the status becomes terminal.
             * @example Completed
             */
            postScriptStatus?: components["schemas"]["cloudmodel.PostScriptStatus"];
            /** @description ResourceType is the type of the resource */
            resourceType?: string;
            status?: string;
            statusCount?: components["schemas"]["cloudmodel.StatusCountInfo"];
            /**
             * @description SystemLabel is for describing the infra in a keyword (any string can be used) for special System purpose
             * @example Managed by CB-Tumblebug
             */
            systemLabel?: string;
            /** @description Latest system message such as error message */
            systemMessage?: string[];
            targetAction?: string;
            targetStatus?: string;
            /**
             * @description Uid is universally unique identifier for the object, used for labelSelector
             * @example wef12awefadf1221edcf
             */
            uid?: string;
        };
        "cloudmodel.InfraInfoList": {
            infra?: components["schemas"]["cloudmodel.InfraInfo"][];
        };
        "cloudmodel.InfraReq": {
            /** @example Made in CB-TB */
            description?: string;
            /** @description Label is for describing the object by keywords */
            label?: {
                [key: string]: string;
            };
            /** @example infra01 */
            name: string;
            nodeGroups: components["schemas"]["cloudmodel.CreateNodeGroupReq"][];
            placementAlgo?: string;
            /**
             * @description PolicyOnPartialFailure determines how to handle Node creation failures
             *     - "continue": Continue with partial Infra creation (default)
             *     - "rollback": Cleanup entire Infra when any Node fails
             *     - "refine": Mark failed Nodes for refinement
             * @default continue
             * @example continue
             * @enum {string}
             */
            policyOnPartialFailure: "continue" | "rollback" | "refine";
            /** @description PostScript is the post-deployment script that bootstraps the Nodes once they are up */
            postScript?: components["schemas"]["cloudmodel.PostScriptReq"];
            /**
             * @description SystemLabel is for describing the infra in a keyword (any string can be used) for special System purpose
             * @example
             */
            systemLabel?: string;
        };
        "cloudmodel.InfraSshCmdResultForAPI": {
            results?: components["schemas"]["cloudmodel.SshCmdResultForAPI"][];
        };
        "cloudmodel.InitScriptReq": {
            /**
             * @example {
             *       "ROLE": "worker"
             *     }
             */
            env?: {
                [key: string]: string;
            };
            /**
             * @description FromTemplateId records the template the steps were copied from (set by CB-Tumblebug)
             * @example initscript-nginx
             */
            fromTemplateId?: string;
            /**
             * @description Implicit is set by CB-Tumblebug when the request had no initScript; a rendering failure then
             *     falls back to the CB-Spider default user data instead of failing the Node
             */
            implicit?: boolean;
            /**
             * @default default
             * @example default
             * @enum {string}
             */
            mode: "default" | "custom" | "none";
            /**
             * @description Notify false stops the Node from reporting its result to the notifier (default: report when one is registered)
             * @example true
             */
            notify?: boolean;
            /**
             * @example #!/bin/bash
             *     apt-get install -y -qq jq
             */
            script?: string;
            scripts?: components["schemas"]["cloudmodel.InitScriptStep"][];
            /** @example initscript-nginx */
            templateId?: string;
            /**
             * @default cb-user
             * @example cb-user
             */
            userName: string;
        };
        "cloudmodel.InitScriptStep": {
            /**
             * @description ContinueOnError keeps running the next steps when this one fails; the Node then reports ok with a note
             * @example false
             */
            continueOnError?: boolean;
            /**
             * @description LabelSelector runs the step only on Nodes whose labels match (e.g. "role=gpu"); empty runs everywhere
             * @example role=gpu
             */
            labelSelector?: string;
            /** @example install-agent */
            name?: string;
            /**
             * @example #!/bin/bash
             *     apt-get install -y -qq jq
             */
            script?: string;
            /**
             * @description TimeoutSec stops the step after this many seconds (0: no limit); a timeout counts as a failure
             * @example 600
             */
            timeoutSec?: number;
        };
        "cloudmodel.K8sClusterReq": {
            /**
             * @description Namespace      string `json:"namespace" validate:"required" example:"default"`
             * @example alibaba-ap-northeast-2
             */
            connectionName: string;
            /**
             * @description Fields for "Register existing K8sCluster" feature
             *     @description CspResourceId is required to register a k8s cluster from CSP (option=register)
             * @example required when option is register
             */
            cspResourceId?: string;
            /** @example My K8sCluster */
            description?: string;
            /** @description (3) NodeGroupInfo List */
            k8sNodeGroupList?: components["schemas"]["cloudmodel.K8sNodeGroupReq"][];
            /** @description Label is for describing the object by keywords */
            label?: {
                [key: string]: string;
            };
            /**
             * @description (1) K8sCluster Info
             * @example k8scluster01
             */
            name: string;
            /**
             * @example [
             *       "sg-01"
             *     ]
             */
            securityGroupIds: string[];
            /**
             * @description Storage (optional) prepares abstract storage types after the cluster becomes Active.
             *     A storage preparation failure does not fail the cluster creation.
             */
            storage?: components["schemas"]["cloudmodel.K8sClusterStorageReq"];
            /**
             * @example [
             *       "subnet-01"
             *     ]
             */
            subnetIds: string[];
            /**
             * @description SystemLabel is for describing the k8scluster in a keyword (any string can be used) for special System purpose
             * @example
             */
            systemLabel?: string;
            /** @example 1.30.1-aliyun.1 */
            version?: string;
            /**
             * @description (2) Network Info
             * @example vpc-01
             */
            vNetId: string;
        };
        "cloudmodel.K8sClusterStorageReq": {
            /**
             * @description StorageTypes to prepare. Empty means ["ssd-general"].
             * @example [
             *       "ssd-general"
             *     ]
             */
            storageTypes?: string[];
        };
        "cloudmodel.K8sNodeGroupReq": {
            /** @example Description */
            description?: string;
            /** @example 1 */
            desiredNodeSize?: number;
            /** @example image-01 */
            imageId?: string;
            /** @description Label is for describing the object by keywords */
            label?: {
                [key: string]: string;
            };
            /** @example 3 */
            maxNodeSize?: number;
            /** @example 1 */
            minNodeSize?: number;
            /** @example k8sng01 */
            name?: string;
            /**
             * @description autoscale config.
             * @example true
             */
            onAutoScaling?: string;
            /**
             * @description Root disk size in GB. 0 = use CSP default.
             * @example 40
             */
            rootDiskSize?: number;
            /**
             * @description "", "default", "TYPE1", AWS: ["standard", "gp2", "gp3"], Azure: ["PremiumSSD", "StandardSSD", "StandardHDD"], GCP: ["pd-standard", "pd-balanced", "pd-ssd", "pd-extreme"], ALIBABA: ["cloud_efficiency", "cloud", "cloud_essd"], TENCENT: ["CLOUD_PREMIUM", "CLOUD_SSD"]
             * @example cloud_essd
             */
            rootDiskType?: string;
            /** @example spec-01 */
            specId?: string;
            /** @example sshkey-01 */
            sshKeyId?: string;
        };
        "cloudmodel.KeyValue": {
            key?: string;
            value?: string;
        };
        "cloudmodel.Location": {
            display?: string;
            latitude?: number;
            longitude?: number;
        };
        "cloudmodel.MigratedNlbResult": {
            description?: string;
            nlbList?: components["schemas"]["cloudmodel.NLBInfo"][];
            /** @description "created" | "partial" | "failed" */
            status?: string;
        };
        "cloudmodel.NLBHealthCheckerInfo": {
            interval?: number;
            keyValueList?: components["schemas"]["cloudmodel.KeyValue"][];
            port?: string;
            protocol?: string;
            threshold?: number;
            timeout?: number;
        };
        "cloudmodel.NlbHealthCheckerReq": {
            /** @description Health check interval in seconds */
            interval?: number;
            /** @description Unhealthy threshold count */
            threshold?: number;
            /** @description Health check timeout in seconds */
            timeout?: number;
        };
        "cloudmodel.NLBInfo": {
            associatedObjectList?: string[];
            connectionConfig?: components["schemas"]["cloudmodel.ConnConfig"];
            connectionName?: string;
            createdTime?: string;
            cspResourceId?: string;
            cspResourceName?: string;
            /**
             * @description DeletionRequestedAt (RFC3339) marks a deletion tombstone: non-empty means the
             *     record is kept until CSP-side removal is confirmed
             */
            deletionRequestedAt?: string;
            description?: string;
            healthChecker?: components["schemas"]["cloudmodel.NLBHealthCheckerInfo"];
            id?: string;
            isAutoGenerated?: boolean;
            keyValueList?: components["schemas"]["cloudmodel.KeyValue"][];
            listener?: components["schemas"]["cloudmodel.NLBListenerInfo"];
            location?: components["schemas"]["cloudmodel.Location"];
            name?: string;
            resourceType?: string;
            scope?: string;
            status?: string;
            systemLabel?: string;
            systemMessage?: string;
            targetGroup?: components["schemas"]["cloudmodel.NLBTargetGroupInfo"];
            type?: string;
            uid?: string;
        };
        "cloudmodel.NLBListenerInfo": {
            dnsName?: string;
            ip?: string;
            keyValueList?: components["schemas"]["cloudmodel.KeyValue"][];
            port?: string;
            protocol?: string;
        };
        "cloudmodel.NlbListenerReq": {
            /** @description "1"–"65535" */
            port?: string;
            /** @description TCP | UDP */
            protocol?: string;
        };
        "cloudmodel.NlbReq": {
            cspResourceId?: string;
            description?: string;
            healthChecker?: components["schemas"]["cloudmodel.NlbHealthCheckerReq"];
            listener?: components["schemas"]["cloudmodel.NlbListenerReq"];
            /** @description REGION | GLOBAL */
            scope?: string;
            targetGroup?: components["schemas"]["cloudmodel.NlbTargetGroupReq"];
            /** @description PUBLIC | INTERNAL */
            type?: string;
        };
        "cloudmodel.NLBTargetGroupInfo": {
            keyValueList?: components["schemas"]["cloudmodel.KeyValue"][];
            nodeGroupId?: string;
            nodes?: string[];
            port?: string;
            protocol?: string;
        };
        "cloudmodel.NlbTargetGroupReq": {
            /** @description NodeGroup ID in the target Infra */
            nodeGroupId?: string;
            /** @description Backend port */
            port?: string;
            /** @description TCP | HTTP | HTTPS */
            protocol?: string;
        };
        "cloudmodel.NodeCreationError": {
            /** @description Error is the error message */
            error?: string;
            /** @description NodeName is the name of the Node that failed */
            nodeName?: string;
            /** @description Phase indicates when the error occurred */
            phase?: string;
            /** @description Timestamp when the error occurred */
            timestamp?: string;
        };
        "cloudmodel.NodeInfo": {
            addtionalDetails?: components["schemas"]["cloudmodel.KeyValue"][];
            /** @description CommandStatus stores the status and history of remote commands executed on this Node */
            commandStatus?: components["schemas"]["cloudmodel.CommandStatusInfo"][];
            connectionConfig?: components["schemas"]["cloudmodel.ConnConfig"];
            connectionName?: string;
            /**
             * @description Created time
             * @example 2022-11-10 23:00:00
             */
            createdTime?: string;
            cspImageName?: string;
            /**
             * @description CspResourceId is resource identifier managed by CSP
             * @example csp-06eb41e14121c550a
             */
            cspResourceId?: string;
            /**
             * @description CspResourceName is name assigned to the CSP resource. This name is internally used to handle the resource.
             * @example we12fawefadf1221edcf
             */
            cspResourceName?: string;
            cspSpecName?: string;
            cspSshKeyId?: string;
            cspSubnetId?: string;
            cspVNetId?: string;
            dataDiskIds?: string[];
            description?: string;
            /**
             * @description Failure is the structured form of a creation failure: which class of CSP
             *     rejection it was, the zone that was attempted, and whether a retry can
             *     plausibly succeed. SystemMessage carries the same failure as one line of
             *     text for display; this field is what retry logic reads.
             */
            failure?: components["schemas"]["cloudmodel.ProvisioningFailure"];
            /**
             * @description Id is unique identifier for the object
             * @example aws-ap-southeast-1
             */
            id?: string;
            image?: components["schemas"]["cloudmodel.ImageSummary"];
            imageId?: string;
            initScript?: components["schemas"]["cloudmodel.InitScriptReq"];
            initScriptMessage?: string;
            /**
             * @description InitScriptStatus and InitScriptMessage are read from the Node's stored init script result (not persisted here);
             *     pending means the Node has an init script with reporting on but has not reported yet
             * @example ok
             * @enum {string}
             */
            initScriptStatus?: "pending" | "initializing" | "ok" | "fail";
            label?: {
                [key: string]: string;
            };
            location?: components["schemas"]["cloudmodel.Location"];
            /**
             * @description Name is human-readable string to represent the object
             * @example aws-ap-southeast-1
             */
            name?: string;
            /**
             * @description NetworkAgent status
             * @example [notInstalled, installing, installed, failed]
             */
            networkAgentStatus?: string;
            networkInterface?: string;
            /** @description defined if the Node is in a group */
            nodeGroupId?: string;
            nodeUserName?: string;
            nodeUserPassword?: string;
            privateDNS?: string;
            privateIP?: string;
            publicDNS?: string;
            publicIP?: string;
            /** @description AWS, ex) {us-east1, us-east1-c} or {ap-northeast-2} */
            region?: components["schemas"]["cloudmodel.RegionInfo"];
            /** @description ResourceType is the type of the resource */
            resourceType?: string;
            rootDeviceName?: string;
            rootDiskSize?: number;
            rootDiskType?: string;
            securityGroupIds?: string[];
            spec?: components["schemas"]["cloudmodel.SpecSummary"];
            specId?: string;
            /** @description SshHostKeyInfo contains SSH host key information for TOFU (Trust On First Use) verification */
            sshHostKeyInfo?: components["schemas"]["cloudmodel.SshHostKeyInfo"];
            sshKeyId?: string;
            sshPort?: number;
            /** @description Required by CB-Tumblebug */
            status?: string;
            subnetId?: string;
            /**
             * @description Latest system message such as error message
             * @example Failed because ...
             */
            systemMessage?: string;
            targetAction?: string;
            targetStatus?: string;
            /**
             * @description Uid is universally unique identifier for the object, used for labelSelector
             * @example wef12awefadf1221edcf
             */
            uid?: string;
            vNetId?: string;
        };
        /** @enum {string} */
        "cloudmodel.OSArchitecture": "arm32" | "arm64" | "arm64_mac" | "x86_32" | "x86_64" | "x86_32_mac" | "x86_64_mac" | "s390x" | "NA" | "";
        /** @enum {string} */
        "cloudmodel.OSPlatform": "Linux/UNIX" | "Windows" | "NA";
        "cloudmodel.PostScriptPhase": {
            /**
             * @description Command is the list of commands to execute (not needed when TemplateId or Scripts is given)
             * @example [
             *       "client_ip=$(echo $SSH_CLIENT | awk '{print $1}'); echo SSH client IP is: $client_ip"
             *     ]
             */
            command?: string[];
            /**
             * @description ContinueOnError keeps running the remaining phases when this phase fails (default: false)
             * @example false
             */
            continueOnError?: boolean;
            /**
             * @description Env is exported to Command, TemplateId and Scripts
             * @example {
             *       "ROLE": "web"
             *     }
             */
            env?: {
                [key: string]: string;
            };
            /**
             * @description LabelSelector limits execution to nodes matching the selector (e.g. "role=worker")
             * @example role=worker
             */
            labelSelector?: string;
            /**
             * @description NodeGroupId limits execution to one nodeGroup
             * @example g1
             */
            nodeGroupId?: string;
            /**
             * @description NodeId limits execution to a single node
             * @example g1-1
             */
            nodeId?: string;
            /** @description Scripts runs these steps over SSH (same runner as TemplateId), appended after the template's steps */
            scripts?: components["schemas"]["cloudmodel.InitScriptStep"][];
            /**
             * @description TemplateId runs an init script template over SSH instead of Command: its steps run in order as root with
             *     the Node identity (TB_*) and Env exported, exactly like a first-boot init script
             * @example initscript-nginx
             */
            templateId?: string;
            /**
             * @description TimeoutMinutes is the timeout for command execution in minutes (default: 30, min: 1, max: 120)
             *     If not specified or set to 0, the default timeout (30 minutes) will be used
             * @default 30
             * @example 30
             */
            timeoutMinutes: number;
            /**
             * @description UserName is the SSH username to use for command execution
             * @example cb-user
             */
            userName?: string;
        };
        "cloudmodel.PostScriptPhaseResult": {
            /**
             * @description Phase is the 1-based execution order
             * @example 1
             */
            phase?: number;
            /** @description Results holds per-node command results */
            results?: components["schemas"]["cloudmodel.InfraSshCmdResultForAPI"];
            /**
             * @description Status is the aggregated outcome of this phase (Skipped when a previous phase stopped execution)
             * @example Completed
             */
            status?: components["schemas"]["cloudmodel.PostScriptStatus"];
            /**
             * @description Target echoes the scope this phase ran against
             * @example nodeGroupId=control
             */
            target?: string;
        };
        "cloudmodel.PostScriptReq": {
            /** @description Phases run sequentially; each may target a nodeGroupId, nodeId, or labelSelector */
            phases?: components["schemas"]["cloudmodel.PostScriptPhase"][];
        };
        /** @enum {string} */
        "cloudmodel.PostScriptStatus": "None" | "Completed" | "CompletedWithErrors" | "Failed" | "Skipped" | "Running" | "Interrupted";
        "cloudmodel.ProvisioningFailure": {
            /**
             * @description AttemptedZone is the zone CB-Tumblebug actually requested, recorded from
             *     the request itself. Authoritative: several CSPs (e.g. Alibaba) never name
             *     the zone in their error text.
             * @example us-west-2a
             */
            attemptedZone?: string;
            /**
             * @description Class is one of the Failure* constants.
             * @example ZoneCapacity
             */
            class?: string;
            /**
             * @description CspErrorCode is the provider's own error identifier when one could be
             *     extracted (e.g. "InsufficientInstanceCapacity", "STOCKOUT").
             * @example InsufficientInstanceCapacity
             */
            cspErrorCode?: string;
            /** @example 500 */
            httpStatus?: number;
            /** @description Message is a single-line human-readable summary. */
            message?: string;
            occurredAt?: string;
            /** @example aws */
            provider?: string;
            /**
             * @description RawMessage is the original CSP text after secret redaction, noise
             *     trimming and length capping. Kept so an unrecognized failure can still
             *     be diagnosed by a human.
             */
            rawMessage?: string;
            /** @example us-west-2 */
            region?: string;
            /**
             * @description ReportedZone is the zone parsed out of the CSP message, when it names one.
             *     A mismatch with AttemptedZone means the VM was placed somewhere other than
             *     where CB-Tumblebug intended — worth surfacing rather than hiding.
             * @example us-west-2a
             */
            reportedZone?: string;
            requestId?: string;
            /**
             * @description Retryable reports whether retrying can plausibly succeed without the
             *     user changing something (quota increase, different spec).
             * @example true
             */
            retryable?: boolean;
            /**
             * @description RetryHint is one of the RetryHint* constants.
             * @example differentZone
             */
            retryHint?: string;
            /** @example cb-spider:1024/spider/vm */
            source?: string;
            /**
             * @description SuggestedZones are alternatives the CSP itself offered. Only AWS provides
             *     these today; empty for every other provider.
             * @example [
             *       "us-west-2b",
             *       "us-west-2c"
             *     ]
             */
            suggestedZones?: string[];
        };
        "cloudmodel.RecommendedInfra": {
            description?: string;
            status?: string;
            targetCloud?: components["schemas"]["cloudmodel.CloudProperty"];
            targetDataDiskList?: components["schemas"]["cloudmodel.DataDiskReq"][];
            targetInfra?: components["schemas"]["cloudmodel.InfraReq"];
            targetK8sCluster?: components["schemas"]["cloudmodel.K8sClusterReq"];
            targetNlbList?: components["schemas"]["cloudmodel.NlbReq"][];
            targetOsImageList?: components["schemas"]["cloudmodel.ImageInfo"][];
            targetSecurityGroupList?: components["schemas"]["cloudmodel.SecurityGroupReq"][];
            targetSpecList?: components["schemas"]["cloudmodel.SpecInfo"][];
            targetSshKey?: components["schemas"]["cloudmodel.SshKeyReq"];
            targetVNet?: components["schemas"]["cloudmodel.VNetReq"];
        };
        "cloudmodel.RecommendedInfraDynamic": {
            description?: string;
            status?: string;
            targetInfra?: components["schemas"]["cloudmodel.InfraDynamicReq"];
        };
        "cloudmodel.RecommendedNlb": {
            targetNlbList: components["schemas"]["cloudmodel.NlbReq"][];
        };
        "cloudmodel.RecommendedOsImage": {
            description?: string;
            sourceServers?: string[];
            status?: string;
            targetOsImage?: components["schemas"]["cloudmodel.ImageInfo"];
        };
        "cloudmodel.RecommendedOsImageList": {
            count?: number;
            description?: string;
            recommendedOsImageList?: components["schemas"]["cloudmodel.RecommendedOsImage"][];
            status?: string;
        };
        "cloudmodel.RecommendedSecurityGroup": {
            description?: string;
            sourceServers?: string[];
            status?: string;
            targetSecurityGroup?: components["schemas"]["cloudmodel.SecurityGroupReq"];
        };
        "cloudmodel.RecommendedSecurityGroupList": {
            count?: number;
            description?: string;
            status?: string;
            targetSecurityGroupList?: components["schemas"]["cloudmodel.RecommendedSecurityGroup"][];
        };
        "cloudmodel.RecommendedSpec": {
            description?: string;
            sourceServers?: string[];
            status?: string;
            targetSpec?: components["schemas"]["cloudmodel.SpecInfo"];
        };
        "cloudmodel.RecommendedSpecList": {
            count?: number;
            description?: string;
            recommendedSpecList?: components["schemas"]["cloudmodel.RecommendedSpec"][];
            status?: string;
        };
        "cloudmodel.RecommendedVNet": {
            description?: string;
            status?: string;
            targetVNet?: components["schemas"]["cloudmodel.VNetReq"];
        };
        "cloudmodel.RecommendedVNetList": {
            count?: number;
            description?: string;
            targetVNetList?: components["schemas"]["cloudmodel.RecommendedVNet"][];
        };
        "cloudmodel.RegionDetail": {
            description?: string;
            location?: components["schemas"]["cloudmodel.Location"];
            regionId?: string;
            regionName?: string;
            representativeZone?: string;
            zones?: string[];
        };
        "cloudmodel.RegionInfo": {
            /** @example us-east-1 */
            region?: string;
            /** @example us-east-1a */
            zone?: string;
        };
        "cloudmodel.RegionZoneInfo": {
            assignedRegion?: string;
            assignedZone?: string;
        };
        "cloudmodel.SecurityGroupReq": {
            connectionName: string;
            /**
             * @description CspResourceId is required to register object from CSP (option=register)
             * @example required for option=register only. ex: csp-06eb41e14121c550a
             */
            cspResourceId?: string;
            description?: string;
            /** @description validate:"required"` */
            firewallRules?: components["schemas"]["cloudmodel.FirewallRuleReq"][];
            name: string;
            /** @description Optional for registration: some CSPs (e.g., Azure, Tencent, NHN) don't bind SG to VPC */
            vNetId?: string;
        };
        "cloudmodel.SpecInfo": {
            acceleratorCount?: number;
            acceleratorMemoryGB?: number;
            acceleratorModel?: string;
            /** @example 0.125 */
            acceleratorPartitionSize?: number;
            acceleratorType?: string;
            /** @example x86_64 */
            architecture?: string;
            associatedObjectList?: string[];
            availabilityCheckedAt?: string;
            availabilityQuota?: components["schemas"]["cloudmodel.AvailabilityQuota"];
            availabilityReason?: string;
            availabilityRefreshAfter?: string;
            /**
             * @description Runtime-only availability fields (never persisted to PostgreSQL; populated from cache or live CSP check).
             * @example Available
             */
            availabilityStatus?: components["schemas"]["cloudmodel.AvailabilityStatus"];
            availableZones?: string[];
            connectionName?: string;
            costPerHour?: number;
            /**
             * @description CspSpecName is name of the spec given by CSP
             * @example csp-06eb41e14121c550a
             */
            cspSpecName?: string;
            description?: string;
            details?: components["schemas"]["cloudmodel.KeyValue"][];
            diskSizeGB?: number;
            evaluationScore01?: number;
            evaluationScore02?: number;
            evaluationScore03?: number;
            evaluationScore04?: number;
            evaluationScore05?: number;
            evaluationScore06?: number;
            evaluationScore07?: number;
            evaluationScore08?: number;
            evaluationScore09?: number;
            evaluationScore10?: number;
            evaluationStatus?: string;
            /**
             * @description Id is unique identifier for the object
             * @example aws+ap-southeast+csp-06eb41e14121c550a
             */
            id?: string;
            /** @description InfraType can be one of vm|k8s|kubernetes|container, etc. */
            infraType?: string;
            isAutoGenerated?: boolean;
            maxTotalStorageTiB?: number;
            memoryGiB?: number;
            /**
             * @description Name is human-readable string to represent the object
             * @example aws-ap-southeast-1
             */
            name?: string;
            /** @example default */
            namespace?: string;
            netBwGbps?: number;
            orderInFilteredResult?: number;
            osType?: string;
            providerName?: string;
            regionLatitude?: number;
            regionLongitude?: number;
            regionName?: string;
            rootDiskSize?: number;
            rootDiskType?: string;
            /**
             * @description SystemLabel is for describing the Resource in a keyword (any string can be used) for special System purpose
             * @example Managed by CB-Tumblebug
             */
            systemLabel?: string;
            /**
             * @description Uid is universally unique identifier for the object, used for labelSelector
             * @example wef12awefadf1221edcf
             */
            uid?: string;
            unavailableZones?: string[];
            vCPU?: number;
        };
        "cloudmodel.SpecSummary": {
            /** @example 1 */
            acceleratorCount?: number;
            /** @example 16 */
            acceleratorMemoryGB?: number;
            /** @example NVIDIA Tesla V100 */
            acceleratorModel?: string;
            /** @example 0.125 */
            acceleratorPartitionSize?: number;
            /** @example GPU */
            acceleratorType?: string;
            /** @example 0.0416 */
            costPerHour?: number;
            /** @example t3.medium */
            cspSpecName?: string;
            /** @example 4 */
            memoryGiB?: number;
            /** @example 2 */
            vCPU?: number;
        };
        "cloudmodel.SshCmdResultForAPI": {
            command?: {
                [key: string]: string;
            };
            /** @description String representation of error for JSON serialization */
            error?: string;
            infraId?: string;
            nodeId?: string;
            nodeIp?: string;
            stderr?: {
                [key: string]: string;
            };
            stdout?: {
                [key: string]: string;
            };
        };
        "cloudmodel.SshHostKeyInfo": {
            /**
             * @description Fingerprint is the SHA256 fingerprint of the SSH host key
             * @example SHA256:xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
             */
            fingerprint?: string;
            /**
             * @description FirstUsedAt is the timestamp when the host key was first stored (TOFU moment)
             * @example 2024-01-15T10:30:00Z
             */
            firstUsedAt?: string;
            /** @description HostKey is the SSH host public key (base64 encoded) */
            hostKey?: string;
            /**
             * @description KeyType is the type of the SSH host key (e.g., ssh-rsa, ssh-ed25519, ecdsa-sha2-nistp256)
             * @example ssh-ed25519
             */
            keyType?: string;
        };
        "cloudmodel.SshKeyReq": {
            connectionName: string;
            /**
             * @description Fields for "Register existing SSH keys" feature
             *     CspResourceId is required to register object from CSP (option=register)
             */
            cspResourceId?: string;
            description?: string;
            fingerprint?: string;
            name: string;
            privateKey?: string;
            publicKey?: string;
            username?: string;
            verifiedUsername?: string;
        };
        "cloudmodel.StatusCountInfo": {
            /** @description CountCreating is for counting Creating */
            countCreating?: number;
            /** @description CountFailed is for counting Failed */
            countFailed?: number;
            /** @description CountRebooting is for counting Rebooting */
            countRebooting?: number;
            /** @description CountReconciling is for counting Reconciling */
            countReconciling?: number;
            /** @description CountRegistering is for counting Registering */
            countRegistering?: number;
            /** @description CountResuming is for counting Resuming */
            countResuming?: number;
            /** @description CountRunning is for counting Running */
            countRunning?: number;
            /** @description CountSuspended is for counting Suspended */
            countSuspended?: number;
            /** @description CountSuspending is for counting Suspending */
            countSuspending?: number;
            /** @description CountTerminated is for counting Terminated */
            countTerminated?: number;
            /** @description CountTerminating is for counting Terminating */
            countTerminating?: number;
            /** @description CountTotal is for Total Nodes */
            countTotal?: number;
            /** @description CountUndefined is for counting Undefined */
            countUndefined?: number;
        };
        "cloudmodel.SubnetReq": {
            /** @example subnet00 managed by CB-Tumblebug */
            description?: string;
            /** @example 10.0.1.0/24 */
            ipv4_CIDR: string;
            /** @example subnet00 */
            name: string;
            zone?: string;
        };
        "cloudmodel.VNetReq": {
            /** @example 10.0.0.0/16 */
            cidrBlock?: string;
            /** @example aws-ap-northeast-2 */
            connectionName: string;
            /** @example vnet00 managed by CB-Tumblebug */
            description?: string;
            /** @example vnet00 */
            name: string;
            subnetInfoList?: components["schemas"]["cloudmodel.SubnetReq"][];
        };
        "common.RequestDetails": {
            /** @description The time when the request was fully processed. */
            endTime?: string;
            /** @description A message describing any error that occurred during request processing. */
            errorResponse?: string;
            /** @description Unique Beetle request ID. */
            reqId?: string;
            /** @description Extracted information about the request. */
            requestInfo?: components["schemas"]["common.RequestInfo"];
            /** @description The data sent back in response to the request. */
            responseData?: unknown;
            /** @description Retry information (present only for retriable errors). */
            retry?: components["schemas"]["common.RetryProperty"];
            /** @description The time when the request was received by the server. */
            startTime?: string;
            /** @description The current status of the request (e.g., "Handling", "Error", "Success"). */
            status?: string;
            /** @description Ordered list of outbound Tumblebug sub-requests. */
            subRequests?: components["schemas"]["common.SubRequest"][];
            /** @description Aggregated sub-request counts and active step. */
            subRequestSummary?: components["schemas"]["common.SubRequestSummary"];
            /** @description Correlated X-Request-Source value ("cm-beetle:{reqId}"). */
            tumblebugSource?: string;
        };
        "common.RequestInfo": {
            /** @description Optional: request body */
            body?: unknown;
            /** @description Key-value pairs of the request headers. */
            header?: {
                [key: string]: string;
            };
            /** @description HTTP method (GET, POST, etc.), indicating the request's action type. */
            method?: string;
            /** @description The URL the request is made to. */
            url?: string;
        };
        "common.RetryProperty": {
            /** @description Whether the failed request can be retried. */
            retryable?: boolean;
            /** @description Suggested retry delay in seconds. */
            retryAfter?: number;
            /** @description Optional: reason for retry requirement (e.g., "rate_limit", "service_busy"). */
            retryReason?: string;
        };
        "common.SimpleMessage": {
            /** @example Any message */
            message?: string;
        };
        "common.SubRequest": {
            durationMs?: number;
            endTime?: string;
            errorMessage?: string;
            method?: string;
            resourceHint?: string;
            resourceType?: string;
            seq?: number;
            startTime?: string;
            status?: string;
            statusCode?: number;
            subReqId?: string;
            targetPath?: string;
            upstreamError?: string;
            upstreamProgress?: unknown;
            upstreamStatus?: string;
        };
        "common.SubRequestSummary": {
            currentAction?: string;
            error?: number;
            handling?: number;
            success?: number;
            total?: number;
        };
        "controller.AttachDetachDataDiskReq": {
            dataDiskId: string;
        };
        "controller.CheckSSHReadyResponse": {
            /** @description Timestamp when check was performed */
            checkedAt?: string;
            /** @description Summary message */
            message?: string;
            /** @description Next allowed check time (for rate limiting) */
            nextAllowedTime?: string;
            /** @description Detailed status for each node (only included when option=detail) */
            nodeStatus?: components["schemas"]["controller.NodeSSHStatus"][];
            /** @description Overall readiness (true if all nodes are ready) */
            ready?: boolean;
            /** @description Number of nodes that are SSH-ready */
            readyNodes?: number;
            /** @description Total number of nodes in the infrastructure */
            totalNodes?: number;
        };
        "controller.GenerateMigrationReportRequest": {
            onpremiseInfraModel: components["schemas"]["onpremisemodel.OnpremInfra"];
        };
        "controller.GenerateSourceInfraSummaryRequest": {
            onpremiseInfraModel: components["schemas"]["onpremisemodel.OnpremInfra"];
        };
        "controller.GetAllRequestsResponse": {
            requests?: components["schemas"]["common.RequestDetails"][];
        };
        "controller.InspectObjectStorageRequest": {
            accessKeyId?: string;
            csp: string;
            keyId?: string;
            region?: string;
            s3AccessKey?: string;
            s3SecretKey?: string;
            secretAccessKey?: string;
            selectedBucketNames: string[];
            subscriptionId?: string;
            tenantId?: string;
        };
        "controller.JSONResult": Record<string, never>;
        "controller.MigrateInfraRequest": {
            description?: string;
            lineage?: components["schemas"]["lineage.MigrationLineage"];
            status?: string;
            targetCloud?: components["schemas"]["cloudmodel.CloudProperty"];
            targetDataDiskList?: components["schemas"]["cloudmodel.DataDiskReq"][];
            targetInfra?: components["schemas"]["cloudmodel.InfraReq"];
            targetK8sCluster?: components["schemas"]["cloudmodel.K8sClusterReq"];
            targetNlbList?: components["schemas"]["cloudmodel.NlbReq"][];
            targetOsImageList?: components["schemas"]["cloudmodel.ImageInfo"][];
            targetSecurityGroupList?: components["schemas"]["cloudmodel.SecurityGroupReq"][];
            targetSpecList?: components["schemas"]["cloudmodel.SpecInfo"][];
            targetSshKey?: components["schemas"]["cloudmodel.SshKeyReq"];
            targetVNet?: components["schemas"]["cloudmodel.VNetReq"];
        };
        "controller.MigrateInfraResponse": {
            /** @description Cluster is the list of implicit clusters synthesized at query-time from Nodes. */
            cluster?: components["schemas"]["cloudmodel.InfraClusterInfo"][];
            /**
             * @description ConfigureCloudAdaptiveNetwork is an option to configure Cloud Adaptive Network (CLADNet) ([yes/no] default:yes)
             * @default no
             * @example yes
             * @enum {string}
             */
            configureCloudAdaptiveNetwork: "yes" | "no";
            /** @description CreationErrors contains information about Node creation failures (if any) */
            creationErrors?: components["schemas"]["cloudmodel.InfraCreationErrors"];
            description?: string;
            /**
             * @description Id is unique identifier for the object
             * @example aws-ap-southeast-1
             */
            id?: string;
            /** @description Label is for describing the object by keywords */
            label?: {
                [key: string]: string;
            };
            /**
             * @description Name is human-readable string to represent the object
             * @example aws-ap-southeast-1
             */
            name?: string;
            /** @description List of IDs for new nodes. Return IDs if the nodes are newly added. This field should be used for return body only. */
            newNodeList?: string[];
            node?: components["schemas"]["cloudmodel.NodeInfo"][];
            placementAlgo?: string;
            /** @description PostScript echoes the requested post-deployment script */
            postScript?: components["schemas"]["cloudmodel.PostScriptReq"];
            /**
             * @description PostScriptRequestId is the streaming/tracking key of the post-deployment run
             *     (always set when a post-deployment script was requested, in both modes)
             * @example ps-infra01-1a2b3c
             */
            postScriptRequestId?: string;
            /** @description PostScriptResults holds per-phase outcomes */
            postScriptResults?: components["schemas"]["cloudmodel.PostScriptPhaseResult"][];
            /**
             * @description PostScriptStatus summarizes the post-deployment script outcome.
             *     "Running" means execution is still in progress (async mode): stream it with
             *     GET /ns/{nsId}/stream/cmd/infra/{infraId}?xRequestId={postScriptRequestId}
             *     or poll this object until the status becomes terminal.
             * @example Completed
             */
            postScriptStatus?: components["schemas"]["cloudmodel.PostScriptStatus"];
            /** @description ResourceType is the type of the resource */
            resourceType?: string;
            status?: string;
            statusCount?: components["schemas"]["cloudmodel.StatusCountInfo"];
            /**
             * @description SystemLabel is for describing the infra in a keyword (any string can be used) for special System purpose
             * @example Managed by CB-Tumblebug
             */
            systemLabel?: string;
            /** @description Latest system message such as error message */
            systemMessage?: string[];
            targetAction?: string;
            targetStatus?: string;
            /**
             * @description Uid is universally unique identifier for the object, used for labelSelector
             * @example wef12awefadf1221edcf
             */
            uid?: string;
        };
        "controller.MigrateInfraWithDefaultsRequest": {
            /** @example Made in CB-TB */
            description?: string;
            /** @description InitScript is the default init script for all NodeGroups (overridable per NodeGroup) */
            initScript?: components["schemas"]["cloudmodel.InitScriptReq"];
            /** @description Label is for describing the object by keywords */
            label?: {
                [key: string]: string;
            };
            /** @example infra01 */
            name: string;
            /**
             * @description NodeGroups is array of Node requests for multi-cloud infrastructure
             *     Example: Multiple Node groups across different CSPs
             *     [
             *       {
             *         "name": "aws-group",
             *         "nodeGroupSize": "3",
             *         "specId": "aws+ap-northeast-2+t3.nano",
             *         "imageId": "ami-01f71f215b23ba262",
             *         "rootDiskSize": "50",
             *         "label": {"role": "worker", "csp": "aws"}
             *       },
             *       {
             *         "name": "azure-group",
             *         "nodeGroupSize": "2",
             *         "specId": "azure+koreasouth+standard_b1s",
             *         "imageId": "Canonical:0001-com-ubuntu-server-jammy:22_04-lts:22.04.202505210",
             *         "rootDiskSize": "50",
             *         "label": {"role": "head", "csp": "azure"}
             *       },
             *       {
             *         "name": "gcp-group",
             *         "nodeGroupSize": "1",
             *         "specId": "gcp+asia-northeast3+g1-small",
             *         "imageId": "https://www.googleapis.com/compute/v1/projects/ubuntu-os-cloud/global/images/ubuntu-2204-jammy-v20250712",
             *         "rootDiskSize": "50",
             *         "label": {"role": "test", "csp": "gcp"}
             *       }
             *     ]
             */
            nodeGroups: components["schemas"]["cloudmodel.CreateNodeGroupDynamicReq"][];
            /**
             * @description PolicyOnPartialFailure determines how to handle Node creation failures
             *     - "continue": Continue with partial Infra creation (default)
             *     - "rollback": Cleanup entire Infra when any Node fails
             *     - "refine": Mark failed Nodes for refinement
             * @default continue
             * @example continue
             * @enum {string}
             */
            policyOnPartialFailure: "continue" | "rollback" | "refine";
            /**
             * @description PostScript is the post-deployment script that bootstraps the Nodes once they are up.
             *     Its phases run sequentially; each may target a nodeGroupId, nodeId, or labelSelector.
             */
            postScript?: components["schemas"]["cloudmodel.PostScriptReq"];
            /**
             * @description SgTemplateId specifies the SecurityGroup template ID (from system namespace) to use
             *     when auto-creating shared SecurityGroup resources. Propagates to all NodeGroups unless
             *     overridden at the NodeGroup level. If empty, the default all-open behavior is used.
             * @example sg-default
             */
            sgTemplateId?: string;
            /**
             * @description SystemLabel is for describing the infra in a keyword (any string can be used) for special System purpose
             * @example
             */
            systemLabel?: string;
            /**
             * @description VNetTemplateId specifies the vNet template ID (from system namespace) to use when
             *     auto-creating shared vNet resources. Propagates to all NodeGroups unless overridden
             *     at the NodeGroup level. If empty, the default hard-coded CIDR behavior is used.
             * @example vnet-default
             */
            vNetTemplateId?: string;
        };
        "controller.MigrateInfraWithDefaultsResponse": {
            /** @description Cluster is the list of implicit clusters synthesized at query-time from Nodes. */
            cluster?: components["schemas"]["cloudmodel.InfraClusterInfo"][];
            /**
             * @description ConfigureCloudAdaptiveNetwork is an option to configure Cloud Adaptive Network (CLADNet) ([yes/no] default:yes)
             * @default no
             * @example yes
             * @enum {string}
             */
            configureCloudAdaptiveNetwork: "yes" | "no";
            /** @description CreationErrors contains information about Node creation failures (if any) */
            creationErrors?: components["schemas"]["cloudmodel.InfraCreationErrors"];
            description?: string;
            /**
             * @description Id is unique identifier for the object
             * @example aws-ap-southeast-1
             */
            id?: string;
            /** @description Label is for describing the object by keywords */
            label?: {
                [key: string]: string;
            };
            /**
             * @description Name is human-readable string to represent the object
             * @example aws-ap-southeast-1
             */
            name?: string;
            /** @description List of IDs for new nodes. Return IDs if the nodes are newly added. This field should be used for return body only. */
            newNodeList?: string[];
            node?: components["schemas"]["cloudmodel.NodeInfo"][];
            placementAlgo?: string;
            /** @description PostScript echoes the requested post-deployment script */
            postScript?: components["schemas"]["cloudmodel.PostScriptReq"];
            /**
             * @description PostScriptRequestId is the streaming/tracking key of the post-deployment run
             *     (always set when a post-deployment script was requested, in both modes)
             * @example ps-infra01-1a2b3c
             */
            postScriptRequestId?: string;
            /** @description PostScriptResults holds per-phase outcomes */
            postScriptResults?: components["schemas"]["cloudmodel.PostScriptPhaseResult"][];
            /**
             * @description PostScriptStatus summarizes the post-deployment script outcome.
             *     "Running" means execution is still in progress (async mode): stream it with
             *     GET /ns/{nsId}/stream/cmd/infra/{infraId}?xRequestId={postScriptRequestId}
             *     or poll this object until the status becomes terminal.
             * @example Completed
             */
            postScriptStatus?: components["schemas"]["cloudmodel.PostScriptStatus"];
            /** @description ResourceType is the type of the resource */
            resourceType?: string;
            status?: string;
            statusCount?: components["schemas"]["cloudmodel.StatusCountInfo"];
            /**
             * @description SystemLabel is for describing the infra in a keyword (any string can be used) for special System purpose
             * @example Managed by CB-Tumblebug
             */
            systemLabel?: string;
            /** @description Latest system message such as error message */
            systemMessage?: string[];
            targetAction?: string;
            targetStatus?: string;
            /**
             * @description Uid is universally unique identifier for the object, used for labelSelector
             * @example wef12awefadf1221edcf
             */
            uid?: string;
        };
        "controller.MigrateK8sInfraRequest": {
            description?: string;
            lineage?: components["schemas"]["lineage.MigrationLineage"];
            status?: string;
            targetCloud?: components["schemas"]["cloudmodel.CloudProperty"];
            targetDataDiskList?: components["schemas"]["cloudmodel.DataDiskReq"][];
            targetInfra?: components["schemas"]["cloudmodel.InfraReq"];
            targetK8sCluster?: components["schemas"]["cloudmodel.K8sClusterReq"];
            targetNlbList?: components["schemas"]["cloudmodel.NlbReq"][];
            targetOsImageList?: components["schemas"]["cloudmodel.ImageInfo"][];
            targetSecurityGroupList?: components["schemas"]["cloudmodel.SecurityGroupReq"][];
            targetSpecList?: components["schemas"]["cloudmodel.SpecInfo"][];
            targetSshKey?: components["schemas"]["cloudmodel.SshKeyReq"];
            targetVNet?: components["schemas"]["cloudmodel.VNetReq"];
        };
        "controller.MigrateK8sInfraResponse": {
            accessInfo?: components["schemas"]["model.K8sAccessInfo"];
            addons?: components["schemas"]["model.K8sAddonsInfo"];
            /** @description ConnectionConfig shows connection info to cloud service provider */
            connectionConfig?: components["schemas"]["model.ConnConfig"];
            /** @example alibaba-ap-northeast-2 */
            connectionName?: string;
            /** @example 1970-01-01T00:00:00.00Z */
            createdTime?: string;
            /**
             * @description CspResourceId is resource identifier managed by CSP
             * @example csp-06eb41e14121c550a
             */
            cspResourceId?: string;
            /**
             * @description CspResourceName is name assigned to the CSP resource. This name is internally used to handle the resource.
             * @example we12fawefadf1221edcf
             */
            cspResourceName?: string;
            /** @example My K8sCluster */
            description?: string;
            /**
             * @description Id is unique identifier for the object, same as Name
             * @example k8scluster01
             */
            id?: string;
            /** @description K8sNodeGroupList is for describing network information about the cluster */
            k8sNodeGroupList?: components["schemas"]["model.K8sNodeGroupInfo"][];
            keyValueList?: components["schemas"]["model.KeyValue"][];
            /** @description Label is for describing the object by keywords */
            label?: {
                [key: string]: string;
            };
            /**
             * @description Name is human-readable string to represent the object
             * @example k8scluster01
             */
            name?: string;
            /** @description Network is for describing network information about the cluster */
            network?: components["schemas"]["model.K8sClusterNetworkInfo"];
            /** @description ResourceType is the type of the resource */
            resourceType?: string;
            spiderViewK8sClusterDetail?: components["schemas"]["model.SpiderClusterInfo"];
            /**
             * @description Creating, Active, Inactive, Updating, Deleting
             * @example Active
             */
            status?: components["schemas"]["model.K8sClusterStatus"];
            /** @description Storage is the CSP-side storage preparation state (abstract storage types). Set by the storage APIs. */
            storage?: components["schemas"]["model.K8sClusterStorageInfo"];
            /**
             * @description SystemLabel is for describing the Resource in a keyword (any string can be used) for special System purpose
             * @example Managed by CB-Tumblebug
             */
            systemLabel?: string;
            /**
             * @description Latest system message such as error message
             * @example Failed because ...
             */
            systemMessage?: string;
            /**
             * @description Uid is universally unique identifier for the object, used for labelSelector
             * @example wef12awefadf1221edcf
             */
            uid?: string;
            /**
             * @description Version is for kubernetes version
             * @example 1.30.1
             */
            version?: string;
        };
        "controller.MigrateObjectStorageRequest": {
            /** @description Human-readable summary */
            description?: string;
            /** @description e.g., "recommended", "partial", "failed" */
            status?: string;
            targetCloud?: components["schemas"]["storagemodel.CloudProperty"];
            targetObjectStorages?: components["schemas"]["storagemodel.TargetObjectStorage"][];
            /** @description CSP feature-support warnings */
            warnings?: string[];
        };
        "controller.MigrateRDBMSRequest": {
            /** @description Human-readable summary */
            description?: string;
            /** @description "recommended", "partial", "failed" */
            status?: string;
            targetCloud?: components["schemas"]["rdbmsmodel.CloudProperty"];
            targetRDBMSInstances?: components["schemas"]["rdbmsmodel.TargetRDBMSInstance"][];
            /** @description CSP feature-support warnings */
            warnings?: string[];
        };
        "controller.NodeSSHStatus": {
            /**
             * @description Error message if SSH check failed
             * @example
             */
            error?: string;
            /**
             * @description Node ID
             * @example node-01
             */
            id?: string;
            /**
             * @description Node Name
             * @example node-01
             */
            name?: string;
            /**
             * @description Private IP address
             * @example 10.0.1.10
             */
            privateIP?: string;
            /**
             * @description Public IP address
             * @example 1.2.3.4
             */
            publicIP?: string;
            /**
             * @description SSH port number
             * @example 22
             */
            sshPort?: number;
            /**
             * @description Whether SSH port is accessible
             * @example true
             */
            sshReady?: boolean;
            /**
             * @description Node status (Running, Creating, etc.)
             * @example Running
             */
            status?: string;
            /**
             * @description SSH username
             * @example cb-user
             */
            username?: string;
        };
        "controller.RecommendInfraRequest": {
            desiredCspAndRegionPair?: components["schemas"]["cloudmodel.CloudProperty"];
            lineage?: components["schemas"]["lineage.MigrationLineage"];
            onpremiseInfraModel?: components["schemas"]["onpremisemodel.OnpremInfra"];
        };
        "controller.RecommendInfraWithDefaultsRequest": {
            desiredCspAndRegionPair?: components["schemas"]["cloudmodel.CloudProperty"];
            lineage?: components["schemas"]["lineage.MigrationLineage"];
            onpremiseInfraModel?: components["schemas"]["onpremisemodel.OnpremInfra"];
        };
        "controller.RecommendInfraWithDefaultsResponse": {
            count?: number;
            description?: string;
            targetInfraList?: components["schemas"]["cloudmodel.RecommendedInfraDynamic"][];
        };
        "controller.RecommendInfraWithNlbRequest": {
            /** @description Target CSP (e.g., "aws") */
            desiredCsp?: string;
            /** @description Target region (e.g., "ap-northeast-2") */
            desiredRegion?: string;
            lineage?: components["schemas"]["lineage.MigrationLineage"];
            sourceInfra: components["schemas"]["onpremisemodel.OnpremInfra"];
        };
        "controller.RecommendK8sInfraRequest": {
            /** @example aws */
            csp?: string;
            onpremiseInfraModel: components["schemas"]["onpremisemodel.OnpremInfra"];
            /** @example ap-northeast-2 */
            region?: string;
        };
        "controller.RecommendK8sInfraResponse": {
            description?: string;
            status?: string;
            targetCloud?: components["schemas"]["cloudmodel.CloudProperty"];
            targetDataDiskList?: components["schemas"]["cloudmodel.DataDiskReq"][];
            targetInfra?: components["schemas"]["cloudmodel.InfraReq"];
            targetK8sCluster?: components["schemas"]["cloudmodel.K8sClusterReq"];
            targetNlbList?: components["schemas"]["cloudmodel.NlbReq"][];
            targetOsImageList?: components["schemas"]["cloudmodel.ImageInfo"][];
            targetSecurityGroupList?: components["schemas"]["cloudmodel.SecurityGroupReq"][];
            targetSpecList?: components["schemas"]["cloudmodel.SpecInfo"][];
            targetSshKey?: components["schemas"]["cloudmodel.SshKeyReq"];
            targetVNet?: components["schemas"]["cloudmodel.VNetReq"];
        };
        "controller.RecommendK8sNodeGroupSpecsRequest": {
            /** @example aws */
            csp?: string;
            onpremiseInfraModel?: components["schemas"]["onpremisemodel.OnpremInfra"];
            /** @example ap-northeast-2 */
            region?: string;
        };
        "controller.RecommendMultiInfraRequest": {
            desiredCspAndRegionPairs: components["schemas"]["cloudmodel.CloudProperty"][];
            sourceInfra: components["schemas"]["onpremisemodel.OnpremInfra"];
        };
        "controller.RecommendMultiInfraWithNlbRequest": {
            desiredCspAndRegionPairs: components["schemas"]["cloudmodel.CloudProperty"][];
            sourceInfra: components["schemas"]["onpremisemodel.OnpremInfra"];
        };
        "controller.RecommendObjectStorageRequest": {
            desiredCloud: components["schemas"]["storagemodel.CloudProperty"];
            sourceObjectStorages: components["schemas"]["storagemodel.SourceObjectStorageProperty"][];
        };
        "controller.RecommendRDBMSRequest": {
            /** @example true */
            autoFillSourceDefaults?: boolean;
            desiredCloud: components["schemas"]["rdbmsmodel.CloudProperty"];
            sourceRDBMSInstances: components["schemas"]["rdbmsmodel.SourceRDBMSProperty"][];
            targetPreferences?: components["schemas"]["recommendation.TargetPreferences"];
        };
        "controller.ScannedBucketSummary": {
            bucketName?: string;
            creationTime?: string;
            encryptionType?: string;
            objectCount?: number;
            region?: string;
            sizeBytes?: number;
            versioningEnabled?: boolean;
        };
        "controller.ScanObjectStorageRequest": {
            accessKeyId?: string;
            csp: string;
            keyId?: string;
            region: string;
            s3AccessKey?: string;
            s3SecretKey?: string;
            secretAccessKey?: string;
            subscriptionId?: string;
            tenantId?: string;
        };
        "controller.ValidateInfraRequest": {
            description?: string;
            status?: string;
            targetCloud?: components["schemas"]["cloudmodel.CloudProperty"];
            targetDataDiskList?: components["schemas"]["cloudmodel.DataDiskReq"][];
            targetInfra?: components["schemas"]["cloudmodel.InfraReq"];
            targetK8sCluster?: components["schemas"]["cloudmodel.K8sClusterReq"];
            targetNlbList?: components["schemas"]["cloudmodel.NlbReq"][];
            targetOsImageList?: components["schemas"]["cloudmodel.ImageInfo"][];
            targetSecurityGroupList?: components["schemas"]["cloudmodel.SecurityGroupReq"][];
            targetSpecList?: components["schemas"]["cloudmodel.SpecInfo"][];
            targetSshKey?: components["schemas"]["cloudmodel.SshKeyReq"];
            targetVNet?: components["schemas"]["cloudmodel.VNetReq"];
        };
        "controller.ValidateK8sInfraRequest": {
            description?: string;
            status?: string;
            targetCloud?: components["schemas"]["cloudmodel.CloudProperty"];
            targetDataDiskList?: components["schemas"]["cloudmodel.DataDiskReq"][];
            targetInfra?: components["schemas"]["cloudmodel.InfraReq"];
            targetK8sCluster?: components["schemas"]["cloudmodel.K8sClusterReq"];
            targetNlbList?: components["schemas"]["cloudmodel.NlbReq"][];
            targetOsImageList?: components["schemas"]["cloudmodel.ImageInfo"][];
            targetSecurityGroupList?: components["schemas"]["cloudmodel.SecurityGroupReq"][];
            targetSpecList?: components["schemas"]["cloudmodel.SpecInfo"][];
            targetSshKey?: components["schemas"]["cloudmodel.SshKeyReq"];
            targetVNet?: components["schemas"]["cloudmodel.VNetReq"];
        };
        "lineage.MigrationLineage": {
            /** @example plan-mdl-101 */
            planningModelId?: string;
            /** @example sg-ecommerce-prod */
            sourceGroupId?: string;
            /** @example src-mdl-101 */
            sourceModelId?: string;
            /** @example tgt-mdl-201 */
            targetModelId?: string;
        };
        map_string_string: {
            [key: string]: string;
        };
        "migration.MigratedObjectStorageResult": {
            /** @description Human-readable migration summary */
            description?: string;
            /** @description Provisioned object storage buckets */
            objectStorage?: components["schemas"]["storagemodel.ObjectStorageInfo"][];
            /** @description "created", "partial", or "failed" */
            status?: string;
            /** @description Skipped or failed bucket or configuration details */
            warnings?: string[];
        };
        "migration.StorageObjectInfo": {
            /** @description Entity tag (content hash) */
            eTag?: string;
            /** @description Object key (relative path within the bucket) */
            key?: string;
            /** @description Last modified timestamp (RFC 3339) */
            lastModified?: string;
            /** @description Size in bytes */
            size?: number;
            /** @description Storage class (e.g., STANDARD) */
            storageClass?: string;
        };
        "migration.StorageObjectListResponse": {
            /** @description Total number of objects */
            count?: number;
            /** @description List of objects */
            objects?: components["schemas"]["migration.StorageObjectInfo"][];
            /** @description Object storage ID */
            osId?: string;
        };
        "model.ApiResponse-any": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: unknown;
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-array_artifact_ArchivedArtifactRecord": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["artifact.ArchivedArtifactRecord"][];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-array_artifact_RawArtifact": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["artifact.RawArtifact"][];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-array_artifact_TestIssue": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["artifact.TestIssue"][];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-array_artifact_TestRun": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["artifact.TestRun"][];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-array_cloudmodel_DataDiskInfo": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["cloudmodel.DataDiskInfo"][];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-array_cloudmodel_NLBInfo": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["cloudmodel.NLBInfo"][];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-array_cloudmodel_RecommendedInfra": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["cloudmodel.RecommendedInfra"][];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-array_controller_ScannedBucketSummary": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["controller.ScannedBucketSummary"][];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-array_model_K8sClusterInfo": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["model.K8sClusterInfo"][];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-artifact_LineageGraph": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["artifact.LineageGraph"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-artifact_RawArtifact": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["artifact.RawArtifact"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-artifact_RecordTestRunResp": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["artifact.RecordTestRunResp"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-artifact_TestIssue": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["artifact.TestIssue"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-artifact_TestIssueDetail": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["artifact.TestIssueDetail"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-artifact_TestRunDetail": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["artifact.TestRunDetail"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-cloudmodel_DataDiskInfo": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["cloudmodel.DataDiskInfo"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-cloudmodel_IdList": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["cloudmodel.IdList"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-cloudmodel_InfraInfoList": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["cloudmodel.InfraInfoList"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-cloudmodel_MigratedNlbResult": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["cloudmodel.MigratedNlbResult"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-cloudmodel_NLBInfo": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["cloudmodel.NLBInfo"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-cloudmodel_NodeInfo": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["cloudmodel.NodeInfo"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-cloudmodel_RecommendedInfra": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["cloudmodel.RecommendedInfra"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-cloudmodel_RecommendedOsImageList": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["cloudmodel.RecommendedOsImageList"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-cloudmodel_RecommendedSecurityGroupList": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["cloudmodel.RecommendedSecurityGroupList"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-cloudmodel_RecommendedSpecList": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["cloudmodel.RecommendedSpecList"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-cloudmodel_RecommendedVNetList": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["cloudmodel.RecommendedVNetList"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-common_RequestDetails": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["common.RequestDetails"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-controller_CheckSSHReadyResponse": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["controller.CheckSSHReadyResponse"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-controller_GetAllRequestsResponse": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["controller.GetAllRequestsResponse"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-controller_MigrateInfraResponse": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["controller.MigrateInfraResponse"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-controller_MigrateInfraWithDefaultsResponse": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["controller.MigrateInfraWithDefaultsResponse"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-controller_MigrateK8sInfraResponse": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["controller.MigrateK8sInfraResponse"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-controller_RecommendInfraWithDefaultsResponse": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["controller.RecommendInfraWithDefaultsResponse"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-controller_RecommendK8sInfraResponse": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["controller.RecommendK8sInfraResponse"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-map_string_string": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["map_string_string"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-migration_MigratedObjectStorageResult": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["migration.MigratedObjectStorageResult"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-migration_StorageObjectListResponse": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["migration.StorageObjectListResponse"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-model_AsyncJobResponse": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["model.AsyncJobResponse"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-rdbmsmodel_RDBMSCreateRequest": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["rdbmsmodel.RDBMSCreateRequest"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-rdbmsmodel_RDBMSDatabaseListResponse": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["rdbmsmodel.RDBMSDatabaseListResponse"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-rdbmsmodel_RDBMSInfo": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["rdbmsmodel.RDBMSInfo"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-rdbmsmodel_RDBMSListResponse": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["rdbmsmodel.RDBMSListResponse"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-rdbmsmodel_RDBMSSecureTransportInfo": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["rdbmsmodel.RDBMSSecureTransportInfo"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-rdbmsmodel_RecommendedRDBMS": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["rdbmsmodel.RecommendedRDBMS"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-report_K8sMigrationReport": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["report.K8sMigrationReport"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-report_MigrationReport": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["report.MigrationReport"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-storagemodel_IdList": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["storagemodel.IdList"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-storagemodel_ObjectStorageInfo": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["storagemodel.ObjectStorageInfo"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-storagemodel_ObjectStorageListResponse": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["storagemodel.ObjectStorageListResponse"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-storagemodel_RecommendedObjectStorage": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["storagemodel.RecommendedObjectStorage"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-storagemodel_SourceObjectStorage": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["storagemodel.SourceObjectStorage"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-string": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: string;
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-summary_DependencyAnalysisResult": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["summary.DependencyAnalysisResult"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-summary_SourceInfraSummary": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["summary.SourceInfraSummary"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-summary_TargetInfraSummary": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["summary.TargetInfraSummary"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-summary_TargetK8sInfraSummary": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["summary.TargetK8sInfraSummary"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-transx_DataMigrationModel": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["transx.DataMigrationModel"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-transx_MigrationResult": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["transx.MigrationResult"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-transx_PublicKeyBundle": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["transx.PublicKeyBundle"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ApiResponse-validation_ValidationResult": {
            /** @description Contains the actual response data (single object, list, or page) */
            data?: components["schemas"]["validation.ValidationResult"];
            /**
             * @description Error message for failed responses
             * @example Error message if failure
             */
            error?: string;
            /**
             * @description Optional message for additional context
             * @example Operation successful
             */
            message?: string;
            /**
             * @description Indicates whether the API call was successful
             * @example true
             */
            success?: boolean;
        };
        "model.AsyncJobResponse": {
            /**
             * @description ReqID is the unique identifier for tracking the request status.
             *     This is the same as the X-Request-Id header value.
             * @example 1706500000000000000
             */
            reqId?: string;
            /**
             * @description Status is the current status of the request (Handling, Success, Error).
             * @example Handling
             */
            status?: string;
            /**
             * @description StatusURL is the relative URL to check the request status.
             * @example /beetle/request/1706500000000000000
             */
            statusUrl?: string;
        };
        "model.AvailabilityQuota": {
            /**
             * @description more instances of this type that fit
             * @example 320
             */
            fitCount?: number;
            /** @example 640 */
            limit?: number;
            /**
             * @description quota name as the CSP calls it
             * @example Running On-Demand Standard (A, C, D, H, I, M, R, T, Z) instances
             */
            name?: string;
            /**
             * @description what one instance of this type takes from the quota
             * @example 2
             */
            perInstance?: number;
            /**
             * @description region, or "zone <id>"
             * @example region
             */
            scope?: string;
            /** @example vCPU */
            unit?: string;
            /**
             * @description Used is omitted when the CSP did not report usage; FitCount then assumes nothing is in use
             * @example 0
             */
            used?: number;
        };
        /** @enum {string} */
        "model.AvailabilityStatus": "Available" | "SoldOut" | "QuotaExceeded" | "Unsupported" | "Unverified";
        "model.BastionNode": {
            /**
             * @description Assigned records who registered this bastion: BastionAssignedManual when an
             *     operator named it, BastionAssignedAuto when the system picked any Running VM
             *     with a public IP. The distinction matters when both kinds are registered for
             *     one subnet: naming a bastion asserts the target is NOT directly reachable,
             *     while an auto entry only asserts "some VM here has a public IP". Empty means
             *     the entry predates this field (see pickBastion for how that is handled).
             * @example manual
             * @enum {string}
             */
            assigned?: "manual" | "auto";
            infraId?: string;
            nodeId?: string;
            nsId?: string;
        };
        "model.Condition": {
            lastTransitionTime?: string;
            message?: string;
            reason?: string;
            status?: components["schemas"]["model.ConditionStatus"];
            type?: components["schemas"]["model.ConditionType"];
        };
        /** @enum {string} */
        "model.ConditionStatus": "True" | "False" | "Unknown";
        /** @enum {string} */
        "model.ConditionType": "Ready" | "Synced" | "ChildrenReady";
        "model.ConnConfig": {
            configName?: string;
            credentialHolder?: string;
            credentialName?: string;
            driverName?: string;
            providerName?: string;
            regionDetail?: components["schemas"]["model.RegionDetail"];
            regionRepresentative?: boolean;
            regionZoneInfo?: components["schemas"]["model.RegionZoneInfo"];
            regionZoneInfoName?: string;
            verified?: boolean;
            /** @description VerifiedMessage explains why verification failed (empty when verified) */
            verifiedMessage?: string;
        };
        "model.EncryptionTestRequest": {
            /** @description Model is the plaintext DataMigrationModel to be encrypted */
            model?: components["schemas"]["transx.DataMigrationModel"];
            /** @description PublicKeyBundle contains the public key obtained from GET /migration/data/encryptionKey */
            publicKeyBundle?: components["schemas"]["transx.PublicKeyBundle"];
        };
        "model.FirewallRuleInfo": {
            /**
             * @description CIDR is the allowed IP range (e.g. 0.0.0.0/0, 10.0.0/8)
             * @example 0.0.0.0/0
             */
            CIDR?: string;
            /**
             * @description Direction is the direction of the rule (inbound or outbound)
             * @example inbound
             * @enum {string}
             */
            Direction: "inbound" | "outbound";
            /**
             * @description Port is the single port (e.g. "22") or port range (e.g. "1-65535") for the rule
             * @example 1-65535
             */
            Port?: string;
            /**
             * @description Protocol is the protocol type for the rule (TCP, UDP, ICMP, ALL)
             * @example TCP
             * @enum {string}
             */
            Protocol: "TCP" | "UDP" | "ICMP" | "ALL";
        };
        "model.FirewallRuleReq": {
            /**
             * @description CIDR is the allowed IP range (e.g. 0.0.0.0/0, 10.0.0/8)
             * @example 0.0.0.0/0
             */
            CIDR?: string;
            /**
             * @description Direction is the direction of the rule (inbound or outbound)
             * @example inbound
             * @enum {string}
             */
            Direction: "inbound" | "outbound";
            /**
             * @description Ports is to get multiple ports or port ranges as a string (e.g. "22,900-1000,2000-3000")
             *     This allows flexibility in specifying single ports or ranges in a comma-separated format.
             *     This field is used to handle both single ports and port ranges in a unified way.
             *     It can accept a single port (e.g. "22"), a range (e.g. "900-1000"), or multiple ports/ranges (e.g. "22,900-1000,2000-3000").
             * @example 22,900-1000,2000-3000
             */
            Ports?: string;
            /**
             * @description Protocol is the protocol type for the rule (TCP, UDP, ICMP). Don't use ALL here.
             * @example TCP
             * @enum {string}
             */
            Protocol: "TCP" | "UDP" | "ICMP";
        };
        "model.IdList": {
            output?: string[];
        };
        "model.IID": {
            /** @example user-defined-name */
            NameId: string;
            /** @example csp-defined-id */
            SystemId: string;
        };
        "model.ImageSourceCommandHistory": {
            /**
             * @description CommandExecuted is the actual SSH command executed on the VM (may be adjusted)
             * @example ls -la
             */
            commandExecuted?: string;
            /**
             * @description Index is sequential identifier for this command execution (1, 2, 3, ...)
             * @example 1
             */
            index?: number;
        };
        /** @enum {string} */
        "model.ImageStatus": "Creating" | "Available" | "Failed" | "Unavailable" | "Deleting" | "Deprecated" | "NA";
        "model.K8sAccessInfo": {
            /** @example http://1.2.3.4:6443 */
            endpoint?: string;
            /**
             * @example apiVersion: v1
             *     clusters:
             *     - cluster:
             *      certificate-authority-data: LS0...
             */
            kubeconfig?: string;
        };
        "model.K8sAddonsInfo": {
            keyValueList?: components["schemas"]["model.KeyValue"][];
        };
        "model.K8sClusterInfo": {
            accessInfo?: components["schemas"]["model.K8sAccessInfo"];
            addons?: components["schemas"]["model.K8sAddonsInfo"];
            /** @description ConnectionConfig shows connection info to cloud service provider */
            connectionConfig?: components["schemas"]["model.ConnConfig"];
            /** @example alibaba-ap-northeast-2 */
            connectionName?: string;
            /** @example 1970-01-01T00:00:00.00Z */
            createdTime?: string;
            /**
             * @description CspResourceId is resource identifier managed by CSP
             * @example csp-06eb41e14121c550a
             */
            cspResourceId?: string;
            /**
             * @description CspResourceName is name assigned to the CSP resource. This name is internally used to handle the resource.
             * @example we12fawefadf1221edcf
             */
            cspResourceName?: string;
            /** @example My K8sCluster */
            description?: string;
            /**
             * @description Id is unique identifier for the object, same as Name
             * @example k8scluster01
             */
            id?: string;
            /** @description K8sNodeGroupList is for describing network information about the cluster */
            k8sNodeGroupList?: components["schemas"]["model.K8sNodeGroupInfo"][];
            keyValueList?: components["schemas"]["model.KeyValue"][];
            /** @description Label is for describing the object by keywords */
            label?: {
                [key: string]: string;
            };
            /**
             * @description Name is human-readable string to represent the object
             * @example k8scluster01
             */
            name?: string;
            /** @description Network is for describing network information about the cluster */
            network?: components["schemas"]["model.K8sClusterNetworkInfo"];
            /** @description ResourceType is the type of the resource */
            resourceType?: string;
            spiderViewK8sClusterDetail?: components["schemas"]["model.SpiderClusterInfo"];
            /**
             * @description Creating, Active, Inactive, Updating, Deleting
             * @example Active
             */
            status?: components["schemas"]["model.K8sClusterStatus"];
            /** @description Storage is the CSP-side storage preparation state (abstract storage types). Set by the storage APIs. */
            storage?: components["schemas"]["model.K8sClusterStorageInfo"];
            /**
             * @description SystemLabel is for describing the Resource in a keyword (any string can be used) for special System purpose
             * @example Managed by CB-Tumblebug
             */
            systemLabel?: string;
            /**
             * @description Latest system message such as error message
             * @example Failed because ...
             */
            systemMessage?: string;
            /**
             * @description Uid is universally unique identifier for the object, used for labelSelector
             * @example wef12awefadf1221edcf
             */
            uid?: string;
            /**
             * @description Version is for kubernetes version
             * @example 1.30.1
             */
            version?: string;
        };
        "model.K8sClusterNetworkInfo": {
            keyValueList?: components["schemas"]["model.KeyValue"][];
            /**
             * @example [
             *       "sg-01"
             *     ]
             */
            securityGroupIds?: string[];
            /**
             * @example [
             *       "subnet-01"
             *     ]
             */
            subnetIds?: string[];
            /** @example vpc-01 */
            vNetId?: string;
        };
        /** @enum {string} */
        "model.K8sClusterStatus": "Creating" | "Active" | "Inactive" | "Updating" | "Deleting";
        "model.K8sClusterStorageInfo": {
            actions?: components["schemas"]["model.K8sStorageAction"][];
            /** @example Ready */
            status?: components["schemas"]["model.K8sStorageStatus"];
            storageTypes?: components["schemas"]["model.K8sStorageTypeState"][];
            updatedAt?: string;
        };
        "model.K8sNodeGroupInfo": {
            /**
             * @description CspResourceId is resource identifier managed by CSP
             * @example csp-06eb41e14121c550a
             */
            cspResourceId?: string;
            /**
             * @description CspResourceName is name assigned to the CSP resource. This name is internally used to handle the resource.
             * @example we12fawefadf1221edcf
             */
            cspResourceName?: string;
            desiredNodeSize?: number;
            /**
             * @description Id is unique identifier for the object
             * @example aws-ap-southeast-1
             */
            id?: string;
            imageId?: string;
            /**
             * @description IsInitialNodeGroup indicates whether this node group was created during cluster creation.
             *     For some CSPs (Alibaba ACK, Tencent TKE), this node group cannot be deleted independently;
             *     it is automatically removed when the cluster is deleted.
             */
            isInitialNodeGroup?: boolean;
            k8sNodes?: components["schemas"]["model.K8sNodeInfo"][];
            keyValueList?: components["schemas"]["model.KeyValue"][];
            maxNodeSize?: number;
            minNodeSize?: number;
            /**
             * @description Name is human-readable string to represent the object
             * @example aws-ap-southeast-1
             */
            name?: string;
            onAutoScaling?: boolean;
            rootDiskSize?: number;
            rootDiskType?: string;
            specId?: string;
            spiderViewK8sNodeGroupDetail?: components["schemas"]["model.SpiderNodeGroupInfo"];
            sshKeyId?: string;
            /**
             * @description Creating, Active, Inactive, Updating, Deleting
             * @example Active
             */
            status?: components["schemas"]["model.K8sNodeGroupStatus"];
        };
        /** @enum {string} */
        "model.K8sNodeGroupStatus": "Creating" | "Active" | "Inactive" | "Updating" | "Deleting";
        "model.K8sNodeInfo": {
            /**
             * @description CspResourceId is resource identifier managed by CSP
             * @example csp-06eb41e14121c550a
             */
            cspResourceId?: string;
            /**
             * @description CspResourceName is name assigned to the CSP resource. This name is internally used to handle the resource.
             * @example we12fawefadf1221edcf
             */
            cspResourceName?: string;
        };
        "model.K8sStorageAction": {
            /** @example Disabled */
            from?: string;
            /** @example Block */
            kind?: string;
            /** @example enableStorageDriver */
            step?: string;
            /** @example  */
            target?: string;
            time?: string;
            /** @example Enabled */
            to?: string;
        };
        "model.K8sStorageDriverRef": {
            /** @example ebs.csi.aws.com */
            csiDriverName?: string;
            /** @example Block */
            kind?: string;
            /** @example Addon */
            managementMode?: string;
            /** @example Enabled */
            status?: string;
        };
        /** @enum {string} */
        "model.K8sStorageStatus": "Ready" | "NotReady" | "Preparing";
        "model.K8sStorageTypeState": {
            driver?: components["schemas"]["model.K8sStorageDriverRef"];
            /** @example  */
            reason?: string;
            /** @example Ready */
            status?: components["schemas"]["model.K8sStorageStatus"];
            /** @example ssd-general */
            storageType?: string;
        };
        "model.KeyValue": {
            key?: string;
            value?: string;
        };
        "model.Location": {
            display?: string;
            latitude?: number;
            longitude?: number;
        };
        "model.ObjectStorageFeatureSupport": {
            /** @example true */
            cors?: boolean;
            /** @example true */
            presignedUrl?: boolean;
            /** @example true */
            versioning?: boolean;
        };
        "model.ObjectStorageSupportResponse": {
            /** @example objectStorage */
            resourceType?: string;
            supports?: {
                [key: string]: components["schemas"]["model.ObjectStorageFeatureSupport"];
            };
        };
        /** @enum {string} */
        "model.OSArchitecture": "arm32" | "arm64" | "arm64_mac" | "x86_32" | "x86_64" | "x86_32_mac" | "x86_64_mac" | "s390x" | "NA" | "";
        /** @enum {string} */
        "model.OSPlatform": "Linux/UNIX" | "Windows" | "NA";
        "model.RegionDetail": {
            description?: string;
            location?: components["schemas"]["model.Location"];
            regionId?: string;
            regionName?: string;
            representativeZone?: string;
            zones?: string[];
        };
        "model.RegionZoneInfo": {
            assignedRegion?: string;
            assignedZone?: string;
        };
        "model.ResourceDeleteResult": {
            /**
             * @description Descriptive message (error detail on failure, empty on success)
             * @example Cannot delete resource because it is still referenced by ...
             */
            message?: string;
            /**
             * @description Resource ID
             * @example default-shared-aws-ap-northeast-2
             */
            resourceId?: string;
            /**
             * @description Resource type (e.g., "securityGroup", "sshKey", "vNet")
             * @example securityGroup
             */
            resourceType?: string;
            /**
             * @description Whether the deletion was successful
             * @example true
             */
            success?: boolean;
        };
        "model.ResourceDeleteResults": {
            /**
             * @description Number of failed deletions
             * @example 2
             */
            failedCount?: number;
            /** @description Individual results per resource */
            results?: components["schemas"]["model.ResourceDeleteResult"][];
            /**
             * @description Number of successfully deleted resources
             * @example 8
             */
            successCount?: number;
            /**
             * @description Total number of resources processed
             * @example 10
             */
            total?: number;
        };
        "model.SecurityGroupInfo": {
            associatedObjectList?: string[];
            /** @description Conditions hold structured state observations (Ready/Synced), K8s-style */
            conditions?: components["schemas"]["model.Condition"][];
            connectionConfig?: components["schemas"]["model.ConnConfig"];
            connectionName?: string;
            /**
             * @description CspResourceId is resource identifier managed by CSP
             * @example csp-06eb41e14121c550a
             */
            cspResourceId?: string;
            /**
             * @description CspResourceName is name assigned to the CSP resource. This name is internally used to handle the resource.
             * @example we12fawefadf1221edcf
             */
            cspResourceName?: string;
            /**
             * @description DeletionRequestedAt (RFC3339) marks a deletion tombstone: non-empty means the
             *     record is kept until CSP-side removal is confirmed
             */
            deletionRequestedAt?: string;
            description?: string;
            firewallRules?: components["schemas"]["model.FirewallRuleInfo"][];
            /**
             * @description Id is unique identifier for the object
             * @example aws-ap-southeast-1
             */
            id?: string;
            isAutoGenerated?: boolean;
            keyValueList?: components["schemas"]["model.KeyValue"][];
            /**
             * @description Name is human-readable string to represent the object
             * @example aws-ap-southeast-1
             */
            name?: string;
            /** @description ResourceType is the type of the resource */
            resourceType?: string;
            /**
             * @description Status is the lifecycle status; empty is treated as Available for backward compatibility
             * @example Available
             */
            status?: string;
            /**
             * @description SystemLabel is for describing the Resource in a keyword (any string can be used) for special System purpose
             * @example Managed by CB-Tumblebug
             */
            systemLabel?: string;
            systemMessage?: string;
            /**
             * @description Uid is universally unique identifier for the object, used for labelSelector
             * @example wef12awefadf1221edcf
             */
            uid?: string;
            vNetId?: string;
        };
        "model.SecurityGroupReq": {
            connectionName: string;
            /**
             * @description CspResourceId is required to register object from CSP (option=register)
             * @example required for option=register only. ex: csp-06eb41e14121c550a
             */
            cspResourceId?: string;
            description?: string;
            /** @description validate:"required"` */
            firewallRules?: components["schemas"]["model.FirewallRuleReq"][];
            name: string;
            /** @description Optional for registration: some CSPs (e.g., Azure, Tencent, NHN) don't bind SG to VPC */
            vNetId?: string;
        };
        "model.SimpleMsg": {
            /** @example Any message */
            message?: string;
        };
        "model.SpiderAccessInfo": {
            /** @description ex) https://1.2.3.4:6443 */
            endpoint?: string;
            kubeconfig?: string;
        };
        "model.SpiderAddonsInfo": {
            keyValueList?: components["schemas"]["model.KeyValue"][];
        };
        "model.SpiderClusterInfo": {
            accessInfo?: components["schemas"]["model.SpiderAccessInfo"];
            addons?: components["schemas"]["model.SpiderAddonsInfo"];
            createdTime?: string;
            /** @description {NameId, SystemId} */
            iid?: components["schemas"]["model.IID"];
            keyValueList?: components["schemas"]["model.KeyValue"][];
            network?: components["schemas"]["model.SpiderNetworkInfo"];
            nodeGroupList?: components["schemas"]["model.SpiderNodeGroupInfo"][];
            status?: components["schemas"]["model.SpiderClusterStatus"];
            /** @description Kubernetes Version, ex) 1.23.3 */
            version?: string;
        };
        /** @enum {string} */
        "model.SpiderClusterStatus": "Creating" | "Active" | "Inactive" | "Updating" | "Deleting";
        "model.SpiderNetworkInfo": {
            keyValueList?: components["schemas"]["model.KeyValue"][];
            securityGroupIIDs?: components["schemas"]["model.IID"][];
            subnetIIDs?: components["schemas"]["model.IID"][];
            /** @description {NameId, SystemId} */
            vpcIID?: components["schemas"]["model.IID"];
        };
        "model.SpiderNodeGroupInfo": {
            /** @example 2 */
            DesiredNodeSize: number;
            /** @description {NameId, SystemId} */
            IId: components["schemas"]["model.IID"];
            /** @description VM config. */
            ImageIID: components["schemas"]["model.IID"];
            KeyPairIID: components["schemas"]["model.IID"];
            KeyValueList?: components["schemas"]["model.KeyValue"][];
            /** @example 3 */
            MaxNodeSize: number;
            /** @example 1 */
            MinNodeSize: number;
            Nodes?: components["schemas"]["model.IID"][];
            /**
             * @description Scaling config.
             * @example true
             */
            OnAutoScaling: boolean;
            /**
             * @description "", "default", "50", "1000" (GB)
             * @example 50
             */
            RootDiskSize?: string;
            /** @description "SSD(gp2)", "Premium SSD", ... */
            RootDiskType?: string;
            /** @example Active */
            Status: components["schemas"]["model.SpiderNodeGroupStatus"];
            /** @example t3.medium */
            VMSpecName: string;
        };
        /** @enum {string} */
        "model.SpiderNodeGroupStatus": "Creating" | "Active" | "Inactive" | "Updating" | "Deleting";
        "model.SshKeyInfo": {
            associatedObjectList?: string[];
            /** @description Conditions hold structured state observations (Ready/Synced), K8s-style */
            conditions?: components["schemas"]["model.Condition"][];
            connectionConfig?: components["schemas"]["model.ConnConfig"];
            connectionName?: string;
            /**
             * @description CspResourceId is resource identifier managed by CSP
             * @example csp-06eb41e14121c550a
             */
            cspResourceId?: string;
            /**
             * @description CspResourceName is name assigned to the CSP resource. This name is internally used to handle the resource.
             * @example we12fawefadf1221edcf
             */
            cspResourceName?: string;
            /**
             * @description DeletionRequestedAt (RFC3339) marks a deletion tombstone: non-empty means the
             *     record is kept until CSP-side removal is confirmed
             */
            deletionRequestedAt?: string;
            description?: string;
            fingerprint?: string;
            /**
             * @description Id is unique identifier for the object
             * @example aws-ap-southeast-1
             */
            id?: string;
            isAutoGenerated?: boolean;
            keyValueList?: components["schemas"]["model.KeyValue"][];
            /**
             * @description Name is human-readable string to represent the object
             * @example aws-ap-southeast-1
             */
            name?: string;
            privateKey?: string;
            publicKey?: string;
            /** @description ResourceType is the type of the resource */
            resourceType?: string;
            /**
             * @description Status is the lifecycle status; empty is treated as Available for backward compatibility
             * @example Available
             */
            status?: string;
            /**
             * @description SystemLabel is for describing the Resource in a keyword (any string can be used) for special System purpose
             * @example Managed by CB-Tumblebug
             */
            systemLabel?: string;
            systemMessage?: string;
            /**
             * @description Uid is universally unique identifier for the object, used for labelSelector
             * @example wef12awefadf1221edcf
             */
            uid?: string;
            username?: string;
            verifiedUsername?: string;
        };
        "model.SshKeyReq": {
            connectionName: string;
            /**
             * @description Fields for "Register existing SSH keys" feature
             *     CspResourceId is required to register object from CSP (option=register)
             */
            cspResourceId?: string;
            description?: string;
            fingerprint?: string;
            name: string;
            privateKey?: string;
            publicKey?: string;
            username?: string;
            verifiedUsername?: string;
        };
        "model.SubnetInfo": {
            bastionNodes?: components["schemas"]["model.BastionNode"][];
            conditions?: components["schemas"]["model.Condition"][];
            connectionConfig?: components["schemas"]["model.ConnConfig"];
            connectionName?: string;
            /**
             * @description CspResourceId is resource identifier managed by CSP
             * @example csp-06eb41e14121c550a
             */
            cspResourceId?: string;
            /**
             * @description CspResourceName is name assigned to the CSP resource. This name is internally used to handle the resource.
             * @example we12fawefadf1221edcf
             */
            cspResourceName?: string;
            /**
             * @description CspVNetId is vNet resource identifier managed by CSP
             * @example csp-45eb41e14121c550a
             */
            cspVNetId?: string;
            /**
             * @description CspVNetName is identifier to handle CSP vNet resource
             * @example we12fawefadf1221edcf
             */
            cspVNetName?: string;
            description?: string;
            /**
             * @description Id is unique identifier for the object
             * @example aws-ap-southeast-1
             */
            id?: string;
            ipv4_CIDR?: string;
            keyValueList?: components["schemas"]["model.KeyValue"][];
            /**
             * @description Name is human-readable string to represent the object
             * @example aws-ap-southeast-1
             */
            name?: string;
            /** @description ResourceType is the type of the resource */
            resourceType?: string;
            status?: string;
            systemMessage?: string;
            /**
             * @description Uid is universally unique identifier for the object, used for labelSelector
             * @example wef12awefadf1221edcf
             */
            uid?: string;
            zone?: string;
        };
        "model.SubnetReq": {
            /** @example subnet00 managed by CB-Tumblebug */
            description?: string;
            /** @example 10.0.1.0/24 */
            ipv4_CIDR: string;
            /** @example subnet00 */
            name: string;
            zone?: string;
        };
        "model.VNetInfo": {
            associatedObjectList?: string[];
            cidrBlock?: string;
            conditions?: components["schemas"]["model.Condition"][];
            connectionConfig?: components["schemas"]["model.ConnConfig"];
            connectionName?: string;
            /**
             * @description CspResourceId is resource identifier managed by CSP
             * @example csp-06eb41e14121c550a
             */
            cspResourceId?: string;
            /**
             * @description CspResourceName is name assigned to the CSP resource. This name is internally used to handle the resource.
             * @example we12fawefadf1221edcf
             */
            cspResourceName?: string;
            description?: string;
            /**
             * @description Id is unique identifier for the object
             * @example aws-ap-southeast-1
             */
            id?: string;
            isAutoGenerated?: boolean;
            keyValueList?: components["schemas"]["model.KeyValue"][];
            /**
             * @description Name is human-readable string to represent the object
             * @example aws-ap-southeast-1
             */
            name?: string;
            /** @description ResourceType is the type of the resource */
            resourceType?: string;
            status?: string;
            subnetInfoList?: components["schemas"]["model.SubnetInfo"][];
            /**
             * @description SystemLabel is for describing the Resource in a keyword (any string can be used) for special System purpose
             * @example Managed by CB-Tumblebug
             */
            systemLabel?: string;
            systemMessage?: string;
            /**
             * @description Uid is universally unique identifier for the object, used for labelSelector
             * @example wef12awefadf1221edcf
             */
            uid?: string;
        };
        "model.VNetReq": {
            /** @example 10.0.0.0/16 */
            cidrBlock?: string;
            /** @example aws-ap-northeast-2 */
            connectionName: string;
            /** @example vnet00 managed by CB-Tumblebug */
            description?: string;
            /** @example vnet00 */
            name: string;
            subnetInfoList?: components["schemas"]["model.SubnetReq"][];
        };
        "modelconv.ConversionReport": {
            droppedFields?: string[];
            migratedFields?: components["schemas"]["modelconv.FieldMigration"][];
            /** @example RecommendedInfra */
            targetSchemaType?: string;
            /** @example true */
            upcasted?: boolean;
        };
        "modelconv.FieldMigration": {
            /** @example targetVmInfra */
            from?: string;
            /** @example targetVmInfra */
            path?: string;
            /** @example targetInfra */
            to?: string;
        };
        "onpremisemodel.CpuProperty": {
            /** @example x86_64 */
            architecture?: string;
            /**
             * @description Number of physical cores per CPU
             * @example 18
             */
            cores: number;
            /**
             * @description Number of physical CPUs (sockets)
             * @example 2
             */
            cpus: number;
            /**
             * @description Maximum speed in GHz
             * @example 3.6
             */
            maxSpeed?: number;
            /** @example Intel(R) Xeon(R) Gold 6140 CPU @ 2.30GHz */
            model?: string;
            /**
             * @description Number of logical CPUs (threads) per CPU with hyper-threading enabled
             * @example 36
             */
            threads: number;
            /** @example GenuineIntel */
            vendor?: string;
        };
        "onpremisemodel.DiskProperty": {
            /** @description Unit GB */
            available?: number;
            label: string;
            /**
             * @description Unit GB
             * @example 1024
             */
            totalSize: number;
            /**
             * @description SSD, HDD
             * @example SSD
             */
            type: string;
            /** @description Unit GB */
            used?: number;
        };
        "onpremisemodel.DiskUtilizationProperty": {
            iops?: components["schemas"]["onpremisemodel.UtilizationStats"];
            throughputMBps?: components["schemas"]["onpremisemodel.UtilizationStats"];
        };
        "onpremisemodel.FirewallRuleProperty": {
            /** @description e.g., allow, deny */
            action?: string;
            /** @description e.g., inbound, outbound */
            direction?: string;
            /** @description e.g., "123.123.123.123/32", "123.123.123.123/24", "0.0.0.0/0" */
            dstCIDR?: string;
            /** @description e.g., "80", "80,443", "1024-65535", "*" (for all ports) */
            dstPorts?: string;
            /** @description e.g., "TCP", "UDP", "ICMP", "*" (for all protocol) */
            protocol?: string;
            /** @description e.g., "123.123.123.123/32", "123.123.123.123/24", "0.0.0.0/0" */
            srcCIDR?: string;
            /** @description e.g., "80", "80,443", "1024-65535", "*" (for all ports) */
            srcPorts?: string;
        };
        "onpremisemodel.GatewayProperty": {
            /** @description Name of the network interface associated with the gateway */
            interfaceName?: string;
            /** @description IP address of the gateway */
            ip?: string;
            /** @description Unique identifier for the machine (e.g., UUID) */
            machineId?: string;
        };
        "onpremisemodel.GpuCardProperty": {
            /**
             * @description GPU Microarchitecture (e.g., "Ampere", "Turing", "CDNA 4")
             * @example Ampere
             */
            architecture?: string;
            /**
             * @description CUDA or compute API version (e.g., "12.2", "ROCm 6.2")
             * @example 12.2
             */
            cudaVersion?: string;
            /**
             * @description Driver device index (e.g., "0", "card0", "card10")
             * @example 0
             */
            driverIndex?: string;
            /**
             * @description Installed driver version for this device
             * @example 535.129.03
             */
            driverVersion?: string;
            /**
             * @description Whether Error-Correcting Code (ECC) memory protection is enabled
             * @example true
             */
            eccEnabled?: boolean;
            /**
             * @description Available/Free memory in GB
             * @example 38
             */
            memoryFreeGB?: number;
            /**
             * @description VRAM reserved for ECC parity and system overhead in GB
             * @example 2
             */
            memoryReservedGB?: number;
            /**
             * @description Total physical VRAM capacity in GB (Total + Reserved)
             * @example 40
             */
            memoryTotalGB?: number;
            /**
             * @description Used memory in GB
             * @example 2
             */
            memoryUsedGB?: number;
            /**
             * @description Specific model for this card/chip
             * @example NVIDIA A100-PCIE-40GB
             */
            model?: string;
            /**
             * @description PCIe Bus identifier (e.g., "0000:01:00.0")
             * @example 0000:01:00.0
             */
            pciBusId?: string;
            /**
             * @description Physical PCIe slot label if available (optional)
             * @example PCIe Slot 1
             */
            slot?: string;
            /**
             * @description Accelerator type: "GPU", "NPU", "TPU" (defaults to "GPU")
             * @example GPU
             */
            type?: string;
            /**
             * @description Unique device UUID from driver (e.g., NVML GPU UUID)
             * @example GPU-12345678-abcd-ef01-2345-...
             */
            uuid?: string;
            /**
             * @description GPU Vendor (e.g., "NVIDIA", "AMD", "Intel")
             * @example NVIDIA
             */
            vendor?: string;
        };
        "onpremisemodel.K8sClusterProperty": {
            /** @description [Reference] CNI plugin name (e.g., "calico", "flannel", "cilium") */
            cniPlugin?: string;
            /** @description [Required] Cluster name */
            name: string;
            /** @description [Reference] NodePort range (e.g., "30000-32767") */
            nodePortRange?: string;
            /** @description [Reference] Pod network CIDR (e.g., "10.244.0.0/16") */
            podCIDR?: string;
            /** @description [Reference] Service network CIDR (e.g., "10.96.0.0/12") */
            serviceCIDR?: string;
            /** @description [Required] Kubernetes version (e.g., "1.29.3") */
            version: string;
        };
        "onpremisemodel.ListeningPortProperty": {
            /**
             * @description Local bind address (e.g., "0.0.0.0", "::", "127.0.0.1")
             * @example 0.0.0.0
             */
            bindAddress?: string;
            /**
             * @description Listening port number
             * @example 8080
             */
            port?: number;
            /**
             * @description Owning process name if available
             * @example nginx
             */
            processName?: string;
            /**
             * @description Transport protocol (e.g., "tcp", "udp")
             * @example tcp
             */
            protocol?: string;
        };
        "onpremisemodel.MemoryProperty": {
            /** @description Unit GiB */
            available?: number;
            /**
             * @description Unit GiB
             * @example 128
             */
            totalSize: number;
            /** @example DDR4 */
            type: string;
            /** @description Unit GiB */
            used?: number;
        };
        "onpremisemodel.NetworkDetail": {
            cidrBlocks?: string[];
            defaultGateways?: components["schemas"]["onpremisemodel.GatewayProperty"][];
        };
        "onpremisemodel.NetworkInterfaceProperty": {
            /** @description IPv4 address with prefix length (e.g., 192.168.0.21/24), instead of inet addr, Bcast, and Mask */
            ipv4CidrBlocks?: string[];
            /** @description IPv6 address with prefix length (e.g., "2001:db8::1/64") */
            ipv6CidrBlocks?: string[];
            /** @description MAC address */
            macAddress?: string;
            /** @description Maximum Transmission Unit (MTU) in bytes */
            mtu?: number;
            /** @description Interface name (e.g., eth0, ens01, enp0s3) */
            name: string;
            /** @description Interface state (e.g., UP, DOWN) */
            state?: string;
        };
        "onpremisemodel.NetworkProperty": {
            ipv4Networks?: components["schemas"]["onpremisemodel.NetworkDetail"];
            /** @description TBD */
            ipv6Networks?: components["schemas"]["onpremisemodel.NetworkDetail"];
        };
        "onpremisemodel.NlbBackendProperty": {
            /** @description "roundrobin" | "leastconn" | "source" (note only) */
            balance?: string;
            /** @description Backend section name */
            name?: string;
            /** @description "tcp" | "http" */
            protocol?: string;
            servers?: components["schemas"]["onpremisemodel.NlbServerProperty"][];
        };
        "onpremisemodel.NlbHealthCheckProperty": {
            enabled?: boolean;
            /** @description seconds; default 10 */
            interval?: number;
            /** @description 0 = same as server port */
            port?: number;
            /** @description "tcp" | "http" */
            protocol?: string;
            /** @description default 3 */
            threshold?: number;
            /** @description seconds; default 10 */
            timeout?: number;
        };
        "onpremisemodel.NlbListenerProperty": {
            /** @description "*" = all interfaces (→ PUBLIC), specific IP = INTERNAL */
            bindAddress?: string;
            /** @description Listener port (1–65535) */
            port?: number;
            /** @description "tcp" | "udp" */
            protocol?: string;
        };
        "onpremisemodel.NlbProperty": {
            backend?: components["schemas"]["onpremisemodel.NlbBackendProperty"];
            healthCheck?: components["schemas"]["onpremisemodel.NlbHealthCheckProperty"];
            /** @description MachineId of the node running HAProxy */
            hostMachineId?: string;
            listener?: components["schemas"]["onpremisemodel.NlbListenerProperty"];
            /** @description "haproxy" */
            software?: string;
        };
        "onpremisemodel.NlbServerProperty": {
            /** @description Server IP; used for IP correlation at recommendation time */
            ip?: string;
            name?: string;
            /** @description Server port */
            port?: number;
            /** @description Traffic weight (reference only) */
            weight?: number;
        };
        "onpremisemodel.NodeProperty": {
            cpu?: components["schemas"]["onpremisemodel.CpuProperty"];
            dataDisks?: components["schemas"]["onpremisemodel.DiskProperty"][];
            firewallTable?: components["schemas"]["onpremisemodel.FirewallRuleProperty"][];
            /** @description Physical GPU cards installed on the node */
            gpuCards?: components["schemas"]["onpremisemodel.GpuCardProperty"][];
            hostname?: string;
            interfaces?: components["schemas"]["onpremisemodel.NetworkInterfaceProperty"][];
            /** @description Listening TCP/UDP sockets on the node */
            listeningPorts?: components["schemas"]["onpremisemodel.ListeningPortProperty"][];
            /** @description Unique identifier for the node (e.g., UUID) */
            machineId?: string;
            memory?: components["schemas"]["onpremisemodel.MemoryProperty"];
            os?: components["schemas"]["onpremisemodel.OsProperty"];
            /** @description Outbound peer connections on the node */
            outboundPeers?: components["schemas"]["onpremisemodel.OutboundPeerProperty"][];
            /**
             * @description Node role (e.g., "control-plane", "worker", "standalone")
             * @example control-plane
             */
            role?: string;
            rootDisk?: components["schemas"]["onpremisemodel.DiskProperty"];
            routingTable?: components["schemas"]["onpremisemodel.RouteProperty"][];
            /** @description Rolled-up OTel-aligned resource utilization summary */
            utilization?: components["schemas"]["onpremisemodel.UtilizationProperty"];
        };
        "onpremisemodel.OnpremInfra": {
            /** @description TODO: Extend to a general ClusterProperty if other orchestrators (e.g., OpenShift, Rancher) are needed. */
            k8sCluster?: components["schemas"]["onpremisemodel.K8sClusterProperty"];
            network?: components["schemas"]["onpremisemodel.NetworkProperty"];
            /**
             * @description NLBs holds on-premise NLB instances (HAProxy-based), one entry per frontend-backend pair.
             *     Populated by cm-honeybee when HAProxy is detected on a node.
             *     Used exclusively by POST /recommendation/infraWithNlb; ignored by POST /recommendation/infra.
             */
            nlbs?: components["schemas"]["onpremisemodel.NlbProperty"][];
            nodes: components["schemas"]["onpremisemodel.NodeProperty"][];
        };
        "onpremisemodel.OsProperty": {
            /** @example ubuntu */
            id?: string;
            /** @example debian */
            idLike?: string;
            /** @example Ubuntu */
            name?: string;
            /**
             * @description Pretty name
             * @example Ubuntu 22.04.3 LTS
             */
            prettyName: string;
            /**
             * @description Full version string
             * @example 22.04.3 LTS (Jammy Jellyfish)
             */
            version?: string;
            /** @example jammy */
            versionCodename?: string;
            /** @example 22.04 */
            versionId?: string;
        };
        "onpremisemodel.OutboundPeerProperty": {
            /**
             * @description Number of active sockets to this endpoint
             * @example 42
             */
            connectionCount?: number;
            /**
             * @description Remote destination IP address
             * @example 10.0.1.13
             */
            dstIP?: string;
            /**
             * @description Remote destination port number
             * @example 3306
             */
            dstPort?: number;
            /**
             * @description Owning process name if available
             * @example java
             */
            processName?: string;
            /**
             * @description Transport protocol (e.g., "tcp", "udp")
             * @example tcp
             */
            protocol?: string;
        };
        "onpremisemodel.RouteProperty": {
            /** @description Destination network, expressed in CIDR format */
            destination?: string;
            /** @description Gateway address to which packets are forwarded */
            gateway?: string;
            /** @description Network interface associated with the route */
            interface?: string;
            /** @description Link state of the route (e.g., UP, DOWN) */
            linkState?: string;
            /** @description Metric value indicating the priority of the route */
            metric?: number;
            /** @description Protocol used to set the route (e.g., kernel, static) */
            protocol?: string;
            /** @description Scope of the route (e.g., global, link, host) */
            scope?: string;
            /** @description Optionally stores the source address (used for policy-based routing) */
            source?: string;
        };
        "onpremisemodel.UtilizationProperty": {
            cpu?: components["schemas"]["onpremisemodel.UtilizationStats"];
            disk?: components["schemas"]["onpremisemodel.DiskUtilizationProperty"];
            gpu?: components["schemas"]["onpremisemodel.UtilizationStats"];
            memory?: components["schemas"]["onpremisemodel.UtilizationStats"];
            /** @example 450 */
            netEgressGBPerMonth?: number;
            /** @example otel */
            source?: string;
            /** @example 14 */
            windowDays?: number;
        };
        "onpremisemodel.UtilizationStats": {
            /** @example 0.22 */
            avg?: number;
            /** @example 0.84 */
            max?: number;
            /** @example 0.68 */
            p95?: number;
        };
        "rdbmsmodel.CloudProperty": {
            /**
             * @description Cloud service provider (e.g., aws, azure, gcp, ncp, alibaba, etc.)
             * @example aws
             */
            csp?: string;
            /**
             * @description Region identifier
             * @example ap-northeast-2
             */
            region?: string;
            /**
             * @description Optional Zone identifier
             * @example ap-northeast-2a
             */
            zone?: string;
        };
        "rdbmsmodel.Condition": {
            lastTransitionTime?: string;
            message?: string;
            reason?: string;
            status?: string;
            type?: string;
        };
        "rdbmsmodel.ConnConfig": {
            configName?: string;
            credentialHolder?: string;
            credentialName?: string;
            driverName?: string;
            providerName?: string;
            regionDetail?: components["schemas"]["rdbmsmodel.RegionDetail"];
            regionRepresentative?: boolean;
            regionZoneInfo?: components["schemas"]["rdbmsmodel.RegionZoneInfo"];
            regionZoneInfoName?: string;
            verified?: boolean;
        };
        "rdbmsmodel.CpuProperty": {
            /** @example x86_64 */
            architecture?: string;
            /**
             * @description Number of physical cores per CPU
             * @example 2
             */
            cores: number;
            /**
             * @description Number of physical CPUs (sockets)
             * @example 1
             */
            cpus: number;
            /**
             * @description Maximum speed in GHz
             * @example 3.6
             */
            maxSpeed?: number;
            /** @example Intel(R) Xeon(R) Gold 6140 CPU @ 2.30GHz */
            model?: string;
            /**
             * @description Number of logical CPUs (threads) per CPU
             * @example 2
             */
            threads: number;
            /** @example GenuineIntel */
            vendor?: string;
        };
        "rdbmsmodel.DBEngineProperty": {
            /**
             * @description "mysql", "mariadb", "postgresql"
             * @example mysql
             */
            engine: string;
            /**
             * @description e.g. "8.0", "10.5"
             * @example 8.0
             */
            engineVersion: string;
            /**
             * @description DB port (default: 3306)
             * @example 3306
             */
            port?: number;
            /**
             * @description "primary" (writer), "replica" (reader), "standalone"
             * @example primary
             */
            role?: string;
        };
        "rdbmsmodel.DBNodeProperty": {
            cpu: components["schemas"]["rdbmsmodel.CpuProperty"];
            dataDisks?: components["schemas"]["rdbmsmodel.DiskProperty"][];
            /** @example db-node-01 */
            hostname?: string;
            /** @example node-550e8400-e29b-41d4-a716-446655440000 */
            machineId?: string;
            memory: components["schemas"]["rdbmsmodel.MemoryProperty"];
            rootDisk?: components["schemas"]["rdbmsmodel.DiskProperty"];
        };
        "rdbmsmodel.DiskProperty": {
            /** @description Unit GB */
            available?: number;
            /** @example / */
            label?: string;
            /**
             * @description Unit GB
             * @example 100
             */
            totalSize: number;
            /**
             * @description SSD, HDD
             * @example SSD
             */
            type: string;
            /** @description Unit GB */
            used?: number;
        };
        "rdbmsmodel.InnerDatabaseProperty": {
            /** @example utf8mb4 */
            characterSet?: string;
            /** @example utf8mb4_unicode_ci */
            collation?: string;
            /** @example sampledb */
            databaseName: string;
            /** @example 150000 */
            rowCount?: number;
            /** @example 512.5 */
            sizeMb?: number;
            /** @example 24 */
            tableCount?: number;
        };
        "rdbmsmodel.KeyValue": {
            key?: string;
            value?: string;
        };
        "rdbmsmodel.Location": {
            display?: string;
            latitude?: number;
            longitude?: number;
        };
        "rdbmsmodel.MemoryProperty": {
            /** @description Unit GiB */
            available?: number;
            /**
             * @description Unit GiB
             * @example 4
             */
            totalSize: number;
            /** @example DDR4 */
            type?: string;
            /** @description Unit GiB */
            used?: number;
        };
        "rdbmsmodel.RDBMSAdminUserNameRequirement": {
            fixedValue?: string;
            note?: string;
            reservedValues?: string[];
        };
        "rdbmsmodel.RDBMSAdminUserPasswordRequirement": {
            forbidsSpecialChar?: boolean;
            maxLength?: number;
            minLength?: number;
            note?: string;
            requiresSpecialChar?: boolean;
        };
        "rdbmsmodel.RDBMSCACertificate": {
            isSelfSigned?: boolean;
            issuer?: string;
            notAfter?: string;
            pem?: string;
            subject?: string;
        };
        "rdbmsmodel.RDBMSCapabilityResponse": {
            /** @example rdbms */
            resourceType?: string;
            supports?: components["schemas"]["rdbmsmodel.RDBMSMetaInfo"];
        };
        "rdbmsmodel.RDBMSCreateRequest": {
            /** @example admin */
            adminUserName: string;
            /** @example Password123! */
            adminUserPassword: string;
            /** @example false */
            autoFillDefaults?: boolean;
            /** @example 7 */
            backupRetentionDays?: number;
            /** @example aws-ap-northeast-2 */
            connectionName: string;
            /**
             * @example mysql
             * @enum {string}
             */
            dbEngine: "mysql" | "mariadb";
            /** @example 8.0 */
            dbEngineVersion?: string;
            /** @example db.t3.medium */
            dbInstanceSpec?: string;
            /** @example false */
            deletionProtection?: boolean;
            /** @example managed by CB-Tumblebug */
            description?: string;
            /** @example false */
            highAvailability?: boolean;
            /** @example 3000 */
            iops?: string;
            /** @example rdbms-01 */
            name: string;
            /** @example false */
            ncpDBACGToAllowAllInbound?: boolean;
            /** @example false */
            nhnDBSGToAllowAllInbound?: boolean;
            /** @example false */
            publicAccess?: boolean;
            /**
             * @example [
             *       "sg-01"
             *     ]
             */
            securityGroupIds?: string[];
            /** @example 100 */
            storageSize?: number;
            /** @example gp3 */
            storageType?: string;
            /**
             * @example [
             *       "subnet-01"
             *     ]
             */
            subnetIds?: string[];
            tagList?: components["schemas"]["rdbmsmodel.KeyValue"][];
            /** @example vnet-01 */
            vNetId: string;
        };
        "rdbmsmodel.RDBMSCSPSupportInfo": {
            /**
             * @example cspNativeApi
             * @enum {string}
             */
            dbOperationMethod?: "cspNativeApi" | "sqlFallback";
            /** @example Storage type selection is not supported on this CSP. */
            note?: string;
            /** @example true */
            storageTypeSelectable?: boolean;
            /** @example true */
            supported?: boolean;
            /**
             * @example [
             *       "mysql",
             *       "mariadb"
             *     ]
             */
            supportedDBEngines?: string[];
            /** @example true */
            supportsTag?: boolean;
        };
        "rdbmsmodel.RDBMSDatabaseCreateReq": {
            /**
             * @description Charset is the optional character set for the new database (MySQL/MariaDB only, e.g., "utf8mb4").
             * @example utf8mb4
             */
            charset?: string;
            /**
             * @description Collation is the optional collation for the new database (MySQL/MariaDB only, e.g., "utf8mb4_unicode_ci").
             * @example utf8mb4_unicode_ci
             */
            collation?: string;
            /** @example sampledb */
            databaseName: string;
        };
        "rdbmsmodel.RDBMSDatabaseListResponse": {
            /**
             * @example [
             *       "sampledb"
             *     ]
             */
            databases?: string[];
        };
        "rdbmsmodel.RDBMSDatabaseRequirement": {
            maxDatabaseNameLength?: number;
            note?: string;
            reservedDatabaseNames?: string[];
        };
        "rdbmsmodel.RDBMSDBInstanceSpecInfo": {
            /** @example 4096 */
            memSizeMiB?: string;
            /** @example db.t3.medium */
            name?: string;
            storageSizeRangeGB?: components["schemas"]["rdbmsmodel.StorageSizeRange"];
            /** @example 2.5 */
            vCpuClockGHz?: string;
            /** @example 2 */
            vCpuCount?: string;
        };
        "rdbmsmodel.RDBMSDBMSRequirement": {
            defaultPort?: number;
            /** @description DeprecatedVersions lists engine versions that are deprecated by the CSP and discouraged for new deployments. */
            deprecatedVersions?: string[];
            /** @description EndOfLifeVersions lists engine versions that have reached official End of Life (EOL) and cannot be provisioned. */
            endOfLifeVersions?: string[];
            maxStorageSize?: number;
            maxStorageSizeGB?: number;
            minStorageSize?: number;
            minStorageSizeGB?: number;
            note?: string;
            referenceDBInstanceSpec?: string;
            referenceEngineVersion?: string;
        };
        "rdbmsmodel.RDBMSInfo": {
            /** @example 7 */
            backupRetentionDays?: number;
            /** @example 03:00 */
            backupTime?: string;
            conditions?: components["schemas"]["rdbmsmodel.Condition"][];
            connectionConfig?: components["schemas"]["rdbmsmodel.ConnConfig"];
            connectionName?: string;
            cspResourceId?: string;
            cspResourceName?: string;
            /** @example mysql */
            dbEngine?: string;
            /** @example 8.0 */
            dbEngineVersion?: string;
            /** @example db.t3.medium */
            dbInstanceSpec?: string;
            /**
             * @example Primary
             * @enum {string}
             */
            dbInstanceType?: "Primary" | "ReadReplica";
            /** @example false */
            deletionProtection?: boolean;
            deletionRequestedAt?: string;
            description?: string;
            encryption?: boolean;
            /** @example rdbms-01.xxxx.rds.amazonaws.com:3306 */
            endpoint?: string;
            /** @example false */
            highAvailability?: boolean;
            /** @example rdbms-01 */
            id?: string;
            /** @example 3000 */
            iops?: string;
            keyValueList?: components["schemas"]["rdbmsmodel.KeyValue"][];
            /** @example rdbms-01 */
            name?: string;
            ncpDBACGToAllowAllInbound?: boolean;
            nhnDBSGToAllowAllInbound?: boolean;
            /** @example false */
            publicAccess?: boolean;
            /** @example rdbms */
            resourceType?: string;
            securityGroupIds?: string[];
            status?: string;
            /** @example 100 */
            storageSize?: number;
            /** @example gp3 */
            storageType?: string;
            subnetIds?: string[];
            systemMessage?: string;
            tagList?: components["schemas"]["rdbmsmodel.KeyValue"][];
            /** @example wef12awefadf1221edcf */
            uid?: string;
            vNetId?: string;
        };
        "rdbmsmodel.RDBMSListResponse": {
            rdbms?: components["schemas"]["rdbmsmodel.RDBMSInfo"][];
        };
        "rdbmsmodel.RDBMSMetaInfo": {
            adminUserNameRequirement?: components["schemas"]["rdbmsmodel.RDBMSAdminUserNameRequirement"];
            adminUserPasswordRequirement?: components["schemas"]["rdbmsmodel.RDBMSAdminUserPasswordRequirement"];
            backupRetentionRange?: string;
            /** @example aws-ap-northeast-2 */
            connectionName?: string;
            databaseRequirements?: components["schemas"]["rdbmsmodel.RDBMSDatabaseRequirement"];
            /** @example mysql */
            dbEngine?: string;
            /**
             * @example [
             *       "db.t3.medium"
             *     ]
             */
            dbInstanceSpecOptions?: string[];
            dbInstanceSpecs?: components["schemas"]["rdbmsmodel.RDBMSDBInstanceSpecInfo"][];
            dbmsRequirements?: {
                [key: string]: components["schemas"]["rdbmsmodel.RDBMSDBMSRequirement"];
            };
            /** @example cspNativeApi */
            dbOperationMethod?: string;
            /** @example gp3 */
            defaultStorageType?: string;
            liveSupportedEngines?: string[];
            notes?: components["schemas"]["rdbmsmodel.RDBMSNotes"];
            /** @example aws */
            providerName?: string;
            /** @example ap-northeast-2 */
            regionName?: string;
            /** @example true */
            requiresSecurityGroup?: boolean;
            /** @example true */
            requiresSubnet?: boolean;
            staticFields?: components["schemas"]["rdbmsmodel.StaticFieldNote"][];
            storageSizeRangeGB?: components["schemas"]["rdbmsmodel.StorageSizeRange"];
            storageTypeGuidance?: {
                [key: string]: components["schemas"]["rdbmsmodel.StorageTypeNote"];
            };
            /**
             * @example [
             *       "gp2",
             *       "gp3"
             *     ]
             */
            storageTypeOptions?: string[];
            /**
             * @example [
             *       "8.0",
             *       "8.4"
             *     ]
             */
            supportedVersions?: string[];
            /** @example true */
            supportsBackup?: boolean;
            /** @example true */
            supportsDeletionProtection?: boolean;
            /** @example true */
            supportsEncryption?: boolean;
            /** @example true */
            supportsHighAvailability?: boolean;
            /** @example true */
            supportsPublicAccess?: boolean;
            /** @example true */
            supportsStorageSizeConfiguration?: boolean;
            /** @example true */
            supportsStorageTypeSelection?: boolean;
            /** @example true */
            supportsTag?: boolean;
        };
        "rdbmsmodel.RDBMSNotes": {
            storageTypes?: components["schemas"]["rdbmsmodel.StorageTypeNote"][];
        };
        "rdbmsmodel.RDBMSSecureTransportInfo": {
            caCertificate?: components["schemas"]["rdbmsmodel.RDBMSCACertificate"];
            caCertificateError?: string;
            /** @example true */
            enforced?: boolean;
            /** @example mysql */
            engine?: string;
            /** @example VERIFY_IDENTITY */
            recommendedSSLMode?: string;
            /** @example ON */
            requireSecureTransport?: string;
            /** @example REQUIRE SSL */
            rules?: string;
            /** @example ECDHE-RSA-AES128-GCM-SHA256 */
            tlsCipher?: string;
            /** @example true */
            tlsInUse?: boolean;
        };
        "rdbmsmodel.RDBMSSupportResponse": {
            /** @example rdbms */
            resourceType?: string;
            supports?: {
                [key: string]: components["schemas"]["rdbmsmodel.RDBMSCSPSupportInfo"];
            };
        };
        "rdbmsmodel.RecommendedRDBMS": {
            /** @description Human-readable summary */
            description?: string;
            /** @description "recommended", "partial", "failed" */
            status?: string;
            targetCloud?: components["schemas"]["rdbmsmodel.CloudProperty"];
            targetRDBMSInstances?: components["schemas"]["rdbmsmodel.TargetRDBMSInstance"][];
            /** @description CSP feature-support warnings */
            warnings?: string[];
        };
        "rdbmsmodel.RegionDetail": {
            description?: string;
            location?: components["schemas"]["rdbmsmodel.Location"];
            regionId?: string;
            regionName?: string;
            representativeZone?: string;
            zones?: string[];
        };
        "rdbmsmodel.RegionZoneInfo": {
            assignedRegion?: string;
            assignedZone?: string;
        };
        "rdbmsmodel.SourceRDBMSProperty": {
            /** @description DBEngine represents the database engine software (type, version, port, role, HA). */
            dbEngine: components["schemas"]["rdbmsmodel.DBEngineProperty"];
            /** @description DBNode represents the underlying host/server infrastructure specs (CPU, Memory, Disks). */
            dbNode: components["schemas"]["rdbmsmodel.DBNodeProperty"];
            /**
             * @description Description is an optional free-form note or business purpose.
             * @example Production billing service master database
             */
            description?: string;
            /**
             * @description DisplayName is an optional human-friendly alias or cloud DB identifier (e.g. "billing-db").
             * @example billing-db
             */
            displayName?: string;
            /** @description InnerDatabases lists the logical tenant databases residing inside this RDBMS instance. */
            innerDatabases?: components["schemas"]["rdbmsmodel.InnerDatabaseProperty"][];
        };
        "rdbmsmodel.StaticFieldNote": {
            /** @example storageSizeRange */
            field?: string;
            /** @example Static fallback value */
            note?: string;
        };
        "rdbmsmodel.StorageSizeRange": {
            /** @example 1000 */
            max?: number;
            /** @example 10 */
            min?: number;
        };
        "rdbmsmodel.StorageTypeNote": {
            /**
             * @example [
             *       "rds.mysql.*"
             *     ]
             */
            compatibleSpecs?: string[];
            /** @example Requires 'iops' parameter (e.g., '3000') */
            constraints?: string;
            /** @example Cost-effective, 3000 baseline IOPS, recommended for general workloads */
            description?: string;
            /** @example General Purpose SSD v3 */
            displayName?: string;
            /**
             * @example [
             *       "mysql.n4.*"
             *     ]
             */
            incompatibleSpecs?: string[];
            iopsRange?: components["schemas"]["rdbmsmodel.StorageSizeRange"];
            /** @example 65536 */
            maxSize?: number;
            /** @example 65536 */
            maxSizeGB?: number;
            /** @example 100 */
            minSize?: number;
            /** @example 100 */
            minSizeGB?: number;
            /**
             * @example recommended
             * @enum {string}
             */
            recommendationLevel?: "legacy" | "standard" | "recommended" | "premium";
            /** @example true */
            recommended?: boolean;
            /** @example true */
            requiresIops?: boolean;
            /** @example gp3 */
            storageType?: string;
        };
        "rdbmsmodel.TargetDatabase": {
            /** @example utf8mb4 */
            charset?: string;
            /** @example utf8mb4_unicode_ci */
            collation?: string;
            /** @example order_db */
            databaseName: string;
        };
        "rdbmsmodel.TargetRDBMSInstance": {
            /**
             * @description Admin Credentials
             * @example dbadmin
             */
            adminUserName: string;
            /** @example Password123! */
            adminUserPassword?: string;
            /** @example 7 */
            backupRetentionDays?: number;
            /** @description Optional Inner Databases to create after instance provisioning */
            databases?: components["schemas"]["rdbmsmodel.TargetDatabase"][];
            /**
             * @description Target Engine & Version
             * @example mysql
             */
            dbEngine: string;
            /** @example 8.0 */
            dbEngineVersion?: string;
            /**
             * @description Target Spec & Storage
             * @example db.t3.medium
             */
            dbInstanceSpec?: string;
            /** @example false */
            deletionProtection?: boolean;
            /**
             * @description Availability & Protection
             * @example false
             */
            highAvailability?: boolean;
            /** @example 3000 */
            iops?: string;
            /** @example false */
            ncpDBACGToAllowAllInbound?: boolean;
            /**
             * @description CSP-Specific Options
             * @example true
             */
            nhnDBSGToAllowAllInbound?: boolean;
            /** @example true */
            publicAccess?: boolean;
            /**
             * @description Target instance name (supports Late-Binding nameSeed)
             * @example mig-rdbms-01
             */
            rdbmsName: string;
            /**
             * @example [
             *       "[\"sg-01\"]"
             *     ]
             */
            securityGroupIds?: string[];
            /**
             * @description Source traceability
             * @example prod-mysql-01
             */
            sourceInstanceName?: string;
            /** @example 550e8400-e29b-41d4-a716-446655440000 */
            sourceMachineId?: string;
            /**
             * @description Disk size in GB
             * @example 100
             */
            storageSize?: number;
            /** @example gp3 */
            storageType?: string;
            /**
             * @example [
             *       "[\"subnet-01\"",
             *       "\"subnet-02\"]"
             *     ]
             */
            subnetIds?: string[];
            /**
             * @description Network & Access
             * @example vnet-01
             */
            vNetId?: string;
        };
        "recommendation.TargetPreferences": {
            /** @example dbadmin */
            adminUserName?: string;
            /** @example 0 */
            backupRetentionDays?: number;
            /** @example false */
            highAvailability?: boolean;
            /** @example false */
            ncpDBACGToAllowAllInbound?: boolean;
            /** @example false */
            nhnDBSGToAllowAllInbound?: boolean;
            /** @example true */
            publicAccess?: boolean;
        };
        "report.ComponentCost": {
            /** @example cm-nfs (migrated) */
            componentName?: string;
            /** @example 64.8 */
            costPercentage?: number;
            /** @example 247.68 */
            monthlyCost?: number;
            /** @example c5a.2xlarge */
            specName?: string;
        };
        "report.CostSummary": {
            costByComponent?: components["schemas"]["report.ComponentCost"][];
            /** @example 12.75 */
            totalDailyCost?: number;
            /** @example 0.5312 */
            totalHourlyCost?: number;
            /** @example 382.46 */
            totalMonthlyCost?: number;
            /** @example 4589.52 */
            totalYearlyCost?: number;
        };
        "report.ExcludedWorkerItem": {
            /** @example k8s-master-01 */
            hostname?: string;
            /** @example Control-plane abstracted into CSP managed control plane */
            reason?: string;
            /** @example control-plane */
            role?: string;
        };
        "report.ExecutiveSummary": {
            /** @example 0 */
            failedNlbs?: number;
            /** @example 0 */
            failedServers?: number;
            /** @example 1 */
            migratedNlbs?: number;
            /** @example 2 */
            migratedServers?: number;
            /** @example Completed */
            migrationStatus?: string;
            /** @example 382.46 */
            monthlyCostUsd?: number;
            /** @example Completed */
            nlbMigrationStatus?: string;
            /** @example AWS */
            targetCloud?: string;
            /** @example ap-northeast-2 */
            targetRegion?: string;
            /** @example 1 */
            totalNlbs?: number;
            /** @example 2 */
            totalServers?: number;
            /** @example 2 */
            totalSourceGpus?: number;
            /** @example 2 */
            totalTargetGpus?: number;
        };
        "report.IPMapping": {
            /** @example cm-nfs */
            sourceHostname?: string;
            /** @example 172.29.0.102 */
            sourceIp?: string;
            /** @example 192.168.110.167 */
            targetPrivateIp?: string;
            /** @example 43.201.85.138 */
            targetPublicIp?: string;
        };
        "report.K8sExecutiveSummary": {
            /** @example Completed */
            migrationStatus?: string;
            /** @example 221.76 */
            monthlyCostUsd?: number;
            /** @example on-prem-k8s */
            sourceClusterName?: string;
            /** @example 3 */
            sourceTotalNodes?: number;
            /** @example 2 */
            sourceWorkerNodes?: number;
            /** @example AWS */
            targetCloud?: string;
            /** @example mig-k8s-cluster */
            targetClusterName?: string;
            /** @example 1 */
            targetNodeGroupCount?: number;
            /** @example ap-northeast-2 */
            targetRegion?: string;
            /** @example 2 */
            targetTotalNodes?: number;
        };
        "report.K8sMigrationReport": {
            costSummary?: components["schemas"]["report.CostSummary"];
            excludedWorkers?: components["schemas"]["report.ExcludedWorkerItem"][];
            executiveSummary?: components["schemas"]["report.K8sExecutiveSummary"];
            metadata?: components["schemas"]["report.ReportMetadata"];
            nodeGroupMappings?: components["schemas"]["report.WorkerNodeGroupMapping"][];
            recommendations?: components["schemas"]["report.Recommendation"][];
            resourceComparison?: components["schemas"]["report.K8sResourceComparison"];
            sizingAnalysis?: components["schemas"]["report.WorkerSizingItem"][];
            sourceDetails?: components["schemas"]["summary.SourceInfraSummary"];
            targetDetails?: components["schemas"]["summary.TargetK8sInfraSummary"];
            versionAnalysis?: components["schemas"]["report.K8sVersionAnalysis"];
        };
        "report.K8sResourceComparison": {
            memoryGibDelta?: components["schemas"]["report.ResourceChange"];
            storageGbDelta?: components["schemas"]["report.ResourceChange"];
            vcpuDelta?: components["schemas"]["report.ResourceChange"];
            workerCountDelta?: components["schemas"]["report.ResourceChange"];
        };
        "report.K8sVersionAnalysis": {
            /** @example Upgraded to target CSP supported minimum stable version */
            notes?: string;
            /** @example 1.28.0 */
            sourceVersion?: string;
            /** @example 1.34 */
            targetVersion?: string;
            /** @example Upgraded (Compatible) */
            upgradeStatus?: string;
        };
        "report.MigrationReport": {
            costSummary?: components["schemas"]["report.CostSummary"];
            executiveSummary?: components["schemas"]["report.ExecutiveSummary"];
            metadata?: components["schemas"]["report.ReportMetadata"];
            migrationMappings?: components["schemas"]["report.SourceTargetMapping"][];
            networkAnalysis?: components["schemas"]["report.NetworkMigrationAnalysis"];
            nlbMappings?: components["schemas"]["report.NlbMigrationMapping"][];
            recommendations?: components["schemas"]["report.Recommendation"][];
            securityAnalysis?: components["schemas"]["report.SecurityMigrationAnalysis"];
            sourceDetails?: components["schemas"]["summary.SourceInfraSummary"];
            targetDetails?: components["schemas"]["summary.TargetInfraSummary"];
        };
        "report.NetworkChange": {
            /** @example Public IP Added */
            changeType?: string;
            /** @example Added public IP for internet access */
            description?: string;
            /** @example 172.29.0.102 */
            sourceIp?: string;
            /** @example 192.168.110.167 */
            targetPrivateIp?: string;
            /** @example 43.201.85.138 */
            targetPublicIp?: string;
        };
        "report.NetworkMigrationAnalysis": {
            cidrPreserved?: boolean;
            description?: string;
            ipMappings?: components["schemas"]["report.IPMapping"][];
            sourceNetwork?: components["schemas"]["report.SourceNetworkInfo"];
            targetNetwork?: components["schemas"]["report.TargetNetworkInfo"];
        };
        "report.NlbBackendNodeMapping": {
            /** @example ip-10-0-1-221 */
            sourceHostname?: string;
            /** @example 10.0.1.221 */
            sourceIp?: string;
            /** @example ec2d32b5-98fb-5a96-7913-d3db1ec18932 */
            sourceMachineId?: string;
            /** @example 8086 */
            sourcePort?: number;
            /** @example influx1 */
            sourceServerName?: string;
            /** @example Running */
            status?: string;
            /** @example i-0dee049fb9412465b */
            targetCspVmId?: string;
            /** @example 8086 */
            targetPort?: string;
            /** @example 10.0.1.221 */
            targetPrivateIp?: string;
            /** @example 13.125.79.237 */
            targetPublicIp?: string;
            /** @example my01-ng-influxdb-back-1 */
            targetVmName?: string;
        };
        "report.NlbMigrationMapping": {
            backendNodeMappings?: components["schemas"]["report.NlbBackendNodeMapping"][];
            /** @example my01-ng-ec268ed7-821e-9d73-e79f-961262161624-1 */
            hostNodeTargetVmName?: string;
            /** @example 1 */
            mappingId?: number;
            /** @example Migrated */
            migrationStatus?: string;
            notes?: string[];
            sourceNlb?: components["schemas"]["summary.SourceNlbInfo"];
            targetNlb?: components["schemas"]["summary.SummaryNlbInfo"];
        };
        "report.Recommendation": {
            actionItems?: string[];
            /** @example Cost Optimization */
            category?: string;
            /** @example Reserved Instances can save up to 35% (~$248/month) */
            description?: string;
            /**
             * @description High, Medium, Low
             * @example High
             */
            priority?: string;
            /** @example Consider Reserved Instances */
            title?: string;
        };
        "report.ReportMetadata": {
            /** @example 2025-11-04T10:30:00Z */
            generatedAt?: string;
            /** @example infra01 */
            infraId?: string;
            /** @example mig01/mmci01 */
            migrationId?: string;
            /** @example mig01 */
            namespace?: string;
            /** @example 1.0 */
            reportVersion?: string;
        };
        "report.ResourceChange": {
            /**
             * @description Multiplier or percentage
             * @example 4
             */
            changeRatio?: number;
            /**
             * @description Upgrade, Downgrade, Same, Added, Removed
             * @example Upgrade
             */
            changeType?: string;
            /** @example +6 cores (4x upgrade) */
            description?: string;
            /** @example CPU */
            resourceType?: string;
            /** @example 2 cores */
            sourceValue?: string;
            /** @example 8 vCPU */
            targetValue?: string;
        };
        "report.ResourceChangeAnalysis": {
            cpuChange?: components["schemas"]["report.ResourceChange"];
            gpuChange?: components["schemas"]["report.ResourceChange"];
            memoryChange?: components["schemas"]["report.ResourceChange"];
            networkChange?: components["schemas"]["report.NetworkChange"];
            securityChange?: components["schemas"]["report.SecurityChange"];
            storageChange?: components["schemas"]["report.ResourceChange"];
        };
        "report.SecurityChange": {
            /** @example Converted */
            conversionStatus?: string;
            /** @example Converted 3 iptables rules to AWS Security Group */
            description?: string;
            /** @example 3 */
            sourceRules?: number;
            /** @example 6 */
            targetRules?: number;
        };
        "report.SecurityConversion": {
            /** @example iptables to AWS SG */
            conversionType?: string;
            /** @example cm-nfs */
            sourceHostname?: string;
            /** @example 3 */
            sourceRules?: number;
            /** @example Converted */
            status?: string;
            /** @example 6 */
            targetRules?: number;
            /** @example mig-sg-02 */
            targetSgName?: string;
        };
        "report.SecurityMigrationAnalysis": {
            conversions?: components["schemas"]["report.SecurityConversion"][];
            summary?: string;
        };
        "report.SourceNetworkInfo": {
            /** @example 192.168.110.0/24 */
            cidr?: string;
            /** @example 2 */
            connectedServers?: number;
            /** @example 192.168.110.254 */
            gateway?: string;
        };
        "report.SourceServerBrief": {
            /** @example Intel(R) Xeon(R) CPU E5-2680 v4 @ 2.40GHz */
            cpuModel?: string;
            /** @example 1 */
            cpus?: number;
            /** @example 16 */
            cpuThreads?: number;
            /** @example 1093 */
            diskGb?: number;
            /** @example HDD */
            diskType?: string;
            /** @example 3 */
            firewallRules?: number;
            /** @example 1 */
            gpuCount?: number;
            /** @example 1 x NVIDIA A100-PCIE-40GB */
            gpuSummary?: string;
            /** @example cm-nfs */
            hostname?: string;
            /** @example 0036e4b9-c8b4-e811-906e-000ffee02d5c */
            machineId?: string;
            /** @example 16 */
            memoryGb?: number;
            /** @example Ubuntu 22.04 */
            osName?: string;
            /** @example 172.29.0.102 */
            primaryIp?: string;
        };
        "report.SourceTargetMapping": {
            /** @example 247.68 */
            costPerMonth?: number;
            /** @example 1 */
            mappingId?: number;
            /** @example Success */
            migrationStatus?: string;
            resourceChanges?: components["schemas"]["report.ResourceChangeAnalysis"];
            sourceServer?: components["schemas"]["report.SourceServerBrief"];
            targetVM?: components["schemas"]["report.TargetVMBrief"];
        };
        "report.TargetNetworkInfo": {
            /** @example vpc-0200cd398ed7c7f17 */
            cspVnetId?: string;
            /** @example 192.168.110.0/24 */
            subnetCidr?: string;
            /** @example 192.168.96.0/19 */
            vnetCidr?: string;
            /** @example mig-vnet-01 */
            vnetName?: string;
        };
        "report.TargetVMBrief": {
            /** @example 2 */
            dataDiskCount?: number;
            /** @example 500 */
            dataDiskTotalGb?: number;
            /** @example 1 */
            gpuCount?: number;
            /** @example 1 x Tesla T4 (16 GB) */
            gpuSummary?: string;
            /** @example i-093b4b7c722ed9ec5 */
            instanceId?: string;
            /** @example migrated-0036e4b9-c8b4-e811-906e-000ffee02d5c-1 */
            instanceName?: string;
            /** @example 16 */
            memoryGb?: number;
            /** @example 192.168.110.167 */
            privateIp?: string;
            /** @example 43.201.85.138 */
            publicIp?: string;
            /** @example 50 */
            rootDiskGb?: number;
            /** @example gp3 */
            rootDiskType?: string;
            /**
             * @example [
             *       "mig-sg-02"
             *     ]
             */
            securityGroups?: string[];
            /** @example 0036e4b9-c8b4-e811-906e-000ffee02d5c */
            sourceMachineId?: string;
            /** @example c5a.2xlarge */
            specName?: string;
            /** @example Running */
            status?: string;
            /** @example 8 */
            vcpus?: number;
        };
        "report.WorkerNodeGroupMapping": {
            assignedWorkers?: components["schemas"]["report.SourceServerBrief"][];
            /** @example workers1 */
            nodeGroupName?: string;
            /** @example 2 */
            targetNodeCount?: number;
            /** @example c5a.xlarge */
            targetSpecId?: string;
        };
        "report.WorkerSizingItem": {
            /** @example Upscaled to minimum viable K8s worker floor (2vCPU / 4GiB) */
            sizingReason?: string;
            /** @example 2 */
            sourceMemoryGb?: number;
            /** @example 1 */
            sourceVcpu?: number;
            /** @example 8 */
            targetMemoryGb?: number;
            /** @example c5a.xlarge */
            targetSpecId?: string;
            /** @example 4 */
            targetVcpu?: number;
            /** @example k8s-worker-01 */
            workerHostname?: string;
        };
        "resource.RestGetAllSecurityGroupResponse": {
            securityGroup?: components["schemas"]["model.SecurityGroupInfo"][];
        };
        "resource.RestGetAllSshKeyResponse": {
            sshKey?: components["schemas"]["model.SshKeyInfo"][];
        };
        "resource.RestGetAllVNetResponse": {
            vNet?: components["schemas"]["model.VNetInfo"][];
        };
        "storagemodel.CloudProperty": {
            /**
             * @description Cloud service provider (e.g., aws, azure, gcp, ncp, alibaba)
             * @example aws
             */
            csp?: string;
            /**
             * @description Region identifier
             * @example ap-northeast-2
             */
            region?: string;
        };
        "storagemodel.Condition": {
            lastTransitionTime?: string;
            message?: string;
            reason?: string;
            status?: string;
            type?: string;
        };
        "storagemodel.ConnConfig": {
            configName?: string;
            credentialHolder?: string;
            credentialName?: string;
            driverName?: string;
            providerName?: string;
            regionDetail?: components["schemas"]["storagemodel.RegionDetail"];
            regionRepresentative?: boolean;
            regionZoneInfo?: components["schemas"]["storagemodel.RegionZoneInfo"];
            regionZoneInfoName?: string;
            verified?: boolean;
        };
        "storagemodel.CORSRule": {
            /** @description Allowed headers (e.g., ["*"], ["Content-Type"]) */
            allowedHeader?: string[];
            /** @description Allowed HTTP methods (e.g., ["GET", "PUT", "POST"]) */
            allowedMethod: string[];
            /** @description Allowed origins (e.g., ["*"], ["https://example.com"]) */
            allowedOrigin: string[];
            /** @description Headers exposed to the browser (e.g., ["ETag"]) */
            exposeHeader?: string[];
            /** @description Preflight response cache duration in seconds */
            maxAgeSeconds?: number;
        };
        "storagemodel.IdList": {
            idList?: string[];
        };
        "storagemodel.Location": {
            display?: string;
            latitude?: number;
            longitude?: number;
        };
        "storagemodel.Object": {
            /** @example 9b2cf535f27731c974343645a3985328 */
            eTag?: string;
            /** @example test-object.txt */
            key?: string;
            /** @example 2025-09-04T04:18:06Z */
            lastModified?: string;
            /** @example 1024 */
            size?: number;
            /** @example STANDARD */
            storageClass?: string;
        };
        "storagemodel.ObjectStorageInfo": {
            conditions?: components["schemas"]["storagemodel.Condition"][];
            connectionConfig?: components["schemas"]["storagemodel.ConnConfig"];
            /** @description Variables for management of Object Storage resource in CB-Tumblebug */
            connectionName?: string;
            contents?: components["schemas"]["storagemodel.Object"][];
            /** @example 2025-09-04T04:18:06Z */
            creationDate?: string;
            /**
             * @description CspResourceId is resource identifier managed by CSP
             * @example
             */
            cspResourceId?: string;
            /**
             * @description CspResourceName is name assigned to the CSP resource. This name is internally used to handle the resource.
             * @example
             */
            cspResourceName?: string;
            /** @example this object storage is managed by CB-Tumblebug */
            description?: string;
            /**
             * @description Id is unique identifier for the object
             * @example globally-unique-bucket-name-12345
             */
            id?: string;
            /** @example false */
            isTruncated?: boolean;
            /** @example  */
            marker?: string;
            /** @example 1000 */
            maxKeys?: number;
            /**
             * @description Name is human-readable string to represent the object
             * @example globally-unique-bucket-name-12345
             */
            name?: string;
            /** @example  */
            prefix?: string;
            /**
             * @description ResourceType is the type of this resource
             * @example ObjectStorage
             */
            resourceType?: string;
            status?: string;
            systemMessage?: string;
            /**
             * @description Uid is universally unique identifier for the object, used for labelSelector
             * @example wef12awefadf1221edcf
             */
            uid?: string;
        };
        "storagemodel.ObjectStorageListResponse": {
            objectStorage?: components["schemas"]["storagemodel.ObjectStorageInfo"][];
        };
        "storagemodel.RecommendedObjectStorage": {
            /** @description Human-readable summary */
            description?: string;
            /** @description e.g., "recommended", "partial", "failed" */
            status?: string;
            targetCloud?: components["schemas"]["storagemodel.CloudProperty"];
            targetObjectStorages?: components["schemas"]["storagemodel.TargetObjectStorage"][];
            /** @description CSP feature-support warnings */
            warnings?: string[];
        };
        "storagemodel.RegionDetail": {
            description?: string;
            location?: components["schemas"]["storagemodel.Location"];
            regionId?: string;
            regionName?: string;
            representativeZone?: string;
            zones?: string[];
        };
        "storagemodel.RegionZoneInfo": {
            assignedRegion?: string;
            assignedZone?: string;
        };
        "storagemodel.SourceObjectStorage": {
            /** @description Human-readable description */
            description?: string;
            /** @description Source cloud provider and region (optional) */
            sourceCloud?: components["schemas"]["storagemodel.CloudProperty"];
            sourceObjectStorages: components["schemas"]["storagemodel.SourceObjectStorageProperty"][];
        };
        "storagemodel.SourceObjectStorageProperty": {
            /** @description Access pattern: "frequent" | "infrequent" | "archive" */
            accessFrequency?: string;
            /** @description Source bucket name */
            bucketName: string;
            /** @description Whether CORS is configured */
            corsEnabled?: boolean;
            /** @description Active CORS rules */
            corsRule?: components["schemas"]["storagemodel.CORSRule"][];
            /** @description Bucket creation date (RFC 3339) */
            creationDate?: string;
            /** @description Whether server-side encryption is enabled */
            encryptionEnabled?: boolean;
            /** @description Whether the bucket allows public access */
            isPublic?: boolean;
            /** @description Total number of objects */
            objectCount?: number;
            /** @description Key-value tags */
            tags?: {
                [key: string]: string;
            };
            /** @description Total stored data in bytes */
            totalSizeBytes?: number;
            /** @description Whether versioning is enabled */
            versioningEnabled?: boolean;
        };
        "storagemodel.TargetObjectStorage": {
            /** @description Globally unique target bucket name */
            bucketName?: string;
            /** @description Whether to configure CORS */
            corsEnabled?: boolean;
            /** @description CORS rules to apply */
            corsRule?: components["schemas"]["storagemodel.CORSRule"][];
            /** @description Originating source bucket name */
            sourceBucketName?: string;
            /** @description Whether to enable versioning */
            versioningEnabled?: boolean;
        };
        "summary.DependencyAnalysisResult": {
            externalDependencies?: components["schemas"]["summary.ExternalDependency"][];
            internalEdges?: components["schemas"]["summary.InternalDependencyEdge"][];
            unresolvedCount?: number;
        };
        "summary.ExternalDependency": {
            connectionCount?: number;
            dstIP?: string;
            dstPort?: number;
            processName?: string;
            protocol?: string;
            sourceHostname?: string;
            sourceMachineId?: string;
        };
        "summary.InternalDependencyEdge": {
            connectionCount?: number;
            dstIP?: string;
            dstPort?: number;
            processName?: string;
            protocol?: string;
            sourceHostname?: string;
            sourceMachineId?: string;
            targetHostname?: string;
            targetMachineId?: string;
            targetProcessName?: string;
        };
        "summary.K8sComputeOverview": {
            /** @example 32 */
            totalMemoryGib?: number;
            /** @example 200 */
            totalStorageGb?: number;
            /** @example 16 */
            totalVcpus?: number;
        };
        "summary.SourceCPUInfo": {
            /** @example x86_64 */
            architecture?: string;
            /** @example 8 */
            cores?: number;
            /** @example 1 */
            cpus?: number;
            /** @example 2.4 */
            maxSpeed?: number;
            /** @example Intel(R) Xeon(R) CPU E5-2680 v4 @ 2.40GHz */
            model?: string;
            /** @example 16 */
            threads?: number;
            /** @example 45.2 */
            utilization?: number;
            /** @example GenuineIntel */
            vendor?: string;
        };
        "summary.SourceDiskInfo": {
            /** @example 200 */
            available?: number;
            /** @example /dev/sda */
            label?: string;
            /** @example 500 */
            totalGb?: number;
            /** @example SSD */
            type?: string;
            /** @example 300 */
            used?: number;
            /** @example 60 */
            utilization?: number;
        };
        "summary.SourceDiskUtilizationSummary": {
            /** @example 3100 */
            iopsP95?: number;
            /** @example 180 */
            throughputMBpsP95?: number;
        };
        "summary.SourceFirewallRule": {
            /** @example allow */
            action?: string;
            /** @example inbound */
            direction?: string;
            /** @example 0.0.0.0/0 */
            dstCidr?: string;
            /** @example 22,80,443 */
            dstPorts?: string;
            /** @example tcp */
            protocol?: string;
            /** @example 0.0.0.0/0 */
            srcCidr?: string;
            /** @example * */
            srcPorts?: string;
        };
        "summary.SourceGPUInfo": {
            /** @example Ampere */
            architecture?: string;
            /** @example 12.2 */
            cudaVersion?: string;
            /** @example 535.129.03 */
            driverVersion?: string;
            /** @example 40 */
            memoryTotalGb?: number;
            /** @example NVIDIA A100-PCIE-40GB */
            model?: string;
            /** @example GPU */
            type?: string;
            /** @example NVIDIA */
            vendor?: string;
        };
        "summary.SourceInfraSummary": {
            computeResources?: components["schemas"]["summary.SourceSummaryComputeResources"];
            networkResources?: components["schemas"]["summary.SourceSummaryNetworkResources"];
            overview?: components["schemas"]["summary.SourceSummaryInfraOverview"];
            securityResources?: components["schemas"]["summary.SourceSummarySecurityResources"];
            storageResources?: components["schemas"]["summary.SourceSummaryStorageResources"];
            summaryMetadata?: components["schemas"]["summary.SourceSummaryMetadata"];
        };
        "summary.SourceInterfaceInfo": {
            /** @example 192.168.1.10 */
            ipAddress?: string;
            /**
             * @example [
             *       "192.168.1.10/24"
             *     ]
             */
            ipv4CidrBlocks?: string[];
            /**
             * @example [
             *       "fe80::1/64"
             *     ]
             */
            ipv6CidrBlocks?: string[];
            /** @example 00:1a:2b:3c:4d:5e */
            macAddress?: string;
            /** @example 1500 */
            mtu?: number;
            /** @example eth0 */
            name?: string;
            /** @example up */
            state?: string;
        };
        "summary.SourceMemoryInfo": {
            /** @example 20 */
            available?: number;
            /** @example 32 */
            totalGb?: number;
            /** @example DDR4 */
            type?: string;
            /** @example 12 */
            used?: number;
            /** @example 37.5 */
            utilization?: number;
        };
        "summary.SourceNetworkBrief": {
            /** @example 192.168.1.10 */
            ipAddress?: string;
            /** @example 00:1a:2b:3c:4d:5e */
            macAddress?: string;
            /** @example office-lan */
            networkName?: string;
            /** @example 203.0.113.45 */
            publicIp?: string;
        };
        "summary.SourceNetworkInfo": {
            /** @example Office LAN network */
            description?: string;
            /**
             * @example [
             *       "8.8.8.8",
             *       "8.8.4.4"
             *     ]
             */
            dnsServers?: string[];
            /** @example 192.168.1.1 */
            gateway?: string;
            /** @example 192.168.1.0/24 */
            networkCidr?: string;
            /** @example office-lan */
            networkName?: string;
            /** @example 5 */
            serverCount?: number;
        };
        "summary.SourceNlbBackendServerInfo": {
            /** @example ip-10-0-1-221 */
            hostname?: string;
            /** @example 10.0.1.221 */
            ip?: string;
            /** @example ec2d32b5-98fb-5a96-7913-d3db1ec18932 */
            machineId?: string;
            /** @example influx1 */
            name?: string;
            /** @example 8086 */
            port?: number;
            /** @example 1 */
            weight?: number;
        };
        "summary.SourceNlbHealthCheckInfo": {
            /** @example true */
            enabled?: boolean;
            /** @example 10 */
            interval?: number;
            /** @example 8086 */
            port?: number;
            /** @example tcp */
            protocol?: string;
            /** @example 3 */
            threshold?: number;
            /** @example 10 */
            timeout?: number;
        };
        "summary.SourceNlbInfo": {
            /** @example influxdb_back */
            backendName?: string;
            /** @example 8086 */
            backendPort?: number;
            /** @example tcp */
            backendProtocol?: string;
            backendServers?: components["schemas"]["summary.SourceNlbBackendServerInfo"][];
            /** @example roundrobin */
            balance?: string;
            /** @example * */
            bindAddress?: string;
            healthCheck?: components["schemas"]["summary.SourceNlbHealthCheckInfo"];
            /** @example ip-10-0-1-30 */
            hostHostname?: string;
            /** @example ec268ed7-821e-9d73-e79f-961262161624 */
            hostMachineId?: string;
            /** @example 9999 */
            listenerPort?: number;
            /** @example tcp */
            listenerProtocol?: string;
            /** @example haproxy */
            software?: string;
        };
        "summary.SourceNodeUtilizationSummary": {
            cpu?: components["schemas"]["summary.SourceUtilizationStats"];
            disk?: components["schemas"]["summary.SourceDiskUtilizationSummary"];
            /** @example 40 */
            effectiveGpuVramGb?: number;
            /** @example 24 */
            effectiveMemoryGb?: number;
            /** @example 8 */
            effectiveVcpus?: number;
            gpu?: components["schemas"]["summary.SourceUtilizationStats"];
            memory?: components["schemas"]["summary.SourceUtilizationStats"];
            /** @example 450 */
            netEgressGbPerMonth?: number;
            /** @example otel */
            source?: string;
            /** @example 14 */
            windowDays?: number;
        };
        "summary.SourceOSInfo": {
            /** @example x86_64 */
            architecture?: string;
            /** @example 5.15.0-91-generic */
            kernel?: string;
            /** @example Ubuntu */
            name?: string;
            /** @example Ubuntu 22.04.5 LTS */
            prettyName?: string;
            /** @example 22.04 */
            version?: string;
        };
        "summary.SourceRoutingTableRow": {
            /** @example 0.0.0.0/0 */
            destination?: string;
            /** @example 192.168.1.1 */
            gateway?: string;
            /** @example eth0 */
            interface?: string;
            /** @example 100 */
            metric?: number;
            /** @example kernel */
            protocol?: string;
        };
        "summary.SourceServerFirewall": {
            firewallRules?: components["schemas"]["summary.SourceFirewallRule"][];
            /** @example web-server-01 */
            hostname?: string;
        };
        "summary.SourceServerInfo": {
            cpu?: components["schemas"]["summary.SourceCPUInfo"];
            disk?: components["schemas"]["summary.SourceDiskInfo"];
            gpuCards?: components["schemas"]["summary.SourceGPUInfo"][];
            /** @example web-server-01 */
            hostname?: string;
            interfaces?: components["schemas"]["summary.SourceInterfaceInfo"][];
            /** @example 00a9f3d4-74b6-e811-906e-000ffee02d5c */
            machineId?: string;
            memory?: components["schemas"]["summary.SourceMemoryInfo"];
            network?: components["schemas"]["summary.SourceNetworkBrief"];
            os?: components["schemas"]["summary.SourceOSInfo"];
            /** @example 100 */
            rootDiskSize?: number;
            /** @example SSD */
            rootDiskType?: string;
            routingTable?: components["schemas"]["summary.SourceRoutingTableRow"][];
            utilization?: components["schemas"]["summary.SourceNodeUtilizationSummary"];
        };
        "summary.SourceStorageByServer": {
            /** @example web-server-01 */
            hostname?: string;
            /** @example 500 */
            totalGb?: number;
            /** @example SSD */
            type?: string;
        };
        "summary.SourceStorageByType": {
            /** @example 3 */
            serverCount?: number;
            /** @example 1000 */
            totalGb?: number;
            /** @example SSD */
            type?: string;
        };
        "summary.SourceSummaryComputeResources": {
            servers?: components["schemas"]["summary.SourceServerInfo"][];
        };
        "summary.SourceSummaryInfraOverview": {
            /** @example datacenter-seoul-1 */
            infraName?: string;
            /** @example 40 */
            totalCpuCores?: number;
            /** @example 2000 */
            totalDiskGb?: number;
            /** @example 2 */
            totalGpus?: number;
            /** @example 160 */
            totalMemoryGb?: number;
            /** @example 3 */
            totalNetworks?: number;
            /** @example 1 */
            totalNlbs?: number;
            /** @example 5 */
            totalServerCount?: number;
        };
        "summary.SourceSummaryMetadata": {
            /** @example 2025-10-31T14:30:00Z */
            generatedAt?: string;
            /** @example datacenter-seoul-1 */
            infraName?: string;
            /** @example 1.0 */
            summaryVersion?: string;
        };
        "summary.SourceSummaryNetworkResources": {
            networks?: components["schemas"]["summary.SourceNetworkInfo"][];
            nlbs?: components["schemas"]["summary.SourceNlbInfo"][];
        };
        "summary.SourceSummarySecurityResources": {
            serverFirewalls?: components["schemas"]["summary.SourceServerFirewall"][];
        };
        "summary.SourceSummaryStorageResources": {
            /** @example 800 */
            availableGb?: number;
            byServer?: components["schemas"]["summary.SourceStorageByServer"][];
            byType?: components["schemas"]["summary.SourceStorageByType"][];
            /** @example 2000 */
            totalGb?: number;
            /** @example 1200 */
            usedGb?: number;
        };
        "summary.SourceUtilizationStats": {
            /** @example 22 */
            avgPercent?: number;
            /** @example 84 */
            maxPercent?: number;
            /** @example 68 */
            p95Percent?: number;
        };
        "summary.SummaryComputeResources": {
            images?: components["schemas"]["summary.SummaryImageInfoWithUsage"][];
            specs?: components["schemas"]["summary.SummarySpecInfoWithUsage"][];
            vms?: components["schemas"]["summary.SummaryVmInfo"][];
        };
        "summary.SummaryCostByRegion": {
            /** @example 0.4512 */
            costPerHour?: number;
            /** @example 324.86 */
            costPerMonth?: number;
            /** @example AWS */
            csp?: string;
            /** @example ap-northeast-2 */
            region?: string;
            /** @example 3 */
            vmCount?: number;
        };
        "summary.SummaryCostByVm": {
            /** @example 0.1504 */
            costPerHour?: number;
            /** @example 108.29 */
            costPerMonth?: number;
            /** @example t3a.xlarge */
            specName?: string;
            /** @example migrated-server-1 */
            vmName?: string;
        };
        "summary.SummaryCostEstimation": {
            byRegion?: components["schemas"]["summary.SummaryCostByRegion"][];
            byVm?: components["schemas"]["summary.SummaryCostByVm"][];
            /** @example USD */
            currency?: string;
            /** @example 10.83 */
            totalCostPerDay?: number;
            /** @example 0.4512 */
            totalCostPerHour?: number;
            /** @example 324.86 */
            totalCostPerMonth?: number;
        };
        "summary.SummaryFirewallRule": {
            /** @example 0.0.0.0/0 */
            cidr?: string;
            /** @example inbound */
            direction?: string;
            /** @example 22 */
            fromPort?: string;
            /** @example tcp */
            protocol?: string;
            /** @example 22 */
            toPort?: string;
        };
        "summary.SummaryImageInfoWithUsage": {
            /** @description CommandHistory stores the status and history of remote commands executed on this VM */
            commandHistory?: components["schemas"]["model.ImageSourceCommandHistory"][];
            connectionName?: string;
            creationDate?: string;
            /**
             * @description CspImageId is resource identifier managed by CSP
             * @example ami-0d399fba46a30a310
             */
            cspImageId?: string;
            /** @example csp-06eb41e14121c550a */
            cspImageName?: string;
            /**
             * @description DeletionRequestedAt (RFC3339) marks a deletion tombstone (customImage only):
             *     non-empty means the row is kept until CSP-side removal is confirmed
             */
            deletionRequestedAt?: string;
            description?: string;
            details?: components["schemas"]["model.KeyValue"][];
            fetchedTime?: string;
            /** @example aws-ap-southeast-1 */
            id?: string;
            /**
             * @description Available, Deprecated, NA
             * @example Available
             */
            imageStatus?: components["schemas"]["model.ImageStatus"];
            /** @description vm|k8s|kubernetes|container, etc. */
            infraType?: string;
            /** @default false */
            isBasicGpuImage: boolean;
            /** @default false */
            isBasicImage: boolean;
            /** @default false */
            isGPUImage: boolean;
            /** @default false */
            isKubernetesImage: boolean;
            /** @example aws-ap-southeast-1 */
            name?: string;
            /**
             * @description Composite primary key
             * @example default
             */
            namespace?: string;
            /**
             * @description arm64, x86_64 etc.
             * @example x86_64
             */
            osArchitecture?: components["schemas"]["model.OSArchitecture"];
            /**
             * @description 10, 50, 100 etc.
             * @example 50
             */
            osDiskSizeGB?: number;
            /**
             * @description ebs, HDD, etc.
             * @example HDD
             */
            osDiskType?: string;
            /**
             * @description Ubuntu 22.04~, CentOS 8 etc.
             * @example Ubuntu 22.04~
             */
            osDistribution?: string;
            /**
             * @description Linux/UNIX, Windows, NA
             * @example Linux/UNIX
             */
            osPlatform?: components["schemas"]["model.OSPlatform"];
            /** @example ubuntu 22.04 */
            osType?: string;
            providerName?: string;
            /** @description Array field for supporting multiple regions */
            regionList?: string[];
            /** @description ResourceType is the type of the resource */
            resourceType?: string;
            /**
             * @description SourceCspImageName is the name of the source CSP image from which this image was created
             * @example csp-06eb41e14121c550a
             */
            sourceCspImageName?: string;
            /**
             * @description SourceNodeUid is the UID of the source Node from which this image was created
             * @example wef12awefadf1221edcf
             */
            sourceNodeUid?: string;
            /** @example Managed by CB-Tumblebug */
            systemLabel?: string;
            systemMessage?: string;
            /** @example wef12awefadf1221edcf */
            uid?: string;
            /**
             * @description Number of VMs using this image
             * @example 3
             */
            usageCount?: number;
        };
        "summary.SummaryK8sNodeInfo": {
            /** @example csp-06eb41e14121c550a */
            cspResourceId?: string;
            /** @example i-0abcd1234ef567890 */
            cspResourceName?: string;
        };
        "summary.SummaryNetworkResources": {
            nlbs?: components["schemas"]["summary.SummaryNlbInfo"][];
            vnets?: components["schemas"]["summary.SummaryVNetInfo"][];
        };
        "summary.SummaryNlbHealthCheckerInfo": {
            /** @example 10 */
            interval?: number;
            /** @example 8086 */
            port?: string;
            /** @example TCP */
            protocol?: string;
            /** @example 3 */
            threshold?: number;
            /** @example 10 */
            timeout?: number;
        };
        "summary.SummaryNlbInfo": {
            /** @example aws-ap-northeast-2 */
            connectionName?: string;
            /** @example 2026-10-30T12:46:34.188Z */
            createdTime?: string;
            /** @example arn:aws:elasticloadbalancing:... */
            cspResourceId?: string;
            /** @example tbsd5l543sjssm4r416n */
            cspResourceName?: string;
            /** @example Migrated from HAProxy backend: influxdb_back */
            description?: string;
            healthChecker?: components["schemas"]["summary.SummaryNlbHealthCheckerInfo"];
            /** @example my01-ng-influxdb-back */
            id?: string;
            listener?: components["schemas"]["summary.SummaryNlbListenerInfo"];
            /** @example my01-ng-influxdb-back */
            name?: string;
            /** @example REGION */
            scope?: string;
            /** @example Active */
            status?: string;
            targetGroup?: components["schemas"]["summary.SummaryNlbTargetGroupInfo"];
            /** @example PUBLIC */
            type?: string;
        };
        "summary.SummaryNlbListenerInfo": {
            /** @example tbsd5l543sjssm4r416n-ef4968adbbe89e0e.elb.ap-northeast-2.amazonaws.com */
            dnsName?: string;
            /** @example 34.64.100.10 */
            ip?: string;
            /** @example 9999 */
            port?: string;
            /** @example TCP */
            protocol?: string;
        };
        "summary.SummaryNlbTargetGroupInfo": {
            /** @example my01-ng-influxdb-back */
            nodeGroupId?: string;
            /**
             * @example [
             *       "my01-ng-influxdb-back-1",
             *       "my01-ng-influxdb-back-2"
             *     ]
             */
            nodes?: string[];
            /** @example 8086 */
            port?: string;
            /** @example TCP */
            protocol?: string;
        };
        "summary.SummaryNodeGroupInfo": {
            /** @example 2 */
            desiredNodeSize?: number;
            /** @example 0.308 */
            hourlyCostUsd?: number;
            /** @example 0 */
            maxNodeSize?: number;
            /** @example 8 */
            memoryGib?: number;
            /** @example 0 */
            minNodeSize?: number;
            /** @example 221.76 */
            monthlyCostUsd?: number;
            /** @example workers1 */
            name?: string;
            nodes?: components["schemas"]["summary.SummaryK8sNodeInfo"][];
            /** @example false */
            onAutoScaling?: string;
            /** @example 50 */
            rootDiskSizeGb?: number;
            /** @example default */
            rootDiskType?: string;
            /** @example c5a.xlarge */
            specId?: string;
            /** @example Active */
            status?: string;
            /** @example 4 */
            vcpu?: number;
        };
        "summary.SummarySecurityGroupInfo": {
            /** @example sg-065ead8c271abf7a3 */
            cspSecurityGroupId?: string;
            /** @example mig-sg-01 */
            name?: string;
            /** @example 5 */
            ruleCount?: number;
            rules?: components["schemas"]["summary.SummaryFirewallRule"][];
            /** @example mig-vnet-01 */
            vnetName?: string;
        };
        "summary.SummarySecurityResources": {
            securityGroups?: components["schemas"]["summary.SummarySecurityGroupInfo"][];
            sshKeys?: components["schemas"]["summary.SummarySshKeyInfo"][];
        };
        "summary.SummarySpecInfoWithUsage": {
            acceleratorCount?: number;
            acceleratorMemoryGB?: number;
            acceleratorModel?: string;
            /** @example 0.125 */
            acceleratorPartitionSize?: number;
            acceleratorType?: string;
            /** @example x86_64 */
            architecture?: string;
            associatedObjectList?: string[];
            availabilityCheckedAt?: string;
            availabilityQuota?: components["schemas"]["model.AvailabilityQuota"];
            availabilityReason?: string;
            availabilityRefreshAfter?: string;
            /**
             * @description Runtime-only availability fields (never persisted to PostgreSQL; populated from cache or live CSP check).
             * @example Available
             */
            availabilityStatus?: components["schemas"]["model.AvailabilityStatus"];
            availableZones?: string[];
            connectionName?: string;
            costPerHour?: number;
            /**
             * @description CspSpecName is name of the spec given by CSP
             * @example csp-06eb41e14121c550a
             */
            cspSpecName?: string;
            description?: string;
            details?: components["schemas"]["model.KeyValue"][];
            diskSizeGB?: number;
            evaluationScore01?: number;
            evaluationScore02?: number;
            evaluationScore03?: number;
            evaluationScore04?: number;
            evaluationScore05?: number;
            evaluationScore06?: number;
            evaluationScore07?: number;
            evaluationScore08?: number;
            evaluationScore09?: number;
            evaluationScore10?: number;
            evaluationStatus?: string;
            /**
             * @description Id is unique identifier for the object
             * @example aws+ap-southeast+csp-06eb41e14121c550a
             */
            id?: string;
            /** @description InfraType can be one of vm|k8s|kubernetes|container, etc. */
            infraType?: string;
            isAutoGenerated?: boolean;
            maxTotalStorageTiB?: number;
            memoryGiB?: number;
            /**
             * @description Name is human-readable string to represent the object
             * @example aws-ap-southeast-1
             */
            name?: string;
            /** @example default */
            namespace?: string;
            netBwGbps?: number;
            orderInFilteredResult?: number;
            osType?: string;
            providerName?: string;
            regionLatitude?: number;
            regionLongitude?: number;
            regionName?: string;
            rootDiskSize?: number;
            rootDiskType?: string;
            /**
             * @description SystemLabel is for describing the Resource in a keyword (any string can be used) for special System purpose
             * @example Managed by CB-Tumblebug
             */
            systemLabel?: string;
            /**
             * @description Uid is universally unique identifier for the object, used for labelSelector
             * @example wef12awefadf1221edcf
             */
            uid?: string;
            unavailableZones?: string[];
            /**
             * @description Number of VMs using this spec
             * @example 2
             */
            usageCount?: number;
            vCPU?: number;
        };
        "summary.SummarySshKeyInfo": {
            /** @example d3vkftmqjs728ptbetpg */
            cspSshKeyId?: string;
            /** @example 1a:2b:3c:4d:... */
            fingerprint?: string;
            /** @example mig-sshkey-01 */
            name?: string;
            /** @description Truncated for security */
            publicKey?: string;
            /** @example cb-user */
            username?: string;
        };
        "summary.SummarySubnetInfo": {
            /** @example 192.168.110.0/24 */
            cidrBlock?: string;
            /** @example subnet-047dfd6ca50d6791d */
            cspSubnetId?: string;
            /** @example mig-subnet-01 */
            name?: string;
            /** @example ap-northeast-2a */
            zone?: string;
        };
        "summary.SummaryVmImageInfo": {
            /** @example Ubuntu */
            distribution?: string;
            /** @example ami-010be25c3775061c9 */
            id?: string;
            /** @example ubuntu22.04 */
            name?: string;
            /** @example Ubuntu 22.04 */
            osType?: string;
            /** @example 22.04 */
            osVersion?: string;
        };
        "summary.SummaryVmInfo": {
            /** @example i-0a1b2c3d4e5f6g7h8 */
            cspVmId?: string;
            dataDiskIds?: string[];
            /** @example my01-ng-influxdb-back-1 */
            id?: string;
            image?: components["schemas"]["summary.SummaryVmImageInfo"];
            /**
             * @description Label carries the node's labels as set at NodeGroup creation time, e.g.
             *     {"cm-source-machine-ids": "<id1>,<id2>,..."} recording which source machine(s)
             *     this VM's NodeGroup was recommended from. For an NLB backend NodeGroup
             *     (NodeGroupSize > 1) this same label is shared verbatim by every VM in the
             *     group, so resolving the single machine ID for one specific VM additionally
             *     requires its 1-based index within the group (see the VM name's trailing
             *     "-N" suffix, which CB-Tumblebug assigns in the same order as this list).
             * @example {
             *       "{\"cm-source-machine-ids\"": "\"0036e4b9-c8b4-e811-906e-000ffee02d5c\"}"
             *     }
             */
            label?: {
                [key: string]: string;
            };
            misc?: components["schemas"]["summary.SummaryVmMiscInfo"];
            /** @example migrated-server-1 */
            name?: string;
            /** @example my01-ng-influxdb-back */
            nodeGroupId?: string;
            /** @example ap-northeast-2 */
            region?: string;
            /** @example 50 */
            rootDiskSize?: number;
            /** @example gp3 */
            rootDiskType?: string;
            spec?: components["schemas"]["summary.SummaryVmSpecInfo"];
            /** @example Running */
            status?: string;
            /** @example 200 */
            totalDataDiskGb?: number;
            /** @example ap-northeast-2a */
            zone?: string;
        };
        "summary.SummaryVmMiscInfo": {
            /** @example aws-ap-northeast-2 */
            connectionName?: string;
            /** @example 192.168.110.10 */
            privateIp?: string;
            /** @example 43.201.59.126 */
            publicIp?: string;
            /**
             * @example [
             *       "mig-sg-01"
             *     ]
             */
            securityGroups?: string[];
            /** @example mig-sshkey-01 */
            sshKey?: string;
            /** @example mig-subnet-01 */
            subnet?: string;
            /** @example mig-vnet-01 */
            vnet?: string;
        };
        "summary.SummaryVmSpecInfo": {
            /** @example 1 */
            acceleratorCount?: number;
            /** @example 16 */
            acceleratorMemoryGB?: number;
            /** @example Tesla T4 */
            acceleratorModel?: string;
            /** @example gpu */
            acceleratorType?: string;
            /** @example x86_64 */
            architecture?: string;
            /** @example 16 */
            memoryGiB?: number;
            /** @example t3a.xlarge */
            name?: string;
            /** @example 4 */
            vcpus?: number;
        };
        "summary.SummaryVNetInfo": {
            /** @example 192.168.0.0/16 */
            cidrBlock?: string;
            /** @example aws-ap-northeast-2 */
            connectionName?: string;
            /** @example vpc-06ea213ee81b3e1c4 */
            cspVnetId?: string;
            /** @example mig-vnet-01 */
            name?: string;
            /** @example ap-northeast-2 */
            region?: string;
            /** @example 2 */
            subnetCount?: number;
            subnets?: components["schemas"]["summary.SummarySubnetInfo"][];
        };
        "summary.TargetInfraOverview": {
            /** @example Migrated infrastructure */
            infraDescription?: string;
            /** @example infra01 */
            infraName?: string;
            label?: {
                [key: string]: string;
            };
            /** @example 3 */
            runningVmCount?: number;
            /** @example Running */
            status?: string;
            /** @example 0 */
            stoppedVmCount?: number;
            /** @example AWS */
            targetCloud?: string;
            /** @example ap-northeast-2 */
            targetRegion?: string;
            /** @example 2 */
            totalGpuCount?: number;
            /** @example 1 */
            totalNlbCount?: number;
            /** @example 3 */
            totalVmCount?: number;
        };
        "summary.TargetInfraSummary": {
            computeResources?: components["schemas"]["summary.SummaryComputeResources"];
            costEstimation?: components["schemas"]["summary.SummaryCostEstimation"];
            networkResources?: components["schemas"]["summary.SummaryNetworkResources"];
            overview?: components["schemas"]["summary.TargetInfraOverview"];
            securityResources?: components["schemas"]["summary.SummarySecurityResources"];
            summaryMetadata?: components["schemas"]["summary.TargetSummaryMetadata"];
        };
        "summary.TargetK8sInfraOverview": {
            /** @example 4 */
            activeNodeCount?: number;
            /** @example mig-k8s-cluster */
            clusterName?: string;
            /** @example aws-ap-northeast-2 */
            connectionName?: string;
            /** @example arn:aws:eks:... */
            cspClusterId?: string;
            /** @example 1.34 */
            k8sVersion?: string;
            /** @example Active */
            status?: string;
            /** @example AWS */
            targetCloud?: string;
            /** @example ap-northeast-2 */
            targetRegion?: string;
            /** @example 2 */
            totalNodeGroupCount?: number;
            /** @example 4 */
            totalWorkerNodeCount?: number;
        };
        "summary.TargetK8sInfraSummary": {
            computeOverview?: components["schemas"]["summary.K8sComputeOverview"];
            costEstimation?: components["schemas"]["summary.SummaryCostEstimation"];
            networkResources?: components["schemas"]["summary.SummaryNetworkResources"];
            nodeGroupList?: components["schemas"]["summary.SummaryNodeGroupInfo"][];
            overview?: components["schemas"]["summary.TargetK8sInfraOverview"];
            securityResources?: components["schemas"]["summary.SummarySecurityResources"];
            summaryMetadata?: components["schemas"]["summary.TargetK8sSummaryMetadata"];
        };
        "summary.TargetK8sSummaryMetadata": {
            /** @example mig-k8s-cluster */
            clusterId?: string;
            /** @example mig-k8s-cluster */
            clusterName?: string;
            /** @example 2026-10-07T15:00:00Z */
            generatedAt?: string;
            /** @example mig01 */
            namespace?: string;
            /** @example 1.0 */
            summaryVersion?: string;
        };
        "summary.TargetSummaryMetadata": {
            /** @example 2025-10-31T14:30:00Z */
            generatedAt?: string;
            /** @example infra01 */
            infraId?: string;
            /** @example my-migrated-infrastructure */
            infraName?: string;
            /** @example mig01 */
            namespace?: string;
            /** @example 1.0 */
            summaryVersion?: string;
        };
        "transx.AuthConfig": {
            /** @description "basic", "jwt" ("apikey", "oauth" not tested yet) */
            authType: string;
            /** @description For authType="basic" */
            basic?: components["schemas"]["transx.BasicAuthConfig"];
            /** @description For authType="jwt" */
            jwt?: components["schemas"]["transx.JWTAuthConfig"];
        };
        "transx.BasicAuthConfig": {
            password: string;
            username: string;
        };
        "transx.DataLocation": {
            /** @description Access configuration (one of the following based on StorageType) */
            filesystem?: components["schemas"]["transx.FilesystemAccess"];
            /** @description Filter defines file filtering options */
            filter?: components["schemas"]["transx.FilterOption"];
            /** @description For storageType="objectstorage" */
            objectStorage?: components["schemas"]["transx.ObjectStorageAccess"];
            /**
             * @description Path to the data
             *     For Filesystem: File path (e.g., "/data", "/home/user/data")
             *     For ObjectStorage: Bucket/Key (e.g., "my-bucket/my-key")
             */
            path: string;
            /** @description Command to run after transfer */
            postCmd?: string;
            /** @description Hooks for pre/post processing on source and destination endpoints */
            preCmd?: string;
            /**
             * @description StorageType: What kind of storage
             *     "filesystem": Local or remote filesystem
             *     "objectstorage": S3-compatible object storage
             * @enum {string}
             */
            storageType: "filesystem" | "objectstorage";
        };
        "transx.DataMigrationModel": {
            destination: components["schemas"]["transx.DataLocation"];
            /** @description EncryptionKeyID indicates that sensitive fields are encrypted with the specified one-time key. */
            encryptionKeyId?: string;
            source: components["schemas"]["transx.DataLocation"];
            /**
             * @description Strategy determines how the transfer is orchestrated (auto, direct, relay, ssh-agent-fwd-push, ssh-agent-fwd-pull).
             * @default auto
             * @enum {string}
             */
            strategy: "auto" | "direct" | "relay" | "ssh-agent-fwd-push" | "ssh-agent-fwd-pull";
        };
        "transx.FilesystemAccess": {
            /**
             * @description AccessType: How to access the filesystem
             *     "local": Local filesystem (no network)
             *     "ssh": Remote filesystem via SSH
             * @enum {string}
             */
            accessType: "local" | "ssh";
            /** @description SSH configuration (required when accessType="ssh") */
            ssh?: components["schemas"]["transx.SSHConfig"];
        };
        "transx.FilterOption": {
            /** @description Patterns to exclude (e.g., "*.log", "temp/**") */
            exclude?: string[];
            /** @description Patterns to include (e.g., "*.txt", "data/**") */
            include?: string[];
        };
        "transx.HookOutputs": {
            destinationPostCmd?: string;
            destinationPreCmd?: string;
            sourcePostCmd?: string;
            sourcePreCmd?: string;
        };
        "transx.JWTAuthConfig": {
            token: string;
        };
        "transx.MigrationResult": {
            effectiveStrategy?: string;
            elapsedTime?: string;
            hookOutputs?: components["schemas"]["transx.HookOutputs"];
            message?: string;
            requestedStrategy?: string;
            sourceRecovered?: boolean;
        };
        "transx.ObjectStorageAccess": {
            /**
             * @description AccessType: How to access object storage
             *     "minio": Direct S3 SDK access using minio-go
             *     "spider": Via CB-Spider Object Storage API
             *     "tumblebug": Via CB-Tumblebug Object Storage API
             * @enum {string}
             */
            accessType: "minio" | "spider" | "tumblebug";
            /** @description Provider-specific configurations (one required based on accessType) */
            minio?: components["schemas"]["transx.S3MinioConfig"];
            /** @description For accessType="spider" */
            spider?: components["schemas"]["transx.SpiderConfig"];
            /** @description For accessType="tumblebug" */
            tumblebug?: components["schemas"]["transx.TumblebugConfig"];
        };
        "transx.PublicKeyBundle": {
            algorithm?: string;
            /** @description RFC3339 format */
            expiresAt?: string;
            keyId?: string;
            /** @description PEM encoded */
            publicKey?: string;
        };
        "transx.S3MinioConfig": {
            accessKeyId: string;
            endpoint: string;
            /** @default us-east-1 */
            region: string;
            secretAccessKey: string;
            /** @default true */
            useSSL: boolean;
        };
        "transx.SpiderConfig": {
            /** @description Optional authentication configuration */
            auth?: components["schemas"]["transx.AuthConfig"];
            /** @description CB-Spider connection name (e.g., "aws-connection") */
            connectionName: string;
            /** @description CB-Spider API base URL (e.g., "http://localhost:1024/spider") */
            endpoint: string;
            /**
             * @description Presigned URL expiration in seconds
             * @default 3600
             */
            expires: number;
        };
        "transx.SSHConfig": {
            /**
             * @description Rsync options
             * @default true
             */
            archive: boolean;
            /** @default true */
            compress: boolean;
            /** @default 30 */
            connectTimeout: number;
            delete?: boolean;
            dryRun?: boolean;
            /** @description Connection details */
            host: string;
            /** @default 3 */
            maxRetries: number;
            /** @default true */
            partial: boolean;
            /** @default 22 */
            port: number;
            /** @description PEM-encoded private key content (preferred for injected secrets) */
            privateKey?: string;
            /** @description Path to private key file (legacy, prefer PrivateKey) */
            privateKeyPath?: string;
            /** @description Use SSH agent for authentication (supports agent forwarding) */
            useAgent?: boolean;
            username: string;
            verbose?: boolean;
        };
        "transx.TumblebugConfig": {
            /** @description Optional authentication configuration */
            auth?: components["schemas"]["transx.AuthConfig"];
            /** @description CB-Tumblebug API base URL (e.g., "http://localhost:1323/tumblebug") */
            endpoint: string;
            /**
             * @description Presigned URL expiration in seconds
             * @default 3600
             */
            expires: number;
            /** @description Namespace ID for multi-tenancy */
            nsId: string;
            /** @description Object Storage ID */
            osId: string;
        };
        /** @enum {string} */
        "validation.Severity": "error" | "warning";
        "validation.ValidationIssue": {
            /** @description stable machine-readable identifier, one of the Code* constants */
            code?: string;
            /** @description human-readable detail */
            message?: string;
            /** @description location of the offending field, e.g. "targetInfra.nodeGroups[0].imageId" */
            path?: string;
            /** @description error | warning */
            severity?: components["schemas"]["validation.Severity"];
        };
        "validation.ValidationResult": {
            issues?: components["schemas"]["validation.ValidationIssue"][];
            valid?: boolean;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: {
        /** @description Source infrastructure data from on-premise */
        "controller.GenerateMigrationReportRequest": {
            content: {
                "application/json": components["schemas"]["controller.GenerateMigrationReportRequest"];
            };
        };
        /** @description Specify the your infrastructure to be migrated */
        "controller.RecommendInfraRequest": {
            content: {
                "application/json": components["schemas"]["controller.RecommendInfraRequest"];
            };
        };
        /** @description Source on-premise infra (must include nodes with role=worker) */
        "controller.RecommendK8sNodeGroupSpecsRequest": {
            content: {
                "application/json": components["schemas"]["controller.RecommendK8sNodeGroupSpecsRequest"];
            };
        };
        /** @description RDBMS creation request to validate */
        "rdbmsmodel.RDBMSCreateRequest": {
            content: {
                "application/json": components["schemas"]["rdbmsmodel.RDBMSCreateRequest"];
            };
        };
    };
    headers: never;
    pathItems: never;
};
export type $defs = Record<string, never>;
export interface operations {
    ListArtifacts: {
        parameters: {
            query?: {
                /** @description Artifact domain category */
                category?: "infra" | "software" | "data";
                /** @description Target Go struct schema type (e.g., OnpremInfra, RecommendedInfra, SourceObjectStorage) */
                schemaType?: string;
                /** @description Source group ID for lineage filtering */
                sourceGroupId?: string;
                /** @description Artifact lifecycle stage */
                stage?: "source" | "planning" | "target";
            };
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Filtered migration artifacts */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-array_artifact_RawArtifact"];
                };
            };
            /** @description Invalid filter query parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    CreateArtifact: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Artifact creation request */
        requestBody: {
            content: {
                "application/json": components["schemas"]["artifact.CreateReq"];
            };
        };
        responses: {
            /** @description Created migration artifact */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-artifact_RawArtifact"];
                };
            };
            /** @description Invalid artifact payload or metadata */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GetArtifact: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Artifact ID */
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Migration artifact */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-artifact_RawArtifact"];
                };
            };
            /** @description Artifact not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    UpdateArtifact: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Artifact ID */
                id: string;
            };
            cookie?: never;
        };
        /** @description Artifact update request */
        requestBody: {
            content: {
                "application/json": components["schemas"]["artifact.UpdateReq"];
            };
        };
        responses: {
            /** @description Updated migration artifact */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-artifact_RawArtifact"];
                };
            };
            /** @description Invalid update payload */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Artifact not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    DeleteArtifact: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Artifact ID */
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Artifact deleted successfully */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Artifact not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GetArtifactLineage: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Artifact ID */
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Artifact lineage graph */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-artifact_LineageGraph"];
                };
            };
            /** @description Artifact not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    ListArtifactArchives: {
        parameters: {
            query?: {
                /** @description Original artifact ID filter */
                artifactId?: string;
                /** @description Maximum number of archive records to return */
                limit?: number;
            };
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Archived artifact snapshots */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-array_artifact_ArchivedArtifactRecord"];
                };
            };
            /** @description Invalid query parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal repository error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    CheckHTTPVersion: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description HTTP protocol version (e.g., HTTP/1.1, HTTP/2.0) */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-string"];
                };
            };
            /** @description Internal server error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    MigrateData: {
        parameters: {
            query?: never;
            header?: {
                /** @description Set to 'respond-async' to run this migration asynchronously (RFC 7240) */
                Prefer?: "respond-async";
                /** @description Unique request ID (auto-generated if not provided). Used as reqId for tracking migration status. */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Data migration request (supports plaintext or encrypted with encryptionKeyId) */
        requestBody: {
            content: {
                "application/json": components["schemas"]["transx.DataMigrationModel"];
            };
        };
        responses: {
            /** @description Migration completed synchronously */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-transx_MigrationResult"];
                };
            };
            /** @description Migration started asynchronously - use GET /request/{reqId} to check status */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-model_AsyncJobResponse"];
                };
            };
            /** @description Invalid request parameters or decryption failed */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Migration failed */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many requests - retry after the given time */
            503: {
                headers: {
                    /** @description Seconds until client should retry */
                    "Retry-After"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GetDataMigrationEncryptionKey: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Public key bundle containing keyId, algorithm, publicKey (PEM), and expiresAt */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-transx_PublicKeyBundle"];
                };
            };
            /** @description Key generation failed */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    TestDecryptData: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Encrypted data migration model */
        requestBody: {
            content: {
                "application/json": components["schemas"]["transx.DataMigrationModel"];
            };
        };
        responses: {
            /** @description Decrypted model (sensitive fields restored) */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-transx_DataMigrationModel"];
                };
            };
            /** @description Decryption failed or model not encrypted */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    TestEncryptData: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Public key bundle and plaintext model */
        requestBody: {
            content: {
                "application/json": components["schemas"]["model.EncryptionTestRequest"];
            };
        };
        responses: {
            /** @description Encrypted model with encryptionKeyId set */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-transx_DataMigrationModel"];
                };
            };
            /** @description Invalid request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Encryption failed */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    ListNlbs: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Infra ID */
                infraId: string;
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description NLB list */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-array_cloudmodel_NLBInfo"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many requests - retry after the given time */
            503: {
                headers: {
                    /** @description Seconds until client should retry */
                    "Retry-After"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    MigrateNlbs: {
        parameters: {
            query?: {
                /** @description Reuse existing NLB if one targeting the same nodeGroupId already exists, instead of creating a new one (default: true) */
                useExisting?: boolean;
            };
            header?: {
                /** @description Set to 'respond-async' to run this migration asynchronously (RFC 7240) */
                Prefer?: "respond-async";
                /** @description Unique request ID (auto-generated if not provided) */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Infra ID (target infra with NodeGroups already created) */
                infraId: string;
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        /** @description NLB migration request (use targetNlbList[] from /recommendation/infraWithNlb) */
        requestBody: {
            content: {
                "application/json": components["schemas"]["cloudmodel.RecommendedNlb"];
            };
        };
        responses: {
            /** @description NLBs created successfully */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-cloudmodel_MigratedNlbResult"];
                };
            };
            /** @description Migration started asynchronously - use GET /request/{reqId} to check status */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-model_AsyncJobResponse"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during NLB creation */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many requests - retry after the given time */
            503: {
                headers: {
                    /** @description Seconds until client should retry */
                    "Retry-After"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GetNlb: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Infra ID */
                infraId: string;
                /** @description NLB ID */
                nlbId: string;
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description NLB details */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-cloudmodel_NLBInfo"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description NLB not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many requests - retry after the given time */
            503: {
                headers: {
                    /** @description Seconds until client should retry */
                    "Retry-After"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    DeleteNlb: {
        parameters: {
            query?: never;
            header?: {
                /** @description Set to 'respond-async' to run this deletion asynchronously (RFC 7240) */
                Prefer?: "respond-async";
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Infra ID */
                infraId: string;
                /** @description NLB ID */
                nlbId: string;
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Deletion started asynchronously - use GET /request/{reqId} to check status */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-model_AsyncJobResponse"];
                };
            };
            /** @description NLB deleted (includes 15s settle wait for CSP async cleanup) */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many requests - retry after the given time */
            503: {
                headers: {
                    /** @description Seconds until client should retry */
                    "Retry-After"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GetNlbHealth: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Infra ID */
                infraId: string;
                /** @description NLB ID */
                nlbId: string;
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description NLB health info (live from CSP) */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-cloudmodel_NLBInfo"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description NLB not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many requests - retry after the given time */
            503: {
                headers: {
                    /** @description Seconds until client should retry */
                    "Retry-After"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    ListObjectStorages: {
        parameters: {
            query?: {
                /** @description Option to filter list (e.g., 'id') */
                option?: "id";
            };
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successfully retrieved object storage ID list (option=id) */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-storagemodel_IdList"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during list operation */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many requests - retry after the given time */
            503: {
                headers: {
                    /** @description Seconds until client should retry */
                    "Retry-After"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    MigrateObjectStorage: {
        parameters: {
            query?: {
                /** @description Optional prefix for bucket names (e.g., 'my' -> 'my-os-01'). Applied at migration time. */
                nameSeed?: string;
            };
            header?: {
                /** @description Set to 'respond-async' to run this migration asynchronously (RFC 7240) */
                Prefer?: "respond-async";
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        /** @description Object storage migration request (use RecommendObjectStorage response) */
        requestBody: {
            content: {
                "application/json": components["schemas"]["controller.MigrateObjectStorageRequest"];
            };
        };
        responses: {
            /** @description Created - Object storages provisioned (status: created or partial) */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-migration_MigratedObjectStorageResult"];
                };
            };
            /** @description Migration started asynchronously - use GET /request/{reqId} to check status */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-model_AsyncJobResponse"];
                };
            };
            /** @description Invalid request parameters or cloud configuration */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Target namespace not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Object storage with the same name already exists in the namespace */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during object storage creation */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many requests - retry after the given time */
            503: {
                headers: {
                    /** @description Seconds until client should retry */
                    "Retry-After"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GetObjectStorage: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
                /** @description Object Storage ID (bucket ID) */
                osId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successfully retrieved object storage details */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-storagemodel_ObjectStorageInfo"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Object storage not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during get operation */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many requests - retry after the given time */
            503: {
                headers: {
                    /** @description Seconds until client should retry */
                    "Retry-After"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    DeleteObjectStorage: {
        parameters: {
            query?: {
                /** @description Delete or empty option */
                option?: "empty" | "force";
            };
            header?: {
                /** @description Set to 'respond-async' to run this operation asynchronously (RFC 7240) */
                Prefer?: "respond-async";
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
                /** @description Object Storage ID (bucket ID) */
                osId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Operation started asynchronously - use GET /request/{reqId} to check status */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-model_AsyncJobResponse"];
                };
            };
            /** @description Object storage deleted (or emptied when option=empty) successfully */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Invalid request parameters or unsupported option */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Object storage not found (when option=empty) */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Bucket is not empty (use option=force to delete with contents) */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during deletion */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many requests - retry after the given time */
            503: {
                headers: {
                    /** @description Seconds until client should retry */
                    "Retry-After"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    ExistObjectStorage: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
                /** @description Object Storage ID (bucket ID) */
                osId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK - Object storage exists */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Object storage not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during existence check */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many requests - retry after the given time */
            503: {
                headers: {
                    /** @description Seconds until client should retry */
                    "Retry-After"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    ListObjectStorageObjects: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
                /** @description Object Storage ID (bucket ID) */
                osId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successfully retrieved object list */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-migration_StorageObjectListResponse"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Object storage not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during list operation */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many requests - retry after the given time */
            503: {
                headers: {
                    /** @description Seconds until client should retry */
                    "Retry-After"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    DeleteStorageObject: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
                /** @description Object key (URL-encode slashes if needed) */
                objectKey: string;
                /** @description Object Storage ID (bucket ID) */
                osId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Object deleted */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Object not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many requests - retry after the given time */
            503: {
                headers: {
                    /** @description Seconds until client should retry */
                    "Retry-After"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GetStorageObject: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
                /** @description Object key (URL-encode slashes if needed) */
                objectKey: string;
                /** @description Object Storage ID (bucket ID) */
                osId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK - Object metadata returned in response headers (ETag, Last-Modified, Content-Length, X-Storage-Class) */
            200: {
                headers: {
                    /** @description Object size in bytes (when provided by upstream) */
                    "Content-Length"?: string;
                    /** @description Entity tag (content hash) of the object */
                    ETag?: string;
                    /** @description Last modified timestamp of the object */
                    "Last-Modified"?: string;
                    /** @description Storage class of the object (when provided by upstream) */
                    "X-Storage-Class"?: string;
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Object not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many requests - retry after the given time */
            503: {
                headers: {
                    /** @description Seconds until client should retry */
                    "Retry-After"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    ListRDBMS: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successfully retrieved RDBMS list */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-rdbmsmodel_RDBMSListResponse"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    MigrateRDBMS: {
        parameters: {
            query?: {
                /** @description Optional prefix for instance names (e.g., 'my' -> 'my-rdbms-01') */
                nameSeed?: string;
            };
            header?: {
                /** @description Set to 'respond-async' to run this migration asynchronously */
                Prefer?: "respond-async";
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        /** @description RDBMS migration request (use RecommendRDBMS response) */
        requestBody: {
            content: {
                "application/json": components["schemas"]["controller.MigrateRDBMSRequest"];
            };
        };
        responses: {
            /** @description Created - Managed RDBMS instances created successfully */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Migration started asynchronously - use GET /request/{reqId} to check status */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-model_AsyncJobResponse"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during RDBMS creation */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many requests */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GetRDBMS: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Namespace ID */
                nsId: string;
                /** @description RDBMS Instance ID */
                rdbmsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successfully retrieved RDBMS details */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-rdbmsmodel_RDBMSInfo"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description RDBMS instance not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    DeleteRDBMS: {
        parameters: {
            query?: {
                /** @description Deletion option (e.g., 'force') */
                option?: string;
            };
            header?: never;
            path: {
                /** @description Namespace ID */
                nsId: string;
                /** @description RDBMS Instance ID */
                rdbmsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successfully deleted managed RDBMS instance */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description RDBMS instance not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    ListRDBMSDatabases: {
        parameters: {
            query?: never;
            header: {
                /** @description Admin User Name */
                "X-Admin-User-Name": string;
                /** @description Admin User Password */
                "X-Admin-User-Password": string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
                /** @description RDBMS Instance ID */
                rdbmsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successfully retrieved logical databases */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-rdbmsmodel_RDBMSDatabaseListResponse"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description RDBMS instance not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Unprocessable Entity - operation requires direct SQL access on a private RDBMS (publicAccess=false) */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    CreateRDBMSDatabase: {
        parameters: {
            query?: never;
            header: {
                /** @description Admin User Name */
                "X-Admin-User-Name": string;
                /** @description Admin User Password */
                "X-Admin-User-Password": string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
                /** @description RDBMS Instance ID */
                rdbmsId: string;
            };
            cookie?: never;
        };
        /** @description Database creation request */
        requestBody: {
            content: {
                "application/json": components["schemas"]["rdbmsmodel.RDBMSDatabaseCreateReq"];
            };
        };
        responses: {
            /** @description Successfully created logical database */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description RDBMS instance not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Unprocessable Entity - operation requires direct SQL access on a private RDBMS (publicAccess=false) */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    DeleteRDBMSDatabase: {
        parameters: {
            query?: never;
            header: {
                /** @description Admin User Name */
                "X-Admin-User-Name": string;
                /** @description Admin User Password */
                "X-Admin-User-Password": string;
            };
            path: {
                /** @description Database Name */
                dbName: string;
                /** @description Namespace ID */
                nsId: string;
                /** @description RDBMS Instance ID */
                rdbmsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successfully deleted logical database */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description RDBMS instance not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Unprocessable Entity - operation requires direct SQL access on a private RDBMS (publicAccess=false) */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GetRDBMSSecureTransport: {
        parameters: {
            query?: never;
            header: {
                /** @description Admin User Name */
                "X-Admin-User-Name": string;
                /** @description Admin User Password */
                "X-Admin-User-Password": string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
                /** @description RDBMS Instance ID */
                rdbmsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successfully retrieved secure transport info */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-rdbmsmodel_RDBMSSecureTransportInfo"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description RDBMS instance not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Unprocessable Entity - secure-transport probing requires direct TLS/SQL access on a private RDBMS (publicAccess=false) */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    ValidateMigrateRDBMS: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody: components["requestBodies"]["rdbmsmodel.RDBMSCreateRequest"];
        responses: {
            /** @description Successfully validated RDBMS creation configuration */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-rdbmsmodel_RDBMSCreateRequest"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    InspectObjectStorage: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Parameters and selected bucket names for deep object storage inspection */
        requestBody: {
            content: {
                "application/json": components["schemas"]["controller.InspectObjectStorageRequest"];
            };
        };
        responses: {
            /** @description Successfully collected source object storage model for selected buckets */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-storagemodel_SourceObjectStorage"];
                };
            };
            /** @description Invalid request parameters, unsupported CSP, or missing credentials */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Failed to inspect object storage buckets */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    ScanObjectStorage: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description CSP credentials and target cloud information for bucket scanning */
        requestBody: {
            content: {
                "application/json": components["schemas"]["controller.ScanObjectStorageRequest"];
            };
        };
        responses: {
            /** @description List of discovered object storage buckets */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-array_controller_ScannedBucketSummary"];
                };
            };
            /** @description Invalid request parameters, unsupported CSP, or missing credentials */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Failed to list buckets from S3 API */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    ListInfra: {
        parameters: {
            query?: {
                /** @description Option for getting the migrated multi-cloud infrastructure */
                option?: "id";
            };
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The ID list of The migrated multi-cloud infrastructure (Infra) */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-cloudmodel_IdList"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description No pacing slot within the 8 s wait budget; retry after the seconds given in Retry-After */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    MigrateInfra: {
        parameters: {
            query?: {
                /** @description Optional prefix for all resource names (e.g., 'blue' → 'blue-infra101', 'blue-vnet-01'). Applied at migration time. */
                nameSeed?: string;
                /** @description Reuse existing resources (VNet, SSH Key, Security Group) if they already exist, instead of creating new ones (default: true) */
                useExisting?: boolean;
            };
            header?: {
                /** @description Set to 'respond-async' to run this migration asynchronously (RFC 7240) */
                Prefer?: "respond-async";
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        /** @description Specify the information for the targeted multi-cloud infrastructure */
        requestBody: {
            content: {
                "application/json": components["schemas"]["controller.MigrateInfraRequest"];
            };
        };
        responses: {
            /** @description Successfully migrated to the multi-cloud infrastructure */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-controller_MigrateInfraResponse"];
                };
            };
            /** @description Migration started asynchronously - use GET /request/{reqId} to check status */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-model_AsyncJobResponse"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many concurrent async jobs, or no pacing slot within the 8 s wait budget; retry after the seconds given in Retry-After */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GetInfra: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Migrated Cloud Infrastructure ID (the actual ID returned by the migration API; includes NameSeed prefix if used, e.g., 'test-infra101') */
                infraId: string;
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The migrated multi-cloud infrastructure information */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-controller_MigrateInfraResponse"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description No pacing slot within the 8 s wait budget; retry after the seconds given in Retry-After */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    DeleteInfra: {
        parameters: {
            query?: {
                /** @description Whether to delete attached DataDisks after Infra deletion (default: false preserves/detaches DataDisks) */
                deleteDataDisks?: boolean;
                /** @description Option for deletion (refine removes only Failed VMs while preserving healthy VMs and shared resources) */
                option?: "terminate" | "force" | "refine";
            };
            header?: {
                /** @description Set to 'respond-async' to run this deletion asynchronously (RFC 7240) */
                Prefer?: "respond-async";
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Migrated Cloud Infrastructure ID (the actual ID returned by the migration API; includes NameSeed prefix if used, e.g., 'test-infra101') */
                infraId: string;
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The result of deleting the migrated multi-cloud infrastructure */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Deletion started asynchronously - use GET /request/{reqId} to check status */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-model_AsyncJobResponse"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many concurrent async jobs, or no pacing slot within the 30 s wait budget; retry after the seconds given in Retry-After */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    ListAvailableNodeDataDisks: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Infra ID */
                infraId: string;
                /** @description Node ID */
                nodeId: string;
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successfully listed attachable DataDisks */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-array_cloudmodel_DataDiskInfo"];
                };
            };
        };
    };
    AttachDetachNodeDataDisk: {
        parameters: {
            query: {
                /** @description Force detach if applicable */
                force?: boolean;
                /** @description Action option (attach or detach) */
                option: "attach" | "detach";
            };
            header?: never;
            path: {
                /** @description Infra ID */
                infraId: string;
                /** @description Node ID */
                nodeId: string;
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        /** @description DataDisk ID payload */
        requestBody: {
            content: {
                "application/json": components["schemas"]["controller.AttachDetachDataDiskReq"];
            };
        };
        responses: {
            /** @description Successfully updated Node DataDisk attachment */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-cloudmodel_NodeInfo"];
                };
            };
        };
    };
    ProvisionNodeDataDisk: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Infra ID */
                infraId: string;
                /** @description Node ID */
                nodeId: string;
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        /** @description Node DataDisk provisioning request */
        requestBody: {
            content: {
                "application/json": components["schemas"]["cloudmodel.DataDiskNodeReq"];
            };
        };
        responses: {
            /** @description Successfully provisioned and attached DataDisk */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-cloudmodel_NodeInfo"];
                };
            };
        };
    };
    CheckSSHReady: {
        parameters: {
            query?: {
                /** @description Response format (detail: include per-node SSH readiness information) */
                option?: "detail";
            };
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Migrated Cloud Infrastructure ID */
                infraId: string;
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description SSH readiness check completed */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-controller_CheckSSHReadyResponse"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Infrastructure not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Checked less than 30 s after the previous check for this infrastructure; retry after the seconds given in Retry-After */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    MigrateInfraWithDefaults: {
        parameters: {
            query?: never;
            header?: {
                /** @description Set to 'respond-async' to run this migration asynchronously (RFC 7240) */
                Prefer?: "respond-async";
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        /** @description Specify the information for the targeted multi-cloud infrastructure (Infra) */
        requestBody: {
            content: {
                "application/json": components["schemas"]["controller.MigrateInfraWithDefaultsRequest"];
            };
        };
        responses: {
            /** @description Successfully migrated to the multi-cloud infrastructure */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-controller_MigrateInfraWithDefaultsResponse"];
                };
            };
            /** @description Migration started asynchronously - use GET /request/{reqId} to check status */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-model_AsyncJobResponse"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many concurrent async jobs; retry later or without Prefer: respond-async */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    ListK8sClusters: {
        parameters: {
            query?: {
                /** @description Option for listing the migrated K8s clusters */
                option?: "id";
            };
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description List of migrated K8s clusters (or IDs when option=id) */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-array_model_K8sClusterInfo"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    MigrateK8sInfra: {
        parameters: {
            query?: {
                /** @description Optional prefix for all resource names (e.g., 'blue' -> 'blue-k8s-vpc', 'blue-on-prem-k8s-cluster'). Node group names are left unprefixed because they are scoped inside the cluster and bound by per-CSP length limits. Applied at migration time. */
                nameSeed?: string;
            };
            header?: {
                /** @description Set to 'respond-async' to run this migration asynchronously (RFC 7240) */
                Prefer?: "respond-async";
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        /** @description K8s infra recommendation (from POST /recommendation/k8sCluster) */
        requestBody: {
            content: {
                "application/json": components["schemas"]["controller.MigrateK8sInfraRequest"];
            };
        };
        responses: {
            /** @description K8s infra migrated successfully */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-controller_MigrateK8sInfraResponse"];
                };
            };
            /** @description Migration started asynchronously - use GET /request/{reqId} to check status */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-model_AsyncJobResponse"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many concurrent async jobs; retry later or without Prefer: respond-async */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GetK8sCluster: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description K8s Cluster ID */
                k8sClusterId: string;
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description K8s cluster information */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-controller_MigrateK8sInfraResponse"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    DeleteK8sCluster: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description K8s Cluster ID */
                k8sClusterId: string;
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description K8s cluster deleted */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    ListDataDisks: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successfully listed DataDisks */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-array_cloudmodel_DataDiskInfo"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    CreateDataDisk: {
        parameters: {
            query?: {
                /** @description Option (register for existing CSP disk) */
                option?: "register";
            };
            header?: never;
            path: {
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        /** @description DataDisk creation or registration specification */
        requestBody: {
            content: {
                "application/json": components["schemas"]["cloudmodel.DataDiskReq"];
            };
        };
        responses: {
            /** @description Successfully created or registered DataDisk */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-cloudmodel_DataDiskInfo"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GetDataDisk: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description DataDisk ID */
                dataDiskId: string;
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successfully retrieved DataDisk */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-cloudmodel_DataDiskInfo"];
                };
            };
            /** @description DataDisk not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    UpsizeDataDisk: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description DataDisk ID */
                dataDiskId: string;
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        /** @description Upsize request */
        requestBody: {
            content: {
                "application/json": components["schemas"]["cloudmodel.DataDiskUpsizeReq"];
            };
        };
        responses: {
            /** @description Successfully upsized DataDisk */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-cloudmodel_DataDiskInfo"];
                };
            };
            /** @description Invalid request or unsupported upsize */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description DataDisk not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    DeleteDataDisk: {
        parameters: {
            query?: {
                /** @description Force detach and delete if currently attached */
                force?: boolean;
            };
            header?: never;
            path: {
                /** @description DataDisk ID */
                dataDiskId: string;
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successfully deleted DataDisk */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description DataDisk is currently attached */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    ListMigratedSecurityGroups: {
        parameters: {
            query?: {
                /** @description Field key for filtering (ex: systemLabel) */
                filterKey?: string;
                /** @description Field value for filtering (ex: Registered from CSP resource) */
                filterVal?: string;
                /** @description Option */
                option?: "id";
            };
            header?: {
                /** @description Credential holder ID for selecting which credentials to use (default: system default holder) */
                "x-credential-holder"?: string;
                /** @description Custom request ID for tracking */
                "x-request-id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Different return structures by the given option param */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["controller.JSONResult"] & {
                        "[DEFAULT]"?: components["schemas"]["resource.RestGetAllSecurityGroupResponse"];
                        "[ID]"?: components["schemas"]["model.IdList"];
                    };
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
        };
    };
    CreateMigratedSecurityGroup: {
        parameters: {
            query?: {
                /** @description Option: [required params for register] connectionName, name, vNetId, cspResourceId */
                option?: "register";
            };
            header?: {
                /** @description Credential holder ID for selecting which credentials to use (default: system default holder) */
                "x-credential-holder"?: string;
                /** @description Custom request ID for tracking */
                "x-request-id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        /** @description Details for an securityGroup object */
        requestBody: {
            content: {
                "application/json": components["schemas"]["model.SecurityGroupReq"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SecurityGroupInfo"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
        };
    };
    DeleteMigratedSecurityGroups: {
        parameters: {
            query?: {
                /** @description Delete resources containing matched ID-substring only */
                match?: string;
            };
            header?: {
                /** @description Credential holder ID for selecting which credentials to use (default: system default holder) */
                "x-credential-holder"?: string;
                /** @description Custom request ID for tracking */
                "x-request-id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ResourceDeleteResults"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
        };
    };
    GetMigratedSecurityGroup: {
        parameters: {
            query?: never;
            header?: {
                /** @description Credential holder ID for selecting which credentials to use (default: system default holder) */
                "x-credential-holder"?: string;
                /** @description Custom request ID for tracking */
                "x-request-id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
                /** @description Security Group ID */
                sgId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SecurityGroupInfo"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
        };
    };
    DeleteMigratedSecurityGroup: {
        parameters: {
            query?: never;
            header?: {
                /** @description Credential holder ID for selecting which credentials to use (default: system default holder) */
                "x-credential-holder"?: string;
                /** @description Custom request ID for tracking */
                "x-request-id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
                /** @description Security Group ID */
                sgId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
        };
    };
    ListMigratedSSHKeys: {
        parameters: {
            query?: {
                /** @description Field key for filtering (ex: systemLabel) */
                filterKey?: string;
                /** @description Field value for filtering (ex: Registered from CSP resource) */
                filterVal?: string;
                /** @description Option */
                option?: "id";
            };
            header?: {
                /** @description Credential holder ID for selecting which credentials to use (default: system default holder) */
                "x-credential-holder"?: string;
                /** @description Custom request ID for tracking */
                "x-request-id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Different return structures by the given option param */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["controller.JSONResult"] & {
                        "[DEFAULT]"?: components["schemas"]["resource.RestGetAllSshKeyResponse"];
                        "[ID]"?: components["schemas"]["model.IdList"];
                    };
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
        };
    };
    CreateMigratedSSHKey: {
        parameters: {
            query?: {
                /** @description Option: [required params for register] connectionName, name, cspResourceId, fingerprint, username, publicKey, privateKey */
                option?: "register";
            };
            header?: {
                /** @description Credential holder ID for selecting which credentials to use (default: system default holder) */
                "x-credential-holder"?: string;
                /** @description Custom request ID for tracking */
                "x-request-id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        /** @description Details for an SSH key object */
        requestBody: {
            content: {
                "application/json": components["schemas"]["model.SshKeyReq"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SshKeyInfo"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
        };
    };
    DeleteMigratedSSHKeys: {
        parameters: {
            query?: {
                /** @description Delete resources containing matched ID-substring only */
                match?: string;
            };
            header?: {
                /** @description Credential holder ID for selecting which credentials to use (default: system default holder) */
                "x-credential-holder"?: string;
                /** @description Custom request ID for tracking */
                "x-request-id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ResourceDeleteResults"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
        };
    };
    GetMigratedSSHKey: {
        parameters: {
            query?: never;
            header?: {
                /** @description Credential holder ID for selecting which credentials to use (default: system default holder) */
                "x-credential-holder"?: string;
                /** @description Custom request ID for tracking */
                "x-request-id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
                /** @description SSH Key ID */
                sshKeyId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SshKeyInfo"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
        };
    };
    DeleteMigratedSSHKey: {
        parameters: {
            query?: never;
            header?: {
                /** @description Credential holder ID for selecting which credentials to use (default: system default holder) */
                "x-credential-holder"?: string;
                /** @description Custom request ID for tracking */
                "x-request-id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
                /** @description SSH Key ID */
                sshKeyId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
        };
    };
    ListMigratedVNets: {
        parameters: {
            query?: {
                /** @description Field key for filtering (ex: cspResourceName) */
                filterKey?: string;
                /** @description Field value for filtering (ex: default-alibaba-ap-northeast-1-vpc) */
                filterVal?: string;
                /** @description Option */
                option?: "id";
            };
            header?: {
                /** @description Credential holder ID for selecting which credentials to use (default: system default holder) */
                "x-credential-holder"?: string;
                /** @description Custom request ID for tracking */
                "x-request-id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Different return structures by the given option param */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["controller.JSONResult"] & {
                        "[DEFAULT]"?: components["schemas"]["resource.RestGetAllVNetResponse"];
                        "[ID]"?: components["schemas"]["model.IdList"];
                    };
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
        };
    };
    CreateVNet: {
        parameters: {
            query?: never;
            header?: {
                /** @description Credential holder ID for selecting which credentials to use (default: system default holder) */
                "x-credential-holder"?: string;
                /** @description Custom request ID for tracking */
                "x-request-id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        /** @description Virtual Network creation request */
        requestBody: {
            content: {
                "application/json": components["schemas"]["model.VNetReq"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.VNetInfo"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
        };
    };
    DeleteMigratedVNets: {
        parameters: {
            query?: {
                /** @description Delete resources containing matched ID-substring only */
                match?: string;
            };
            header?: {
                /** @description Credential holder ID for selecting which credentials to use (default: system default holder) */
                "x-credential-holder"?: string;
                /** @description Custom request ID for tracking */
                "x-request-id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ResourceDeleteResults"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
        };
    };
    GetMigratedVNet: {
        parameters: {
            query?: never;
            header?: {
                /** @description Credential holder ID for selecting which credentials to use (default: system default holder) */
                "x-credential-holder"?: string;
                /** @description Custom request ID for tracking */
                "x-request-id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
                /** @description Virtual Network ID */
                vNetId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.VNetInfo"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
        };
    };
    DeleteMigratedVNet: {
        parameters: {
            query?: {
                /** @description Action */
                action?: "withsubnets" | "force";
            };
            header?: {
                /** @description Credential holder ID for selecting which credentials to use (default: system default holder) */
                "x-credential-holder"?: string;
                /** @description Custom request ID for tracking */
                "x-request-id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
                /** @description Virtual Network ID */
                vNetId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.SimpleMsg"];
                };
            };
        };
    };
    GetSecurityPublicKey: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Public key bundle containing keyId, algorithm, publicKey (PEM), and expiresAt */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-transx_PublicKeyBundle"];
                };
            };
            /** @description Key generation failed */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    AlignNames: {
        parameters: {
            query: {
                /** @description New name of the resource (after change) */
                newName: string;
                /** @description Current name of the resource (before change) */
                oldName: string;
                /** @description Resource type to rename */
                resourceType: "vNet" | "subnet" | "securityGroup" | "sshKey" | "infra";
            };
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description The recommendation model to update */
        requestBody: {
            content: {
                "application/json": components["schemas"]["cloudmodel.RecommendedInfra"];
            };
        };
        responses: {
            /** @description Updated and validated model (base names) */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-cloudmodel_RecommendedInfra"];
                };
            };
            /** @description Invalid request or referential integrity failure */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    PreviewInfra: {
        parameters: {
            query?: {
                /** @description Prefix to apply to all resource names (e.g., 'blue' → 'blue-vnet-01') */
                nameSeed?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description The recommendation model (base names) */
        requestBody: {
            content: {
                "application/json": components["schemas"]["cloudmodel.RecommendedInfra"];
            };
        };
        responses: {
            /** @description Model with NameSeed applied to all names */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-cloudmodel_RecommendedInfra"];
                };
            };
            /** @description Invalid request format */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    ValidateNames: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description The recommendation model to validate */
        requestBody: {
            content: {
                "application/json": components["schemas"]["cloudmodel.RecommendedInfra"];
            };
        };
        responses: {
            /** @description Naming and referential integrity are valid */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Referential integrity validation failure */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GetReadyz: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["common.SimpleMessage"];
                };
            };
            /** @description Service Unavailable */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["common.SimpleMessage"];
                };
            };
        };
    };
    GetSpecDiskOptions: {
        parameters: {
            query?: {
                /** @description Optional OS Image ID */
                imageId?: string;
                /** @description Namespace ID */
                nsId?: string;
                /** @description Optional OS type hint */
                osType?: string;
            };
            header?: never;
            path: {
                /** @description VM Spec ID (URL-encoded if containing +) */
                specId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successfully retrieved spec disk options */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Spec or diskOptions API not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GetDiskSupport: {
        parameters: {
            query?: {
                /** @description Cloud provider name (e.g., aws, azure, gcp) */
                provider?: string;
                /** @description Region name */
                region?: string;
                /** @description Filter view (e.g., available) */
                view?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successfully retrieved CSP disk support rules */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Failed to query disk support */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    RecommendInfraCandidates: {
        parameters: {
            query?: {
                /** @description Provider (e.g., aws, azure, gcp) */
                desiredCsp?: "aws" | "azure" | "gcp" | "alibaba" | "tencent" | "ibm" | "ncp" | "nhn";
                /** @description Region (e.g., ap-northeast-2) */
                desiredRegion?: string;
                /** @description Limit (default: 3) the number of recommended infrastructures */
                limit?: number;
                /** @description Minimum match rate for highly-matched classification (default: 85.0, range: 0-100) */
                minMatchRate?: number;
                /** @description Sizing policy for GPU+NLB topology resolution (default: rightSizeUp) */
                sizingPolicy?: "rightSizeUp" | "dividing" | "auto";
            };
            header?: {
                /** @description Set to 'respond-async' to run this recommendation asynchronously (RFC 7240) */
                Prefer?: "respond-async";
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Specify the source infrastructure to be migrated */
        requestBody: {
            content: {
                "application/json": components["schemas"]["controller.RecommendInfraRequest"];
            };
        };
        responses: {
            /** @description Successfully recommended infrastructure candidates */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-array_cloudmodel_RecommendedInfra"];
                };
            };
            /** @description Recommendation started asynchronously - use GET /request/{reqId} to check status */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-model_AsyncJobResponse"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Unprocessable hardware/topology conflict under selected sizingPolicy */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during recommendation */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many requests - retry after the given time */
            503: {
                headers: {
                    /** @description Seconds until client should retry */
                    "Retry-After"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    RecommendInfraWithDefaults: {
        parameters: {
            query?: {
                /** @description Provider (e.g., aws, azure, gcp) */
                desiredCsp?: "aws" | "azure" | "gcp" | "alibaba" | "tencent" | "ibm" | "ncp" | "nhn";
                /** @description Region (e.g., ap-northeast-2) */
                desiredRegion?: string;
            };
            header?: {
                /** @description Set to 'respond-async' to run this recommendation asynchronously (RFC 7240) */
                Prefer?: "respond-async";
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Specify the source infrastructure to be migrated */
        requestBody: {
            content: {
                "application/json": components["schemas"]["controller.RecommendInfraWithDefaultsRequest"];
            };
        };
        responses: {
            /** @description The result of recommended infrastructure */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-controller_RecommendInfraWithDefaultsResponse"];
                };
            };
            /** @description Recommendation started asynchronously - use GET /request/{reqId} to check status */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-model_AsyncJobResponse"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many concurrent async jobs; retry later or without Prefer: respond-async */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    RecommendInfraWithNlbCandidates: {
        parameters: {
            query?: {
                /** @description Target CSP (e.g., aws, azure, gcp) */
                desiredCsp?: "aws" | "azure" | "gcp" | "alibaba" | "tencent" | "ibm" | "ncp" | "nhn";
                /** @description Target region (e.g., ap-northeast-2) */
                desiredRegion?: string;
                /** @description Maximum number of candidates to return */
                limit?: number;
                /** @description Minimum match rate (0-100) for highly-matched classification */
                minMatchRate?: number;
                /** @description Sizing policy for GPU+NLB topology resolution (default: rightSizeUp) */
                sizingPolicy?: "rightSizeUp" | "dividing" | "auto";
            };
            header?: {
                /** @description Set to 'respond-async' to run this recommendation asynchronously (RFC 7240) */
                Prefer?: "respond-async";
                /** @description Unique request ID (auto-generated if not provided) */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Source infra including NLBs (from cm-honeybee) */
        requestBody: {
            content: {
                "application/json": components["schemas"]["controller.RecommendInfraWithNlbRequest"];
            };
        };
        responses: {
            /** @description NLB-aware recommendation candidates */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-array_cloudmodel_RecommendedInfra"];
                };
            };
            /** @description Recommendation started asynchronously - use GET /request/{reqId} to check status */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-model_AsyncJobResponse"];
                };
            };
            /** @description Invalid request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Unprocessable hardware/topology conflict under selected sizingPolicy */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many requests - retry after the given time */
            503: {
                headers: {
                    /** @description Seconds until client should retry */
                    "Retry-After"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    RecommendK8sInfra: {
        parameters: {
            query: {
                /** @description Provider (e.g., aws) */
                desiredProvider: "aws" | "azure" | "gcp" | "alibaba" | "tencent" | "ibm" | "ncp" | "nhn";
                /** @description Region (e.g., ap-northeast-2) */
                desiredRegion: string;
            };
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Source on-premise infra (must include k8sCluster and nodes with role=worker) */
        requestBody: {
            content: {
                "application/json": components["schemas"]["controller.RecommendK8sInfraRequest"];
            };
        };
        responses: {
            /** @description K8s infra recommendation (pass directly to POST /migration/ns/{nsId}/k8sCluster) */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-controller_RecommendK8sInfraResponse"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    RecommendObjectStorage: {
        parameters: {
            query?: {
                /** @description CSP (e.g., aws, azure, gcp) */
                desiredCsp?: "aws" | "azure" | "gcp" | "alibaba" | "tencent" | "ibm" | "openstack" | "ncp" | "nhn" | "kt";
                /** @description Region (e.g., ap-northeast-2) */
                desiredRegion?: string;
            };
            header?: {
                /** @description Set to 'respond-async' to run this recommendation asynchronously (RFC 7240) */
                Prefer?: "respond-async";
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Specify the your object storage to be migrated */
        requestBody: {
            content: {
                "application/json": components["schemas"]["controller.RecommendObjectStorageRequest"];
            };
        };
        responses: {
            /** @description Successfully recommended object storage */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-storagemodel_RecommendedObjectStorage"];
                };
            };
            /** @description Recommendation started asynchronously - use GET /request/{reqId} to check status */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-model_AsyncJobResponse"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during recommendation */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many concurrent async jobs; retry later or without Prefer: respond-async */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GetObjectStorageSupport: {
        parameters: {
            query?: {
                /** @description CSP Type filter (e.g., aws, azure, gcp) */
                providerName?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ObjectStorageSupportResponse"];
                };
            };
        };
    };
    RecommendRDBMS: {
        parameters: {
            query?: {
                /** @description CSP (e.g., aws, azure, gcp) */
                desiredCsp?: "aws" | "azure" | "gcp" | "alibaba" | "tencent" | "ibm" | "openstack" | "ncp" | "nhn";
                /** @description Region (e.g., ap-northeast-2) */
                desiredRegion?: string;
            };
            header?: {
                /** @description Set to 'respond-async' to run this recommendation asynchronously (RFC 7240) */
                Prefer?: "respond-async";
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Specify source RDBMS instances to be migrated */
        requestBody: {
            content: {
                "application/json": components["schemas"]["controller.RecommendRDBMSRequest"];
            };
        };
        responses: {
            /** @description Successfully recommended managed RDBMS */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-rdbmsmodel_RecommendedRDBMS"];
                };
            };
            /** @description Recommendation started asynchronously - use GET /request/{reqId} to check status */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-model_AsyncJobResponse"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during recommendation */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many concurrent async jobs; retry later or without Prefer: respond-async */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GetRDBMSCapability: {
        parameters: {
            query: {
                /** @description Connection Name (e.g., aws-ap-northeast-2) */
                connectionName: string;
                /** @description Database Engine filter (e.g., mysql, mariadb) */
                dbEngine?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["rdbmsmodel.RDBMSCapabilityResponse"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GetRDBMSSupport: {
        parameters: {
            query?: {
                /** @description CSP Type filter (e.g., aws, azure, gcp) */
                providerName?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["rdbmsmodel.RDBMSSupportResponse"];
                };
            };
        };
    };
    ValidateRDBMSRecommendation: {
        parameters: {
            query?: {
                /** @description Namespace ID (defaults to 'mig01') */
                nsId?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: components["requestBodies"]["rdbmsmodel.RDBMSCreateRequest"];
        responses: {
            /** @description Successfully validated RDBMS configuration */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-rdbmsmodel_RDBMSCreateRequest"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Validation error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    RecommendMultiInfraCandidates: {
        parameters: {
            query?: {
                /** @description Minimum match rate for highly-matched classification (default: 85.0, range: 0-100) */
                minMatchRate?: number;
            };
            header?: {
                /** @description Set to 'respond-async' to run this recommendation asynchronously (RFC 7240) */
                Prefer?: "respond-async";
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Target CSP/region pairs and the source infrastructure to be migrated */
        requestBody: {
            content: {
                "application/json": components["schemas"]["controller.RecommendMultiInfraRequest"];
            };
        };
        responses: {
            /** @description One recommended (or failed/nothing-to-recommend) candidate per target, in request order */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-array_cloudmodel_RecommendedInfra"];
                };
            };
            /** @description Recommendation started asynchronously - use GET /request/{reqId} to check status */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-model_AsyncJobResponse"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during recommendation */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many concurrent async jobs; retry later or without Prefer: respond-async */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    RecommendMultiInfraWithNlbCandidates: {
        parameters: {
            query?: {
                /** @description Minimum match rate for highly-matched classification (default: 85.0, range: 0-100) */
                minMatchRate?: number;
                /** @description Sizing policy for GPU+NLB topology resolution (default: rightSizeUp) */
                sizingPolicy?: "rightSizeUp" | "dividing" | "auto";
            };
            header?: {
                /** @description Set to 'respond-async' to run this recommendation asynchronously (RFC 7240) */
                Prefer?: "respond-async";
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Target CSP/region pairs and the source infra including NLBs */
        requestBody: {
            content: {
                "application/json": components["schemas"]["controller.RecommendMultiInfraWithNlbRequest"];
            };
        };
        responses: {
            /** @description One recommended (or failed/nothing-to-recommend) candidate per target, in request order */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-array_cloudmodel_RecommendedInfra"];
                };
            };
            /** @description Recommendation started asynchronously - use GET /request/{reqId} to check status */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-model_AsyncJobResponse"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during recommendation */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many concurrent async jobs; retry later or without Prefer: respond-async */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    RecommendK8sNodeGroupImages: {
        parameters: {
            query?: {
                /** @description Provider (e.g., aws) */
                desiredProvider?: "aws" | "azure" | "gcp" | "alibaba" | "tencent" | "ibm" | "ncp" | "nhn";
                /** @description Region (e.g., ap-northeast-2) */
                desiredRegion?: string;
            };
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: components["requestBodies"]["controller.RecommendK8sNodeGroupSpecsRequest"];
        responses: {
            /** @description Successfully recommended K8s worker node image(s) */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-cloudmodel_RecommendedOsImageList"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during recommendation */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    RecommendK8sNodeGroupSpecs: {
        parameters: {
            query?: {
                /** @description Provider (e.g., aws) */
                desiredProvider?: "aws" | "azure" | "gcp" | "alibaba" | "tencent" | "ibm" | "ncp" | "nhn";
                /** @description Region (e.g., ap-northeast-2) */
                desiredRegion?: string;
                /** @description Max spec candidates per node group (default: 3, max: 30) */
                limit?: number;
            };
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: components["requestBodies"]["controller.RecommendK8sNodeGroupSpecsRequest"];
        responses: {
            /** @description Successfully recommended K8s worker node spec(s) */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-cloudmodel_RecommendedSpecList"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during recommendation */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    RecommendVmOsImages: {
        parameters: {
            query?: {
                /** @description Provider (e.g., aws, azure, gcp) */
                desiredProvider?: "aws" | "azure" | "gcp" | "alibaba" | "tencent" | "ibm" | "ncp" | "nhn";
                /** @description Region (e.g., ap-northeast-2) */
                desiredRegion?: string;
            };
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: components["requestBodies"]["controller.RecommendInfraRequest"];
        responses: {
            /** @description Successfully recommended VM OS image(s) */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-cloudmodel_RecommendedOsImageList"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during recommendation */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    RecommendSecurityGroups: {
        parameters: {
            query?: {
                /** @description Provider (e.g., aws, azure, gcp) */
                desiredProvider?: "aws" | "azure" | "gcp" | "alibaba" | "tencent" | "ibm" | "ncp" | "nhn";
                /** @description Region (e.g., ap-northeast-2) */
                desiredRegion?: string;
            };
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: components["requestBodies"]["controller.RecommendInfraRequest"];
        responses: {
            /** @description Successfully recommended security group(s) */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-cloudmodel_RecommendedSecurityGroupList"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during recommendation */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many requests - retry after the given time */
            503: {
                headers: {
                    /** @description Seconds until client should retry */
                    "Retry-After"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    RecommendVmSpecs: {
        parameters: {
            query?: {
                /** @description Provider (e.g., aws, azure, gcp) */
                desiredProvider?: "aws" | "azure" | "gcp" | "alibaba" | "tencent" | "ibm" | "ncp" | "nhn";
                /** @description Region (e.g., ap-northeast-2) */
                desiredRegion?: string;
                /** @description Target Machine ID to focus recommendation on (optional) */
                targetMachineId?: string;
            };
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: components["requestBodies"]["controller.RecommendInfraRequest"];
        responses: {
            /** @description Successfully recommended VM spec(s) */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-cloudmodel_RecommendedSpecList"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during recommendation */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    RecommendVNet: {
        parameters: {
            query?: {
                /** @description Provider (e.g., aws, azure, gcp) */
                desiredProvider?: "aws" | "azure" | "gcp" | "alibaba" | "tencent" | "ibm" | "ncp" | "nhn";
                /** @description Region (e.g., ap-northeast-2) */
                desiredRegion?: string;
            };
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: components["requestBodies"]["controller.RecommendInfraRequest"];
        responses: {
            /** @description Successfully recommended vNet(s) */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-cloudmodel_RecommendedVNetList"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during recommendation */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Too many requests - retry after the given time */
            503: {
                headers: {
                    /** @description Seconds until client should retry */
                    "Retry-After"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GenerateMigrationReport: {
        parameters: {
            query?: {
                /** @description Download as file: true for file download, false for inline display (only affects browsers/Swagger UI, not curl) */
                download?: "true" | "false";
                /** @description Report format: md, html, or json */
                format?: "md" | "html" | "json";
            };
            header?: never;
            path: {
                /**
                 * @description Infra ID
                 * @example "infra101"
                 */
                infraId: string;
                /**
                 * @description Namespace ID
                 * @example "mig01"
                 */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody: components["requestBodies"]["controller.GenerateMigrationReportRequest"];
        responses: {
            /** @description Migration report in markdown, HTML, or JSON format */
            200: {
                headers: {
                    /** @description inline; filename="migration-report.md" or "migration-report.html" (or attachment when download=true) */
                    "Content-Disposition"?: string;
                    /** @description text/markdown; charset=utf-8 or text/html; charset=utf-8 or application/json */
                    "Content-Type"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-report_MigrationReport"];
                    "text/html": components["schemas"]["model.ApiResponse-report_MigrationReport"];
                    "text/markdown": components["schemas"]["model.ApiResponse-report_MigrationReport"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                    "text/html": components["schemas"]["model.ApiResponse-any"];
                    "text/markdown": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during report generation */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                    "text/html": components["schemas"]["model.ApiResponse-any"];
                    "text/markdown": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GenerateK8sMigrationReport: {
        parameters: {
            query?: {
                /** @description Download as file: true for file download, false for inline display (only affects browsers/Swagger UI, not curl) */
                download?: "true" | "false";
                /** @description Report format: md, html, or json */
                format?: "md" | "html" | "json";
            };
            header?: never;
            path: {
                /**
                 * @description K8s Cluster ID
                 * @example "mig-k8s-cluster"
                 */
                clusterId: string;
                /**
                 * @description Namespace ID
                 * @example "mig01"
                 */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody: components["requestBodies"]["controller.GenerateMigrationReportRequest"];
        responses: {
            /** @description Successfully generated K8s migration report (format varies by 'format' parameter) */
            200: {
                headers: {
                    /** @description inline; filename="k8s-migration-report.md" or "k8s-migration-report.html" (or attachment when download=true) */
                    "Content-Disposition"?: string;
                    /** @description text/markdown; charset=utf-8 or text/html; charset=utf-8 or application/json */
                    "Content-Type"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-report_K8sMigrationReport"];
                    "text/html": components["schemas"]["model.ApiResponse-report_K8sMigrationReport"];
                    "text/markdown": components["schemas"]["model.ApiResponse-report_K8sMigrationReport"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                    "text/html": components["schemas"]["model.ApiResponse-any"];
                    "text/markdown": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during report generation */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                    "text/html": components["schemas"]["model.ApiResponse-any"];
                    "text/markdown": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GetRequest: {
        parameters: {
            query?: {
                /** @description Omit requestInfo.body and responseData for lightweight polling (default: false) */
                brief?: boolean;
                /** @description Include outbound CB-Tumblebug subRequests list (default: true) */
                withSubRequests?: boolean;
                /** @description Enrich active (Handling) subRequests with live upstream status/progress from CB-Tumblebug (default: false) */
                withTumblebug?: boolean;
            };
            header?: never;
            path: {
                /** @description Request ID (from X-Request-Id header of a previous Beetle API call) */
                reqId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-common_RequestDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    DeleteRequest: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Request ID to delete (from X-Request-Id header of a previous Beetle API call) */
                reqId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GetAllRequests: {
        parameters: {
            query?: {
                /** @description Omit requestInfo.body and responseData for lightweight listing (default: false) */
                brief?: boolean;
                /** @description Maximum number of recent requests to return (0 = unlimited) */
                limit?: number;
                /** @description Filter by HTTP method (GET, POST, PUT, DELETE, etc.) */
                method?: "GET" | "POST" | "PUT" | "DELETE";
                /** @description Option to save the results to a file (set 'true' to activate) */
                savefile?: "true" | "false";
                /** @description Filter by X-Request-Source header or tumblebugSource substring */
                source?: string;
                /** @description Filter by request status */
                status?: "Handling" | "Success" | "Error";
                /** @description Filter by time in minutes from now (to get recent requests) */
                time?: string;
                /** @description Filter by request URL substring */
                url?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-controller_GetAllRequestsResponse"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    DeleteAllRequests: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GenerateSourceInfraSummary: {
        parameters: {
            query?: {
                /** @description Download as file: true for file download, false for inline display (only affects browsers/Swagger UI, not curl) */
                download?: "true" | "false";
                /** @description Summary format: md, html, or json */
                format?: "md" | "html" | "json";
            };
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Source infrastructure data */
        requestBody: {
            content: {
                "application/json": components["schemas"]["controller.GenerateSourceInfraSummaryRequest"];
            };
        };
        responses: {
            /** @description Successfully generated source infrastructure summary (format varies by 'format' parameter) */
            200: {
                headers: {
                    /** @description inline; filename="source-summary.md" or "source-summary.html" (or attachment when download=true) */
                    "Content-Disposition"?: string;
                    /** @description text/markdown; charset=utf-8 or text/html; charset=utf-8 */
                    "Content-Type"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-summary_SourceInfraSummary"];
                    "text/html": components["schemas"]["model.ApiResponse-summary_SourceInfraSummary"];
                    "text/markdown": components["schemas"]["model.ApiResponse-summary_SourceInfraSummary"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                    "text/html": components["schemas"]["model.ApiResponse-any"];
                    "text/markdown": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during summary generation */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                    "text/html": components["schemas"]["model.ApiResponse-any"];
                    "text/markdown": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    AnalyzeSourceDependencies: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description On-premise infrastructure model */
        requestBody: {
            content: {
                "application/json": components["schemas"]["controller.GenerateSourceInfraSummaryRequest"];
            };
        };
        responses: {
            /** @description Successfully analyzed source node dependencies */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-summary_DependencyAnalysisResult"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GenerateTargetInfraSummary: {
        parameters: {
            query?: {
                /** @description Download as file: true for file download, false for inline display (only affects browsers/Swagger UI, not curl) */
                download?: "true" | "false";
                /** @description Summary format: md, html, or json */
                format?: "md" | "html" | "json";
            };
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Infra ID */
                infraId: string;
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successfully generated target infrastructure summary (format varies by 'format' parameter) */
            200: {
                headers: {
                    /** @description inline; filename="target-summary.md" or "target-summary.html" (or attachment when download=true) */
                    "Content-Disposition"?: string;
                    /** @description text/markdown; charset=utf-8 or text/html; charset=utf-8 */
                    "Content-Type"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-summary_TargetInfraSummary"];
                    "text/html": components["schemas"]["model.ApiResponse-summary_TargetInfraSummary"];
                    "text/markdown": components["schemas"]["model.ApiResponse-summary_TargetInfraSummary"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                    "text/html": components["schemas"]["model.ApiResponse-any"];
                    "text/markdown": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during summary generation */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                    "text/html": components["schemas"]["model.ApiResponse-any"];
                    "text/markdown": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GenerateTargetK8sInfraSummary: {
        parameters: {
            query?: {
                /** @description Download as file: true for file download, false for inline display (only affects browsers/Swagger UI, not curl) */
                download?: "true" | "false";
                /** @description Summary format: md, html, or json */
                format?: "md" | "html" | "json";
            };
            header?: {
                /** @description Unique request ID (auto-generated if not provided). Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description K8s Cluster ID */
                clusterId: string;
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successfully generated target K8s infrastructure summary (format varies by 'format' parameter) */
            200: {
                headers: {
                    /** @description inline; filename="target-k8s-summary.md" or "target-k8s-summary.html" (or attachment when download=true) */
                    "Content-Disposition"?: string;
                    /** @description text/markdown; charset=utf-8 or text/html; charset=utf-8 */
                    "Content-Type"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-summary_TargetK8sInfraSummary"];
                    "text/html": components["schemas"]["model.ApiResponse-summary_TargetK8sInfraSummary"];
                    "text/markdown": components["schemas"]["model.ApiResponse-summary_TargetK8sInfraSummary"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                    "text/html": components["schemas"]["model.ApiResponse-any"];
                    "text/markdown": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal server error during summary generation */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                    "text/html": components["schemas"]["model.ApiResponse-any"];
                    "text/markdown": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    TestAuth: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successfully authenticated */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-map_string_string"];
                };
            };
            /** @description Invalid request parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    TestStreamingResponse: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Multiple JSON objects */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
        };
    };
    TestTracing: {
        parameters: {
            query?: never;
            header?: {
                /** @description W3C Trace Context (e.g., 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01). Used for distributed tracing. */
                traceparent?: string;
                /** @description Unique request ID. Used for tracking request status and correlating logs. */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Tumblebug service is ready */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-string"];
                };
            };
            /** @description Tumblebug service unavailable */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    ListTestIssues: {
        parameters: {
            query?: {
                /** @description Issue category (code-bug, csp-policy, quota-or-rate-limit, timeout) */
                category?: string;
                /** @description Affected CSP filter (e.g., aws, azure) */
                csp?: string;
                /** @description Maximum number of issues to return */
                limit?: number;
                /** @description Subsystem attribution (cm-beetle, cb-tumblebug, cb-spider, csp-constraint, env-transient) */
                subsystem?: string;
                /** @description Triage status (draft, confirmed, filed, resolved, dismissed) */
                triageStatus?: string;
            };
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Deduplicated 5W1H issue candidates */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-array_artifact_TestIssue"];
                };
            };
            /** @description Invalid query parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal repository error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GetTestIssue: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Issue fingerprint */
                fingerprint: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Test issue detail */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-artifact_TestIssueDetail"];
                };
            };
            /** @description Test issue not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal repository error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    UpdateTestIssueTriage: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Issue fingerprint */
                fingerprint: string;
            };
            cookie?: never;
        };
        /** @description Triage update payload */
        requestBody: {
            content: {
                "application/json": components["schemas"]["artifact.UpdateTestIssueTriageReq"];
            };
        };
        responses: {
            /** @description Updated test issue */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-artifact_TestIssue"];
                };
            };
            /** @description Invalid triage payload */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Test issue not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal repository error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    ListTestRuns: {
        parameters: {
            query?: {
                /** @description Maximum number of runs to return */
                limit?: number;
                /** @description Run status */
                status?: "running" | "completed" | "aborted";
                /** @description Execution tier */
                tier?: "dry-run" | "live";
            };
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Recorded test runs */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-array_artifact_TestRun"];
                };
            };
            /** @description Invalid query parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    RecordTestRun: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Test run payload */
        requestBody: {
            content: {
                "application/json": components["schemas"]["artifact.RecordTestRunReq"];
            };
        };
        responses: {
            /** @description Recorded test run summary */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-artifact_RecordTestRunResp"];
                };
            };
            /** @description Invalid test run payload */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal repository error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    GetTestRun: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Test Run ID */
                runId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Test run detail */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-artifact_TestRunDetail"];
                };
            };
            /** @description Test run not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
            /** @description Internal repository error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    ValidateInfra: {
        parameters: {
            query?: {
                /** @description Validate as if reusing existing resources (VNet, SSH Key, Security Group) instead of creating new ones (default: true); should match the `useExisting` value intended for the actual migration call */
                useExisting?: boolean;
            };
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        /** @description The target infrastructure model to validate */
        requestBody: {
            content: {
                "application/json": components["schemas"]["controller.ValidateInfraRequest"];
            };
        };
        responses: {
            /** @description Validation outcome: valid flag plus zero or more issues */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-validation_ValidationResult"];
                };
            };
            /** @description Invalid request body or parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
    ValidateK8sInfra: {
        parameters: {
            query?: never;
            header?: {
                /** @description Unique request ID */
                "X-Request-Id"?: string;
            };
            path: {
                /** @description Namespace ID */
                nsId: string;
            };
            cookie?: never;
        };
        /** @description The target Kubernetes infrastructure model to validate */
        requestBody: {
            content: {
                "application/json": components["schemas"]["controller.ValidateK8sInfraRequest"];
            };
        };
        responses: {
            /** @description Validation outcome: valid flag plus zero or more issues */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-validation_ValidationResult"];
                };
            };
            /** @description Invalid request body or parameters */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["model.ApiResponse-any"];
                };
            };
        };
    };
}
