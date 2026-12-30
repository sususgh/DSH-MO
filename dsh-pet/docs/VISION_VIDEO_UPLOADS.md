# DSH Vision video uploads

MO exposes a chunked upload route for the DSH Vision integration. Video bytes are stored through the host's durable generic-file attachment service; the plugin does not invent a second permanent attachment store.

## Endpoints

All endpoints are under /dsh-pet-7340/vision/video/.

1. POST start with JSON { "name": "clip.mp4", "sizeBytes": 123456 }.
   The response returns uploadId and chunkBytes.
2. POST chunk with JSON { "uploadId": "...", "index": 0, "data": "<canonical-base64>" }.
   Chunks must be sent in ascending zero-based order. Maximum decoded chunk size is 4 MiB.
3. POST complete with JSON { "uploadId": "..." }.
   Completion reads staged chunks one at a time and streams them into ctx.attachments.saveFileStream and returns the durable file reference, media type, and storage marker.
4. POST abort with JSON { "uploadId": "..." } to remove an incomplete staging upload.

Supported extensions: mp4, m4v, webm, mov, mkv, mpeg, mpg, ogv, avi and 3gp. Display names are reduced to a safe filename leaf and are never treated as paths. Maximum declared video size is 2 GiB. Up to four incomplete uploads may be active at once; stale staging uploads expire after 24 hours. Re-sending an identical chunk after a lost response is safe, while a different payload for the same chunk index is rejected.

## Resolving for FFmpeg

The returned durable file reference contains attachmentId, name and bytes. A trusted host-side integration can pass that reference to resolveVideoAttachmentPath(deps, ref), which delegates to the attachment service's fileHostPath. Do not send the resulting host path to the browser or persist it in chat/session events.

The DSH attachment package's generic-file contract stores bytes verbatim and supports streamed save/read plus a host path resolver. This does not make the file a native video block: media type is derived from the sanitized extension and the Vision integration still has to call the FFmpeg frame extractor.

## Limits

- This route uploads a file into durable DSH attachment storage; it does not automatically attach the file to the main DSH conversation or start visual analysis.
- Browser/UI integration and the main DSH session event bridge are separate work items.
- The HTTP request body remains bounded by the existing host limit; chunking keeps each request below that limit.
- Staged chunks live temporarily below the MO user data root and are deleted after successful commit or explicit abort. A failed commit leaves staging data available for retry/inspection.
