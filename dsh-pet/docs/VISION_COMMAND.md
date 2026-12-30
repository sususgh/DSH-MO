# DSH Vision command

The MO host registers a slash command that sends admitted attachments into the exact DSH Agent and Session that received the command.

## Use

1. Attach one or more images, videos, or supported 3D model files in the DSH composer.
2. Run /vision, optionally followed by the analysis focus, for example: /vision 分析人物结构并准备 Blender 建模参考.
3. The command passes the original ordered image/file blocks and a text instruction to the same Agent through agent.steer(createUserMessage(...)).
4. The DSH Vision Skill performs the analysis and returns its response in the existing conversation.

The command does not create a second chat API, does not send files into MO's private pet-memory chat, and does not copy file bytes a second time. The command runtime has already admitted the durable attachments before the handler receives them.

## Supported inputs

- Image attachments admitted by the DSH composer.
- Video files: MP4, M4V, WebM, MOV, MKV, MPEG, MPG, OGV, AVI and 3GP.
- 3D model files: OBJ, FBX, GLB, GLTF, STL, PLY, USD, USDZ and BLEND.

The extension check is a routing guard, not a content decoder. The Vision Skill must still validate media bytes, and FFmpeg must probe/decode video before analysis.

## Runtime prerequisites

- Install and enable the DSH Vision Skill in the current Agent's available Skill/tool set.
- For video, provide the Vision Skill with a trusted DSH attachment ID to fileHostPath resolver and the FFmpeg frame extractor.
- For 3D handoff, install the DSH-3D-Engine-Skill and start its local reference receiver/worker.
- The slash command only schedules the user message in the current session; it does not claim that a vision model or Blender process has already completed.

This follows the official DSH Command Runtime contract: commands that declare input.attachments receive durable ImageBlock/FileBlock values in original selection order, and producers decide how to make them model-visible. The /vision command uses the same user-message creation and Agent steering path as the first-party plan-mode command.
