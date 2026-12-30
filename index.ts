import { defineClawPlugin } from '@claw-company/plugin-sdk';
import { defaultModel, generate, list, registerJobTools, registerModelTool, text, type PluginKind } from './lib/jobs';

const KIND: PluginKind = {
  prefix: 'avid',
  noun: '视频',
  outputType: 'VIDEO',
  // 时长跟随源视频的模型（人物替换、动作迁移、深度转换）是另一类处理，这个插件不提供。
  accepts: (model) => (model.durations?.length ?? 0) > 0,
};

export default defineClawPlugin({
  id: 'aigc-video',
  register(api) {
    api.registerTool({
      name: 'avid_generate',
      alias: '生成视频',
      summary: '用文字、图片、视频或音频参考生成短视频',
      dangerLevel: 'safe',
      description:
        '用 AI 生成几秒到十几秒的短视频，可以只用文字，也可以参考用户的图片、视频和音频，返回视频在工作区里的路径。用户要做短视频、让图片动起来、做产品或宣传片段时调用。通常要几分钟，按秒收费，会先报价并请用户确认，不要另外再问一遍价格。返回“还在生成”时改用 avid_result，不要再次调用。',
      parameters: {
        type: 'object',
        properties: {
          prompt: {
            type: 'string',
            minLength: 1,
            maxLength: 15000,
            description: '视频描述：主体、动作、场景、镜头运动、风格和声音。有对白时用引号原样写出',
          },
          images: {
            type: 'array',
            items: { type: 'string' },
            maxItems: 9,
            description: '参考图在工作区里的完整路径，例如 files/uploads/a.png，也可以用刚生成的图片。不能用网址',
          },
          videos: { type: 'array', items: { type: 'string' }, maxItems: 3, description: '参考视频在工作区里的完整路径，每段 2～15 秒' },
          audios: { type: 'array', items: { type: 'string' }, maxItems: 3, description: '参考音频在工作区里的完整路径。只影响生成效果，不会原样放进视频' },
          duration: { type: 'integer', minimum: 1, maximum: 60, description: '时长（秒），一般是 5～15，不传则用最短的' },
          ratio: { type: 'string', description: '画面比例，横屏 16:9，竖屏 9:16，不传则用 16:9' },
          resolution: { type: 'string', description: '清晰度，例如 480p、720p、1080p，越高越贵，不传则用模型的默认值' },
          model: { type: 'string', description: '模型标识，从 avid_models 取得。用户没有指定时不要传' },
          optimize: { type: 'boolean', description: '用户只给了很短的想法、又没有要求原样使用时传 true，会自动扩写成分镜提示词' },
        },
        required: ['prompt'],
      },
      execute(_toolCallId, args) {
        return generate(api, KIND, {
          model: text(args.model) ?? defaultModel(api, 'ascent-x3-quality-lite'),
          prompt: String(args.prompt),
          images: list(args.images),
          videos: list(args.videos),
          audios: list(args.audios),
          duration: Number(args.duration) || undefined,
          ratio: text(args.ratio),
          resolution: text(args.resolution),
          optimize: args.optimize === true,
        });
      },
    });
    registerModelTool(api, KIND);
    registerJobTools(api, KIND);
  },
});
