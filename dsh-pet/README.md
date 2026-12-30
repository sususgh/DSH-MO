# MO 🐾

**MO** is an animated desktop companion for DeepSeek Harness, with browser and desktop modes, voice, chat, and a standalone runtime.

## Install

In the DSH plugin manager, search for **`@sususgh/mo`**. From the command line:

```bash
dsh plugin --profile <profile> add @sususgh/mo
```

Restart DSH after installation.

## Vision integration

The host route now supports chunked video uploads into the DSH durable generic-file attachment store. The route and protocol contract are documented in [VISION_VIDEO_UPLOADS.md](docs/VISION_VIDEO_UPLOADS.md). This stores the video as a durable file reference; it does not yet attach it to the main DSH conversation or trigger vision analysis.

## Project

- GitHub: https://github.com/sususgh/DSH-MO
- npm: https://www.npmjs.com/package/@sususgh/mo

## Licensing and attribution

MO is independently maintained and published under the `@sususgh/mo` namespace. The code is MIT-licensed where indicated by the repository. Some character artwork and other assets are third-party derivative/community-created materials and remain subject to their own license terms, including attribution and non-commercial restrictions where applicable. See the repository's license and asset notices before reuse.

MO has its own project identity; it does not claim ownership of third-party source code or artwork.
