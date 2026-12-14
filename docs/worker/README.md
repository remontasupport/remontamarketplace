# The worker api

How a signed-in worker's own screens talk to `apps/api`. Written from the code; when an entry, a rule or a
limit changes, update this file in the same PR. Design record: `aidlc-docs/construction/worker-area/`
(unit U1 of the worker-profile-api cycle); the token is the same as the admin screens' (`docs/admin/README.md`).

## 1. The token and the ownership rule

Every worker entry needs `Authorization: Bearer <token>`: the JWT `apps/app` mints at `GET /api/auth/api-token`
from the worker's session (`sub` = the user id, `role` = `WORKER`, five minutes; `docs/admin/README.md` §1 has the
claims, the rejections and how to mint one by hand for the staging checklist).

**Ownership (R1).** Every worker entry acts on the profile whose `userId` is the token's subject. No entry takes
a user id or a profile id in its path, query or body, so there is no request value that can name another worker.
A child row named by id (a document, a photo, an application: later units) that is not the caller's is **404,
never 403**. A `WORKER` token whose account has no `worker_profiles` row is 404 too, with one warn line
`{reason: 'WORKER_PROFILE_NOT_FOUND', userId}` in the log (a data fault, not a client error). Any other role is
403 from the pipeline before a handler runs. An impersonating admin's token carries the worker as `sub` and the
admin as `act`; the log lines carry both ids; nothing else differs.

## 2. Entries

Declared in `packages/api-contract/src/worker.contract.ts`; handled in `apps/api/src/modules/worker/`. Every
entry is built with `workerRead()` or `workerWrite(audit)`: reads are `access: WORKER`, no CAPTCHA,
120 per minute per user and 300 per minute per IP, `maxBodyKb 1`, privately cacheable for 60 s (§3); writes
(U2 on) are 60 / 120 per minute, `maxBodyKb 16` and carry a mandatory audit action. Errors use the contract's
envelope: 400, 401, 403, 404, 429 (`Retry-After`), 500, 503 (`Retry-After`: shedding, a full pool, a statement
timeout, the limiter unreachable).

### `GET /v1/worker/profile` -- the worker's own profile (U1)

No parameters (any query parameter is 400). One read inside one transaction (ReadCommitted, statement timeout
5 s): the profile columns, the sections, the HOME suburb, the catalogue rows for the worker's services; then the
completion flags and the requirement groups are computed from those rows. Nothing is written (§4 says who
persists the flags).

Response: the `Profile` object (`profileSchema`, strict: nothing unlisted leaves):

| Field | Source | Note |
|---|---|---|
| `id` | `worker_profiles.id` | used by no request (ownership is the token) |
| `names { firstName, middleName, lastName }`, `mobile` | columns | |
| `photos { main }` | `photos` | one photo per worker (2026-10-14); `additionalPhotos` is kept as stored and read only by the admin pages |
| `bio` | `introduction` | |
| `personalInfo { dateOfBirth, age, gender, hasVehicle, languages }` | columns | `hasVehicle` is `Yes`, `No` or null |
| `abn { type, value, signed }` or null | the `abn` JSON (`workerEngagementType`) | `type` is `abn` or `tfn`; `value` only for an ABN that stored its number (a few legacy rows); a TFN never reports a number |
| `homeAddress` or null | `homeStreetLine` + `homeLocalityId` (the suburb joined) | the private home address (U2); returned to its owner and the admin page only |
| `serviceArea { localityId, label, travelRadiusKm, precision }` or null | the HOME `worker_locations` row + `au_localities` | `label` is "Suburb, ST postcode"; null when the worker is unplaced |
| `displayRole` | `worker_services` | the first service by creation; a therapeutic one shows its sub-categories joined by " / "; none: "Support Worker" |
| `verificationStatus` | column | `NOT_STARTED`, `IN_PROGRESS`, `PENDING_REVIEW`, `APPROVED`, `REJECTED`; the column is free text and one legacy row reads `Verified`, so the field is a string |
| `isPublished` | column | |
| `completion` | computed (§4) | `{ accountDetails, compliance, trainings, services, profileCompleted, percent }` |
| `requirements { mandatory[], trainings[] }` | catalogue + `verification_requirements` (§5) | `{ id, name, requirementType, documentType, status }` each |
| `services[]` | `worker_services` | `{ categoryId, categoryName, subcategoryIds, subcategoryNames }`, creation order |
| `serviceRegistrations[]` | `worker_services.metadata` of `nursing-services` / `therapeutic-supports` (U3a) | `{ categoryId, nursingType, hasExperience, registrationNumber, expiryDate }`, nursing first; every field nullable because stored rows predate any rule: an expiry that is not a real date (`-01-00`) and an empty number read as null; a chosen service without one is left out |
| `sections.availability[]` | `worker_availability` | `{ day, startMinute, endMinute }`, sort order |
| `sections.experience[]` | `worker_experience` | the five care domains |
| `sections.jobHistory[]`, `sections.education[]` | `worker_job_history`, `worker_education` | sort order |
| `sections.additionalInfo` or null | `worker_additional_info` | languages, cultural background, religion, interests, work preferences, the three booleans, personality, unique service, fun fact |
| `sections.bankAccount` or null | `worker_additional_info.bankAccount` | **masked**: `{ accountName, bankName, bsbLast3, accountNumberLast3 }`; the stored BSB and account number never leave |
| `updatedAt` | column | the ETag is of the body, not of this |

### The section writes (U2 edit-profile)

Every write replaces a whole section (PUT semantics: the body is the section's full new value), runs in one
transaction with a 5 s statement timeout, is idempotent, and answers the section as stored. Limits 60 / 120 per
minute (the photo ticket 10 per minute per worker). Errors: 400 with `fields` naming the path
(`slots.3.startMinute`, `domains.0.specificAreas.1`, `localityId`, `abn`), 401, 403, 404 (a WORKER account with no
profile; a photo upload that is not the caller's), 429, 503. Each write records one `PROFILE_UPDATE` audit row with
the section and the profile id (never a value; the impersonator when there is one), and the writes that can change a
completion flag recompute and persist it in the same transaction. After a save the client reloads the profile read.

| Entry | Body | Rules |
|---|---|---|
| `PUT /v1/worker/profile/name` | `{firstName, middleName | null, lastName}` | 1-100 characters, letters of any script, spaces, hyphens, apostrophes |
| `PUT /v1/worker/profile/bio` | `{bio}` | 1-2,000 characters, plain text (newlines allowed) |
| `PUT /v1/worker/profile/date-of-birth` | `{dateOfBirth}` | a real `YYYY-MM-DD` date, 16-100 years old on the api's clock; `age` is written beside it (fix 2026-10-14) for the old readers of the column, and the profile read computes `personalInfo.age` from the date |
| `PUT /v1/worker/profile/gender` | `{gender}` | `Male`, `Female` or `Prefer not to say` (added 2026-10-14; it completes the field and matches neither admin gender filter) |
| `PUT /v1/worker/profile/vehicle` | `{hasVehicle}` | `Yes`/`No`; decides whether the licence documents are required. Each of these three writes its own column only (split from one `personal-info` write, 2026-10-14). Languages are the Languages group |
| `PUT /v1/worker/profile/abn` | `{abn}` | 11 digits (spaces allowed) passing the ATO checksum; stored `{workerEngagementType: {type: 'abn', value, signed}}`, `signed` kept from an ABN record, false after a TFN one (D17) |
| `PUT /v1/worker/profile/home-address` | `{streetLine, localityId}` | one line of 1-120 characters; a current suburb of ours. Writes `homeStreetLine`/`homeLocalityId` only: never the legacy location columns, never `worker_locations`; never in a client-facing response |
| `PUT /v1/worker/profile/service-area` | `{localityId, travelRadiusKm?}` | a current suburb; the distance optional, 1-500 km (2026-10-21: the page no longer asks; without it the stored distance is kept, 50 km for a first placement; no search reads it). Upserts the HOME `worker_locations` row (`source ONBOARDING`) and writes the legacy columns as the sign-up does, so the admin and client searches follow; an unplaced worker becomes placed |
| `POST /v1/worker/photos/tickets` | `{contentType, sizeBytes}` | the sign-up's ticket (JPEG/PNG/WebP, 5 MB) |
| `POST /v1/worker/photos` | `{uploadId}` | the sign-up's confirm (the object inspected), then the upload claimed by this profile as its photo, replacing the current one; `PhotoUploaded` makes the clean copy and repoints the column. 201 with `{main}` |
| `POST /v1/worker/photos/remove` | `{url}` | the photo, when the URL is the worker's own (else 400); the processed Blob copy and its thumbnail are deleted after the commit, only when the file is in the caller's own folder (`workers/<their profile id>/<upload id>.<ext>`); any other URL is cleared from the column and the file left |
| `GET /v1/worker/photos` | -- | `{main, additional}`: the main photo and the extra photos (`worker_profiles.additionalPhotos`, a JSON array; up to 10 stored ones are returned). Never cached. The extra photos came back on 2026-10-23 with their own entries: the main photo's entries above keep answering `{main}` (the deployed app parses them strictly) |
| `POST /v1/worker/photos/additional` | `{uploadId}` | the confirmed upload as an extra photo, at most **2** beside the main one (400 at the limit; the claim is rolled back); with no main photo yet it becomes the main. Idempotent; another worker's upload is 404. The clean copy follows by outbox (the handler repoints `additionalPhotos` too). Answers `{main, additional}` |
| `POST /v1/worker/photos/additional/remove` | `{url}` | one extra photo (never the main; 400 otherwise); the staging address the confirm answered also names the extra photo made from it; the file is deleted only from the caller's own folder. Answers `{main, additional}` |
| `POST /v1/worker/photos/additional/make-main` | `{url}` | "Replace photo" with an existing extra photo (2026-10-23): that photo becomes the main and the old main takes its place among the extras (none: the extra just moves up); the staging address names the clean copy made from it; not one of the extras is 400. No file is touched; completion counts the main photo. Answers `{main, additional}` |
| `PUT /v1/worker/availability` | `{slots: [{day, startMinute, endMinute}]}` | minutes 0-1440, start < end, at most 4 a day, no overlap; stored in week order |
| `PUT /v1/worker/experience` | `{domains: [...]}` | one entry per care area, professional or personal or both, any of that area's specific areas (its own list; the limit of 3 went on 2026-10-13), 10 other areas |
| `DELETE /v1/worker/education/:entryId` | none (a body is refused) | one education row by its id, as the work-history delete: the caller's own, the rows left in order, 404 when not theirs or gone; audit section `deleteEducationEntry`; the page asks first. Added 2026-10-14 |
| `DELETE /v1/worker/job-history/:entryId` | none (a body is refused) | one work-history row by its id (as the read and the PUT return it), the caller's own; answers the rows left in order; a row that is not theirs or is already gone is 404 (never revealed); audit section `deleteJobHistoryEntry`. The page asks first (ConfirmDialog) and treats a 404 as already gone. Added 2026-10-14 |
| `DELETE /v1/worker/experience/:domain` | none (a body is refused) | one care area out, the caller's own row (one per worker and domain); answers the areas left; an area already gone is a 200 with the same list (a retry); audit section `deleteExperience.<domain>`. The page asks first (ConfirmDialog). Added 2026-10-14 |
| `PUT /v1/worker/job-history`, `/education` | `{entries: [...]}` | 0-20 entries, month names, years 1950-now, "currently" means no end date, otherwise the end not before the start; the order kept |
| `PUT /v1/worker/additional-info/good-to-know` | `{lgbtqiaSupport}` | one entry per group since 2026-10-14 (was one `:group` entry); writes only its own `worker_additional_info` columns; audit section `putAdditionalInfo.good-to-know`; used by the Interests page |
| `PUT /v1/worker/additional-info/languages` | `{languages[]}` (a listed language or the worker's own label, at most 20) | one entry per group since 2026-10-14 (was one `:group` entry); writes only its own `worker_additional_info` columns; audit section `putAdditionalInfo.languages`; used by the Language page; completion |
| `PUT /v1/worker/additional-info/cultural-background` | `{culturalBackground[]}` | one entry per group since 2026-10-14 (was one `:group` entry); writes only its own `worker_additional_info` columns; audit section `putAdditionalInfo.cultural-background`; used by the Cultural Background page |
| `PUT /v1/worker/additional-info/religion` | `{religion[]}` | one entry per group since 2026-10-14 (was one `:group` entry); writes only its own `worker_additional_info` columns; audit section `putAdditionalInfo.religion`; used by the Religion page |
| `PUT /v1/worker/additional-info/interests` | `{interests[]}` (listed or the worker's own label) | one entry per group since 2026-10-14 (was one `:group` entry); writes only its own `worker_additional_info` columns; audit section `putAdditionalInfo.interests`; used by the Interests page |
| `PUT /v1/worker/additional-info/support-activities` | `{uniqueService[]}` (1-10) | one entry per group since 2026-10-14 (was one `:group` entry); writes only its own `worker_additional_info` columns; audit section `putAdditionalInfo.support-activities`; used by the Support & Activities page |
| `PUT /v1/worker/additional-info/fun-fact` | `{funFact}` (50-1,000 characters, plain text) | one entry per group since 2026-10-14 (was one `:group` entry); writes only its own `worker_additional_info` columns; audit section `putAdditionalInfo.fun-fact`; used by the Bio page |
| `PUT /v1/worker/additional-info/preferences` | `{workPreferences[]}` | one entry per group since 2026-10-14 (was one `:group` entry); writes only its own `worker_additional_info` columns; audit section `putAdditionalInfo.preferences`; used by the Preferences page |
| `PUT /v1/worker/additional-info/personality` | `{personality, nonSmoker, petFriendly}` | one entry per group since 2026-10-14 (was one `:group` entry); writes only its own `worker_additional_info` columns; audit section `putAdditionalInfo.personality`; used by the Personality page; completion |
| `PUT /v1/worker/bank-account` | `{accountName, bankName, bsb, accountNumber}` | all four; BSB 6 digits (one dash allowed), number 6-10 digits; stored as today's JSON; the answer and every read are masked to the last three digits |

### Rates (worker-rates, 2026-11-20)

One set per worker in `worker_rates` (one row, amounts in **cents**, a CHECK of 1..999,999 each). Its own read, apart
from the profile read (the deployed app parses that strictly). Not part of completion; clients never see it (the admin
reads it, `docs/admin/README.md`). Contract `packages/api-contract/src/rates.ts`.

| Entry | Body | Rules |
|---|---|---|
| `GET /v1/worker/rates` | -- | `{rates: {weekday, saturday, sunday, publicHoliday, evening, inactiveSleepover, updatedAt}}` in dollars; every field null until the first save. Weekdays to Evenings per hour, the inactive sleepover per night. **Never cached** (`no-store`). 404 for a worker without a profile row |
| `PUT /v1/worker/rates` | all six, dollars | `weekday` required; the others a number or `null`; each $0.01..$9,999.99 with at most two decimals (400 per field). Replaces all six (one upsert); 200 with the stored view. Audit `PROFILE_UPDATE` section `putRates`; `maxBodyKb 2` |

### Services (U3a, api-review)

The chosen services and the registrations two of them carry. They replace the app's step-101 save, `deleteWorkerService`
and the four registration server actions (the app moves onto them in U3c). Same limits, transaction, audit
(`putServices`, `putServiceRegistration.<categoryId>`) and completion recompute as the section writes.

| Entry | Body | Rules |
|---|---|---|
| `PUT /v1/worker/services` | `{services: [categoryId], subcategoryIds: [id]}` | 1-20 services, no repeats; each a catalogue category, each sub-category belonging to a chosen one (400 naming `services` / `subcategoryIds`). A kept service keeps its row, its place (creation order) and its registration; a new one is added in the order given. A **removed** service is deleted entirely (D2): its row with the registration, and its documents (the `SERVICE_QUALIFICATION` rows keyed `"<service name>:<type>"`) in the same transaction, each document kept as a version for the admins (document-history, `document_versions`; the file is not deleted). Choosing it again starts afresh. 200 with `{services}` as stored |
| `PUT /v1/worker/services/:categoryId/registration` | nursing: `{categoryId, nursingType, hasExperience, registrationNumber, expiryDate}`; therapeutic: `{categoryId, registrationNumber, expiryDate}` | `:categoryId` is `nursing-services` or `therapeutic-supports` and equals the body's. A registered nurse and a therapeutic worker give a number (3-30 letters, digits, spaces, hyphens) and an expiry (a real date, today or later); an enrolled nurse gives neither (null). 404 when the service is not chosen: today's action created the service row instead (S4). Stored as the row's metadata in today's shape; 200 with the registration as read |

### Service documents (U3b, api-review)

A worker's qualifications, registrations, licences and insurances for the chosen services, in the private photo bucket.
They replace the app's `uploadServiceDocument` / `deleteServiceDocument` actions and `/api/upload/service-documents`
(the app moves onto them in U3c). Design: `aidlc-docs/inception/review/u3b-service-documents-design.md`.

| Entry | Body | Rules |
|---|---|---|
| `POST /v1/worker/service-documents/tickets` | `{contentType, sizeBytes}` | PDF, JPEG, PNG, WebP, HEIC/HEIF, at most 50 MB. A signed POST policy for `staging/<uuid>` (the bucket deletes `staging/` after a day). Nothing stored, no audit row. 20 per minute per worker. 201 `{uploadId, upload {url, method, fields, fileField}, expiresAt}` |
| `POST /v1/worker/service-documents` | `{uploadId, categoryId, requirementType, fileName}` | the service must be chosen (404) and the type one it asks for (`uploadableDocuments`: the requirement table + the Cert III/IV types of the two Support Worker services; 400 naming `requirementType`). One ranged read checks size and the first bytes against the declared type (413/415, the object deleted). Copied to `documents/<profileId>/<uploadId>.<ext>`, the staging object deleted; nothing at the key: a retry of a recorded confirm answers its row, otherwise 409. The row as today (`"<service name>:<type>"`, `SERVICE_QUALIFICATION`, `SUBMITTED`, the service's name for the type), found then updated or created; a re-upload clears the review fields; the row as it was, with its file and its review, is kept as a version for the admins (document-history, `document_versions`; the file is not deleted). `documentUrl` = `/api/documents/<id>/<file name>` (an app path ending in the real extension: the admin compliance page picks its viewer by it). `metadata {serviceTitle, category, storageKey, fileName, contentType, sizeBytes, uploadId}`. 201 with the document |
| `DELETE /v1/worker/service-documents/:documentId` | -- | the caller's SERVICE_QUALIFICATION row (404 otherwise); completion recomputed; the row and its file kept as a version for the admins (document-history, `document_versions`; the file is not deleted) |
| `GET /v1/worker/service-documents/:documentId/link` | -- | the caller's document: a 5-minute signed GET (inline, the original file name); a legacy row answers its public URL with `expiresAt: null` |
| `GET /v1/admin/documents/:documentId/link` (ADMIN) | -- | the same for any worker's document, for the compliance review |

`GET /v1/worker/profile` gains `serviceDocuments[]` (`{id, serviceName, requirementType, name, status, url, fileName,
uploadedAt}`, newest first, every SERVICE_QUALIFICATION row: "Other Documents" included). Removing a service keeps its
documents as versions for the admins (no file is deleted).

### Compliance documents (U4a, api-review)

Identity, the screening checks, right to work, trainings, the contract and the Code of Conduct, in the same private
bucket through the same ticket (`POST /v1/worker/service-documents/tickets`). They replace the app's
`uploadComplianceDocument`, `POST /api/compliance/upload`, `deleteComplianceDocument`, the identity-documents delete
and the citizenship PATCH (the app moves onto them in U4b). Design: `aidlc-docs/inception/review/u4a-compliance-documents-design.md`.

| Entry | Body | Rules |
|---|---|---|
| `POST /v1/worker/compliance-documents` | `{uploadId, requirementType, fileName, expiryDate?, acknowledgement?}` | the type: a key of `worker/domain/compliance-documents.ts` (the app's table: identity with its PRIMARY / SECONDARY / WORKING_RIGHTS category, police, WWC, the screening keys, right to work, the NDIS modules, infection control, the contract, the Code of Conduct) or a catalogue `Document` of category COMPLIANCE or TRAINING (named as the catalogue names it); anything else 400 (C4). Right to work needs `expiryDate`; the Code of Conduct needs `acknowledgement {workerName, signatureDate}` (stored with `acknowledgedAt`), no other type takes one. An expiry is a real date, today or later. The file checked and copied as a service document. One row per type, found then updated or created: `SUBMITTED`, `submittedAt`, `expiresAt`, the review fields cleared, metadata `{storageKey, fileName, contentType, sizeBytes, uploadId}`; the worker's `verificationStatus` becomes `PENDING_REVIEW` (as today); completion recomputed; the replaced row kept as a version for the admins (document-history, `document_versions`; the file is not deleted). 201 with the document |
| `DELETE /v1/worker/compliance-documents/:documentId` | -- | the caller's row that is not a service document (404 otherwise); a row with a file is kept as a version for the admins (document-history, `document_versions`; the file is not deleted); a citizenship answer with no file keeps nothing |
| `PUT /v1/worker/compliance/right-to-work/citizenship` | `{isCitizen}` | the C1 rule: yes is SUBMITTED (no file needed); no leaves an uploaded document alone and takes back a claim without a file |
| `GET /v1/worker/documents/:documentId/link` | -- | any of the caller's own rows: a 5-minute signed link, or a legacy row's stored URL |

`GET /v1/worker/profile` gains `complianceDocuments[]` (`{id, requirementType, name, status, documentCategory, url,
fileName, uploadedAt, expiresAt, isCitizen}`, every row that is not a service document, newest first).

### Service tools (worker-tools U1)

The tools a worker brings for **Cleaning Services** and **Home and Yard Maintenance**: ticked from one list per
service (`packages/schemas/src/data/serviceTools.ts`, 14 and 15 tools; ids unique across both lists, labels free to
reword) plus up to five of the worker's own. Stored on the service's own `worker_services` row (`toolIds`, `otherTools`),
so removing the service with `PUT /v1/worker/services` removes them and a kept service keeps them. Kept apart from the
profile read, as the tour is (the deployed app parses that response strictly). **Not part of completion.** Design:
`aidlc-docs/construction/tools-api/functional-design/` (record branch `aidlc/worker-tools`).

| Entry | Body | Rules |
|---|---|---|
| `GET /v1/worker/services/tools` | -- | `{services: [{categoryId, toolIds, otherTools}]}`: one entry per chosen service that has a list, in the services' order; none chosen = `[]`. An id no longer on the list is left out. **Never cached** (`no-store`). 404 for a worker without a profile row |
| `PUT /v1/worker/services/:categoryId/tools` | `{toolIds: [id], otherTools: [text]}` | `:categoryId` is `cleaning-services` or `home-yard-maintenance` (else 400). 404 when the worker has not chosen it. Every id must be on **that** service's list (400 `fields.toolIds` naming the tool); stored in list order, each once. Own tools: single-line plain text (control characters 400), at most 20 sent of 200 characters; then trimmed, inner spaces collapsed, empties, case-insensitive repeats and copies of a listed label dropped; then at most **5** (400 `fields.otherTools` "Up to 5 other tools") of at most **60** characters ("Keep each tool under 60 characters"). Replaces both columns; `{toolIds: [], otherTools: []}` clears. 200 with what was stored. Audit `PROFILE_UPDATE` with section `putServiceTools.<categoryId>`; an impersonating admin's save is allowed and carries the actor. The write limits, `maxBodyKb 4` |

### The dashboard tour's "seen" time (onboarding-tour U1)

When the worker first ended the dashboard tour or chose "Not now", kept apart from the profile read: the deployed app
parses `GET /v1/worker/profile` strictly, so a new field there would break it. Design:
`aidlc-docs/construction/tour-seen-api/functional-design/` (record branch `aidlc/onboarding-tour`).

| Entry | Body | Rules |
|---|---|---|
| `GET /v1/worker/tour` | -- | `{seenAt}`: the stored time (ISO 8601) or `null` when not seen. **Never cached**: `Cache-Control: no-store`, no ETag (`workerRead({ noCache: true })`), so a reload after the save reads the new value. 404 for a worker without a profile row |
| `PUT /v1/worker/tour/seen` | none (a body is 400) | stores the api's clock **only when the column is null** (`COALESCE` in one statement: two saves at once keep one time) and answers `{seenAt}` with the stored time; `updatedAt` is left alone. Audit `PROFILE_UPDATE` with section `putTourSeen`, as every section write. **403 while an admin impersonates the worker** (the tour is the worker's own first visit), with the reason in `fields.general`; nothing written. The write limits (60 / 120 per minute), `maxBodyKb 1` |

### Activation (worker-activation U1)

| Entry | Body | Rules |
|---|---|---|
| `GET /v1/worker/activation` | -- | `{activated}`: whether an admin has switched the worker on (`worker_profiles."isActivated"`, false until then), for the dashboard's "awaiting approval" note. Its own read, as the tour's (the profile read is parsed strictly). **Never cached** (`no-store`), so the note goes on the next load after activation. 404 for a worker without a profile row. Read only: no worker entry writes the flag (an unknown key in any worker body is 400); the admin's `PUT /v1/admin/workers/:workerId/activation` does (`docs/admin/README.md`). Not shown in the app since 2026-10-23 (the dashboard note was removed by the user); kept for a later use |

To show a worker the tour again: `UPDATE worker_profiles SET "tourSeenAt" = NULL WHERE "userId" = '<id>';` (staging
or by hand; there is no entry for it).

### Applying for a job (apply-profile-image U1, 2026-12-13)

| Entry | Body | Rules |
|---|---|---|
| `POST /v1/worker/jobs/:jobId/applications` | `{imageUploadId?}` (a uuid from `POST /v1/worker/service-documents/tickets` with `contentType: image/jpeg`, the file uploaded to the bucket first) | 201 `{applicationId, status: 'PENDING', imageAttached}`. One transaction: the `job_applications` row (created; or a `WITHDRAWN` one set back to `PENDING`) and the outbox event `JobApplicationSubmitted {applicationId}`; an application already `PENDING` (a double click, a retry, two at once) queues nothing again and answers the same row, keeping its image (one it lacked is attached; a second is deleted, as is the old image of a withdrawn application applied again with a new one: no file is left that no row names). **The image is best-effort**: checked (a JPEG by its bytes, at most 4 MB), moved to `applications/<profileId>/<uploadId>.jpg` and its key stored in `profileImageKey`; anything wrong with it (another type, too large, never uploaded, the bucket down) is logged and the application goes ahead without it (`imageAttached: false`). 404 unknown job, 409 inactive job, 403 while an admin impersonates, 404 without a profile. Audited `JOB_APPLICATION` (`jobId`, `applicationId`, `profileId`, `imageAttached`, `queued`). **30 per hour per worker**, 120 a minute per IP. Withdrawing stays in the app (`PATCH /api/worker/jobs/apply`) |

**The n8n notice** (`modules/worker/outbox/job-apply-webhook.ts`): the dispatcher posts each event, multipart, to
`N8N_JOB_APPLY_WEBHOOK_URL` (Secret Manager per stage; `off` = nothing sent, staging's default). Fields read at send
time: `fullName`, `email`, `mobile`, `userId`, `zohoId` (the job's), `applicationId`, `eventId` (the idempotency key: a
retry can deliver an event twice), `event: 'JobApplicationSubmitted'`, and the file `profileImage` (named after the worker, `Sam Ng.jpeg`; `profile.jpeg` without a name;
`image/jpeg`) when the application has one that still exists. At most `JOB_APPLY_WEBHOOK_CONCURRENCY` (4) posts at a
time per instance, 12 s each; the rest wait, then retry with the outbox's backoff (2, 4, 8, 16, 32 min, then DEAD and
the `outbox-dead-letter` alert). A 4xx other than 408/429 is DEAD at once; 5xx, timeouts and a bucket that cannot be
read retry. A burst of applications therefore reaches n8n at a steady pace instead of all at once, and none is lost
while n8n is down for less than about an hour.

**Retention (D9):** the daily `application-image-retention` job deletes the images of applications last changed more
than 90 days ago and clears the key; the rows stay. `APPLICATION_IMAGE_RETENTION=report` (the first release) only
counts them; `apply` deletes.

**The dashboard's Apply (U2):** `components/dashboard/ApplyModal.tsx` -> `features/worker/apply.ts`. The image is the
profile as a one-page resume (2026-12-14; was the dialog's own view): `components/profile/ProfileResume.tsx`, laid out off screen at a fixed 1240 px (A4 at 150 dpi, at least A4's height, whatever the device) from `resumeContent` (`features/worker/resume.ts`): a navy sidebar (photo, name with the last initial, roles, location, drive access, cultural background, religion, personality, languages, interests, good to know, working hours) and a main column (About Me, then experience, work history, services, unique services, education, fun fact; a section with nothing in it is left out; never the mobile). The dialog shows everything open (`allOpen`: every experience area, every unique service). The image is made in the browser by `captureProfileJpeg`
(`lib/profileImage.ts`): up to three tries, the pixel ratio fitted to one canvas (iOS's 16.7 MP), a picture that cannot
be read drawn grey, the last try without pictures or web fonts; none working = no image. Then the document ticket and
the bucket (`stageDocument`), then `applyForJob`. **A busy api (503 + Retry-After, its load shedding) is retried** after
that wait plus 0-2 s, the ticket for up to 20 s (then the application goes without the image), the application for up
to 75 s, with "Applying..." on screen; a refusal (404, 409, 429, 403, 401) is never retried and shown in words. The
Next route `/api/worker/jobs/apply` keeps only the withdraw (`PATCH`); the browser no longer calls n8n.

**Load test (R10):** `apps/api/scripts/load-apply.ts` sends N applications at once to staging (default 1,000 over 200
workers and 5 throw-away jobs), each retrying a 503 as the dialog does (up to `--give-up-seconds`, 90), waits for the
outbox to drain and cleans up; set `RATE_LIMIT_EXEMPT_IPS` on staging to the runner's address first. Its thresholds:
every application saved, no 429, none still refused after its retries, the last saved within 90 s, the outbox drained,
nothing DEAD. Staging (one instance), 2026-12-13: without retries 117/1,000 saved (883 shed); with them 1,000/1,000, the
last at 24.5 s, the outbox drained in 99 s.

### Expiry dates read by Claude (document-expiry U1, 2026-12-14)

When a worker's compliance or service document that carries an expiry is recorded (`recordComplianceDocument`,
`recordDocument`), the same transaction queues the outbox event `DocumentRecorded {requirementId, uploadId}`. Which
types (`domain/expiry-reading.ts`, `expiryReadable`): passport, driver's licences, Medicare card, working rights / right
to work, Working with Children Check, NDIS Worker Screening; service documents AHPRA registration, professional
association membership, professional indemnity and public liability insurance, trade licence, First Aid & CPR; any
catalogue document (generic compliance step, Other Documents) whose `hasExpiration` is true. **Never sent:** the police
check (no printed expiry, D3), birth certificate, utility bill, bank statement, contract, Code of Conduct, other trainings.
A new service document now clears the row's old `expiresAt`, as a compliance document always has.

**The reading** (`outbox/document-expiry-reader.ts`, its own dispatcher: `EXPIRY_EXTRACTION_CONCURRENCY` (2) at a time
per instance, 120 s each): the file is read from the bucket (an image turned upright into a JPEG at most 2000 px; a PDF
as it is, up to 20 MB) and sent to Claude (`adapters/expiry-reader.ts`: `claude-opus-5-5`, effort low, structured
output `{found, expiryDate, confidence, documentKind, note}`, the server-side refusal fallback). The answer is stored
on the row as `metadata.expiryExtraction` = `{uploadId, outcome, reason?, date, confidence, documentKind, note, model,
mode, readAt}`. **What is written (D2)**: `expiresAt` only when it is empty, the reading is `high` confidence and the date
is real, after today and at most 15 years ahead (`decideExpiry`); in one statement that writes only while the row still
holds that upload and `expiresAt` is still empty. A date typed by the worker or set by an admin is never overwritten.

| Outcome | Meaning |
|---|---|
| `WRITTEN` / `WOULD_WRITE` | the date went into `expiresAt` (`apply`) / would have (`report`) |
| `CONFIRMED` | `expiresAt` was already set and the reading agrees |
| `FLAGGED` | for an admin: `reason` `expired`, `low-confidence`, `differs` (from the date already there), `implausible` |
| `NOT_FOUND` | no expiry on the document |
| `UNREADABLE` | `reason` `too-large`, `undecodable` (e.g. a HEIC the image library cannot open), `rejected` (by the api), `no-file` (a legacy Blob row) |
| `REFUSED` | Claude declined, after the fallback |
| `SKIPPED` | over `EXPIRY_EXTRACTION_DAILY_CAP` (300 per instance per UTC day) |

`EXPIRY_EXTRACTION`: `off` (default, local runs: nothing leaves the machine), `report` (both stages at release: the
reading is stored, `expiresAt` untouched), `apply`. `ANTHROPIC_API_KEY` (Secret Manager per stage) is required unless
`off`. A failed call (rate limit, overload, network) is retried by the SDK twice, then, like a malformed answer, by
the outbox (2-32 min, then DEAD). Each reading is logged as `document-expiry` (`requirementId`, `outcome`, `reason`,
`confidence`, `written`); the document's content and personal details are never logged.

## 3. Caching

Each 200 (except `GET /v1/worker/tour`, never cached) carries `Cache-Control: private, max-age=60`, `Vary: Authorization` and a strong `ETag` (a hash of the
body). The browser answers an identical request within a minute from its own cache; afterwards it revalidates
with `If-None-Match` and gets a **304** with no body when nothing changed. The body is per user, so the api's
response memo is not used (a 304 saves bandwidth and client work, not statements). Errors are never cached.

## 4. The completion flags

`completion` is computed on every read by `apps/api/src/modules/worker/domain/completion.ts` from the rows the
read fetched: pure, no clock, no second query. The rules are `aidlc-docs/construction/worker-area/functional-
design/business-rules.md` R3; today's app function is kept as the test oracle, and the property test proves the
two agree everywhere except where the rules below say **[fix]**.

- **accountDetails**: first name, last name, main photo, bio and gender all non-empty, a home suburb (the HOME
  `worker_locations` row; until 2026-10-29 the legacy city, state and postcode columns),
  and an age or a date of birth. Whitespace-only counts as empty **[fix]**; a date of birth counts like an age
  **[fix]**.
- **compliance**: false without services. Required = the catalogue documents of category IDENTITY, BUSINESS or
  COMPLIANCE linked to the worker's categories where the link is `REQUIRED` (a conditional link is honoured when
  the profile answers the condition, e.g. `hasVehicle`, and ignored otherwise) **[fix]** and to the chosen
  sub-categories (always required), plus the two code-of-conduct parts. Presence per document:
  `identity-points-100` needs a PRIMARY and a SECONDARY row; `abn-contractor` is satisfied by a signed ABN
  engagement (or a stored ABN number) **[fix]** or a `contract-of-agreement` row; part 1 is always present;
  part 2 needs a `code-of-conduct` row; `ndis-screening-check` accepts `worker-screening-check` and
  `ndis-worker-screening`; `right-to-work` accepts `identity-working-rights`; anything else its own id (the base
  type after the last `:` of a composite key). Then every row that stands for a required document -- including the
  contract, code-of-conduct and composite rows **[fix]** -- must be `SUBMITTED` or `APPROVED`, and at least one
  such row must exist.
- **trainings**: false without services or without a required TRAINING document (`REQUIRED` links **[fix]**);
  `ndis-worker-orientation` and `ndis-training` are one and the same; a training is present when a row of that
  type is `SUBMITTED` or `APPROVED` **[fix: status, not `documentUrl`]**.
- **services**: false without services. Per service, the required and optional types from the table in
  `domain/service-requirements.ts` (today's eleven rows; the sub-category decides the therapeutic row; a service
  without sub-categories uses its "no sub-category" row instead of making everything false **[fix]**). Uploads
  are the `SERVICE_QUALIFICATION` rows keyed `<Service title>:<type>` whose title matches the service
  case-insensitively **[fix]** and whose status is `SUBMITTED` or `APPROVED` **[fix]**. Required types all
  uploaded, else at least one upload when only optional types exist, else passes.
- **profileCompleted** = all four **[fix: computed and persisted; nothing set it before]**.
- **percent** = round(100 × filled / 13) over: name, main photo, bio of 50+ characters, a HOME suburb, personal
  info (date of birth or age, gender, vehicle, a language), a valid ABN, a service, an availability slot, an
  experience row, a job, an education entry, the additional-info languages, a personality. The badge highlight
  stays below 80.

**Persistence.** `persistCompletion(tx, profileId, completion)` (`domain/persist-completion.ts`) writes
`worker_profiles.setupProgress` (the four flags) and `profileCompleted` only when they differ from the stored
values, and moves `verificationStatus` from `NOT_STARTED` to `IN_PROGRESS` when any flag becomes true. The read
never calls it; every write that can change a flag (U2-U4) does. U1 ships the backfill (§7).

### The groups model and `GET /v1/worker/completion` (onboarding-tour C1)

"Complete" is declared once in `apps/api/src/modules/worker/application/completion-items.ts`; every measure below
comes from its items. Design: `aidlc-docs/construction/completion-api/` (record branch `aidlc/onboarding-tour`).

- **My Profile**: the 18 pages by the sidebar's slugs (`MY_PROFILE_PAGES` in the contract, in its order). Required
  (10): name, photo, bio of 50+ characters, date of birth (or a stored age), gender, an experience row, a job, an
  education entry, an availability slot, the vehicle answered. Optional (8, ticked when filled, never holding
  anything back): address, language (the additional-info list, else the legacy column; optional since 2026-10-21:
  1,202 of 1,790 pre-S1 workers never answered it), cultural background, religion, interests, support & activities,
  preferences, personality. **No suburb is required.**
- **Percent** = round(100 × required pages done / 10).
- **Services** = a service chosen, each chosen service's documents (the rule above, per service; a service with only
  optional documents needs one), and a Service Area.
- **Compliance** = `compliance && trainings` (unchanged); its items are the requirement groups' mandatory steps and
  trainings, each done when submitted or approved.
- **Profile complete** = the three groups. A group's **first unfinished** item is the first required item not done,
  in menu order (Compliance without a service: `services-chosen`).

`GET /v1/worker/completion` answers `{percent, profileCompleted, groups[3]{id, complete, done, total,
firstUnfinished}, items[]{id, group, required, done}, serviceDocuments[]{categoryId, documents[]{type, name, kind,
required, uploaded}}}`: WORKER, own data (404 without a profile row), the read limits, privately cacheable 60 s +
ETag. The profile read's `completion` is unchanged (today's rules) until the app moves (C2).

**The stored flags' meaning** is the stage's `COMPLETION_MODEL` (`infra/lib/stages.ts`, the api refuses any other
value; empty = `legacy`): `legacy` = today's four flags exactly; `groups` = `accountDetails` My Profile complete,
`services` the Services group, `compliance`/`trainings` as today, `profileCompleted` the three groups. Every write,
the job and the backfill use it. **Switching a stage** (at C2's release): a one-line PR setting it in the stages
table, the render, merge, then the promotion; `backfill:completion -- --model=groups --report=<file>` (dry run),
review, then `-- --model=groups --apply --dry-run-report=<file>`. Back: the same with `legacy`.

**`completion-sync`** (`modules/worker/completion-sync.job.ts`), every `COMPLETION_SYNC_INTERVAL_MS` (5 minutes):
the workers whose documents were submitted, reviewed, updated or expired since its watermark (an admin's review in
the app's own routes included), recomputed and written when different; plus a full pass of every worker once a day
(the first run after 03:00 Australia/Sydney), a page of 200 at a time, resuming across runs with the cursor kept in
`scheduled_jobs.lastResult`. A failed run logs `alert: "completion-sync-failed"`; three in 15 minutes raise the
`completion-sync-failing` alert (production).

**Zoho on an Account Details change** (worker-zoho-sync U1). Whenever `persistCompletion` writes an
`accountDetails` different from the stored one (false -> true or true -> false; a missing or non-`true` value counts
as false), it queues the outbox event `WorkerAccountDetailsChanged` `{ workerProfileId }` in the same transaction: no
event for a write that rolled back, none when only the other flags change. The handler
(`modules/worker/outbox/account-details-webhook.ts`) reads the worker at send time and POSTs to
`N8N_WORKER_PROFILE_WEBHOOK_URL`:

```json
{ "event": "WorkerAccountDetailsChanged", "eventId": "<uuid, the idempotency key>", "accountDetails": true,
  "workerProfileId": "...", "userId": "...", "email": "...", "firstName": "...", "lastName": "...", "zohoLeadId": "12345 | null" }
```

`accountDetails` is the value **at send time** (a quick true -> false -> true sends the current state twice). The n8n
workflow finds the Zoho record (by `zohoLeadId`, else `email`) and sets the status field. Delivery: seconds after a
worker's own save, up to 5 minutes after a change `completion-sync` makes; the dispatcher retries with backoff for about
an hour, a 4xx other than 408/429 is final (DEAD). `off` (staging by default) completes the event with a warning,
nothing sent. **Caution:** the backfill and a `COMPLETION_MODEL` switch write through `persistCompletion` too, so every
worker whose flag they flip is sent to n8n: check the dry run's count of `accountDetails` changes first.

## 5. The requirement groups

`requirements.mandatory` = the IDENTITY/BUSINESS/COMPLIANCE documents linked to the worker's services,
deduplicated in catalogue order, with "Code of Conduct (Part 1)" spliced after `abn-contractor` (or appended) and
part 2 omitted. `requirements.trainings` = the TRAINING documents minus the three NDIS modules folded into
`ndis-worker-orientation`, in the sidebar's order (`TRAINING_STEP_ORDER`, unknown ids last). Each item carries
`documentType` (`REQUIRED`/`OPTIONAL`, the link's) and a `status`: `approved`, `submitted`, `rejected`, `expired`
or `missing` (no row, or `PENDING` only), using the same presence aliases as §4. **Without services both groups
are empty** (the sidebar says "choose your services first"; the old route listed every category's documents).

## 6. Limits, shedding and the health check

| | |
|---|---|
| Rate limits | 120 / min per worker, 300 / min per IP on reads; 60 / 120 on writes (U2 on); 429 + `Retry-After` |
| Shedding | 503 + `Retry-After: 2` before any work when the instance holds `MAX_IN_FLIGHT` requests (64 on both stages, below Cloud Run's concurrency of 80) or its event-loop p99 is over 200 ms |
| Pool | 5 connections per instance, 5 s wait; a wait past it is 503 (`reason: pool`); a statement past 5 s is 503 (`reason: timeout`) |
| Health | `GET /v1/health` answers 200 without a query while any transaction committed within 30 s; otherwise `SELECT 1` under a 2 s timeout, 503 on failure. Probes never pay the limiter and are never shed. |
| Log line | one per request: `reqId`, `userId` (and `impersonatorId`), `entry`, `status`, `durationMs`; every 503 carries `reason` (`shed`, `pool`, `timeout`, `limiter`, `captcha`, `db`); never a name, a number or a row |

Saved queries (Cloud Logging, replace the service name for staging):

```
resource.type="cloud_run_revision" AND resource.labels.service_name="remonta-api" AND jsonPayload.entry="worker.getProfile"
resource.type="cloud_run_revision" AND resource.labels.service_name="remonta-api" AND jsonPayload.reason=("shed" OR "pool" OR "timeout" OR "limiter")
```

The 5xx-ratio alert counts 503s: a burst that sheds shows there first, which is the intended signal.

## 7. The load test, the drills and the backfill

- **Load test** (`apps/api/scripts/load-worker.ts`, `pnpm --filter @remonta/api load:worker -- --base-url <staging url>
  --workers 200 --rate 25 --minutes 10 --burst 5 --report <file>`): staging only (the base URL host must contain
  `staging`, the database host must not be production's; exit 2 otherwise); reads `STAGING_API_TOKEN_SECRET` and
  `STAGING_AUTH_DATABASE_URL`; the generator's IP must first be listed in staging's `RATE_LIMIT_EXEMPT_IPS`
  (`infra/README.md`, "Drills": the 300/min per-IP rule would otherwise refuse most of the run); a 60 s warm-up, the sustained phase, a 60 s burst at rate × burst, a 60 s
  recovery; 70 % reads (half conditional), the 30 % write share becomes section writes in U2 (reads only in U1,
  stated in the report); per-worker back-off on 429/503 honouring `Retry-After`; the thresholds table
  (sustained: p95 ≤ 300 ms, p99 ≤ 800 ms, no 429/5xx; burst: 503 allowed, no other 5xx, p95 of admitted ≤ 1 s;
  recovery: no 503 after 30 s); exit 0 only when every row passes; the JSON report goes to
  `aidlc-docs/construction/worker-area/code/`. Runbook: `infra/README.md`, "Drills". The script's latencies
  include the round trip from the machine it runs on (about 250 ms from outside Australia) and its "p95" is
  autocannon's p97.5; the api's own figures come from Cloud Logging (`jsonPayload.responseTime` on the
  "request completed" lines), which is what the thresholds were written for.
- **Drills**: the burst phase on one staging instance with revision events watched (no liveness restart
  expected), and five minutes at the sustained rate with `MAX_EVENT_LOOP_DELAY_MS=50` set on staging by hand then
  restored (the table's values back, or the same image redeployed with its full sha). Never on prod. Run on
  2026-10-12: no restart; the event-loop signal shed 25 requests and recovered within the minute.
- **What one instance carries** (run 2, 2026-10-12): about 55 reads a second; above that latency climbs because
  the 5-connection pool fills (a read holds a connection ~80 ms) while in-flight stays far below
  `MAX_IN_FLIGHT` and the event loop stays quiet -- the pool is the first limit, the shedder the second. The
  125 req/s burst needs three instances; prod scales to ten.
- **Backfill** (`pnpm --filter @remonta/api backfill:completion [-- --apply --allow-production --report=<file>]`):
  every profile through the rules of §4 (a page of workers per transaction, so a run from a machine far from
  the database takes seconds per page rather than seconds per worker), then `persistCompletion`; dry run by
  default; idempotent. The database: `STAGING_AUTH_DATABASE_URL` when set, else `DIRECT_DATABASE_URL` /
  `AUTH_DATABASE_URL` from the shell or `apps/api/.env` (which points at the LOCAL database on a developer
  machine, so for production export the URL from Secret Manager:
  `DIRECT_DATABASE_URL="$(gcloud secrets versions access latest --secret=remonta-api-AUTH_DATABASE_URL)"`).
  Any run on a production host, dry or not, needs `--allow-production`. Run on staging before a promotion and
  on prod right after, as checklist lines; the 2026-10-12 runs (1,790 and 1,843 profiles, 414 and 422 changed,
  a second apply changing nothing on both) are in the cycle's construction notes. **`--model=legacy|groups`**
  (onboarding-tour C1; default the stage's `COMPLETION_MODEL`): the meaning computed (§4). **`--apply` needs
  `--dry-run-report=<file>`**: the same model's dry run (written with `--report=<file>`) of the last hour.
- **The checklist runner** (`pnpm --filter @remonta/api check:worker [-- --stage=prod]`): the 14 api checks of
  PR 1's verification against staging (default) or production -- health, a worker's read in the contract shape,
  masked bank data, the cache headers and 304, 401/403/404/400, the admin search, the other stage's health --
  with tokens minted from the stage's secrets in Secret Manager; read-only; prints results, never a token.

## 8. Reading the tables

`worker_profiles` (columns above, plus `setupProgress`, `profileCompleted`, `verificationStatus`, `tourSeenAt`),
`worker_services` (with `toolIds` and `otherTools`, worker-tools), `verification_requirements` (`requirementType`, `status`, `documentCategory`, `documentUrl`),
`worker_availability`, `worker_experience`, `worker_job_history`, `worker_education`, `worker_additional_info`,
`worker_locations` (kind `HOME`) + `au_localities`, and the catalogue `Category` → `CategoryDocument` → `Document`
and `Subcategory` → `SubcategoryDocument` → `Document`. One transaction issues one statement per relation (17 for
a worker with services: the profile, its nine relations, the catalogue and its five), none per row; a test holds
the count at 20 at most. The statement timeout is set with `set_config('statement_timeout', $1, true)`, a bound
parameter, so no raw SQL is built from a value anywhere in the service. The old Next.js routes and server actions
keep working until each unit moves them.

## 9. The Edit Profile pages (`apps/app`, U2)

| Piece | Where | What it does |
|---|---|---|
| the client | `src/features/worker/api.ts` (`workerApi`) | the profile read and the four photo entries through `createClient(workerContract)`: the page's token source, the bearer header, one retry on a 401 with a fresh token, the shared outcomes of `src/lib/api/outcome.ts` (the admin client's) |
| the profile read | `src/features/worker/profile.ts` (`useWorkerProfile`) | one React Query key `['worker', 'profile']` shared by the sidebar and every page; fresh for 60 s (the api's private cache), refetched on focus (a photo's clean copy); `reload()` reads past the browser cache after a save |
| the definitions | `src/features/worker/definitions.ts` | one `defineSection` per write entry: where it seeds from in the read (`pick`), the write entry, its fields by kind; the import-time checks of `@remonta/form-engine`'s section mode |
| the tools screen (worker-tools U2) | `src/components/services-setup/steps/ServiceToolsStep.tsx`, `src/features/worker/serviceTools.ts`, the Services setup page (`?view=tools`) | For Cleaning Services and Home and Yard Maintenance only: a "Your tools" screen after the certificate screen. The shared `MultiSelectField` used unchanged (the service's tools as tags, "Add your own"); every change passes `acceptChange` (a typed listed label ticks that tool; repeats dropped; a 6th own tool or one over 60 characters refused with a message). Read with `getServiceTools` on entry (a failure shows Retry, and Next then moves on without saving); **Next saves** with `putServiceTools`, then moves on (a refusal keeps the tags and shows the message); Previous returns to the certificate screen. Not part of completion |
| a section's state | `src/features/worker/useSection.ts` | seed from the read, or this tab's draft (`section:<name>`, the bank account's fields never kept); the write entry's own schema as validation; `saveSection` (one PUT, back-off honouring `Retry-After`, the offline pause, one token refresh); after a save the section as the api answered it, the draft cleared, the read reloaded |
| the screens | `SectionPage.tsx` (one slot per kind), `PhotoSection.tsx` (shrink, ticket, direct upload, confirm, make main, remove), `ProfileShell.tsx` (the frame and the job-apply banner), `ProfileIndex.tsx` | presentational field components in `src/components/ui/form-wizard/sectionFields.tsx` |
| the routes | `/dashboard/worker/profile` (the index) and `/dashboard/worker/profile/<section>` | a server page checks the slug (`isProfilePage`) and passes only it; a client wrapper imports the definition. `address` holds two forms (home address, service area) and the "clients cannot find you" reminder while no service area is set |
| the old URLs | `src/config/profileRedirects.ts`, wired in `next.config.ts` | `/dashboard/worker/account/setup?step=` and `/dashboard/worker/profile-building?section=` redirect (307, the query kept) to the new slugs; the old pages go in the clean-up PR |
| the sidebar | `src/features/navigation/workerMenu.ts` rendered by `src/components/dashboard/Sidebar.tsx` | `WORKER_MENU`: Dashboard, My Profile, Services, Compliance (the mandatory steps, then the trainings; one group since 2026-10-13), Additional Credentials, My Jobs, Account (the worker's Account page has a Bank Account tab beside Username & password, 2026-10-13; `/profile/bank-account` and `?section=bank-account` land on it via `?tab=bank-account`). My Profile, one list with no sub-groups (2026-12-13; the My Profile page lists the same cards): Name, Profile Photo, Bio, Address (the home address only), Date of Birth, Gender, Language, Experience, Work History, Education, Preferred Hours, Vehicle Access, Cultural Background, Religion, Interests (with the Good to Know question below; `/profile/good-to-know` shows the same page), Support & Activities (was About Me; the URL stays `/profile/about-me`; the first 10 of the 42 activities show, the rest behind "Show all"; the fun fact is asked only on the Bio page, `/profile/fun-fact` shows the same page; they save through `support-activities` and `fun-fact`, each alone). The Interests and Bio pages hold two sections with one Save (`SectionPair`, `src/features/worker/pair.ts`): both checked first, then the edited ones saved in order, each through its own write, Preferences, Personality, each with its done state (date of birth, gender and vehicle access are one write: each page carries the other two answers, shown when still empty), the percent badge below 80 % and the unplaced dot; Services = Modify Services (a sub-group: one setup step per chosen service, then "+ Add or remove services", the chooser at `/services/manage`; 2026-10-13), Service Area (`/profile/service-area`: the suburb clients find the worker at and the travel radius, moved out of Address on 2026-10-13; the orange not-set dot sits on Services); Compliance's links from the read's two groups (hrefs unchanged); the test checks the order and that every link is a page |

Saving a section never recomputes the percentage (it is computed on every read); only the name, bio, personal
info, ABN, photo and service-area writes recompute the stored flags, because only they can change one.
