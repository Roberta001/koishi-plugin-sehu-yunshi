import { Context, Schema, h } from 'koishi'
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import { fortunes } from './fortunes'

export const name = 'sehu-yunshi'
export const inject = ['puppeteer']

export interface Config {
  imagePath: string;
  imageBottom: string;
  imageRight: string;
  imageHeight: string;
  commandName: string;
  title1: string;
  title2: string;
}

export const Config: Schema<Config> = Schema.object({
  imagePath: Schema.string().default('assets/sehu.png').description('看板娘图片的相对路径或绝对路径，默认为插件自带的 assets/sehu.png'),
  imageBottom: Schema.string().default('-20px').description('图片距离底部的距离'),
  imageRight: Schema.string().default('50px').description('图片距离右侧的距离'),
  imageHeight: Schema.string().default('750px').description('图片高度'),
  commandName: Schema.string().default('运势').description('触发指令的名称'),
  title1: Schema.string().default('アインシュタインより愛を込めて').description('顶部大标题'),
  title2: Schema.string().default('The only source of knowledge is experience').description('顶部小标题'),
})

export function apply(ctx: Context, config: Config) {
  ctx.command(`${config.commandName} [user]`, '抽取今日运势')
    .userFields(['id'])
    .action(async ({ session }, targetUser) => {
      // 随机运势逻辑，每天根据目标用户ID生成
      let targetId = session.user?.id || session.userId;
      if (targetUser) {
        // 兼容 Koishi 的 at 元素解析：<at id="xxxx"/>
        const match = targetUser.match(/<at[^>]+id="([^"]+)"/);
        targetId = match ? match[1] : targetUser;
      }
      
      // 使用东八区时间，确保国内用户凌晨0点准时刷新运势，而不是等到早上8点
      const today = new Date(Date.now() + 8 * 3600000).toISOString().split('T')[0];
      const hashString = `${targetId}-${today}`;
      
      let hash = 0;
      for (let i = 0; i < hashString.length; i++) {
        hash = Math.imul(31, hash) + hashString.charCodeAt(i) | 0;
      }
      // 加入 MurmurHash3 的位移混淆（Avalanche）
      // 解决相近字符串（如日期仅相差1天）哈希结果连续分布的问题
      hash ^= hash >>> 16;
      hash = Math.imul(hash, 0x85ebca6b);
      hash ^= hash >>> 13;
      hash = Math.imul(hash, 0xc2b2ae35);
      hash ^= hash >>> 16;
      
      const index = Math.abs(hash) % fortunes.length;
      const fortune = fortunes[index];

      // 读取图片
      let imageBase64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
      try {
        let imgPath = config.imagePath;
        if (!path.isAbsolute(imgPath)) {
          // 优先尝试插件目录下的 assets
          const pluginAssetPath = path.resolve(__dirname, '../', imgPath);
          if (fs.existsSync(pluginAssetPath)) {
            imgPath = pluginAssetPath;
          } else {
            imgPath = path.resolve(process.cwd(), imgPath);
          }
        }
        
        if (!fs.existsSync(imgPath)) {
          imgPath = path.resolve(__dirname, '../../sehu.png');
        }
        if (!fs.existsSync(imgPath)) {
          imgPath = path.resolve(__dirname, '../assets/sehu.png');
        }
        if (fs.existsSync(imgPath)) {
          const imgBuffer = fs.readFileSync(imgPath);
          let ext = path.extname(imgPath).slice(1).toLowerCase();
          if (ext === 'jpg') ext = 'jpeg';
          if (!ext) ext = 'png';
          imageBase64 = `data:image/${ext};base64,${imgBuffer.toString('base64')}`;
        }
      } catch (e) {
        ctx.logger('sehu-yunshi').error('无法读取看板娘图片', e);
      }

      const html = `
      <!DOCTYPE html>
      <html lang="zh-CN">
      <head>
      <meta charset="UTF-8">
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Ma+Shan+Zheng&family=Noto+Serif+JP:wght@700&family=Zhi+Mang+Xing&display=swap');
        body {
          margin: 0;
          padding: 0;
          width: 600px;
          height: 800px;
          background-color: #ffdce6;
          background-image: radial-gradient(#fff 4px, transparent 4px);
          background-size: 40px 40px;
          background-position: 0 0;
          font-family: 'Noto Serif JP', 'SimHei', sans-serif;
          position: relative;
          overflow: hidden;
        }
        .header {
          text-align: center;
          padding-top: 15px;
          color: #555;
        }
        .header h1 {
          font-size: 24px;
          margin: 0;
          letter-spacing: 2px;
          font-family: 'Noto Serif JP', serif;
        }
        .header h2 {
          font-size: 14px;
          margin: 5px 0 0;
          font-weight: normal;
          letter-spacing: 1px;
        }
        .container {
          position: absolute;
          top: 80px;
          left: 40px;
          width: 280px;
          height: 680px;
          background-color: #fff;
          border: 6px solid #b71c1c;
          box-sizing: border-box;
          padding: 6px;
          box-shadow: 4px 4px 10px rgba(0,0,0,0.1);
          z-index: 10;
        }
        .inner-border {
          border: 2px solid #b71c1c;
          width: 100%;
          height: 100%;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          align-items: center;
          position: relative;
        }
        .fortune-type {
          width: 100%;
          background-color: #e53935;
          color: white;
          text-align: center;
          font-size: 42px;
          font-weight: bold;
          padding: 12px 0;
          letter-spacing: 8px;
          border-bottom: 2px solid #b71c1c;
        }
        .fortune-title {
          margin-top: 25px;
          font-size: 26px;
          font-weight: bold;
          text-decoration: underline;
          text-decoration-style: wavy;
          text-decoration-color: #000;
          text-underline-offset: 8px;
          width: 100%;
          text-align: center;
          box-sizing: border-box;
        }
        .fortune-desc {
          margin-top: 35px;
          writing-mode: vertical-rl;
          font-size: 30px;
          font-family: 'Ma Shan Zheng', 'KaiTi', 'SimHei', cursive;
          line-height: 1.6;
          height: 380px;
          text-align: left;
          color: #111;
        }
        .fortune-seal {
          position: absolute;
          bottom: 15px;
          left: 15px;
          color: #e53935;
          font-size: 24px;
          font-weight: bold;
          letter-spacing: 4px;
          writing-mode: vertical-rl;
          text-orientation: upright;
          border: 2px solid #e53935;
          padding: 6px 4px;
        }
        .character {
          position: absolute;
          bottom: ${config.imageBottom};
          right: ${config.imageRight};
          height: ${config.imageHeight};
          z-index: 5;
        }
      </style>
      </head>
      <body>
        <div class="header">
          <h1>${config.title1}</h1>
          <h2>${config.title2}</h2>
        </div>
        <div class="container">
          <div class="inner-border">
            <div class="fortune-type">${fortune.type}</div>
            <div class="fortune-title">運&emsp;&emsp;勢</div>
            <div class="fortune-desc">${fortune.desc}</div>
            <div class="fortune-seal">狐</div>
          </div>
        </div>
        <img src="${imageBase64}" class="character">
      </body>
      </html>
      `;

      try {
        const page = await (ctx as any).puppeteer.page();
        await page.setContent(html, { waitUntil: 'networkidle0' });
        // Set viewport size
        await page.setViewport({ width: 600, height: 800 });
        const element = await page.$('body');
        const buffer = await element.screenshot({ type: 'png' });
        await page.close();

        return h.image(buffer, 'image/png');
      } catch (e) {
        ctx.logger('sehu-yunshi').error(e);
        return '生成运势图片失败，请检查 Puppeteer 插件是否正常。';
      }
    });
}