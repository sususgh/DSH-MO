# DSH-MO — BigFish DSH Plugin 🐟

**DSH-MO** 是 sususgh 独立维护的 DeepSeek Harness 桌面宠物与扩展能力项目。

本仓库以开源项目 [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet) 为基础继续开发。独立维护不改变原作者代码署名、第三方素材和角色形象的许可要求；请在使用、分发和二次创作前阅读根目录 [LICENSE](../LICENSE) 与根 README 的许可说明。

## 已移植的 BigFish 扩展模块

- 游戏窗口观察、Windows 输入 IPC、短时控制租约和配对挑战基础。
- 游戏事件学习 worker、候选/已验证神经记忆索引与持久化存储基础。
- 图像、音频、文本和动作的多模态感知数据契约。
- 评论批次分析、风险线索分类、ChatGPT 分析材料生成和人工复核导出。
- 当前可见评论扫描器核心，支持平台适配器注册与通用 DOM 回退。
- 自托管 TinyFish Zero MCP Streamable HTTP 客户端。
- 扩展 HTTP 路由、OpenAPI 契约、桌面 IPC 和相关自动化测试。

## 重要的完成度说明

这次移植包含可运行的底层模块、路由/IPC 接线和单元测试，但并非每项能力都已成为完整的终端用户功能：

- 游戏观察/输入的基础实现已加入；完整控制面板、手机 ChatGPT QR 配对 UI、真实 Windows 10/11 设备验证和游戏视觉模型适配仍需继续完成。
- 评论分析和扫描器核心已加入；具体平台授权连接、采集 UI、人工确认后发送到 ChatGPT 的完整交互流程仍需集成。只处理用户主动选择且有权访问的可见内容。
- TinyFish MCP 客户端已加入；自托管服务端部署、设置页配置、工具路由注册和端到端测试仍需完成。
- 神经记忆与学习模块是经过测试的基础设施，不等于已经训练出可自主游玩的神经网络。

## 开发与测试

在本目录安装依赖后，可使用：

```bash
npm install
npm run typecheck
npm run test
npm run test:scripts
npm run test:ui
```

完整安装、配置、API 与 Cordis 说明请查看仓库根目录的 [README](../README.md)、[FEATURES.md](../FEATURES.md)、[CONFIG.md](../CONFIG.md)、[API.md](../API.md)、[CORDIS.md](../CORDIS.md)。

项目路线与技术边界：
- [BigFish 游戏控制设计](../docs/BIGFISH-GAME-CONTROL.md)
- [评论分析设计](../docs/BIGFISH-COMMENT-ANALYSIS.md)
- [BigFish 2.0 路线图](docs/BIGFISH-2.0-ROADMAP.md)
