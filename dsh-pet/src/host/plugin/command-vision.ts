/**
 * /vision：把当前 DSH 会话中的图片、视频与 3D 文件交给视觉分析 Skill。
 *
 * 不创建第二个聊天 API，不写桌宠私有对话记忆；使用 Command Runtime 已接收的
 * 持久附件块，并通过当前 Agent.steer() 送入原 DSH Session。
 */
import { createUserMessage } from '@deepseek-ai/dsh-llm';
import type { ContentBlock, UserMessage } from '@deepseek-ai/dsh-llm';
import type { HostContext } from './context.ts';

interface VisionAgent {
  steer(message: UserMessage): void;
}
interface VisionInvocation {
  agent: VisionAgent;
  rawInput: string;
  attachments: readonly ContentBlock[];
  signal: AbortSignal;
}

const SUPPORTED_FILE_EXTENSIONS = new Set([
  '.mp4', '.m4v', '.webm', '.mov', '.mkv', '.mpeg', '.mpg', '.ogv', '.avi', '.3gp',
  '.obj', '.fbx', '.glb', '.gltf', '.stl', '.ply', '.usd', '.usdz', '.blend',
]);

function fileExtension(name: string): string {
  const index = name.lastIndexOf('.');
  return index < 0 ? '' : name.slice(index).toLowerCase();
}

function defaultVisionPrompt(): string {
  return [
    '请调用当前 DSH 会话可用的大肥鱼视觉神经 Skill 分析我附带的素材。',
    '图片：识别主体、轮廓、部件、比例、颜色、材质、纹理、空间关系与不确定性。',
    '视频：不要只看首帧；使用视频抽帧能力分析关键帧、时间戳、动作和视角变化。',
    '3D 模型文件：识别模型格式、网格/场景结构和可用的材质信息；不要臆测文件中不存在的数据。',
    '如需进一步建模，请把结构化参考交给 DSH-3D-Engine-Skill，并明确区分已生成产物与建议。',
    '请将分析结果直接回复在当前 DSH 会话中，列出素材、发现、证据、不确定性和下一步。',
  ].join('\n');
}

/** 注册 DSH 原会话视觉命令；清理函数由 Cordis effect 管理。 */
export function registerVisionCommand(ctx: HostContext): void {
  ctx.effect(
    () => ctx.commands.register({
      name: 'vision',
      description: '分析当前消息附带的图片、视频或 3D 模型，并在当前 DSH 会话返回结果',
      input: { hint: '[分析重点，例如：识别角色结构、分析视频动作、准备 3D 建模参考]', attachments: true },
      handler: ({ agent, rawInput, attachments, signal }: VisionInvocation) => {
        if (signal.aborted) return { kind: 'error', text: '视觉分析请求已取消' };
        if (attachments.length === 0) {
          return { kind: 'error', text: '请先在当前消息中附加图片、视频或 3D 模型文件，再运行 /vision' };
        }
        const unsupported = attachments.filter((block) => {
          if (block.type === 'image') return false;
          if (block.type !== 'file') return true;
          return !SUPPORTED_FILE_EXTENSIONS.has(fileExtension(block.attachment.name));
        });
        if (unsupported.length > 0) {
          return {
            kind: 'error',
            text: '附件中包含暂不支持的文件类型。当前接受常见视频格式及 OBJ/FBX/GLB/GLTF/STL/PLY/USD/BLEND 等 3D 文件。',
          };
        }
        const prompt = rawInput.trim() || defaultVisionPrompt();
        try {
          agent.steer(createUserMessage({
            content: [
              ...attachments,
              { type: 'text', text: prompt },
            ],
            source: { kind: 'user' },
          }));
          return { kind: 'success', text: '视觉分析请求已发送到当前 DSH 会话；分析结果将在原聊天窗口中返回。' };
        } catch (error) {
          return {
            kind: 'error',
            text: '提交视觉分析请求失败：' + (error instanceof Error ? error.message : String(error)),
          };
        }
      },
    }),
    'dsh-pet: /vision command',
  );
}
