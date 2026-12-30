# MO 🐾

**MO** is an animated desktop companion for DeepSeek Harness, with browser and desktop modes, voice, chat, and a standalone runtime.

## Install

In the DSH plugin manager, search for **`@sususgh/mo`**. From the command line:

```bash
dsh plugin --profile <profile> add @sususgh/mo
```

Restart DSH after installation.

## Vision integration

The host route supports chunked video uploads into the DSH durable generic-file attachment store, and the /vision slash command forwards admitted image/video/3D attachments into the current DSH conversation through the existing Agent steering path. See [VISION_VIDEO_UPLOADS.md](docs/VISION_VIDEO_UPLOADS.md) and [VISION_COMMAND.md](docs/VISION_COMMAND.md). The upload endpoint itself does not automatically attach files to the main conversation; the DSH composer plus /vision command is the current conversation path.

## Project

- GitHub: https://github.com/sususgh/DSH-MO
- npm: https://www.npmjs.com/package/@sususgh/mo

## Licensing and attribution

MO is independently maintained and published under the `@sususgh/mo` namespace. The code is MIT-licensed where indicated by the repository. Some character artwork and other assets are third-party derivative/community-created materials and remain subject to their own license terms, including attribution and non-commercial restrictions where applicable. See the repository's license and asset notices before reuse.

MO has its own project identity; it does not claim ownership of third-party source code or artwork.
