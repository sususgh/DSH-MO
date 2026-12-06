# DeepSeek Whale-Girl 3D model workbench

This folder is the start of the DSH-MO large-form 3D character work.

## Reference and character fidelity

The initial design reference is the community-maintained **mature-proportion turnaround sheet**:
- Reference gallery: https://iphsiibl.github.io/deepseek-whale-girl-gallery/
- Mature turnaround image: https://iphsiibl.github.io/deepseek-whale-girl-gallery/sheets/02-mature-character-sheet.png
- Gallery credits the community design lineage to the whale-girl prototype "溟月" by 上善无形 and the DeepSeek maid-whale adaptation by ZipZipPipe.
- Gallery states CC BY-NC-SA 4.0 and per-image attribution. Keep creator credits and the non-commercial / share-alike terms with any adapted model. Do not remove upstream attribution.
- The model is a community derivative, not an official DeepSeek character.

The target is the mature-proportion DeepSeek whale-girl: long blue gradient hair, whale-fin side ornaments, maid headband, navy-and-white maid dress, apron, blue whale tail and blue eyes. The existing small DSH-PET sprite remains untouched.

## Generate the first geometric 3D blockout

Requires Blender 4.x. From the repository root:

```bash
blender --background --python tools/blender/build_whale_girl.py
```

The script generates:
- `dsh-pet/assets/3d/whale-girl-blockout.blend` — editable Blender scene
- `dsh-pet/assets/3d/whale-girl-blockout.glb` — real mesh-based GLB
- `dsh-pet/assets/3d/whale-girl-preview.png` — studio preview

## Current status and limitations

This is a **first-pass geometric blockout**, not the final faithful production model. It establishes a full 3D silhouette and material layout using actual meshes. It does not yet include a production rig, skin weights, facial blendshapes, cloth simulation, strand-level hair, or the final texture detail visible in the reference sheet. Those are subsequent modeling and rigging milestones.

Do not ship this blockout as the final character. Review front / side / back proportions against the reference sheet, refine the sculpt and clothing, then add a humanoid rig and facial controls. Preserve the reference's silhouette and costume rather than inventing alternate details.

## Integration boundary

The 3D character is an additive large-form renderer. It must not replace or edit the original small sprite, its animation clips, or its existing interaction logic. Both forms should share the same companion state and voice/chat services.
